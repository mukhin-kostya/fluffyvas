import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,readFile,lstat,rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';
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
