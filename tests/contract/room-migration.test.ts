import { test, expect } from '../fixtures/extension.js';
test('v2 native upgrade purges obsolete authority atomically and preserves unrelated records', async ({ page, extensionId }) => {
    await page.goto(`chrome-extension://${extensionId}/harness/room.html`);
    const result = await page.evaluate(() => globalThis.__fvRoomTest.migrationProbe());
    expect(result).toEqual({ version: 2, legacyPurged: true, identityPreserved: true, unrelatedPreserved: true, oldWriterBlocked: true });
});
for (const mode of ['pending', 'unsafe-admission', 'corrupt-identity', 'write-failure'] as const)
    test(`native migration handles ${mode} without partial clearing or reset`, async ({ page, extensionId }) => {
        await page.goto(`chrome-extension://${extensionId}/harness/room.html`);
        const result = await page.evaluate(mode => globalThis.__fvRoomTest.migrationProbe(mode), mode);
        if (mode === 'corrupt-identity' || mode === 'write-failure')
            expect(result).toEqual({ failed: true, intact: true });
        else if (mode === 'unsafe-admission')
            expect(result).toEqual({ generationCount: 3, invalidCount: 5, unchanged: true });
        else
            expect(result).toEqual({ version: 2, legacyPurged: true, identityPreserved: true, unrelatedPreserved: true, oldWriterBlocked: true });
    });
