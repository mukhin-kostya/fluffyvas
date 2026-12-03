import { test, expect } from '@playwright/test';
import { launchExtension } from '../fixtures/extension.js';
import { website, grantFixtureSite } from '../fixtures/website.js';
import { clickOverlay } from '../fixtures/paired-ui.js';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('audited production extension pairs, draws both ways and leaves over configured public WSS', async () => {
    test.skip(process.env.FV_PUBLIC_WSS !== '1' || !process.env.SERVICE_ORIGIN || !process.env.FV_PUBLIC_EXTENSION_IDS, 'Public WSS is unperformed without explicitly authorized inputs');
    test.setTimeout(90_000);
    const expectedIds = new Set(process.env.FV_PUBLIC_EXTENSION_IDS!.split(','));
    const extensions: Awaited<ReturnType<typeof launchExtension>>[] = [];
    const packages = await mkdtemp(path.join(tmpdir(), 'fluffyvas-public-packages-'));
    const site = await website();
    try {
        for (let i = 0; i < 2; i++) {
            const directory = path.join(packages, `computer-${i}`);
            await cp(path.resolve('dist/extension'), directory, { recursive: true });
            extensions.push(await launchExtension(false, directory));
        }
        expect(extensions.map(e => e.extensionId)).toEqual(Array(2).fill('fmfhofkkagjlibaboiaelkjdjdndkfep'));
        for (const extension of extensions) expect(expectedIds.has(extension.extensionId), 'operator configured this exact production identity').toBe(true);
        const popups = await Promise.all(extensions.map(e => e.context.newPage()));
        for (const [i, popup] of popups.entries()) {
            await popup.goto(`chrome-extension://${extensions[i]!.extensionId}/popup/index.html`);
            const validPolicy = await popup.evaluate(origin => {
                const manifest = chrome.runtime.getManifest();
                const endpoint = origin.replace(/^https:/, 'wss:');
                const policy = manifest.content_security_policy;
                return typeof policy === 'object' && policy.extension_pages?.includes(`connect-src ${endpoint};`) === true
                    && !manifest.permissions?.includes('offscreen') && !(manifest.host_permissions?.length);
            }, process.env.SERVICE_ORIGIN!);
            expect(validPolicy).toBe(true);
            await popup.getByLabel('I understand how sharing works').check();
        }
        await popups[0]!.getByRole('button', {name: 'Create invitation', exact: true}).click();
        await expect.poll(() => popups[0]!.locator('#outgoing').inputValue().then(value => /^[A-Z0-9]{6}$/.test(value))).toBe(true);
        const remainingSeconds = parseInt(await popups[0]!.locator('#countdown').innerText(), 10);
        expect(remainingSeconds).toBeGreaterThan(0);
        expect(remainingSeconds).toBeLessThanOrEqual(300);
        // Invitation stays inside the two trusted popup documents and this closure.
        let invitation = await popups[0]!.locator('#outgoing').inputValue();
        await popups[1]!.locator('#incoming').fill(invitation.toLowerCase()); invitation = '';
        await popups[1]!.getByRole('button', {name: 'Join room', exact: true}).click();
        for (const popup of popups) await expect(popup.getByRole('status')).toHaveText('Connected');
        const hosts = await Promise.all(extensions.map(e => e.context.newPage()));
        const frames = [];
        for (const [i, host] of hosts.entries()) {
            await host.goto(site.origin); await grantFixtureSite(extensions[i]!.context, extensions[i]!.extensionId, host);
            await expect.poll(() => host.frames().filter(f => f.url().endsWith('/overlay/index.html')).length).toBe(1);
            frames.push(host.frames().find(f => f.url().endsWith('/overlay/index.html'))!);
            await expect(frames[i]!.getByLabel('Shared pixel canvas', {exact: true})).toBeVisible();
        }
        for (const [i, color] of ['Black', 'Red'].entries()) {
            const frame = frames[i]!, other = frames[1 - i]!;
            await clickOverlay(hosts[i]!, frame.getByRole('button', {name: color, exact: true}));
            await clickOverlay(hosts[i]!, frame.getByLabel('Shared pixel canvas', {exact: true}), {x: i * 4 + 2, y: 2});
            const expected = i === 0 ? [0, 0, 0, 255] : [229, 57, 53, 255];
            await expect.poll(() => other.getByLabel('Shared pixel canvas', {exact: true}).evaluate((canvas, x) => {
                const pixel = (canvas as HTMLCanvasElement).getContext('2d')!.getImageData(x, 0, 1, 1).data;
                return Array.from(pixel);
            }, i)).toEqual(expected);
            await expect(frame.locator('#delivery')).toHaveText('All changes confirmed');
        }
        const visibility = popups[0]!.getByRole('switch', {name: 'Canvas enabled', exact: true});
        await visibility.uncheck();
        await hosts[0]!.bringToFront();
        await hosts[0]!.waitForTimeout(650);
        await expect(hosts[0]!.locator('[popover]')).toHaveCount(0);
        for (const popup of popups) await expect(popup.getByRole('status')).toHaveText('Connected');
        await clickOverlay(hosts[1]!, frames[1]!.getByRole('button', {name: 'Blue', exact: true}));
        await clickOverlay(hosts[1]!, frames[1]!.getByLabel('Shared pixel canvas', {exact: true}), {x: 10, y: 2});
        await expect(frames[1]!.locator('#delivery')).toHaveText('All changes confirmed');
        await visibility.check();
        await hosts[0]!.bringToFront();
        await expect.poll(() => hosts[0]!.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1);
        const restored = hosts[0]!.frames().find(frame => frame.url().endsWith('/overlay/index.html'))!;
        await expect(restored.getByLabel('Shared pixel canvas', {exact: true})).toBeVisible();
        await expect.poll(() => restored.getByLabel('Shared pixel canvas', {exact: true}).evaluate(element =>
            Array.from((element as HTMLCanvasElement).getContext('2d')!.getImageData(2, 0, 1, 1).data))).toEqual([30, 136, 229, 255]);
        await expect(restored.getByRole('button', {name: 'Leave', exact: true})).toHaveCount(0);
        await popups[0]!.getByRole('button', {name: 'Leave session', exact: true}).click();
        for (const popup of popups) await expect(popup.getByRole('status')).toHaveText('Not connected');
        await expect(popups[0]!.locator('#leave-help')).toContainText('service acknowledged deletion');
    } finally {
        // Best effort termination even if an assertion failed after admission.
        for (const extension of extensions) {
            const popup = extension.context.pages().find(p => p.url().endsWith('/popup/index.html'));
            try {
                const leave = popup?.getByRole('button', {name: 'Leave session', exact: true});
                if (popup && leave && await leave.isVisible()) {
                    await leave.click({timeout: 2000});
                    await expect(popup.getByRole('status')).toHaveText('Not connected', {timeout: 5500});
                }
            } catch {}
            await extension.close();
        }
        await site.close();
        await rm(packages, { recursive: true, force: true });
    }
});
