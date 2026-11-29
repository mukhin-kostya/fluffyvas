import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { Store } from '../../server/src/store.js';
import { Grants, randomId, randomToken, tokenHash } from '../../server/src/grants.js';
import { Admission } from '../../server/src/admission.js';
import { FixtureClock } from '../fixtures/service.js';
async function fixture() {
    const directory = await mkdtemp(path.join(tmpdir(), 'fluffyvas-admission-')), clock = new FixtureClock(), key = new Uint8Array(32).fill(3);
    const store = new Store(path.join(directory, 'state.sqlite')), grants = new Grants(key, () => clock.wall), admission = new Admission(store, grants);
    return { store, grants, admission, clock, key, async close() { store.close(); grants.close(); await rm(directory, { recursive: true, force: true }); } };
}
function intent() { const memberToken = randomToken(), invitationSecret = randomToken(); return { memberToken, invitationSecret, request: { requestId: randomId(), installationId: randomId(), memberId: randomId(), ownerTokenHash: tokenHash(memberToken), invitationHash: tokenHash(invitationSecret) } }; }
test('prepare replay preserves grant/deadline, commit is atomic, and first eligible guest wins', async () => {
    const f = await fixture();
    try {
        const owner = intent(), g = f.admission.prepare(owner.request);
        assert.deepEqual(f.admission.prepare(owner.request), g);
        assert.throws(() => f.admission.prepare({ ...owner.request, invitationHash: '0'.repeat(64) }));
        const first = f.admission.commit(g.roomId, { grant: g, memberToken: owner.memberToken, connectionAttempt: 1 });
        assert.equal(first.role, 'creator');
        assert.equal(f.store.getPrepare(g.requestId)?.committed, true);
        const originalExpiry = first.room.invitationExpiresAt;
        const again = f.admission.commit(g.roomId, { grant: g, memberToken: owner.memberToken, connectionAttempt: 2 });
        assert.equal(again.room.invitationExpiresAt, originalExpiry);
        const candidates = Array.from({ length: 20 }, () => { const guest = intent(); return { requestId: guest.request.requestId, installationId: guest.request.installationId, memberId: guest.request.memberId, memberToken: guest.memberToken, invitationSecret: owner.invitationSecret, connectionAttempt: 1 }; });
        let admitted = 0;
        for (const request of candidates) {
            try {
                f.admission.join(g.roomId, request);
                admitted++;
            }
            catch { }
        }
        assert.equal(admitted, 1);
        assert.equal(f.store.getRoom(g.roomId)?.invitationHash, null);
        assert.equal(f.admission.join(g.roomId, { ...candidates[0]!, connectionAttempt: 2 }).member.memberId, candidates[0]!.memberId);
    }
    finally {
        await f.close();
    }
});
test('consumed creation authorization cannot silently replace a missing room', async () => {
    const f = await fixture();
    try {
        const owner = intent(), g = f.admission.prepare(owner.request);
        f.admission.commit(g.roomId, { grant: g, memberToken: owner.memberToken, connectionAttempt: 1 });
        f.store.transaction(() => f.store.deleteRoom(g.roomId));
        assert.throws(() => f.admission.commit(g.roomId, { grant: g, memberToken: owner.memberToken, connectionAttempt: 2 }));
        assert.equal(f.store.getRoom(g.roomId), null);
        const fresh = intent(), other = f.admission.prepare(fresh.request);
        f.store.transaction(() => f.store.deletePrepare(other.requestId));
        assert.throws(() => f.admission.commit(other.roomId, { grant: other, memberToken: fresh.memberToken, connectionAttempt: 1 }));
    }
    finally {
        await f.close();
    }
});
test('Leave-before-commit and old-generation replay cannot recreate data after metadata GC', async () => {
    const f = await fixture();
    try {
        const owner = intent(), g = f.admission.prepare(owner.request);
        f.admission.end(g.roomId, { requestId: randomId(), memberId: g.memberId, memberToken: owner.memberToken, creationGrant: g });
        assert.throws(() => f.admission.commit(g.roomId, { grant: g, memberToken: owner.memberToken, connectionAttempt: 1 }));
        f.clock.advance(700000);
        f.admission.purge();
        assert.equal(f.store.ends().length, 0);
        assert.equal(f.store.prepares().length, 0);
        f.clock.wall = g.issuedAt + 1;
        const restarted = new Grants(f.key, () => f.clock.wall), admission = new Admission(f.store, restarted);
        assert.throws(() => admission.commit(g.roomId, { grant: g, memberToken: owner.memberToken, connectionAttempt: 1 }));
        assert.throws(() => admission.end(g.roomId, { requestId: randomId(), memberId: g.memberId, memberToken: owner.memberToken, creationGrant: g }));
        assert.equal(f.store.rooms().length, 0);
        assert.equal(f.store.ends().length, 0);
    }
    finally {
        await f.close();
    }
});
test('committed membership survives generation changes and stale cached preparation does not renew', async () => {
    const f = await fixture();
    try {
        const owner = intent(), g = f.admission.prepare(owner.request);
        const before = f.admission.commit(g.roomId, { grant: g, memberToken: owner.memberToken, connectionAttempt: 1 });
        const restarted = new Grants(f.key, () => f.clock.wall), admission = new Admission(f.store, restarted);
        assert.throws(() => admission.prepare(owner.request));
        const resumed = admission.resume(g.roomId, { memberId: g.memberId, memberToken: owner.memberToken, connectionAttempt: 2, retryConsent: false });
        assert.equal(resumed.room.invitationExpiresAt, before.room.invitationExpiresAt);
        assert.equal(admission.end(g.roomId, { requestId: randomId(), memberId: g.memberId, memberToken: owner.memberToken, creationGrant: g }).outcome, 'deleted');
    }
    finally {
        await f.close();
    }
});
test('invalid invitations do not disclose self-membership and public installation IDs are not authentication', async () => {
    const f = await fixture();
    try {
        const owner = intent(), g = f.admission.prepare(owner.request);
        f.admission.commit(g.roomId, { grant: g, memberToken: owner.memberToken, connectionAttempt: 1 });
        const guest = intent(), request = { requestId: guest.request.requestId, installationId: owner.request.installationId, memberId: guest.request.memberId, memberToken: guest.memberToken, invitationSecret: guest.invitationSecret, connectionAttempt: 1 };
        assert.throws(() => f.admission.join(g.roomId, request), /INVITATION_UNAVAILABLE/);
        assert.throws(() => f.admission.join(randomId(), request), /INVITATION_UNAVAILABLE/);
        assert.throws(() => f.admission.join(g.roomId, { ...request, invitationSecret: owner.invitationSecret }), /SELF_JOIN/);
        const outsider = intent();
        const unrelated = f.admission.prepare({ ...outsider.request, installationId: owner.request.installationId });
        assert.notEqual(unrelated.roomId, g.roomId);
        assert.equal(f.store.getRoom(g.roomId)?.creator.lastAttempt, 1);
    }
    finally {
        await f.close();
    }
});
test('near-expiry admission has a separate bounded initial synchronization deadline', async () => {
    const f = await fixture();
    try {
        const owner = intent(), g = f.admission.prepare(owner.request);
        f.admission.commit(g.roomId, { grant: g, memberToken: owner.memberToken, connectionAttempt: 1 });
        f.clock.advance(599999);
        const guest = intent();
        f.admission.join(g.roomId, { requestId: guest.request.requestId, installationId: guest.request.installationId, memberId: guest.request.memberId, memberToken: guest.memberToken, invitationSecret: owner.invitationSecret, connectionAttempt: 1 });
        f.clock.advance(2);
        f.admission.purge();
        assert.equal(f.store.getRoom(g.roomId)?.phase, 'pairing');
        f.clock.advance(30000);
        f.admission.purge();
        assert.equal(f.store.getRoom(g.roomId), null);
    }
    finally {
        await f.close();
    }
});
