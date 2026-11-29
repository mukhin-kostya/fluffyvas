import test from 'node:test';
import assert from 'node:assert/strict';
import { Endpoint } from '../../server/src/socket.js';
import { createTlsServer } from '../../server/src/tls.js';
import { serviceFiles } from '../fixtures/service.js';
import { fixtureSocket } from '../fixtures/service-client.js';
import type { WebSocket } from 'ws';
const id='A'.repeat(22),extensionId='a'.repeat(32);
for(const authenticated of [false,true])test(`transport caps ${authenticated?'32 selected':'16 unauthenticated'} ordinary sockets independently from eight controls`,async()=>{
 const files=await serviceFiles(),server=createTlsServer({origin:'https://support.fluffyvas.dev',certificateFile:files.cert,privateKeyFile:files.key,stateDirectory:files.state,grantKeyFile:files.grant,allowedExtensionIds:new Set([extensionId])});
 let now=0,bound=0;const endpoint=new Endpoint(server,new Set([extensionId]),{frame(peer){peer.bind(id,1);bound++;},closed(){},failed(){}},()=>now),sockets:WebSocket[]=[];
 try{
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));const address=server.address();if(!address||typeof address==='string')throw new Error('FIXTURE_BIND_FAILED');
  const url=`wss://127.0.0.1:${address.port}/v2/socket`,options={ca:files.tls.cert,origin:`chrome-extension://${extensionId}`};
  async function open(control=false){now+=1000;const socket=await fixtureSocket(url,options,control);sockets.push(socket);return socket;}
  const count=authenticated?32:16;
  for(let i=0;i<count;i++){const socket=await open();if(authenticated){socket.send(JSON.stringify({v:2,type:'room.resume',roomId:id,connectionId:null,messageNo:1,replyTo:null,payload:{memberId:id,memberToken:'A'.repeat(43),connectionAttempt:1,retryConsent:false}}));const end=performance.now()+1000;while(bound<=i){if(performance.now()>end)throw new Error('FIXTURE_AUTH_FAILED');await new Promise(r=>setTimeout(r,1));}}}
  await assert.rejects(open());for(let i=0;i<8;i++)await open(true);await assert.rejects(open(true));
 }finally{for(const socket of sockets)socket.terminate();endpoint.close();await new Promise<void>(resolve=>server.close(()=>resolve()));await files.cleanup();}
});

test('eight live room reservations reject a ninth without eviction or file growth beyond the storage cap',async()=>{
 const {Store}=await import('../../server/src/store.js'),{Grants,randomId,randomToken,tokenHash}=await import('../../server/src/grants.js'),{Admission}=await import('../../server/src/admission.js'),path=await import('node:path'),{stat}=await import('node:fs/promises');
 const files=await serviceFiles(),filename=path.join(files.state,'rooms.sqlite'),store=new Store(filename),grants=new Grants(new Uint8Array(32).fill(5)),admission=new Admission(store,grants),cpu=process.cpuUsage();
 const intent=()=>{const token=randomToken();return {token,request:{requestId:randomId(),installationId:randomId(),memberId:randomId(),ownerTokenHash:tokenHash(token),invitationHash:tokenHash(randomToken())}};};
 try{for(let i=0;i<8;i++){const owner=intent(),grant=admission.prepare(owner.request);admission.commit(grant.roomId,{grant,memberToken:owner.token,connectionAttempt:1});}assert.throws(()=>admission.prepare(intent().request),{code:'CAPACITY_REACHED'});assert.equal(store.rooms().length,8);const bytes=(await stat(filename)).size;assert.ok(bytes<=16*1024*1024);const elapsed=process.cpuUsage(cpu);process.stdout.write(JSON.stringify({roomReservationCap:8,roomsPreserved:8,databaseBytes:bytes,processRssBytes:process.memoryUsage().rss,cpuMicroseconds:elapsed.user+elapsed.system})+'\n');}
 finally{store.close();grants.close();await files.cleanup();}
});
