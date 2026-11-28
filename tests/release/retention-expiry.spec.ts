import { test, expect, launchExtension } from '../fixtures/extension.js';
test('actual wall-clock retention expiry purges both disconnected native sessions and keys', async () => {
  test.setTimeout(660_000);
  const first = await launchExtension(true), second = await launchExtension(true);
  try {
    const owner = await first.context.newPage(), guest = await second.context.newPage();
    await owner.goto(`chrome-extension://${first.extensionId}/harness/index.html`);
    await guest.goto(`chrome-extension://${second.extensionId}/harness/index.html`);
    const offer = await owner.evaluate(() => globalThis.__fluffyvasTest.pairing.create());
    const reply = await guest.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptOffer(code), offer);
    await owner.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptReply(code), reply);
    await expect.poll(() => owner.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
    await expect.poll(() => guest.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
    await owner.evaluate(() => globalThis.__fluffyvasTest.canvas.draw([{ index: 5, color: 6 }]));
    await expect.poll(() => guest.evaluate(() => globalThis.__fluffyvasTest.canvas.pixel(5))).toBe(6);
    await owner.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.close());
    await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.close());
    const started = Date.now(), deadline = Math.max(await owner.evaluate(() => globalThis.__fluffyvasTest.recovery.retention()),
      await guest.evaluate(() => globalThis.__fluffyvasTest.recovery.retention()));
    expect(deadline - started).toBeGreaterThan(590_000); expect(deadline - started).toBeLessThanOrEqual(600_000);
    expect(await owner.evaluate(() => globalThis.__fluffyvasTest.pairing.cleared())).toBe(false);
    expect(await guest.evaluate(() => globalThis.__fluffyvasTest.pairing.cleared())).toBe(false);
    while (Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, Math.min(1000, deadline - Date.now())));
    await expect.poll(() => owner.evaluate(() => globalThis.__fluffyvasTest.pairing.cleared()), { timeout: 5000 }).toBe(true);
    await expect.poll(() => guest.evaluate(() => globalThis.__fluffyvasTest.pairing.cleared()), { timeout: 5000 }).toBe(true);
    const purgeDelay = Date.now() - deadline; expect(purgeDelay).toBeLessThanOrEqual(5000);
    process.stdout.write(`Real retention observation: ${Math.ceil((Date.now() - started) / 1000)}s elapsed; purge delay ${purgeDelay}ms; both session/key records absent\n`);
  } finally { await first.close(); await second.close(); }
});
