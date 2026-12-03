import { test, expect, launchExtension } from '../fixtures/extension.js';
import { pairedUi } from '../fixtures/paired-ui.js';
import { browserRoomService } from '../fixtures/room-service.js';
import { toolbarPopup, website } from '../fixtures/website.js';
test('named popup sharing/copy/cancel/site controls work from the keyboard without touching the system clipboard', async () => {
  const extension = await launchExtension(true), fixture = await website(),service=await browserRoomService(new Set([extension.extensionId]));
  try {
    let popup = await extension.context.newPage(); await popup.goto(`chrome-extension://${extension.extensionId}/popup/index.html`);
    const create = popup.getByRole('button', { name: 'Create invitation', exact: true }); await expect(create).toBeEnabled(); await create.press('Enter');
    await expect.poll(() => popup.getByLabel('Your private invitation', { exact: true }).inputValue().then(value => /^[A-Z0-9]{6}$/.test(value))).toBe(true);
    await popup.evaluate(() => {
      Reflect.set(globalThis, '__copyIntents', 0);
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => {
        Reflect.set(globalThis, '__copyIntents', Number(Reflect.get(globalThis, '__copyIntents')) + 1); return Promise.resolve();
      } } });
    });
    await popup.getByRole('button', { name: 'Copy invitation', exact: true }).press('Enter');
    await expect(popup.getByRole('tooltip')).toHaveText('Copied');
    await expect(popup.locator('#code-help')).toBeHidden();
    await expect(popup.getByRole('tooltip')).toBeHidden({ timeout: 1500 });
    expect(await popup.evaluate(() => Reflect.get(globalThis, '__copyIntents'))).toBe(1);
    await popup.getByRole('button', { name: 'Cancel invitation', exact: true }).press('Enter');
    await expect(popup.getByRole('status')).toHaveText('Not connected');
    await expect.poll(() => popup.getByLabel('Your private invitation', { exact: true }).inputValue().then(value => value.length === 0)).toBe(true);
    const host = await extension.context.newPage(); await host.goto(fixture.origin); await host.bringToFront();
    await popup.close();
    popup = await toolbarPopup(extension.context, extension.extensionId, host);
    await popup.evaluate(() => { chrome.permissions.request = (() => Promise.resolve(false)) as typeof chrome.permissions.request; });
    await expect(popup.getByRole('button', { name: 'Allow on this site', exact: true })).toBeEnabled();
    await popup.getByRole('button', { name: 'Allow on this site', exact: true }).press('Enter');
    await expect(popup.getByRole('alert')).toContainText('Site access was not granted.'); expect(host.frames().length).toBe(1);
    await popup.getByLabel('Invitation from your partner').pressSequentially('invalid');
    await popup.getByRole('button', { name: 'Join room', exact: true }).press('Enter');
    await expect(popup.getByRole('alert')).toHaveText('This invitation is not valid. Enter the 6-letter-or-digit invitation code.');
  } finally { await extension.close(); await fixture.close();await service.close(); }
});
test('palette, movement and Retry work in the frame; Leave remains in the popup', async () => {
  const pair = await pairedUi();
  try {
    for (const name of ['White', 'Black', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple'])
      await expect(pair.owner.getByRole('button', { name, exact: true })).toBeEnabled();
    await pair.owner.getByRole('button', { name: 'Red', exact: true }).press('Enter');
    await expect(pair.owner.getByRole('button', { name: 'Red', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(pair.owner.getByRole('status')).toHaveText('Connected');
    const left = pair.owner.getByRole('button', { name: 'Move canvas left', exact: true }); await left.press('Enter'); await expect(left).toBeEnabled();
    const session = await pair.first.context.newCDPSession(pair.ownerHost); const tree = await session.send('Accessibility.getFullAXTree');
    for (const edge of ['top', 'right', 'bottom', 'left']) expect(tree.nodes.some(node => node.role?.value === 'button' && node.name?.value === `Move canvas from ${edge} edge; use arrow keys`)).toBe(true);
    const edge = tree.nodes.find(node => node.role?.value === 'button' && node.name?.value === 'Move canvas from left edge; use arrow keys')!;
    const handle = await session.send('DOM.resolveNode', { backendNodeId: edge.backendDOMNodeId! });
    await session.send('Runtime.callFunctionOn', { objectId: handle.object.objectId!, functionDeclaration: 'function(){this.focus()}' });
    const before = (await pair.ownerHost.locator('[popover]').boundingBox())!.x; await pair.ownerHost.keyboard.press('ArrowLeft');
    await expect.poll(async () => Math.round((await pair.ownerHost.locator('[popover]').boundingBox())!.x)).toBe(Math.round(before - 16)); await session.detach();
    pair.service.protocolFailure('partner');
    await expect(pair.owner.getByRole('button', { name: 'Retry', exact: true })).toBeVisible();
    await pair.owner.getByRole('button', { name: 'Retry', exact: true }).press('Enter');
    await expect(pair.guest.getByRole('button',{name:'Retry',exact:true})).toBeVisible();await pair.guest.getByRole('button',{name:'Retry',exact:true}).press('Enter');await expect(pair.owner.getByRole('status')).toHaveText('Connected');
    await expect(pair.owner.getByRole('button', { name: 'Leave', exact: true })).toHaveCount(0);
    await pair.ownerPopup.getByRole('button', { name: 'Leave session', exact: true }).press('Enter');
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Not connected');
    await expect(pair.ownerHost.locator('[popover]')).toHaveCount(0);
  } finally { await pair.close(); }
});
