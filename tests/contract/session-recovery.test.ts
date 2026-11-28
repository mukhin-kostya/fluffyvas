import { test, expect, launchExtension } from '../fixtures/extension.js';
test('native restart reuses original certificates and reconciles committed pixels through manual resume', async ({ page, extensionId }) => {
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
    await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.draw([{ index: 9, color: 7 }]));
    await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.canvas.pixel(9))).toBe(7);
    const original = await page.evaluate(() => globalThis.__fluffyvasTest.recovery.identity());
    await page.evaluate(() => globalThis.__fluffyvasTest.recovery.restart());
    await guest.evaluate(() => globalThis.__fluffyvasTest.recovery.restart());
    const resume = await page.evaluate(() => globalThis.__fluffyvasTest.recovery.offer());
    await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.delayOpen());
    const answer = await guest.evaluate(code => globalThis.__fluffyvasTest.recovery.reply(code), resume);
    const provisional = await guest.evaluate(() => globalThis.__fluffyvasTest.recovery.identity());
    expect(provisional.generation).toBe(0);
    await page.evaluate(code => globalThis.__fluffyvasTest.recovery.reply(code), answer);
    await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
    await expect.poll(() => guest.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
    const restored = await page.evaluate(() => globalThis.__fluffyvasTest.recovery.identity());
    expect(restored.localPin).toBe(original.localPin); expect(restored.peerPin).toBe(original.peerPin); expect(restored.generation).toBe(1);
    expect(await page.evaluate(() => globalThis.__fluffyvasTest.canvas.pixel(9))).toBe(7);
    expect(await page.evaluate(() => globalThis.__fluffyvasTest.canvas.state())).toEqual(await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.state()));
    await page.evaluate(() => globalThis.__fluffyvasTest.pairing.leave());
    await expect.poll(() => guest.evaluate(() => globalThis.__fluffyvasTest.pairing.cleared())).toBe(true);
    expect(await guest.evaluate(code => globalThis.__fluffyvasTest.recovery.rejected(code), resume)).toBe('IDENTITY_UNAVAILABLE');
    expect(await guest.evaluate(() => globalThis.__fluffyvasTest.pairing.cleared())).toBe(true);
  } finally { await other.close(); }
});

test('native hydration rejects unsafe records before output and renews session/key retention atomically', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/harness/index.html`);
  expect(await page.evaluate(() => globalThis.__fluffyvasTest.recovery.recordProbe('valid'))).toEqual({ accepted: true, cleared: false });
  expect(await page.evaluate(() => globalThis.__fluffyvasTest.recovery.recordProbe('renew-fault'))).toEqual({ accepted: true, cleared: false });
  for (const mode of ['missing-key', 'missing-session', 'expired', 'rollback', 'bad-pin', 'bad-grid', 'bad-counter', 'bad-prepared'] as const)
    expect(await page.evaluate(value => globalThis.__fluffyvasTest.recovery.recordProbe(value), mode)).toEqual({ accepted: false, cleared: true });
});

for (const stage of ['prepare', 'prepared', 'commit', 'commit_ack'] as const) {
  test(`manual native replacement reconciles the ${stage} interruption from durable history`, async ({ page, extensionId }) => {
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
      await page.evaluate(() => globalThis.__fluffyvasTest.canvas.draw([{ index: 20, color: 6 }]));
      await expect.poll(async () => stage === 'prepare' ? (await page.evaluate(() => globalThis.__fluffyvasTest.canvas.durable())).prepared :
        stage === 'prepared' ? (await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.durable())).prepared :
        stage === 'commit' ? (await page.evaluate(() => globalThis.__fluffyvasTest.canvas.durable())).committed :
        (await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.durable())).committed).toBe(1);
      await page.evaluate(() => globalThis.__fluffyvasTest.recovery.restart());
      await guest.evaluate(() => globalThis.__fluffyvasTest.recovery.restart());
      const resume = await page.evaluate(() => globalThis.__fluffyvasTest.recovery.offer());
      await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.delayOpen());
    const answer = await guest.evaluate(code => globalThis.__fluffyvasTest.recovery.reply(code), resume);
      await page.evaluate(code => globalThis.__fluffyvasTest.recovery.reply(code), answer);
      await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
      await expect.poll(() => guest.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
      const revision = stage === 'commit' || stage === 'commit_ack' ? 1 : 0;
      expect((await page.evaluate(() => globalThis.__fluffyvasTest.canvas.state())).revision).toBe(revision);
      expect(await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.pixel(20))).toBe(revision ? 6 : 0);
      expect(await page.evaluate(() => globalThis.__fluffyvasTest.canvas.state())).toEqual(await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.state()));
    } finally { await other.close(); }
  });
}

test('a valid prepare crossing a quiescent lock applies no pixels and requests ordinary manual recovery', async ({ page, extensionId }) => {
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
    await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.holdIncoming('prepare'));
    await page.evaluate(() => globalThis.__fluffyvasTest.canvas.draw([{ index: 30, color: 4 }]));
    await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.lost());
    expect(await guest.evaluate(() => globalThis.__fluffyvasTest.recovery.mode())).toBe('existing-path');
    await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.releaseIncoming());
    await expect.poll(() => guest.evaluate(() => globalThis.__fluffyvasTest.recovery.mode())).toBe('manual-exchange');
    expect(await guest.evaluate(() => globalThis.__fluffyvasTest.recovery.error())).toBe('DIRECT_CONNECTION_FAILED');
    expect((await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.durable())).committed).toBe(0);
  } finally { await other.close(); }
});
test('an actual protocol violation suppresses automatic recovery and requires explicit Retry without retention renewal', async ({ page, extensionId }) => {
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
    await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.alter('commit_ack'));
    await page.evaluate(() => globalThis.__fluffyvasTest.canvas.draw([{ index: 30, color: 4 }]));
    await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.recovery.error())).toBe('PROTOCOL_VIOLATION');
    const deadline = await page.evaluate(() => globalThis.__fluffyvasTest.recovery.retention());
    expect(await page.evaluate(() => globalThis.__fluffyvasTest.recovery.withoutRetry())).toBe('STALE_ATTEMPT');
    await page.evaluate(() => globalThis.__fluffyvasTest.recovery.offer());
    expect(await page.evaluate(() => globalThis.__fluffyvasTest.recovery.retention())).toBe(deadline);
    expect((await page.evaluate(() => globalThis.__fluffyvasTest.canvas.durable())).committed).toBe(1);
  } finally { await other.close(); }
});

test('Leave fences a queued and an already-started create intent before any later key/session write', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/harness/index.html`);
  for (const turns of [0, 3]) expect(await page.evaluate(value => globalThis.__fluffyvasTest.recovery.cancelCreate(value), turns))
    .toEqual({ result: 'STALE_ATTEMPT', cleared: true, state: 'not-connected' });
});

test('cancelling a provisional guest resume consumes that invitation without advancing its authenticated generation', async ({ page, extensionId }) => {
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
    await page.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.close());
    await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.close());
    const resume = await page.evaluate(() => globalThis.__fluffyvasTest.recovery.offer());
    await guest.evaluate(code => globalThis.__fluffyvasTest.recovery.reply(code), resume);
    await guest.evaluate(() => globalThis.__fluffyvasTest.recovery.cancel());
    expect((await guest.evaluate(() => globalThis.__fluffyvasTest.recovery.identity())).generation).toBe(0);
    expect(await guest.evaluate(code => globalThis.__fluffyvasTest.recovery.rejected(code), resume)).toBe('STALE_ATTEMPT');
  } finally { await other.close(); }
});
