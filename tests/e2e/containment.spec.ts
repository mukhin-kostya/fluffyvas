import { test, expect } from '../fixtures/extension.js';
import { pairedUi, clickOverlay } from '../fixtures/paired-ui.js';
import { unrelatedRecord } from '../fixtures/storage.js';
for (const attackerRole of ['owner', 'guest'] as const) for (const attack of ['preferences', 'html', 'flood', 'leave'] as const) {
  test(`${attackerRole} ${attack}: the live extension preserves page/browser/local preferences and unrelated data`, async () => {
    const pair = await pairedUi();
    try {
      const attacker = attackerRole === 'owner' ? pair.ownerPopup : pair.guestPopup;
      const popup = attackerRole === 'owner' ? pair.guestPopup : pair.ownerPopup;
      const host = attackerRole === 'owner' ? pair.guestHost : pair.ownerHost;
      const overlay = attackerRole === 'owner' ? pair.guest : pair.owner;
      await clickOverlay(host, overlay.getByRole('button', { name: 'Red', exact: true }));
      await expect(overlay.getByRole('button', { name: 'Red', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await popup.evaluate(() => chrome.storage.local.set({ unrelatedSentinel: 'unchanged' })); await unrelatedRecord(popup, true);
      await host.evaluate(() => localStorage.setItem('unrelated-site-sentinel', 'unchanged'));
      const before = await popup.evaluate(async () => ({ storage: await chrome.storage.local.get(null), permissions: await chrome.permissions.getAll(),
        tabs: (await chrome.tabs.query({})).length, windows: (await chrome.windows.getAll()).length }));
      const url = host.url(), rect = (await host.locator('[popover]').boundingBox())!;
      for (const surface of [popup, host, overlay]) await surface.evaluate(() => {
        Reflect.set(globalThis, '__clipboardCalls', 0);
        const trap = () => { Reflect.set(globalThis, '__clipboardCalls', Number(Reflect.get(globalThis, '__clipboardCalls')) + 1); return Promise.reject(new Error('Synthetic clipboard boundary')); };
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: trap, readText: trap } });
      });
      await attacker.evaluate(kind => chrome.runtime.sendMessage('fluffyvas-test-attack:' + kind), attack);
      await expect(popup.getByRole('status')).toHaveText(attack === 'leave' ? 'Not connected' : 'Connection needs attention');
      if (attack !== 'leave') {
        await expect(popup.getByRole('alert')).toHaveText('An invalid peer message ended this connection. Drawing is locked. Retry requires your action.');
        await expect(overlay.getByRole('button', { name: 'Retry', exact: true })).toBeVisible();
      }
      await expect(overlay.getByLabel('Shared pixel canvas', { exact: true })).toBeHidden();
      await expect(overlay.getByRole('button', { name: 'Red', exact: true })).toBeDisabled();
      await expect(host.locator('#sentinel')).toHaveText('Page content remains unchanged');
      expect(host.url() === url).toBe(true);
      const after = await popup.evaluate(async () => ({ storage: await chrome.storage.local.get(null), permissions: await chrome.permissions.getAll(),
        tabs: (await chrome.tabs.query({})).length, windows: (await chrome.windows.getAll()).length }));
      expect(after).toEqual(before); expect(await unrelatedRecord(popup)).toBe('unchanged');
      expect(await host.evaluate(() => localStorage.getItem('unrelated-site-sentinel'))).toBe('unchanged');
      for (const surface of [popup, host, overlay]) expect(await surface.evaluate(() => Reflect.get(globalThis, '__clipboardCalls'))).toBe(0);
      const afterRect = (await host.locator('[popover]').boundingBox())!; expect(afterRect.x).toBe(rect.x); expect(afterRect.y).toBe(rect.y);
      if (attack !== 'leave') await popup.getByRole('button', { name: 'Leave session', exact: true }).click();
      await expect.poll(() => overlay.evaluate(() => (Reflect.get(globalThis, '__fluffyvasTestOverlay') as () => unknown)())).toEqual({
        retainedCanvas: false, retainedStateCanvas: false, pendingCells: 0, renderedCanvases: 0,
      });
    } finally { await pair.close(); }
  });
}
