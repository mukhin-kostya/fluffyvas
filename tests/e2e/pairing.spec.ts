import { test, expect } from '../fixtures/extension.js';
test('clean installation explains manual sharing and never admits solo drawing', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/popup/index.html`);
  await expect(page.getByRole('heading', { name: 'FluffyVas' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Not connected');
  await expect(page.getByLabel('I understand how sharing works')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create offer', exact: true })).toBeDisabled();
  await page.getByText('How sharing works', { exact: true }).click();
  await expect(page.getByText('Your partner and Cloudflare STUN can see network address information.', { exact: true })).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
});
test('a host page without access gets an explicit request control and no automatic prompt', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/popup/index.html`);
  await expect(page.getByRole('button', { name: 'Allow on this site' })).toBeVisible();
  await expect(page.getByTestId('site-status')).toContainText(/No active page|Unsupported page|Site access/);
});
