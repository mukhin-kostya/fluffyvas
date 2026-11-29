import { build } from 'esbuild';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { buildExtension, root } from './build.mjs';

const outdir = path.join(root, '.test-build/extension');
await buildExtension(outdir, [{ name: 'private-native-host-fixture', setup(builder) {
  builder.onLoad({ filter: /\/src\/overlay\/bootstrap\.ts$/ }, async args => ({
    contents: (await readFile(args.path, 'utf8')) + '\n' + await readFile(path.join(root, 'tests/fixtures/overlay-probe.txt'), 'utf8'),
    loader: 'ts', resolveDir: path.join(root, 'src/overlay'),
  }));
  builder.onLoad({ filter: /\/src\/offscreen\/rtc-factory\.ts$/ }, async () => ({
    contents: await readFile(path.join(root, 'tests/fixtures/native-rtc-factory.ts'), 'utf8'),
    loader: 'ts', resolveDir: path.join(root, 'tests/fixtures'),
  }));
} }], process.env.FV_TEST_ENDPOINT ?? 'ws://127.0.0.1:8787/v2/socket');
await mkdir(path.join(outdir, 'harness'), { recursive: true });
await build({ absWorkingDir: root, entryPoints: ['tests/fixtures/native-harness.ts'],
  outfile: path.join(outdir, 'harness/main.js'), bundle: true, format: 'esm',
  platform: 'browser', target: 'chrome133', logLevel: 'warning' });
await writeFile(path.join(outdir, 'harness/index.html'),
  '<!doctype html><meta charset="utf-8"><title>Native API test harness</title><script type="module" src="main.js"></script>');
process.stdout.write('Built private test extension; production excludes the harness\n');

await build({ absWorkingDir: root, entryPoints: ['tests/fixtures/room-harness.ts'],
  outfile: path.join(outdir, 'harness/room.js'), bundle: true, format: 'esm',
  platform: 'browser', target: 'chrome133', logLevel: 'warning' });
await writeFile(path.join(outdir, 'harness/room.html'),
  '<!doctype html><meta charset="utf-8"><title>Room migration fixture</title><script type="module" src="room.js"></script>');
