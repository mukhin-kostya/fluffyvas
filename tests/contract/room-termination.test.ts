import { test,expect } from '../fixtures/extension.js';
import { launchExtension } from '../fixtures/extension.js';
import { browserRoomService } from '../fixtures/room-service.js';
test('failed local Leave remains locked and explicit repeated Leave purges authority without losing installation identity',async({page,extensionId})=>{
 await page.goto(`chrome-extension://${extensionId}/harness/room.html`);expect(await page.evaluate(()=>globalThis.__fvRoomTest.leaveFailureProbe())).toEqual({firstFailed:true,retainedAfterFailure:true,locked:true,purgedAfterRetry:true,identityKept:true});
});

for (const role of [0, 1] as const) test(`remote termination exposes failed IndexedDB purge for role ${role} and repeated Leave clears it`, async () => {
 const extensions = [await launchExtension(true), await launchExtension(true)];
 const service = await browserRoomService(new Set(extensions.map(e => e.extensionId)));
 try {
  const pages = await Promise.all(extensions.map(e => e.context.newPage()));
  for (const [i, page] of pages.entries()) { await page.goto(`chrome-extension://${extensions[i]!.extensionId}/harness/room.html`); await page.evaluate(() => globalThis.__fvRoomTest.startRoom()); }
  const invitation = await pages[0]!.evaluate(() => globalThis.__fvRoomTest.create());
  await pages[1]!.evaluate(code => globalThis.__fvRoomTest.join(code), invitation.invitation);
  for (const page of pages) await expect.poll(() => page.evaluate(() => globalThis.__fvRoomTest.status().state)).toBe('connected');
  const notified = pages[role]!, leaving = pages[1 - role]!;
  await notified.evaluate(() => { globalThis.__fvRoomTest.failPurge(true); globalThis.__fvRoomTest.holdUpdate(); });
  await expect.poll(() => notified.evaluate(() => globalThis.__fvRoomTest.updateIsHeld())).toBe(true);
  await leaving.evaluate(() => globalThis.__fvRoomTest.leave());
  await notified.waitForTimeout(50);
  expect(await notified.evaluate(async () => {
   const locked = globalThis.__fvRoomTest.status().state !== 'connected';
   try { await globalThis.__fvRoomTest.draw([[0, 1]]); return false; } catch { return locked; }
  })).toBe(true);
  await notified.evaluate(() => globalThis.__fvRoomTest.releaseUpdate());
  await expect.poll(() => notified.evaluate(() => { const s = globalThis.__fvRoomTest.status(); return [s.state, s.error, s.deletion, s.retryRequired, globalThis.__fvRoomTest.canvas(), globalThis.__fvRoomTest.invitation().invitation]; })).toEqual(['error', 'STORAGE_FAILED', 'failed', false, null, null]);
  expect(service.store.rooms().length).toBe(0);
  expect(await notified.evaluate(async () => { try { await globalThis.__fvRoomTest.leave(); return false; } catch { return !globalThis.__fvRoomTest.status().retryRequired; } })).toBe(true);
  await notified.evaluate(() => globalThis.__fvRoomTest.failPurge(false));
  expect(await notified.evaluate(() => globalThis.__fvRoomTest.leave())).toEqual({localCleared: true, remoteDeletion: 'acknowledged'});
  await expect.poll(() => notified.evaluate(() => { const s = globalThis.__fvRoomTest.status(); return [s.state, s.error, s.deletion]; })).toEqual(['not-connected', null, 'acknowledged']);
  expect(await notified.evaluate(async () => { let rejected = false; try { await globalThis.__fvRoomTest.retry(); } catch { rejected = true; } return rejected; })).toBe(true);
 } finally { for (const e of extensions) await e.close(); await service.close(); }
});

test('Retry cannot overtake a pending native journal Leave and repeated Leave shares its owner', async ({page, extensionId}) => {
 await page.goto(`chrome-extension://${extensionId}/harness/room.html`);
 expect(await page.evaluate(() => globalThis.__fvRoomTest.retryLeaveProbe())).toEqual({retryRejected: true, sameLeave: true, state: 'not-connected', retryRequired: false, canvas: null});
});

test('simultaneous Retry during preparation has one owner and delayed preparation cannot undo Leave', async ({page, extensionId}) => {
 const service = await browserRoomService(new Set([extensionId]));
 try {
  await page.goto(`chrome-extension://${extensionId}/harness/room.html`);
  await page.evaluate(() => globalThis.__fvRoomTest.pendingRoom());
  service.holdOpening('create.prepare');
  const first = page.evaluate(async () => { try { await globalThis.__fvRoomTest.retry(); return 'accepted'; } catch { return 'rejected'; } });
  await expect.poll(() => service.openingHeldCount()).toBe(1);
  expect(await page.evaluate(async () => { try { await globalThis.__fvRoomTest.retry(); return false; } catch (error) { return (error as {code?: string}).code === 'ROOM_UNAVAILABLE'; } })).toBe(true);
  await page.evaluate(() => globalThis.__fvRoomTest.leave());
  service.releaseOpening();
  expect(await first).toBe('rejected');
  await expect.poll(() => page.evaluate(() => { const s = globalThis.__fvRoomTest.status(); return [s.state, s.error, s.retryRequired, globalThis.__fvRoomTest.canvas()]; })).toEqual(['not-connected', null, false, null]);
  expect(service.store.rooms().length).toBe(0);
 } finally { await service.close(); }
});
