import { test, expect } from '../fixtures/extension.js';
test('native RTCCertificate survives database close/reopen and pins replacement peer connections', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/harness/index.html`);
  expect(await page.evaluate(() => globalThis.__fluffyvasTest.certificateProbe())).toEqual({
    native: true, sameFingerprint: true, replacementPinsStable: true, mismatchRejected: true,
  });
});
