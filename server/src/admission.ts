import { hashInvitation, invitationRoomId, INVITATION_TTL_MS } from '../../shared/invitation.js';
import { requireValue } from '../../shared/primitives.js';
import type { ClientPayload } from '../../shared/service-schemas.js';
import type { Grant } from '../../shared/service-schemas.js';
import { hashArray } from '../../shared/canonical.js';
import { blankGrid } from '../../shared/grid.js';
import { equalSecret, tokenHash } from './grants.js';
import type { Grants } from './grants.js';
import type { Store } from './store.js';
import type { Member, RoomRecord, EndRecord } from './records.js';
import { deadline, purgeExpired, reservations } from './expiry.js';
export type Role = 'creator' | 'partner';
export interface Binding {
    room: RoomRecord;
    member: Member;
    role: Role;
}
export function selected(room: RoomRecord, memberId: string): {
    member: Member;
    role: Role;
} {
    if (room.creator.memberId === memberId)
        return { member: room.creator, role: 'creator' };
    requireValue(room.partner?.memberId === memberId, 'ROOM_UNAVAILABLE');
    return { member: room.partner, role: 'partner' };
}
function createHash(g: Grant): string { return hashArray([2, 'create', g.roomId, g.requestId, g.installationId, g.memberId, g.ownerTokenHash, g.invitationHash]); }
function joinHash(roomId: string, p: ClientPayload<'room.join'>): string { return hashArray([2, 'join', roomId, p.requestId, p.installationId, p.memberId, tokenHash(p.memberToken), hashInvitation(p.invitationSecret)]); }
export class Admission {
    constructor(readonly store: Store, readonly grants: Grants) { }
    purge(): string[] { return purgeExpired(this.store, this.grants); }
    private current(roomId: string, now: number, code: 'ROOM_UNAVAILABLE' | 'INVITATION_UNAVAILABLE' = 'ROOM_UNAVAILABLE'): RoomRecord {
        const room = this.store.getRoom(roomId);
        requireValue(room && room.lastSeenWall <= now && deadline(room) > now, code);
        return room;
    }
    prepare(request: ClientPayload<'create.prepare'>): Grant {
        this.purge();
        return this.store.transaction(() => {
            this.grants.checkClock();
            const digest = hashArray([2, 'prepare', request.requestId, request.installationId, request.memberId, request.ownerTokenHash, request.invitationHash]);
            const previous = this.store.getPrepare(request.requestId);
            if (previous) {
                requireValue(equalSecret(previous.requestHash, digest), 'PROTOCOL_VIOLATION');
                requireValue(previous.grant.generation === this.grants.epoch.generation, 'ATTEMPT_SUPERSEDED');
                return previous.grant;
            }
            const locator = invitationRoomId(request.invitationHash);
            requireValue(!this.store.getRoom(locator) && !this.store.getEnd(locator) && !this.store.prepares().some(p => p.grant.roomId === locator), 'INVITATION_UNAVAILABLE');
            const capacity = reservations(this.store, this.grants);
            requireValue(capacity.rooms < 8 && capacity.metadata + 2 <= 256, 'CAPACITY_REACHED');
            const grant = this.grants.issue(request);
            this.store.putPrepare({ requestId: request.requestId, requestHash: digest, grant, expiresAt: grant.issuedAt + 600000, committed: false });
            return grant;
        });
    }
    commit(roomId: string, request: ClientPayload<'create.commit'>): Binding {
        this.purge();
        return this.store.transaction(() => {
            const now = this.grants.checkClock(), g = request.grant;
            requireValue(g.generation === this.grants.epoch.generation, 'ATTEMPT_SUPERSEDED');
            requireValue(g.roomId === roomId && this.grants.valid(g) && equalSecret(tokenHash(request.memberToken), g.ownerTokenHash), 'ROOM_UNAVAILABLE');
            requireValue(this.store.getEnd(roomId) === null, 'ROOM_UNAVAILABLE');
            const prepare = this.store.getPrepare(g.requestId);
            requireValue(prepare && equalSecret(prepare.grant.mac, g.mac), 'ROOM_UNAVAILABLE');
            let room = this.store.getRoom(roomId);
            if (room) {
                requireValue(prepare.committed, 'STORAGE_FAILED');
                room = this.current(roomId, now);
                requireValue(room.creator.memberId === g.memberId && room.creator.installationId === g.installationId && room.creator.requestId === g.requestId && equalSecret(room.creator.requestHash, createHash(g)) && equalSecret(room.creator.tokenHash, g.ownerTokenHash), 'ROOM_UNAVAILABLE');
                requireValue(request.connectionAttempt > room.creator.lastAttempt, 'ATTEMPT_SUPERSEDED');
                room.creator.lastAttempt = request.connectionAttempt;
                room.lastSeenWall = now;
                this.store.putRoom(room);
                return { room, member: room.creator, role: 'creator' };
            }
            requireValue(!prepare.committed, 'ROOM_UNAVAILABLE');
            const grid = blankGrid(roomId);
            const creator: Member = { memberId: g.memberId, installationId: g.installationId, tokenHash: g.ownerTokenHash, requestId: g.requestId, requestHash: createHash(g), lastAttempt: request.connectionAttempt, lastCounter: 0, lastReceipt: null, retryRequired: false };
            room = { v: 2, roomId, phase: 'waiting', createdAt: now, invitationExpiresAt: now + INVITATION_TTL_MS, invitationHash: g.invitationHash, grantNotAfter: g.notAfter, creator, partner: null, joinDeadline: null, lastMutualAt: null, recoveryUntil: null, head: grid, confirmed: grid, lastSeenWall: now };
            prepare.committed = true;
            this.store.putPrepare(prepare);
            this.store.putRoom(room);
            return { room, member: creator, role: 'creator' };
        });
    }
    join(roomId: string, request: ClientPayload<'room.join'>): Binding {
        this.purge();
        return this.store.transaction(() => {
            const now = this.grants.checkClock(), room = this.current(roomId, now, 'INVITATION_UNAVAILABLE'), digest = joinHash(roomId, request), token = tokenHash(request.memberToken);
            if (room.partner?.memberId === request.memberId) {
                const member = room.partner;
                requireValue(member.installationId === request.installationId && member.requestId === request.requestId && equalSecret(member.tokenHash, token) && equalSecret(member.requestHash, digest), 'INVITATION_UNAVAILABLE');
                requireValue(request.connectionAttempt > member.lastAttempt, 'ATTEMPT_SUPERSEDED');
                member.lastAttempt = request.connectionAttempt;
                room.lastSeenWall = now;
                this.store.putRoom(room);
                return { room, member, role: 'partner' };
            }
            requireValue(room.partner === null && room.phase === 'waiting' && room.invitationHash !== null && equalSecret(room.invitationHash, hashInvitation(request.invitationSecret)), 'INVITATION_UNAVAILABLE');
            requireValue(room.creator.memberId !== request.memberId && room.creator.installationId !== request.installationId, 'SELF_JOIN');
            requireValue(!equalSecret(room.creator.tokenHash, token), 'INVITATION_UNAVAILABLE');
            const partner: Member = { memberId: request.memberId, installationId: request.installationId, tokenHash: token, requestId: request.requestId, requestHash: digest, lastAttempt: request.connectionAttempt, lastCounter: 0, lastReceipt: null, retryRequired: false };
            room.partner = partner;
            room.invitationHash = null;
            room.phase = 'pairing';
            room.joinDeadline = now + 30000;
            room.lastSeenWall = now;
            this.store.putRoom(room);
            return { room, member: partner, role: 'partner' };
        });
    }
    resume(roomId: string, request: ClientPayload<'room.resume'>): Binding {
        this.purge();
        return this.store.transaction(() => {
            const now = this.grants.checkClock(), room = this.current(roomId, now), binding = selected(room, request.memberId);
            requireValue(equalSecret(binding.member.tokenHash, tokenHash(request.memberToken)), 'ROOM_UNAVAILABLE');
            requireValue(request.connectionAttempt > binding.member.lastAttempt, 'ATTEMPT_SUPERSEDED');
            binding.member.lastAttempt = request.connectionAttempt;
            if (request.retryConsent)
                binding.member.retryRequired = false;
            room.lastSeenWall = now;
            this.store.putRoom(room);
            return { room, ...binding };
        });
    }
    end(roomId: string, request: ClientPayload<'room.end'>): {
        outcome: 'deleted' | 'already-ended';
    } {
        this.purge();
        return this.store.transaction(() => {
            const now = this.grants.checkClock(), token = tokenHash(request.memberToken), room = this.store.getRoom(roomId), ended = this.store.getEnd(roomId);
            if (room) {
                const binding = selected(room, request.memberId);
                requireValue(equalSecret(binding.member.tokenHash, token), 'ROOM_UNAVAILABLE');
                const marker: EndRecord = { roomId, creatorId: room.creator.memberId, partnerId: room.partner?.memberId ?? null, creatorTokenHash: room.creator.tokenHash, partnerTokenHash: room.partner?.tokenHash ?? null, endedAt: now, rejectUntil: now + 600000 };
                this.store.deleteRoom(roomId);
                this.store.putEnd(marker);
                return { outcome: 'deleted' };
            }
            if (ended) {
                requireValue((ended.creatorId === request.memberId && equalSecret(ended.creatorTokenHash, token)) || (ended.partnerId === request.memberId && ended.partnerTokenHash !== null && equalSecret(ended.partnerTokenHash, token)), 'ROOM_UNAVAILABLE');
                return { outcome: 'already-ended' };
            }
            const g = request.creationGrant;
            requireValue(g && g.generation === this.grants.epoch.generation && this.grants.valid(g) && g.roomId === roomId && g.memberId === request.memberId && equalSecret(g.ownerTokenHash, token), 'ROOM_UNAVAILABLE');
            const prepare = this.store.getPrepare(g.requestId);
            requireValue(prepare && !prepare.committed && equalSecret(prepare.grant.mac, g.mac), 'ROOM_UNAVAILABLE');
            this.store.putEnd({ roomId, creatorId: g.memberId, partnerId: null, creatorTokenHash: g.ownerTokenHash, partnerTokenHash: null, endedAt: now, rejectUntil: now + 600000 });
            return { outcome: 'deleted' };
        });
    }
}
