import { createServer } from 'node:http';
import type { Socket } from 'node:net';
import type { BrowserContext, Page } from '@playwright/test';
import { expect } from '@playwright/test';

export async function toolbarPopup(context: BrowserContext, extensionId: string, host: Page): Promise<Page> {
  // Chrome exposes native action popups as "other" targets in some versions.
  process.env.PW_CHROMIUM_ATTACH_TO_OTHER = '1';
  await host.bringToFront();
  const pageSession = await context.newCDPSession(host);
  const { targetInfo } = await pageSession.send('Target.getTargetInfo');
  await pageSession.detach();
  const cdp = await context.browser()!.newBrowserCDPSession();
  try {
    const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    const target = targetInfos.find(tab => tab.targetId === targetInfo.parentId)
      ?? (targetInfos.filter(tab => tab.url === host.url()).length === 1 ? targetInfos.find(tab => tab.url === host.url()) : undefined);
    if (!target) throw new Error('FIXTURE_TAB_TARGET_UNAVAILABLE');
    const opened = context.waitForEvent('page');
    void opened.catch(() => {});
    await cdp.send('Extensions.triggerAction', { id: extensionId, targetId: target.targetId });
    const popup = await opened;
    await popup.waitForLoadState('domcontentloaded');
    return popup;
  } finally { await cdp.detach(); }
}
export async function website(): Promise<{ origin: string; close(): Promise<void> }> {
  const sockets = new Set<Socket>();
  const server = createServer((_request, response) => {
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.end('<!doctype html><title>Local fixture</title><main id="sentinel">Page content remains unchanged</main><div style="height:3000px"></div>');
  });
  server.on('connection', socket => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address(); if (!address || typeof address === 'string') throw new Error('Fixture server unavailable');
  return { origin: `http://127.0.0.1:${address.port}`, close: () => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
    // Native browser preconnects may never send an HTTP request. Close only sockets
    // owned by this disposable fixture so teardown cannot await an open tab forever.
    for (const socket of sockets) socket.destroy();
  }) };
}
export async function grantFixtureSite(context: BrowserContext, extensionId: string, hostPage: Page, pattern = 'http://127.0.0.1/*'): Promise<void> {
  // Preapprove Chrome's native dialog in disposable profiles, then click the actual
  // toolbar popup. Do not activate optional permissions by bypassing the app button.
  const manager = await context.newPage(); await manager.goto('chrome://extensions'); await hostPage.bringToFront();
  try {
    await manager.evaluate(async ({ extensionId, pattern }) => {
      const api = chrome as typeof chrome & { developerPrivate: { addHostPermission(id: string, host: string, callback: () => void): void } };
      await new Promise<void>((resolve, reject) => api.developerPrivate.addHostPermission(extensionId, pattern, () => {
        if (chrome.runtime.lastError) reject(new Error('Fixture host grant failed')); else resolve();
      }));
    }, { extensionId, pattern });
  } finally { await manager.close(); }
  const popup = await toolbarPopup(context, extensionId, hostPage);
  try {
    const granted = await popup.evaluate(origin => chrome.permissions.contains({ origins: [origin + '/*'] }), new URL(hostPage.url()).origin);
    const button = popup.getByRole('button', { name: granted ? 'Show canvas' : 'Allow on this site', exact: true });
    await expect(button).toBeEnabled();
    await button.click();
    await expect(popup.getByTestId('site-status')).toHaveText('Site access granted');
  } catch (error) {
    process.stdout.write(JSON.stringify(await popup.evaluate(async () => {
      const focused = await chrome.windows.getLastFocused(), button = document.getElementById('site') as HTMLButtonElement;
      return { permissionButtonDisabled: button.disabled, permissionButtonIsShow: button.textContent === 'Show canvas', permissionOriginMissing: !document.getElementById('site-origin')!.textContent,
        permissionChannelClosed: document.getElementById('error')!.textContent!.includes('extension connection ended'), permissionFocusedNormal: focused.focused === true && focused.type === 'normal',
        permissionGrantedStatus: document.getElementById('site-status')!.textContent === 'Site access granted' };
    })) + '\n');
    throw error;
  } finally { await popup.close(); }
}
