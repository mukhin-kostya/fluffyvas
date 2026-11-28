import { test, expect, launchExtension } from '../fixtures/extension.js';
import { website, grantFixtureSite } from '../fixtures/website.js';
test('trusted popup handoffs pass through the worker/offscreen boundary to native peers', async ({ context, page, extensionId }) => {
  test.setTimeout(90_000); const other = await launchExtension(true), fixture = await website();
  try {
    const partner = await other.context.newPage();
    await page.goto(`chrome-extension://${extensionId}/popup/index.html`);
    await partner.goto(`chrome-extension://${other.extensionId}/popup/index.html`);
    await page.getByLabel('I understand how sharing works').check();
    await partner.getByLabel('I understand how sharing works').check();
    await expect(page.getByRole('button', { name: 'Create offer', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Create offer', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Offer ready', { timeout: 30_000 });
    const offer = await page.getByLabel('Your connection message', { exact: true }).inputValue();
    await partner.getByLabel('Connection message from your partner').fill(offer);
    await partner.getByRole('button', { name: 'Accept offer', exact: true }).click();
    await expect(partner.getByRole('status')).toContainText('Reply ready', { timeout: 30_000 });
    const reply = await partner.getByLabel('Your connection message', { exact: true }).inputValue();
    await page.getByLabel('Connection message from your partner').fill(reply);
    await page.getByRole('button', { name: 'Import reply', exact: true }).click();
    try { await expect(page.getByRole('status')).toHaveText('Connected', { timeout: 30_000 }); }
    catch { throw new Error(JSON.stringify({
      owner: await page.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-native-state')),
      guest: await partner.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-native-state')),
      ownerError: await page.getByRole('alert').textContent(), guestError: await partner.getByRole('alert').textContent(),
    })); }
    await expect(partner.getByRole('status')).toHaveText('Connected', { timeout: 30_000 });
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.getByLabel('Your connection message', { exact: true })).toBeHidden();
    const host = await context.newPage(); await host.goto(fixture.origin); await host.bringToFront();
    await expect(page.getByTestId('site-status')).toHaveText('Site access required');
    await page.getByRole('button', { name: 'Allow on this site' }).click();
    expect(host.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(0);
    await grantFixtureSite(context, extensionId, host);
    await expect.poll(() => host.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1);
    const overlay = host.frames().find(frame => frame.url().endsWith('/overlay/index.html'))!;
    await expect(overlay.locator('canvas')).toBeVisible();
    expect(await overlay.locator('canvas').evaluate(canvas => {
      const element = canvas as HTMLCanvasElement, context = element.getContext('2d')!;
      return element.width === 64 && element.height === 64 && context.getImageData(0, 0, 64, 64).data.every(value => value === 255);
    })).toBe(true);
    const worker = context.serviceWorkers()[0]!;
    await worker.evaluate(() => chrome.permissions.remove({ origins: ['http://127.0.0.1/*'] }));
    await expect.poll(() => host.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(0);
    await expect(page.getByRole('status')).toHaveText('Connected');
    await expect(partner.getByRole('status')).toHaveText('Connected');
    await page.getByRole('button', { name: 'Leave session' }).click();
    await expect(page.getByRole('status')).toHaveText('Not connected');
    await expect(partner.getByRole('status')).toHaveText('Not connected', { timeout: 5000 });
  } finally { await other.close(); await fixture.close(); }
});
