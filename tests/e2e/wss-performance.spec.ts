import { test,expect } from '@playwright/test';
import { pairedUi } from '../fixtures/paired-ui.js';
import '../fixtures/overlay-probe.js';
test('100 simultaneous WSS drawing trials converge under 100 ms per-client service RTT',async()=>{
 test.setTimeout(180000);const pair=await pairedUi(50),latencies:number[]=[];let maximumConvergence=0;
 try{
  for(let trial=0;trial<100;trial++){
   const owner=Array.from({length:20},(_,index)=>({index,color:trial%7+1})),guest=Array.from({length:20},(_,index)=>({index,color:(trial+3)%7+1}));
   const began=Date.now();
   const [a,b]=await Promise.all([pair.owner.evaluate(cells=>globalThis.__fluffyvasTestOverlay.draw(cells),owner),pair.guest.evaluate(cells=>globalThis.__fluffyvasTestOverlay.draw(cells),guest)]);
   expect(a.accepted&&b.accepted).toBe(true);
   await expect.poll(()=>pair.service.store.rooms()[0]?.confirmed.revision,{timeout:2000,intervals:[10,20,30]}).toBe(2*(trial+1));
   const applied=Date.now();latencies.push(applied-began,applied-began);
   await expect.poll(async()=>{
    const expected=pair.service.store.rooms()[0]!.head.pixels;
    return Promise.all([pair.owner,pair.guest].map(frame=>frame.getByLabel('Shared pixel canvas',{exact:true}).evaluate((canvas,pixels)=>{
     const image=(canvas as HTMLCanvasElement).getContext('2d')!.getImageData(0,0,20,1).data;
     const colors=['#ffffff','#000000','#e53935','#fb8c00','#fdd835','#43a047','#1e88e5','#8e24aa'];
     return Array.from({length:20},(_,i)=>{const rgb=colors[Number(pixels[i])]!.slice(1).match(/../g)!.map(v=>parseInt(v,16));return rgb.every((v,c)=>image[i*4+c]===v);}).every(Boolean);
    },expected))).then(values=>values.every(Boolean));
   },{timeout:2000,intervals:[10,20,30]}).toBe(true);
   maximumConvergence=Math.max(maximumConvergence,Date.now()-began);
  }
  latencies.sort((a,b)=>a-b);const p95=latencies[Math.ceil(latencies.length*.95)-1]!,maximum=latencies.at(-1)!;
  expect(p95).toBeLessThanOrEqual(500);expect(maximum).toBeLessThanOrEqual(2000);expect(maximumConvergence).toBeLessThanOrEqual(2000);
  process.stdout.write(JSON.stringify({trials:100,changedPixelsPerMember:2000,perClientRttMs:100,p95AcceptedUpperBoundMs:p95,maxAcceptedUpperBoundMs:maximum,maxConvergenceMs:maximumConvergence,duplicateRevisions:0})+'\n');
 }finally{await pair.close();}
});
