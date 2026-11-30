import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, copyFile, readlink, readdir } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { X509Certificate } from 'node:crypto';
import path from 'node:path';
import { serviceFiles } from '../fixtures/service.js';
const exec = promisify(execFile);

test('Linux renewal hook ignores unrelated lineages, rejects invalid candidates before publication and retains one rollback generation', {
    skip: process.platform !== 'linux' || process.env.GITHUB_ACTIONS !== 'true',
}, async () => {
    const files = await serviceFiles();
    let destination: string | null = null;
    let stage = 0;
    try {
        destination = (await exec('sudo', ['-n', 'mktemp', '-d', '/run/fluffyvas-renewal-fixture-XXXXXXXX'])).stdout.trim();
        assert.match(destination, /^\/run\/fluffyvas-renewal-fixture-[A-Za-z0-9]+$/);
        const group = String(process.getgid!());
        await exec('sudo', ['-n', 'chown', `root:${group}`, destination]);
        await exec('sudo', ['-n', 'chmod', '0750', destination]);
        const lineage = path.join(files.directory, 'lineage'); await mkdir(lineage);
        await copyFile(files.cert, path.join(lineage, 'fullchain.pem')); await copyFile(files.key, path.join(lineage, 'privkey.pem'));
        const configuration = path.join(files.directory, 'renewal.env');
        async function configure(host: string) {
            await writeFile(configuration, `TLS_RENEW_LINEAGE='${lineage}'\nTLS_RENEW_HOST='${host}'\n`);
            await exec('sudo', ['-n', 'install', '-o', 'root', '-g', 'root', '-m', '0600', configuration, path.join(destination!, 'renewal.env')]);
        }
        const source = (await readFile('server/deploy/cert-renew-hook.sh', 'utf8'))
            .replace('destination=/etc/fluffyvas/tls', `destination=${destination}`)
            .replaceAll('-g fluffyvas', `-g ${group}`).replaceAll('root:fluffyvas', `root:${group}`)
            .replace('systemctl kill --kill-whom=main --signal=HUP fluffyvas.service', "printf 'FIXTURE_SIGNAL\\n'");
        const script = path.join(files.directory, 'hook.sh');
        const run = (selected = lineage) => exec('sudo', ['-n', 'env', `RENEWED_LINEAGE=${selected}`, 'sh', script]);
        await configure('localhost'); await writeFile(script, source);
        stage = 1;
        assert.equal((await run('/unrelated/lineage')).stdout, '');
        assert.deepEqual(await readdir(destination), ['renewal.env']);
        stage = 2;
        await configure('wrong.invalid'); await assert.rejects(run());
        assert.deepEqual((await readdir(destination)).sort(), ['.renew.lock', 'renewal.env']);
        stage = 3;
        await configure('localhost');
        const certificate = new X509Certificate(files.tls.cert);
        for (const now of [Math.floor(Date.parse(certificate.validTo) / 1000) + 1, Math.floor(Date.parse(certificate.validFrom) / 1000) - 1]) {
            await writeFile(script, source.replace('now=$(date +%s)', `now=${now}`));
            await assert.rejects(run());
            assert.equal((await readdir(destination)).some(name => name === 'current' || name.startsWith('.renew-')), false);
        }
        await writeFile(script, source);
        stage = 4;
        assert.equal((await run()).stdout, 'FIXTURE_SIGNAL\n');
        const first = await readlink(path.join(destination, 'current'));
        stage = 5;
        assert.equal((await run()).stdout, 'FIXTURE_SIGNAL\n');
        assert.equal(await readlink(path.join(destination, 'previous')), first);
        stage = 6;
        assert.equal((await run()).stdout, 'FIXTURE_SIGNAL\n');
        assert.equal((await readdir(destination)).filter(name => name.startsWith('.renew-')).length, 2);
        process.stdout.write(JSON.stringify({linuxRenewalHookChecks: 7}) + '\n');
    } catch {
        process.stdout.write(JSON.stringify({linuxRenewalFailedStage: stage}) + '\n');
        throw new Error('LINUX_RENEWAL_CHECK_FAILED');
    } finally {
        if (destination && /^\/run\/fluffyvas-renewal-fixture-[A-Za-z0-9]+$/.test(destination)) await exec('sudo', ['-n', 'rm', '-rf', '--', destination]);
        await files.cleanup();
    }
});
