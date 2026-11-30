import assert from 'node:assert/strict';
import { readFile,readdir } from 'node:fs/promises';
import path from 'node:path';
import { serviceEndpoint } from './service-origin.mjs';
await import('./check-build.mjs');
const root=path.resolve(process.env.FV_AUDIT_DIRECTORY ?? 'dist/extension'),endpoint=serviceEndpoint(process.env.SERVICE_ORIGIN);
let assets=0,bytes=0,sockets=0;
async function inspect(dir){for(const e of await readdir(dir,{withFileTypes:true})){const file=path.join(dir,e.name);if(e.isDirectory()){await inspect(file);continue;}const text=await readFile(file,'utf8');assets++;
 if(/\.(js|css|html)$/.test(file)){
 assert.doesNotMatch(text,/__fluffyvasTest|__fvPopupTest|__fvRoomTest|fluffyvas-test-|\.test-build|\bconsole\s*\.|\bdebugger\b|RTCPeerConnection|RTCCertificate|RTCDataChannel|FV1:|\b(?:stun|stuns|turn|turns):|\bws:\/\//i);
 assert.doesNotMatch(text,/\b(?:fetch|eval)\s*\(|\bnew\s+(?:XMLHttpRequest|Function|Worker)\s*\(|\bimportScripts\s*\(|react-dom|react\/jsx-runtime|\bgetUserMedia\s*\(|\bnode:/);
 assert.doesNotMatch(text,/(?:src|href)\s*=\s*["'](?:https?:|\/\/)|@import\s|url\(\s*["']?https?:/i);
 }
 if(file.endsWith('.js')){bytes+=Buffer.byteLength(text);sockets+=(text.match(/new WebSocket\(/g)??[]).length;for(const m of text.matchAll(/wss:\/\/[^"'\s]+/g))assert.equal(m[0],endpoint);}
}}
await inspect(root);assert.equal(sockets,1);process.stdout.write(JSON.stringify({policy:'EXTENSION_AUDIT_OK',assets,javascriptBytes:bytes,fixedWssEndpoints:1})+'\n');
