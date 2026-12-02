import { test, expect, launchExtension } from '../fixtures/extension.js';
import { createServer } from 'node:http';
import { Endpoint } from '../../server/src/socket.js';
import { Store } from '../../server/src/store.js';
import { Grants } from '../../server/src/grants.js';
import { RoomService } from '../../server/src/room.js';
import { serviceFiles } from '../fixtures/service.js';
import path from 'node:path';
test('native journal selects one durable intent and cancelled work cannot return', async ({ page, extensionId }) => {
    await page.goto(`chrome-extension://${extensionId}/harness/room.html`);
    expect(await page.evaluate(() => globalThis.__fvRoomTest.journalProbe())).toEqual({ semanticErrors:true,oneIntent: true, unchanged: true, lateRejected: true, cleared: true });
});
test('native browser WSS clients persist invitation across closure and prove mutual readiness without reply exchange', async () => {
    const files = await serviceFiles(), store = new Store(path.join(files.state, 'rooms.sqlite')), grants = new Grants(new Uint8Array(32).fill(8)), service = new RoomService(store, grants), server = createServer((_q, r) => r.writeHead(404).end());
    const first = await launchExtension(true), second = await launchExtension(true), endpoint = new Endpoint(server, new Set([first.extensionId, second.extensionId]), service);
    try {
        await new Promise<void>(resolve => server.listen(8787, '127.0.0.1', resolve));
        const a = await first.context.newPage(), b = await second.context.newPage();
        await a.goto(`chrome-extension://${first.extensionId}/harness/room.html`);
        await b.goto(`chrome-extension://${second.extensionId}/harness/room.html`);
        await Promise.all([a.evaluate(() => globalThis.__fvRoomTest.startRoom()), b.evaluate(() => globalThis.__fvRoomTest.startRoom())]);
        const output = await a.evaluate(() => globalThis.__fvRoomTest.create());
        expect(/^[A-Z0-9]{6}$/.test(output.invitation)).toBe(true);
        expect((await a.evaluate(() => globalThis.__fvRoomTest.status())).state).toBe('waiting');
        const original = output.invitation;
        await a.evaluate(() => globalThis.__fvRoomTest.stop());
        await a.reload();
        await a.evaluate(() => globalThis.__fvRoomTest.startRoom());
        await expect.poll(async()=>(await a.evaluate(() => globalThis.__fvRoomTest.invitation())).invitation===original).toBe(true);
        await b.evaluate(invitation => globalThis.__fvRoomTest.join(invitation), output.invitation);
        await expect.poll(async () => (await a.evaluate(() => globalThis.__fvRoomTest.status())).state).toBe('connected');
        await expect.poll(async () => (await b.evaluate(() => globalThis.__fvRoomTest.status())).state).toBe('connected');
        expect((await a.evaluate(() => globalThis.__fvRoomTest.leave())).remoteDeletion).toBe('acknowledged');
        await expect.poll(async () => { const s = await b.evaluate(() => globalThis.__fvRoomTest.status()); return [s.state, s.error, s.retryRequired]; }).toEqual(['not-connected', null, false]);
        expect(store.rooms().length).toBe(0);
    }
    finally {
        await first.close();
        await second.close();
        service.close();
        endpoint.close();
        await new Promise<void>(resolve => server.close(() => resolve()));
        store.close();
        grants.close();
        await files.cleanup();
    }
});

test('local terminal purge cannot be blocked by corrupt optional room or terminal metadata',async({page,extensionId})=>{await page.goto(`chrome-extension://${extensionId}/harness/room.html`);expect(await page.evaluate(()=>globalThis.__fvRoomTest.corruptPurgeProbe())).toEqual({cleared:true});});
