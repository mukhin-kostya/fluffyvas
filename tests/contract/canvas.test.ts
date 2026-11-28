import { test, expect, launchExtension } from '../fixtures/extension.js';
test('native peers commit both actors in order', async ({ page, extensionId }) => {
  const other = await launchExtension(true);
  try {
    const partner = await other.context.newPage();
    await page.goto(`chrome-extension://${extensionId}/harness/index.html`);
    await partner.goto(`chrome-extension://${other.extensionId}/harness/index.html`);
    const offer = await page.evaluate(() => globalThis.__fluffyvasTest.pairing.create());
    const reply = await partner.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptOffer(code), offer);
    await page.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptReply(code), reply);
    await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
    await expect.poll(() => partner.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
    await page.evaluate(() => globalThis.__fluffyvasTest.canvas.draw([{ index: 0, color: 2 }]));
    await expect.poll(() => partner.evaluate(() => globalThis.__fluffyvasTest.canvas.pixel(0))).toBe(2);
    await partner.evaluate(() => globalThis.__fluffyvasTest.canvas.draw([{ index: 0, color: 7 }, { index: 4095, color: 6 }]));
    await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.canvas.pixel(0))).toBe(7);
    expect(await page.evaluate(() => globalThis.__fluffyvasTest.canvas.pixel(4095))).toBe(6);
    const owner = await page.evaluate(() => globalThis.__fluffyvasTest.canvas.state());
    const guest = await partner.evaluate(() => globalThis.__fluffyvasTest.canvas.state());
    expect(owner).toEqual(guest); expect(owner.revision).toBe(2);
    await page.evaluate(() => globalThis.__fluffyvasTest.pairing.leave());
  } finally { await other.close(); }
});

for (const stage of ['prepare', 'prepared', 'commit', 'commit_ack'] as const) {
  test(`native ${stage} cut preserves durable and visible transaction boundaries`, async ({ page, extensionId }) => {
    const other = await launchExtension(true);
    try {
      const guest = await other.context.newPage();
      await page.goto(`chrome-extension://${extensionId}/harness/index.html`);
      await guest.goto(`chrome-extension://${other.extensionId}/harness/index.html`);
      const offer = await page.evaluate(() => globalThis.__fluffyvasTest.pairing.create());
      const reply = await guest.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptOffer(code), offer);
      await page.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptReply(code), reply);
      await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
      await expect.poll(() => guest.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
      const sender = stage === 'prepare' || stage === 'commit' ? page : guest;
      await sender.evaluate(value => globalThis.__fluffyvasTest.canvas.controls.hold(value), stage);
      await page.evaluate(() => globalThis.__fluffyvasTest.canvas.draw([{ index: 10, color: 3 }]));
      const expected = {
        prepare: [{ committed: 0, prepared: 1, visible: 0 }, { committed: 0, prepared: null, visible: 0 }],
        prepared: [{ committed: 0, prepared: 1, visible: 0 }, { committed: 0, prepared: 1, visible: 0 }],
        commit: [{ committed: 1, prepared: null, visible: 0 }, { committed: 0, prepared: 1, visible: 0 }],
        commit_ack: [{ committed: 1, prepared: null, visible: 0 }, { committed: 1, prepared: null, visible: 1 }],
      }[stage];
      await expect.poll(async () => [await page.evaluate(() => globalThis.__fluffyvasTest.canvas.durable()),
        await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.durable())]).toEqual(expected);
      await sender.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.release());
      await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.canvas.pixel(10))).toBe(3);
      await expect.poll(() => guest.evaluate(() => globalThis.__fluffyvasTest.canvas.pixel(10))).toBe(3);
      expect(await page.evaluate(() => globalThis.__fluffyvasTest.canvas.state())).toEqual(await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.state()));
      await page.evaluate(() => globalThis.__fluffyvasTest.pairing.leave());
    } finally { await other.close(); }
  });
}
test('native duplicates and retained operation retries have no second effects; outgoing pressure pauses locally', async ({ page, extensionId }) => {
  const other = await launchExtension(true);
  try {
    const guest = await other.context.newPage();
    await page.goto(`chrome-extension://${extensionId}/harness/index.html`);
    await guest.goto(`chrome-extension://${other.extensionId}/harness/index.html`);
    const offer = await page.evaluate(() => globalThis.__fluffyvasTest.pairing.create());
    const reply = await guest.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptOffer(code), offer);
    await page.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptReply(code), reply);
    await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
    await expect.poll(() => guest.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
    for (const stage of ['proposal', 'prepare', 'prepared', 'commit', 'commit_ack'] as const) {
      const sender = stage === 'prepare' || stage === 'commit' ? page : guest;
      await sender.evaluate(value => globalThis.__fluffyvasTest.canvas.controls.duplicate(value), stage);
      const before = await page.evaluate(() => globalThis.__fluffyvasTest.canvas.state());
      await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.draw([{ index: 12, color: 5 }]));
      await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.canvas.state().revision)).toBe(before.revision + 1);
      expect(await page.evaluate(() => globalThis.__fluffyvasTest.canvas.state())).toEqual(await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.state()));
    }
    const stable = await page.evaluate(() => globalThis.__fluffyvasTest.canvas.state());
    await guest.evaluate(() => { globalThis.__fluffyvasTest.canvas.remember(); return globalThis.__fluffyvasTest.canvas.repeatOperation(); });
    await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.pressure(65536));
    expect(await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.drawResult())).toBe('BUSY');
    await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.pressure(16384));
    expect(await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.drawResult())).toBe('BUSY');
    expect(await page.evaluate(() => globalThis.__fluffyvasTest.canvas.state())).toEqual(stable);
    await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.pressure(16383));
    expect(await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.drawResult())).toBe('ACCEPTED');
    await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.canvas.state().revision)).toBe(stable.revision + 1);
    await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.repeatOperation(true));
    await expect.poll(() => guest.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('error');
    expect((await page.evaluate(() => globalThis.__fluffyvasTest.canvas.state())).revision).toBe(stable.revision + 1);
    await page.evaluate(() => globalThis.__fluffyvasTest.pairing.leave());
  } finally { await other.close(); }
});

for (const stage of ['prepare', 'prepared', 'commit', 'commit_ack'] as const) {
  test(`native ${stage} correlation violation closes before any unauthorized persistence`, async ({ page, extensionId }) => {
    const other = await launchExtension(true);
    try {
      const guest = await other.context.newPage();
      await page.goto(`chrome-extension://${extensionId}/harness/index.html`);
      await guest.goto(`chrome-extension://${other.extensionId}/harness/index.html`);
      const offer = await page.evaluate(() => globalThis.__fluffyvasTest.pairing.create());
      const reply = await guest.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptOffer(code), offer);
      await page.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptReply(code), reply);
      await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
      await expect.poll(() => guest.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
      const sender = stage === 'prepare' || stage === 'commit' ? page : guest, receiver = sender === page ? guest : page;
      await sender.evaluate(value => globalThis.__fluffyvasTest.canvas.controls.alter(value), stage);
      await page.evaluate(() => globalThis.__fluffyvasTest.canvas.draw([{ index: 1, color: 2 }]));
      await expect.poll(() => receiver.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('error');
      const owner = await page.evaluate(() => globalThis.__fluffyvasTest.canvas.durable()), follower = await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.durable());
      expect(owner.committed).toBe(stage === 'commit' || stage === 'commit_ack' ? 1 : 0);
      expect(follower.committed).toBe(stage === 'commit_ack' ? 1 : 0);
      await page.evaluate(() => globalThis.__fluffyvasTest.pairing.leave());
    } finally { await other.close(); }
  });
}
