import { parseInvitation } from '../../shared/invitation.js';
import { RoomDatabase } from '../identity/database.js';
import { RoomExpiry, conservativeDeadline } from '../identity/room-expiry.js';
import { RoomRecovery } from './room-recovery.js';
import { RoomJournal } from './room-journal.js';
import type { PendingAdmission, MemberRecord } from '../identity/room-record.js';
import { RoomAdmissionStore } from '../identity/local-admission.js';
import { WssClient } from './wss-client.js';
import type { ServerFrame, RoomView } from '../../shared/service-schemas.js';
import { requireValue, ServiceFault } from '../../shared/primitives.js';
import type { ErrorCode, Checkpoint } from '../../shared/primitives.js';
import type { RoomStatus } from '../../shared/runtime-schemas.js';
import { randomId } from '../protocol/validation.js';
import { systemClock } from '../protocol/clock.js';
import { capabilityHash } from './room-journal.js';
import { reserveOperation, reconcileOperation, applyPatch, applyConfirmation } from './room-operations.js';
import type { Cells } from '../../shared/primitives.js';
import { validateRoomView } from '../../shared/view-validation.js';
const same = (a: Checkpoint, b: Checkpoint) => a.revision === b.revision && a.hash === b.hash;
const codeOf = (e: unknown): ErrorCode => e instanceof ServiceFault ? e.code : 'STORAGE_FAILED';
export class RoomCoordinator {
    readonly journal: RoomJournal;
    private readonly admission: RoomAdmissionStore;
    private readonly expiry = new RoomExpiry(Date.now, () => this.now());
    readonly initialized: Promise<void>;
    member: MemberRecord | null = null;
    private pending: PendingAdmission | null = null;
    private data: WssClient | null = null;
    private reconciled = false;
    private preparing: WssClient | null = null;
    private currentView: RoomView | null = null;
    private discarded = false;
    private readonly answeredRounds = new Map<string, {
        prefix: Checkpoint;
        until: number;
    }>();
    private epoch = 0;
    private intentBusy = false;
    private stopped = false;
    private phase: RoomStatus['state'] = 'not-connected';
    private error: RoomStatus['error'] = null;
    private needsRetry = false;
    private proofUntil = 0;
    private proofNonce: string | null = null;
    private lastProofAt = 0;
    private readonly timer: ReturnType<typeof setInterval>;
    private deletion: RoomStatus['deletion'] = 'none';
    private generationWaitMs = 0;
    private invalidJoinWaitMs = 0;
    private limitsAt = 0;
    private lastWall = Date.now();
    private workUntil = 0;
    private readonly recovery = new RoomRecovery(() => this.now());
    private retryConsent = false;
    private connecting: number | null = null;
    private receivedEnd = false;
    private roomEpoch = 1;
    private leaving: Promise<{
        localCleared: true;
        remoteDeletion: 'acknowledged' | 'unconfirmed';
    }> | null = null;
    constructor(readonly endpoint: string, readonly changed: () => void, db = new RoomDatabase()) {
        this.journal = new RoomJournal(db);
        this.admission = new RoomAdmissionStore(db);
        this.initialized = this.initialize();
        this.timer = setInterval(() => { void this.tick(); }, 250);
    }
    private async initialize(): Promise<void> {
        try {
            const state = await this.journal.snapshot(), record = state.member ?? state.pending, now = Date.now();
            if (record && (now < record.lastSeenWall || this.expiry.remaining(record) === 0)) {
                await this.journal.end();
                this.error = 'ROOM_UNAVAILABLE';
                this.change();
                return;
            }
            this.member = state.member;
            this.pending = state.pending;
            if (this.member) {
                this.phase = this.member.retryRequired ? 'error' : 'reconnecting';
                this.needsRetry = this.member.retryRequired;
                if (!this.needsRetry)
                    this.recovery.start();
            }
            else if (this.pending) {
                this.phase = 'error';
                this.error = 'OUTCOME_UNKNOWN';
                this.needsRetry = true;
            }
            await this.journal.collect();
            const limits = await this.admission.update('read');
            this.limits(limits);
        }
        catch (error) {
            let cleared = false;
            try {
                await this.journal.end();
                cleared = true;
            }
            catch { }
            this.member = null;
            this.pending = null;
            this.currentView = null;
            this.expiry.clear();
            this.phase = 'error';
            this.error = cleared ? (error instanceof ServiceFault && error.code === 'CLOCK_UNSAFE' ? 'CLOCK_UNSAFE' : 'ROOM_UNAVAILABLE') : 'STORAGE_FAILED';
            this.needsRetry = false;
            this.deletion = cleared ? 'local-only' : 'failed';
        }
        finally {
            this.changed();
        }
    }
    private now(): number {
        try {
            return systemClock.now();
        }
        catch {
            throw new ServiceFault('CLOCK_UNSAFE');
        }
    }
    private current(epoch: number): void { requireValue(!this.stopped && epoch === this.epoch, 'ATTEMPT_SUPERSEDED'); }
    private change(): void {
        if (!this.stopped)
            this.changed();
    }
    async create(): Promise<{
        invitation: string;
        expiresInMs: number;
    }> {
        await this.initialized;
        requireValue(!this.leaving && this.deletion !== 'failed' && !this.intentBusy && !this.member && !this.pending, 'ALREADY_ACTIVE');
        this.receivedEnd = false;
        this.deletion = 'none';
        this.intentBusy = true;
        const epoch = ++this.epoch;
        this.phase = 'creating';
        this.error = null;
        this.change();
        try {
            const limit = await this.admission.update('generation');
            this.limits(limit);
            this.current(epoch);
            requireValue(limit.generationWaitMs === 0, 'RATE_LIMITED');
            const pending = await this.journal.begin('create', null);
            this.current(epoch);
            this.pending = pending;
            this.workUntil = this.now() + 30000;
            await this.prepare(epoch);
            await this.connect(epoch, false);
            this.current(epoch);
            const value = this.invitation();
            requireValue(value.invitation !== null, 'ROOM_UNAVAILABLE');
            return { invitation: value.invitation, expiresInMs: value.expiresInMs };
        }
        catch (e) {
            let failure = e;
            if (epoch === this.epoch) {
                try {
                    if (codeOf(e) === 'INVITATION_UNAVAILABLE' && this.pending && !this.pending.grant) {
                        await this.journal.abandon(this.pending.requestId);
                        this.current(epoch);
                        this.pending = null;
                    }
                } catch (error) { failure = error; }
                if (epoch === this.epoch)
                    this.fault(codeOf(failure), !!(this.pending || this.member));
            }
            throw failure;
        }
        finally {
            if (epoch === this.epoch)
                this.intentBusy = false;
        }
    }
    private async prepare(epoch: number): Promise<void> {
        const p = this.pending;
        requireValue(p && p.kind === 'create' && p.invitationSecret, 'STATE_MISMATCH');
        const client = new WssClient(this.endpoint, null, false, { frame: async () => { }, closed: () => { } });
        this.preparing = client;
        try {
            const response = await client.request('create.prepare', { requestId: p.requestId, installationId: p.installationId, memberId: p.memberId, ownerTokenHash: capabilityHash(p.memberToken), invitationHash: p.invitationHash }, this.remainingWork());
            this.current(epoch);
            requireValue(response.frame.type === 'create.prepared', 'PROTOCOL_VIOLATION');
            const pending = await this.journal.saveGrant(p.requestId, response.frame.payload.grant);
            this.current(epoch);
            this.pending = pending;
        }
        finally {
            if (this.preparing === client)
                this.preparing = null;
            client.close();
        }
    }
    async join(invitation: string): Promise<{
        accepted: true;
    }> {
        await this.initialized;
        requireValue(!this.leaving && this.deletion !== 'failed' && !this.intentBusy && !this.member && !this.pending, 'ALREADY_ACTIVE');
        const beforeAdmission = this.epoch;
        const limit = await this.admission.update('read');
        this.current(beforeAdmission);
        this.limits(limit);
        requireValue(!this.leaving && !this.intentBusy && !this.member && !this.pending, 'ALREADY_ACTIVE');
        requireValue(limit.invalidJoinWaitMs === 0, 'RATE_LIMITED');
        let parsed: ReturnType<typeof parseInvitation>;
        try {
            parsed = parseInvitation(invitation);
        }
        catch {
            await this.rejectInvalid();
            throw new ServiceFault('INVALID_INPUT');
        }
        const epoch = ++this.epoch;
        this.receivedEnd = false;
        this.deletion = 'none';
        this.intentBusy = true;
        this.phase = 'joining';
        this.error = null;
        this.change();
        try {
            const pending = await this.journal.begin('join', parsed);
            this.current(epoch);
            this.pending = pending;
            this.workUntil = this.now() + 30000;
            await this.connect(epoch, false, parsed.secret);
            this.current(epoch);
            return { accepted: true };
        }
        catch (e) {
            if (epoch === this.epoch) {
                const code = codeOf(e);
                await this.rejectInvalid();
                if (['INVITATION_UNAVAILABLE', 'SELF_JOIN', 'RATE_LIMITED'].includes(code) && this.pending) {
                    const requestId = this.pending.requestId;
                    const data = this.data;
                    this.data = null;
                    data?.close();
                    await this.journal.abandon(requestId);
                    this.current(epoch);
                    this.pending = null;
                    this.phase = 'not-connected';
                    this.error = code;
                    this.needsRetry = false;
                    this.change();
                }
                else
                    this.fault(code, true);
            }
            throw e;
        }
        finally {
            parsed.secret = '';
            if (epoch === this.epoch)
                this.intentBusy = false;
        }
    }
    async rejectInvalid(): Promise<void> { const limits = await this.admission.update('invalid'); this.limits(limits); this.change(); }
    private limits(limits: {
        generationWaitMs: number;
        invalidJoinWaitMs: number;
    }): void { this.generationWaitMs = limits.generationWaitMs; this.invalidJoinWaitMs = limits.invalidJoinWaitMs; this.limitsAt = this.now(); }
    private remainingWork(): number { return Math.max(1, Math.min(30000, this.workUntil - this.now())); }
    private async connect(epoch: number, retryConsent: boolean, joinSecret?: string): Promise<void> {
        this.current(epoch);
        requireValue(this.connecting === null, 'STATE_MISMATCH');
        this.connecting = epoch;
        const wasMember = this.member !== null;
        try {
            const before = this.member ?? this.pending;
            requireValue(before, 'ROOM_UNAVAILABLE');
            const record = await this.journal.nextAttempt('kind' in before ? before.requestId : before.memberId);
            this.current(epoch);
            if ('kind' in record)
                this.pending = record;
            else
                this.member = record;
            requireValue(record.roomId, 'ROOM_UNAVAILABLE');
            const client = new WssClient(this.endpoint, record.roomId, false, {
                frame: async (frame, request) => { this.current(epoch); requireValue(this.data === client, 'ATTEMPT_SUPERSEDED'); await this.frame(client, epoch, frame, request, record); },
                closed: code => {
                    if (epoch === this.epoch && this.data === client) {
                        this.data = null;
                        this.lost(code);
                    }
                },
                closing: () => {
                    if (epoch === this.epoch && this.data === client) {
                        this.proofUntil = 0;
                        this.phase = 'reconnecting';
                        this.change();
                    }
                },
            });
            const old = this.data;
            this.data = null;
            old?.close();
            this.data = client;
            this.reconciled = false;
            this.proofUntil = 0;
            this.proofNonce = null;
            this.phase = wasMember ? 'reconnecting' : ('kind' in record && record.kind === 'join' ? 'joining' : 'creating');
            this.change();
            if ('kind' in record && record.kind === 'create' && record.grant && record.lastAttempt === 1) {
                await client.request('create.commit', { grant: record.grant, memberToken: record.memberToken, connectionAttempt: record.lastAttempt }, this.remainingWork());
            }
            else if ('kind' in record && record.kind === 'join' && joinSecret) {
                await client.request('room.join', { requestId: record.requestId, installationId: record.installationId, memberId: record.memberId, memberToken: record.memberToken, invitationSecret: joinSecret, connectionAttempt: record.lastAttempt }, this.remainingWork());
            }
            else
                await client.request('room.resume', { memberId: record.memberId, memberToken: record.memberToken, connectionAttempt: record.lastAttempt, retryConsent }, this.remainingWork());
            this.current(epoch);
            this.error = null;
            this.change();
        }
        finally {
            if (this.connecting === epoch)
                this.connecting = null;
        }
    }
    private async frame(client: WssClient, epoch: number, frame: ServerFrame, request: {
        type: string;
        issuedAt: number;
    } | null, record: PendingAdmission | MemberRecord): Promise<void> {
        if (frame.type !== 'room.ended' && frame.type !== 'error')
            this.connection(epoch, client);
        if (frame.type !== 'room.ended') {
            const saved = this.member ?? this.pending;
            requireValue(saved && Date.now() >= saved.lastSeenWall && this.expiry.remaining(saved) > 0, 'ROOM_UNAVAILABLE');
        }
        switch (frame.type) {
            case 'room.opened': {
                const p = frame.payload;
                requireValue(p.memberId === record.memberId && p.connectionAttempt === record.lastAttempt && (p.role === 'creator' ? p.view.creatorId : p.view.partnerId) === record.memberId, 'STATE_MISMATCH');
                if (!('kind' in record))
                    requireValue(p.role === record.role, 'STATE_MISMATCH');
                this.validateView(p.view, record.roomId!);
                const issuedWall = Date.now() - Math.max(0, this.now() - (request?.issuedAt ?? this.now()));
                if ('kind' in record) {
                    const selected = await this.journal.promote(record.requestId, p.role, p.view, Math.floor(issuedWall), () => { this.connection(epoch, client); return true; });
                    this.connection(epoch, client);
                    this.member = selected;
                }
                else
                    await this.mutateMember(client, epoch, m => this.applyView(m, p.view, Math.floor(issuedWall), true));
                this.connection(epoch, client);
                this.pending = null;
                this.reconciled = true;
                this.currentView = p.view;
                this.answeredRounds.clear();
                this.proofUntil = 0;
                this.needsRetry = p.view.retryRequired;
                this.phase = p.view.retryRequired ? 'error' : p.view.partnerId ? 'synchronizing' : 'waiting';
                this.error = null;
                this.applied(client);
                this.askProof();
                this.change();
                return;
            }
            case 'room.snapshot': {
                requireValue(this.member, 'STATE_MISMATCH');
                this.validateView(frame.payload.view, this.member.roomId);
                await this.mutateMember(client, epoch, m => this.applyView(m, frame.payload.view, Date.now()));
                this.connection(epoch, client);
                this.currentView = frame.payload.view;
                this.applied(client);
                this.change();
                return;
            }
            case 'presence.challenge': {
                const m = this.member, p = frame.payload;
                requireValue(m && p.connections[m.role] === client.connectionId, 'STATE_MISMATCH');
                if ([m.confirmed, m.head].some(c => same(c, p.prefix))) {
                    this.answeredRounds.set(p.roundId, { prefix: p.prefix, until: this.now() + p.remainingMs });
                    while (this.answeredRounds.size > 2)
                        this.answeredRounds.delete(this.answeredRounds.keys().next().value!);
                    void client.request('presence.answer', { roundId: p.roundId, nonce: p.nonce, prefix: p.prefix }, 5000).catch(e => this.commandFailed(epoch, e, client));
                }
                return;
            }
            case 'presence.result': {
                const p = frame.payload, m = this.member;
                requireValue(m && request?.type === 'presence.request' && p.nonce === this.proofNonce, 'PROTOCOL_VIOLATION');
                this.proofNonce = null;
                if (p.ready) {
                    requireValue(p.connections![m.role] === client.connectionId && this.answeredRounds.has(p.roundId!) && same(this.answeredRounds.get(p.roundId!)!.prefix, p.prefix!) && this.answeredRounds.get(p.roundId!)!.until > this.now() && !m.retryRequired, 'STATE_MISMATCH');
                    const now = this.now(), deadline = conservativeDeadline(request.issuedAt, p.recoveryRemainingMs, Date.now(), now);
                    await this.mutateMember(client, epoch, d => { d.safeExpiryWall = deadline; });
                    this.connection(epoch, client);
                    this.expiry.renew(this.member!);
                    this.proofUntil = request.issuedAt + p.validForMs;
                    this.phase = this.proofUntil > this.now() ? 'connected' : 'synchronizing';
                    this.error = null;
                    this.needsRetry = false;
                    this.recovery.reset();
                    this.retryConsent = false;
                }
                else {
                    this.proofUntil = 0;
                    this.phase = this.needsRetry ? 'error' : m.invitationSecret ? 'waiting' : p.code === 'PARTNER_UNAVAILABLE' ? 'reconnecting' : 'synchronizing';
                    this.error = p.code ?? (this.needsRetry ? this.error : null);
                }
                this.change();
                return;
            }
            case 'canvas.patch': {
                requireValue(this.member && this.currentView, 'STATE_MISMATCH');
                const next = applyPatch(this.member.roomId, this.currentView, frame.payload);
                if (!next) {
                    this.proofUntil = 0;
                    this.phase = 'synchronizing';
                    void client.request('sync.request', {}).catch(e => this.commandFailed(epoch, e, client));
                    this.change();
                    return;
                }
                await this.mutateMember(client, epoch, m => { const result = reconcileOperation(m, next, false); this.discarded = this.discarded || result.discarded; });
                this.connection(epoch, client);
                this.currentView = next;
                this.applied(client);
                this.change();
                return;
            }
            case 'canvas.confirmed': {
                requireValue(this.member && this.currentView, 'STATE_MISMATCH');
                const next = applyConfirmation(this.member.roomId, this.currentView, frame.payload.checkpoint);
                await this.mutateMember(client, epoch, m => { reconcileOperation(m, next, false); });
                this.connection(epoch, client);
                this.currentView = next;
                this.change();
                return;
            }
            case 'canvas.accepted': {
                requireValue(this.member, 'STATE_MISMATCH');
                const r = this.member.lastReceipt, p = frame.payload;
                requireValue(r && r.counter === p.counter && r.operationId === p.operationId && r.operationDigest === p.operationDigest && r.revision === p.revision && r.hash === p.hash, 'STATE_MISMATCH');
                return;
            }
            case 'canvas.obsolete': throw new ServiceFault('STATE_MISMATCH');
            case 'room.state': {
                this.proofUntil = 0;
                this.needsRetry = frame.payload.state === 'error' || this.member?.retryRequired === true;
                this.phase = this.needsRetry ? 'error' : frame.payload.state;
                this.error = frame.payload.code ?? (this.needsRetry ? this.error : null);
                if (this.member && (this.needsRetry || frame.payload.invitationRemainingMs === 0 && this.member.invitationSecret !== null))
                    await this.mutateMember(client, epoch, m => { if (this.needsRetry)
                        m.retryRequired = true; if (frame.payload.invitationRemainingMs === 0) {
                        m.invitationSecret = null;
                        m.invitationExpiresAt = null;
                    } });
                this.connection(epoch, client);
                if (!this.needsRetry)
                    void client.request('sync.request', {}, 30000).catch(e => this.commandFailed(epoch, e, client));
                this.change();
                return;
            }
            case 'room.ended': {
                if (!this.leaving)
                    this.leaving = this.clearReceivedEnd(client).finally(() => { this.leaving = null; });
                await this.leaving;
                return;
            }
            case 'error':
                this.error = frame.payload.code;
                return;
            case 'ack': return;
            default: throw new ServiceFault('PROTOCOL_VIOLATION');
        }
    }
    private async clearReceivedEnd(client: WssClient): Promise<{ localCleared: true; remoteDeletion: 'acknowledged' }> {
        ++this.epoch;
        this.receivedEnd = true;
        this.data = null;
        client.close();
        this.preparing?.close();
        this.preparing = null;
        this.connecting = null;
        this.intentBusy = false;
        this.proofUntil = 0;
        this.proofNonce = null;
        this.member = null;
        this.pending = null;
        this.currentView = null;
        this.answeredRounds.clear();
        this.expiry.clear();
        this.recovery.reset();
        this.needsRetry = false;
        this.roomEpoch++;
        this.change();
        try {
            const ended = await this.journal.end('acknowledged');
            ended.authority = null;
            this.phase = 'not-connected';
            this.error = null;
            this.deletion = 'acknowledged';
            return { localCleared: true, remoteDeletion: 'acknowledged' };
        } catch {
            this.phase = 'error';
            this.error = 'STORAGE_FAILED';
            this.deletion = 'failed';
            throw new ServiceFault('STORAGE_FAILED');
        } finally {
            this.change();
        }
    }
    private connection(epoch: number, client: WssClient): void {
        this.current(epoch);
        requireValue(this.data === client, 'ATTEMPT_SUPERSEDED');
        // Native close fences new sends/readiness immediately, but frames already
        // received must finish in order (including a queued room.ended). The client
        // retires itself after draining that bounded queue. Retired clients fail here.
        requireValue(!client.closed, 'SERVICE_UNAVAILABLE');
    }
    private async mutateMember(client: WssClient, epoch: number, change: (m: MemberRecord) => void): Promise<void> {
        requireValue(this.member, 'STATE_MISMATCH');
        const saved = await this.journal.update(this.member.memberId, m => { this.connection(epoch, client); change(m); });
        this.connection(epoch, client);
        this.member = saved;
    }
    private validateView(view: RoomView, roomId: string): void {
        validateRoomView(roomId, view);
    }
    private applyView(m: MemberRecord, view: RoomView, issuedWall: number, replace = false): void {
        requireValue((m.role === 'creator' ? view.creatorId : view.partnerId) === m.memberId, 'STATE_MISMATCH');
        const result = reconcileOperation(m, view, replace);
        this.discarded = this.discarded || result.discarded;
        m.retryRequired = view.retryRequired;
        const remaining = view.recoveryRemainingMs || view.pairingRemainingMs || view.invitationRemainingMs;
        m.safeExpiryWall = Math.min(m.safeExpiryWall, issuedWall + remaining);
        if (view.partnerId !== null) {
            m.invitationSecret = null;
            m.invitationExpiresAt = null;
        }
    }
    private applied(client: WssClient): void {
        const m = this.member;
        if (!m || !client.usable)
            return;
        const epoch = this.epoch;
        void client.request('sync.applied', { checkpoint: { revision: m.head.revision, hash: m.head.hash } }, 30000).catch(e => this.commandFailed(epoch, e, client));
    }
    private askProof(): void {
        const client = this.data;
        if (!client || !client.usable || !this.member || this.proofNonce || this.needsRetry)
            return;
        const nonce = randomId(), epoch = this.epoch;
        this.proofNonce = nonce;
        this.lastProofAt = this.now();
        void client.request('presence.request', { nonce }, 5000).catch(e => {
            if (epoch === this.epoch && this.data === client) {
                this.proofNonce = null;
                this.commandFailed(epoch, e, client);
            }
        });
    }
    private commandFailed(epoch: number, error: unknown, client: WssClient): void {
        if (epoch !== this.epoch || this.data !== client || !client.usable)
            return;
        const code = codeOf(error);
        this.fault(code, ['PROTOCOL_VIOLATION', 'STATE_MISMATCH', 'INVALID_INPUT', 'RATE_LIMITED', 'STORAGE_FAILED', 'CLOCK_UNSAFE', 'ATTEMPT_SUPERSEDED'].includes(code));
    }
    private fault(code: ErrorCode, retry: boolean): void {
        this.proofUntil = 0;
        this.error = code;
        this.phase = 'error';
        this.needsRetry = retry && !!(this.member || this.pending);
        if (retry) {
            this.recovery.reset();
            const epoch = this.epoch, member = this.member;
            if (member && code !== 'STORAGE_FAILED')
                void this.journal.update(member.memberId, m => {
                    if (epoch === this.epoch)
                        m.retryRequired = true;
                }).then(saved => {
                    if (epoch === this.epoch && this.member?.memberId === saved.memberId)
                        this.member = saved;
                }).catch(() => {
                    if (epoch === this.epoch) {
                        this.error = 'STORAGE_FAILED';
                        this.change();
                    }
                });
            const data = this.data;
            this.data = null;
            data?.close();
        }
        this.change();
    }
    private lost(code: ErrorCode): void {
        this.reconciled = false;
        if (['PROTOCOL_VIOLATION', 'STATE_MISMATCH', 'RATE_LIMITED', 'STORAGE_FAILED', 'CLOCK_UNSAFE', 'ATTEMPT_SUPERSEDED'].includes(code)) {
            this.fault(code, true);
            return;
        }
        this.proofUntil = 0;
        this.proofNonce = null;
        if (this.needsRetry)
            return;
        this.phase = 'reconnecting';
        this.error = code;
        if (this.member)
            this.recovery.start();
        else {
            this.phase = 'error';
            this.needsRetry = true;
        }
        this.change();
    }
    async retry(): Promise<{
        accepted: true;
    }> {
        await this.initialized;
        requireValue(!this.leaving && this.connecting === null && !this.intentBusy && (this.member || this.pending), 'ROOM_UNAVAILABLE');
        this.intentBusy = true;
        const epoch = ++this.epoch;
        try {
            this.data?.close();
            this.data = null;
            this.proofUntil = 0;
            this.proofNonce = null;
            this.needsRetry = false;
            this.workUntil = this.now() + 30000;
            if (this.pending) {
                const pending = await this.journal.pending(this.pending.requestId, p => { p.attemptStartedAtWall = Date.now(); p.workDeadlineWall = Math.min(p.attemptStartedAtWall + 30000, p.safeExpiryWall); });
                this.current(epoch);
                this.pending = pending;
            }
            this.current(epoch);
            if (this.pending?.kind === 'create' && !this.pending.grant)
                await this.prepare(epoch);
            this.current(epoch);
            this.recovery.reset();
            this.recovery.start();
            this.retryConsent = true;
            this.phase = 'reconnecting';
            this.error = null;
            this.launchRecovery(epoch);
            this.change();
            return { accepted: true };
        } catch (error) {
            if (epoch === this.epoch) this.fault(codeOf(error), !!(this.member || this.pending));
            throw error;
        } finally {
            if (epoch === this.epoch) this.intentBusy = false;
        }
    }
    private launchRecovery(epoch: number): void {
        const attempt = this.recovery.begin();
        this.workUntil = attempt.deadline;
        void this.connect(epoch, this.retryConsent).catch(error => {
            if (epoch !== this.epoch || this.stopped)
                return;
            const code = codeOf(error);
            if (!['SERVICE_UNAVAILABLE', 'OUTCOME_UNKNOWN', 'TIMEOUT'].includes(code)) {
                this.fault(code, true);
                return;
            }
            const data = this.data;
            this.data = null;
            data?.close();
            this.phase = 'reconnecting';
            this.error = code;
            this.change();
        }).finally(() => this.recovery.finish(attempt));
    }
    invitation(): {
        invitation: string | null;
        expiresInMs: number;
    } {
        const m = this.member, now = Date.now();
        if (!this.reconciled)
            return { invitation: null, expiresInMs: 0 };
        if (this.leaving || now < this.lastWall)
            return { invitation: null, expiresInMs: 0 };
        try {
            if (m?.invitationSecret && m.invitationExpiresAt && m.invitationExpiresAt > now) {
                const remaining = Math.min(m.invitationExpiresAt - now, this.expiry.remaining(m));
                if (remaining > 0)
                    return { invitation: m.invitationSecret, expiresInMs: remaining };
            }
        }
        catch { }
        return { invitation: null, expiresInMs: 0 };
    }
    leave(): Promise<{
        localCleared: true;
        remoteDeletion: 'acknowledged' | 'unconfirmed';
    }> {
        if (!this.leaving)
            this.leaving = this.endLocal().finally(() => { this.leaving = null; });
        return this.leaving;
    }
    private async endLocal(): Promise<{
        localCleared: true;
        remoteDeletion: 'acknowledged' | 'unconfirmed';
    }> {
        ++this.epoch;
        this.connecting = null;
        this.preparing?.close();
        this.preparing = null;
        this.proofUntil = 0;
        this.proofNonce = null;
        const client = this.data;
        this.data = null;
        client?.close();
        this.intentBusy = false;
        this.recovery.reset();
        this.needsRetry = false;
        await this.initialized;
        let ended: Awaited<ReturnType<RoomJournal['end']>>;
        try {
            ended = await this.journal.end(this.receivedEnd ? 'acknowledged' : 'local-only');
        }
        catch {
            this.fault('STORAGE_FAILED', true);
            this.deletion = 'failed';
            this.change();
            throw new ServiceFault('STORAGE_FAILED');
        }
        this.member = null;
        this.pending = null;
        this.currentView = null;
        this.answeredRounds.clear();
        this.expiry.clear();
        this.phase = 'not-connected';
        this.error = null;
        this.deletion = this.receivedEnd ? 'acknowledged' : 'local-only';
        this.roomEpoch++;
        this.change();
        if (this.receivedEnd) {
            ended.authority = null;
            return { localCleared: true, remoteDeletion: 'acknowledged' };
        }
        let authority = ended.authority;
        if (!authority || !ended.roomId)
            return { localCleared: true, remoteDeletion: 'unconfirmed' };
        let control: WssClient | null = null, acknowledged = false;
        const controlTimer = setTimeout(() => control?.close('TIMEOUT'), 5000);
        try {
            control = new WssClient(this.endpoint, ended.roomId, true, { frame: async () => { }, closed: () => { } });
            const result = await control.request('room.end', { requestId: randomId(), memberId: authority.memberId, memberToken: authority.memberToken, creationGrant: 'kind' in authority ? authority.grant : null }, 5000);
            acknowledged = result.frame.type === 'room.ended';
        }
        catch { }
        finally {
            clearTimeout(controlTimer);
            control?.close();
            authority = null;
            ended.authority = null;
        }
        if (acknowledged) {
            try {
                await this.journal.deletion(ended.roomId, 'acknowledged');
                this.deletion = 'acknowledged';
                this.change();
            }
            catch {
                this.error = 'STORAGE_FAILED';
                this.change();
            }
            return { localCleared: true, remoteDeletion: 'acknowledged' };
        }
        return { localCleared: true, remoteDeletion: 'unconfirmed' };
    }
    private ticking = false;
    private async tick(): Promise<void> {
        if (this.stopped || this.ticking || this.leaving)
            return;
        this.ticking = true;
        const epoch = this.epoch;
        try {
            await this.initialized;
            if (this.stopped || epoch !== this.epoch)
                return;
            const now = Date.now(), record = this.member ?? this.pending;
            if (now < this.lastWall) {
                this.lastWall = now;
                await this.leave();
                this.error = 'CLOCK_UNSAFE';
                this.change();
                return;
            }
            this.lastWall = now;
            const mono = this.now();
            if (record && this.expiry.remaining(record) === 0) {
                await this.leave();
                this.error = 'ROOM_UNAVAILABLE';
                this.change();
                return;
            }
            if (this.member && this.data && !this.data.closed && !this.needsRetry && mono - this.lastProofAt >= 2000)
                this.askProof();
            if (this.phase === 'connected' && mono >= this.proofUntil) {
                this.phase = 'synchronizing';
                this.change();
            }
            if (this.recovery.expired() && this.phase !== 'connected' && this.phase !== 'waiting') {
                this.fault('TIMEOUT', true);
                return;
            }
            if ((this.member || this.pending) && !this.data && !this.needsRetry && !this.intentBusy && this.connecting === null && this.recovery.due())
                this.launchRecovery(this.epoch);
        }
        catch (e) {
            if (epoch === this.epoch) this.fault(codeOf(e), !!(this.member || this.pending));
        }
        finally {
            this.ticking = false;
        }
    }
    status(): RoomStatus {
        let remaining = 0;
        try {
            remaining = Math.max(0, Math.floor(this.proofUntil - this.now()));
        }
        catch {
            this.proofUntil = 0;
        }
        const connected = this.phase === 'connected' && remaining > 0 && this.data?.usable === true;
        return { state: connected ? 'connected' : this.phase === 'connected' ? 'synchronizing' : this.phase, error: connected ? null : this.error, siteAccess: 'unknown', drawingEnabled: false, paletteEnabled: false, retryRequired: this.needsRetry, discardedUnsent: this.discarded, proofExpiresInMs: connected ? remaining : 0, invitationRemainingMs: this.invitation().expiresInMs, recoveryRemainingMs: this.member && !this.member.invitationSecret ? Math.max(0, Math.min(600000, this.member.safeExpiryWall - Date.now())) : 0, generationWaitMs: Math.max(0, Math.ceil(this.generationWaitMs - (this.now() - this.limitsAt))), invalidJoinWaitMs: Math.max(0, Math.ceil(this.invalidJoinWaitMs - (this.now() - this.limitsAt))), pendingCells: this.member?.outstanding?.cells.length ?? 0, deletion: this.deletion };
    }
    async draw(cells: Cells, current: () => boolean): Promise<{
        accepted: true;
        actorCounter: number;
    }> {
        await this.initialized;
        const epoch = this.epoch, client = this.data, m = this.member;
        requireValue(client && client.usable && m && this.status().state === 'connected' && current(), 'STATE_MISMATCH');
        let operation: ReturnType<typeof reserveOperation> | null = null;
        const saved = await this.journal.update(m.memberId, d => { this.connection(epoch, client); requireValue(this.data === client, 'ATTEMPT_SUPERSEDED'); operation = reserveOperation(d, cells, () => current() && this.status().state === 'connected' && this.member?.lastAttempt === d.lastAttempt); });
        this.connection(epoch, client);
        this.member = saved;
        requireValue(operation, 'STATE_MISMATCH');
        const submitted = operation as ReturnType<typeof reserveOperation>;
        this.change();
        void client.request('draw.propose', submitted).catch(e => this.commandFailed(epoch, e, client));
        return { accepted: true, actorCounter: submitted.counter };
    }
    hasCanvasSession(): boolean { return !this.leaving && this.deletion !== 'failed' && this.member !== null && this.member.invitationSecret === null; }
    canvas() { const m = this.leaving ? null : this.member; return m ? { roomId: m.roomId, roomEpoch: m.lastAttempt, revision: m.head.revision, hash: m.head.hash, pixels: m.head.pixels, confirmedRevision: m.confirmed.revision, confirmedHash: m.confirmed.hash, confirmedPixels: m.confirmed.pixels } : null; }
    close(): void {
        if (this.stopped)
            return;
        this.stopped = true;
        ++this.epoch;
        this.preparing?.close();
        this.preparing = null;
        clearInterval(this.timer);
        this.data?.close();
        this.data = null;
        this.proofUntil = 0;
        this.member = null;
        this.pending = null;
        this.currentView = null;
        this.answeredRounds.clear();
        this.expiry.clear();
        this.recovery.reset();
    }
}
