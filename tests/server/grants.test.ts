import test from 'node:test';
import assert from 'node:assert/strict';
import { Grants } from '../../server/src/grants.js';
import { FixtureClock } from '../fixtures/service.js';
const id = 'A'.repeat(22), key = new Uint8Array(32).fill(7);
const request = { requestId: id, installationId: id, memberId: id, ownerTokenHash: '0'.repeat(64), invitationHash: '1'.repeat(64) };
test('grant generation is signed and cannot survive a process restart even after clock rollback', () => {
    const clock = new FixtureClock(), first = new Grants(key, () => clock.wall);
    const grant = first.issue(request);
    assert.equal(first.valid(grant), true);
    assert.equal(first.valid({ ...grant, generation: 'B'.repeat(21) + 'A' }), false);
    const second = new Grants(key, () => clock.wall);
    assert.notEqual(second.epoch.generation, first.epoch.generation);
    assert.equal(second.valid(grant), false);
    clock.wall -= 500;
    const rolledBackStart = new Grants(key, () => clock.wall);
    assert.equal(rolledBackStart.valid(grant), false);
});
test('same-process backwards clock latches even without room records; correcting cannot unlatch', () => {
    const clock = new FixtureClock(), grants = new Grants(key, () => clock.wall);
    const grant = grants.issue(request);
    clock.advance(700000);
    assert.equal(grants.valid(grant), false);
    clock.wall = grant.issuedAt + 1;
    assert.throws(() => grants.checkClock());
    assert.equal(grants.epoch.clockUnsafe, true);
    clock.wall += 900000;
    assert.throws(() => grants.checkClock());
});
