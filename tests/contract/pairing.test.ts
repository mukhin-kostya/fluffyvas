import { test, expect, launchExtension } from '../fixtures/extension.js';
test('native failure during first offer import retains its cause and only repeats report an ended exchange', async ({ page, extensionId }) => {
  const other = await launchExtension(true);
  try {
    const partner = await other.context.newPage();
    await page.goto(`chrome-extension://${extensionId}/harness/index.html`);
    await partner.goto(`chrome-extension://${other.extensionId}/harness/index.html`);
    const offer = await page.evaluate(() => globalThis.__fluffyvasTest.pairing.create());
    const result = await partner.evaluate(code => globalThis.__fluffyvasTest.pairing.failedAcceptOffer(code), offer);
    expect(result).toEqual({ result: 'DIRECT_CONNECTION_FAILED', error: 'DIRECT_CONNECTION_FAILED',
      state: 'error', cleared: true, repeat: 'STALE_ATTEMPT' });
  } finally { await other.close(); }
});
test('two installations perform both manual handoffs, bind one reply, and establish native ready peers', async ({ page, extensionId }) => {
  test.setTimeout(90_000);
  const other = await launchExtension(true);
  try {
    const partner = await other.context.newPage();
    await page.goto(`chrome-extension://${extensionId}/harness/index.html`);
    await partner.goto(`chrome-extension://${other.extensionId}/harness/index.html`);
    const offer = await page.evaluate(() => globalThis.__fluffyvasTest.pairing.create());
    await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.pairing.state()), { timeout: 2000 }).toBe('waiting-for-reply');
    const reply = await partner.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptOffer(code), offer);
    const repeated = await partner.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptOffer(code), offer);
    expect(repeated === reply).toBe(true);
    expect(await page.evaluate(code => globalThis.__fluffyvasTest.pairing.wrongReply(code), reply)).toBe('WRONG_OFFER');
    await page.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptReply(code), reply);
    await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.pairing.state()), { timeout: 30_000 }).toBe('connected');
    await expect.poll(() => partner.evaluate(() => globalThis.__fluffyvasTest.pairing.state()), { timeout: 30_000 }).toBe('connected');
    expect(await page.evaluate(() => globalThis.__fluffyvasTest.pairing.blank())).toBe(true);
    expect(await partner.evaluate(() => globalThis.__fluffyvasTest.pairing.blank())).toBe(true);
    expect(await partner.evaluate(() => globalThis.__fluffyvasTest.pairing.rejected('invalid'))).toBe('INVALID_CODE');
    expect(await partner.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
    await page.evaluate(() => globalThis.__fluffyvasTest.pairing.leave());
    await expect.poll(() => partner.evaluate(() => globalThis.__fluffyvasTest.pairing.state()), { timeout: 5000 }).toBe('not-connected');
    expect(await page.evaluate(() => globalThis.__fluffyvasTest.pairing.cleared())).toBe(true);
    expect(await partner.evaluate(() => globalThis.__fluffyvasTest.pairing.cleared())).toBe(true);
  } finally { await other.close(); }
});
test('invalid, oversized, self-pairing and cancelled codes fail without establishing a session', async ({ page, extensionId }) => {
  test.setTimeout(45_000);
  await page.goto(`chrome-extension://${extensionId}/harness/index.html`);
  expect(await page.evaluate(() => globalThis.__fluffyvasTest.pairing.rejected('bad'))).toBe('INVALID_CODE');
  expect(await page.evaluate(() => globalThis.__fluffyvasTest.pairing.rejected('x'.repeat(96 * 1024 + 1)))).toBe('INVALID_CODE');
  const offer = await page.evaluate(() => globalThis.__fluffyvasTest.pairing.create());
  expect(await page.evaluate(code => globalThis.__fluffyvasTest.pairing.rejected(code), offer)).toBe('SELF_PAIRING');
  await page.evaluate(() => globalThis.__fluffyvasTest.pairing.leave());
  expect(await page.evaluate(code => globalThis.__fluffyvasTest.pairing.rejected(code), offer)).toBe('STALE_ATTEMPT');
});
