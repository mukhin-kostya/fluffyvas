import { build } from 'esbuild';
import { access, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entries = ['main', 'check-config', 'init-key'].map(name => path.join(root, 'server/src', `${name}.ts`));
for (const entry of entries) await access(entry);
const outdir = path.join(root, 'server/dist');
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });
await build({ entryPoints: entries, outdir, bundle: true, format: 'esm', platform: 'node',
  target: 'node26', external: ['ws'], sourcemap: false, logLevel: 'silent' });
process.stdout.write('SERVER_BUILD_OK\n');
