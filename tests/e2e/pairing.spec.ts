import { test, expect, launchExtension } from '../fixtures/extension.js';
import { pairedUi, clickOverlay } from '../fixtures/paired-ui.js';
test('escaped oversized input counts once each without breaking the popup or the independent generation action', async () => {
  const extension = await launchExtension(true);
  try {
    const popup = await extension.context.newPage(); await popup.goto(`chrome-extension://${extension.extensionId}/popup/index.html`);
    await popup.getByLabel('I understand how sharing works').check();
    await popup.locator('#incoming').evaluate(element => {
      const input = element as HTMLTextAreaElement;
      for (const text of ['"'.repeat(60*1024), '\\'.repeat(60*1024), '\n'.repeat(60*1024), '"'.repeat(60*1024), '\\'.repeat(60*1024)]) {
        input.value = text; input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    await expect.poll(() => popup.locator('#incoming').inputValue().then(value => value.length === 0)).toBe(true);
    await expect(popup.getByRole('alert')).toContainText('That connection message is invalid');
    await expect(popup.locator('#admission')).toContainText('Import another message in');
    await expect(popup.getByRole('button', { name: 'Create offer', exact: true })).toBeEnabled();
    await popup.getByRole('button', { name: 'Create offer', exact: true }).click();
    await expect.poll(() => popup.locator('#outgoing').inputValue().then(value => value.startsWith('FV1:'))).toBe(true);
    await expect(popup.getByRole('status')).toContainText('Offer ready');
  } finally { await extension.close(); }
});
test('an oversized escaped local input leaves the existing native peer and authorized controls usable', async () => {
  const pair = await pairedUi();
  try {
    await pair.ownerPopup.evaluate(() => {
      const input = document.getElementById('incoming') as HTMLTextAreaElement;
      input.value = '"'.repeat(60*1024); input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(pair.ownerPopup.getByRole('alert')).toContainText('That connection message is invalid');
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connected'); await expect(pair.guestPopup.getByRole('status')).toHaveText('Connected');
    await clickOverlay(pair.ownerHost, pair.owner.getByRole('button', { name: 'Red', exact: true }));
    await expect(pair.owner.getByRole('button', { name: 'Red', exact: true })).toHaveAttribute('aria-pressed', 'true');
    const counts = await pair.ownerPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-summary')) as Record<string, number>;
    expect(counts.hello).toBe(1);
  } finally { await pair.close(); }
});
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
