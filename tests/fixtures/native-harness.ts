import { LocalDatabase } from '../../src/identity/database.js';
import { CertificateStore, certificateFingerprint } from '../../src/identity/certificates.js';
import { installationId } from '../../src/identity/installation.js';
import { FaultSwitch } from './faults.js';
import { ID, ACTOR } from './protocol.js';
import { Coordinator } from '../../src/offscreen/coordinator.js';
import { DomainError } from '../../src/protocol/errors.js';
import { ValidationError } from '../../src/protocol/validation.js';
import { NativeRtc } from '../../src/offscreen/rtc-adapter.js';
import { controls, controlledRtc } from './controlled-rtc.js';
import type { Operation, Session } from '../../src/protocol/model.js';
import { LocalAdmissionStore } from '../../src/identity/local-admission.js';
import { ReplayMarkerStore, addReplayMarker } from '../../src/identity/replay-markers.js';
import { SystemClock } from '../../src/protocol/clock.js';
import { ExpiryStore } from '../../src/identity/expiry.js';
import { blankSnapshot } from '../../src/protocol/grid.js';
import { operationDigest } from '../../src/protocol/digests.js';
import { prepareOperation } from '../../src/protocol/sequencer.js';
import { ManualClock } from './faults.js';
import { decodeBundle, encodeBundle } from '../../src/protocol/manual-codec.js';
// Deterministic native transport fixture: assert the production discovery configuration,
// then gather host candidates only. External STUN/network acceptance remains separate.
let coordinator = new Coordinator(undefined, undefined, undefined, undefined, controlledRtc);
const pairing = {
  async create() { await coordinator.initialize();
    const result = await coordinator.handle('popup', { channelId: ID, messageNo: 1 }, { type: 'pair.create', payload: { consent: true } });
    if (!('code' in result)) throw new Error('Expected code'); return result.code;
  },
  async acceptOffer(code: string) { const result = await coordinator.handle('popup', { channelId: ID, messageNo: 2 }, { type: 'pair.acceptOffer', payload: { consent: true, code } });
    if (!('code' in result)) throw new Error('Expected code'); return result.code;
  },
  async acceptReply(code: string) { await coordinator.handle('popup', { channelId: ID, messageNo: 3 }, { type: 'pair.acceptReply', payload: { code } }); },
  async wrongReply(code: string) {
    const decoded = await decodeBundle(code, Date.now());
    const altered = encodeBundle({ ...decoded.bundle, offerHash: '0'.repeat(64), ownerFingerprint: '0'.repeat(64) });
    try { await pairing.acceptReply(altered); return 'ACCEPTED'; } catch (error) { return error instanceof DomainError ? error.code : 'UNEXPECTED'; }
  },
  async rejected(code: string) { try { await pairing.acceptOffer(code); return 'ACCEPTED'; } catch (error) { return error instanceof DomainError ? error.code : 'UNEXPECTED'; } },
  async failedAcceptOffer(code: string) {
    await coordinator.dispose();
    coordinator = new Coordinator(undefined, undefined, undefined, undefined, (role, key, hooks, clock) => {
      const rtc = controlledRtc(role, key, hooks, clock);
      rtc.localDescription = async () => {
        // Inject the adapter's cancellation result after its failure callback. The
        // actual coordinator has already admitted the offer and applied native SDP.
        hooks.failed(); await Promise.resolve(); throw new DomainError('STALE_ATTEMPT');
      };
      return rtc;
    });
    await coordinator.initialize();
    const result = await pairing.rejected(code);
    return { result, error: coordinator.state().status.error, state: pairing.state(),
      cleared: await pairing.cleared(), repeat: await pairing.rejected(code) };
  },
  sequence: () => ({ busy: (coordinator as unknown as { inbound: { active: boolean } | null }).inbound?.active ?? false }),
  state: () => coordinator.state().status.state,
  blank: () => coordinator.session?.committed.grid.every(value => value === 0) === true,
  leave: () => coordinator.leave(),
  async cleared() { const snapshot = await coordinator.database.snapshot(); return snapshot.session === undefined && snapshot.sessionKey === undefined; },
};
let rememberedOperation: Operation | null = null;
const canvas = {
  controls,
  async denied() {
    const session = coordinator.session;
    try {
      await coordinator.handle('overlay', { channelId: ID, messageNo: 14 }, { type: 'draw.propose', payload: {
        leaseId: 'A'.repeat(43), sessionId: session?.sessionId ?? ID, generation: session?.lastAuthenticatedGeneration ?? 0, cells: [{ index: 0, color: 2 }],
      } }); return false;
    } catch (error) { if (!(error instanceof DomainError) && !(error instanceof ValidationError)) throw error; return true; }
  },
  remember() { rememberedOperation = structuredClone(controls.operation() ?? null); },
  async repeatOperation(stale = false) {
    const operation = stale ? rememberedOperation : controls.operation(); if (!operation) throw new Error('No test operation');
    const payload = structuredClone(operation);
    (coordinator as unknown as { send(type: 'proposal', payload: Operation): number }).send('proposal', payload);
  },
  async durable() { const stored = await coordinator.database.snapshot();
    const session = stored.session as import('../../src/protocol/model.js').Session;
    return { committed: session.committed.revision, prepared: session.prepared?.revision ?? null,
      visible: coordinator.state().canvas?.kind === 'snapshot' ? coordinator.state().canvas!.value.revision : -1 };
  },
  async drawResult() { try { await canvas.draw([{ index: 42, color: 2 }]); return 'ACCEPTED'; }
    catch (error) { return error instanceof DomainError ? error.code : 'UNEXPECTED'; } },
  async draw(cells: { index: number; color: number }[]) {
    const session = coordinator.session; if (!session) throw new Error('Missing native fixture session');
    await coordinator.handle('overlay', { channelId: ID, messageNo: 4 }, { type: 'draw.propose', payload: {
      leaseId: 'A'.repeat(43), sessionId: session.sessionId, generation: session.lastAuthenticatedGeneration, cells,
    } });
  },
  pixel(index: number) {
    const output = coordinator.state().canvas;
    return output?.kind === 'snapshot' ? Number(output.value.pixels[index]) : -1;
  },
  state() { const session = coordinator.session; if (!session) throw new Error('Missing native fixture session');
    const value = session.committed; return { revision: value.revision, hash: value.hash, ownerWatermark: value.ownerWatermark, guestWatermark: value.guestWatermark }; },
};
type RecordFault = 'valid' | 'missing-key' | 'missing-session' | 'expired' | 'rollback' | 'bad-pin' | 'bad-grid' | 'bad-counter' | 'bad-prepared' | 'renew-fault';
const recovery = {
  async expireProbe() {
    await coordinator.dispose(); const source = new ManualClock(); source.shiftWall(Date.now() - source.wallNow());
    coordinator = new Coordinator(undefined, undefined, undefined, new SystemClock(source), controlledRtc); await coordinator.initialize();
    source.advance(600_001);
    await coordinator.handle('popup', { channelId: ID, messageNo: 15 }, { type: 'view.read', payload: {} });
    return { cleared: await pairing.cleared(), error: coordinator.state().status.error };
  },
  async rollbackProbe() {
    await coordinator.dispose(); const source = new ManualClock(); source.shiftWall(Date.now() - source.wallNow());
    coordinator = new Coordinator(undefined, undefined, undefined, new SystemClock(source), controlledRtc); await coordinator.initialize();
    source.shiftWall(-1000);
    await coordinator.handle('popup', { channelId: ID, messageNo: 12 }, { type: 'view.read', payload: {} });
    return { cleared: await pairing.cleared(), canvas: coordinator.state().canvas === null, error: coordinator.state().status.error };
  },
  async leaveFaultProbe() {
    await coordinator.dispose(); const faults = new FaultSwitch();
    coordinator = new Coordinator(new LocalDatabase(indexedDB, faults), undefined, undefined, undefined, controlledRtc); await coordinator.initialize();
    faults.failOnce('before-commit'); let first = 'ACCEPTED';
    try { await coordinator.leave(); } catch (error) { first = error instanceof DomainError ? error.code : 'UNEXPECTED'; }
    const retainedAfterFailure = !(await pairing.cleared()), locked = coordinator.state().status.state === 'error';
    await coordinator.leave();
    const stored = await coordinator.database.snapshot();
    return { first, retainedAfterFailure, locked, clearedAfterRetry: stored.session === undefined && stored.sessionKey === undefined,
      installationPreserved: stored.installation !== undefined, admissionPreserved: stored.localAdmission !== undefined };
  },
  async cancelCreate(turns: number) {
    await coordinator.initialize();
    const pending = coordinator.handle('popup', { channelId: ID, messageNo: 11 }, { type: 'pair.create', payload: { consent: true } });
    for (let n = 0; n < turns; n++) await Promise.resolve();
    await coordinator.leave();
    let result = 'ACCEPTED'; try { await pending; } catch (error) { result = error instanceof DomainError ? error.code : 'UNEXPECTED'; }
    const stored = await coordinator.database.snapshot();
    return { result, cleared: stored.session === undefined && stored.sessionKey === undefined, state: coordinator.state().status.state };
  },
  async rejected(code: string) {
    try { await coordinator.handle('popup', { channelId: ID, messageNo: 10 }, { type: 'pair.resumeReply', payload: { code } }); return 'ACCEPTED'; }
    catch (error) { return error instanceof DomainError ? error.code : 'UNEXPECTED'; }
  },
  error: () => coordinator.state().status.error,
  mode: () => coordinator.state().status.retryMode,
  retention: () => coordinator.session?.recoveryExpiresAt ?? 0,
  async cancel() { await coordinator.handle('popup', { channelId: ID, messageNo: 13 }, { type: 'pair.cancel', payload: {} }); },
  async withoutRetry() {
    try { await coordinator.handle('popup', { channelId: ID, messageNo: 9 }, { type: 'pair.resumeOffer', payload: {} }); return 'ACCEPTED'; }
    catch (error) { return error instanceof DomainError ? error.code : 'UNEXPECTED'; }
  },
  async recordProbe(mode: RecordFault) {
    const faults = new FaultSwitch(), database = new LocalDatabase(indexedDB, faults), clock = new ManualClock();
    await database.atomic(draft => { draft.session = undefined; draft.sessionKey = undefined; });
    const installation = await installationId(database), now = clock.wallNow();
    const key = await new CertificateStore(database).create(ID, ID, 'owner', now);
    const session: Session = { sessionId: ID, ownerParticipantId: ID, guestParticipantId: ACTOR, ownerInstallationId: installation,
      guestInstallationId: ACTOR, role: 'owner', localFingerprint: key.fingerprint, peerFingerprint: '1'.repeat(64), established: true,
      issuedGeneration: 0, lastAuthenticatedGeneration: 0, lastMutualContactWallTime: now, recoveryExpiresAt: key.retentionDeadline,
      lastSeenWallTime: now, nextLocalCounter: 1, committed: await blankSnapshot(ID), prepared: null };
    if (mode === 'bad-prepared') {
      const value = { actorId: ID, counter: 1, operationId: ACTOR, cells: [[0, 2]] as const };
      const operation = { ...value, operationDigest: await operationDigest(ID, value) };
      session.prepared = await prepareOperation(session, operation); session.nextLocalCounter = 2; session.prepared.grid[0] = 7;
    }
    if (mode === 'bad-grid') session.committed.grid[0] = 7;
    if (mode === 'bad-counter') session.nextLocalCounter = 0;
    if (mode === 'rollback') session.lastSeenWallTime = now + 1;
    await database.atomic(draft => { draft.session = mode === 'missing-session' ? undefined : session;
      if (mode === 'missing-key') draft.sessionKey = undefined;
      if (mode === 'bad-pin') draft.sessionKey = { ...key, fingerprint: '0'.repeat(64) };
    });
    if (mode === 'expired') clock.advance(600_000);
    const expiry = new ExpiryStore(database, clock); let accepted = false;
    try {
      const hydrated = await expiry.hydrate(installation); accepted = !!hydrated;
      if (mode === 'renew-fault' && hydrated) {
        clock.advance(1000); faults.failOnce('before-commit');
        try { await expiry.renew(hydrated.session, hydrated.key, () => true); } catch { /* Expected atomic abort. */ }
        const saved = await database.snapshot();
        const unchanged = (saved.session as Session).recoveryExpiresAt === session.recoveryExpiresAt &&
          (saved.sessionKey as import('../../src/protocol/model.js').SessionKey).retentionDeadline === key.retentionDeadline;
        const renewed = await expiry.renew(hydrated.session, hydrated.key, () => true);
        accepted = unchanged && renewed.session.recoveryExpiresAt === now + 601_000 && renewed.key.retentionDeadline === renewed.session.recoveryExpiresAt;
      }
    } catch { /* Unsafe records must be purged before hydration. */ }
    const saved = await database.snapshot(), cleared = saved.session === undefined && saved.sessionKey === undefined;
    await database.atomic(draft => { draft.session = undefined; draft.sessionKey = undefined; }); await database.close();
    return { accepted, cleared };
  },
  async restart() { await coordinator.dispose(); coordinator = new Coordinator(undefined, undefined, undefined, undefined, controlledRtc); await coordinator.initialize(); },
  identity() { const session = coordinator.session; if (!session) throw new Error('Missing test session');
    return { localPin: session.localFingerprint, peerPin: session.peerFingerprint, generation: session.lastAuthenticatedGeneration, issued: session.issuedGeneration };
  },
  async offer() { await coordinator.handle('popup', { channelId: ID, messageNo: 5 }, { type: 'session.retry', payload: {} });
    const result = await coordinator.handle('popup', { channelId: ID, messageNo: 6 }, { type: 'pair.resumeOffer', payload: {} });
    if (!('code' in result)) throw new Error('Expected recovery offer'); return result.code;
  },
  async reply(code: string) {
    if ((await decodeBundle(code, Date.now())).bundle.kind === 'resume-offer')
      await coordinator.handle('popup', { channelId: ID, messageNo: 7 }, { type: 'session.retry', payload: {} });
    const result = await coordinator.handle('popup', { channelId: ID, messageNo: 8 }, { type: (await decodeBundle(code, Date.now())).bundle.kind === 'resume-offer' ? 'pair.resumeReply' : 'pair.acceptReply', payload: { code } });
    return 'code' in result ? result.code : '';
  },
};
// This entry is bundled only into .test-build, never the installed extension.
async function databaseProbe() {
  const faults = new FaultSwitch(), database = new LocalDatabase(indexedDB, faults);
  const id = await installationId(database); const stable = (await installationId(database)) === id;
  await database.atomic(draft => { draft.localAdmission = { generationStarts: [], invalidImports: [], lastSeenClock: 100 }; });
  const rollback: boolean[] = [];
  for (const stage of ['before-write', 'before-commit'] as const) {
    faults.failOnce(stage);
    try { await database.atomic(draft => { draft.installation = undefined; draft.localAdmission = undefined; }); } catch { /* Expected. */ }
    const snapshot = await database.snapshot(); rollback.push(snapshot.installation !== undefined && snapshot.localAdmission !== undefined);
  }
  await database.atomic(draft => { draft.session = { test: true }; draft.sessionKey = { test: true }; });
  await database.atomic(draft => { draft.session = undefined; draft.sessionKey = undefined; });
  const after = await database.snapshot();
  await database.close();
  return { stable, rollback, installationPreserved: after.installation !== undefined, admissionPreserved: after.localAdmission !== undefined,
    sessionDeleted: after.session === undefined && after.sessionKey === undefined };
}
async function certificateProbe() {
  const database = new LocalDatabase();
  const store = new CertificateStore(database), now = Date.now();
  const key = await store.create(ID, ACTOR, 'owner', now);
  await database.close();
  const restored = await store.load(ID, ACTOR, 'owner', Date.now(), key.fingerprint);
  const pins: string[] = [];
  for (let i = 0; i < 2; i++) {
    const pc = new RTCPeerConnection({ iceServers: [], certificates: [restored.localCertificate] });
    try {
      pc.createDataChannel('fluffyvas-v1', { ordered: true });
      const offer = await pc.createOffer();
      const match = /a=fingerprint:sha-256 ([0-9A-Fa-f:]+)/.exec(offer.sdp ?? '');
      pins.push((match?.[1] ?? '').replace(/:/g, '').toLowerCase());
    } finally { pc.close(); }
  }
  let mismatchRejected = false;
  try { await store.load(ID, ACTOR, 'guest', Date.now(), key.fingerprint); } catch { mismatchRejected = true; }
  await database.atomic(draft => { draft.sessionKey = undefined; }); await database.close();
  return { native: restored.localCertificate instanceof RTCCertificate,
    sameFingerprint: certificateFingerprint(restored.localCertificate) === key.fingerprint,
    replacementPinsStable: pins.every(pin => pin === key.fingerprint), mismatchRejected };
}
async function admissionProbe() {
  const clock = new ManualClock(), database = new LocalDatabase(), admission = new LocalAdmissionStore(database, clock);
  for (let i = 0; i < 3; i++) await admission.generation();
  let generationBlocked = false;
  try { await admission.generation(); } catch { generationBlocked = true; }
  for (let i = 0; i < 5; i++) { await admission.checkImport(); await admission.invalidImport(); }
  let importsBlocked = false; try { await admission.checkImport(); } catch { importsBlocked = true; }
  const restarted = new LocalAdmissionStore(database, clock), initial = await restarted.read();
  clock.advance(1000); const next = await restarted.read();
  clock.advance(59_000); const expired = await restarted.read();
  await restarted.generation(); clock.shiftWall(-1000);
  const fallback = await restarted.read(); clock.advance(1000); const fallbackNext = await restarted.read();
  clock.advance(59_000); const fallbackExpired = await restarted.read();
  await database.close();
  return { generationBlocked, importsBlocked, restartPreserved: initial.generationWaitMs === 60_000 && initial.invalidImportWaitMs === 60_000,
    blockedDidNotExtend: next.generationWaitMs === 59_000, expired: expired.generationWaitMs === 0 && expired.invalidImportWaitMs === 0,
    rollbackBounded: fallback.generationWaitMs === 60_000 && fallbackNext.generationWaitMs === 59_000 && fallbackExpired.generationWaitMs === 0 };
}
async function markerProbe() {
  const database = new LocalDatabase(), markers = new ReplayMarkerStore(database), now = Date.now();
  await database.atomic(draft => { addReplayMarker(draft, { invitationId: ID, sessionId: ACTOR, createdAt: now, rejectUntil: now + 600_000 }, now); });
  let rejected = false; try { await markers.check(ID, ACTOR, now); } catch { rejected = true; }
  await markers.check(ID, ACTOR, now + 600_000);
  await database.close(); return { rejected, expired: true };
}
async function networkProbe() {
  const database = new LocalDatabase(), key = await new CertificateStore(database).create(ID, ID, 'owner', Date.now());
  let pc: RTCPeerConnection | null = null, channel: RTCDataChannel | null = null;
  const rtc = new NativeRtc('owner', key, { async opened() {}, frame() {}, lost() {}, failed() {}, violation() {} }, undefined, configuration => {
    const created = new RTCPeerConnection(configuration); pc = created;
    const create = created.createDataChannel.bind(created);
    created.createDataChannel = (label, options) => { channel = create(label, options); return channel; }; return created;
  });
  if (!pc || !channel) throw new Error('Native configuration absent');
  const native = pc as RTCPeerConnection, data = channel as RTCDataChannel;
  const result = { ice: native.getConfiguration().iceServers?.flatMap(server => typeof server.urls === 'string' ? [server.urls] : server.urls), transceivers: native.getTransceivers().length,
    label: data.label, ordered: data.ordered, negotiated: data.negotiated, lifetime: data.maxPacketLifeTime, retries: data.maxRetransmits };
  rtc.close(); await database.atomic(draft => { draft.sessionKey = undefined; }); await database.close(); return result;
}
Object.defineProperty(globalThis, '__fluffyvasTest', {
  value: Object.freeze({ ready: true, networkProbe, databaseProbe, certificateProbe, admissionProbe, markerProbe, pairing, canvas, recovery }), writable: false, configurable: false,
});
declare global { var __fluffyvasTest: { ready: boolean; networkProbe: typeof networkProbe; databaseProbe: typeof databaseProbe; certificateProbe: typeof certificateProbe;
  admissionProbe: typeof admissionProbe; markerProbe: typeof markerProbe; pairing: typeof pairing; canvas: typeof canvas; recovery: typeof recovery }; }
export {};
