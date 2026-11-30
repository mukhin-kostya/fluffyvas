import { requireValue, ServiceFault } from '../../shared/primitives.js';
import type { ErrorCode } from '../../shared/primitives.js';
import type { ClientFrame, RoomView } from '../../shared/service-schemas.js';
import { Admission, selected } from './admission.js';
import type { Binding, Role } from './admission.js';
import type { Store } from './store.js';
import type { Grants } from './grants.js';
import type { Peer, SocketHooks } from './socket.js';
import { Drawing } from './drawing.js';
import { Presence } from './presence.js';
import type { Pair } from './presence.js';
import { deadline } from './expiry.js';
const opening = new Set(['create.prepare', 'create.commit', 'room.join', 'room.resume', 'room.end']);
export class RoomService implements SocketHooks {
    readonly admission: Admission;
    readonly presence: Presence;
    readonly drawing: Drawing;
    private readonly pairs = new Map<string, Pair>();
    private readonly timer: ReturnType<typeof setInterval>;
    private stopped = false;
    private blocked: ErrorCode | null = null;
    private cleanupAttempt = 0;
    private retryAt = 0;
    constructor(readonly store: Store, readonly grants: Grants) {
        this.admission = new Admission(store, grants);
        this.drawing = new Drawing(store, grants);
        this.admission.purge();
        this.presence = new Presence(store, grants, id => this.pairs.get(id));
        this.timer = setInterval(() => this.tick(), 1000);
        this.timer.unref();
    }
    frame(peer: Peer, frame: ClientFrame): undefined {
        try {
            requireValue(!this.stopped, 'SERVICE_UNAVAILABLE');
            if (this.blocked)
                throw new ServiceFault(this.blocked);
            this.grants.checkClock();
            requireValue(opening.has(frame.type) === (frame.messageNo === 1), 'PROTOCOL_VIOLATION');
            switch (frame.type) {
                case 'create.prepare': {
                    const grant = this.admission.prepare(frame.payload);
                    peer.bind();
                    peer.send('create.prepared', { grant }, frame.messageNo);
                    peer.end();
                    return;
                }
                case 'create.commit':
                    this.bind(peer, this.admission.commit(frame.roomId!, frame.payload), frame);
                    return;
                case 'room.join':
                    this.bind(peer, this.admission.join(frame.roomId!, frame.payload), frame);
                    return;
                case 'room.resume':
                    this.bind(peer, this.admission.resume(frame.roomId!, frame.payload), frame);
                    return;
                case 'room.end': {
                    const result = this.admission.end(frame.roomId!, frame.payload);
                    peer.bind(frame.payload.memberId);
                    this.terminate(frame.roomId!);
                    peer.send('room.ended', result, frame.messageNo);
                    peer.end();
                    return;
                }
                case 'sync.request': {
                    const binding = this.current(peer);
                    peer.send('room.snapshot', { view: this.view(binding) }, frame.messageNo);
                    return;
                }
                case 'sync.applied':
                    this.current(peer);
                    this.presence.applied(peer, frame.payload.checkpoint);
                    this.confirm(peer.roomId!);
                    peer.send('ack', { requestType: 'sync.applied' }, frame.messageNo);
                    return;
                case 'presence.request':
                    this.current(peer);
                    this.presence.request(peer, frame.messageNo, frame.payload.nonce);
                    return;
                case 'presence.answer':
                    this.current(peer);
                    this.presence.answer(peer, frame.payload);
                    peer.send('ack', { requestType: 'presence.answer' }, frame.messageNo);
                    return;
                case 'draw.propose': {
                    this.current(peer);
                    const result = this.drawing.propose(peer.roomId!, peer.memberId!, frame.payload, () => { this.current(peer); return this.presence.ready(peer.roomId!); });
                    if (result.type === 'canvas.obsolete') {
                        peer.send(result.type, result.payload, frame.messageNo);
                        return;
                    }
                    if (result.patch) {
                        const pair = this.pairs.get(peer.roomId!);
                        for (const target of [pair?.creator, pair?.partner])
                            if (target && !target.closed)
                                target.send('canvas.patch', result.patch);
                    }
                    peer.send('canvas.accepted', result.payload, frame.messageNo);
                    return;
                }
            }
        }
        catch (error) {
            const code = error instanceof ServiceFault ? error.code : 'STORAGE_FAILED';
            peer.error(frame, code);
            if (code === 'STORAGE_FAILED' || code === 'CLOCK_UNSAFE') {
                this.block(code);
                return;
            }
            if (code === 'ROOM_UNAVAILABLE' && peer.memberId && peer.roomId) {
                const pair = this.pairs.get(peer.roomId);
                if (pair && (pair.creator === peer || pair.partner === peer)) {
                    for (const id of this.admission.purge())
                        this.terminate(id);
                    if (!this.store.getRoom(peer.roomId))
                        this.terminate(peer.roomId);
                }
            }
            if (peer.memberId && ['PROTOCOL_VIOLATION', 'STATE_MISMATCH', 'RATE_LIMITED', 'INVALID_INPUT'].includes(code)) {
                peer.fail(code);
                return;
            }
            if (!peer.authenticated)
                peer.end();
        }
    }
    private bind(peer: Peer, binding: Binding, request: ClientFrame): void {
        const id = binding.room.roomId;
        let pair = this.pairs.get(id);
        if (!pair) {
            pair = { creator: null, partner: null };
            this.pairs.set(id, pair);
        }
        this.presence.invalidate(id);
        const old = pair[binding.role];
        if (old && old !== peer)
            old.close();
        pair[binding.role] = peer;
        peer.bind(binding.member.memberId, binding.member.lastAttempt);
        peer.send('room.opened', { memberId: binding.member.memberId, role: binding.role, connectionAttempt: binding.member.lastAttempt, view: this.view(binding) }, request.messageNo);
        this.notify(id, binding.room.partner ? 'synchronizing' : 'waiting', null);
    }
    current(peer: Peer): Binding {
        const roomId = peer.roomId;
        requireValue(roomId && peer.memberId && peer.attempt !== null && !peer.closed, 'PROTOCOL_VIOLATION');
        const pair = this.pairs.get(roomId);
        requireValue(pair && (pair.creator === peer || pair.partner === peer), 'ATTEMPT_SUPERSEDED');
        const now = this.grants.checkClock(), room = this.store.getRoom(roomId);
        requireValue(room && room.lastSeenWall <= now && deadline(room) > now, 'ROOM_UNAVAILABLE');
        const binding = selected(room, peer.memberId);
        requireValue(binding.member.lastAttempt === peer.attempt, 'ATTEMPT_SUPERSEDED');
        return { room, ...binding };
    }
    private view(binding: Binding): RoomView {
        const now = this.grants.checkClock(), room = binding.room;
        requireValue(deadline(room) > now, 'ROOM_UNAVAILABLE');
        return { phase: binding.member.retryRequired ? 'error' : room.partner ? 'synchronizing' : 'waiting', creatorId: room.creator.memberId, partnerId: room.partner?.memberId ?? null, head: room.head, confirmed: room.confirmed, creatorReceipt: room.creator.lastReceipt, partnerReceipt: room.partner?.lastReceipt ?? null, invitationRemainingMs: room.invitationHash === null ? 0 : Math.max(0, room.invitationExpiresAt - now), pairingRemainingMs: room.joinDeadline === null ? 0 : Math.max(0, room.joinDeadline - now), recoveryRemainingMs: room.recoveryUntil === null ? 0 : Math.max(0, room.recoveryUntil - now), retryRequired: binding.member.retryRequired };
    }
    private notify(roomId: string, state: 'waiting' | 'synchronizing' | 'reconnecting' | 'error', code: ErrorCode | null): void {
        const room = this.store.getRoom(roomId), pair = this.pairs.get(roomId);
        if (!room || !pair)
            return;
        const now = this.grants.checkClock();
        if (deadline(room) <= now)
            return;
        for (const peer of [pair.creator, pair.partner])
            if (peer && !peer.closed) {
                const retry = peer.memberId === room.creator.memberId ? room.creator.retryRequired : room.partner?.retryRequired === true;
                peer.send('room.state', { state: retry ? 'error' : state, code: retry && code === 'PARTNER_UNAVAILABLE' ? null : code, invitationRemainingMs: room.invitationHash === null ? 0 : Math.max(0, room.invitationExpiresAt - now), recoveryRemainingMs: room.recoveryUntil === null ? 0 : Math.max(0, room.recoveryUntil - now) });
            }
    }
    private confirm(roomId: string): void {
        const pair = this.pairs.get(roomId);
        if (!pair?.creator || !pair.partner)
            return;
        const checkpoint = this.drawing.confirm(roomId, this.presence.appliedCheckpoint(pair.creator), this.presence.appliedCheckpoint(pair.partner));
        if (checkpoint)
            for (const target of [pair.creator, pair.partner])
                if (!target.closed)
                    target.send('canvas.confirmed', { checkpoint });
    }
    private terminate(roomId: string): void {
        this.drawing.forget(roomId);
        const pair = this.pairs.get(roomId);
        this.pairs.delete(roomId);
        if (pair)
            for (const peer of [pair.creator, pair.partner])
                peer?.clearSession();
        this.presence.forget(roomId, false);
        if (!pair)
            return;
        for (const peer of [pair.creator, pair.partner])
            if (peer && !peer.closed) {
                peer.send('room.ended', { outcome: 'deleted' });
                peer.end();
            }
    }
    closed(peer: Peer): undefined {
        if (this.stopped || !peer.roomId)
            return;
        const pair = this.pairs.get(peer.roomId);
        if (!pair)
            return;
        const role: Role | null = pair.creator === peer ? 'creator' : pair.partner === peer ? 'partner' : null;
        if (!role)
            return;
        pair[role] = null;
        try {
            this.presence.invalidate(peer.roomId);
            this.notify(peer.roomId, 'reconnecting', 'PARTNER_UNAVAILABLE');
        }
        catch {
            this.block('STORAGE_FAILED');
        }
    }
    failed(peer: Peer, code: ErrorCode): undefined {
        if (this.stopped || !peer.roomId || !peer.memberId)
            return;
        const pair = this.pairs.get(peer.roomId);
        if (!pair || (pair.creator !== peer && pair.partner !== peer))
            return;
        try {
            this.presence.invalidate(peer.roomId, code);
            if (['PROTOCOL_VIOLATION', 'INVALID_INPUT', 'STATE_MISMATCH', 'RATE_LIMITED'].includes(code))
                this.store.transaction(() => {
                    const room = this.current(peer).room;
                    room.creator.retryRequired = true;
                    if (room.partner)
                        room.partner.retryRequired = true;
                    room.lastSeenWall = this.grants.checkClock();
                    this.store.putRoom(room);
                });
            this.notify(peer.roomId, 'error', code);
        }
        catch {
            this.block('STORAGE_FAILED');
        }
    }
    private block(code: ErrorCode): void {
        if (this.blocked)
            return;
        this.blocked = code;
        this.cleanupAttempt = 0;
        this.retryAt = performance.now() + 2000;
        for (const pair of this.pairs.values())
            for (const peer of [pair.creator, pair.partner])
                peer?.close();
    }
    private tick(): void {
        if (this.stopped)
            return;
        if (this.blocked) {
            const delays = [2000, 4000, 8000, 16000, 30000];
            if (this.blocked === 'CLOCK_UNSAFE' || this.cleanupAttempt >= delays.length || performance.now() < this.retryAt)
                return;
            try {
                for (const id of this.admission.purge())
                    this.terminate(id);
                this.blocked = null;
            }
            catch {
                this.cleanupAttempt++;
                this.retryAt = performance.now() + (delays[this.cleanupAttempt] ?? 30000);
            }
            return;
        }
        try {
            for (const id of this.admission.purge())
                this.terminate(id);
            this.presence.tick();
        }
        catch (error) {
            this.block(error instanceof ServiceFault ? error.code : 'STORAGE_FAILED');
        }
    }
    close(): void {
        if (this.stopped)
            return;
        this.stopped = true;
        clearInterval(this.timer);
        this.presence.close();
        for (const pair of this.pairs.values())
            for (const peer of [pair.creator, pair.partner])
                peer?.close();
        this.pairs.clear();
    }
}
