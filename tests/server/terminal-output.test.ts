import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { WebSocket } from 'ws';
import { Peer } from '../../server/src/socket.js';
import { Bucket } from '../../server/src/limits.js';
import { blankGrid } from '../../shared/grid.js';
class PressureSocket extends EventEmitter {
    readyState: number = WebSocket.OPEN;
    bufferedAmount = 0;
    errors: string[] = [];
    sent: {
        type: string;
        messageNo: number;
    }[] = [];
    send(text: string, _options: unknown, callback: (error?: Error) => void) { const f = JSON.parse(text) as {
        type: string;
        messageNo: number;
    }; this.sent.push({ type: f.type, messageNo: f.messageNo }); if (f.type === 'error') this.errors.push((JSON.parse(text) as { payload: { code: string } }).payload.code); callback(); }
    close() { this.readyState = WebSocket.CLOSING; }
    terminate() { this.readyState = WebSocket.CLOSED; this.emit('close'); }
}
test('short-code guessing budget spans peers, caches duplicates and leaves control access available', () => {
    let now = 0, effects = 0;
    const budget = new Bucket(1, 16, () => now), failures: string[] = [], peers: Peer[] = [], sockets: PressureSocket[] = [];
    const id = 'A'.repeat(22), token = 'A'.repeat(43);
    const opening = { v: 2, type: 'room.join', roomId: id, connectionId: null, messageNo: 1, replyTo: null,
        payload: { requestId: id, installationId: id, memberId: id, memberToken: token, invitationSecret: 'ABC123', connectionAttempt: 1 } };
    function attempt(control = false, prepare = false) {
        const socket = new PressureSocket();
        sockets.push(socket);
        const peer = new Peer(socket as unknown as WebSocket, control, {
            frame(p, frame) { effects++; p.bind(); p.send('error', { code: 'INVITATION_UNAVAILABLE' }, frame.messageNo); },
            closed() {}, failed(_peer, code) { failures.push(code); },
        }, new Bucket(500, 1000), () => {}, () => budget.take());
        peers.push(peer);
        const frame = control ? { ...opening, type: 'room.end', payload: { requestId: id, memberId: id, memberToken: token, creationGrant: null } }
            : prepare ? { ...opening, type: 'create.prepare', roomId: null, payload: { requestId: id, installationId: id, memberId: id, ownerTokenHash: '0'.repeat(64), invitationHash: '1'.repeat(64) } } : opening;
        socket.emit('message', Buffer.from(JSON.stringify(frame)), false);
        socket.emit('message', Buffer.from(JSON.stringify(frame)), false);
    }
    try {
        for (let i = 0; i < 17; i++) attempt();
        assert.equal(effects, 16);
        assert.deepEqual(failures, []);
        assert.deepEqual(sockets[16]!.errors, ['RATE_LIMITED']);
        attempt(false, true);
        assert.deepEqual(sockets[17]!.errors, ['RATE_LIMITED']);
        assert.equal(effects, 16);
        attempt(true);
        assert.equal(effects, 17);
        now = 1000;
        attempt(false, true);
        assert.equal(effects, 18);
        attempt();
        assert.equal(effects, 18);
    } finally { for (const peer of peers) peer.close(); }
});
test('terminal output discards queued old duplicates and preserves fresh numbers under backpressure', () => {
    const socket = new PressureSocket(), id = 'A'.repeat(22), grid = blankGrid(id);
    const opening = { v: 2, type: 'room.resume', roomId: id, connectionId: null, messageNo: 1, replyTo: null, payload: { memberId: id, memberToken: 'A'.repeat(43), connectionAttempt: 1, retryConsent: false } };
    const peer = new Peer(socket as unknown as WebSocket, false, { frame(p, f) { assert.equal(f.type, 'room.resume'); p.bind(id, 1); p.send('room.opened', { memberId: id, role: 'creator', connectionAttempt: 1, view: { phase: 'waiting', creatorId: id, partnerId: null, head: grid, confirmed: grid, creatorReceipt: null, partnerReceipt: null, invitationRemainingMs: 300000, pairingRemainingMs: 0, recoveryRemainingMs: 0, retryRequired: false } }, f.messageNo); return; }, closed() { return; }, failed() { return; } }, new Bucket(500, 1000), () => { });
    try {
        socket.emit('message', Buffer.from(JSON.stringify(opening)), false);
        assert.deepEqual(socket.sent, [{ type: 'room.opened', messageNo: 1 }]);
        socket.bufferedAmount = 65536;
        socket.emit('message', Buffer.from(JSON.stringify(opening)), false);
        peer.send('room.state', { state: 'waiting', code: null, invitationRemainingMs: 300000, recoveryRemainingMs: 0 });
        peer.clearSession();
        peer.send('room.ended', { outcome: 'deleted' });
        peer.end();
        assert.deepEqual(socket.sent, [{ type: 'room.opened', messageNo: 1 }, { type: 'room.ended', messageNo: 2 }, { type: 'room.ended', messageNo: 3 }]);
    }
    finally {
        peer.close();
    }
});

test('a non-progressing slow consumer closes within its two-second pressure budget',async()=>{
 const socket=new PressureSocket();socket.bufferedAmount=65536;let code:string|null=null;
 const peer=new Peer(socket as unknown as WebSocket,false,{frame(){},closed(){},failed(_peer,value){code=value;}},new Bucket(500,1000),()=>{});
 try{peer.roomId='A'.repeat(22);peer.bind('A'.repeat(22),1);const began=performance.now();peer.send('room.state',{state:'waiting',code:null,invitationRemainingMs:300000,recoveryRemainingMs:0});while(!peer.closed){assert.ok(performance.now()-began<2600);await new Promise(r=>setTimeout(r,20));}assert.equal(code,'SERVICE_UNAVAILABLE');}
 finally{peer.close();}
});
