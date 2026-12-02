import test from 'node:test';
import assert from 'node:assert/strict';
import { pendingAdmission, memberRecord } from '../../src/identity/room-record.js';
import { blankGrid } from '../../shared/grid.js';
const id = 'A'.repeat(22), token = 'A'.repeat(43), wall = 1000000;
const pending = { v: 2, kind: 'create', requestId: id, installationId: id, memberId: id, memberToken: token, invitationSecret: 'ABC123', invitationHash: '0'.repeat(64), roomId: null, grant: null, createdAtWall: wall, attemptStartedAtWall: wall, workDeadlineWall: wall + 30000, safeExpiryWall: wall + 600000, lastSeenWall: wall, lastAttempt: 0 };
test('private pending journal has exact fields, bounded original deadlines and transient guest secrets', () => {
    assert.equal(pendingAdmission(pending).lastAttempt, 0);
    for (const patch of [{ extra: true }, { workDeadlineWall: wall + 30001 }, { safeExpiryWall: wall + 600001 }, { lastSeenWall: wall - 1 }, { kind: 'join', roomId: id }, { kind: 'create', invitationSecret: null }])
        assert.throws(() => pendingAdmission({ ...pending, ...patch }));
    const guest = { ...pending, kind: 'join', roomId: id, invitationSecret: null };
    assert.equal(pendingAdmission(guest).invitationSecret, null);
});
test('selected journal validates grid digests and cannot acquire counters without receipts', () => {
    const grid = blankGrid(id), member = { v: 2, roomId: id, memberId: id, installationId: id, role: 'creator', memberToken: token, lastAttempt: 1, lastCounter: 0, lastReceipt: null, outstanding: null, safeExpiryWall: wall + 600000, lastSeenWall: wall, retryRequired: false, invitationSecret: 'ABC123', invitationExpiresAt: wall + 600000, head: grid, confirmed: grid };
    assert.equal(memberRecord(member).head.revision, 0);
    for (const patch of [{ lastCounter: 1 }, { head: { ...grid, hash: '0'.repeat(64) } }, { confirmed: { ...grid, revision: 1 } }, { invitationExpiresAt: null }, { role: 'partner' }])
        assert.throws(() => memberRecord({ ...member, ...patch }));
});
