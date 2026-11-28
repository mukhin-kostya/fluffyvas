import { LocalDatabase } from '../../src/identity/database.js';
import { CertificateStore, certificateFingerprint } from '../../src/identity/certificates.js';
import { installationId } from '../../src/identity/installation.js';
import { FaultSwitch } from './faults.js';
import { ID, ACTOR } from './protocol.js';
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
Object.defineProperty(globalThis, '__fluffyvasTest', {
  value: Object.freeze({ ready: true, databaseProbe, certificateProbe }), writable: false, configurable: false,
});
declare global { var __fluffyvasTest: { ready: boolean; databaseProbe: typeof databaseProbe; certificateProbe: typeof certificateProbe }; }
export {};
