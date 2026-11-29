import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRoomRuntimeMessage, authorizeRoomRequest } from '../../src/protocol/runtime-validation.js';
const id = 'A'.repeat(22);
const message = { v: 2, type: 'room.create', channelId: id, messageNo: 2, replyTo: null, payload: { consent: true } };
test('v2 local commands are closed and cannot be service commands', () => {
    assert.equal(validateRoomRuntimeMessage(message).type, 'room.create');
    for (const x of [{ ...message, v: 1 }, { ...message, type: 'create.prepare' },
        { ...message, payload: { consent: true, storageKey: 'secret' } }, { ...message, type: 'coordinator.command' }])
        assert.throws(() => validateRoomRuntimeMessage(x));
});
test('native context capabilities separate popup shell and overlay', () => {
    const checked = validateRoomRuntimeMessage(message);
    assert.equal(authorizeRoomRequest('popup', checked), true);
    assert.equal(authorizeRoomRequest('shell', checked), false);
    assert.equal(authorizeRoomRequest('overlay', checked), false);
    const color = validateRoomRuntimeMessage({ ...message, type: 'preferences.commit', payload: { target: 'color', color: 2 } });
    assert.equal(authorizeRoomRequest('shell', color), false);
    assert.equal(authorizeRoomRequest('overlay', color), true);
});
import { RoomRuntimeClient } from '../../src/protocol/runtime-client.js';
import { TestPort } from '../fixtures/runtime-ports.js';
import { MessageWindow } from '../../shared/window.js';
test('local v2 RPC spends numbers only after validation and resolves loss as unknown', async () => {
    const port = new TestPort();
    let closes = 0;
    const client = new RoomRuntimeClient(port, () => { }, () => closes++, () => 123);
    const opening = client.open({ kind: 'popup' });
    port.receive({ v: 2, type: 'runtime.result', channelId: id, messageNo: 1, replyTo: 1, payload: { requestType: 'runtime.open', outcome: { ok: true, result: { channelId: id } } } });
    assert.equal((await opening).outcome.ok, true);
    assert.throws(() => client.request('room.create', { consent: false } as unknown as {
        consent: true;
    }));
    const pending = client.request('room.readInvitation', {});
    assert.equal((port.messages[1] as {
        messageNo: number;
    }).messageNo, 2);
    client.close();
    assert.equal((await pending).outcome.ok, false);
    assert.equal(closes, 1);
});
test('bounded numbered windows reserve control and clear sensitive outcomes without replay', () => {
    const numbers = new MessageWindow(128, 262144);
    for (let i = 1; i <= 15; i++)
        numbers.admit(i, String(i).padStart(64, '0'), 'invitation');
    assert.throws(() => numbers.admit(16, '16'.padStart(64, '0'), 'session'));
    numbers.admit(16, '16'.padStart(64, '0'), 'control', true);
    numbers.clear('invitation');
    assert.equal(numbers.finish(1, { invitation: 'sensitive' }, 10), false);
    assert.equal(numbers.cached(1), undefined);
    assert.equal(numbers.admit(1, '1'.padStart(64, '0'), 'invitation'), 'old');
    assert.equal(numbers.finish(16, { ack: true }, 10), true);
});
test('pending duplicates remain bound even when ordinary recent digests are evicted', () => {
    const window = new MessageWindow();
    const first = 'a'.repeat(64);
    window.admit(1, first);
    for (let i = 2; i <= 70; i++) {
        window.admit(i, String(i).padStart(64, '0'));
        window.finish(i);
    }
    assert.equal(window.admit(1, first), 'duplicate');
    assert.throws(() => window.admit(1, 'b'.repeat(64)));
});
import { RoomRuntimeRouter } from '../../src/background/room-runtime-router.js';
const settle=()=>new Promise(r=>setTimeout(r,5));
test('v2 router trusts actual sender, rejects forged/offscreen routes and limits authorized channels',async()=>{
 const extension='a'.repeat(32);let effects=0;
 const router=new RoomRuntimeRouter(extension,{authorize:()=>true,current:c=>c.active,handle:async()=>{effects++;return {accepted:true};},closed:()=>{}});
 const source=(url=`chrome-extension://${extension}/popup/index.html`,id=extension)=>new TestPort({id,url},'fluffyvas-v2');
 const opening={v:2,type:'runtime.open',channelId:null,messageNo:1,replyTo:null,payload:{kind:'popup'}};
 const wrong=source(`chrome-extension://${extension}/offscreen/index.html`);router.attach(wrong);assert.equal(wrong.disconnected,true);
 const forged=source(`chrome-extension://${extension}/popup/index.html`,'b'.repeat(32));router.attach(forged);assert.equal(forged.disconnected,true);
 const ports=[];for(let i=0;i<8;i++){const p=source();ports.push(p);router.attach(p);p.receive(opening);await settle();}
 assert.equal(router.contexts.length,8);
 const extra=source();router.attach(extra);extra.receive(opening);await settle();assert.equal(extra.disconnected,true);assert.equal(router.contexts.length,8);
 const p=ports[0]!,context=router.contexts[0]!;p.receive({v:2,type:'preferences.commit',channelId:context.channelId,messageNo:2,replyTo:null,payload:{target:'color',color:1,hostCommand:'navigate'}});await settle();assert.equal(p.disconnected,true);assert.equal(effects,0);
 for(const c of router.contexts)router.close(c);
});
