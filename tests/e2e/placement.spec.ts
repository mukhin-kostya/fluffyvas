import { test, expect } from '../fixtures/extension.js';
import { pairedUi, clickOverlay } from '../fixtures/paired-ui.js';
test('all edges and joined corners move only the local shell and scrolling/transformed roots do not move the fixed canvas', async () => {
  const pair = await pairedUi();
  try {
    const pixels = () => pair.owner.getByLabel('Shared pixel canvas', { exact: true }).evaluate(canvas => Array.from((canvas as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 64, 64).data));
    await pair.ownerHost.evaluate(() => {
      Reflect.set(globalThis, '__outsideClicks', 0);
      document.addEventListener('click', event => {
        if (!(event.target as Element).closest('[popover]')) Reflect.set(globalThis, '__outsideClicks', Number(Reflect.get(globalThis, '__outsideClicks')) + 1);
      }, true);
    });
    const before = await pixels(), partner = await pair.second.context.serviceWorkers()[0]!.evaluate(() => chrome.storage.local.get('preferences'));
    for (const edge of ['top', 'right', 'bottom', 'left', 'top-left', 'bottom-right']) {
      const root = pair.ownerHost.locator('[popover]'), box = (await root.boundingBox())!;
      const x = box.x + (edge === 'left' || edge === 'top-left' ? 2 : edge === 'right' || edge === 'bottom-right' ? box.width - 2 : box.width / 2);
      const y = box.y + (edge === 'top' || edge === 'top-left' ? 2 : edge === 'bottom' || edge === 'bottom-right' ? box.height - 2 : box.height / 2);
      await pair.ownerHost.bringToFront(); await pair.ownerHost.mouse.move(x, y);
      await pair.ownerHost.mouse.down();
      await pair.ownerHost.mouse.move(x - 30, y - 20, { steps: 4 }); await pair.ownerHost.mouse.up();
      await expect.poll(async () => Math.round((await root.boundingBox())!.x)).toBe(Math.round(box.x - 30));
      await expect.poll(async () => Math.round((await root.boundingBox())!.y)).toBe(Math.round(box.y - 20));
      await expect(root).toHaveAttribute('aria-busy', 'false');
      await pair.ownerHost.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    }
    const edgeBox = (await pair.ownerHost.locator('[popover]').boundingBox())!;
    await pair.ownerHost.mouse.move(edgeBox.x + 2, edgeBox.y + edgeBox.height / 2); await pair.ownerHost.mouse.down();
    await pair.ownerHost.mouse.move(-50, edgeBox.y + edgeBox.height / 2, { steps: 4 }); await pair.ownerHost.mouse.up();
    await expect(pair.ownerHost.locator('[popover]')).toHaveAttribute('aria-busy', 'false');
    expect((await pair.ownerHost.locator('[popover]').boundingBox())!.x).toBe(0);
    expect(await pixels()).toEqual(before);
    expect(await pair.second.context.serviceWorkers()[0]!.evaluate(() => chrome.storage.local.get('preferences'))).toEqual(partner);
    await pair.ownerHost.evaluate(() => { document.documentElement.style.transform = 'translate(13px,7px) scale(.95)'; });
    const origin = (await pair.ownerHost.locator('[popover]').boundingBox())!;
    let drift = 0;
    for (let trial = 0; trial < 20; trial++) {
      await pair.ownerHost.evaluate(y => scrollTo(0, y), trial * 80);
      const rect = (await pair.ownerHost.locator('[popover]').boundingBox())!;
      drift = Math.max(drift, Math.abs(rect.x - origin.x), Math.abs(rect.y - origin.y));
    }
    expect(drift).toBeLessThanOrEqual(1); process.stdout.write(`Fixed shell maximum scroll drift: ${drift}px over 20 trials\n`);
    await clickOverlay(pair.ownerHost, pair.owner.getByRole('button', { name: 'Move canvas right', exact: true }));
    expect(await pixels()).toEqual(before);
    await expect(pair.ownerHost.locator('#sentinel')).toHaveText('Page content remains unchanged');
    expect(await pair.ownerHost.evaluate(() => Reflect.get(globalThis, '__outsideClicks'))).toBe(0);
  } finally { await pair.close(); }
});
test('zoom clamps placement and compact controls remain reachable without painting or changing peer placement', async () => {
  const pair = await pairedUi();
  try {
    const worker = pair.first.context.serviceWorkers()[0]!;
    const preferences = await worker.evaluate(() => chrome.storage.local.get('preferences'));
    await worker.evaluate(async () => { const tab = (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]!; await chrome.tabs.setZoom(tab.id!, 4); });
    await expect(pair.owner.getByRole('button', { name: 'Open extension controls', exact: true })).toBeVisible();
    await expect(pair.owner.getByLabel('Shared pixel canvas', { exact: true })).toBeHidden();
    const rect = (await pair.ownerHost.locator('[popover]').boundingBox())!;
    const viewport = await pair.ownerHost.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    expect(rect.x).toBeGreaterThanOrEqual(0); expect(rect.y).toBeGreaterThanOrEqual(0);
    expect(rect.x + rect.width).toBeLessThanOrEqual(viewport.width + 1); expect(rect.y + rect.height).toBeLessThanOrEqual(viewport.height + 1);
    expect(await worker.evaluate(() => chrome.storage.local.get('preferences'))).toEqual(preferences);
    await pair.owner.getByRole('button', { name: 'Open extension controls', exact: true }).press('Enter');
    await expect.poll(async () => {
      const count = await worker.evaluate(async () => (await chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.POPUP] })).length);
      return count > 0 || (await pair.owner.locator('#compact-help').textContent()) === 'Open the extension using its button in Chrome’s toolbar.';
    }).toBe(true);
    await pair.ownerHost.bringToFront();
    await worker.evaluate(async () => { const tab = (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]!; await chrome.tabs.setZoom(tab.id!, 1); });
    // A real toolbar popup may retire the old focused view. Reacquire the native
    // authorized frame instead of retaining its pre-popup Window across focus changes.
    await expect.poll(async () => {
      const frame = pair.ownerHost.frames().find(frame => frame.url().endsWith('/overlay/index.html'));
      return frame ? frame.getByLabel('Shared pixel canvas', { exact: true }).isVisible().catch(() => false) : false;
    }).toBe(true);
    await expect(pair.guestPopup.getByRole('status')).toHaveText('Connected');
  } finally { await pair.close(); }
});

test('keyboard placement persists across tabs and remains available after the peer session ends', async () => {
  const pair = await pairedUi();
  try {
    const originalX = (await pair.ownerHost.locator('[popover]').boundingBox())!.x;
    const button = pair.owner.getByRole('button', { name: 'Move canvas left', exact: true });
    await expect(button).toBeEnabled(); await button.press('Enter'); await expect(button).toBeEnabled();
    const saved = (await pair.ownerHost.locator('[popover]').boundingBox())!;
    expect(saved.x).toBeLessThan(originalX);
    const next = await pair.first.context.newPage(); await next.goto(pair.ownerHost.url()); await next.bringToFront();
    await expect.poll(() => next.frames().some(frame => frame.url().endsWith('/overlay/index.html'))).toBe(true);
    const restored = next.frames().find(frame => frame.url().endsWith('/overlay/index.html'))!;
    await expect(restored.getByLabel('Shared pixel canvas', { exact: true })).toBeVisible();
    const box = (await next.locator('[popover]').boundingBox())!; expect(Math.abs(box.x - saved.x)).toBeLessThanOrEqual(1);
    await pair.ownerPopup.getByRole('button', { name: 'Leave session', exact: true }).click();
    await expect(restored.getByRole('button', { name: 'Red', exact: true })).toBeDisabled();
    const local = restored.getByRole('button', { name: 'Move canvas left', exact: true }); await expect(local).toBeEnabled();
    await local.press('Enter'); await expect.poll(async () => (await next.locator('[popover]').boundingBox())!.x < box.x).toBe(true);
    expect(await pair.second.context.serviceWorkers()[0]!.evaluate(async () => (await chrome.storage.local.get('preferences')).preferences)).toBeUndefined();
  } finally { await pair.close(); }
});

test('retiring a view during an unfinished drag discards its movement and restores a fresh authorized shell', async () => {
  const pair = await pairedUi();
  try {
    const original = (await pair.ownerHost.locator('[popover]').boundingBox())!;
    const preferences = await pair.first.context.serviceWorkers()[0]!.evaluate(() => chrome.storage.local.get('preferences'));
    await pair.ownerHost.mouse.move(original.x + original.width / 2, original.y + 2); await pair.ownerHost.mouse.down();
    await pair.ownerHost.mouse.move(original.x + original.width / 2 - 20, original.y - 8, { steps: 4 });
    const next = await pair.first.context.newPage(); await next.goto('about:blank'); await next.bringToFront();
    await expect.poll(() => pair.owner.isDetached()).toBe(true); await pair.ownerHost.mouse.up();
    expect(await pair.first.context.serviceWorkers()[0]!.evaluate(() => chrome.storage.local.get('preferences'))).toEqual(preferences);
    await pair.ownerHost.bringToFront();
    await expect.poll(() => pair.ownerHost.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1);
    const box = (await pair.ownerHost.locator('[popover]').boundingBox())!;
    expect(Math.abs(box.x - original.x)).toBeLessThanOrEqual(1); expect(Math.abs(box.y - original.y)).toBeLessThanOrEqual(1);
    await expect(pair.guestPopup.getByRole('status')).toHaveText('Connected');
  } finally { await pair.close(); }
});
