import { test, expect } from '../fixtures/extension.js';
import { pairedUi, clickOverlay } from '../fixtures/paired-ui.js';
import { COLORS, COLOR_NAMES } from '../../src/protocol/constants.js';
test('fast native exits interpolate to all four edges and diagonal corners without outside painting', async () => {
  const pair = await pairedUi();
  try {
    const local = pair.owner.getByLabel('Shared pixel canvas', { exact: true });
    const parent = await (await pair.owner.frameElement()).evaluate(element => { const rect = (element as HTMLIFrameElement).getBoundingClientRect(); return { x: rect.x, y: rect.y }; });
    const box = await local.evaluate(element => { const rect = element.getBoundingClientRect(); return { x: rect.x, y: rect.y }; });
    const origin = { x: parent.x + box.x, y: parent.y + box.y };
    const trials = [
      { x:260,y:130,cells:Array.from({length:32},(_,i)=>32*64+32+i) },
      { x:-4,y:130,cells:Array.from({length:33},(_,i)=>32*64+i) },
      { x:130,y:-4,cells:Array.from({length:33},(_,i)=>i*64+32) },
      { x:130,y:260,cells:Array.from({length:32},(_,i)=>(32+i)*64+32) },
      { x:-4,y:-4,cells:Array.from({length:33},(_,i)=>i*65) },
      { x:260,y:260,cells:Array.from({length:32},(_,i)=>(32+i)*65) },
    ];
    for (const trial of trials) {
      await pair.ownerHost.bringToFront(); await pair.ownerHost.mouse.move(origin.x+130,origin.y+130); await pair.ownerHost.mouse.down();
      await pair.ownerHost.mouse.move(origin.x+trial.x,origin.y+trial.y); await pair.ownerHost.mouse.up();
      await expect(pair.owner.locator('#delivery')).toHaveText('All changes confirmed');
      await expect.poll(() => pair.guest.getByLabel('Shared pixel canvas', { exact: true }).evaluate((element, indices) => {
        const pixels=(element as HTMLCanvasElement).getContext('2d')!.getImageData(0,0,64,64).data;
        return indices.every(index=>pixels[index*4]===0&&pixels[index*4+1]===0&&pixels[index*4+2]===0);
      },trial.cells)).toBe(true);
    }
  } finally { await pair.close(); }
});
test('a canceled unsent native gesture has no preview or false confirmation after a peer edit', async () => {
  const pair = await pairedUi();
  try {
    await pair.owner.getByLabel('Shared pixel canvas', { exact: true }).evaluate(canvas => canvas.parentElement!.addEventListener('pointerdown', () => {
      // A controlled cancellation in the same event turn precedes the 16 ms flush.
      window.dispatchEvent(new Event('blur'));
    }, { once: true }));
    await clickOverlay(pair.ownerHost, pair.owner.getByLabel('Shared pixel canvas', { exact: true }), { x: 2, y: 2 });
    await expect(pair.owner.locator('canvas.pending')).toHaveCount(0);
    await expect(pair.owner.locator('#delivery')).toHaveText('Unsent input was cleared');
    const counts = await pair.ownerPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-summary')) as Record<string, number>;
    expect(counts.prepare ?? 0).toBe(0);
    await clickOverlay(pair.guestHost, pair.guest.getByLabel('Shared pixel canvas', { exact: true }), { x: 10, y: 2 });
    await expect(pair.guest.locator('#delivery')).toHaveText('All changes confirmed');
    await expect(pair.owner.locator('#delivery')).not.toContainText('confirmed');
    await clickOverlay(pair.ownerHost, pair.owner.getByLabel('Shared pixel canvas', { exact: true }), { x: 6, y: 2 });
    await expect(pair.owner.locator('#delivery')).toHaveText('All changes confirmed');
  } finally { await pair.close(); }
});

test('canceling newer unsent input preserves an admitted pending batch until its native ACK', async () => {
  const pair = await pairedUi();
  try {
    await pair.guestPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-hold-final-ack'));
    await clickOverlay(pair.ownerHost, pair.owner.getByLabel('Shared pixel canvas', { exact: true }), { x: 2, y: 2 });
    await expect(pair.owner.locator('#delivery')).toHaveText('Pending — waiting for confirmation');
    await pair.owner.getByLabel('Shared pixel canvas', { exact: true }).evaluate(canvas => canvas.parentElement!.addEventListener('pointerdown', event => {
      canvas.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: (event as PointerEvent).pointerId }));
    }, { once: true }));
    await clickOverlay(pair.ownerHost, pair.owner.getByLabel('Shared pixel canvas', { exact: true }), { x: 6, y: 2 });
    await expect(pair.owner.locator('#delivery')).toContainText('Pending'); await expect(pair.owner.locator('#delivery')).toContainText('Unsent input was cleared');
    await expect(pair.owner.locator('canvas.pending')).toHaveCount(1);
    await pair.guestPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-release'));
    await expect(pair.owner.locator('#delivery')).toHaveText('All submitted changes confirmed; unsent input was cleared');
    await expect(pair.owner.locator('canvas.pending')).toHaveCount(0);
    expect(await pair.guest.getByLabel('Shared pixel canvas', { exact: true }).evaluate(canvas => Array.from((canvas as HTMLCanvasElement).getContext('2d')!.getImageData(1, 0, 1, 1).data))).toEqual([255, 255, 255, 255]);
  } finally { await pair.close(); }
});
test('an unbound or disconnected canvas entry has no drawing or palette authority', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/overlay/index.html`);
  await expect(page.getByRole('status')).toHaveText('Connect with a partner to draw');
  await expect(page.locator('canvas')).toHaveCount(0);
  for (const color of ['White', 'Black', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple']) {
    await expect(page.getByRole('button', { name: color, exact: true })).toBeDisabled();
  }
});
test('real local palette writes and continuous strokes converge on both native canvases', async () => {
  test.setTimeout(60_000); const pair = await pairedUi();
  try {
    const local = pair.owner.getByLabel('Shared pixel canvas', { exact: true }), remote = pair.guest.getByLabel('Shared pixel canvas', { exact: true });
    for (const [index, name] of COLOR_NAMES.entries()) {
      const button = pair.owner.getByRole('button', { name, exact: true });
      await clickOverlay(pair.ownerHost, button);
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      expect(await pair.first.context.serviceWorkers()[0]!.evaluate(async () => {
        const value = (await chrome.storage.local.get('preferences')).preferences as { color?: unknown } | undefined;
        return value?.color;
      })).toBe(index);
      await clickOverlay(pair.ownerHost, local, { x: index * 4 + 2, y: 2 });
      const expected = COLORS[index]!.slice(1).match(/../g)!.map(value => parseInt(value, 16)); expected.push(255);
      await expect.poll(() => remote.evaluate((canvas, x) => Array.from((canvas as HTMLCanvasElement).getContext('2d')!.getImageData(x, 0, 1, 1).data), index)).toEqual(expected);
    }
    const shell = await (await pair.owner.frameElement()).evaluate(element => { const rect = (element as HTMLIFrameElement).getBoundingClientRect(); return { x: rect.x, y: rect.y }; });
    const localBox = await local.evaluate(canvas => { const box = canvas.getBoundingClientRect(); return { x: box.x, y: box.y }; });
    const box = { x: shell.x + localBox.x, y: shell.y + localBox.y };
    await pair.ownerHost.mouse.move(box.x + 2, box.y + 18); await pair.ownerHost.mouse.down();
    await pair.ownerHost.mouse.move(box.x + 254, box.y + 18, { steps: 32 }); await pair.ownerHost.mouse.up();
    await expect.poll(() => remote.evaluate(canvas => {
      const pixels = (canvas as HTMLCanvasElement).getContext('2d')!.getImageData(0, 4, 64, 1).data;
      return Array.from({ length: 64 }, (_, i) => pixels[i * 4] === 142 && pixels[i * 4 + 1] === 36 && pixels[i * 4 + 2] === 170).every(Boolean);
    })).toBe(true);
    // Crossing the canvas boundary ends capture; returning while still down must not paint.
    await pair.ownerHost.mouse.move(box.x + 2, box.y + 42); await pair.ownerHost.mouse.down();
    await pair.ownerHost.mouse.move(box.x - 5, box.y + 42);
    await pair.ownerHost.mouse.move(box.x + 2, box.y + 50); await pair.ownerHost.mouse.up();
    await expect.poll(() => remote.evaluate(canvas => Array.from((canvas as HTMLCanvasElement).getContext('2d')!.getImageData(0, 12, 1, 1).data))).toEqual([255, 255, 255, 255]);
    await pair.owner.evaluate(() => { setTimeout(() => location.reload(), 0); });
    await expect.poll(() => pair.owner.isDetached()).toBe(true);
    await expect.poll(() => pair.ownerHost.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1);
    const restored = pair.ownerHost.frames().find(frame => frame.url().endsWith('/overlay/index.html'))!;
    await expect(restored.getByRole('button', { name: 'Purple', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(restored.getByLabel('Shared pixel canvas', { exact: true })).toBeVisible();
  } finally { await pair.close(); }
});

test('pending overlay remains separate from confirmed pixels until the final native acknowledgment', async () => {
  const pair = await pairedUi();
  try {
    await pair.guestPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-hold-final-ack'));
    const local = pair.owner.getByLabel('Shared pixel canvas', { exact: true });
    await clickOverlay(pair.ownerHost, local, { x: 2, y: 2 });
    await expect(pair.owner.locator('#delivery')).toHaveText('Pending — waiting for confirmation');
    await expect(pair.owner.locator('canvas.pending')).toHaveCount(1);
    expect(await local.evaluate(canvas => Array.from((canvas as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 1, 1).data))).toEqual([255, 255, 255, 255]);
    await expect.poll(() => pair.guest.getByLabel('Shared pixel canvas', { exact: true }).evaluate(canvas => Array.from((canvas as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 1, 1).data))).toEqual([0, 0, 0, 255]);
    await pair.guestPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-release'));
    await expect(pair.owner.locator('#delivery')).toHaveText('All changes confirmed');
    await expect(pair.owner.locator('canvas.pending')).toHaveCount(0);
  } finally { await pair.close(); }
});
