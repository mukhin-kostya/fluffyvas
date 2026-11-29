import { test,expect } from '@playwright/test';
import { launchExtension } from '../fixtures/extension.js';
import { browserRoomService } from '../fixtures/room-service.js';
import type { Page } from '@playwright/test';
async function denied(page:Page,count:number){return page.evaluate(async count=>{let rejected=0;for(let i=0;i<count;i++)try{await globalThis.__fvRoomTest.draw([[0,1]]);}catch{rejected++;}return rejected;},count);}
test('100 edits across seven non-ready stages produce no accepted service revision',async()=>{
 const first=await launchExtension(true),second=await launchExtension(true),service=await browserRoomService(new Set([first.extensionId,second.extensionId]));
 try{
  const a=await first.context.newPage(),b=await second.context.newPage();for(const [page,ext]of [[a,first],[b,second]]as const){await page.goto(`chrome-extension://${ext.extensionId}/harness/room.html`);await page.evaluate(()=>globalThis.__fvRoomTest.startRoom());}
  const invite=await a.evaluate(()=>globalThis.__fvRoomTest.create());let rejected=await denied(a,15);
  service.holdOpening('room.join');const joining=b.evaluate(code=>globalThis.__fvRoomTest.join(code),invite.invitation);await expect.poll(async()=>(await b.evaluate(()=>globalThis.__fvRoomTest.status())).state).toBe('joining');rejected+=await denied(b,15);
  service.holdApplied('partner');service.releaseOpening();await joining;await expect.poll(async()=>(await b.evaluate(()=>globalThis.__fvRoomTest.status())).state).toBe('synchronizing');rejected+=await denied(a,15);service.release();
  await expect.poll(async()=>(await a.evaluate(()=>globalThis.__fvRoomTest.status())).state).toBe('connected');await b.evaluate(()=>globalThis.__fvRoomTest.stop());await expect.poll(async()=>(await a.evaluate(()=>globalThis.__fvRoomTest.status())).state).not.toBe('connected');rejected+=await denied(a,15);
  service.networkDown();rejected+=await denied(a,15);
  await a.evaluate(()=>globalThis.__fvRoomTest.expireRoom());rejected+=await denied(a,15);
  await a.evaluate(()=>globalThis.__fvRoomTest.leave());rejected+=await denied(a,10);
  expect(rejected).toBe(100);expect(service.store.rooms().every(r=>r.head.revision===0)).toBe(true);process.stdout.write(JSON.stringify({nonReadyAttempts:100,stages:7,acceptedEffects:0})+'\n');
 }finally{await first.close();await second.close();await service.close();}
});
