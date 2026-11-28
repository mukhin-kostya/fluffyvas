import { LocalDatabase } from '../../src/identity/database.js';
import { CertificateStore, certificateFingerprint } from '../../src/identity/certificates.js';
import { installationId } from '../../src/identity/installation.js';
import { FaultSwitch } from './faults.js';
import { ID, ACTOR } from './protocol.js';
import { Coordinator } from '../../src/offscreen/coordinator.js';
import { DomainError } from '../../src/protocol/errors.js';
import { controls, controlledRtc } from './controlled-rtc.js';
import type { Operation } from '../../src/protocol/model.js';
import { LocalAdmissionStore } from '../../src/identity/local-admission.js';
import { ReplayMarkerStore, addReplayMarker } from '../../src/identity/replay-markers.js';
import { ManualClock } from './faults.js';
import { decodeBundle, encodeBundle } from '../../src/protocol/manual-codec.js';
// Deterministic native transport fixture: assert the production discovery configuration,
// then gather host candidates only. External STUN/network acceptance remains separate.
const coordinator = new Coordinator(undefined, undefined, undefined, undefined, controlledRtc);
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
  state: () => coordinator.state().status.state,
  blank: () => coordinator.session?.committed.grid.every(value => value === 0) === true,
  leave: () => coordinator.leave(),
  async cleared() { const snapshot = await coordinator.database.snapshot(); return snapshot.session === undefined && snapshot.sessionKey === undefined; },
};
let rememberedOperation: Operation | null = null;
const canvas = {
  controls,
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
Object.defineProperty(globalThis, '__fluffyvasTest', {
  value: Object.freeze({ ready: true, databaseProbe, certificateProbe, admissionProbe, markerProbe, pairing, canvas }), writable: false, configurable: false,
});
declare global { var __fluffyvasTest: { ready: boolean; databaseProbe: typeof databaseProbe; certificateProbe: typeof certificateProbe;
  admissionProbe: typeof admissionProbe; markerProbe: typeof markerProbe; pairing: typeof pairing; canvas: typeof canvas }; }
export {};
