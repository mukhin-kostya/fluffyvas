import { test, expect } from '../fixtures/extension.js';
import { website, grantFixtureSite } from '../fixtures/website.js';
test('a clean site request remains denied until browser acceptance, then mounts one authorized locked view', async ({ context, page, extensionId }) => {
  const fixture = await website();
  try {
    await page.goto(`chrome-extension://${extensionId}/popup/index.html`);
    const host = await context.newPage(); await host.goto(fixture.origin); await host.bringToFront();
    await expect(page.getByTestId('site-status')).toHaveText('Site access required');
    await page.getByRole('button', { name: 'Allow on this site' }).click();
    await expect(page.getByRole('alert')).toBeHidden();
    expect(host.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(0);
    const worker = context.serviceWorkers()[0]!;
    expect(await worker.evaluate(() => chrome.permissions.contains({ origins: ['http://127.0.0.1/*'] }))).toBe(false);
    await grantFixtureSite(context, extensionId, host);
    expect(await worker.evaluate(() => chrome.permissions.contains({ origins: ['http://127.0.0.1/*'] }))).toBe(true);
    await expect(page.getByTestId('site-status')).toHaveText('Site access granted');
    await expect.poll(() => host.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1);
    const overlay = host.frames().find(frame => frame.url().endsWith('/overlay/index.html'))!;
    await expect(overlay.getByRole('status')).toHaveText('Not connected');
    await expect(overlay.locator('canvas')).toHaveCount(0);
    await overlay.evaluate(() => document.addEventListener('click', () => Reflect.set(globalThis, '__fixtureClicked', true), { once: true }));
    await overlay.getByRole('button', { name: 'Leave', exact: true }).click();
    expect(await overlay.evaluate(() => Reflect.get(globalThis, '__fixtureClicked') === true)).toBe(true);
    await expect(host.locator('#sentinel')).toHaveText('Page content remains unchanged');
    await worker.evaluate(() => chrome.permissions.remove({ origins: ['http://127.0.0.1/*'] }));
    await expect.poll(() => host.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(0);
  } finally { await fixture.close(); }
});
test('the isolated shell and extension frame also bind on an ordinary insecure HTTP origin', async ({ context, page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/popup/index.html`);
  const host = await context.newPage();
  await host.route('http://canvas-fixture.test/**', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>HTTP fixture</title><main>Public HTTP origin</main>' }));
  await host.goto('http://canvas-fixture.test/'); await host.bringToFront();
  await grantFixtureSite(context, extensionId, host, 'http://canvas-fixture.test/*');
  try { await expect.poll(() => host.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1); }
  catch {
    const state = await context.serviceWorkers()[0]!.evaluate(async () => {
      const tab = (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]!;
      const results = await chrome.scripting.executeScript({ target: { tabId: tab.id! }, world: 'ISOLATED', func: () => ({
        secure: isSecureContext, subtle: typeof crypto.subtle !== 'undefined', shell: globalThis.__fluffyvasShell === true,
      }) });
      return results[0]!.result;
    }); throw new Error(JSON.stringify(state));
  }
  const overlay = host.frames().find(frame => frame.url().endsWith('/overlay/index.html'))!;
  await expect(overlay.getByRole('status')).toHaveText('Not connected');
  await expect(overlay.locator('canvas')).toHaveCount(0);
});
