import { readFile,readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const expected=['check-config.js','init-key.js','main.js'];assert.deepEqual((await readdir('server/dist')).sort(),expected);
for(const file of expected){const source=await readFile('server/dist/'+file,'utf8');assert.doesNotMatch(source,/tests\/fixtures|FV_TEST_|127\.0\.0\.1:\d|console\.|\bfetch\s*\(|createServer\(\{?\s*\}/);assert.doesNotMatch(source,/sourceMappingURL|RTCPeerConnection|FV1:/);}
process.stdout.write('SERVER_AUDIT_OK\n');
