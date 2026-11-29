import { test, expect } from '@playwright/test';
import { Store } from '../../server/src/store.js';
import { Grants, randomId, randomToken, tokenHash } from '../../server/src/grants.js';
import { RoomService } from '../../server/src/room.js';
import { createServiceListener } from '../../server/src/main.js';
import { serviceFiles } from '../fixtures/service.js';
import { ProtocolClient } from '../fixtures/protocol-client.js';
import path from 'node:path';
const extensionId = 'a'.repeat(32);
async function fixture() {
    const files = await serviceFiles(), store = new Store(path.join(files.state, 'rooms.sqlite')), grants = new Grants(new Uint8Array(32).fill(9)), service = new RoomService(store, grants);
    const config = { origin: 'https://support.fluffyvas.dev', certificateFile: files.cert, privateKeyFile: files.key, stateDirectory: files.state, grantKeyFile: files.grant, allowedExtensionIds: new Set([extensionId]) };
    const { server, endpoint } = createServiceListener(config, service);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string')
        throw new Error('FIXTURE_LISTEN_FAILED');
    const url = `wss://127.0.0.1:${address.port}/v2/socket`, options = { ca: files.tls.cert, origin: `chrome-extension://${extensionId}` };
    const clients: ProtocolClient[] = [];
    return { store, service, async connect(roomId: string | null, control = false) { const client = await ProtocolClient.connect(url, options, roomId, control); clients.push(client); return client; },
        async close() { for (const client of clients)
            client.close(); service.close(); endpoint.close(); await new Promise<void>(resolve => server.close(() => resolve())); store.close(); grants.close(); await files.cleanup(); } };
}
function actor() { return { memberId: randomId(), installationId: randomId(), requestId: randomId(), memberToken: randomToken(), invitationSecret: randomToken() }; }
test('two independently authenticated members synchronize before paired WSS readiness; Leave revokes both', async () => {
    const f = await fixture();
    try {
        const owner = actor(), guest = actor();
        const preparer = await f.connect(null);
        const prepared = await preparer.request('create.prepare', { requestId: owner.requestId, installationId: owner.installationId, memberId: owner.memberId, ownerTokenHash: tokenHash(owner.memberToken), invitationHash: tokenHash(owner.invitationSecret) });
        expect(prepared.type).toBe('create.prepared');
        if (prepared.type !== 'create.prepared')
            throw new Error('FIXTURE_PREPARE_FAILED');
        const grant = prepared.payload.grant;
        const first = await f.connect(grant.roomId);
        await first.request('create.commit', { grant, memberToken: owner.memberToken, connectionAttempt: 1 });
        await first.activate();
        expect(first.ready).toBe(false);
        const second = await f.connect(grant.roomId);
        await second.request('room.join', { requestId: guest.requestId, installationId: guest.installationId, memberId: guest.memberId, memberToken: guest.memberToken, invitationSecret: owner.invitationSecret, connectionAttempt: 1 });
        await second.activate();
        await Promise.all([first.waitReady(), second.waitReady()]);
        expect(first.ready && second.ready).toBe(true);
        expect(first.view?.head.hash === second.view?.head.hash).toBe(true);
        expect(f.store.getRoom(grant.roomId)?.phase).toBe('established');
        const until = f.store.getRoom(grant.roomId)!.recoveryUntil!;
        expect(until > Date.now()).toBe(true);
        const control = await f.connect(grant.roomId, true);
        const ended = await control.request('room.end', { requestId: randomId(), memberId: guest.memberId, memberToken: guest.memberToken, creationGrant: null });
        expect(ended.type).toBe('room.ended');
        await expect.poll(() => first.ended && second.ended).toBe(true);
        expect(f.store.getRoom(grant.roomId) === null).toBe(true);
    }
    finally {
        await f.close();
    }
});
test('outsiders cannot disturb a ready pair; selected malformed input requires each member to retry', async () => {
    const f = await fixture();
    try {
        const owner = actor(), guest = actor(), preparer = await f.connect(null);
        const p = await preparer.request('create.prepare', { requestId: owner.requestId, installationId: owner.installationId, memberId: owner.memberId, ownerTokenHash: tokenHash(owner.memberToken), invitationHash: tokenHash(owner.invitationSecret) });
        if (p.type !== 'create.prepared')
            throw new Error('FIXTURE_PREPARE_FAILED');
        const { grant } = p.payload;
        const first = await f.connect(grant.roomId);
        await first.request('create.commit', { grant, memberToken: owner.memberToken, connectionAttempt: 1 });
        await first.activate();
        const second = await f.connect(grant.roomId);
        await second.request('room.join', { requestId: guest.requestId, installationId: guest.installationId, memberId: guest.memberId, memberToken: guest.memberToken, invitationSecret: owner.invitationSecret, connectionAttempt: 1 });
        await second.activate();
        await Promise.all([first.waitReady(), second.waitReady()]);
        const outsider = await f.connect(grant.roomId);
        await expect(outsider.request('room.resume', { memberId: owner.memberId, memberToken: randomToken(), connectionAttempt: 100, retryConsent: true })).rejects.toMatchObject({ code: 'ROOM_UNAVAILABLE' });
        expect(first.ready && second.ready).toBe(true);
        expect(f.store.getRoom(grant.roomId)?.creator.retryRequired).toBe(false);
        first.socket.send(new Uint8Array([1, 2, 3]));
        await expect.poll(() => f.store.getRoom(grant.roomId)?.creator.retryRequired === true && f.store.getRoom(grant.roomId)?.partner?.retryRequired === true).toBe(true);
        await expect.poll(() => second.ready).toBe(false);
        const retry = await f.connect(grant.roomId);
        await retry.request('room.resume', { memberId: owner.memberId, memberToken: owner.memberToken, connectionAttempt: 2, retryConsent: true });
        await retry.activate();
        expect(f.store.getRoom(grant.roomId)?.creator.retryRequired).toBe(false);
        expect(f.store.getRoom(grant.roomId)?.partner?.retryRequired).toBe(true);
        expect(retry.ready).toBe(false);
        const retryPartner = await f.connect(grant.roomId);
        await retryPartner.request('room.resume', { memberId: guest.memberId, memberToken: guest.memberToken, connectionAttempt: 2, retryConsent: true });
        await retryPartner.activate();
        await Promise.all([retry.waitReady(), retryPartner.waitReady()]);
    }
    finally {
        await f.close();
    }
});
