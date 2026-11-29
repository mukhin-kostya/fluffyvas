import test from 'node:test';
import assert from 'node:assert/strict';
import { reserveOperation,reconcileOperation } from '../../src/background/room-operations.js';
import { blankGrid,applyCells } from '../../shared/grid.js';
import { memberRecord } from '../../src/identity/room-record.js';
import type { MemberRecord } from '../../src/identity/room-record.js';
import type { RoomView } from '../../shared/service-schemas.js';
const id='A'.repeat(22),other='B'.repeat(21)+'A',grid=blankGrid(id);
function member():MemberRecord{return {v:2,roomId:id,memberId:id,installationId:id,role:'creator',memberToken:'A'.repeat(43),lastAttempt:1,lastCounter:0,lastReceipt:null,outstanding:null,safeExpiryWall:1600000,lastSeenWall:1000000,retryRequired:false,invitationSecret:null,invitationExpiresAt:null,head:grid,confirmed:grid};}
function view(m:MemberRecord):RoomView{return {phase:'synchronizing',creatorId:id,partnerId:other,head:m.head,confirmed:m.confirmed,creatorReceipt:m.lastReceipt,partnerReceipt:null,invitationRemainingMs:0,pairingRemainingMs:0,recoveryRemainingMs:600000,retryRequired:false};}
test('durable operation reservation is fenced and cannot allocate a new counter while outcome is uncertain',()=>{
 const m=member();assert.throws(()=>reserveOperation(m,[[0,1]],()=>false));assert.equal(m.outstanding,null);
 const op=reserveOperation(m,[[0,1]],()=>true);assert.equal(op.counter,1);assert.equal(m.lastCounter,0);assert.throws(()=>reserveOperation(m,[[1,2]],()=>true));
 const accepted=applyCells(id,grid,op.cells),snapshot={...view(m),head:accepted,creatorReceipt:{...op,revision:1,hash:accepted.hash}};
 assert.equal(reconcileOperation(m,snapshot,true).discarded,false);assert.equal(m.lastCounter,1);assert.equal(memberRecord(m).outstanding?.acceptedRevision,1);
 assert.throws(()=>reserveOperation(m,[[1,2]],()=>true));
 reconcileOperation(m,{...snapshot,confirmed:accepted,creatorReceipt:{...snapshot.creatorReceipt,cells:null}},false);assert.equal(m.outstanding,null);
 assert.equal(reserveOperation(m,[[1,2]],()=>true).counter,2);
});
test('only a fenced replacement snapshot can prove a submitted candidate was not accepted',()=>{
 const m=member();reserveOperation(m,[[0,1]],()=>true);const snapshot=view(m);
 assert.equal(reconcileOperation(m,snapshot,false).discarded,false);assert.notEqual(m.outstanding,null);
 assert.equal(reconcileOperation(m,snapshot,true).discarded,true);assert.equal(m.outstanding,null);assert.equal(m.lastCounter,0);
});
