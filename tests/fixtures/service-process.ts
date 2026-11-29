import { fork } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { serviceFiles } from './service.js';
import { requireValue, object, literal, maximum, bool } from '../../shared/primitives.js';
type Command = 'drop-creator' | 'drop-partner' | 'cut-patch' | 'cut-opened' | 'summary';
export async function serviceProcess(ids: ReadonlySet<string>) {
    const files = await serviceFiles(), entry = path.resolve('.test-observations/process/service.mjs');
    await mkdir(path.dirname(entry), { recursive: true });
    // This private child binds plain loopback only. Production packaging excludes it.
    await build({ entryPoints: ['tests/fixtures/service-child.ts'], outfile: entry, bundle: true, packages: 'external', format: 'esm', platform: 'node', target: 'node26', logLevel: 'silent' });
    let child: ChildProcess | null = null, requesting = false;
    const exited = (process: ChildProcess) => process.exitCode !== null || process.signalCode !== null;
    async function start() {
        requireValue(child === null || exited(child));
        child = fork(entry, [], { execPath: process.execPath, env: { FV_TEST_STATE: files.state, FV_TEST_KEY: files.grant, FV_TEST_IDS: [...ids].join(',') }, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
        const processChild = child;
        await new Promise<void>((resolve, reject) => { const timer = setTimeout(() => { processChild.kill('SIGKILL'); reject(new Error('FIXTURE_START_TIMEOUT')); }, 5000); processChild.once('message', value => { clearTimeout(timer); try {
            object({ ready: literal(true) })(value);
            resolve();
        }
        catch {
            reject(new Error('FIXTURE_START_FAILED'));
        } }); processChild.once('exit', () => { clearTimeout(timer); reject(new Error('FIXTURE_START_FAILED')); }); });
    }
    async function command(type: Command): Promise<unknown> {
        requireValue(child && !exited(child) && !requesting);
        requesting = true;
        const processChild = child;
        try {
            return await new Promise((resolve, reject) => { const timer = setTimeout(() => { processChild.removeListener('message', message); reject(new Error('FIXTURE_CONTROL_TIMEOUT')); }, 5000); const message = (value: unknown) => { clearTimeout(timer); resolve(value); }; processChild.once('message', message); processChild.send({ type }, error => { if (error) {
                clearTimeout(timer);
                reject(new Error('FIXTURE_CONTROL_FAILED'));
            } }); });
        }
        finally {
            requesting = false;
        }
    }
    async function kill() { const c = child; if (!c || exited(c))
        return; await new Promise<void>(resolve => { c.once('exit', () => resolve()); c.kill('SIGKILL'); }); }
    await start();
    return { command, async summary() { return object({ ok: literal(true), rooms: maximum(8), revision: maximum(Number.MAX_SAFE_INTEGER), confirmed: maximum(Number.MAX_SAFE_INTEGER), creatorCounter: maximum(Number.MAX_SAFE_INTEGER), partnerCounter: maximum(Number.MAX_SAFE_INTEGER), creatorAttempt: maximum(Number.MAX_SAFE_INTEGER), partnerAttempt: maximum(Number.MAX_SAFE_INTEGER), ready: bool })(await command('summary')); }, start, kill, async waitCrash() { const c = child; requireValue(c); if (exited(c))
            return; await new Promise<void>((resolve, reject) => { const timer = setTimeout(() => reject(new Error('FIXTURE_CRASH_TIMEOUT')), 5000); c.once('exit', () => { clearTimeout(timer); resolve(); }); }); }, async close() { await kill(); await files.cleanup(); } };
}
