import { test, expect } from '../fixtures/extension.js';
import { pairedUi, clickOverlay } from '../fixtures/paired-ui.js';
test('native peer Leave clears all managed popup material through the state notification', async () => {
  const pair = await pairedUi();
  try {
    // Seed an unsubmitted field in a retained trusted view; no code or clipboard is exported.
    await pair.ownerPopup.evaluate(() => { (document.getElementById('incoming') as HTMLTextAreaElement).value = 'Synthetic retained input'; });
    await pair.guestPopup.getByRole('button', { name: 'Leave session', exact: true }).click();
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Not connected');
    for (const id of ['incoming', 'outgoing']) await expect.poll(() => pair.ownerPopup.locator('#' + id).inputValue().then(value => value.length === 0)).toBe(true);
  } finally { await pair.close(); }
});
test('manual Retry from another trusted popup clears state errors after both members act',async()=>{
 const pair=await pairedUi();try{
  pair.service.protocolFailure('partner');await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connection needs attention');
  await expect(pair.ownerPopup.getByRole('alert')).toContainText('invalid message stopped this connection');
  const controls=await pair.first.context.newPage();await controls.goto(pair.ownerPopup.url());await controls.getByRole('button',{name:'Retry',exact:true}).click();
  await pair.guestPopup.getByRole('button',{name:'Retry',exact:true}).click();await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connected');await expect(pair.ownerPopup.getByRole('alert')).toBeHidden();
  await controls.getByRole('button',{name:'Leave session',exact:true}).click();await expect(pair.ownerPopup.getByRole('status')).toHaveText('Not connected');
 }finally{await pair.close();}
});
test('popup Leave clears a connection error without an overlay Leave control',async()=>{const pair=await pairedUi();try{pair.service.protocolFailure('partner');await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connection needs attention');await expect(pair.owner.getByRole('button',{name:'Leave',exact:true})).toHaveCount(0);await pair.ownerPopup.getByRole('button',{name:'Leave session',exact:true}).click();await expect(pair.ownerPopup.getByRole('status')).toHaveText('Not connected');await expect(pair.ownerPopup.getByRole('alert')).toBeHidden();}finally{await pair.close();}});

test('native authoritative reads retire stale popup feedback while rejected input remains readable', async () => {
 const pair = await pairedUi();
 try {
  const feedback = async (code: string, sticky = false) => pair.ownerPopup.evaluate(({code, sticky}) => {
   (globalThis as unknown as {__fvPopupTest: {feedback(code: string, sticky: boolean): void}}).__fvPopupTest.feedback(code, sticky);
  }, {code, sticky});
  await feedback('SERVICE_UNAVAILABLE');
  await expect(pair.ownerPopup.getByRole('alert')).toBeHidden();
  await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connected');
  await feedback('INVALID_INPUT', true);
  await pair.ownerPopup.waitForTimeout(600);
  await expect(pair.ownerPopup.getByRole('alert')).toContainText('invitation is not valid');
  await feedback('SERVICE_UNAVAILABLE');
  const controls = await pair.first.context.newPage(); await controls.goto(pair.ownerPopup.url());
  await controls.getByRole('button', {name: 'Leave session', exact: true}).click();
  await expect(pair.ownerPopup.getByRole('status')).toHaveText('Not connected');
  await expect(pair.ownerPopup.getByRole('alert')).toBeHidden();
 } finally { await pair.close(); }
});

test('popup and overlay distinguish an absent partner from an unavailable service', async () => {
 const pair = await pairedUi();
 try {
  pair.service.holdOpening('room.resume'); pair.service.disconnect('partner');
  await expect(pair.ownerPopup.getByRole('alert')).toContainText('service is reachable, but your partner is disconnected');
  await expect(pair.owner.locator('#recovery-note')).toContainText('service is reachable, but your partner is disconnected');
  await pair.ownerPopup.waitForTimeout(2200);
  await expect(pair.ownerPopup.getByRole('alert')).toContainText('partner is disconnected');
  pair.service.networkDown();
  await expect(pair.ownerPopup.getByRole('alert')).toContainText('service is unreachable');
  await expect(pair.owner.locator('#recovery-note')).toContainText('service is unreachable');
 } finally { await pair.close(); }
});
