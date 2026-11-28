import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = path.resolve('dist/extension');
const manifest = JSON.parse(await readFile(path.join(root, 'manifest.json'), 'utf8'));
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.minimum_chrome_version, '133');
assert.deepEqual(manifest.permissions, ['offscreen', 'storage', 'scripting']);
assert.deepEqual(manifest.optional_host_permissions, ['http://*/*', 'https://*/*']);
assert.equal(manifest.background.type, 'module');
assert.match(manifest.content_security_policy.extension_pages, /connect-src 'none'/);
assert.match(manifest.content_security_policy.extension_pages, /script-src 'self'/);
for (const p of ['background/main.js', 'offscreen/index.html', 'offscreen/main.js',
  'popup/index.html', 'popup/main.js', 'overlay/index.html', 'overlay/main.js', 'content/main.js', 'THIRD_PARTY_NOTICES.txt']) {
  await access(path.join(root, p));
}
async function inspect(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await inspect(p);
    else {
      assert.ok(!/harness|\.map$|native-harness/.test(p), 'Private test/debug artifact in production');
      if (p.endsWith('.js')) assert.doesNotMatch(await readFile(p, 'utf8'), /fluffyvas-test-native-state|__fluffyvasTest/);
    }
  }
}
await inspect(root);
for (const group of manifest.web_accessible_resources) {
  assert.ok(group.resources.every(p => p.startsWith('overlay/')));
  for (const resource of group.resources) await access(path.join(root, resource));
  assert.ok(!group.resources.some(p => p.includes('offscreen') || p.includes('popup') || p.includes('harness')));
}
process.stdout.write('Production entries, permissions, CSP and private-resource boundaries verified\n');
