import { hashInvitation } from '../../shared/invitation.js';
import { randomInvitation } from '../../server/src/grants.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn,execFile } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { promisify } from 'node:util';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { createServer } from 'node:net';
import { serviceFiles } from '../fixtures/service.js';
import { ProtocolClient } from '../fixtures/protocol-client.js';
import { randomId,randomToken,tokenHash } from '../../server/src/grants.js';
const exec=promisify(execFile);
// Root changes are restricted to a disposable /run directory on GitHub's hosted Linux runner.
// This never installs a service, changes /etc, binds a public default port or contacts DNS.
test('supported Linux launcher checks protected TLS, holds the real writer lock and preserves membership across restart',{
 skip:process.platform!=='linux'||process.env.GITHUB_ACTIONS!=='true',timeout:30000,
},async()=>{
 const files=await serviceFiles();let stage=0;let tlsDirectory:string|null=null,child:ChildProcess|null=null;const clients:ProtocolClient[]=[];
 async function stop(){const owner=child;child=null;if(!owner||owner.exitCode!==null||owner.signalCode!==null)return;await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>{owner.kill('SIGKILL');reject(new Error('FIXTURE_STOP_TIMEOUT'));},6000);owner.once('exit',code=>{clearTimeout(timer);code===0?resolve():reject(new Error('FIXTURE_STOP_FAILED'));});owner.kill('SIGTERM');});}
 try{
  await exec(process.execPath,['scripts/build-server.mjs']);
  await exec('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',files.key,'-out',files.cert,'-days','1','-subj','/CN=support.fluffyvas.dev','-addext','subjectAltName=DNS:support.fluffyvas.dev,IP:127.0.0.1']);
  tlsDirectory=(await exec('sudo',['-n','mktemp','-d','/run/fluffyvas-fixture-XXXXXXXX'])).stdout.trim();
  assert.match(tlsDirectory,/^\/run\/fluffyvas-fixture-[A-Za-z0-9]+$/);
  const group=String(process.getgid!());
  await exec('sudo',['-n','chown',`root:${group}`,tlsDirectory]);await exec('sudo',['-n','chmod','0750',tlsDirectory]);
  for(const [source,name]of [[files.cert,'cert.pem'],[files.key,'key.pem']])await exec('sudo',['-n','install','-o','root','-g',group,'-m','0640',source!,path.join(tlsDirectory,name!)]);
  const probe=createServer();await new Promise<void>(resolve=>probe.listen(0,'127.0.0.1',resolve));const address=probe.address();assert.ok(address&&typeof address!=='string');const port=address.port;await new Promise<void>(resolve=>probe.close(()=>resolve()));
  const env:Record<string,string>={PATH:path.dirname(process.execPath)+':/usr/bin:/bin',SERVICE_ORIGIN:`https://support.fluffyvas.dev:${port}`,TLS_CERT_FILE:path.join(tlsDirectory,'cert.pem'),TLS_KEY_FILE:path.join(tlsDirectory,'key.pem'),STATE_DIRECTORY:files.state,GRANT_KEY_FILE:files.grant,ALLOWED_EXTENSION_IDS:'a'.repeat(32)};
  stage=1;const check=await exec(process.execPath,['server/dist/check-config.js'],{env});assert.equal(check.stdout,'CONFIG_OK\n');assert.deepEqual(await readdir(files.state),[]);stage=2;
  async function start(){child=spawn('sh',[path.resolve('server/bin/start.sh')],{env,stdio:['ignore','pipe','pipe']});const owner=child;await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('FIXTURE_START_TIMEOUT')),5000);let output='';owner.stdout!.on('data',(chunk:Buffer)=>{output+=chunk.toString();if(output==='SERVICE_READY\n'){clearTimeout(timer);resolve();}});owner.once('exit',()=>{clearTimeout(timer);reject(new Error('FIXTURE_START_FAILED'));});});}
  await start();stage=3;let secondRejected=false;try{await exec('sh',[path.resolve('server/bin/start.sh')],{env});}catch(error){secondRejected=(error as {code?:number}).code===1;}assert.equal(secondRejected,true);stage=4;
  const options={ca:await (await import('node:fs/promises')).readFile(files.cert),origin:`chrome-extension://${'a'.repeat(32)}`},url=`wss://127.0.0.1:${port}/v2/socket`;
  async function connect(roomId:string|null,control=false){const client=await ProtocolClient.connect(url,options,roomId,control);clients.push(client);return client;}
  const memberId=randomId(),memberToken=randomToken(),invitationSecret=randomInvitation(),prepared=await (await connect(null)).request('create.prepare',{requestId:randomId(),installationId:randomId(),memberId,ownerTokenHash:tokenHash(memberToken),invitationHash:hashInvitation(invitationSecret)});assert.equal(prepared.type,'create.prepared');if(prepared.type!=='create.prepared')throw new Error('FIXTURE_PREPARE_FAILED');const grant=prepared.payload.grant;
  const creator=await connect(grant.roomId);await creator.request('create.commit',{grant,memberToken,connectionAttempt:1});const originalRemaining=creator.view!.invitationRemainingMs;stage=5;
  await stop();env.LOCAL_TLS_PORT=String(port);env.SERVICE_ORIGIN='https://support.fluffyvas.dev';await start();const binding=(await exec('ss',['-ltnH',`sport = :${port}`])).stdout;assert.ok(binding.includes(`127.0.0.1:${port}`)&&!binding.includes(`0.0.0.0:${port}`));stage=6;const resume=await connect(grant.roomId);await resume.request('room.resume',{memberId,memberToken,connectionAttempt:2,retryConsent:true});assert.equal(resume.ready,false);assert.ok(resume.view!.invitationRemainingMs<=originalRemaining);assert.equal(resume.view!.head.revision,0);stage=7;
  const fresh=await (await connect(null)).request('create.prepare',{requestId:randomId(),installationId:randomId(),memberId:randomId(),ownerTokenHash:tokenHash(randomToken()),invitationHash:tokenHash(randomToken())});assert.equal(fresh.type,'create.prepared');if(fresh.type==='create.prepared')assert.notEqual(fresh.payload.grant.generation,grant.generation);stage=8;
  const stale=await connect(grant.roomId);await assert.rejects(stale.request('create.commit',{grant,memberToken,connectionAttempt:3}),{code:'ATTEMPT_SUPERSEDED'});stage=9;
  // Replace protected fixture files with a matching pair for another hostname.
  // SIGHUP must reject it while new clients still trust the original context.
  async function publishCertificate(host:string) {
   await exec('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',files.key,'-out',files.cert,'-days','1','-subj',`/CN=${host}`,'-addext',`subjectAltName=DNS:${host},IP:127.0.0.1`]);
   for(const [source,name]of [[files.cert,'cert.pem'],[files.key,'key.pem']])await exec('sudo',['-n','install','-o','root','-g',group,'-m','0640',source!,path.join(tlsDirectory!,name!)]);
  }
  await publishCertificate('wrong.invalid');
  await new Promise<void>((resolve,reject)=>{
   const timer=setTimeout(()=>reject(new Error('FIXTURE_RELOAD_TIMEOUT')),2000);
   const listener=(chunk:Buffer)=>{if(chunk.toString().includes('TLS_RELOAD_FAILED')){clearTimeout(timer);child!.stderr!.off('data',listener);resolve();}};
   child!.stderr!.on('data',listener);child!.kill('SIGHUP');
  });
  const retained=await connect(null);retained.close();
  await publishCertificate('support.fluffyvas.dev');
  options.ca=await (await import('node:fs/promises')).readFile(files.cert);
  child!.kill('SIGHUP');
  const until=performance.now()+3000;let rotated=false;
  while(!rotated&&performance.now()<until){try{const probe=await connect(null);probe.close();rotated=true;}catch{await new Promise(r=>setTimeout(r,25));}}
  assert.equal(rotated,true);
  process.stdout.write(JSON.stringify({linuxTlsRenewalChecks:3})+'\n');
  const control=await connect(grant.roomId,true);assert.equal((await control.request('room.end',{requestId:randomId(),memberId,memberToken,creationGrant:grant})).type,'room.ended');await stop();stage=10;process.stdout.write(JSON.stringify({linuxLauncherStages:stage})+'\n');
 }catch{process.stdout.write(JSON.stringify({linuxLauncherFailedStage:stage})+'\n');throw new Error('LINUX_LAUNCHER_CHECK_FAILED');}finally{for(const client of clients)client.close();await stop();if(tlsDirectory&&/^\/run\/fluffyvas-fixture-[A-Za-z0-9]+$/.test(tlsDirectory))await exec('sudo',['-n','rm','-rf','--',tlsDirectory]);await files.cleanup();}
});
