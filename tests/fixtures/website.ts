import { createServer } from 'node:http';
import type { Socket } from 'node:net';
import type { BrowserContext, Page } from '@playwright/test';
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
  // Simulate acceptance through Chrome's own extension-management surface. This is
  // isolated browser tooling, never an application permission or runtime bridge.
  const manager = await context.newPage(); await manager.goto('chrome://extensions'); await hostPage.bringToFront();
  try {
    await manager.evaluate(async ({ extensionId, pattern }) => {
      const api = chrome as typeof chrome & { developerPrivate: { addHostPermission(id: string, host: string, callback: () => void): void } };
      await new Promise<void>((resolve, reject) => api.developerPrivate.addHostPermission(extensionId, pattern, () => {
        if (chrome.runtime.lastError) reject(new Error('Fixture host grant failed')); else resolve();
      }));
    }, { extensionId, pattern });
  } finally { await manager.close(); }
  const popup = context.pages().find(page => page.url() === `chrome-extension://${extensionId}/popup/index.html`);
  if (!popup) throw new Error('Fixture permission activation needs a trusted extension page');
  const accepted = await popup.evaluate(pattern => chrome.permissions.request({ origins: [pattern] }), pattern);
  if (!accepted) throw new Error('Fixture optional permission activation failed');
}
