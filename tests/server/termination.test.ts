import test from 'node:test';
import assert from 'node:assert/strict';
import { drawingFixture } from '../fixtures/drawing-service.js';
import { Admission } from '../../server/src/admission.js';
import { Grants, randomId, randomToken, tokenHash } from '../../server/src/grants.js';
for (const role of ['creator', 'partner'] as const)
    test(`selected ${role} can delete pending drawing and repeat using a stale optional grant`, async () => {
        const f = await drawingFixture(), restarted = new Grants(new Uint8Array(32).fill(4));
        try {
            f.drawing.propose(f.roomId, f.owner, f.op(f.owner, 1, [[4, 3]]), () => true);
            const admission = new Admission(f.store, restarted), request = { requestId: randomId(), memberId: role === 'creator' ? f.owner : f.guest, memberToken: role === 'creator' ? f.creatorToken : f.guestToken, creationGrant: f.creationGrant };
            assert.equal(admission.end(f.roomId, request).outcome, 'deleted');
            assert.equal(f.store.getRoom(f.roomId), null);
            const deadline = f.store.getEnd(f.roomId)!.rejectUntil;
            assert.equal(admission.end(f.roomId, request).outcome, 'already-ended');
            assert.equal(f.store.getEnd(f.roomId)?.rejectUntil, deadline);
            f.store.transaction(() => { f.store.deleteEnd(f.roomId); f.store.deletePrepare(f.creationGrant.requestId); });
            assert.throws(() => admission.end(f.roomId, request));
            assert.equal(f.store.ends().length, 0);
        }
        finally {
            restarted.close();
            await f.close();
        }
    });
test('deletion commit failure cannot acknowledge success or discard the accepted drawing', async () => {
    const f = await drawingFixture();
    try {
        f.drawing.propose(f.roomId, f.owner, f.op(f.owner, 1, [[4, 3]]), () => true);
        const hash = f.store.getRoom(f.roomId)!.head.hash;
        const put = f.store.putEnd.bind(f.store);
        f.store.putEnd = r => { put(r); throw new Error('SYNTHETIC_END_COMMIT_CUT'); };
        const request = { requestId: randomId(), memberId: f.owner, memberToken: f.creatorToken, creationGrant: null };
        assert.throws(() => f.admission.end(f.roomId, request));
        assert.equal(f.store.getRoom(f.roomId)?.head.hash, hash);
        assert.equal(f.store.getEnd(f.roomId), null);
        f.store.putEnd = put;
        assert.equal(f.admission.end(f.roomId, request).outcome, 'deleted');
    }
    finally {
        await f.close();
    }
});
test('full unexpired metadata cannot consume a live room reserved terminal slot', async () => {
    const f = await drawingFixture();
    try {
        for (let i = 0; i < 127; i++) {
            const token = randomToken(), g = f.admission.prepare({ requestId: randomId(), installationId: randomId(), memberId: randomId(), ownerTokenHash: tokenHash(token), invitationHash: tokenHash(randomToken()) });
            f.admission.end(g.roomId, { requestId: randomId(), memberId: g.memberId, memberToken: token, creationGrant: g });
        }
        assert.throws(() => f.admission.prepare({ requestId: randomId(), installationId: randomId(), memberId: randomId(), ownerTokenHash: tokenHash(randomToken()), invitationHash: tokenHash(randomToken()) }), /CAPACITY_REACHED/);
        assert.equal(f.admission.end(f.roomId, { requestId: randomId(), memberId: f.owner, memberToken: f.creatorToken, creationGrant: null }).outcome, 'deleted');
        assert.equal(f.store.prepares().length + f.store.ends().length, 256);
        assert.equal(f.store.rooms().length, 0);
    }
    finally {
        await f.close();
    }
});
