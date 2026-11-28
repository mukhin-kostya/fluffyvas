import { test, expect } from '../fixtures/extension.js';
import { pairedUi, clickOverlay } from '../fixtures/paired-ui.js';
test('page-created frames and forged bootstrap/preferences messages cannot consume the authorized view or its controls', async () => {
  const pair = await pairedUi();
  try {
    await pair.ownerHost.evaluate(id => {
      for (let n = 0; n < 12; n++) {
        const frame = document.createElement('iframe'); frame.src = `chrome-extension://${id}/overlay/index.html`;
        frame.style.display = 'none'; frame.dataset.attacker = 'true';
        frame.onload = () => frame.contentWindow?.postMessage({ v: 1, type: 'view.bootstrap', messageNo: 1, mountCapability: 'A'.repeat(43) }, '*');
        document.body.append(frame);
      }
      window.postMessage({ v: 1, type: 'preferences.commit', payload: { target: 'color', color: 7 } }, '*');
    }, pair.first.extensionId);
    await expect.poll(() => pair.ownerHost.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(13);
    for (const frame of pair.ownerHost.frames().filter(frame => frame !== pair.owner && frame.url().endsWith('/overlay/index.html')))
      await expect(frame.locator('canvas')).toHaveCount(0);
    await expect(pair.ownerHost.locator('#sentinel')).toHaveText('Page content remains unchanged');
    await pair.ownerHost.evaluate(() => document.querySelectorAll('[data-attacker]').forEach(frame => frame.remove()));
    await clickOverlay(pair.ownerHost, pair.owner.getByLabel('Shared pixel canvas', { exact: true }), { x: 2, y: 2 });
    await expect(pair.owner.locator('#delivery')).toHaveText('All changes confirmed');
    await expect(pair.owner.getByRole('button', { name: 'Black', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connected');
  } finally { await pair.close(); }
});
