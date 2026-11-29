import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { Store } from '../../server/src/store.js';
import { Grants, randomId, randomToken, tokenHash } from '../../server/src/grants.js';
import { RoomService } from '../../server/src/room.js';
import { Endpoint } from '../../server/src/socket.js';
import { createTlsServer } from '../../server/src/tls.js';
import { serviceFiles } from '../fixtures/service.js';
import { validateServerFrame } from '../../shared/service-schemas.js';
import path from 'node:path';
test('ordinary global message exhaustion cannot consume the reserved termination dispatch budget', async () => {
    const files = await serviceFiles(), store = new Store(path.join(files.state, 'rooms.sqlite')), grants = new Grants(new Uint8Array(32).fill(5)), service = new RoomService(store, grants), id = 'a'.repeat(32), sockets: WebSocket[] = [];
    const config = { origin: 'https://support.fluffyvas.dev', certificateFile: files.cert, privateKeyFile: files.key, stateDirectory: files.state, grantKeyFile: files.grant, allowedExtensionIds: new Set([id]) };
    const server = createTlsServer(config);
    let rateFailures = 0;
    const endpoint = new Endpoint(server, config.allowedExtensionIds, { frame: (p, f) => service.frame(p, f), closed: p => service.closed(p), failed: (p, c) => { if (c === 'RATE_LIMITED')
            rateFailures++; return service.failed(p, c); } }, () => 0);
    try {
        await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
        const addr = server.address();
        if (!addr || typeof addr === 'string')
            throw new Error('FIXTURE_BIND_FAILED');
        const url = `wss://127.0.0.1:${addr.port}/v2/socket`, options = { ca: files.tls.cert, origin: `chrome-extension://${id}`, maxPayload: 16384, perMessageDeflate: false };
        async function socket(control = false) { const ws = new WebSocket(url, control ? 'fluffyvas.v2.control' : 'fluffyvas.v2', options); sockets.push(ws); ws.on('error', () => { }); await new Promise<void>((resolve, reject) => { ws.once('open', resolve); ws.once('error', () => reject(new Error('FIXTURE_SOCKET_FAILED'))); }); return ws; }
        const actors = [];
        for (let i = 0; i < 6; i++) {
            const token = randomToken(), grant = service.admission.prepare({ requestId: randomId(), installationId: randomId(), memberId: randomId(), ownerTokenHash: tokenHash(token), invitationHash: tokenHash(randomToken()) });
            service.admission.commit(grant.roomId, { grant, memberToken: token, connectionAttempt: 1 });
            const ws = await socket();
            const connection = await new Promise<string>((resolve, reject) => {
                ws.on('message', bytes => { try {
                    const frame = validateServerFrame(JSON.parse(bytes.toString()));
                    if (frame.type === 'room.opened')
                        resolve(frame.connectionId!);
                }
                catch {
                    reject(new Error('FIXTURE_OPEN_FAILED'));
                } });
                ws.send(JSON.stringify({ v: 2, type: 'room.resume', roomId: grant.roomId, connectionId: null, messageNo: 1, replyTo: null, payload: { memberId: grant.memberId, memberToken: token, connectionAttempt: 2, retryConsent: false } }));
            });
            actors.push({ ws, grant, token, connection });
        }
        for (const actor of actors)
            for (let i = 0; i < 180; i++)
                actor.ws.send(JSON.stringify({ v: 2, type: 'presence.answer', roomId: actor.grant.roomId, connectionId: actor.connection, messageNo: i + 2, replyTo: null, payload: { roundId: randomId(), nonce: randomId(), prefix: { revision: 0, hash: store.getRoom(actor.grant.roomId)!.head.hash } } }));
        const until = performance.now() + 3000;
        while (rateFailures === 0 && performance.now() < until)
            await new Promise(r => setTimeout(r, 10));
        assert.ok(rateFailures > 0);
        const actor = actors[0]!, control = await socket(true);
        const acknowledged = await new Promise<boolean>(resolve => {
            const timer = setTimeout(() => resolve(false), 2000);
            control.on('close', () => { clearTimeout(timer); resolve(false); });
            control.on('message', bytes => { const frame = validateServerFrame(JSON.parse(bytes.toString())); if (frame.type === 'room.ended') {
                clearTimeout(timer);
                resolve(true);
            } });
            control.send(JSON.stringify({ v: 2, type: 'room.end', roomId: actor.grant.roomId, connectionId: null, messageNo: 1, replyTo: null, payload: { requestId: randomId(), memberId: actor.grant.memberId, memberToken: actor.token, creationGrant: null } }));
        });
        assert.equal(acknowledged, true);
        assert.equal(store.getRoom(actor.grant.roomId), null);
    }
    finally {
        for (const ws of sockets)
            ws.terminate();
        service.close();
        endpoint.close();
        await new Promise<void>(resolve => server.close(() => resolve()));
        store.close();
        grants.close();
        await files.cleanup();
    }
});
