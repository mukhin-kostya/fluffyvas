import test from 'node:test';
import assert from 'node:assert/strict';
import { drawingFixture } from '../fixtures/drawing-service.js';
test('100 ordered conflicts and retained duplicate resolutions have exactly 200 effects',async()=>{
 const f=await drawingFixture(),durations:number[]=[];
 try{
  for(let trial=0;trial<100;trial++){
   const a=f.op(f.owner,trial+1,[[0,trial%7+1]]),b=f.op(f.guest,trial+1,[[0,(trial+3)%7+1]]),began=performance.now();
   f.drawing.propose(f.roomId,f.owner,a,()=>true);f.drawing.propose(f.roomId,f.guest,b,()=>true);const head=f.store.getRoom(f.roomId)!.head;
   if(trial%10===0){f.drawing.propose(f.roomId,f.owner,a,()=>false);f.drawing.propose(f.roomId,f.guest,b,()=>false);}
   assert.equal(head.revision,2*(trial+1));assert.equal(head.pixels[0],String((trial+3)%7+1));f.drawing.confirm(f.roomId,head,head);durations.push(performance.now()-began);
  }
  const room=f.store.getRoom(f.roomId)!;assert.equal(room.confirmed.hash,room.head.hash);assert.equal(room.creator.lastCounter,100);assert.equal(room.partner?.lastCounter,100);
  durations.sort((a,b)=>a-b);assert.ok(durations[94]!<500&&durations.at(-1)!<2000);
  process.stdout.write(JSON.stringify({sqliteDrawingTrials:100,effects:200,retainedDuplicatePairs:10,p95Ms:Math.ceil(durations[94]!),maximumMs:Math.ceil(durations.at(-1)!)})+'\n');
 }finally{await f.close();}
});
