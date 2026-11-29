import { mkdtemp, readFile, rm, mkdir, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
const exec = promisify(execFile);
export async function serviceFiles() {
    const directory = await mkdtemp(path.join(tmpdir(), 'fluffyvas-service-'));
    const key = path.join(directory, 'tls.key'), cert = path.join(directory, 'tls.crt');
    const grant = path.join(directory, 'grant.key');
    try {
        await exec('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key,
            '-out', cert, '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1'], { encoding: 'utf8' });
        await chmod(key, 0o600);
        await chmod(cert, 0o640);
        await writeFile(grant, randomBytes(32), { mode: 0o600, flag: 'wx' });
        await mkdir(path.join(directory, 'state'), { mode: 0o700 });
        return { directory, key, cert, grant, state: path.join(directory, 'state'),
            tls: { key: await readFile(key), cert: await readFile(cert) },
            cleanup: () => rm(directory, { recursive: true, force: true }) };
    }
    catch {
        await rm(directory, { recursive: true, force: true });
        throw new Error('FIXTURE_TLS_FAILED');
    }
}
export class FixtureClock {
    constructor(public wall = 1800000000000, public mono = 0) { }
    advance(ms: number): void { this.wall += ms; this.mono += ms; }
}
