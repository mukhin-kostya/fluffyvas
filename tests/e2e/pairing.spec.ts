import { test, expect, launchExtension } from '../fixtures/extension.js';
test('clean installation explains manual sharing and never admits solo drawing', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/popup/index.html`);
  await expect(page.getByRole('heading', { name: 'FluffyVas' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Not connected');
  await expect(page.getByLabel('I understand how sharing works')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create offer', exact: true })).toBeDisabled();
  await page.getByText('How sharing works', { exact: true }).click();
  await expect(page.getByText('Your partner and Cloudflare STUN can see network address information.', { exact: true })).toBeVisible();
  await expect(page.getByText('Copied connection messages can contain network addresses and temporary ICE credentials.', { exact: true })).toBeVisible();
  await expect(page.getByText('Substituted connection messages can select a different peer. Choose a sharing method you trust.', { exact: true })).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
});

test('Leave and Cancel clear managed code fields while ordinary idle reads preserve new input', async () => {
  const extension = await launchExtension(true);
  try {
    const popup = await extension.context.newPage(); await popup.goto(`chrome-extension://${extension.extensionId}/popup/index.html`);
    await popup.getByLabel('I understand how sharing works').check();
    for (const action of ['Cancel exchange', 'Leave session']) {
      await popup.getByRole('button', { name: 'Create offer', exact: true }).click();
      await expect.poll(() => popup.locator('#outgoing').inputValue().then(value => value.startsWith('FV1:'))).toBe(true);
      await popup.locator('#incoming').fill('Synthetic unsent material');
      await popup.getByRole('button', { name: action, exact: true }).click();
      await expect(popup.getByRole('status')).toHaveText('Not connected');
      for (const id of ['incoming', 'outgoing']) await expect.poll(() => popup.locator('#' + id).inputValue().then(value => value.length === 0)).toBe(true);
      await popup.locator('#incoming').fill('Fresh synthetic input');
      await popup.evaluate(() => new Promise(resolve => setTimeout(resolve, 1100)));
      expect(await popup.locator('#incoming').inputValue().then(value => value === 'Fresh synthetic input')).toBe(true);
    }
  } finally { await extension.close(); }
});

test('popup code expiry clears both managed fields and a canceled create cannot repopulate them', async () => {
  const extension = await launchExtension(true);
  try {
    const popup = await extension.context.newPage(); await popup.goto(`chrome-extension://${extension.extensionId}/popup/index.html`);
    await popup.getByLabel('I understand how sharing works').check();
    await popup.getByRole('button', { name: 'Create offer', exact: true }).click();
    await expect.poll(() => popup.locator('#outgoing').inputValue().then(value => value.startsWith('FV1:'))).toBe(true);
    await popup.locator('#incoming').fill('Synthetic expiry input');
    const now = await popup.evaluate(() => Date.now()); await popup.clock.setFixedTime(now + 600_001);
    for (const id of ['incoming', 'outgoing']) await expect.poll(() => popup.locator('#' + id).inputValue().then(value => value.length === 0)).toBe(true);
    await popup.getByRole('button', { name: 'Leave session', exact: true }).click();
    await expect(popup.getByRole('status')).toHaveText('Not connected');
    await popup.getByRole('button', { name: 'Create offer', exact: true }).click();
    await popup.getByRole('button', { name: 'Leave session', exact: true }).click();
    await expect(popup.getByRole('status')).toHaveText('Not connected');
    await popup.evaluate(() => new Promise(resolve => setTimeout(resolve, 600)));
    for (const id of ['incoming', 'outgoing']) expect(await popup.locator('#' + id).inputValue().then(value => value.length === 0)).toBe(true);
  } finally { await extension.close(); }
});
test('a host page without access gets an explicit request control and no automatic prompt', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/popup/index.html`);
  await expect(page.getByRole('button', { name: 'Allow on this site' })).toBeVisible();
  await expect(page.getByTestId('site-status')).toContainText(/No active page|Unsupported page|Site access/);
});
