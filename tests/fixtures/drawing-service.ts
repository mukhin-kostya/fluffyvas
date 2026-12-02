import { hashInvitation } from '../../shared/invitation.js';
import { randomInvitation } from '../../server/src/grants.js';
import { mkdtemp,rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { Store } from '../../server/src/store.js';
import { Grants,randomId,randomToken,tokenHash } from '../../server/src/grants.js';
import { Admission } from '../../server/src/admission.js';
import { Drawing } from '../../server/src/drawing.js';
import { operationHash } from '../../shared/canonical.js';
import type { Cells } from '../../shared/primitives.js';
export async function drawingFixture(){
 const directory=await mkdtemp(path.join(tmpdir(),'fluffyvas-drawing-')),filename=path.join(directory,'state.sqlite'),store=new Store(filename),grants=new Grants(new Uint8Array(32).fill(4)),admission=new Admission(store,grants),token=randomToken(),secret=randomInvitation();
 const g=admission.prepare({requestId:randomId(),installationId:randomId(),memberId:randomId(),ownerTokenHash:tokenHash(token),invitationHash:hashInvitation(secret)});
 admission.commit(g.roomId,{grant:g,memberToken:token,connectionAttempt:1});const guestToken=randomToken(),guest=admission.join(g.roomId,{requestId:randomId(),installationId:randomId(),memberId:randomId(),memberToken:guestToken,invitationSecret:secret,connectionAttempt:1});
 store.transaction(()=>{const r=store.getRoom(g.roomId)!;r.phase='established';r.joinDeadline=null;r.lastMutualAt=Date.now();r.recoveryUntil=r.lastMutualAt+600000;r.lastSeenWall=r.lastMutualAt;store.putRoom(r);});
 const drawing=new Drawing(store,grants);let closed=false;
 const op=(memberId:string,counter:number,cells:Cells)=>{const operationId=randomId();return {counter,operationId,cells,operationDigest:operationHash(g.roomId,memberId,counter,operationId,cells)};};
 return {store,grants,drawing,roomId:g.roomId,owner:g.memberId,guest:guest.member.memberId,op,filename,creatorToken:token,guestToken,creationGrant:g,admission,closeStore(){store.close();closed=true;},async close(){if(!closed)store.close();grants.close();await rm(directory,{recursive:true,force:true});}};
}
