import test from 'node:test';
import assert from 'node:assert/strict';
import { Bucket, OpeningLimits } from '../../server/src/limits.js';
import { FixtureClock } from '../fixtures/service.js';
test('source/global connection budgets have a separate reserved control budget', () => {
    const clock = new FixtureClock(), limits = new OpeningLimits(() => clock.mono);
    for (let i = 0; i < 8; i++)
        assert.equal(limits.open('synthetic', false), true);
    assert.equal(limits.open('synthetic', false), false);
    for (let i = 0; i < 4; i++)
        assert.equal(limits.open('synthetic', true), true);
    assert.equal(limits.open('synthetic', true), false);
    clock.advance(1000);
    assert.equal(limits.open('synthetic', true), true);
});
test('token budgets do not refill on backwards time and reject invalid costs', () => {
    const clock = new FixtureClock(), bucket = new Bucket(2, 4, () => clock.mono);
    assert.equal(bucket.take(4), true);
    assert.equal(bucket.take(), false);
    clock.advance(1000);
    assert.equal(bucket.take(2), true);
    clock.mono = 0;
    assert.equal(bucket.take(), false);
    assert.equal(bucket.take(-1), false);
    assert.equal(bucket.take(Infinity), false);
});
test('opening state is capped and idle buckets expire without consuming control capacity', () => {
    const clock = new FixtureClock(), limits = new OpeningLimits(() => clock.mono);
    for (let i = 0; i < 256; i++)
        limits.open(`synthetic-${i}`, false);
    assert.equal(limits.open('synthetic-0', true), true);
    assert.equal(limits.open('synthetic-overflow', true), false);
    clock.advance(60000);
    assert.equal(limits.open('synthetic-overflow', true), true);
});
