import { test, expect, launchExtension } from '../fixtures/extension.js';
import { pairedUi } from '../fixtures/paired-ui.js';
import type { Frame, Page } from '@playwright/test';
import { COLORS } from '../../src/protocol/constants.js';
import '../fixtures/overlay-probe.js';

const polling = { timeout: 2000, intervals: [10, 20, 50] };
type Cell = { index: number; color: number };
async function nativePair() {
  const first = await launchExtension(true), second = await launchExtension(true);
  try {
    const owner = await first.context.newPage(), guest = await second.context.newPage();
    await owner.goto(`chrome-extension://${first.extensionId}/harness/index.html`);
    await guest.goto(`chrome-extension://${second.extensionId}/harness/index.html`);
    const offer = await owner.evaluate(() => globalThis.__fluffyvasTest.pairing.create());
    const reply = await guest.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptOffer(code), offer);
    await owner.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptReply(code), reply);
    for (const page of [owner, guest]) await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
    return { owner, guest, close: async () => { await first.close(); await second.close(); } };
  } catch (error) { await first.close(); await second.close(); throw error; }
}
function visibleAt(frame: Frame, cells: Cell[]): Promise<number> {
  return frame.evaluate(({ cells, colors }) => new Promise<number>(resolve => {
    const deadline = performance.now() + 2500;
    const tick = () => {
      const canvas = document.querySelector<HTMLCanvasElement>('#drawing canvas');
      const pixels = canvas?.getContext('2d')?.getImageData(0, 0, 64, 64).data;
      if (pixels && cells.every(cell => {
        const rgb = colors[cell.color]!, offset = cell.index * 4;
        return pixels[offset] === parseInt(rgb.slice(1, 3), 16) && pixels[offset + 1] === parseInt(rgb.slice(3, 5), 16) && pixels[offset + 2] === parseInt(rgb.slice(5, 7), 16);
      })) { resolve(Date.now()); return; }
      if (performance.now() >= deadline) { resolve(-1); return; } requestAnimationFrame(tick);
    }; tick();
  }), { cells, colors: COLORS });
}
const draw = (frame: Frame, cells: Cell[]) => frame.evaluate(value => globalThis.__fluffyvasTestOverlay.draw(value), cells);
const revision = (frame: Frame) => frame.evaluate(() => globalThis.__fluffyvasTestOverlay.revision());
async function bitmapHash(frame: Frame): Promise<string> {
  return frame.getByLabel('Shared pixel canvas', { exact: true }).evaluate(async element => {
    const pixels = (element as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 64, 64).data;
    const digest = await crypto.subtle.digest('SHA-256', pixels);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  });
}

test('SC-002: one hundred core drawing attempts are rejected across every locked readiness category', async () => {
  const first = await launchExtension(true), second = await launchExtension(true);
  try {
    const owner = await first.context.newPage(), guest = await second.context.newPage();
    await owner.goto(`chrome-extension://${first.extensionId}/harness/index.html`);
    await guest.goto(`chrome-extension://${second.extensionId}/harness/index.html`);
    let attempts = 0;
    const deny = async (page: Page, count: number) => {
      for (let i = 0; i < count; i++) { expect(await page.evaluate(() => globalThis.__fluffyvasTest.canvas.denied())).toBe(true); attempts++; }
    };
    await deny(owner, 20);
    expect(await owner.evaluate(() => globalThis.__fluffyvasTest.pairing.rejected('invalid'))).toBe('INVALID_CODE'); await deny(owner, 20);
    const offer = await owner.evaluate(() => globalThis.__fluffyvasTest.pairing.create());
    await owner.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.hold('ready'));
    const reply = await guest.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptOffer(code), offer);
    await owner.evaluate(code => globalThis.__fluffyvasTest.pairing.acceptReply(code), reply);
    await expect.poll(() => guest.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('synchronizing'); await deny(guest, 20);
    await owner.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.release());
    for (const page of [owner, guest]) await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
    await owner.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.close()); await guest.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.close()); await deny(owner, 20);
    expect(await guest.evaluate(() => globalThis.__fluffyvasTest.recovery.expireProbe())).toEqual({ cleared: true, error: 'RECOVERY_EXPIRED' }); await deny(guest, 10);
    await owner.evaluate(() => globalThis.__fluffyvasTest.pairing.leave()); await deny(owner, 10);
    expect(attempts).toBe(100); process.stdout.write('SC-002: 100/100 locked core attempts rejected across six readiness categories\n');
  } finally { await first.close(); await second.close(); }
});

test('SC-003/004: delayed native transport delivers 2000 accepted cells and converges after 100 simultaneous conflicts', async () => {
  test.setTimeout(100_000); const pair = await pairedUi();
  try {
    for (const popup of [pair.ownerPopup, pair.guestPopup]) await popup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-delay45'));
    // Private FIFO adds 45 ms per direction to actual native host-only transport.
    let maximumNativeRtt = 0;
    const timing = async () => {
      for (const popup of [pair.ownerPopup, pair.guestPopup]) {
        const value = await popup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-timing')) as { nativeRttMs: number | null; addedOneWayMs: number };
        expect(value.nativeRttMs).not.toBeNull(); expect(value.addedOneWayMs).toBe(45);
        maximumNativeRtt = Math.max(maximumNativeRtt, value.nativeRttMs!); expect(value.nativeRttMs! + 90).toBeLessThanOrEqual(100);
      }
    };
    await timing(); const latencies: number[] = [];
    for (let batch = 0; batch < 20; batch++) {
      const began = performance.now();
      const ownerCells = Array.from({ length: 50 }, (_, offset) => ({ index: batch * 50 + offset, color: 2 }));
      const guestCells = ownerCells.map(cell => ({ index: cell.index + 2048, color: 6 }));
      const ownerVisible = visibleAt(pair.guest, ownerCells), guestVisible = visibleAt(pair.owner, guestCells);
      const [ownerAdmission, guestAdmission] = await Promise.all([draw(pair.owner, ownerCells), draw(pair.guest, guestCells)]);
      expect(ownerAdmission.accepted).toBe(true); expect(guestAdmission.accepted).toBe(true);
      const [a, b] = await Promise.all([ownerVisible, guestVisible]); expect(a).toBeGreaterThan(0); expect(b).toBeGreaterThan(0);
      // A 16 ms allowance covers one input-coalescing/render frame beyond durable RPC admission.
      for (const latency of [a - ownerAdmission.admittedAt + 16, b - guestAdmission.admittedAt + 16]) {
        expect(latency).toBeLessThanOrEqual(2000); for (let cell = 0; cell < 50; cell++) latencies.push(Math.max(0, latency));
      }
      const remaining = 500 - (performance.now() - began); if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
    }
    await timing(); latencies.sort((a, b) => a - b);
    const p95 = latencies[Math.ceil(latencies.length * .95) - 1]!; expect(latencies.length).toBe(2000); expect(p95).toBeLessThanOrEqual(500);
    let convergenceMax = 0;
    // Conflict convergence keeps the same injected delay and has its own two-second bound.
    for (let trial = 0; trial < 100; trial++) {
      const base = Math.max(await revision(pair.owner), await revision(pair.guest));
      const [a, b] = await Promise.all([draw(pair.owner, [{ index: 4000, color: trial % 2 ? 3 : 2 }]), draw(pair.guest, [{ index: 4000, color: trial % 2 ? 7 : 6 }])]);
      expect(a.accepted).toBe(true); expect(b.accepted).toBe(true); const stopped = Math.max(a.admittedAt, b.admittedAt);
      await expect.poll(async () => Math.min(await revision(pair.owner), await revision(pair.guest)), polling).toBe(base + 2);
      expect(await bitmapHash(pair.owner)).toBe(await bitmapHash(pair.guest));
      const elapsed = Date.now() - stopped; expect(elapsed).toBeLessThanOrEqual(2000); convergenceMax = Math.max(convergenceMax, elapsed);
    }
    await timing(); process.stdout.write(`SC-003: 2000 cells, p95 ${p95}ms, max ${latencies.at(-1)}ms, native RTT max ${maximumNativeRtt.toFixed(2)}ms + 90ms injected; SC-004: 100 conflicts, max ${convergenceMax}ms\n`);
  } finally { await pair.close(); }
});

test('SC-005: thirty real tab switches/reloads restore the single view within one second', async () => {
  test.setTimeout(45_000); const pair = await pairedUi();
  try {
    expect((await draw(pair.owner, [{ index: 1, color: 6 }])).accepted).toBe(true);
    await visibleAt(pair.guest, [{ index: 1, color: 6 }]); await expect.poll(() => revision(pair.owner), polling).toBe(1);
    const expectedHash = await bitmapHash(pair.owner);
    const next = await pair.first.context.newPage(); await next.goto(pair.ownerHost.url());
    let current = next, maximum = 0;
    for (let trial = 0; trial < 30; trial++) {
      let began: number;
      if (trial < 20) { current = trial % 2 ? next : pair.ownerHost; began = performance.now(); await current.bringToFront(); }
      else { await current.reload(); began = performance.now(); }
      await expect.poll(() => current.frames().some(frame => frame.url().endsWith('/overlay/index.html')), { ...polling, timeout: 1000 }).toBe(true);
      const frame = current.frames().find(frame => frame.url().endsWith('/overlay/index.html'))!;
      await expect(frame.getByLabel('Shared pixel canvas', { exact: true })).toBeVisible({ timeout: 1000 });
      const elapsed = performance.now() - began; expect(elapsed).toBeLessThanOrEqual(1000); maximum = Math.max(maximum, elapsed);
      expect(await bitmapHash(frame)).toBe(expectedHash);
    }
    const counts = await pair.ownerPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-summary')) as Record<string, number>;
    expect(counts.hello).toBe(1); process.stdout.write(`SC-005: 20 tab switches + 10 reloads, maximum usable time ${Math.ceil(maximum)}ms, one original handshake\n`);
  } finally { await pair.close(); }
});

test('SC-007/008: twenty interruptions retain original identity and confirmed history before unlocking', async () => {
  test.setTimeout(120_000); let recovered = 0, maximum = 0;
  const pair = await nativePair();
  try {
    await pair.owner.evaluate(() => globalThis.__fluffyvasTest.canvas.draw([{ index: 7, color: 2 }]));
    await expect.poll(() => pair.owner.evaluate(() => globalThis.__fluffyvasTest.canvas.state().revision), polling).toBe(1);
    const identity = await pair.owner.evaluate(() => globalThis.__fluffyvasTest.recovery.identity());
    const before = await pair.owner.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.summary());
    for (let trial = 0; trial < 10; trial++) {
      for (const page of [pair.owner, pair.guest]) await page.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.hold('pong'));
      const began = performance.now();
      for (const page of [pair.owner, pair.guest]) await page.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.lost());
      for (const page of [pair.owner, pair.guest]) expect(await page.evaluate(() => globalThis.__fluffyvasTest.canvas.denied())).toBe(true);
      for (const page of [pair.owner, pair.guest]) await page.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.release());
      for (const page of [pair.owner, pair.guest]) await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.pairing.state()), { ...polling, timeout: 5000 }).toBe('connected');
      expect(await pair.owner.evaluate(() => globalThis.__fluffyvasTest.recovery.identity())).toEqual(identity);
      expect(await pair.owner.evaluate(() => globalThis.__fluffyvasTest.canvas.state())).toEqual(await pair.guest.evaluate(() => globalThis.__fluffyvasTest.canvas.state()));
      maximum = Math.max(maximum, performance.now() - began); recovered++;
    }
    const after = await pair.owner.evaluate(() => globalThis.__fluffyvasTest.canvas.controls.summary());
    for (const type of ['hello', 'sync.summary', 'sync.snapshot', 'sync.applied', 'ready'] as const) expect(after[type]).toBe(before[type]);
  } finally { await pair.close(); }
  for (let trial = 0; trial < 10; trial++) {
    const current = await nativePair();
    try {
      await current.owner.evaluate(() => globalThis.__fluffyvasTest.canvas.draw([{ index: 8, color: 6 }]));
      await expect.poll(() => current.owner.evaluate(() => globalThis.__fluffyvasTest.canvas.state().revision), polling).toBe(1);
      const identity = await current.owner.evaluate(() => globalThis.__fluffyvasTest.recovery.identity());
      const confirmed = await current.owner.evaluate(() => globalThis.__fluffyvasTest.canvas.state()); const began = performance.now();
      for (const page of [current.owner, current.guest]) { await page.evaluate(() => globalThis.__fluffyvasTest.recovery.restart()); expect(await page.evaluate(() => globalThis.__fluffyvasTest.canvas.denied())).toBe(true); }
      const offer = await current.owner.evaluate(() => globalThis.__fluffyvasTest.recovery.offer());
      const reply = await current.guest.evaluate(code => globalThis.__fluffyvasTest.recovery.reply(code), offer);
      expect((await current.guest.evaluate(() => globalThis.__fluffyvasTest.recovery.identity())).generation).toBe(0);
      await current.owner.evaluate(code => globalThis.__fluffyvasTest.recovery.reply(code), reply);
      for (const page of [current.owner, current.guest]) {
        await expect.poll(() => page.evaluate(() => globalThis.__fluffyvasTest.pairing.state())).toBe('connected');
        expect(await page.evaluate(() => globalThis.__fluffyvasTest.canvas.state())).toEqual(confirmed);
      }
      expect(await current.owner.evaluate(() => globalThis.__fluffyvasTest.recovery.identity())).toEqual({ ...identity, generation: 1, issued: 1 });
      maximum = Math.max(maximum, performance.now() - began); recovered++;
    } finally { await current.close(); }
  }
  expect(recovered).toBe(20); expect(maximum).toBeLessThan(30_000);
  process.stdout.write(`SC-008: 10 same-channel + 10 manual-replacement interruptions; max ${Math.ceil(maximum)}ms; identity/history unchanged, no duplicate revisions\n`);
});
