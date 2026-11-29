import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import type { WebSocket } from 'ws';
import { drawingFixture } from '../fixtures/drawing-service.js';
import { Peer } from '../../server/src/socket.js';
import { Bucket } from '../../server/src/limits.js';
import { RoomService } from '../../server/src/room.js';
import { Grants } from '../../server/src/grants.js';
import type { ClientFrame,ServerFrame } from '../../shared/service-schemas.js';
class Wire extends EventEmitter{
 readyState=1;bufferedAmount=0;sent:ServerFrame[]=[];
 send(text:string,_options:unknown,done:()=>void){this.sent.push(JSON.parse(text) as ServerFrame);done();}
 close(){this.terminate();}terminate(){this.readyState=3;this.emit('close');}
}
test('replacement fences late old-peer callbacks and pinned-prefix proof renews only after both current answers',async()=>{
 const f=await drawingFixture();let wall=Date.now();const grants=new Grants(new Uint8Array(32).fill(8),()=>wall),service=new RoomService(f.store,grants),peers:Peer[]=[];
 function connect(memberId:string,token:string,attempt:number){const wire=new Wire(),peer=new Peer(wire as unknown as WebSocket,false,service,new Bucket(500,1000),()=>{});let no=0;peers.push(peer);
 const send=(type:ClientFrame['type'],payload:unknown)=>wire.emit('message',Buffer.from(JSON.stringify({v:2,type,roomId:f.roomId,connectionId:no===0?null:peer.id,messageNo:++no,replyTo:null,payload})),false);
 send('room.resume',{memberId,memberToken:token,connectionAttempt:attempt,retryConsent:true});return {wire,peer,send};}
 const answer=(connection:ReturnType<typeof connect>)=>{const challenge=connection.wire.sent.filter((f):f is Extract<ServerFrame,{type:'presence.challenge'}>=>f.type==='presence.challenge').at(-1)!;assert.ok(challenge);connection.send('presence.answer',{roundId:challenge.payload.roundId,nonce:challenge.payload.nonce,prefix:challenge.payload.prefix});return challenge;};
 try{
 const creator=connect(f.owner,f.creatorToken,2),partner=connect(f.guest,f.guestToken,2),initial=f.store.getRoom(f.roomId)!.head;
 const checkpoint={revision:initial.revision,hash:initial.hash};creator.send('sync.applied',{checkpoint});partner.send('sync.applied',{checkpoint});answer(creator);answer(partner);assert.equal(service.presence.ready(f.roomId),true);
 creator.send('draw.propose',f.op(f.owner,1,[[0,2]]));assert.equal(f.store.getRoom(f.roomId)?.head.revision,1);
 wall+=2001;service.presence.tick();const challenge=answer(creator);assert.equal(challenge.payload.prefix.revision,0);const oldDeadline=f.store.getRoom(f.roomId)!.recoveryUntil;assert.equal(oldDeadline,wall-2001+600000);answer(partner);const deadline=f.store.getRoom(f.roomId)!.recoveryUntil;assert.equal(deadline,wall+600000);
 wall+=500;answer(creator);answer(partner);assert.equal(f.store.getRoom(f.roomId)?.recoveryUntil,deadline);
 creator.send('presence.request',{nonce:'A'.repeat(22)});assert.equal(f.store.getRoom(f.roomId)?.recoveryUntil,deadline);
 const replacement=connect(f.owner,f.creatorToken,3);assert.equal(creator.peer.closed,true);service.closed(creator.peer);service.failed(creator.peer,'PROTOCOL_VIOLATION');const room=f.store.getRoom(f.roomId)!;assert.equal(room.creator.lastAttempt,3);assert.equal(room.creator.retryRequired||room.partner!.retryRequired,false);assert.equal(service.presence.ready(f.roomId),false);assert.equal(replacement.peer.closed,false);
 service.close();const restarted=new RoomService(f.store,grants);try{assert.equal(restarted.presence.ready(f.roomId),false);assert.equal(f.store.getRoom(f.roomId)?.head.revision,1);assert.equal(f.store.getRoom(f.roomId)?.recoveryUntil,deadline);}finally{restarted.close();}
 }finally{for(const peer of peers)peer.close();service.close();grants.close();await f.close();}
});
