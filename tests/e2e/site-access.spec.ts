import { test, expect, launchExtension } from '../fixtures/extension.js';
import { pairedUi } from '../fixtures/paired-ui.js';
import { grantFixtureSite, toolbarPopup, website } from '../fixtures/website.js';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('a rebuilt popup explains when Chrome still has the old manifest permissions loaded', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'fluffyvas-old-permissions-')), site = await website();
  let extension: Awaited<ReturnType<typeof launchExtension>> | null = null;
  try {
    await cp(path.resolve('.test-build/extension'), directory, { recursive: true });
    const file = path.join(directory, 'manifest.json'), manifest = await readFile(file, 'utf8');
    const old = JSON.parse(manifest) as { permissions: string[] };
    old.permissions = old.permissions.filter(permission => permission !== 'activeTab');
    await writeFile(file, JSON.stringify(old));
    extension = await launchExtension(true, directory);
    await writeFile(file, manifest); // Updating files does not reload Chrome's installed permissions.
    let host = await extension.context.newPage(); await host.goto(site.origin);
    let popup = await toolbarPopup(extension.context, extension.extensionId, host);
    await expect(popup.getByRole('button', { name: 'Allow on this site', exact: true })).toBeDisabled();
    await expect(popup.locator('#site-help')).toContainText('Reload FluffyVas on chrome://extensions');
    await popup.evaluate(() => chrome.runtime.reload()).catch(() => {});
    await extension.restart();
    host = await extension.context.newPage(); await host.goto(site.origin);
    popup = await toolbarPopup(extension.context, extension.extensionId, host);
    await expect(popup.getByRole('button', { name: 'Allow on this site', exact: true })).toBeEnabled();
    await expect(popup.locator('#site-origin')).toHaveText(site.origin);
  } finally { await extension?.close(); await site.close(); await rm(directory, { recursive: true, force: true }); }
});

test('toolbar invocation alone does not grant persistent access; the real Allow button grants only the current site', async () => {
  const extension = await launchExtension(true), site = await website();
  try {
    const host = await extension.context.newPage(); await host.goto(site.origin);
    const popup = await toolbarPopup(extension.context, extension.extensionId, host);
    await expect(popup.getByRole('button', { name: 'Allow on this site', exact: true })).toBeEnabled();
    await expect(popup.locator('#site-origin')).toHaveText(site.origin);
    expect(await popup.evaluate(() => chrome.permissions.contains({ origins: ['http://127.0.0.1/*'] }))).toBe(false);
    expect(host.frames().length).toBe(1);
    await popup.close();
    await grantFixtureSite(extension.context, extension.extensionId, host);
    await expect.poll(() => host.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1);
    expect(await extension.context.serviceWorkers()[0]!.evaluate(() => chrome.permissions.contains({ origins: ['https://unrelated.invalid/*'] }))).toBe(false);
    await host.goto('chrome://extensions');
    const restricted = await toolbarPopup(extension.context, extension.extensionId, host);
    await expect(restricted.getByRole('button', { name: 'Allow on this site', exact: true })).toBeDisabled();
    await expect(restricted.locator('#site-help')).toContainText('Open a regular website');
  } finally { await extension.close(); await site.close(); }
});

test('denied or failed site prompts remain visible and retryable without disconnecting the room', async () => {
  const pair = await pairedUi();
  try {
    await pair.first.context.serviceWorkers()[0]!.evaluate(() => chrome.permissions.remove({ origins: ['http://127.0.0.1/*'] }));
    await expect.poll(() => pair.ownerHost.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(0);
    const popup = await toolbarPopup(pair.first.context, pair.first.extensionId, pair.ownerHost);
    for (const fail of [false, true]) {
      await popup.evaluate(({ fail, origin }) => {
        const state = globalThis as typeof globalThis & { permissionProbe?: { origin: boolean; gesture: boolean } };
        chrome.permissions.request = ((request: chrome.permissions.Permissions) => {
          state.permissionProbe = { origin: JSON.stringify(request) === JSON.stringify({ origins: [origin + '/*'] }), gesture: navigator.userActivation.isActive };
          return fail ? Promise.reject(new Error('FIXTURE_PERMISSION_FAILURE')) : Promise.resolve(false);
        }) as typeof chrome.permissions.request;
      }, { fail, origin: new URL(pair.ownerHost.url()).origin });
      await popup.getByRole('button', { name: 'Allow on this site', exact: true }).click();
      const expected = fail ? 'Could not request site access.' : 'Site access was not granted.';
      await expect(popup.getByRole('alert')).toContainText(expected);
      await popup.waitForTimeout(800); // Repeated view polling must not erase the user's result.
      await expect(popup.getByRole('alert')).toContainText(expected);
      expect(await popup.evaluate(() => (globalThis as typeof globalThis & { permissionProbe?: unknown }).permissionProbe)).toEqual({ origin: true, gesture: true });
      await expect(popup.getByRole('status')).toHaveText('Connected');
      await expect(popup.getByRole('button', { name: 'Allow on this site', exact: true })).toBeEnabled();
      expect(await popup.evaluate(() => chrome.permissions.contains({ origins: ['http://127.0.0.1/*'] }))).toBe(false);
      expect(pair.ownerHost.frames().length).toBe(1);
    }
    expect(await pair.ownerPopup.evaluate(() => chrome.permissions.request({ origins: ['http://127.0.0.1/*'] }))).toBe(true);
    await expect(popup.getByTestId('site-status')).toHaveText('Site access granted');
    await expect(popup.getByRole('alert')).toBeHidden();
    await popup.close();
    await grantFixtureSite(pair.first.context, pair.first.extensionId, pair.ownerHost);
    await expect.poll(() => pair.ownerHost.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1);
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connected');
  } finally { await pair.close(); }
});
test('revocation and an ungranted destination retire only the view and regrant creates a fresh bound canvas', async () => {
  const pair = await pairedUi();
  try {
    await pair.first.context.serviceWorkers()[0]!.evaluate(() => chrome.permissions.remove({ origins: ['http://127.0.0.1/*'] }));
    await expect.poll(() => pair.ownerHost.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(0);
    await expect(pair.ownerPopup.getByTestId('site-status')).toHaveText('Site access required');
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connected');
    await pair.ownerHost.route('http://ungranted-fixture.test/**', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><main>Ungrant fixture</main>' }));
    await pair.ownerHost.goto('http://ungranted-fixture.test/');
    expect(pair.ownerHost.frames().length).toBe(1);
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connected');
    await grantFixtureSite(pair.first.context, pair.first.extensionId, pair.ownerHost, 'http://ungranted-fixture.test/*');
    await expect.poll(() => pair.ownerHost.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1);
    const restored = pair.ownerHost.frames().find(frame => frame.url().endsWith('/overlay/index.html'))!;
    await expect(restored.getByLabel('Shared pixel canvas', { exact: true })).toBeVisible();
    await expect(pair.guestPopup.getByRole('status')).toHaveText('Connected');
  } finally { await pair.close(); }
});
