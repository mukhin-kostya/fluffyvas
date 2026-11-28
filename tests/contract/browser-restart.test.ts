import { test, expect, launchExtension } from '../fixtures/extension.js';
test('original native certificates and confirmed work survive an actual browser process restart', async () => {
  const first = await launchExtension(true), second = await launchExtension(true);
  try {
    let owner = await first.context.newPage(), guest = await second.context.newPage();
    const open = async () => {
      await owner.goto(`chrome-extension://${first.extensionId}/harness/index.html`);
      await guest.goto(`chrome-extension://${second.extensionId}/harness/index.html`);
    };
    await open();
    const offer = await owner.evaluate(() => globalThis.__fluffyvasTest.pairing.create());
    const reply = await guest.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptOffer(code), offer);
    await owner.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptReply(code), reply);
    for (const page of [owner, guest]) await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
    await owner.evaluate(() => globalThis.__fluffyvasTest.canvas.draw([{ index: 3, color: 7 }]));
    await expect.poll(() => owner.evaluate(() => globalThis.__fluffyvasTest.canvas.state().revision)).toBe(1);
    const original = await owner.evaluate(() => globalThis.__fluffyvasTest.recovery.identity());
    const confirmed = await owner.evaluate(() => globalThis.__fluffyvasTest.canvas.state());
    await first.restart(); await second.restart();
    owner = await first.context.newPage(); guest = await second.context.newPage(); await open();
    const resume = await owner.evaluate(() => globalThis.__fluffyvasTest.recovery.offer());
    const answer = await guest.evaluate(code => globalThis.__fluffyvasTest.recovery.reply(code), resume);
    await owner.evaluate(code => globalThis.__fluffyvasTest.recovery.reply(code), answer);
    for (const page of [owner, guest]) {
      await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
      expect(await page.evaluate(() => globalThis.__fluffyvasTest.canvas.state())).toEqual(confirmed);
    }
    expect(await owner.evaluate(() => globalThis.__fluffyvasTest.recovery.identity())).toEqual({ ...original, generation: 1, issued: 1 });
  } finally { await first.close(); await second.close(); }
});
