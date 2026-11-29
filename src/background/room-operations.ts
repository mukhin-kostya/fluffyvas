import type { MemberRecord } from '../identity/room-record.js';
import type { RoomView, Operation } from '../../shared/service-schemas.js';
import type { Cells } from '../../shared/primitives.js';
import { requireValue, cells as validateCells } from '../../shared/primitives.js';
import { operationHash } from '../../shared/canonical.js';
import { randomId } from '../protocol/validation.js';
import { DomainError } from '../protocol/errors.js';
export function reserveOperation(m: MemberRecord, value: Cells, current: () => boolean): Operation {
    const cells = validateCells(value);
    requireValue(current() && !m.retryRequired, 'ATTEMPT_SUPERSEDED');
    if (m.outstanding || m.lastReceipt && m.lastReceipt.revision > m.confirmed.revision)
        throw new DomainError('BUSY');
    requireValue(m.lastCounter < Number.MAX_SAFE_INTEGER, 'STATE_MISMATCH');
    const counter = m.lastCounter + 1, operationId = randomId(), operationDigest = operationHash(m.roomId, m.memberId, counter, operationId, cells);
    const op = { counter, operationId, operationDigest, cells };
    m.outstanding = { ...op, acceptedRevision: null };
    return op;
}
export function reconcileOperation(m: MemberRecord, view: RoomView, replace: boolean): {
    discarded: boolean;
} {
    const r = m.role === 'creator' ? view.creatorReceipt : view.partnerReceipt, counter = r?.counter ?? 0, o = m.outstanding;
    requireValue(view.head.revision >= m.head.revision && view.confirmed.revision >= m.confirmed.revision && counter >= m.lastCounter, 'STATE_MISMATCH');
    if (view.head.revision === m.head.revision)
        requireValue(view.head.hash === m.head.hash, 'STATE_MISMATCH');
    if (view.confirmed.revision === m.confirmed.revision)
        requireValue(view.confirmed.hash === m.confirmed.hash, 'STATE_MISMATCH');
    let discarded = false;
    if (o) {
        if (counter === o.counter) {
            requireValue(r && r.operationId === o.operationId && r.operationDigest === o.operationDigest, 'STATE_MISMATCH');
            o.acceptedRevision = r.revision;
            if (view.confirmed.revision >= r.revision)
                m.outstanding = null;
        }
        else {
            requireValue(counter === m.lastCounter && o.acceptedRevision === null, 'STATE_MISMATCH');
            if (replace) {
                m.outstanding = null;
                discarded = true;
            }
        }
    }
    else
        requireValue(counter === m.lastCounter, 'STATE_MISMATCH');
    if (counter === m.lastCounter && counter > 0)
        requireValue(r && m.lastReceipt && r.operationId === m.lastReceipt.operationId && r.operationDigest === m.lastReceipt.operationDigest && r.revision === m.lastReceipt.revision && r.hash === m.lastReceipt.hash, 'STATE_MISMATCH');
    m.lastCounter = counter;
    m.lastReceipt = r;
    m.head = view.head;
    m.confirmed = view.confirmed;
    return { discarded };
}
import { applyCells } from '../../shared/grid.js';
import { validateRoomView } from '../../shared/view-validation.js';
import type { ServerFrame } from '../../shared/service-schemas.js';
import type { Checkpoint } from '../../shared/primitives.js';
export function applyPatch(roomId: string, current: RoomView, patch: Extract<ServerFrame, {
    type: 'canvas.patch';
}>['payload']): RoomView | null {
    const op = patch.operation;
    requireValue((patch.memberId === current.creatorId || patch.memberId === current.partnerId) && op.operationDigest === operationHash(roomId, patch.memberId, op.counter, op.operationId, op.cells), 'STATE_MISMATCH');
    if (patch.head.revision === current.head.revision && patch.head.hash === current.head.hash)
        return current;
    if (patch.base.revision !== current.head.revision || patch.base.hash !== current.head.hash)
        return null;
    const head = applyCells(roomId, current.head, op.cells);
    requireValue(head.revision === patch.head.revision && head.hash === patch.head.hash, 'STATE_MISMATCH');
    const receipt = { ...op, revision: head.revision, hash: head.hash };
    return validateRoomView(roomId, { ...current, head, ...(patch.memberId === current.creatorId ? { creatorReceipt: receipt } : { partnerReceipt: receipt }) });
}
export function applyConfirmation(roomId: string, current: RoomView, checkpoint: Checkpoint): RoomView {
    if (checkpoint.revision === current.confirmed.revision) {
        requireValue(checkpoint.hash === current.confirmed.hash, 'STATE_MISMATCH');
        return current;
    }
    requireValue(checkpoint.revision > current.confirmed.revision && checkpoint.revision <= current.head.revision, 'STATE_MISMATCH');
    const next = structuredClone(current), pending = [next.creatorReceipt, next.partnerReceipt].filter((r): r is NonNullable<typeof r> => r !== null && r.cells !== null).sort((a, b) => a.revision - b.revision);
    let confirmed = next.confirmed;
    for (const r of pending) {
        if (r.revision > checkpoint.revision)
            break;
        confirmed = applyCells(roomId, confirmed, r.cells!);
        requireValue(confirmed.revision === r.revision && confirmed.hash === r.hash, 'STATE_MISMATCH');
        r.cells = null;
    }
    requireValue(confirmed.revision === checkpoint.revision && confirmed.hash === checkpoint.hash, 'STATE_MISMATCH');
    next.confirmed = confirmed;
    return validateRoomView(roomId, next);
}
