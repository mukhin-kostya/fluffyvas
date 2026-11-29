import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ManualClock } from '../fixtures/faults.js';
import { StatusDeadline, SystemClock, TokenBucket } from '../../src/protocol/clock.js';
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
test('sleep consumes proof and wall rollback fails closed',()=>{const source=new ManualClock(),clock=new SystemClock(source),proof=new StatusDeadline(clock);proof.acceptCorrelated(0,5000);source.shiftWall(5000);assert.equal(proof.valid(),false);source.shiftWall(-1);assert.equal(proof.valid(),false);});
test('token buckets respect exact burst boundaries',()=>{const clock=new ManualClock(),bucket=new TokenBucket(500,1000,clock);assert.equal(bucket.consume(1000),true);assert.equal(bucket.consume(),false);clock.advance(2);assert.equal(bucket.consume(),true);});
