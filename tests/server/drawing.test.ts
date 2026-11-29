import test from 'node:test';
import assert from 'node:assert/strict';
import { drawingFixture as fixture } from '../fixtures/drawing-service.js';
import { Store } from '../../server/src/store.js';
import { Grants } from '../../server/src/grants.js';
import { Drawing } from '../../server/src/drawing.js';
test('service ordering retains at most one pending receipt per member and confirms only the common applied prefix',async()=>{
 const f=await fixture();try{
  const a=f.op(f.owner,1,[[0,1]]),b=f.op(f.guest,1,[[0,2]]);
  const first=f.drawing.propose(f.roomId,f.owner,a,()=>true),second=f.drawing.propose(f.roomId,f.guest,b,()=>true);
  assert.equal(first.type,'canvas.accepted');assert.equal(second.type,'canvas.accepted');assert.equal(f.store.getRoom(f.roomId)?.head.pixels[0],'2');
  assert.equal(f.store.getRoom(f.roomId)?.confirmed.revision,0);assert.throws(()=>f.drawing.propose(f.roomId,f.owner,f.op(f.owner,2,[[1,3]]),()=>true));
  const room=f.store.getRoom(f.roomId)!,r1=room.creator.lastReceipt!;
  assert.equal(f.drawing.confirm(f.roomId,{revision:2,hash:room.head.hash},{revision:1,hash:r1.hash})?.revision,1);
  assert.equal(f.store.getRoom(f.roomId)?.creator.lastReceipt?.cells,null);assert.notEqual(f.store.getRoom(f.roomId)?.partner?.lastReceipt?.cells,null);
  f.drawing.confirm(f.roomId,room.head,room.head);assert.equal(f.store.getRoom(f.roomId)?.confirmed.hash,room.head.hash);
  assert.equal(f.drawing.propose(f.roomId,f.owner,a,()=>false).type,'canvas.accepted');
 }finally{await f.close();}
});
test('retained altered retries and gaps fail; old counters return no fabricated acceptance; failed writes roll back',async()=>{
 const f=await fixture();try{
  const first=f.op(f.owner,1,[[0,3]]);f.drawing.propose(f.roomId,f.owner,first,()=>true);
  assert.throws(()=>f.drawing.propose(f.roomId,f.owner,f.op(f.owner,1,[[0,3]]),()=>true));
  assert.throws(()=>f.drawing.propose(f.roomId,f.guest,f.op(f.guest,2,[[0,3]]),()=>true));
  const head=f.store.getRoom(f.roomId)!.head;f.drawing.confirm(f.roomId,head,head);
  const put=f.store.putRoom.bind(f.store);f.store.putRoom=r=>{put(r);throw new Error('SYNTHETIC_COMMIT_CUT');};
  assert.throws(()=>f.drawing.propose(f.roomId,f.owner,f.op(f.owner,2,[[1,4]]),()=>true));f.store.putRoom=put;assert.equal(f.store.getRoom(f.roomId)?.head.revision,1);
  f.drawing.propose(f.roomId,f.owner,f.op(f.owner,2,[[1,4]]),()=>true);
  assert.equal(f.drawing.propose(f.roomId,f.owner,first,()=>false).type,'canvas.obsolete');
  assert.equal(f.store.getRoom(f.roomId)?.head.revision,2);
 }finally{await f.close();}
});
test('durably accepted work survives lost output/restart, while sockets and readiness do not',async()=>{
 const f=await fixture();try{
  const op=f.op(f.owner,1,[[5,6]]);f.drawing.propose(f.roomId,f.owner,op,()=>true);
  f.closeStore();const reopened=new Store(f.filename),restarted=new Grants(new Uint8Array(32).fill(4)),drawing=new Drawing(reopened,restarted);
  try{const duplicate=drawing.propose(f.roomId,f.owner,op,()=>false);assert.equal(duplicate.type,'canvas.accepted');assert.equal(reopened.getRoom(f.roomId)?.head.revision,1);assert.equal(reopened.getRoom(f.roomId)?.confirmed.revision,0);assert.throws(()=>drawing.propose(f.roomId,f.guest,f.op(f.guest,1,[[6,5]]),()=>false));}finally{reopened.close();restarted.close();}
 }finally{await f.close();}
});

test('persisted counter totals must match the global head and exhausted counters/revisions never wrap',async()=>{
 const f=await fixture();try{
  const room=f.store.getRoom(f.roomId)!,max=Number.MAX_SAFE_INTEGER;
  const {gridHash}=await import('../../shared/canonical.js');
  const hash=gridHash(f.roomId,max,room.head.pixels),receipt={counter:max,operationId:f.op(f.owner,1,[[0,1]]).operationId,operationDigest:'0'.repeat(64),revision:max,hash,cells:null};
  room.creator.lastCounter=max;room.creator.lastReceipt=receipt;room.head={...room.head,revision:max,hash};room.confirmed={...room.head};
  f.store.transaction(()=>f.store.putRoom(room));
  assert.throws(()=>f.drawing.propose(f.roomId,f.guest,f.op(f.guest,1,[[0,1]]),()=>true));
  assert.throws(()=>f.drawing.propose(f.roomId,f.owner,{...f.op(f.owner,1,[[0,1]]),counter:max+1},()=>true));
  const altered={...room,creator:{...room.creator,lastCounter:max-1,lastReceipt:{...receipt,counter:max-1}}};
  const {validateRoom}=await import('../../server/src/records.js');assert.throws(()=>validateRoom(altered));
 }finally{await f.close();}
});
