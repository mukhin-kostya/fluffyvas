import { lstatSync, realpathSync, openSync, readFileSync, closeSync, constants, mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import { X509Certificate } from 'node:crypto';
import { validateConfig } from './config.js';
import { readTls } from './tls.js';
import { Store } from './store.js';
import { requireValue } from '../../shared/primitives.js';
export function protectedDirectory(directory: string, uid: number): void {
    const s = lstatSync(directory);
    requireValue(s.isDirectory() && !s.isSymbolicLink() && s.uid === uid && (s.mode & 0o777) === 0o700);
}
export function readGrantKey(file: string): Buffer {
    protectedDirectory(path.dirname(file), process.getuid!());
    const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
        const s = lstatSync(file);
        requireValue(s.isFile() && !s.isSymbolicLink() && s.uid === process.getuid!() && (s.mode & 0o777) === 0o600 && s.size === 32);
        const key = readFileSync(fd);
        requireValue(key.length === 32);
        return key;
    }
    finally {
        closeSync(fd);
    }
}
export function inspectConfig(env: Record<string, string | undefined>) {
    const config = { ...validateConfig(env), protectedTls: true };
    requireValue(process.platform === 'linux' && process.getuid!() !== 0);
    protectedDirectory(config.stateDirectory, process.getuid!());
    const key = readGrantKey(config.grantKeyFile);
    key.fill(0);
    for (const file of [config.certificateFile, config.privateKeyFile]) {
        const s = lstatSync(file), parent = lstatSync(realpathSync(path.dirname(file)));
        requireValue(s.isFile() && !s.isSymbolicLink() && s.uid === 0 && (s.mode & 0o777) === 0o640);
        requireValue(parent.isDirectory() && !parent.isSymbolicLink() && parent.uid === 0 && (parent.mode & 0o022) === 0);
    }
    const cert = new X509Certificate(readTls(config).cert), now = Date.now();
    requireValue(!!cert.checkHost(new URL(config.origin).hostname) && Date.parse(cert.validFrom) <= now && now < Date.parse(cert.validTo));
    // Verify effective SQLite support without opening or changing the live room file.
    const scratch = mkdtempSync(path.join(config.stateDirectory, '.config-'));
    try {
        const store = new Store(path.join(scratch, 'check.sqlite'));
        store.close();
    }
    finally {
        rmSync(scratch, { recursive: true, force: true });
    }
    return config;
}
