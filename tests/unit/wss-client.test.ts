import test from 'node:test';
import assert from 'node:assert/strict';
import { WssClient } from '../../src/background/wss-client.js';
class Socket {
    readyState = 0;
    bufferedAmount = 0;
    binaryType = '';
    onopen: (() => void) | null = null;
    onmessage: ((e: {
        data: unknown;
    }) => void) | null = null;
    onclose: (() => void) | null = null;
    onerror: (() => void) | null = null;
    sent: unknown[] = [];
    send(value: string) { this.sent.push(JSON.parse(value)); }
    close() { this.readyState = 3; this.onclose?.(); }
    open() { this.readyState = 1; this.onopen?.(); }
    receive(data: unknown) { this.onmessage?.({ data: JSON.stringify(data) }); }
}
const id = 'A'.repeat(22), tick = () => new Promise(r => setTimeout(r, 0));
test('worker WSS rejects invalid service input before invoking application effects', async () => {
    const socket = new Socket();
    let effects = 0, closed = 0;
    const client = new WssClient('wss://support.fluffyvas.dev/v2/socket', id, false, { frame: async () => { effects++; }, closed: () => { closed++; } }, () => socket as unknown as WebSocket);
    socket.open();
    socket.receive({ v: 2, type: 'preferences.commit', roomId: id, connectionId: id, messageNo: 1, replyTo: null, payload: { color: 7 } });
    await tick();
    assert.equal(effects, 0);
    assert.equal(closed, 1);
    assert.equal(client.closed, true);
});
test('worker WSS does not spend numbers for invalid requests and correlates exact response type', async () => {
    const socket = new Socket(), client = new WssClient('wss://support.fluffyvas.dev/v2/socket', null, false, { frame: async () => { }, closed: () => { } }, () => socket as unknown as WebSocket);
    socket.open();
    await assert.rejects(client.request('create.prepare', {} as never));
    assert.equal(socket.sent.length, 0);
    const request = client.request('create.prepare', { requestId: id, installationId: id, memberId: id, ownerTokenHash: '0'.repeat(64), invitationHash: '0'.repeat(64) });
    await tick();
    assert.equal((socket.sent[0] as {
        messageNo: number;
    }).messageNo, 1);
    socket.receive({ v: 2, type: 'ack', roomId: null, connectionId: id, messageNo: 1, replyTo: 1, payload: { requestType: 'sync.applied' } });
    await assert.rejects(request);
    assert.equal(client.closed, true);
});
