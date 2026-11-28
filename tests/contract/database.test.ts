import { test, expect } from '../fixtures/extension.js';
test('fixed native IndexedDB records commit atomically and isolate local metadata from session deletion', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/harness/index.html`);
  expect(await page.evaluate(() => globalThis.__fluffyvasTest.databaseProbe())).toEqual({
    stable: true, rollback: [true, true], installationPreserved: true, admissionPreserved: true, sessionDeleted: true,
  });
});
