import { randomInvitation, hashInvitation, invitationRoomId, INVITATION_TTL_MS } from '../../shared/invitation.js';
import { RoomDatabase } from '../identity/database.js';
import type { RoomDraft } from '../identity/database.js';
import { pendingAdmission, memberRecord, endedRecord } from '../identity/room-record.js';
import type { PendingAdmission, MemberRecord } from '../identity/room-record.js';
import type { Grant, RoomView } from '../../shared/service-schemas.js';
import { requireValue, object, literal, identifier } from '../../shared/primitives.js';
import { randomId } from '../protocol/validation.js';
import { hashBytes } from '../../shared/canonical.js';
export function capabilityHash(token: string): string {
    const raw = atob(token.replace(/-/g, '+').replace(/_/g, '/'));
    return hashBytes(Uint8Array.from(raw, c => c.charCodeAt(0)));
}
export interface JournalState {
    pending: PendingAdmission | null;
    member: MemberRecord | null;
    ended: ReturnType<typeof endedRecord>;
}
function read(draft: RoomDraft): JournalState {
    const pending = draft.pendingAdmission == null ? null : pendingAdmission(draft.pendingAdmission), member = draft.member == null ? null : memberRecord(draft.member);
    requireValue(!(pending && member), 'STORAGE_FAILED');
    const installation = object({ v: literal(2), id: identifier })(draft.installation);
    requireValue((pending ?? member)?.installationId === undefined || (pending ?? member)!.installationId === installation.id, 'STORAGE_FAILED');
    const ended = endedRecord(draft.ended ?? { v: 2, entries: [] });
    requireValue(!ended.entries.some(e => e.roomId === (pending?.roomId ?? member?.roomId)), 'STORAGE_FAILED');
    return { pending, member, ended };
}
export class RoomJournal {
    constructor(readonly database: RoomDatabase, private readonly wall: () => number = Date.now) { }
    async snapshot(): Promise<JournalState> { return read(await this.database.snapshot()); }
    async begin(kind: 'create' | 'join', invitation: {
        roomId: string;
        secret: string;
    } | null): Promise<PendingAdmission> {
        const now = this.wall();
        return this.database.atomic(d => {
            const state = read(d);
            requireValue(!state.member && !state.pending, 'ALREADY_ACTIVE');
            state.ended.entries = state.ended.entries.filter(e => e.rejectUntil > now);
            requireValue(state.ended.entries.length < 128, 'CAPACITY_REACHED');
            const installation = object({ v: literal(2), id: identifier })(d.installation);
            const secret = kind === 'create' ? randomInvitation(bytes => crypto.getRandomValues(bytes)) : invitation!.secret;
            const p: PendingAdmission = { v: 2, kind, requestId: randomId(), installationId: installation.id, memberId: randomId(), memberToken: randomId(32), invitationSecret: kind === 'create' ? secret : null, invitationHash: hashInvitation(secret), roomId: invitation?.roomId ?? null, grant: null, createdAtWall: now, attemptStartedAtWall: now, workDeadlineWall: now + 30000, safeExpiryWall: now + INVITATION_TTL_MS, lastSeenWall: now, lastAttempt: 0 };
            d.pendingAdmission = pendingAdmission(p);
            d.ended = state.ended;
            return p;
        });
    }
    async pending(requestId: string, change: (p: PendingAdmission) => void): Promise<PendingAdmission> {
        return this.database.atomic(d => {
            const state = read(d), p = state.pending;
            requireValue(p && p.requestId === requestId, 'ATTEMPT_SUPERSEDED');
            const now = this.wall();
            requireValue(now >= p.lastSeenWall && now < p.safeExpiryWall, 'ROOM_UNAVAILABLE');
            change(p);
            p.lastSeenWall = now;
            d.pendingAdmission = pendingAdmission(p);
            return p;
        });
    }
    async saveGrant(requestId: string, g: Grant): Promise<PendingAdmission> { return this.pending(requestId, p => { requireValue(p.kind === 'create' && p.grant === null && g.ownerTokenHash === capabilityHash(p.memberToken) && g.invitationHash === p.invitationHash && g.roomId === invitationRoomId(p.invitationHash), 'ATTEMPT_SUPERSEDED'); p.grant = g; p.roomId = g.roomId; }); }
    async nextAttempt(id: string): Promise<PendingAdmission | MemberRecord> {
        return this.database.atomic(d => {
            const state = read(d), record = state.pending ?? state.member;
            requireValue(record && (state.pending?.requestId ?? state.member?.memberId) === id, 'ATTEMPT_SUPERSEDED');
            const now = this.wall();
            requireValue(now >= record.lastSeenWall && now < record.safeExpiryWall, 'ROOM_UNAVAILABLE');
            requireValue(record.lastAttempt < Number.MAX_SAFE_INTEGER, 'STATE_MISMATCH');
            record.lastAttempt++;
            record.lastSeenWall = now;
            if (state.pending)
                d.pendingAdmission = pendingAdmission(record);
            else
                d.member = memberRecord(record);
            return record;
        });
    }
    async promote(requestId: string, role: 'creator' | 'partner', view: RoomView, issuedAtWall: number, current: () => boolean = () => true): Promise<MemberRecord> {
        return this.database.atomic(d => {
            requireValue(current(), 'ATTEMPT_SUPERSEDED');
            const state = read(d), p = state.pending, now = this.wall();
            requireValue(p && p.requestId === requestId && p.roomId && p.lastAttempt > 0 && now >= p.lastSeenWall, 'ATTEMPT_SUPERSEDED');
            requireValue((role === 'creator' ? view.creatorId : view.partnerId) === p.memberId, 'STATE_MISMATCH');
            const remaining = view.recoveryRemainingMs || view.pairingRemainingMs || view.invitationRemainingMs;
            const expiry = Math.min(p.safeExpiryWall, issuedAtWall + remaining);
            requireValue(now < expiry, 'ROOM_UNAVAILABLE');
            const m: MemberRecord = { v: 2, roomId: p.roomId, memberId: p.memberId, installationId: p.installationId, role, memberToken: p.memberToken, lastAttempt: p.lastAttempt, lastCounter: 0, lastReceipt: null, outstanding: null, safeExpiryWall: expiry, lastSeenWall: now, retryRequired: view.retryRequired, invitationSecret: role === 'creator' && view.partnerId === null ? p.invitationSecret : null, invitationExpiresAt: role === 'creator' && view.partnerId === null ? Math.min(p.safeExpiryWall, issuedAtWall + view.invitationRemainingMs) : null, head: view.head, confirmed: view.confirmed };
            const r = role === 'creator' ? view.creatorReceipt : view.partnerReceipt;
            m.lastReceipt = r;
            m.lastCounter = r?.counter ?? 0;
            d.member = memberRecord(m);
            d.pendingAdmission = null;
            return m;
        });
    }
    async update(memberId: string, change: (m: MemberRecord) => void): Promise<MemberRecord> {
        return this.database.atomic(d => {
            const state = read(d), m = state.member, now = this.wall();
            requireValue(m && m.memberId === memberId, 'ATTEMPT_SUPERSEDED');
            requireValue(now >= m.lastSeenWall, 'CLOCK_UNSAFE');
            change(m);
            m.lastSeenWall = now;
            d.member = memberRecord(m);
            return m;
        });
    }
    async end(deletion: 'local-only' | 'acknowledged' | 'failed' = 'local-only'): Promise<{
        authority: PendingAdmission | MemberRecord | null;
        roomId: string | null;
    }> {
        return this.database.atomic(d => {
            const now = this.wall();
            let authority: PendingAdmission | MemberRecord | null = null;
            // Fixed-key deletion does not depend on optional content being readable.
            try {
                const p = d.pendingAdmission == null ? null : pendingAdmission(d.pendingAdmission), m = d.member == null ? null : memberRecord(d.member);
                if (!(p && m))
                    authority = p ?? m;
            }
            catch { }
            let ended: ReturnType<typeof endedRecord>;
            try {
                ended = endedRecord(d.ended ?? { v: 2, entries: [] });
            }
            catch {
                ended = { v: 2, entries: [] };
            }
            ended.entries = ended.entries.filter(e => e.rejectUntil > now);
            const roomId = authority?.roomId ?? null;
            // Admission reserves marker space. Unsafe full metadata cannot block purge.
            if (roomId && !ended.entries.some(e => e.roomId === roomId) && ended.entries.length < 128)
                ended.entries.push({ roomId, localEndedAt: now, rejectUntil: now + 600000, deletion });
            d.pendingAdmission = null;
            d.member = null;
            d.ended = endedRecord(ended);
            return { authority, roomId };
        });
    }
    async collect(): Promise<void> { await this.database.atomic(d => { const ended = endedRecord(d.ended ?? { v: 2, entries: [] }); ended.entries = ended.entries.filter(e => e.rejectUntil > this.wall()); d.ended = ended; }); }
    async abandon(requestId: string): Promise<void> { await this.database.atomic(d => { const state = read(d); requireValue(state.pending?.requestId === requestId && !state.member, 'ATTEMPT_SUPERSEDED'); d.pendingAdmission = null; }); }
    async deletion(roomId: string, outcome: 'acknowledged' | 'failed'): Promise<void> {
        await this.database.atomic(d => {
            const state = read(d);
            for (const e of state.ended.entries)
                if (e.roomId === roomId)
                    e.deletion = outcome;
            d.ended = state.ended;
        });
    }
}
