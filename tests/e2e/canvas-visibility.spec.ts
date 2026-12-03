import { test, expect } from '@playwright/test';
import { pairedUi, clickOverlay } from '../fixtures/paired-ui.js';

test('canvas switch stays off through focus, tabs, reload and browser restart without leaving the room', async () => {
    test.setTimeout(60000);
    const pair = await pairedUi();
    try {
        const toggle = pair.ownerPopup.getByRole('switch', { name: 'Canvas enabled', exact: true });
        await expect(toggle).toBeChecked();
        await expect(pair.owner.getByRole('button', { name: 'Leave', exact: true })).toHaveCount(0);
        expect(await pair.owner.locator('header').innerText()).not.toContain('FluffyVas');
        expect(await pair.ownerHost.locator('[popover]').evaluate(element => getComputedStyle(element as Element).borderRadius)).toBe('0px');
        expect(await (await pair.owner.frameElement()).evaluate(element => getComputedStyle(element as Element).borderRadius)).toBe('0px');
        await clickOverlay(pair.ownerHost, pair.owner.getByLabel('Shared pixel canvas', { exact: true }), { x: 2, y: 2 });
        await expect(pair.owner.locator('#delivery')).toHaveText('All changes confirmed');
        const siteUrl = pair.ownerHost.url(), popupUrl = pair.ownerPopup.url();
        const identity = await pair.first.context.serviceWorkers()[0]!.evaluate(async () => (await chrome.storage.local.get('preferences')).preferences as unknown);
        await toggle.uncheck();
        await expect(toggle).not.toBeChecked();
        await expect(pair.ownerHost.locator('[popover]')).toHaveCount(0);
        await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connected');
        await expect(pair.guestPopup.getByRole('status')).toHaveText('Connected');
        expect(pair.service.store.rooms().length).toBe(1);
        const next = await pair.first.context.newPage(); await next.goto(pair.ownerHost.url());
        for (const host of [pair.ownerHost, next, pair.ownerHost, next]) {
            await host.bringToFront();
            await host.waitForTimeout(650); // Includes delayed focus/mount retries.
            expect(await host.locator('[popover]').count()).toBe(0);
        }
        await next.reload(); await next.waitForTimeout(650);
        expect(await next.locator('[popover]').count()).toBe(0);
        await pair.first.restart();
        const host = await pair.first.context.newPage(); await host.goto(siteUrl);
        await host.waitForTimeout(650); expect(await host.locator('[popover]').count()).toBe(0);
        const popup = await pair.first.context.newPage(); await popup.goto(popupUrl);
        const restored = popup.getByRole('switch', { name: 'Canvas enabled', exact: true });
        await expect(restored).not.toBeChecked();
        await expect(popup.getByRole('status')).toHaveText('Connected', { timeout: 15000 });
        await restored.check();
        await host.bringToFront();
        await expect.poll(() => host.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1);
        const canvas = host.frames().find(frame => frame.url().endsWith('/overlay/index.html'))!;
        await expect(canvas.getByLabel('Shared pixel canvas', { exact: true })).toBeVisible();
        expect(await canvas.getByLabel('Shared pixel canvas', { exact: true }).evaluate(element => Array.from((element as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 1, 1).data))).toEqual([0, 0, 0, 255]);
        expect(await pair.first.context.serviceWorkers()[0]!.evaluate(async () => (await chrome.storage.local.get('preferences')).preferences as unknown)).toEqual(identity);
        await expect(pair.guestPopup.getByRole('switch', { name: 'Canvas enabled', exact: true })).toBeChecked();
        await popup.getByRole('button', { name: 'Leave session', exact: true }).click();
        await expect(pair.guestPopup.getByRole('status')).toHaveText('Not connected');
    } finally { await pair.close(); }
});

test('corrupt local display settings stay hidden while popup Leave remains available', async () => {
    const pair = await pairedUi();
    try {
        await pair.first.context.serviceWorkers()[0]!.evaluate(() => chrome.storage.local.set({ canvasEnabled: 'invalid' }));
        const popupUrl = pair.ownerPopup.url(), siteUrl = pair.ownerHost.url();
        await pair.first.restart();
        const popup = await pair.first.context.newPage(); await popup.goto(popupUrl);
        await expect(popup.getByRole('switch', { name: 'Canvas enabled', exact: true })).not.toBeChecked();
        await expect(popup.getByRole('status')).toHaveText('Connected', { timeout: 15000 });
        const host = await pair.first.context.newPage(); await host.goto(siteUrl); await host.waitForTimeout(650);
        expect(await host.locator('[popover]').count()).toBe(0);
        await popup.getByRole('button', { name: 'Leave session', exact: true }).click();
        await expect(popup.getByRole('status')).toHaveText('Not connected');
        await expect(pair.guestPopup.getByRole('status')).toHaveText('Not connected');
    } finally { await pair.close(); }
});
