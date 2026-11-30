import { test, expect } from '@playwright/test';
import { pairedUi } from '../fixtures/paired-ui.js';

for (const role of ['owner', 'guest'] as const) test(`notified ${role} worker purge failure clears retained views and offers repeated local Leave`, async () => {
    const pair = await pairedUi();
    try {
        const extension = role === 'owner' ? pair.first : pair.second;
        const popup = role === 'owner' ? pair.ownerPopup : pair.guestPopup;
        const other = role === 'owner' ? pair.guestPopup : pair.ownerPopup;
        const overlay = role === 'owner' ? pair.owner : pair.guest;
        const worker = extension.context.serviceWorkers()[0]!;
        await worker.evaluate(() => {
            const scope = globalThis as unknown as { originalPurgePut: typeof IDBObjectStore.prototype.put };
            scope.originalPurgePut = IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.put = function(value: unknown, key?: IDBValidKey) {
                if (key === 'member' && value === null) throw new DOMException('Synthetic failure', 'QuotaExceededError');
                return scope.originalPurgePut.call(this, value, key);
            };
        });
        await other.getByRole('button', {name: 'Leave session', exact: true}).click();
        await expect(popup.getByRole('alert')).toContainText('Storage could not be updated');
        await expect(popup.locator('#leave-help')).toContainText('Local clearing was not confirmed');
        await expect(popup.getByRole('button', {name: 'Retry', exact: true})).toBeHidden();
        await expect(popup.getByRole('button', {name: 'Create invitation', exact: true})).toBeDisabled();
        await expect(overlay.locator('canvas')).toHaveCount(0);
        const retained = await overlay.evaluate(() => {
            const probe = (globalThis as unknown as { __fluffyvasTestOverlay(): {retainedCanvas: boolean; pendingCells: number} }).__fluffyvasTestOverlay;
            const state = probe(); return state.retainedCanvas || state.pendingCells > 0;
        });
        expect(retained).toBe(false);
        expect(pair.service.store.rooms().length).toBe(0);
        await worker.evaluate(() => { IDBObjectStore.prototype.put = (globalThis as unknown as { originalPurgePut: typeof IDBObjectStore.prototype.put }).originalPurgePut; });
        await popup.getByRole('button', {name: 'Leave session', exact: true}).click();
        await expect(popup.getByRole('status')).toHaveText('Not connected');
        await expect(popup.locator('#leave-help')).toContainText('service acknowledged deletion');
        await expect(popup.getByRole('alert')).toBeHidden();
    } finally { await pair.close(); }
});
