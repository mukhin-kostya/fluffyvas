import { test,expect,launchExtension } from '../fixtures/extension.js';
import { browserRoomService } from '../fixtures/room-service.js';
test('native workers reject solo input and concurrently draw in one service order with shared confirmation',async()=>{
 const first=await launchExtension(true),second=await launchExtension(true),service=await browserRoomService(new Set([first.extensionId,second.extensionId]));
 try{
  const a=await first.context.newPage(),b=await second.context.newPage();
  await a.goto(`chrome-extension://${first.extensionId}/harness/room.html`);await b.goto(`chrome-extension://${second.extensionId}/harness/room.html`);
  await Promise.all([a.evaluate(()=>globalThis.__fvRoomTest.startRoom()),b.evaluate(()=>globalThis.__fvRoomTest.startRoom())]);
  const invitation=await a.evaluate(()=>globalThis.__fvRoomTest.create());
  expect(await a.evaluate(async()=>{let rejected=0;for(let i=0;i<100;i++)try{await globalThis.__fvRoomTest.draw([[0,1]]);}catch(error){if((error as {code?:string}).code==='STATE_MISMATCH')rejected++;}return rejected;})).toBe(100);
  expect(service.store.rooms()[0]?.head.revision).toBe(0);
  await b.evaluate(code=>globalThis.__fvRoomTest.join(code),invitation.invitation);
  for(const page of [a,b])await expect.poll(async()=>(await page.evaluate(()=>globalThis.__fvRoomTest.status())).state).toBe('connected');
  await Promise.all([a.evaluate(()=>globalThis.__fvRoomTest.draw([[0,1],[1,3]])),b.evaluate(()=>globalThis.__fvRoomTest.draw([[0,2],[2,4]]))]);
  for(const page of [a,b])await expect.poll(async()=>{const c=await page.evaluate(()=>globalThis.__fvRoomTest.canvas());return c?.confirmedRevision;}).toBe(2);
  const left=await a.evaluate(()=>globalThis.__fvRoomTest.canvas()),right=await b.evaluate(()=>globalThis.__fvRoomTest.canvas());expect(left?.hash===right?.hash).toBe(true);expect(left?.pixels[1]).toBe('3');expect(right?.pixels[2]).toBe('4');
  await a.evaluate(()=>globalThis.__fvRoomTest.stop());await a.reload();await a.evaluate(()=>globalThis.__fvRoomTest.startRoom());
  await expect.poll(async()=>(await a.evaluate(()=>globalThis.__fvRoomTest.status())).state).toBe('connected');expect((await a.evaluate(()=>globalThis.__fvRoomTest.canvas()))?.hash===right?.hash).toBe(true);
 }finally{await first.close();await second.close();await service.close();}
});
