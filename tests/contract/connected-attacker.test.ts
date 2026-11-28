import { test, expect, launchExtension } from '../fixtures/extension.js';
import { ATTACKS } from '../fixtures/attacks.js';
for (const role of ['owner', 'guest'] as const) for (const kind of ATTACKS) {
  test(`${role} attacker: ${kind} stays inside the current bounded canvas/session boundary`, async ({ page, extensionId }) => {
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
      const attacker = role === 'owner' ? page : guest, victim = role === 'owner' ? guest : page;
      await victim.evaluate(() => chrome.storage.local.set({ preferences: { position: { x: .2, y: .3 }, color: 4 }, unrelatedSentinel: 'unchanged' }));
      const before = await victim.evaluate(() => globalThis.__fluffyvasTest.canvas.state());
      const received = await victim.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.received());
      const started = performance.now(); await attacker.evaluate(value => globalThis.__fluffyvasTest.canvas.controls.attack(value), kind);
      if (kind === 'duplicate') {
        await expect.poll(() => victim.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.received())).toBeGreaterThan(received);
        await expect.poll(() => victim.evaluate(() => globalThis.__fluffyvasTest.pairing.sequence().busy)).toBe(false);
        expect(await victim.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
      } else if (kind === 'leave') {
        await expect.poll(() => victim.evaluate(() => globalThis.__fluffyvasTest.pairing.cleared())).toBe(true);
      } else {
        await expect.poll(() => victim.evaluate(() => globalThis.__fluffyvasTest.recovery.error())).toBe('PROTOCOL_VIOLATION');
        expect(await victim.evaluate(() => globalThis.__fluffyvasTest.recovery.withoutRetry())).toBe('STALE_ATTEMPT');
        expect((await victim.evaluate(() => globalThis.__fluffyvasTest.canvas.durable())).prepared).toBeNull();
      }
      expect(performance.now() - started).toBeLessThan(2000);
      if (kind !== 'leave') expect(await victim.evaluate(() => globalThis.__fluffyvasTest.canvas.state())).toEqual(before);
      expect(await victim.evaluate(() => chrome.storage.local.get(null))).toEqual({ preferences: { position: { x: .2, y: .3 }, color: 4 }, unrelatedSentinel: 'unchanged' });
    } finally { await other.close(); }
  });
}
