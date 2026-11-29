import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomRecovery } from '../../src/background/room-recovery.js';
test('recovery uses one owner, fixed original schedule and a total thirty-second budget', () => {
    let now = 0;
    const r = new RoomRecovery(() => now);
    r.start();
    r.start();
    const first = r.begin();
    assert.equal(first.deadline, 30000);
    assert.equal(r.due(), false);
    now = 900;
    r.finish(first);
    assert.equal(r.due(), false);
    for (const at of [1000, 3000, 7000, 15000]) {
        now = at;
        assert.equal(r.due(), true);
        const attempt = r.begin();
        assert.equal(attempt.deadline, 30000);
        assert.equal(r.due(), false);
        r.finish(attempt);
    }
    now = 29999;
    assert.equal(r.due(), false);
    assert.equal(r.expired(), false);
    now = 30000;
    assert.equal(r.expired(), true);
    assert.equal(r.due(), false);
});
test('a cancelled attempt cannot finish or extend a replacement recovery owner', () => {
    let now = 10;
    const r = new RoomRecovery(() => now);
    r.start();
    const old = r.begin();
    r.reset();
    now = 100;
    r.start();
    const current = r.begin();
    r.finish(old);
    assert.equal(r.due(), false);
    r.finish(current);
    now = 1100;
    assert.equal(r.due(), true);
    assert.equal(r.begin().deadline, 30100);
    r.reset();
    assert.equal(r.due(), false);
    assert.equal(r.expired(), false);
});
test('a repeated completion cannot finish a later attempt of the same owner', () => { let now = 0; const r = new RoomRecovery(() => now); r.start(); const first = r.begin(); r.finish(first); now = 1000; const second = r.begin(); r.finish(first); now = 3000; assert.equal(r.due(), false); r.finish(second); assert.equal(r.due(), true); });
