import { test, expect } from '../fixtures/extension.js';
import { pairedUi, clickOverlay } from '../fixtures/paired-ui.js';
test('the sole authorized canvas follows current granted tabs and reloads without another pairing', async () => {
  const pair = await pairedUi();
  try {
    await clickOverlay(pair.ownerHost, pair.owner.getByLabel('Shared pixel canvas', { exact: true }), { x: 2, y: 2 });
    await expect(pair.owner.locator('#delivery')).toHaveText('All changes confirmed');
    const next = await pair.first.context.newPage(); await next.goto(pair.ownerHost.url()); const switchedAt = performance.now(); await next.bringToFront();
    await expect.poll(() => pair.ownerHost.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(0);
    await expect.poll(() => next.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1);
    const ready = () => next.frames().find(frame => frame.url().endsWith('/overlay/index.html'))!;
    await expect(ready().getByLabel('Shared pixel canvas', { exact: true })).toBeVisible();
    process.stdout.write(`Granted destination usable after ${Math.ceil(performance.now() - switchedAt)}ms\n`);
    expect(await ready().getByLabel('Shared pixel canvas', { exact: true }).evaluate(canvas => Array.from((canvas as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 1, 1).data))).toEqual([0, 0, 0, 255]);
    await next.reload(); const reloadedAt = performance.now();
    await expect.poll(() => next.frames().some(frame => frame.url().endsWith('/overlay/index.html'))).toBe(true);
    await expect(ready().getByLabel('Shared pixel canvas', { exact: true })).toBeVisible();
    process.stdout.write(`Reloaded destination usable after ${Math.ceil(performance.now() - reloadedAt)}ms\n`);
    await pair.ownerHost.bringToFront();
    await expect.poll(() => next.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(0);
    await expect.poll(() => pair.ownerHost.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1);
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connected');
    await expect(pair.guestPopup.getByRole('status')).toHaveText('Connected');
    expect(pair.service.store.rooms().length).toBe(1);
  } finally { await pair.close(); }
});
test('worker termination retires old channels and rehydrates a new view with fresh WSS ownership', async () => {
  const pair = await pairedUi();
  try {
    const session = await pair.first.context.newCDPSession(pair.ownerHost);
    const versionsPromise = new Promise<{ versionId: string; scriptURL: string; runningStatus: string }[]>(resolve => {
      session.on('ServiceWorker.workerVersionUpdated', event => {
        const matched = event.versions.filter(version => version.scriptURL.startsWith(`chrome-extension://${pair.first.extensionId}/`));
        if (matched.length) resolve(matched);
      });
    });
    await session.send('ServiceWorker.enable'); const versions = await versionsPromise;
    const version = versions.find(value => value.runningStatus === 'running')!;
    const oldFrame = pair.owner;
    await session.send('ServiceWorker.stopWorker', { versionId: version.versionId });
    await expect.poll(() => oldFrame.isDetached()).toBe(true);await pair.ownerPopup.reload();
    await expect.poll(() => pair.ownerHost.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1);
    const restored = pair.ownerHost.frames().find(frame => frame.url().endsWith('/overlay/index.html'))!;
    await expect(restored.getByLabel('Shared pixel canvas', { exact: true })).toBeVisible();
    await expect(pair.guestPopup.getByRole('status')).toHaveText('Connected');
    expect(pair.service.store.rooms().length).toBe(1);await session.detach();
  } finally { await pair.close(); }
});
test('normal-window focus selects one view and a non-normal window retires it without ending the room', async () => {
  const pair = await pairedUi();
  try {
    const worker = pair.first.context.serviceWorkers()[0]!;
    const pending = pair.first.context.waitForEvent('page');
    const normal=await worker.evaluate(url => chrome.windows.create({ url, type: 'normal', focused: true }), pair.ownerHost.url());
    const other = await pending; await other.waitForLoadState();
    await expect.poll(() => pair.ownerHost.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(0);
    await expect.poll(() => other.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1);
    await expect(other.frames().find(frame => frame.url().endsWith('/overlay/index.html'))!.getByLabel('Shared pixel canvas', { exact: true })).toBeVisible();
    const popup = await worker.evaluate(() => chrome.windows.create({ url: 'about:blank', type: 'popup', focused: true }));
    await expect.poll(() => other.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(0);
    await expect(pair.ownerPopup.getByTestId('site-status')).toHaveText('No active page');
    await expect(pair.guestPopup.getByRole('status')).toHaveText('Connected');
    if (!popup?.id) throw new Error('Native fixture popup unavailable');
    await worker.evaluate(id => chrome.windows.remove(id), popup.id);
    // API removal need not restore OS focus in headless Chrome; select the normal window explicitly.
    if(normal?.id===undefined)throw new Error('FIXTURE_WINDOW_UNAVAILABLE');
    await worker.evaluate(id=>chrome.windows.update(id,{focused:true}),normal.id);await other.bringToFront();
    await expect.poll(()=>worker.evaluate(async()=>{const w=await chrome.windows.getLastFocused();return w.focused&&w.type==='normal';})).toBe(true);
    await expect.poll(() => other.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1);
    expect(pair.ownerHost.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(0);
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connected');
  } finally { await pair.close(); }
});
