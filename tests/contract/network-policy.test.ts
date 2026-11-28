import { test, expect } from '../fixtures/extension.js';
test('native production adapter configuration has one fixed discovery endpoint and one reliable canvas channel', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/harness/index.html`);
  expect(await page.evaluate(() => globalThis.__fluffyvasTest.networkProbe())).toEqual({ ice: ['stun:stun.cloudflare.com:3478'],
    transceivers: 0, label: 'fluffyvas-canvas-v1', ordered: true, negotiated: false, lifetime: null, retries: null });
});
test('the packaged extension CSP blocks application fetch and WebSocket connections before network requests', async ({ page, extensionId, context }) => {
  const external: string[] = [];
  context.on('request', request => { if (/^https?:/.test(request.url())) external.push(request.url().startsWith('https://example.invalid/') ? 'reserved-test-target' : 'unexpected-http'); });
  await page.goto(`chrome-extension://${extensionId}/harness/index.html`);
  const blocked = await page.evaluate(async () => {
    const violations = new Set<string>(); let resolve!: () => void;
    const observed = new Promise<void>(done => { resolve = done; });
    document.addEventListener('securitypolicyviolation', event => {
      if (event.effectiveDirective === 'connect-src') { violations.add(event.blockedURI.startsWith('wss:') ? 'websocket' : 'fetch'); if (violations.size === 2) resolve(); }
    });
    try { await fetch('https://example.invalid/'); } catch { /* Expected manifest CSP rejection. */ }
    let socket: WebSocket | null = null; try { socket = new WebSocket('wss://example.invalid/'); } catch { /* Expected manifest CSP rejection. */ }
    await Promise.race([observed, new Promise(done => setTimeout(done, 1000))]); socket?.close(); return [...violations].sort();
  });
  expect(blocked).toEqual(['fetch', 'websocket']); expect(external).toEqual([]);
});
