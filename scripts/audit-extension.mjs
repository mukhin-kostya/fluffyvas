import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
const root = path.resolve('dist/extension'), discovery = 'stun:stun.cloudflare.com:3478';
const manifest = JSON.parse(await readFile(path.join(root, 'manifest.json'), 'utf8'));
assert.deepEqual(manifest.permissions, ['offscreen', 'storage', 'scripting']);
assert.deepEqual(manifest.optional_host_permissions, ['http://*/*', 'https://*/*']);
assert.equal(manifest.content_security_policy.extension_pages, "script-src 'self'; object-src 'none'; connect-src 'none'; base-uri 'none'");
assert.deepEqual(manifest.web_accessible_resources, [{ resources: ['overlay/index.html', 'overlay/main.js', 'overlay/main.css'], matches: ['http://*/*', 'https://*/*'], use_dynamic_url: false }]);
assert.equal(manifest.externally_connectable, undefined);
const packageJson = JSON.parse(await readFile('package.json', 'utf8'));
assert.deepEqual(Object.keys(packageJson.dependencies), ['@noble/hashes']);
const endpoints = new Set(); let jsBytes = 0, assets = 0;
async function audit(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { await audit(file); continue; }
    assert.doesNotMatch(file, /(?:harness|fixture|\.map$|\.test\.)/i);
    const text = await readFile(file, 'utf8'); assets++;
    if (/\.(?:js|css|html)$/.test(file)) {
      assert.doesNotMatch(text, /__fluffyvasTest|fluffyvas-test-|\.test-build|native-harness/);
      assert.doesNotMatch(text, /\b(?:fetch|eval)\s*\(|\bnew\s+(?:WebSocket|XMLHttpRequest|Function|Worker)\s*\(|\bimportScripts\s*\(/);
      assert.doesNotMatch(text, /\bconsole\s*\.|react-dom|react\/jsx-runtime|\bgetUserMedia\s*\(|\bnode:/);
      assert.doesNotMatch(text, /(?:src|href)\s*=\s*["'](?:https?:|\/\/)|@import\s|url\(\s*["']?https?:/i);
    }
    if (file.endsWith('.js')) {
      jsBytes += Buffer.byteLength(text);
      for (const match of text.matchAll(/\b(?:stun|stuns|turn|turns):[A-Za-z0-9._:/-]+/g)) endpoints.add(match[0]);
    }
  }
}
await audit(root); assert.deepEqual([...endpoints], [discovery]);
process.stdout.write(`Production policy audit passed: ${assets} local assets, ${jsBytes} JavaScript bytes, one fixed STUN endpoint, no application fetch/WebSocket/relay/remote code/test bridge\n`);
