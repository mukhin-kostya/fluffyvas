import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canvasPair } from '../fixtures/canvas.js';
import { reconcile, recoverySummary } from '../../src/protocol/recovery.js';
import { ContinuityAttempt } from '../../src/offscreen/reconnect.js';
import { ManualClock } from '../fixtures/faults.js';
import { PeerReadiness } from '../../src/protocol/readiness.js';
import { ACTOR } from '../fixtures/protocol.js';
test('same committed records discard prepared-only work without promoting it', async () => {
  const pair = await canvasPair();
  try {
    await pair.owner.propose([{ index: 0, color: 2 }]); await pair.deliver();
    for (const role of ['owner', 'guest'] as const) {
      const result = await reconcile(pair.records[role], recoverySummary(pair.records[role === 'owner' ? 'guest' : 'owner']));
      assert.equal(result.committed.revision, 0); assert.equal(result.discarded, true);
    }
  } finally { pair.close(); }
});
test('only an owner durable commit advances a lagging prepared guest; final-ack loss never rolls back', async () => {
  const pair = await canvasPair();
  try {
    await pair.owner.propose([{ index: 0, color: 2 }]); await pair.deliver(); await pair.deliver();
    const guest = await reconcile(pair.records.guest, recoverySummary(pair.records.owner));
    assert.equal(guest.committed.revision, 1); assert.equal(guest.committed.grid[0], 2);
    const owner = await reconcile(pair.records.owner, recoverySummary(pair.records.guest));
    assert.equal(owner.committed.hash, guest.committed.hash);
    await pair.deliver();
    const final = await reconcile(pair.records.owner, recoverySummary(pair.records.guest));
    assert.equal(final.committed.revision, 1); assert.equal(final.discarded, false);
  } finally { pair.close(); }
});
test('guest future claims, missing preparation, divergent hashes and invented history fail closed', async () => {
  const pair = await canvasPair();
  try {
    await pair.owner.propose([{ index: 0, color: 2 }]); await pair.deliver(); await pair.deliver();
    await assert.rejects(reconcile({ ...pair.records.owner, committed: pair.records.guest.committed, prepared: pair.records.guest.prepared }, recoverySummary({ ...pair.records.guest, committed: pair.records.owner.committed, prepared: null })), { code: 'STATE_MISMATCH' });
    await assert.rejects(reconcile({ ...pair.records.guest, prepared: null }, recoverySummary(pair.records.owner)), { code: 'STATE_MISMATCH' });
    const summary = recoverySummary(pair.records.guest); summary.committed.hash = '1'.repeat(64);
    await assert.rejects(reconcile(pair.records.owner, summary), { code: 'STATE_MISMATCH' });
    const malformed = recoverySummary(pair.records.guest); malformed.prepared!.actorId = ACTOR;
    await assert.rejects(reconcile(pair.records.owner, malformed), { code: 'STATE_MISMATCH' });
  } finally { pair.close(); }
});
test('quiescent continuity keeps the channel sequence, rejects pre-lock proof, and has one bounded owner', () => {
  const clock = new ManualClock(), proof = new PeerReadiness(clock), attempt = new ContinuityAttempt(clock);
  proof.markSynchronized(); const old = proof.issue(5); proof.acceptPong(5, old.nonce, 5);
  assert.equal(attempt.enter(false), true); proof.invalidate(); clock.advance(1);
  assert.equal(proof.acceptPong(5, old.nonce, 5), 'stale');
  const fresh = proof.issue(6); assert.equal(attempt.enter(false), false);
  proof.acceptPong(6, fresh.nonce, 6); assert.equal(proof.ready(), true);
  attempt.complete(); assert.equal(attempt.active, false);
  assert.equal(attempt.enter(true), false);
  assert.equal(attempt.enter(false), true); clock.advance(30_000); assert.equal(attempt.expired(), true);
});
