import { LocalDatabase } from '../identity/database.js';
import { installationId } from '../identity/installation.js';
import { CertificateStore } from '../identity/certificates.js';
import { LocalAdmissionStore } from '../identity/local-admission.js';
import { addReplayMarker, ReplayMarkerStore } from '../identity/replay-markers.js';
import { systemClock, type Clock, WorkAttempt, TokenBucket } from '../protocol/clock.js';
import { ConnectionStateMachine } from '../protocol/connection.js';
import { LIMITS } from '../protocol/constants.js';
import { DomainError, errorCode } from '../protocol/errors.js';
import { gridToPixels } from '../protocol/grid.js';
import { decodeBundle, encodeBundle } from '../protocol/manual-codec.js';
import { BoundedSerialQueue, PeerMessageWindow, frameDigest } from '../protocol/message-window.js';
import type { AnswerBundle, CodeResult, CoordinatorCommand, CoordinatorState, ManualBundle, PeerPayloads, PeerType, RequestKey, ResultValue, Session, SessionKey } from '../protocol/model.js';
import { canonicalPeerFrame, decodePeerFrame, validatePeerContext, validatePeerMessage } from '../protocol/peer-validation.js';
import { randomId, requireValid, utf8Length } from '../protocol/validation.js';
import { Invitations } from './invitations.js';
import { NativeRtc, type RtcHooks } from './rtc-adapter.js';
import { InitialHandshake } from '../protocol/handshake.js';
import { createRtc as nativeRtcFactory } from './rtc-factory.js';
import { purgeSession } from './lifecycle.js';
import { initialSession } from './pairing.js';
import { CanvasSession } from './canvas.js';
import { OperationStore } from '../identity/operations.js';
import { EffectRunner } from './effect-runner.js';
import { BufferGate } from './send-queue.js';

export class Coordinator {
  readonly connection: ConnectionStateMachine;
  session: Session | null = null;
  private readonly invitations: Invitations;
  private readonly certificates: CertificateStore;
  private readonly admission: LocalAdmissionStore;
  private readonly markers: ReplayMarkerStore;
  private initialized: Promise<void> | null = null;
  private localInstallation = '';
  private key: SessionKey | null = null;
  private rtc: NativeRtc | null = null;
  private handshake: InitialHandshake | null = null;
  private numbers = new PeerMessageWindow();
  private inbound: BoundedSerialQueue<string> | null = null;
  private epoch = 0;
  private work: WorkAttempt | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private disposed = false;
  private ticking = false;
  private waits = { generationWaitMs: 0, invalidImportWaitMs: 0 };
  private canvas: CanvasSession | null = null;
  constructor(readonly database: LocalDatabase = new LocalDatabase(), private readonly publish: (state: CoordinatorState) => void = () => {},
    private readonly clearCaches: (scope: 'code' | 'session') => void = () => {}, private readonly clock: Clock = systemClock,
    private readonly createRtc: (role: 'owner' | 'guest', key: SessionKey, hooks: RtcHooks, clock: Clock) => NativeRtc = nativeRtcFactory) {
    this.connection = new ConnectionStateMachine(clock); this.invitations = new Invitations(clock);
    this.certificates = new CertificateStore(database); this.admission = new LocalAdmissionStore(database, clock); this.markers = new ReplayMarkerStore(database);
  }
  initialize(): Promise<void> {
    if (!this.initialized) this.initialized = (async () => {
      this.localInstallation = await installationId(this.database);
      // Initial pending connections cannot survive process destruction. Full retained
      // established-session hydration is introduced by the recovery story.
      const stored = await this.database.snapshot();
      if (stored.session !== undefined) this.connection.lock('RECOVERY_EXPIRED');
      else if (stored.sessionKey !== undefined) await this.database.atomic(draft => { draft.sessionKey = undefined; });
      this.timer = setInterval(() => { void this.tick(); }, 1000);
    })();
    return this.initialized;
  }
  async handle(source: 'popup' | 'overlay', _key: RequestKey, command: CoordinatorCommand): Promise<ResultValue> {
    await this.initialize();
    if (source === 'overlay') requireValid(['view.read', 'session.leave', 'session.retry', 'draw.propose'].includes(command.type));
    switch (command.type) {
      case 'view.read': this.waits = await this.admission.read(); return this.state();
      case 'pair.create': return this.invitations.exclusive(() => this.create());
      case 'pair.acceptOffer': return this.invitations.exclusive(() => this.acceptOffer(command.payload.code));
      case 'pair.acceptReply': return this.invitations.exclusive(() => this.acceptReply(command.payload.code));
      case 'pair.cancel': case 'session.leave': await this.leave(); return { accepted: true };
      case 'pair.rejectOversized': await this.admission.checkImport(); await this.admission.invalidImport(); throw new DomainError('INVALID_CODE');
      case 'draw.propose': {
        requireValid(source === 'overlay' && this.session && this.canvas && command.payload.sessionId === this.session.sessionId &&
          command.payload.generation === this.session.lastAuthenticatedGeneration);
        return { accepted: true, actorCounter: await this.canvas.propose(command.payload.cells) };
      }
      case 'session.retry': return { mode: 'fresh-pairing' };
      default: throw new DomainError('UNAUTHORIZED');
    }
  }
  private check(epoch: number): void { if (this.disposed || epoch !== this.epoch) throw new DomainError('STALE_ATTEMPT'); this.work?.check(this.work.owner); }
  private async available(): Promise<void> {
    if (this.session || this.rtc || this.invitations.current || (await this.database.snapshot()).session !== undefined) throw new DomainError('ALREADY_PAIRED');
  }
  private async create(): Promise<CodeResult> {
    await this.available(); await this.markers.check(randomId(), randomId(), this.clock.wallNow()); await this.admission.generation();
    const epoch = ++this.epoch, now = this.clock.wallNow(), localParticipantId = randomId(), sessionId = randomId();
    this.work = new WorkAttempt(String(epoch), this.clock); this.connection.begin('gathering-offer'); this.emit();
    try {
      const key = await this.certificates.create(sessionId, localParticipantId, 'owner', now, () => epoch === this.epoch); this.check(epoch); this.key = key;
      const rtc = this.makeRtc('owner', key, epoch);
      const sdp = await rtc.localDescription(this.work); this.check(epoch);
      const offer: ManualBundle = { v: 1, kind: 'offer', messageNo: 1, sessionId, invitationId: randomId(), generation: 0,
        participantId: localParticipantId, installationId: this.localInstallation, role: 'owner', createdAt: now,
        expiresAt: Math.min(now + LIMITS.invitationMs, key.retentionDeadline), challenge: randomId(), sdp, fingerprint: key.fingerprint };
      const code = encodeBundle(offer), decoded = await decodeBundle(code, this.clock.wallNow()); this.check(epoch);
      const current = this.invitations.start(offer, decoded.hash, 'owner', localParticipantId, decoded.remainingMs); current.localCode = code;
      this.work = null; this.connection.wait('waiting-for-reply'); this.emit(); return this.codeResult('offer');
    } catch (error) {
      const code = this.connection.error === 'GATHERING_FAILED' ? 'GATHERING_FAILED' : errorCode(error, 'GATHERING_FAILED');
      if (epoch === this.epoch) await this.failPending(code); throw new DomainError(code);
    }
  }
  private async imported(code: string) {
    await this.admission.checkImport();
    try { return await decodeBundle(code, this.clock.wallNow()); }
    catch (error) { await this.admission.invalidImport(); throw error; }
  }
  private async acceptOffer(code: string): Promise<CodeResult> {
    const decoded = await this.imported(code), offer = decoded.bundle;
    try {
      const existing = this.invitations.current;
      if (existing?.role === 'guest' && existing.invitation.acceptedBundleDigest === decoded.hash) return this.codeResult('answer');
      await this.markers.check(offer.invitationId, offer.sessionId, this.clock.wallNow());
      if (offer.installationId === this.localInstallation) throw new DomainError('SELF_PAIRING');
      await this.available(); if (offer.kind !== 'offer') throw new DomainError('WRONG_OFFER');
    } catch (error) { await this.admission.invalidImport(); throw error; }
    await this.admission.generation();
    const epoch = ++this.epoch, now = this.clock.wallNow(), localParticipantId = randomId();
    this.work = new WorkAttempt(String(epoch), this.clock); this.connection.begin('gathering-reply'); this.emit();
    try {
      const current = this.invitations.start(offer, decoded.hash, 'guest', localParticipantId, decoded.remainingMs);
      const key = await this.certificates.create(offer.sessionId, localParticipantId, 'guest', now, () => epoch === this.epoch); this.check(epoch); this.key = key;
      const rtc = this.makeRtc('guest', key, epoch); await rtc.remote(offer.sdp, offer.fingerprint, false); this.check(epoch);
      const sdp = await rtc.localDescription(this.work, true); this.check(epoch);
      const reply: AnswerBundle = { ...offer, kind: 'answer', messageNo: 2, participantId: localParticipantId,
        installationId: this.localInstallation, role: 'guest', createdAt: now,
        expiresAt: Math.min(offer.expiresAt, key.retentionDeadline), fingerprint: key.fingerprint, sdp,
        offerHash: decoded.hash, ownerFingerprint: offer.fingerprint };
      current.reply = reply; current.localCode = encodeBundle(reply); current.invitation.pendingReply = current.localCode;
      await this.initializeSession(offer, reply, key, epoch); this.check(epoch);
      this.work = null; this.connection.wait('waiting-for-owner'); this.emit(); return this.codeResult('answer');
    } catch (error) {
      const code = this.connection.error === 'GATHERING_FAILED' ? 'GATHERING_FAILED' : errorCode(error, 'GATHERING_FAILED');
      if (epoch === this.epoch) await this.failPending(code); throw new DomainError(code);
    }
  }
  private async acceptReply(code: string): Promise<{ accepted: true }> {
    const decoded = await this.imported(code), reply = decoded.bundle;
    try {
      if (reply.kind !== 'answer') throw new DomainError('WRONG_OFFER');
      if (this.invitations.select(reply as AnswerBundle, decoded.hash) === 'duplicate') return { accepted: true };
    } catch (error) { await this.admission.invalidImport(); throw error; }
    const current = this.invitations.check(), epoch = this.epoch, key = this.key; requireValid(key && this.rtc);
    this.work = new WorkAttempt(String(epoch), this.clock); this.connection.begin('connecting'); this.emit();
    try {
      await this.initializeSession(current.offer, reply as AnswerBundle, key, epoch); this.check(epoch);
      await this.rtc.remote(reply.sdp, reply.fingerprint, true); this.check(epoch); return { accepted: true };
    } catch (error) { if (epoch === this.epoch) await this.failPending(errorCode(error, 'DIRECT_CONNECTION_FAILED')); throw error; }
  }
  private async initializeSession(offer: ManualBundle, reply: AnswerBundle, key: SessionKey, epoch: number): Promise<void> {
    const now = this.clock.wallNow();
    const session = await initialSession(offer, reply, key, now);
    this.check(epoch);
    await this.database.atomic(draft => {
      this.check(epoch); draft.session = session;
      addReplayMarker(draft, { invitationId: offer.invitationId, sessionId: offer.sessionId, createdAt: now, rejectUntil: now + 600_000 }, now);
    });
    this.check(epoch); this.session = session;
    this.handshake = new InitialHandshake(session, reply.offerHash, {
      send: (type, payload) => this.send(type, payload), persist: value => this.persist(value, epoch),
      complete: async () => {
        this.check(epoch); const live = this.session; requireValid(live);
        this.connection.readiness.invalidate(); this.connection.value.state = 'synchronizing'; this.connection.applied(live.committed);
        this.ping(); this.emit();
      },
    });
  }
  private async persist(session: Session, epoch: number): Promise<void> {
    this.check(epoch);
    await this.database.atomic(draft => { this.check(epoch); draft.session = session; });
    this.check(epoch); this.session = session;
  }
  private makeRtc(role: 'owner' | 'guest', key: SessionKey, epoch: number): NativeRtc {
    this.numbers = new PeerMessageWindow(); const rate = new TokenBucket(500, 1000, this.clock);
    this.inbound?.close();
    this.inbound = new BoundedSerialQueue(async raw => {
      this.check(epoch); const message = decodePeerFrame(raw), session = this.session; requireValid(session);
      validatePeerContext(message, session.sessionId, session.lastAuthenticatedGeneration, session.role === 'owner' ? 'guest' : 'owner');
      const hash = await frameDigest(canonicalPeerFrame(message)); this.check(epoch);
      const admission = this.numbers.reserve(message.messageNo, hash); if (admission !== 'new') return;
      if (message.type === 'leave') { requireValid(this.handshake?.authenticated); await this.leave(false); return; }
      if (message.type === 'ping') { requireValid(this.handshake?.authenticated); this.send('pong', { refMessageNo: message.messageNo, nonce: message.payload.nonce }); }
      else if (message.type === 'pong') {
        requireValid(this.handshake?.authenticated);
        const fresh = this.connection.readiness.acceptPong(message.payload.refMessageNo, message.payload.nonce, this.numbers.nextSendMessageNo - 1);
        if (fresh === 'fresh' && this.handshake.complete && (this.connection.value.state === 'synchronizing' || this.connection.refresh())) {
          await this.renewRetention(epoch); this.connection.synchronized(); this.connection.refresh();
        }
      } else if (['proposal', 'prepare', 'prepared', 'commit', 'commit_ack', 'reject'].includes(message.type)) {
        requireValid(this.handshake?.complete && this.canvas); await this.canvas.receive(message);
      } else { requireValid(this.handshake); await this.handshake.receive(message); }
      this.numbers.commit(message.messageNo); this.emit();
    }, error => {
      const code = errorCode(error, 'PROTOCOL_VIOLATION');
      void this.failure(['DIRECT_CONNECTION_FAILED', 'STATE_MISMATCH', 'STORAGE_FAILED'].includes(code) ? code : 'PROTOCOL_VIOLATION');
    });
    const rtc = this.createRtc(role, key, {
      opened: async () => {
        this.check(epoch); requireValid(this.handshake);
        this.work = new WorkAttempt(String(epoch), this.clock); this.connection.begin('connecting');
        this.connection.value.state = 'synchronizing'; this.handshake.opened(); this.emit();
      },
      frame: raw => {
        if (epoch !== this.epoch) return;
        try { requireValid(typeof raw === 'string' && rate.consume()); this.inbound?.push(raw, utf8Length(raw, LIMITS.peerBytes)); }
        catch { void this.failure('PROTOCOL_VIOLATION'); }
      },
      lost: () => { if (epoch === this.epoch) void this.failure('DIRECT_CONNECTION_FAILED'); },
      failed: () => { if (epoch === this.epoch) void this.failure('DIRECT_CONNECTION_FAILED'); },
      violation: () => { if (epoch === this.epoch) void this.failure('PROTOCOL_VIOLATION'); },
    }, this.clock);
    this.rtc = rtc; return rtc;
  }
  private send<K extends PeerType>(type: K, payload: PeerPayloads[K]): number {
    const session = this.session; requireValid(session && this.rtc);
    const no = this.numbers.nextSend();
    this.rtc.send(validatePeerMessage({ v: 1, type, sessionId: session.sessionId, generation: session.lastAuthenticatedGeneration, messageNo: no, payload })); return no;
  }
  private ping(): void {
    const next = this.numbers.nextSendMessageNo, proof = this.connection.readiness.issue(next);
    this.send('ping', { nonce: proof.nonce });
  }
  private async renewRetention(epoch: number): Promise<void> {
    const session = this.session; requireValid(session && this.handshake?.complete);
    const now = this.clock.wallNow(), expiresAt = Math.min(now + LIMITS.recoveryMs, this.key!.nativeExpiresAt);
    const next = await this.database.atomic(draft => {
      this.check(epoch); const saved = draft.session as Session | undefined;
      requireValid(draft.sessionKey && saved?.sessionId === session.sessionId);
      const next = { ...saved, established: true, recoveryExpiresAt: expiresAt, lastMutualContactWallTime: now, lastSeenWallTime: now };
      draft.session = next; draft.sessionKey = { ...this.key!, retentionDeadline: expiresAt }; return next;
    });
    this.check(epoch); this.session = next; this.key = { ...this.key!, retentionDeadline: expiresAt }; this.work = null;
    if (!this.canvas) this.initializeCanvas(epoch);
    if (this.invitations.current) { this.invitations.clear(); this.clearCaches('code'); }
  }
  private codeResult(kind: 'offer' | 'answer'): CodeResult {
    const current = this.invitations.check(); requireValid(current.localCode);
    return { kind, code: current.localCode, expiresInMs: Math.max(0, Math.floor(current.invitation.monotonicDeadline - this.clock.now())) };
  }
  state(): CoordinatorState {
    const status = this.connection.status();
    Object.assign(status, this.waits);
    status.pendingCells = this.canvas?.pendingCells ?? 0;
    const current = this.invitations.current;
    if (current) status.codeRemainingMs = Math.max(0, Math.floor(current.invitation.monotonicDeadline - this.clock.now()));
    if (this.session) status.recoveryRemainingMs = Math.max(0, Math.min(600_000, this.session.recoveryExpiresAt - this.clock.wallNow()));
    if (status.state === 'error' || status.state === 'reconnecting') { status.retryMode = this.session?.established ? 'manual-exchange' : 'fresh-pairing'; status.retryRequiresAction = true; }
    const visible = this.canvas?.visible ?? this.session?.committed;
    return { status, canvas: this.session?.established && visible ? { kind: 'snapshot', value: { sessionId: this.session.sessionId,
      generation: this.session.lastAuthenticatedGeneration, revision: visible.revision, pixels: gridToPixels(visible.grid) } } : null };
  }
  private canEdit(): boolean {
    return !!this.session?.established && !!this.rtc?.open && this.connection.refresh() &&
      this.clock.wallNow() < this.session.recoveryExpiresAt && !this.canvas?.stalled();
  }
  private initializeCanvas(epoch: number): void {
    const pressure = new BufferGate();
    const current = () => { this.check(epoch); requireValid(this.session); return this.session; };
    const operations = new OperationStore(this.database, current, session => { this.check(epoch); this.session = session; }, () => epoch === this.epoch && this.canEdit());
    const effects = new EffectRunner(this.database, {
      current: () => this.session, active: () => epoch === this.epoch,
      send: async message => { requireValid(this.rtc); this.rtc.send(message); }, publish: () => this.emit(),
      leave: () => this.leave(), close: code => { void this.failure(code); },
    });
    this.canvas = new CanvasSession({
      current, ready: () => this.canEdit(), backpressured: () => !this.rtc || pressure.blocked(this.rtc.bufferedAmount),
      reserve: cells => operations.reserve(cells),
      persist: async (committed, prepared) => {
        await effects.run([{ type: 'session.persist', committed, prepared }]); this.check(epoch);
        requireValid(this.session); this.session = { ...this.session, committed, prepared };
      },
      send: (type, payload) => this.send(type, payload), changed: () => this.emit(), failed: () => { void this.failure('DIRECT_CONNECTION_FAILED'); },
    }, this.clock);
  }
  private emit(): void { if (!this.disposed) this.publish(this.state()); }
  private async tick(): Promise<void> {
    if (this.disposed || this.ticking) return; this.ticking = true;
    try {
      const now = this.clock.now(), wall = this.clock.wallNow();
      if ((this.invitations.current && now >= this.invitations.current.invitation.monotonicDeadline) ||
        (this.session && wall >= this.session.recoveryExpiresAt)) { await this.leave(); return; }
      if (this.work) this.work.check(this.work.owner);
      this.canvas?.tick();
      if (this.handshake?.authenticated && this.rtc?.open && this.rtc.bufferedAmount < LIMITS.highWater) this.ping();
      this.connection.refresh(); this.emit();
    } catch (error) {
      const gathering = ['gathering-offer', 'gathering-reply'].includes(this.connection.value.state);
      await this.failure(gathering ? 'GATHERING_FAILED' : errorCode(error, 'DIRECT_CONNECTION_FAILED'));
    }
    finally { this.ticking = false; }
  }
  private async failPending(code: Parameters<ConnectionStateMachine['lock']>[0]): Promise<void> {
    const epoch = this.epoch, current = this.invitations.current;
    const sessionId = this.session?.sessionId ?? this.key?.sessionId ?? current?.offer.sessionId ?? null;
    this.rtc?.close(); this.rtc = null; this.work?.cancel(); this.work = null; this.inbound?.close();
    this.invitations.clear(); this.handshake = null; this.clearCaches('code');
    this.session = null; this.key = null; this.connection.lock(code); this.emit();
    try { await purgeSession(this.database, sessionId, current?.invitation.invitationId ?? null, this.clock.wallNow(), () => epoch === this.epoch); }
    catch { if (epoch === this.epoch) { this.connection.lock('STORAGE_FAILED'); this.emit(); } }
  }
  private async failure(code: Parameters<ConnectionStateMachine['lock']>[0]): Promise<void> {
    this.canvas?.stop();
    if (!this.session?.established) { await this.failPending(code); return; }
    this.rtc?.close(); this.rtc = null; this.work?.cancel(); this.work = null; this.inbound?.close();
    this.connection.lock(code); this.invitations.clear(); this.clearCaches('code'); this.emit();
  }
  async leave(notify = true): Promise<void> {
    ++this.epoch; this.work?.cancel(); this.work = null;
    if (notify && this.session && this.rtc?.open) { try { this.send('leave', {}); } catch { /* Peer notices proof expiry. */ } }
    this.rtc?.close(); this.rtc = null; this.inbound?.close(); this.handshake = null;
    this.canvas?.stop(); this.canvas = null;
    const current = this.invitations.current, session = this.session, now = this.clock.wallNow(), sessionId = session?.sessionId ?? this.key?.sessionId ?? current?.offer.sessionId ?? null;
    this.invitations.clear(); this.clearCaches('code'); this.clearCaches('session'); this.connection.lock(null, 'not-connected');
    this.session = null; this.key = null; this.emit();
    try { await purgeSession(this.database, sessionId, current?.invitation.invitationId ?? null, now); }
    catch { this.connection.lock('STORAGE_FAILED'); this.emit(); throw new DomainError('STORAGE_FAILED'); }
    this.emit();
  }
  disconnected(): void { /* RTC ownership and persisted session outlive worker Ports. */ }
  async dispose(): Promise<void> {
    this.disposed = true; this.epoch++; if (this.timer) clearInterval(this.timer); this.canvas?.stop(); this.rtc?.close(); this.inbound?.close(); await this.database.close();
  }
}
