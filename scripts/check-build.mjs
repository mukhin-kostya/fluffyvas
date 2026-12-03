import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash, createPublicKey } from 'node:crypto';
import { serviceEndpoint } from './service-origin.mjs';
const root = path.resolve(process.env.FV_AUDIT_DIRECTORY ?? 'dist/extension');
const manifest = JSON.parse(await readFile(path.join(root, 'manifest.json'), 'utf8'));
const endpoint = serviceEndpoint(process.env.SERVICE_ORIGIN);
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.minimum_chrome_version, '133');
assert.deepEqual(manifest.permissions, ['storage', 'scripting', 'activeTab']);
assert.deepEqual(manifest.optional_host_permissions, ['http://*/*', 'https://*/*']);
assert.equal(manifest.host_permissions, undefined);
const sourceManifest = JSON.parse(await readFile(new URL('../extension/manifest.json', import.meta.url), 'utf8'));
assert.equal(manifest.key, sourceManifest.key, 'Build must preserve the shared public identity key');
const publicKey = Buffer.from(manifest.key, 'base64');
assert.equal(publicKey.toString('base64'), manifest.key);
assert.equal(createPublicKey({ key: publicKey, format: 'der', type: 'spki' }).asymmetricKeyType, 'rsa');
const extensionId = createHash('sha256').update(publicKey).digest('hex').slice(0, 32)
  .replace(/[0-9a-f]/g, digit => String.fromCharCode(97 + parseInt(digit, 16)));
assert.equal(extensionId, 'fmfhofkkagjlibaboiaelkjdjdndkfep', 'Changing the public key creates a different extension');
assert.equal(manifest.background.type, 'module');
assert.deepEqual(manifest.icons, sourceManifest.icons);
assert.deepEqual(manifest.action.default_icon, manifest.icons);
for (const size of [16, 32, 48, 128]) {
  const icon = await readFile(path.join(root, manifest.icons[size]));
  assert.equal(icon.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(icon.readUInt32BE(16), size);
  assert.equal(icon.readUInt32BE(20), size);
}
assert.equal(manifest.content_security_policy.extension_pages, `script-src 'self'; object-src 'none'; connect-src ${new URL(endpoint).origin}; base-uri 'none'`);
for (const file of ['background/main.js','popup/index.html','popup/main.js','overlay/index.html','overlay/main.js','content/main.js','THIRD_PARTY_NOTICES.txt']) await access(path.join(root,file));
async function inspect(dir) { for (const e of await readdir(dir,{withFileTypes:true})) { const file=path.join(dir,e.name); assert.ok(!/offscreen|harness|fixture|\.map$/.test(file));if(e.isDirectory())await inspect(file); } }
await inspect(root);
assert.deepEqual(manifest.web_accessible_resources,[{resources:['overlay/index.html','overlay/main.js','overlay/main.css'],matches:['http://*/*','https://*/*'],use_dynamic_url:false}]);
for (const resource of manifest.web_accessible_resources[0].resources) await access(path.join(root,resource));
process.stdout.write('BUILD_POLICY_OK\n');
