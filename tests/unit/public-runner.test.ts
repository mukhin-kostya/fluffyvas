import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

test('public WSS runner reports unperformed and never falls back when authorized inputs are absent', () => {
    for (const env of [
        {SERVICE_ORIGIN: '', FV_PUBLIC_WSS: '', FV_PUBLIC_EXTENSION_IDS: ''},
        {SERVICE_ORIGIN: 'https://support.fluffyvas.dev', FV_PUBLIC_WSS: '1', FV_PUBLIC_EXTENSION_IDS: ''},
        {SERVICE_ORIGIN: 'http://127.0.0.1', FV_PUBLIC_WSS: '1', FV_PUBLIC_EXTENSION_IDS: 'a'.repeat(32)},
    ]) {
        const result = spawnSync(process.execPath, ['scripts/test-public.mjs'], {env: {...process.env, ...env}, encoding: 'utf8'});
        assert.equal(result.status, 2);
        assert.equal(result.stdout, 'PUBLIC_WSS_UNPERFORMED_MISSING_AUTHORIZED_INPUTS\n');
        assert.equal(result.stderr, '');
    }
});
