import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ManualClock } from '../fixtures/faults.js';
import { PeerReadiness } from '../../src/protocol/readiness.js';
import { StatusDeadline, SystemClock, TokenBucket, WorkAttempt } from '../../src/protocol/clock.js';
import { ID } from '../fixtures/protocol.js';
import { ConnectionStateMachine } from '../../src/protocol/connection.js';
test('proof expires five seconds after issuance even when pong arrives late', () => {
  const clock = new ManualClock(), readiness = new PeerReadiness(clock);
  readiness.markSynchronized(); const challenge = readiness.issue(1);
  clock.advance(4000); assert.equal(readiness.acceptPong(1, challenge.nonce, 1), 'fresh');
  assert.equal(readiness.remainingMs(), 1000); clock.advance(1000); assert.equal(readiness.ready(), false);
  assert.equal(readiness.acceptPong(1, challenge.nonce, 1), 'stale');
});
test('old challenge cannot unlock a recovery attempt; outstanding challenge memory is bounded', () => {
  const clock = new ManualClock(), readiness = new PeerReadiness(clock);
  readiness.markSynchronized(); const old = readiness.issue(1); clock.advance(1); readiness.invalidate();
  assert.equal(readiness.acceptPong(1, old.nonce, 1), 'stale'); assert.equal(readiness.ready(), false);
  const fresh = readiness.issue(2); assert.throws(() => readiness.acceptPong(2, ID, 2));
  readiness.acceptPong(2, fresh.nonce, 2); assert.equal(readiness.ready(), true);
  for (let n = 3; n <= 7; n++) readiness.issue(n);
  assert.throws(() => readiness.issue(8)); clock.advance(5000); assert.doesNotThrow(() => readiness.issue(8));
});
test('sleep and wall rollback lock readiness even without timer callbacks', () => {
  const source = new ManualClock(), clock = new SystemClock(source), readiness = new PeerReadiness(clock);
  readiness.markSynchronized(); const c = readiness.issue(1); readiness.acceptPong(1, c.nonce, 1);
  source.shiftWall(5000); assert.equal(readiness.ready(), false);
  const next = readiness.issue(2); readiness.acceptPong(2, next.nonce, 2); assert.equal(readiness.ready(), true);
  source.shiftWall(-1); assert.equal(readiness.ready(), false); assert.equal(readiness.ready(), false);
});
test('correlated UI proof uses request issue time; delayed or older replies cannot renew it', () => {
  const clock = new ManualClock(), deadline = new StatusDeadline(clock);
  clock.advance(4000); deadline.acceptCorrelated(0, 5000); assert.equal(deadline.remainingMs(), 1000);
  clock.advance(1000); assert.equal(deadline.valid(), false);
  deadline.acceptCorrelated(5000, 1000); clock.advance(1000); assert.equal(deadline.valid(), false);
  assert.equal(deadline.acceptCorrelated(0, 5000), false); assert.equal(deadline.valid(), false);
  // An unsolicited state event has no issue-time correlation and only invalidates.
  deadline.invalidate(); assert.equal(deadline.valid(), false);
  assert.equal(deadline.acceptCorrelated(5000, 5000), false);
  clock.advance(1); assert.equal(deadline.acceptCorrelated(6001, 1000), true);
  clock.advance(100); deadline.invalidate();
  assert.equal(deadline.acceptCorrelated(6001, 5000), false); assert.equal(deadline.valid(), false);
});
test('work attempts and token buckets have exact duration/burst boundaries', () => {
  const clock = new ManualClock(), work = new WorkAttempt('a', clock), bucket = new TokenBucket(500, 1000, clock);
  assert.equal(bucket.consume(1000), true); assert.equal(bucket.consume(), false);
  clock.advance(2); assert.equal(bucket.consume(), true); assert.throws(() => work.check('b'));
  clock.advance(29998); assert.throws(() => work.check('a'));
  const cancelled = new WorkAttempt('c', clock); cancelled.cancel(); assert.throws(() => cancelled.check('c'));
});
test('only synchronized fresh proof promotes the explicit connection state', () => {
  const clock = new ManualClock(), connection = new ConnectionStateMachine(clock);
  const first = connection.begin('gathering-offer'); connection.check(first);
  const second = connection.begin('connecting'); assert.throws(() => connection.check(first)); connection.check(second);
  connection.synchronized(); assert.equal(connection.status().state, 'synchronizing');
  const challenge = connection.readiness.issue(1); connection.readiness.acceptPong(1, challenge.nonce, 1);
  assert.equal(connection.status().state, 'connected'); clock.advance(5000);
  assert.equal(connection.status().state, 'reconnecting'); assert.equal(connection.status().proofExpiresInMs, 0);
  connection.lock('PROTOCOL_VIOLATION'); assert.equal(connection.status().state, 'error');
});

test('clock rollback cannot interrupt the lock/cleanup path itself', () => {
  const source = new ManualClock(), clock = new SystemClock(source), connection = new ConnectionStateMachine(clock);
  source.shiftWall(-1000);
  assert.doesNotThrow(() => connection.lock('RECOVERY_EXPIRED'));
  assert.equal(connection.status().state, 'error'); assert.equal(connection.status().proofExpiresInMs, 0);
});
