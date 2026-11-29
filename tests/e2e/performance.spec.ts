import { test,expect } from '@playwright/test';
import { pairedUi,clickOverlay } from '../fixtures/paired-ui.js';
import type { Frame } from '@playwright/test';
async function bitmapHash(frame:Frame){return frame.getByLabel('Shared pixel canvas',{exact:true}).evaluate(async element=>{const pixels=(element as HTMLCanvasElement).getContext('2d')!.getImageData(0,0,64,64).data,digest=await crypto.subtle.digest('SHA-256',pixels);return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');});}
test('30 granted tab switches and reloads preserve the same drawing and become usable within one second',async()=>{
 test.setTimeout(120000);const pair=await pairedUi();let maximum=0;
 try{
  await clickOverlay(pair.ownerHost,pair.owner.getByLabel('Shared pixel canvas',{exact:true}),{x:2,y:2});await expect(pair.owner.locator('#delivery')).toHaveText('All changes confirmed');
  const identity=pair.service.store.rooms()[0]!,expectedHash=await bitmapHash(pair.owner),next=await pair.first.context.newPage();await next.goto(pair.ownerHost.url());let current=next;
  for(let trial=0;trial<30;trial++){
   let began:number;if(trial<20){current=current===pair.ownerHost?next:pair.ownerHost;began=performance.now();await current.bringToFront();}else{await current.reload();began=performance.now();}
   await expect.poll(()=>current.frames().some(f=>f.url().endsWith('/overlay/index.html')),{timeout:1000,intervals:[10,20,50]}).toBe(true);
   const frame=current.frames().find(f=>f.url().endsWith('/overlay/index.html'))!;await expect(frame.getByLabel('Shared pixel canvas',{exact:true})).toBeVisible({timeout:1000});const elapsed=performance.now()-began;expect(elapsed).toBeLessThanOrEqual(1000);maximum=Math.max(maximum,elapsed);expect((await bitmapHash(frame))===expectedHash).toBe(true);
  }
  const room=pair.service.store.rooms()[0]!;expect(pair.service.store.rooms().length===1&&room.roomId===identity.roomId&&room.creator.memberId===identity.creator.memberId&&room.partner?.memberId===identity.partner?.memberId&&room.head.revision===1).toBe(true);
  process.stdout.write(JSON.stringify({tabSwitches:20,reloads:10,maximumUsableMs:Math.ceil(maximum),newMembers:0,unintendedRevisions:0})+'\n');
 }finally{await pair.close();}
});
