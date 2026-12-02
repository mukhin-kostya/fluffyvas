import { test, expect } from '@playwright/test';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { launchExtension } from '../fixtures/extension.js';
import { browserRoomService } from '../fixtures/room-service.js';

test('different package paths share the extension ID while installations remain distinct and can pair', async () => {
    const packages = await mkdtemp(path.join(tmpdir(), 'fluffyvas-identity-'));
    const extensions: Awaited<ReturnType<typeof launchExtension>>[] = [];
    const id = 'fmfhofkkagjlibaboiaelkjdjdndkfep';
    const service = await browserRoomService(new Set([id]));
    try {
        for (let i = 0; i < 2; i++) {
            const directory = path.join(packages, `computer-${i}`);
            await cp(path.resolve('.test-build/extension'), directory, { recursive: true });
            extensions.push(await launchExtension(true, directory));
        }
        expect(extensions.map(e => e.extensionId)).toEqual([id, id]);
        const pages = await Promise.all(extensions.map(e => e.context.newPage()));
        for (const page of pages) {
            await page.goto(`chrome-extension://${id}/harness/room.html`);
            await page.evaluate(() => globalThis.__fvRoomTest.startRoom());
        }
        const invitation = await pages[0]!.evaluate(() => globalThis.__fvRoomTest.create());
        await pages[1]!.evaluate(code => globalThis.__fvRoomTest.join(code), invitation.invitation);
        for (const page of pages) await expect.poll(async () => (await page.evaluate(() => globalThis.__fvRoomTest.status())).state).toBe('connected');
        const ids = await Promise.all(pages.map(page => page.evaluate(async () => {
            const db = await new Promise<IDBDatabase>((resolve, reject) => {
                const request = indexedDB.open('fluffyvas-v1', 2);
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(new Error('FIXTURE_DATABASE_FAILED'));
            });
            try {
                return await new Promise<string>((resolve, reject) => {
                    const request = db.transaction('records', 'readonly').objectStore('records').get('installation');
                    request.onsuccess = () => resolve((request.result as { id: string }).id);
                    request.onerror = () => reject(new Error('FIXTURE_READ_FAILED'));
                });
            } finally { db.close(); }
        })));
        for (const installation of ids) expect(/^[A-Za-z0-9_-]{22}$/.test(installation)).toBe(true);
        expect(ids[0] === ids[1]).toBe(false);
        await extensions[0]!.restart();
    } finally {
        for (const extension of extensions) await extension.close();
        await service.close();
        await rm(packages, { recursive: true, force: true });
    }
});
