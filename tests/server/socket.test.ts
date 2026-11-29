import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:https';
import { createServiceListener } from '../../server/src/main.js';
import { reloadTls } from '../../server/src/tls.js';
import { serviceFiles } from '../fixtures/service.js';
import { fixtureSocket, nextFrame } from '../fixtures/service-client.js';
import { validateServerFrame } from '../../shared/service-schemas.js';
import { blankGrid } from '../../shared/grid.js';
import type { SocketHooks } from '../../server/src/socket.js';
const id = 'A'.repeat(22), extensionId = 'a'.repeat(32);
async function fixture(hooks: SocketHooks) {
    const files = await serviceFiles();
    const config = { origin: 'https://support.fluffyvas.dev', certificateFile: files.cert, privateKeyFile: files.key, stateDirectory: files.state, grantKeyFile: files.grant, allowedExtensionIds: new Set([extensionId]) };
    const { server, endpoint } = createServiceListener(config, hooks);
    try {
        await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => resolve()); });
    }
    catch {
        endpoint.close();
        await files.cleanup();
        throw new Error('FIXTURE_LISTEN_FAILED');
    }
    const address = server.address();
    if (!address || typeof address === 'string')
        throw new Error('FIXTURE_ADDRESS_INVALID');
    return { files, config, server, endpoint, url: `wss://127.0.0.1:${address.port}/v2/socket`,
        options: { ca: files.tls.cert, origin: `chrome-extension://${extensionId}` },
        async close() { endpoint.close(); await new Promise<void>(resolve => server.close(() => resolve())); await files.cleanup(); } };
}
const resume = { v: 2, type: 'room.resume', roomId: id, connectionId: null, messageNo: 1, replyTo: null, payload: { memberId: id, memberToken: 'A'.repeat(43), connectionAttempt: 1, retryConsent: false } };
test('real WSS validates TLS/origin, binds numbers once, and rejects binary input before effects', async () => {
    const failures: string[] = [], seen: number[] = [];
    const f = await fixture({
        frame(peer, frame) {
            seen.push(frame.messageNo);
            peer.bind(id, 1);
            const grid = blankGrid(id);
            peer.send('room.opened', { memberId: id, role: 'creator', connectionAttempt: 1, view: { phase: 'waiting', creatorId: id, partnerId: null, head: grid, confirmed: grid, creatorReceipt: null, partnerReceipt: null, invitationRemainingMs: 600000, pairingRemainingMs: 0, recoveryRemainingMs: 0, retryRequired: false } }, frame.messageNo);
        }, closed() { }, failed(_peer, code) { failures.push(code); }
    });
    try {
        await assert.rejects(fixtureSocket(f.url, { ...f.options, origin: 'https://hostile.invalid' }));
        await assert.rejects(fixtureSocket(f.url, { ...f.options, servername: 'wrong.invalid' }));
        const socket = await fixtureSocket(f.url, f.options);
        let response = nextFrame(socket);
        socket.send(JSON.stringify(resume));
        const opened = validateServerFrame(await response);
        assert.equal(opened.type, 'room.opened');
        response = nextFrame(socket);
        socket.send(JSON.stringify(resume));
        assert.deepEqual(await response, opened);
        assert.deepEqual(seen, [1]);
        const closed = once(socket, 'close');
        socket.send(Buffer.from('binary'));
        await closed;
        assert.deepEqual(failures, ['PROTOCOL_VIOLATION']);
        assert.deepEqual(seen, [1]);
        assert.equal(f.server.maxConnections, 64);
        assert.equal(f.server.maxHeadersCount, 32);
    }
    finally {
        await f.close();
    }
});
test('failed TLS reload retains the prior working context and HTTP has no application API', async () => {
    const f = await fixture({ frame() { }, closed() { }, failed() { } });
    try {
        assert.equal(reloadTls(f.server, { ...f.config, privateKeyFile: '/nonexistent/fluffyvas-test-key' }), false);
        const status = await new Promise<number>((resolve, reject) => { const req = request(f.url.replace('wss:', 'https:'), { ca: f.files.tls.cert }, response => { response.resume(); resolve(response.statusCode!); }); req.once('error', reject); req.end(); });
        assert.equal(status, 404);
        const socket = await fixtureSocket(f.url, f.options);
        socket.terminate();
    }
    finally {
        await f.close();
    }
});
test('native fragmented-message limit closes an authenticated connection before application parsing', async () => {
    const failures: string[] = [];
    const f = await fixture({ frame(peer, frame) { peer.bind(id, 1); peer.send('error', { code: 'ROOM_UNAVAILABLE' }, frame.messageNo); }, closed() { }, failed(_peer, code) { failures.push(code); } });
    try {
        const socket = await fixtureSocket(f.url, f.options);
        const first = nextFrame(socket);
        socket.send(JSON.stringify(resume));
        await first;
        const closed = once(socket, 'close');
        for (let i = 0; i < 18; i++)
            socket.send(' ', { fin: i === 17 });
        await closed;
        assert.deepEqual(failures, ['PROTOCOL_VIOLATION']);
    }
    finally {
        await f.close();
    }
});
test('automatic pong work is bounded independently from application message parsing', async () => {
    const f = await fixture({ frame(peer, frame) { peer.bind(id, 1); peer.send('error', { code: 'ROOM_UNAVAILABLE' }, frame.messageNo); }, closed() { }, failed() { } });
    try {
        const socket = await fixtureSocket(f.url, f.options);
        const first = nextFrame(socket);
        socket.send(JSON.stringify(resume));
        await first;
        const closed = once(socket, 'close');
        for (let i = 0; i < 100; i++)
            socket.ping(Buffer.alloc(125));
        await closed;
        assert.equal(socket.readyState, 3);
    }
    finally {
        await f.close();
    }
});
import { connect } from 'node:net';
test('raw pre-TLS connections are bounded before WebSocket authentication', async () => {
    const f = await fixture({ frame() { }, closed() { }, failed() { } });
    const sockets: ReturnType<typeof connect>[] = [];
    try {
        const port = Number(new URL(f.url).port);
        await Promise.all(Array.from({ length: 65 }, () => new Promise<void>(resolve => {
            const socket = connect({ host: '127.0.0.1', port });
            sockets.push(socket);
            socket.on('error', () => resolve());
            socket.once('connect', () => resolve());
            socket.once('close', () => resolve());
        })));
        await new Promise(resolve => setTimeout(resolve, 100));
        assert.ok(sockets.filter(socket => !socket.destroyed).length <= 64);
    }
    finally {
        for (const socket of sockets)
            socket.destroy();
        await f.close();
    }
});
test('cleared sensitive replies emit a fixed failure without consuming an invisible wire number',async()=>{
 const f=await fixture({frame(peer,frame){peer.bind(id,1);peer.window.clear('session');peer.send('error',{code:'ROOM_UNAVAILABLE'},frame.messageNo);peer.send('room.state',{state:'error',code:'ROOM_UNAVAILABLE',invitationRemainingMs:0,recoveryRemainingMs:0});},closed(){},failed(){}});
 try{
  const socket=await fixtureSocket(f.url,f.options);socket.send(JSON.stringify(resume));
  const first=validateServerFrame(await nextFrame(socket)),second=validateServerFrame(await nextFrame(socket));
  assert.equal(first.type,'error');if(first.type==='error')assert.equal(first.payload.code,'ATTEMPT_SUPERSEDED');
  assert.equal(first.messageNo,1);assert.equal(second.messageNo,2);socket.terminate();
 }finally{await f.close();}
});
