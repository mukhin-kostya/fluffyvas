import { build } from 'esbuild';
import { readdir, mkdir, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const testRoot = path.join(root, 'tests/server');
const entries = (await readdir(testRoot)).filter(name => name.endsWith('.test.ts')).sort();
if (!entries.length) throw new Error('No service tests defined');
const outdir = path.join(root, '.test-run/server');
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });
await build({ entryPoints: entries.map(name => path.join(testRoot, name)), outdir,
  bundle: true, format: 'esm', platform: 'node', target: 'node26', packages: 'external', logLevel: 'silent' });
const child = spawn(process.execPath, ['--test', '--test-reporter=./scripts/safe-node-reporter.mjs', ...entries.map(name => path.join(outdir, name.replace(/\.ts$/, '.js')))],
  { stdio: 'inherit', cwd: root });
child.once('error', () => { process.stderr.write('SERVICE_TEST_PROCESS_FAILED\n'); });
process.exitCode = await new Promise(resolve => child.once('close', code => resolve(code ?? 1)));
