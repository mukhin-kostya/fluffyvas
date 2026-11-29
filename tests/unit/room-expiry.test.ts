import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomExpiry, conservativeDeadline } from '../../src/identity/room-expiry.js';
test('local expiry does not renew from reads, paused wall time or changed persisted values', () => {
    let wall = 1000000, mono = 0;
    const expiry = new RoomExpiry(() => wall, () => mono), record = { memberId: 'A'.repeat(22), lastSeenWall: wall, safeExpiryWall: wall + 600000 };
    assert.equal(expiry.remaining(record), 600000);
    mono = 300000;
    assert.equal(expiry.remaining(record), 300000);
    assert.equal(expiry.remaining(record), 300000);
    record.lastSeenWall = wall;
    record.safeExpiryWall += 1;
    assert.throws(() => expiry.remaining(record));
    record.safeExpiryWall--;
    mono = 600000;
    assert.equal(expiry.remaining(record), 0);
});
test('only fresh proof renewal advances the monotonic anchor; rollback is unsafe', () => {
    let wall = 1000000, mono = 0;
    const expiry = new RoomExpiry(() => wall, () => mono), record = { memberId: 'A'.repeat(22), lastSeenWall: wall, safeExpiryWall: wall + 600000 };
    expiry.remaining(record);
    wall += 10000;
    mono += 10000;
    record.lastSeenWall = wall;
    record.safeExpiryWall = wall + 600000;
    assert.equal(expiry.remaining(record), 590000);
    assert.equal(expiry.renew(record), 600000);
    wall--;
    assert.throws(() => expiry.remaining(record));
});
test('service remaining lifetime is anchored to local request issuance', () => {
    assert.equal(conservativeDeadline(100, 600000, 1000000, 600), 1599500);
    assert.throws(() => conservativeDeadline(601, 600000, 1000000, 600));
});
