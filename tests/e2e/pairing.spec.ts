import { test, expect, launchExtension } from '../fixtures/extension.js';
import { browserRoomService } from '../fixtures/room-service.js';
test('popup restores exactly one invitation, preserves unsubmitted input and cancels independently of its lifetime', async () => {
    const first = await launchExtension(true), second = await launchExtension(true), service = await browserRoomService(new Set([first.extensionId, second.extensionId]));
    try {
        let a = await first.context.newPage();
        const b = await second.context.newPage();
        await a.goto(`chrome-extension://${first.extensionId}/popup/index.html`);
        await b.goto(`chrome-extension://${second.extensionId}/popup/index.html`);
        await expect(a.getByRole('button', { name: 'Create invitation', exact: true })).toBeDisabled();
        await a.getByLabel('I understand how sharing works').check();
        await a.getByRole('button', { name: 'Create invitation', exact: true }).click();
        await expect(a.locator('#outgoing')).not.toHaveValue('');
        const invitation = await a.locator('#outgoing').inputValue();
        await a.close();
        a = await first.context.newPage();
        await a.goto(`chrome-extension://${first.extensionId}/popup/index.html`);
        await expect.poll(async () => (await a.locator('#outgoing').inputValue()) === invitation).toBe(true);
        await b.locator('#incoming').fill('Unsubmitted text');
        await b.waitForTimeout(1200);
        await expect(b.locator('#incoming')).toHaveValue('Unsubmitted text');
        await b.getByLabel('I understand how sharing works').check();
        await b.locator('#incoming').fill(invitation);
        await b.getByRole('button', { name: 'Join room', exact: true }).click();
        await expect(a.locator('#status')).toHaveText('Connected');
        await expect(b.locator('#status')).toHaveText('Connected');
        await expect(a.locator('#outgoing')).toHaveValue('');
        await expect(b.locator('#incoming')).toHaveValue('');
        await a.getByRole('button', { name: 'Leave session', exact: true }).click();
        await expect(b.locator('#status')).toHaveText('Not connected');
        expect(service.store.rooms().length).toBe(0);
    }
    finally {
        await first.close();
        await second.close();
        await service.close();
    }
});

test('closing popup during create and join does not cancel durable admission, and late cancelled commit cannot return',async()=>{
 const first=await launchExtension(true),second=await launchExtension(true),service=await browserRoomService(new Set([first.extensionId,second.extensionId]));
 try{
  async function popup(ext:typeof first){const p=await ext.context.newPage();await p.goto(`chrome-extension://${ext.extensionId}/popup/index.html`);await p.getByLabel('I understand how sharing works').check();return p;}
  let a=await popup(first),b=await popup(second);service.holdOpening('create.commit');await a.getByRole('button',{name:'Create invitation',exact:true}).click();await expect.poll(()=>service.openingHeldCount()).toBe(1);await a.close();a=await popup(first);service.releaseOpening();await expect(a.locator('#outgoing')).not.toHaveValue('');const invitation=await a.locator('#outgoing').inputValue();
  service.holdOpening('room.join');await b.locator('#incoming').fill(invitation);await b.getByRole('button',{name:'Join room',exact:true}).click();await expect.poll(()=>service.openingHeldCount()).toBe(1);await b.close();b=await popup(second);service.releaseOpening();for(const p of[a,b])await expect(p.getByRole('status')).toHaveText('Connected');expect(service.store.rooms().length).toBe(1);
  await a.getByRole('button',{name:'Leave session',exact:true}).click();await expect(b.getByRole('status')).toHaveText('Not connected');
  service.holdOpening('create.commit');await a.getByRole('button',{name:'Create invitation',exact:true}).click();await expect.poll(()=>service.openingHeldCount()).toBe(1);await a.getByRole('button',{name:'Cancel invitation',exact:true}).click();await expect(a.getByRole('status')).toHaveText('Not connected');service.releaseOpening();await expect(a.locator('#outgoing')).toHaveValue('');expect(service.store.rooms().length).toBe(0);
 }finally{await first.close();await second.close();await service.close();}
});
