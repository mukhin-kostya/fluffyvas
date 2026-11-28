import { test, expect } from '../fixtures/extension.js';
test('independent rolling limits survive restarts and fail closed for one bounded interval on rollback', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/harness/index.html`);
  expect(await page.evaluate(() => globalThis.__fluffyvasTest.admissionProbe())).toEqual({
    generationBlocked: true, importsBlocked: true, restartPreserved: true, blockedDidNotExtend: true, expired: true, rollbackBounded: true,
  });
});
test('cancelled invitation/session markers reject reimport and expire without retaining content', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/harness/index.html`);
  expect(await page.evaluate(() => globalThis.__fluffyvasTest.markerProbe())).toEqual({ rejected: true, expired: true });
});
