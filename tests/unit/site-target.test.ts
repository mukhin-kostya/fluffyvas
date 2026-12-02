import test from 'node:test';
import assert from 'node:assert/strict';
import { activeSiteTarget } from '../../src/popup/site-access.js';
import { SiteAccess } from '../../src/background/site-access.js';

const original = Object.getOwnPropertyDescriptor(globalThis, 'chrome');
async function withBrowser(window: Partial<chrome.windows.Window>, run: (queries: number[]) => Promise<void>, url = 'https://canvas-fixture.test/page?private=value') {
    const queries: number[] = [];
    Object.defineProperty(globalThis, 'chrome', { configurable: true, value: {
        windows: {
            getCurrent: async () => window,
            getLastFocused: async () => ({ id: 99, type: 'normal', focused: false, incognito: false }),
        },
        tabs: { query: async ({ windowId }: { windowId: number }) => {
            queries.push(windowId);
            return [{ id: 7, windowId, incognito: false, url }];
        } },
        permissions: { contains: async () => { throw new Error('UNEXPECTED_PERMISSION_QUERY'); } },
        scripting: { executeScript: async () => { throw new Error('UNEXPECTED_PAGE_INJECTION'); } },
    } });
    try { await run(queries); }
    finally {
        if (original) Object.defineProperty(globalThis, 'chrome', original);
        else Reflect.deleteProperty(globalThis, 'chrome');
    }
}

test('popup resolves its owning normal window even when that window reports unfocused', async () => {
    await withBrowser({ id: 3, type: 'normal', focused: false, incognito: false }, async queries => {
        assert.deepEqual(await activeSiteTarget(), { tabId: 7, origin: 'https://canvas-fixture.test' });
        assert.deepEqual(queries, [3]);
    });
});

test('popup rejects incognito, non-normal windows and protected pages', async () => {
    for (const window of [{ id: 3, type: 'normal', incognito: true }, { id: 3, type: 'popup', incognito: false }]) {
        await withBrowser(window as Partial<chrome.windows.Window>, async queries => {
            assert.equal(await activeSiteTarget(), null);
            assert.deepEqual(queries, []);
        });
    }
    for (const url of ['chrome://extensions', 'file:///private.txt', 'https://chromewebstore.google.com/detail/fixture']) {
        await withBrowser({ id: 3, type: 'normal', focused: false, incognito: false }, async () => {
            assert.equal(await activeSiteTarget(), null);
        }, url);
    }
});

test('background page integration still requires a focused normal window', async () => {
    await withBrowser({ id: 3, type: 'normal', focused: false, incognito: false }, async queries => {
        const site = new SiteAccess();
        await site.refresh();
        assert.equal(site.status, 'no-active-page');
        await assert.rejects(site.request(), { code: 'SITE_ACCESS_UNAVAILABLE' });
        await site.inject();
        assert.deepEqual(queries, []);
    });
});
