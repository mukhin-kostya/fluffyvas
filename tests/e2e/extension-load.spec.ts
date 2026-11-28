import { test, expect } from '../fixtures/extension.js';

test('loads locally bundled MV3 controls with a covered canvas', async ({ context, extensionId }) => {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup/index.html`);
  await expect(popup.getByRole('heading', { name: 'FluffyVas' })).toBeVisible();
  await expect(popup.getByRole('status')).toHaveText('Not connected');
  const manifest = await popup.evaluate(() => chrome.runtime.getManifest());
  expect(manifest.manifest_version).toBe(3);
  expect(manifest.minimum_chrome_version).toBe('133');
  const overlay = await context.newPage();
  await overlay.goto(`chrome-extension://${extensionId}/overlay/index.html`);
  await expect(overlay.getByRole('status')).toHaveText('Connect with a partner to draw');
  await expect(overlay.locator('canvas')).toHaveCount(0);
});
