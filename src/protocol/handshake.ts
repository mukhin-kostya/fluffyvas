import type { PeerMessage, PeerPayloads, PeerType, Session, State, CommittedSnapshot } from './model.js';
import { blankSnapshot, gridToPixels, sameState } from './grid.js';
import { reconcile, recoverySummary } from './recovery.js';
import { randomId, requireValid } from './validation.js';
export interface HandshakeHooks {
  send<K extends PeerType>(type: K, payload: PeerPayloads[K]): number;
  persist(session: Session): Promise<void>;
  complete(): Promise<void>;
  discarded?(): void;
}
// This finite handshake consumes already schema/context-checked frames. Its only
// effects are locally selected current-session persistence and the fixed peer protocol.
export class InitialHandshake {
  private readonly challenge = randomId();
  private peerChallenge: string | null = null;
  private hello = false;
  private summary = false;
  private snapshot = false;
  private localApplied = false;
  private peerApplied = false;
  private readySent = false;
  private readyReceived = false;
  complete = false;
  private winning: CommittedSnapshot;
  constructor(private readonly session: Session, private readonly offerHash: string, private readonly hooks: HandshakeHooks, private readonly recovery = false) {
    this.winning = session.committed;
  }
  opened(): void {
    const s = this.session, owner = s.role === 'owner';
    this.hooks.send('hello', { role: s.role, participantId: owner ? s.ownerParticipantId : s.guestParticipantId,
      peerParticipantId: owner ? s.guestParticipantId : s.ownerParticipantId, fingerprint: s.localFingerprint,
      peerFingerprint: s.peerFingerprint, offerHash: this.offerHash, readyChallenge: this.challenge });
  }
  get authenticated(): boolean { return this.hello; }
  async receive(frame: PeerMessage): Promise<void> {
    const s = this.session;
    switch (frame.type) {
      case 'hello': {
        requireValid(!this.hello);
        const p = frame.payload, owner = s.role === 'owner';
        requireValid(p.role !== s.role && p.participantId === (owner ? s.guestParticipantId : s.ownerParticipantId) &&
          p.peerParticipantId === (owner ? s.ownerParticipantId : s.guestParticipantId) && p.fingerprint === s.peerFingerprint &&
          p.peerFingerprint === s.localFingerprint && p.offerHash === this.offerHash);
        this.hello = true; this.peerChallenge = p.readyChallenge;
        this.hooks.send('sync.summary', this.recovery ? recoverySummary(s) : { committed: this.state(), lastOperations: s.committed.lastOperations, prepared: null }); break;
      }
      case 'sync.summary': {
        requireValid(this.hello && !this.summary);
        if (this.recovery) {
          const result = await reconcile(s, frame.payload); this.winning = result.committed;
          if (result.discarded) this.hooks.discarded?.();
        } else requireValid(!frame.payload.prepared && sameState(frame.payload.committed, s.committed) &&
          frame.payload.lastOperations.owner === null && frame.payload.lastOperations.guest === null);
        this.summary = true;
        if (s.role === 'owner') {
          this.snapshot = true;
          this.hooks.send('sync.snapshot', { state: this.state(), pixels: gridToPixels(this.winning.grid), lastOperations: this.winning.lastOperations });
          await this.applied();
        }
        break;
      }
      case 'sync.snapshot': {
        requireValid(s.role === 'guest' && this.summary && !this.snapshot);
        const blank = this.recovery ? this.winning : await blankSnapshot(s.sessionId);
        requireValid(sameState(frame.payload.state, blank) && frame.payload.pixels === gridToPixels(blank.grid) &&
          JSON.stringify(frame.payload.lastOperations) === JSON.stringify(blank.lastOperations));
        this.snapshot = true; await this.applied(); break;
      }
      case 'sync.applied':
        requireValid(this.snapshot && !this.peerApplied && sameState(frame.payload.state, this.winning));
        this.peerApplied = true; this.ready(); break;
      case 'ready':
        requireValid(this.localApplied && this.peerApplied && !this.readyReceived && this.readySent &&
          sameState(frame.payload.state, this.winning) && frame.payload.challengeResponse === this.challenge);
        this.readyReceived = true; this.complete = true; await this.hooks.complete(); break;
      default: requireValid(false);
    }
  }
  private state(): State { const s = this.winning; return { revision: s.revision, hash: s.hash, ownerWatermark: s.ownerWatermark, guestWatermark: s.guestWatermark }; }
  private async applied(): Promise<void> {
    await this.hooks.persist({ ...this.session, committed: this.winning, prepared: null }); this.localApplied = true;
    this.hooks.send('sync.applied', { state: this.state() }); this.ready();
  }
  private ready(): void {
    if (this.localApplied && this.peerApplied && !this.readySent) {
      requireValid(this.peerChallenge); this.readySent = true;
      this.hooks.send('ready', { state: this.state(), challengeResponse: this.peerChallenge });
    }
  }
}
