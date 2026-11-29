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
    let effects = 0, closed = 0, code: string | null = null;
    const client = new WssClient('wss://support.fluffyvas.dev/v2/socket', id, false, { frame: async () => { effects++; }, closed: value => { closed++; code=value; } }, () => socket as unknown as WebSocket);
    socket.open();
    socket.receive({ v: 2, type: 'preferences.commit', roomId: id, connectionId: id, messageNo: 1, replyTo: null, payload: { color: 7 } });
    await tick();
    assert.equal(effects, 0);
    assert.equal(closed, 1);
    assert.equal(client.closed, true);
    assert.equal(code, 'PROTOCOL_VIOLATION');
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
import { blankGrid } from '../../shared/grid.js';
test('native close invalidates socket usability before delayed application work completes and releases hooks',async()=>{
 const socket=new Socket();let release!:()=>void,entered=false,revoked=false;const gate=new Promise<void>(resolve=>{release=resolve;});
 const callback=async()=>{entered=true;await gate;},hooks={frame:callback,closed:()=>{},closing:()=>{revoked=true;}};
 const client=new WssClient('wss://support.fluffyvas.dev/v2/socket',id,false,hooks,()=>socket as unknown as WebSocket);socket.open();
 const request=client.request('room.resume',{memberId:id,memberToken:'A'.repeat(43),connectionAttempt:1,retryConsent:false});await tick();
 const grid=blankGrid(id);socket.receive({v:2,type:'room.opened',roomId:id,connectionId:id,messageNo:1,replyTo:1,payload:{memberId:id,role:'creator',connectionAttempt:1,view:{phase:'waiting',creatorId:id,partnerId:null,head:grid,confirmed:grid,creatorReceipt:null,partnerReceipt:null,invitationRemainingMs:600000,pairingRemainingMs:0,recoveryRemainingMs:0,retryRequired:false}}});await tick();assert.equal(entered,true);
 socket.close();assert.equal(revoked,true);assert.equal(client.usable,false);release();await request;await tick();assert.equal(client.closed,true);assert.notEqual(hooks.frame,callback);
});
