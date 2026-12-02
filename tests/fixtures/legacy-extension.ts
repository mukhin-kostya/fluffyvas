import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
const exec = promisify(execFile);
export async function legacyExtension() {
  const root = process.cwd();
  const provenance = JSON.parse(await readFile(path.join(root, 'tests/fixtures/legacy-extension.json'), 'utf8')) as { revision: string; tree: string };
  if (!/^[a-f0-9]{40}$/.test(provenance.revision) || !/^[a-f0-9]{40}$/.test(provenance.tree)) throw new Error('LEGACY_PROVENANCE_INVALID');
  let tree: string;
  try { tree = (await exec('git', ['rev-parse', `${provenance.revision}^{tree}`], { cwd: root })).stdout.trim(); }
  catch { throw new Error('LEGACY_SOURCE_UNAVAILABLE'); }
  if (tree !== provenance.tree) throw new Error('LEGACY_TREE_CHANGED');
  const directory = await mkdtemp(path.join(tmpdir(), 'fluffyvas-legacy-'));
  try {
    const archive = path.join(directory, 'source.tar');
    await exec('git', ['archive', '--format=tar', `--output=${archive}`, provenance.revision], { cwd: root });
    await exec('tar', ['-xf', archive, '-C', directory]);
    await symlink(path.join(root, 'node_modules'), path.join(directory, 'node_modules'), 'dir');
    await exec(process.execPath, ['scripts/build.mjs'], { cwd: directory });
    // Test a same-identity upgrade: only fixture packaging adopts the current public key.
    // The verified archived source remains unchanged. This does not migrate an unkeyed install.
    const manifestFile = path.join(directory, 'dist/extension/manifest.json');
    const manifest = JSON.parse(await readFile(manifestFile, 'utf8')) as Record<string, unknown>;
    const current = JSON.parse(await readFile(path.join(root, 'extension/manifest.json'), 'utf8')) as { key: string };
    manifest.key = current.key;
    await writeFile(manifestFile, JSON.stringify(manifest));
    return { directory, extension: path.join(directory, 'dist/extension'),
      cleanup: () => rm(directory, { recursive: true, force: true }) };
  } catch { await rm(directory, { recursive: true, force: true }); throw new Error('LEGACY_BUILD_FAILED'); }
}
