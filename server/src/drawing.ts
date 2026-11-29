import type { Store } from './store.js';
import type { Grants } from './grants.js';
import { selected } from './admission.js';
import { deadline } from './expiry.js';
import { Bucket } from './limits.js';
import { operationHash } from '../../shared/canonical.js';
import { applyCells } from '../../shared/grid.js';
import { operation } from '../../shared/service-schemas.js';
import type { Operation, ServerFrame } from '../../shared/service-schemas.js';
import { requireValue } from '../../shared/primitives.js';
import type { Checkpoint } from '../../shared/primitives.js';
import type { RoomRecord } from './records.js';
type Payload<T extends ServerFrame['type']> = Extract<ServerFrame, {
    type: T;
}>['payload'];
type Result = {
    type: 'canvas.accepted';
    payload: Payload<'canvas.accepted'>;
    patch: Payload<'canvas.patch'> | null;
} | {
    type: 'canvas.obsolete';
    payload: Payload<'canvas.obsolete'>;
    patch: null;
};
const same = (a: Checkpoint, b: Checkpoint) => a.revision === b.revision && a.hash === b.hash;
export class Drawing {
    private readonly budgets = new Map<string, Bucket>();
    constructor(private readonly store: Store, private readonly grants: Grants) { }
    private current(roomId: string): RoomRecord { const now = this.grants.checkClock(), r = this.store.getRoom(roomId); requireValue(r && deadline(r) > now && r.lastSeenWall <= now, 'ROOM_UNAVAILABLE'); return r; }
    propose(roomId: string, memberId: string, value: Operation, ready: () => boolean): Result {
        const op = operation(value);
        requireValue(op.operationDigest === operationHash(roomId, memberId, op.counter, op.operationId, op.cells), 'STATE_MISMATCH');
        return this.store.transaction(() => {
            const room = this.current(roomId), { member } = selected(room, memberId), receipt = member.lastReceipt;
            if (op.counter < member.lastCounter)
                return { type: 'canvas.obsolete', payload: { counter: op.counter, lastCounter: member.lastCounter }, patch: null };
            if (op.counter === member.lastCounter) {
                requireValue(receipt && op.operationId === receipt.operationId && op.operationDigest === receipt.operationDigest, 'STATE_MISMATCH');
                return { type: 'canvas.accepted', payload: { counter: op.counter, operationId: op.operationId, operationDigest: op.operationDigest, revision: receipt.revision, hash: receipt.hash, shared: receipt.revision <= room.confirmed.revision }, patch: null };
            }
            requireValue(op.counter === member.lastCounter + 1 && member.lastCounter < Number.MAX_SAFE_INTEGER && room.head.revision < Number.MAX_SAFE_INTEGER, 'STATE_MISMATCH');
            requireValue(room.phase === 'established' && !room.creator.retryRequired && !room.partner!.retryRequired && ready(), 'STATE_MISMATCH');
            requireValue(!receipt || receipt.revision <= room.confirmed.revision, 'STATE_MISMATCH');
            const key = `${roomId}.${memberId}`;
            let budget = this.budgets.get(key);
            if (!budget) {
                budget = new Bucket(256, 512);
                this.budgets.set(key, budget);
            }
            requireValue(budget.take(op.cells.length), 'RATE_LIMITED');
            const base = { revision: room.head.revision, hash: room.head.hash }, head = applyCells(roomId, room.head, op.cells);
            member.lastCounter = op.counter;
            member.lastReceipt = { ...op, revision: head.revision, hash: head.hash };
            room.head = head;
            room.lastSeenWall = this.grants.checkClock();
            this.store.putRoom(room);
            return { type: 'canvas.accepted', payload: { counter: op.counter, operationId: op.operationId, operationDigest: op.operationDigest, revision: head.revision, hash: head.hash, shared: false }, patch: { base, head: { revision: head.revision, hash: head.hash }, memberId, operation: op } };
        });
    }
    confirm(roomId: string, creator: Checkpoint | null, partner: Checkpoint | null): Checkpoint | null {
        if (!creator || !partner)
            return null;
        return this.store.transaction(() => {
            const room = this.current(roomId), target = Math.min(creator.revision, partner.revision);
            if (target <= room.confirmed.revision)
                return null;
            const known = [room.head, room.confirmed, ...[room.creator.lastReceipt, room.partner?.lastReceipt].filter((r): r is NonNullable<typeof r> => r != null)];
            requireValue(known.some(c => same(c, creator)) && known.some(c => same(c, partner)), 'STATE_MISMATCH');
            const receipts = [room.creator.lastReceipt, room.partner?.lastReceipt].filter((r): r is NonNullable<typeof r> => r != null && r.cells !== null).sort((a, b) => a.revision - b.revision);
            let grid = room.confirmed;
            for (const r of receipts) {
                if (r.revision > target)
                    break;
                requireValue(r.revision === grid.revision + 1, 'STATE_MISMATCH');
                grid = applyCells(roomId, grid, r.cells!);
                requireValue(grid.hash === r.hash, 'STATE_MISMATCH');
                r.cells = null;
            }
            requireValue(grid.revision === target, 'STATE_MISMATCH');
            room.confirmed = grid;
            room.lastSeenWall = this.grants.checkClock();
            this.store.putRoom(room);
            return { revision: grid.revision, hash: grid.hash };
        });
    }
    forget(roomId: string): void { for (const key of this.budgets.keys())
        if (key.startsWith(roomId + '.'))
            this.budgets.delete(key); }
}
