import { hashInvitation } from '../../shared/invitation.js';
import { randomInvitation } from '../../server/src/grants.js';
import { test,expect } from '@playwright/test';
import { Store } from '../../server/src/store.js';
import { Grants,randomId,randomToken,tokenHash } from '../../server/src/grants.js';
import { RoomService } from '../../server/src/room.js';
import { createServiceListener } from '../../server/src/main.js';
import { serviceFiles } from '../fixtures/service.js';
import { ProtocolClient } from '../fixtures/protocol-client.js';
import { build } from 'esbuild';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { mkdir,writeFile } from 'node:fs/promises';
async function fixture(){
 const files=await serviceFiles(),filename=path.join(files.state,'rooms.sqlite'),store=new Store(filename),grants=new Grants(new Uint8Array(32).fill(9)),service=new RoomService(store,grants),extensionId='a'.repeat(32);
 const {server,endpoint}=createServiceListener({origin:'https://support.fluffyvas.dev',certificateFile:files.cert,privateKeyFile:files.key,stateDirectory:files.state,grantKeyFile:files.grant,allowedExtensionIds:new Set([extensionId])},service);
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));const address=server.address();if(!address||typeof address==='string')throw new Error('FIXTURE_BIND_FAILED');
 const clients:ProtocolClient[]=[];let stopped=false;
 return {store,filename,async connect(roomId:string|null){const c=await ProtocolClient.connect(`wss://127.0.0.1:${address.port}/v2/socket`,{ca:files.tls.cert,origin:`chrome-extension://${extensionId}`},roomId);clients.push(c);return c;},async stop(){if(stopped)return;stopped=true;for(const c of clients)c.close();service.close();endpoint.close();await new Promise<void>(resolve=>server.close(()=>resolve()));store.close();grants.close();},async cleanup(){await files.cleanup();}};
}
const actor=()=>({requestId:randomId(),installationId:randomId(),memberId:randomId(),memberToken:randomToken(),secret:randomInvitation()});
async function create(f:Awaited<ReturnType<typeof fixture>>){const owner=actor(),prepare=await f.connect(null),p=await prepare.request('create.prepare',{requestId:owner.requestId,installationId:owner.installationId,memberId:owner.memberId,ownerTokenHash:tokenHash(owner.memberToken),invitationHash:hashInvitation(owner.secret)});if(p.type!=='create.prepared')throw new Error('FIXTURE_PREPARE_FAILED');const client=await f.connect(p.payload.grant.roomId);await client.request('create.commit',{grant:p.payload.grant,memberToken:owner.memberToken,connectionAttempt:1});await client.activate();return {owner,client,roomId:p.payload.grant.roomId};}
test('actual elapsed invitation expiry and offline recovery cleanup on cold process startup',async()=>{
 test.setTimeout(650000);const active=await fixture(),offline=await fixture(),started=Date.now();let deadline=0;
 try{
  const waiting=await create(active),pair=await create(offline),guest=actor(),partner=await offline.connect(pair.roomId);
  await partner.request('room.join',{requestId:guest.requestId,installationId:guest.installationId,memberId:guest.memberId,memberToken:guest.memberToken,invitationSecret:pair.owner.secret,connectionAttempt:1});await partner.activate();await Promise.all([pair.client.waitReady(),partner.waitReady()]);
  deadline=Math.max(active.store.getRoom(waiting.roomId)!.invitationExpiresAt,offline.store.getRoom(pair.roomId)!.recoveryUntil!);await offline.stop();
  while(Date.now()<=deadline+1200)await new Promise(resolve=>setTimeout(resolve,Math.min(1000,deadline+1201-Date.now())));
  expect(active.store.getRoom(waiting.roomId)===null).toBe(true);
  await mkdir('.test-observations/retention',{recursive:true});const entry=path.resolve('.test-observations/retention/cold-start.mjs');
  await build({entryPoints:['tests/fixtures/purge-child.ts'],outfile:entry,bundle:true,packages:'external',format:'esm',platform:'node',target:'node26',logLevel:'silent'});
  const child=await promisify(execFile)(process.execPath,[entry,offline.filename],{timeout:10000,maxBuffer:1024});expect(child.stdout).toBe('PURGED\n');
  const observed={kind:'actual-elapsed-local-retention',elapsedMs:Date.now()-started,waitedThroughOriginalDeadlines:true,activeInvitationPurged:true,offlineRecoveryPurgedBeforeServing:true,publicHost:false};
  await writeFile('.test-observations/retention/result.json',JSON.stringify(observed,null,2)+'\n');
 }finally{await active.stop();await offline.stop();await active.cleanup();await offline.cleanup();}
});
