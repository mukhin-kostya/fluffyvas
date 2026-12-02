import { hashInvitation } from '../../shared/invitation.js';
import { randomInvitation } from '../../server/src/grants.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { WebSocket } from 'ws';
import { Store } from '../../server/src/store.js';
import { Grants, randomId, randomToken, tokenHash } from '../../server/src/grants.js';
import { RoomService } from '../../server/src/room.js';
import { Endpoint, type Peer } from '../../server/src/socket.js';
import { createTlsServer } from '../../server/src/tls.js';
import { validateServerFrame } from '../../shared/service-schemas.js';
import { serviceFiles } from '../fixtures/service.js';

for (const failure of ['output-pressure', 'invalid-input', 'message-flood'] as const) {
    test(`live WSS ${failure} remains confined to its SQLite room`, async () => {
        const files = await serviceFiles(), store = new Store(path.join(files.state, 'rooms.sqlite'));
        const grants = new Grants(new Uint8Array(32).fill(5)), service = new RoomService(store, grants);
        const extensionId = 'a'.repeat(32), peers = new Map<string, Peer>(), sockets: WebSocket[] = [];
        const flood = new Map<string, () => void>();
        let failureCalls = 0;
        const config = { origin: 'https://localhost', certificateFile: files.cert, privateKeyFile: files.key, stateDirectory: files.state, grantKeyFile: files.grant, allowedExtensionIds: new Set([extensionId]) };
        const server = createTlsServer(config);
        const endpoint = new Endpoint(server, config.allowedExtensionIds, {
            frame(peer, frame) { service.frame(peer, frame); if (peer.memberId) peers.set(peer.memberId, peer); },
            closed: peer => service.closed(peer), failed: (peer, code) => {
                // Bound the regression's pre-fix recursion so it cannot exhaust the test runner stack.
                if (++failureCalls > 2) throw new Error('REENTRANT_PEER_FAILURE');
                return service.failed(peer, code);
            },
        });
        async function wait(predicate: () => boolean) {
            const until = performance.now() + 2500;
            while (!predicate()) { assert.ok(performance.now() < until, 'bounded room transition'); await new Promise(r => setTimeout(r, 10)); }
        }
        try {
            await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
            const address = server.address(); assert.ok(address && typeof address !== 'string');
            const port = address.port;
            async function room() {
                const token = randomToken(), secret = randomInvitation();
                const grant = service.admission.prepare({ requestId: randomId(), installationId: randomId(), memberId: randomId(), ownerTokenHash: tokenHash(token), invitationHash: hashInvitation(secret) });
                service.admission.commit(grant.roomId, { grant, memberToken: token, connectionAttempt: 1 });
                const guestToken = randomToken(), guestId = randomId();
                service.admission.join(grant.roomId, { requestId: randomId(), installationId: randomId(), memberId: guestId, memberToken: guestToken, invitationSecret: secret, connectionAttempt: 1 });
                for (const [memberId, memberToken] of [[grant.memberId, token], [guestId, guestToken]]) {
                    const socket = new WebSocket(`wss://127.0.0.1:${port}/v2/socket`, 'fluffyvas.v2', { ca: files.tls.cert, origin: `chrome-extension://${extensionId}` });
                    sockets.push(socket); socket.on('error', () => {});
                    let no = 0, connectionId: string | null = null;
                    const send = (type: string, payload: unknown) => socket.send(JSON.stringify({ v: 2, type, roomId: grant.roomId, connectionId, messageNo: ++no, replyTo: null, payload }));
                    flood.set(memberId!, () => { for (let i = 0; i < 205; i++) send('sync.request', {}); });
                    socket.on('message', bytes => {
                        const frame = validateServerFrame(JSON.parse(bytes.toString())); connectionId = frame.connectionId;
                        if (frame.type === 'room.opened' || frame.type === 'room.snapshot') send('sync.applied', { checkpoint: { revision: frame.payload.view.head.revision, hash: frame.payload.view.head.hash } });
                        if (frame.type === 'room.state' && frame.payload.state === 'synchronizing') send('sync.request', {});
                        if (frame.type === 'presence.challenge') send('presence.answer', { roundId: frame.payload.roundId, nonce: frame.payload.nonce, prefix: frame.payload.prefix });
                    });
                    await new Promise<void>(resolve => socket.once('open', resolve));
                    send('room.resume', { memberId, memberToken, connectionAttempt: 2, retryConsent: false });
                }
                await wait(() => service.presence.ready(grant.roomId));
                return { id: grant.roomId, memberId: grant.memberId };
            }
            const affected = await room(), unrelated = await room();
            const unaffected = store.getRoom(unrelated.id)!;
            const offender = peers.get(affected.memberId)!;
            if (failure === 'output-pressure') {
                // Stall the actual selected server socket at its transport-pressure boundary.
                Object.defineProperty(offender.socket, 'bufferedAmount', { value: 65536, configurable: true });
                for (let i = 0; i < 33; i++) offender.send('room.state', { state: 'reconnecting', code: null, invitationRemainingMs: 0, recoveryRemainingMs: 600000 });
            } else if (failure === 'invalid-input') {
                sockets[0]!.send(Buffer.from('invalid binary input'));
            } else {
                flood.get(affected.memberId)!();
            }
            await wait(() => offender.closed);
            assert.equal(failureCalls, 1);
            assert.equal(service.presence.ready(affected.id), false);
            assert.equal(peers.get(unrelated.memberId)!.closed, false);
            assert.equal(service.presence.ready(unrelated.id), true);
            const after = store.getRoom(unrelated.id)!;
            assert.deepEqual(after.head, unaffected.head);
            assert.equal(after.creator.retryRequired, false);
            assert.equal(after.partner!.retryRequired, false);
            assert.equal(store.rooms().length, 2);
        } finally {
            for (const socket of sockets) socket.terminate();
            service.close(); endpoint.close(); await new Promise<void>(resolve => server.close(() => resolve()));
            store.close(); grants.close(); await files.cleanup();
        }
    });
}
