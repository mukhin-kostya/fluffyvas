import { test, expect, launchExtension } from '../fixtures/extension.js';
import { pairedUi } from '../fixtures/paired-ui.js';
import { website } from '../fixtures/website.js';
test('named popup sharing/copy/cancel/site controls work from the keyboard without touching the system clipboard', async () => {
  const extension = await launchExtension(true), fixture = await website();
  try {
    const popup = await extension.context.newPage(); await popup.goto(`chrome-extension://${extension.extensionId}/popup/index.html`);
    const consent = popup.getByRole('checkbox', { name: 'I understand how sharing works' }); await consent.focus(); await consent.press('Space'); await expect(consent).toBeChecked();
    const create = popup.getByRole('button', { name: 'Create offer', exact: true }); await expect(create).toBeEnabled(); await create.press('Enter');
    await expect.poll(() => popup.getByLabel('Your connection message', { exact: true }).inputValue().then(value => value.startsWith('FV1:'))).toBe(true);
    await popup.evaluate(() => {
      Reflect.set(globalThis, '__copyIntents', 0);
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => {
        Reflect.set(globalThis, '__copyIntents', Number(Reflect.get(globalThis, '__copyIntents')) + 1); return Promise.resolve();
      } } });
    });
    await popup.getByRole('button', { name: 'Copy message', exact: true }).press('Enter');
    await expect(popup.locator('#code-help')).toHaveText('Copied. Send the complete message to your partner.');
    expect(await popup.evaluate(() => Reflect.get(globalThis, '__copyIntents'))).toBe(1);
    await popup.getByRole('button', { name: 'Cancel exchange', exact: true }).press('Enter');
    await expect(popup.getByRole('status')).toHaveText('Not connected');
    await expect.poll(() => popup.getByLabel('Your connection message', { exact: true }).inputValue().then(value => value.length === 0)).toBe(true);
    const host = await extension.context.newPage(); await host.goto(fixture.origin); await host.bringToFront();
    await expect(popup.getByTestId('site-status')).toHaveText('Site access required');
    await popup.getByRole('button', { name: 'Allow on this site', exact: true }).press('Enter');
    await expect(popup.getByRole('alert')).toBeHidden(); expect(host.frames().length).toBe(1);
    await popup.getByLabel('Connection message from your partner').pressSequentially('invalid');
    await popup.getByRole('button', { name: 'Accept offer', exact: true }).press('Enter');
    await expect(popup.getByRole('alert')).toHaveText('That connection message is invalid or too large. Copy the complete message again.');
  } finally { await extension.close(); await fixture.close(); }
});
test('palette, movement, Retry and Leave have keyboard actions and textual status in the bound frame', async () => {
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
    await pair.guestPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-attack:preferences'));
    await expect(pair.owner.getByRole('button', { name: 'Retry', exact: true })).toBeVisible();
    await pair.owner.getByRole('button', { name: 'Retry', exact: true }).press('Enter');
    await expect(pair.owner.locator('#recovery-note')).toContainText('Open FluffyVas');
    await pair.owner.getByRole('button', { name: 'Leave', exact: true }).press('Enter');
    await expect(pair.owner.getByRole('status')).toHaveText('Not connected');
    await expect(pair.owner.getByRole('button', { name: 'Red', exact: true })).toBeDisabled();
  } finally { await pair.close(); }
});
