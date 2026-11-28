import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildExtension, root } from './build.mjs';

const outdir = path.join(root, '.test-build/extension');
await buildExtension(outdir);
await mkdir(path.join(outdir, 'harness'), { recursive: true });
await build({ absWorkingDir: root, entryPoints: ['tests/fixtures/native-harness.ts'],
  outfile: path.join(outdir, 'harness/main.js'), bundle: true, format: 'esm',
  platform: 'browser', target: 'chrome133', logLevel: 'warning' });
await writeFile(path.join(outdir, 'harness/index.html'),
  '<!doctype html><meta charset="utf-8"><title>Native API test harness</title><script type="module" src="main.js"></script>');
process.stdout.write('Built private test extension; production excludes the harness\n');
