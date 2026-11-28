import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Invitations } from '../../src/offscreen/invitations.js';
import { ManualClock } from '../fixtures/faults.js';
import { offer, ACTOR, ID, HASH, OP } from '../fixtures/protocol.js';
import type { AnswerBundle } from '../../src/protocol/model.js';
test('one matching reply is selected; exact repeated selection does not refresh its deadline', () => {
  const clock = new ManualClock(), invitations = new Invitations(clock);
  const current = invitations.start(offer, HASH, 'owner', ACTOR, 1000);
  const reply: AnswerBundle = { ...offer, kind: 'answer', messageNo: 2, participantId: ID, installationId: ID,
    role: 'guest', offerHash: HASH, ownerFingerprint: HASH };
  assert.throws(() => invitations.select({ ...reply, offerHash: '1'.repeat(64) }, HASH), /WRONG_OFFER/);
  assert.equal(invitations.select(reply, HASH), 'new'); const deadline = current.invitation.monotonicDeadline;
  clock.advance(500); assert.equal(invitations.select(reply, HASH), 'duplicate'); assert.equal(current.invitation.monotonicDeadline, deadline);
  assert.throws(() => invitations.select({ ...reply, participantId: OP }, '1'.repeat(64)), /ANSWER_ALREADY_SELECTED/);
  clock.advance(500); assert.throws(() => invitations.check(), /EXPIRED_CODE/);
});
test('serial invitation work resolves a single owner even after a rejected action', async () => {
  const invitations = new Invitations(new ManualClock()), order: number[] = [];
  const first = invitations.exclusive(async () => { order.push(1); await Promise.resolve(); order.push(2); throw new Error('Rejected'); });
  const second = invitations.exclusive(async () => { order.push(3); });
  await assert.rejects(first); await second; assert.deepEqual(order, [1, 2, 3]);
});
