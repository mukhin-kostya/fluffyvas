import { test,expect } from '@playwright/test';
import { pairedUi } from '../fixtures/paired-ui.js';
test('one member Retry cannot dismiss the other member manual retry barrier',async()=>{
 const pair=await pairedUi();try{
  pair.service.protocolFailure('partner');
  await expect(pair.owner.getByRole('button',{name:'Retry',exact:true})).toBeVisible();await expect(pair.guest.getByRole('button',{name:'Retry',exact:true})).toBeVisible();
  await pair.owner.getByRole('button',{name:'Retry',exact:true}).click();
  await expect.poll(()=>pair.service.store.rooms()[0]?.creator.retryRequired).toBe(false);
  expect(pair.service.store.rooms()[0]?.partner?.retryRequired).toBe(true);await expect(pair.guest.getByRole('button',{name:'Retry',exact:true})).toBeVisible();
  await pair.guest.getByRole('button',{name:'Retry',exact:true}).click();
  for(const p of [pair.ownerPopup,pair.guestPopup])await expect(p.locator('#status')).toHaveText('Connected');
 }finally{await pair.close();}
});
