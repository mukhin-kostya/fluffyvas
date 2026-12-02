import { hashInvitation } from '../../shared/invitation.js';
import { randomInvitation } from '../../server/src/grants.js';
import { test,expect } from '@playwright/test';
import { tlsRoomService } from '../fixtures/tls-room-service.js';
import { randomId,randomToken,tokenHash } from '../../server/src/grants.js';
import { operationHash } from '../../shared/canonical.js';
test('real WSS acceptance stays pending until both apply; semantic repeats do not draw again while locked',async()=>{
 const f=await tlsRoomService();try{
  const owner={requestId:randomId(),installationId:randomId(),memberId:randomId(),token:randomToken(),secret:randomInvitation()},guest={requestId:randomId(),installationId:randomId(),memberId:randomId(),token:randomToken()};
  const preparer=await f.connect(null),prepared=await preparer.request('create.prepare',{requestId:owner.requestId,installationId:owner.installationId,memberId:owner.memberId,ownerTokenHash:tokenHash(owner.token),invitationHash:hashInvitation(owner.secret)});if(prepared.type!=='create.prepared')throw new Error('FIXTURE_PREPARE_FAILED');const {grant}=prepared.payload;
  const a=await f.connect(grant.roomId);await a.request('create.commit',{grant,memberToken:owner.token,connectionAttempt:1});await a.activate();
  const b=await f.connect(grant.roomId);await b.request('room.join',{requestId:guest.requestId,installationId:guest.installationId,memberId:guest.memberId,memberToken:guest.token,invitationSecret:owner.secret,connectionAttempt:1});await b.activate();await Promise.all([a.waitReady(),b.waitReady()]).catch(()=>{});expect([a.ready,b.ready,a.lastError,b.lastError,f.store.getRoom(grant.roomId)?.phase]).toEqual([true,true,null,null,'established']);
  b.pauseApplied=true;
  const op={counter:1,operationId:randomId(),cells:[[0,2]] as [number,number][],operationDigest:''};op.operationDigest=operationHash(grant.roomId,owner.memberId,op.counter,op.operationId,op.cells);
  const result=await a.request('draw.propose',op);expect(result.type).toBe('canvas.accepted');if(result.type!=='canvas.accepted')throw new Error('FIXTURE_DRAW_FAILED');expect(result.payload.shared).toBe(false);
  await expect.poll(()=>b.view?.head.revision).toBe(1);expect(f.store.getRoom(grant.roomId)?.confirmed.revision).toBe(0);
  const repeated=await a.request('draw.propose',op);expect(repeated.type).toBe('canvas.accepted');expect(f.store.getRoom(grant.roomId)?.head.revision).toBe(1);
  b.flushApplied();await expect.poll(()=>f.store.getRoom(grant.roomId)?.confirmed.revision).toBe(1);b.close();await expect.poll(()=>a.ready).toBe(false);
  const retained=await a.request('draw.propose',op);expect(retained.type).toBe('canvas.accepted');if(retained.type==='canvas.accepted')expect(retained.payload.shared).toBe(true);expect(f.store.getRoom(grant.roomId)?.head.revision).toBe(1);
 }finally{await f.close();}
});
