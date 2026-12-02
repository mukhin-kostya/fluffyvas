import { expect } from '@playwright/test';
import { launchExtension } from './extension.js';
import { serviceProcess } from './service-process.js';
import { website, grantFixtureSite } from './website.js';
import type { Page, Frame } from '@playwright/test';
export async function processPairedUi() {
    const first = await launchExtension(true), second = await launchExtension(true), service = await serviceProcess(new Set([first.extensionId, second.extensionId])), site = await website();
    let ownerPopup: Page, guestPopup: Page, ownerHost: Page, guestHost: Page;
    async function popup(firstSide: boolean) { const extension = firstSide ? first : second, p = await extension.context.newPage(); await p.goto(`chrome-extension://${extension.extensionId}/popup/index.html`); return p; }
    async function host(firstSide: boolean) { const extension = firstSide ? first : second, p = await extension.context.newPage(); await p.goto(site.origin); await p.bringToFront(); await grantFixtureSite(extension.context, extension.extensionId, p); await expect.poll(() => p.frames().some(f => f.url().endsWith('/overlay/index.html'))).toBe(true); return p; }
    const frame = (page: Page): Frame => { const found = page.frames().find(f => f.url().endsWith('/overlay/index.html')); if (!found)
        throw new Error('FIXTURE_VIEW_MISSING'); return found; };
    try {
        ownerPopup = await popup(true);
        guestPopup = await popup(false);
        await ownerPopup.getByLabel('I understand how sharing works').check();
        await ownerPopup.getByRole('button', { name: 'Create invitation', exact: true }).click();
        await expect(ownerPopup.locator('#outgoing')).not.toHaveValue('');
        const invitation = await ownerPopup.locator('#outgoing').inputValue();
        await guestPopup.getByLabel('I understand how sharing works').check();
        await guestPopup.locator('#incoming').fill(invitation);
        await guestPopup.getByRole('button', { name: 'Join room', exact: true }).click();
        for (const p of [ownerPopup, guestPopup])
            await expect(p.locator('#status')).toHaveText('Connected', { timeout: 15000 });
        ownerHost = await host(true);
        guestHost = await host(false);
        for (const h of [ownerHost, guestHost])
            await expect(frame(h).getByLabel('Shared pixel canvas', { exact: true })).toBeVisible();
        return { first, second, service, get owner() { return frame(ownerHost); }, get guest() { return frame(guestHost); }, get ownerPopup() { return ownerPopup; }, get guestPopup() { return guestPopup; }, get ownerHost() { return ownerHost; }, get guestHost() { return guestHost; }, async restartFirst() {
            await first.restart();
            // Native action popups do not survive restart. Remove the fixture's
            // restored popup-as-tab documents before creating its replacement.
            const restored = first.context.pages().filter(p => p.url() === `chrome-extension://${first.extensionId}/popup/index.html`);
            const fresh = await first.context.newPage();
            for (const old of restored) await old.close();
            await fresh.goto(`chrome-extension://${first.extensionId}/popup/index.html`);
            ownerPopup = fresh;
            ownerHost = await host(true);
        }, async close() { await first.close(); await second.close(); await service.close(); await site.close(); } };
    }
    catch (error) {
        await first.close();
        await second.close();
        await service.close();
        await site.close();
        throw error;
    }
}
export async function privateIdentity(page: Page) {
    return page.evaluate(() => new Promise<{
        roomId: string;
        memberId: string;
        installationId: string;
        hash: string;
        counter: number;
    }>(resolve => {
        const r = indexedDB.open('fluffyvas-v1', 2);
        r.onsuccess = () => { const db = r.result, tx = db.transaction('records', 'readonly'), read = tx.objectStore('records').get('member'); tx.oncomplete = () => { const m = read.result as {
            roomId: string;
            memberId: string;
            installationId: string;
            head: {
                hash: string;
            };
            lastCounter: number;
        }; db.close(); resolve({ roomId: m.roomId, memberId: m.memberId, installationId: m.installationId, hash: m.head.hash, counter: m.lastCounter }); }; };
    }));
}
