import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchExtension } from '../fixtures/extension.js';
import { RuntimeMessageWindow } from '../../src/protocol/message-window.js';
import { ID, HASH, status } from '../fixtures/protocol.js';
async function until(read: () => Promise<boolean>): Promise<void> {
  const end = performance.now() + 10_000;
  while (!(await read())) { if (performance.now() >= end) throw new Error('Native privacy fixture did not settle'); await new Promise(resolve => setTimeout(resolve, 25)); }
}
test('a failed native Leave stays locked and a repeated local Leave clears persisted records without losing installation/admission metadata', { timeout: 25_000 }, async () => {
  const first = await launchExtension(true), second = await launchExtension(true);
  try {
    const owner = await first.context.newPage(), guest = await second.context.newPage();
    await owner.goto(`chrome-extension://${first.extensionId}/harness/index.html`);
    await guest.goto(`chrome-extension://${second.extensionId}/harness/index.html`);
    const offer = await owner.evaluate(() => globalThis.__fluffyvasTest.pairing.create());
    const reply = await guest.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptOffer(code), offer);
    await owner.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptReply(code), reply);
    await until(() => owner.evaluate(() => globalThis.__fluffyvasTest.pairing.state() === 'connected'));
    await until(() => guest.evaluate(() => globalThis.__fluffyvasTest.pairing.state() === 'connected'));
    assert.deepEqual(await owner.evaluate(() => globalThis.__fluffyvasTest.recovery.leaveFaultProbe()), {
      first: 'STORAGE_FAILED', retainedAfterFailure: true, locked: true, clearedAfterRetry: true, installationPreserved: true, admissionPreserved: true,
    });
    await guest.evaluate(() => globalThis.__fluffyvasTest.pairing.leave());
    const nextOffer = await owner.evaluate(() => globalThis.__fluffyvasTest.pairing.create());
    const nextReply = await guest.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptOffer(code), nextOffer);
    await owner.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptReply(code), nextReply);
    await until(() => owner.evaluate(() => globalThis.__fluffyvasTest.pairing.state() === 'connected'));
    assert.deepEqual(await owner.evaluate(() => globalThis.__fluffyvasTest.recovery.rollbackProbe()), { cleared: true, canvas: true, error: 'RECOVERY_EXPIRED' });
  } finally { await first.close(); await second.close(); }
});
test('session cache purge rejects a delayed snapshot result instead of recreating cleared canvas data', () => {
  const window = new RuntimeMessageWindow(); window.admit(1, HASH, 'session'); window.clearScope('session');
  const result = window.complete(1, { v: 1, type: 'runtime.result', channelId: ID, messageNo: 1, replyTo: 1,
    payload: { requestType: 'view.read', outcome: { ok: true, result: { status, canvas: { kind: 'snapshot', value: { sessionId: ID, generation: 0, revision: 0, pixels: '0'.repeat(4096) } },
      preferences: { position: { x: 1, y: 1 }, color: 1 }, lease: null } } } });
  assert.equal(window.result(1), undefined); assert.equal(result.type, 'runtime.result');
  if (result.type === 'runtime.result') assert.deepEqual(result.payload.outcome, { ok: false, code: 'STALE_ATTEMPT' });
});
