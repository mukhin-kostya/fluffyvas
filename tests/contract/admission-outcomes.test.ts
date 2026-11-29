import { test,expect } from '@playwright/test';
import { launchExtension } from '../fixtures/extension.js';
import { serviceProcess } from '../fixtures/service-process.js';
for(const cut of ['create','join']as const)test(`unknown ${cut} result after service commit reconciles the same membership`,async()=>{
 test.setTimeout(45000);const first=await launchExtension(true),second=await launchExtension(true),service=await serviceProcess(new Set([first.extensionId,second.extensionId]));
 try{
  const a=await first.context.newPage(),b=await second.context.newPage();for(const [p,ext]of [[a,first],[b,second]]as const){await p.goto(`chrome-extension://${ext.extensionId}/popup/index.html`);await p.getByLabel('I understand how sharing works').check();}
  if(cut==='create')await service.command('cut-opened');
  await a.getByRole('button',{name:'Create invitation',exact:true}).click();
  if(cut==='join'){await expect(a.locator('#outgoing')).not.toHaveValue('');const invite=await a.locator('#outgoing').inputValue();await b.locator('#incoming').fill(invite);await service.command('cut-opened');await b.getByRole('button',{name:'Join room',exact:true}).click();}
  await service.waitCrash();await service.start();const target=cut==='create'?a:b;
  await expect(target.getByRole('button',{name:'Retry',exact:true})).toBeVisible();await target.getByRole('button',{name:'Retry',exact:true}).click();
  if(cut==='create'){await expect(a.locator('#outgoing')).not.toHaveValue('');const invite=await a.locator('#outgoing').inputValue();await b.locator('#incoming').fill(invite);await b.getByRole('button',{name:'Join room',exact:true}).click();}
  for(const p of [a,b])await expect(p.getByRole('status')).toHaveText('Connected',{timeout:15000});const summary=await service.summary();expect(summary.rooms===1&&summary.revision===0&&summary.ready).toBe(true);
 }finally{await first.close();await second.close();await service.close();}
});
