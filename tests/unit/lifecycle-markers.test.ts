import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addEndMarker, addReplayMarker, replayMarkers } from '../../src/identity/replay-markers.js';
import type { DatabaseDraft } from '../../src/identity/database.js';
import { randomId } from '../../src/protocol/validation.js';
import { ID } from '../fixtures/protocol.js';
const now = 1000;
const end = { sessionId: ID, invitationId: null, createdAt: now, rejectUntil: now + 600_000 };
function draft(markers: unknown): DatabaseDraft {
  return { installation: { synthetic: true }, localAdmission: { synthetic: true }, session: undefined, sessionKey: undefined, replayMarkers: markers };
}
test('full valid replay metadata cannot obstruct end cleanup or evict earlier protection', () => {
  const markers = Array.from({ length: 128 }, () => ({ ...end, sessionId: randomId() }));
  const saved = draft(markers); addEndMarker(saved, end, now);
  assert.deepEqual(saved.replayMarkers, markers); assert.equal(replayMarkers(saved, now).length, 128);
  assert.throws(() => addReplayMarker(saved, end, now), { message: 'CAPACITY_REACHED' });
  assert.deepEqual(saved.installation, { synthetic: true }); assert.deepEqual(saved.localAdmission, { synthetic: true });
});
test('unreadable optional replay metadata does not block end cleanup and is replaced with bounded non-secret protection', () => {
  for (const invalid of [{ malformed: true }, [{ ...end, rejectUntil: now + 600_001 }], [{ ...end, createdAt: now + 1 }]]) {
    const saved = draft(invalid); assert.doesNotThrow(() => addEndMarker(saved, end, now));
    assert.deepEqual(replayMarkers(saved, now), [end]); assert.deepEqual(replayMarkers(saved, now + 600_000), []);
  }
});
