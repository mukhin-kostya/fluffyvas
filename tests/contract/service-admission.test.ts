import { hashInvitation } from '../../shared/invitation.js';
import { randomInvitation } from '../../server/src/grants.js';
import { test,expect } from '@playwright/test';
import { tlsRoomService as fixture } from '../fixtures/tls-room-service.js';
import { randomId,randomToken,tokenHash } from '../../server/src/grants.js';
function actor() { return { memberId: randomId(), installationId: randomId(), requestId: randomId(), memberToken: randomToken(), invitationSecret: randomInvitation() }; }
test('two independently authenticated members synchronize before paired WSS readiness; Leave revokes both', async () => {
    const f = await fixture();
    try {
        const owner = actor(), guest = actor();
        const preparer = await f.connect(null);
        const prepared = await preparer.request('create.prepare', { requestId: owner.requestId, installationId: owner.installationId, memberId: owner.memberId, ownerTokenHash: tokenHash(owner.memberToken), invitationHash: hashInvitation(owner.invitationSecret) });
        expect(prepared.type).toBe('create.prepared');
        if (prepared.type !== 'create.prepared')
            throw new Error('FIXTURE_PREPARE_FAILED');
        const grant = prepared.payload.grant;
        const first = await f.connect(grant.roomId);
        await first.request('create.commit', { grant, memberToken: owner.memberToken, connectionAttempt: 1 });
        await first.activate();
        expect(first.ready).toBe(false);
        const second = await f.connect(grant.roomId);
        await second.request('room.join', { requestId: guest.requestId, installationId: guest.installationId, memberId: guest.memberId, memberToken: guest.memberToken, invitationSecret: owner.invitationSecret, connectionAttempt: 1 });
        await second.activate();
        await Promise.all([first.waitReady(), second.waitReady()]);
        expect(first.ready && second.ready).toBe(true);
        expect(first.view?.head.hash === second.view?.head.hash).toBe(true);
        expect(f.store.getRoom(grant.roomId)?.phase).toBe('established');
        const until = f.store.getRoom(grant.roomId)!.recoveryUntil!;
        expect(until > Date.now()).toBe(true);
        const control = await f.connect(grant.roomId, true);
        const ended = await control.request('room.end', { requestId: randomId(), memberId: guest.memberId, memberToken: guest.memberToken, creationGrant: null });
        expect(ended.type).toBe('room.ended');
        await expect.poll(() => first.ended && second.ended).toBe(true);
        expect(f.store.getRoom(grant.roomId) === null).toBe(true);
    }
    finally {
        await f.close();
    }
});
test('outsiders cannot disturb a ready pair; selected malformed input requires each member to retry', async () => {
    const f = await fixture();
    try {
        const owner = actor(), guest = actor(), preparer = await f.connect(null);
        const p = await preparer.request('create.prepare', { requestId: owner.requestId, installationId: owner.installationId, memberId: owner.memberId, ownerTokenHash: tokenHash(owner.memberToken), invitationHash: hashInvitation(owner.invitationSecret) });
        if (p.type !== 'create.prepared')
            throw new Error('FIXTURE_PREPARE_FAILED');
        const { grant } = p.payload;
        const first = await f.connect(grant.roomId);
        await first.request('create.commit', { grant, memberToken: owner.memberToken, connectionAttempt: 1 });
        await first.activate();
        const second = await f.connect(grant.roomId);
        await second.request('room.join', { requestId: guest.requestId, installationId: guest.installationId, memberId: guest.memberId, memberToken: guest.memberToken, invitationSecret: owner.invitationSecret, connectionAttempt: 1 });
        await second.activate();
        await Promise.all([first.waitReady(), second.waitReady()]);
        const outsider = await f.connect(grant.roomId);
        await expect(outsider.request('room.resume', { memberId: owner.memberId, memberToken: randomToken(), connectionAttempt: 100, retryConsent: true })).rejects.toMatchObject({ code: 'ROOM_UNAVAILABLE' });
        expect(first.ready && second.ready).toBe(true);
        expect(f.store.getRoom(grant.roomId)?.creator.retryRequired).toBe(false);
        first.socket.send(new Uint8Array([1, 2, 3]));
        await expect.poll(() => f.store.getRoom(grant.roomId)?.creator.retryRequired === true && f.store.getRoom(grant.roomId)?.partner?.retryRequired === true).toBe(true);
        await expect.poll(() => second.ready).toBe(false);
        const retry = await f.connect(grant.roomId);
        await retry.request('room.resume', { memberId: owner.memberId, memberToken: owner.memberToken, connectionAttempt: 2, retryConsent: true });
        await retry.activate();
        expect(f.store.getRoom(grant.roomId)?.creator.retryRequired).toBe(false);
        expect(f.store.getRoom(grant.roomId)?.partner?.retryRequired).toBe(true);
        expect(retry.ready).toBe(false);
        const retryPartner = await f.connect(grant.roomId);
        await retryPartner.request('room.resume', { memberId: guest.memberId, memberToken: guest.memberToken, connectionAttempt: 2, retryConsent: true });
        await retryPartner.activate();
        await Promise.all([retry.waitReady(), retryPartner.waitReady()]);
    }
    finally {
        await f.close();
    }
});

test('20 concurrent invitation races each select at most one partner',async()=>{
 test.setTimeout(60000);let selected=0;
 for(let trial=0;trial<20;trial++){
  const f=await fixture();try{
   const owner=actor(),preparer=await f.connect(null),prepared=await preparer.request('create.prepare',{requestId:owner.requestId,installationId:owner.installationId,memberId:owner.memberId,ownerTokenHash:tokenHash(owner.memberToken),invitationHash:hashInvitation(owner.invitationSecret)});
   if(prepared.type!=='create.prepared')throw new Error('FIXTURE_PREPARE_FAILED');const {grant}=prepared.payload,creator=await f.connect(grant.roomId);await creator.request('create.commit',{grant,memberToken:owner.memberToken,connectionAttempt:1});
   const clients=await Promise.all([f.connect(grant.roomId),f.connect(grant.roomId)]),actors=[actor(),actor()];
   const outcomes=await Promise.allSettled(clients.map((client,i)=>client.request('room.join',{requestId:actors[i]!.requestId,installationId:actors[i]!.installationId,memberId:actors[i]!.memberId,memberToken:actors[i]!.memberToken,invitationSecret:owner.invitationSecret,connectionAttempt:1})));
   expect(outcomes.filter(o=>o.status==='fulfilled').length).toBe(1);expect(f.store.rooms().length).toBe(1);expect(f.store.getRoom(grant.roomId)?.partner!==null).toBe(true);selected++;
  }finally{await f.close();}
 }
 process.stdout.write(JSON.stringify({concurrentJoinRaces:20,selectedPartners:selected,extraPartners:0})+'\n');
});
