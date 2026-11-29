import { build } from 'esbuild';
import { access, cp, mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const localImportsOnly = { name: 'local-code-only', setup(builder) {
  builder.onResolve({ filter: /^(?:https?:|data:|\/\/)/ }, () => ({ errors: [{ text: 'Remote executable imports are prohibited' }] }));
} };
export async function buildExtension(outdir = path.join(root, 'dist/extension'), testPlugins = [], fixtureEndpoint = null) {
  if (fixtureEndpoint !== null) {
    const endpoint = new URL(fixtureEndpoint);
    if (outdir === path.join(root, 'dist/extension') || !['ws:', 'wss:'].includes(endpoint.protocol) || endpoint.hostname !== '127.0.0.1' || endpoint.pathname !== '/v2/socket' || endpoint.search || endpoint.hash || endpoint.username || endpoint.password) throw new Error('Invalid private service fixture');
  }
  await rm(outdir, { recursive: true, force: true });
  await mkdir(outdir, { recursive: true });
  await build({
    absWorkingDir: root, entryPoints: {
      'background/main': 'src/background/main.ts',
      'offscreen/main': 'src/offscreen/main.ts',
      'popup/main': 'src/popup/main.ts',
      'overlay/main': 'src/overlay/main.ts',
    },
    outdir, bundle: true, format: 'esm', platform: 'browser', target: 'chrome133',
    define: { __FV_SERVICE_ENDPOINT__: JSON.stringify(fixtureEndpoint ?? '') },
    sourcemap: false, legalComments: 'none', logLevel: 'warning', plugins: [localImportsOnly, ...testPlugins],
  });
  await build({ absWorkingDir: root, entryPoints: ['src/content/main.ts'],
    outfile: path.join(outdir, 'content/main.js'), bundle: true, format: 'iife',
    platform: 'browser', target: 'chrome133', legalComments: 'none', logLevel: 'warning', plugins: [localImportsOnly] });
  for (const surface of ['popup', 'overlay', 'offscreen']) {
    await cp(path.join(root, 'src', surface, 'index.html'), path.join(outdir, surface, 'index.html'));
  }
  const manifest = JSON.parse(await readFile(path.join(root, 'extension/manifest.json'), 'utf8'));
  if (manifest.manifest_version !== 3) throw new Error('MV3 manifest required');
  if (fixtureEndpoint) manifest.content_security_policy.extension_pages = manifest.content_security_policy.extension_pages.replace(/connect-src[^;]*/, `connect-src ${new URL(fixtureEndpoint).origin}`);
  await import('node:fs/promises').then(fs => fs.writeFile(path.join(outdir, 'manifest.json'), JSON.stringify(manifest, null, 2)));
  await cp(path.join(root, 'extension/THIRD_PARTY_NOTICES.txt'), path.join(outdir, 'THIRD_PARTY_NOTICES.txt'));
  for (const surface of ['popup', 'overlay', 'offscreen']) {
    const html = await readFile(path.join(outdir, surface, 'index.html'), 'utf8');
    for (const match of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
      const asset = match[1];
      if (/^(?:[a-z]+:|\/\/)/i.test(asset)) throw new Error('Remote entry asset is prohibited');
      const resolved = path.resolve(outdir, surface, asset);
      if (!resolved.startsWith(outdir + path.sep)) throw new Error('Entry asset escaped extension root');
      await access(resolved);
    }
  }
  return outdir;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildExtension();
  process.stdout.write('Built dist/extension\n');
}
