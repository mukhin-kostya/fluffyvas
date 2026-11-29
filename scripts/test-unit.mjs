import { build } from 'esbuild';
import { readdir, mkdir, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';

const testRoot = path.resolve('tests');
async function collect(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const lists = await Promise.all(entries.map(e => e.isDirectory() ? collect(path.join(dir, e.name))
    : Promise.resolve(e.name.endsWith('.test.ts') ? [path.join(dir, e.name)] : [])));
  return lists.flat();
}
let entries;
try { entries = (await Promise.all((process.argv.includes('--integration') ? ['integration'] : ['unit']).map(name => collect(path.join(testRoot, name))))).flat(); } catch (error) {
  if (error.code !== 'ENOENT') throw error;
  entries = [];
}
if (!entries.length) throw new Error('No unit tests defined; a successful empty run is not acceptance');
const outdir = path.resolve('.test-run');
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });
await build({ entryPoints: entries, outbase: testRoot, outdir, bundle: true,
  format: 'esm', platform: 'node', target: 'node26', packages: 'external', logLevel: 'warning' });
const compiled = entries.map(p => path.join(outdir, path.relative(testRoot, p).replace(/\.ts$/, '.js')));
const child = spawn(process.execPath, ['--test', '--test-reporter=./scripts/safe-node-reporter.mjs', ...compiled], { stdio: 'inherit' });
child.on('error', error => { throw error; });
process.exitCode = await new Promise(resolve => child.on('exit', code => resolve(code ?? 1)));
