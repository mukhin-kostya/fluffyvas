import { test, expect } from '@playwright/test';
import { processPairedUi, privateIdentity } from '../fixtures/process-paired-ui.js';
import { clickOverlay } from '../fixtures/paired-ui.js';
import '../fixtures/overlay-probe.js';
test('twenty interruptions include process kills and whole-browser restarts without new room or lost drawing', async () => {
    test.setTimeout(180000);
    const pair = await processPairedUi();
    let maximum = 0;
    try {
        await clickOverlay(pair.ownerHost, pair.owner.getByLabel('Shared pixel canvas', { exact: true }), { x: 2, y: 2 });
        await expect.poll(async () => (await pair.service.summary()).confirmed).toBe(1);
        const identity = await privateIdentity(pair.ownerPopup);
        for (let trial = 0; trial < 20; trial++) {
            const began = performance.now(), before = await pair.service.summary();
            if (trial % 4 === 0) {
                await pair.service.kill();
                await pair.service.start();
            }
            if (trial % 4 === 1)
                await pair.service.command('drop-creator');
            if (trial % 4 === 2)
                await pair.service.command('drop-partner');
            if (trial % 4 === 3)
                await pair.restartFirst();
            try {
                // The final contracted automatic attempt begins at15s; observation must
                // include it while the measured recovery bound remains strictly30s below.
                await expect.poll(async () => { const s = await pair.service.summary(); return s.ready && (trial % 4 === 2 ? s.partnerAttempt > before.partnerAttempt : trial % 4 === 0 ? s.creatorAttempt > before.creatorAttempt && s.partnerAttempt > before.partnerAttempt : s.creatorAttempt > before.creatorAttempt); }, { timeout: 30000, intervals: [50, 100, 200] }).toBe(true);
            } catch (error) {
                const failed = await pair.service.summary();
                process.stdout.write(JSON.stringify({ recoveryFailureTrial: trial, recoveryFailureKind: trial % 4, ready: failed.ready, creatorAdvanced: failed.creatorAttempt > before.creatorAttempt, partnerAdvanced: failed.partnerAttempt > before.partnerAttempt, ownerRetry: await pair.ownerPopup.getByRole('button', { name: 'Retry', exact: true }).isVisible(), partnerRetry: await pair.guestPopup.getByRole('button', { name: 'Retry', exact: true }).isVisible() }) + '\n');
                throw error;
            }
            for (const p of [pair.ownerPopup, pair.guestPopup])
                await expect(p.locator('#status')).toHaveText('Connected', { timeout: 15000 });
            for (const f of [pair.owner, pair.guest])
                await expect(f.getByLabel('Shared pixel canvas', { exact: true })).toBeVisible({ timeout: 15000 });
            const current = await privateIdentity(pair.ownerPopup);
            expect(current.roomId === identity.roomId && current.memberId === identity.memberId && current.installationId === identity.installationId && current.hash === identity.hash && current.counter === identity.counter).toBe(true);
            const summary = await pair.service.summary();
            expect([summary.rooms, summary.revision, summary.confirmed]).toEqual([1, 1, 1]);
            maximum = Math.max(maximum, performance.now() - began);
        }
        expect(maximum).toBeLessThan(30000);
        process.stdout.write(JSON.stringify({ interruptions: 20, processRestarts: 5, creatorSocketLosses: 5, partnerSocketLosses: 5, wholeBrowserRestarts: 5, maximumRecoveryMs: Math.ceil(maximum), newRooms: 0, lostRevisions: 0 }) + '\n');
    }
    finally {
        await pair.close();
    }
});
test('process death after SQLite acceptance but before any patch preserves and resolves one uncertain operation', async () => {
    test.setTimeout(60000);
    const pair = await processPairedUi();
    try {
        await pair.service.command('cut-patch');
        const crash = pair.service.waitCrash();
        const submitted = await pair.owner.evaluate(() => globalThis.__fluffyvasTestOverlay.draw([{ index: 4, color: 2 }]));
        expect(submitted.accepted).toBe(true);
        await crash;
        await pair.service.start();
        for (const p of [pair.ownerPopup, pair.guestPopup])
            await expect(p.locator('#status')).toHaveText('Connected', { timeout: 15000 });
        await expect.poll(async () => (await pair.service.summary()).confirmed).toBe(1);
        expect((await pair.service.summary()).revision).toBe(1);
        for (const frame of [pair.owner, pair.guest])
            await expect.poll(() => frame.getByLabel('Shared pixel canvas', { exact: true }).evaluate(canvas => Array.from((canvas as HTMLCanvasElement).getContext('2d')!.getImageData(4, 0, 1, 1).data))).toEqual([229, 57, 53, 255]);
        expect((await privateIdentity(pair.ownerPopup)).counter).toBe(1);
    }
    finally {
        await pair.close();
    }
});
