import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,readFile,lstat,rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';
import { X509Certificate } from 'node:crypto';
import { createTlsServer, reloadTls } from '../../server/src/tls.js';
import { serviceFiles } from '../fixtures/service.js';
import { request } from 'node:https';
test('key initialization writes private random authority once and never overwrites it',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'fv-key-'));try{
 const script=path.join(dir,'init.mjs');await build({entryPoints:['server/src/init-key.ts'],outfile:script,bundle:true,format:'esm',platform:'node',logLevel:'silent'});
 const key=path.join(dir,'grant.key'),first=spawnSync(process.execPath,[script,'--file',key],{stdio:'pipe'});assert.equal(first.status,0);assert.equal(first.stdout.toString(),'KEY_CREATED\n');
 const before=await readFile(key);assert.equal(before.length,32);assert.equal((await lstat(key)).mode&0o777,0o600);
 const second=spawnSync(process.execPath,[script,'--file',key],{stdio:'pipe'});assert.equal(second.status,1);assert.equal(second.stderr.toString(),'KEY_CREATION_FAILED\n');assert.equal(before.equals(await readFile(key)),true);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('a second process cannot acquire the lifetime Linux writer lock', {skip:process.platform!=='linux'},async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'fv-lock-'));try{
 const result=spawnSync('flock',['-n',path.join(dir,'lock'),'flock','-n',path.join(dir,'lock'),'true'],{stdio:'pipe'});assert.equal(result.status,1);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('production TLS reload cannot read an app-replaceable certificate path',async()=>{
 const {serviceFiles}=await import('../fixtures/service.js'),files=await serviceFiles();try{const {readTls}=await import('../../server/src/tls.js');assert.throws(()=>readTls({origin:'https://support.fluffyvas.dev',certificateFile:files.cert,privateKeyFile:files.key,stateDirectory:files.state,grantKeyFile:files.grant,allowedExtensionIds:new Set(['a'.repeat(32)]),protectedTls:true}));}finally{await files.cleanup();}
});

test('TLS renewal rejects matching wrong-host, expired and not-yet-valid pairs while retaining a usable context', async () => {
 const files = await serviceFiles();
 const config = {origin: 'https://localhost', certificateFile: files.cert, privateKeyFile: files.key, stateDirectory: files.state, grantKeyFile: files.grant, allowedExtensionIds: new Set(['a'.repeat(32)])};
 const server = createTlsServer(config);
 try {
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const certificate = new X509Certificate(files.tls.cert);
  assert.equal(reloadTls(server, {...config, origin: 'https://wrong.invalid'}), false);
  assert.equal(reloadTls(server, config, Date.parse(certificate.validTo) + 1), false);
  assert.equal(reloadTls(server, config, Date.parse(certificate.validFrom) - 1), false);
  assert.equal(reloadTls(server, config), true);
  const address = server.address(); assert.ok(address && typeof address !== 'string');
  const status = await new Promise<number>((resolve, reject) => {
   const req = request(`https://127.0.0.1:${address.port}`, {ca: files.tls.cert, agent: false}, response => { response.resume(); resolve(response.statusCode!); });
   req.once('error', reject); req.end();
  });
  assert.equal(status, 404);
 } finally { await new Promise<void>(resolve => server.close(() => resolve())); await files.cleanup(); }
});
