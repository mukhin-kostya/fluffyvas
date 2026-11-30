import { requireValue } from '../../shared/primitives.js';
import type { Checkpoint, ErrorCode } from '../../shared/primitives.js';
import type { ClientPayload } from '../../shared/service-schemas.js';
import type { Store } from './store.js';
import type { Grants } from './grants.js';
import { randomId } from './grants.js';
import type { Peer } from './socket.js';
import type { RoomRecord } from './records.js';
import type { Role } from './admission.js';
import { deadline } from './expiry.js';
export interface Pair {
    creator: Peer | null;
    partner: Peer | null;
}
interface Round {
    roundId: string;
    nonce: string;
    issuedAt: number;
    expiresAt: number;
    prefix: Checkpoint;
    connections: {
        creator: string;
        partner: string;
    };
    answered: Set<Role>;
}
interface ProofState {
    applied: Map<string, Checkpoint>;
    synced: Set<string>;
    pending: Map<string, {
        peer: Peer;
        messageNo: number;
        nonce: string;
    }>;
    round: Round | null;
    lease: Round | null;
}
const same = (a: Checkpoint, b: Checkpoint): boolean => a.revision === b.revision && a.hash === b.hash;
export class Presence {
    private readonly states = new Map<string, ProofState>();
    constructor(private readonly store: Store, private readonly grants: Grants, private readonly peers: (roomId: string) => Pair | undefined) { }
    private state(roomId: string): ProofState {
        let state = this.states.get(roomId);
        if (!state) {
            state = { applied: new Map(), synced: new Set(), pending: new Map(), round: null, lease: null };
            this.states.set(roomId, state);
        }
        return state;
    }
    private room(roomId: string): RoomRecord {
        const now = this.grants.checkClock(), room = this.store.getRoom(roomId);
        requireValue(room && deadline(room) > now && room.lastSeenWall <= now, 'ROOM_UNAVAILABLE');
        return room;
    }
    private pair(roomId: string): {
        creator: Peer;
        partner: Peer;
    } | null {
        const pair = this.peers(roomId);
        return pair?.creator && !pair.creator.closed && pair.partner && !pair.partner.closed ? { creator: pair.creator, partner: pair.partner } : null;
    }
    invalidate(roomId: string, code: ErrorCode | null = null): void {
        const state = this.states.get(roomId);
        if (!state)
            return;
        for (const pending of state.pending.values())
            if (!pending.peer.closed && pending.peer.window.isPending(pending.messageNo))
                pending.peer.send('presence.result', { nonce: pending.nonce, ready: false, roundId: null, prefix: null, connections: null, validForMs: 0, recoveryRemainingMs: 0, code }, pending.messageNo);
        state.pending.clear();
        state.applied.clear();
        state.synced.clear();
        state.round = null;
        state.lease = null;
    }
    forget(roomId: string, notify = true): void { if (notify)
        this.invalidate(roomId, 'ROOM_UNAVAILABLE'); this.states.delete(roomId); }
    ready(roomId: string): boolean {
        const now = this.grants.checkClock(), state = this.states.get(roomId), pair = this.pair(roomId), lease = state?.lease;
        if (!pair || !lease || now >= lease.expiresAt || pair.creator.pressured || pair.partner.pressured || lease.connections.creator !== pair.creator.id || lease.connections.partner !== pair.partner.id)
            return false;
        const room = this.room(roomId);
        return !room.creator.retryRequired && !room.partner?.retryRequired && room.phase === 'established';
    }
    applied(peer: Peer, checkpoint: Checkpoint): void {
        const room = this.room(peer.roomId!), state = this.state(room.roomId);
        const known: Checkpoint[] = [room.head, room.confirmed];
        if (room.creator.lastReceipt)
            known.push(room.creator.lastReceipt);
        if (room.partner?.lastReceipt)
            known.push(room.partner.lastReceipt);
        requireValue(known.some(c => same(c, checkpoint)), 'STATE_MISMATCH');
        const previous = state.applied.get(peer.id);
        if (previous && previous.revision >= checkpoint.revision)
            return;
        state.applied.set(peer.id, checkpoint);
        if (same(checkpoint, room.head))
            state.synced.add(peer.id);
        this.start(room.roomId);
    }
    request(peer: Peer, messageNo: number, nonce: string): void {
        const room = this.room(peer.roomId!), state = this.state(room.roomId);
        requireValue(!state.pending.has(peer.id), 'PROTOCOL_VIOLATION');
        state.pending.set(peer.id, { peer, messageNo, nonce });
        this.start(room.roomId);
        if (this.ready(room.roomId)) {
            this.respond(room.roomId);
            return;
        }
        if (!state.round)
            this.respond(room.roomId);
    }
    answer(peer: Peer, payload: ClientPayload<'presence.answer'>): void {
        const room = this.room(peer.roomId!), state = this.state(room.roomId), round = state.round, pair = this.pair(room.roomId), now = this.grants.checkClock();
        if (!round || now >= round.expiresAt || payload.roundId !== round.roundId)
            return;
        requireValue(pair && round.connections.creator === pair.creator.id && round.connections.partner === pair.partner.id, 'STATE_MISMATCH');
        const role = pair.creator.id === peer.id ? 'creator' : pair.partner.id === peer.id ? 'partner' : null;
        requireValue(role && payload.nonce === round.nonce && same(payload.prefix, round.prefix) && state.synced.has(peer.id) && (state.applied.get(peer.id)?.revision ?? -1) >= round.prefix.revision, 'STATE_MISMATCH');
        round.answered.add(role);
        if (round.answered.size !== 2)
            return;
        this.store.transaction(() => {
            const current = this.room(room.roomId);
            requireValue(!current.creator.retryRequired && !current.partner?.retryRequired, 'PROTOCOL_VIOLATION');
            current.phase = 'established';
            current.joinDeadline = null;
            current.lastMutualAt = round.issuedAt;
            current.recoveryUntil = round.issuedAt + 600000;
            current.lastSeenWall = this.grants.checkClock();
            this.store.putRoom(current);
        });
        state.lease = round;
        state.round = null;
        this.respond(room.roomId);
    }
    private start(roomId: string): void {
        const room = this.room(roomId), state = this.state(roomId), pair = this.pair(roomId), now = this.grants.checkClock();
        if (!pair || room.creator.retryRequired || room.partner?.retryRequired || state.round || state.lease && now - state.lease.issuedAt < 2000)
            return;
        if (!state.synced.has(pair.creator.id) || !state.synced.has(pair.partner.id))
            return;
        const prefix = { revision: room.confirmed.revision, hash: room.confirmed.hash };
        if ((state.applied.get(pair.creator.id)?.revision ?? -1) < prefix.revision || (state.applied.get(pair.partner.id)?.revision ?? -1) < prefix.revision)
            return;
        const round: Round = { roundId: randomId(), nonce: randomId(), issuedAt: now, expiresAt: now + 5000, prefix, connections: { creator: pair.creator.id, partner: pair.partner.id }, answered: new Set() };
        state.round = round;
        for (const peer of [pair.creator, pair.partner])
            peer.send('presence.challenge', { roundId: round.roundId, nonce: round.nonce, prefix, connections: round.connections, remainingMs: 5000 });
    }
    private respond(roomId: string): void {
        const room = this.room(roomId), state = this.state(roomId), now = this.grants.checkClock(), ready = this.ready(roomId), lease = state.lease;
        const code = !ready && room.partner && !room.creator.retryRequired && !room.partner.retryRequired && !this.pair(roomId) ? 'PARTNER_UNAVAILABLE' : null;
        for (const pending of state.pending.values()) {
            if (pending.peer.closed || !pending.peer.window.isPending(pending.messageNo))
                continue;
            pending.peer.send('presence.result', { nonce: pending.nonce, ready, roundId: ready ? lease!.roundId : null, prefix: ready ? lease!.prefix : null, connections: ready ? lease!.connections : null, validForMs: ready ? Math.max(0, lease!.expiresAt - now) : 0, recoveryRemainingMs: room.recoveryUntil === null ? 0 : Math.max(0, room.recoveryUntil - now), code }, pending.messageNo);
        }
        state.pending.clear();
    }
    tick(): void {
        const now = this.grants.checkClock();
        for (const [roomId, state] of this.states) {
            const room = this.store.getRoom(roomId);
            if (!room) {
                this.forget(roomId);
                continue;
            }
            if (state.round && now >= state.round.expiresAt) {
                state.round = null;
                this.respond(roomId);
            }
            if (state.lease && now >= state.lease.expiresAt)
                state.lease = null;
            this.start(roomId);
        }
    }
    appliedCheckpoint(peer: Peer): Checkpoint | null { return this.states.get(peer.roomId!)?.applied.get(peer.id) ?? null; }
    close(): void {
        for (const roomId of this.states.keys())
            this.forget(roomId);
    }
}
