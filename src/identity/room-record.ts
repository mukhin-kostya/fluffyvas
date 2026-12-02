import { object, literal, oneOf, identifier, capability, hash, positive, uint, nullable, bool, gridState, cells, requireValue, list, invitationCode } from '../../shared/primitives.js';
import type { Infer } from '../../shared/primitives.js';
import { grant } from '../../shared/service-schemas.js';
import { receipt } from '../../shared/grid.js';
import { gridHash, operationHash } from '../../shared/canonical.js';
const pendingShape = object({ v: literal(2), kind: oneOf(['create', 'join']), requestId: identifier, installationId: identifier, memberId: identifier, memberToken: capability, invitationSecret: nullable(invitationCode), invitationHash: hash, roomId: nullable(identifier), grant: nullable(grant), createdAtWall: positive, attemptStartedAtWall: positive, workDeadlineWall: positive, safeExpiryWall: positive, lastSeenWall: positive, lastAttempt: uint });
export function pendingAdmission(value: unknown) {
    const p = pendingShape(value);
    requireValue(p.safeExpiryWall <= p.createdAtWall + 600000 && p.safeExpiryWall > p.createdAtWall && p.attemptStartedAtWall >= p.createdAtWall && p.lastSeenWall >= p.createdAtWall && p.workDeadlineWall === Math.min(p.attemptStartedAtWall + 30000, p.safeExpiryWall));
    if (p.kind === 'create') {
        requireValue(p.invitationSecret !== null && (p.grant === null) === (p.roomId === null));
        if (p.grant)
            requireValue(p.grant.roomId === p.roomId && p.grant.requestId === p.requestId && p.grant.memberId === p.memberId && p.grant.installationId === p.installationId && p.grant.invitationHash === p.invitationHash);
    }
    else
        requireValue(p.invitationSecret === null && p.grant === null && p.roomId !== null);
    return p;
}
export type PendingAdmission = Infer<typeof pendingAdmission>;
export const outstandingOperation = object({ counter: positive, operationId: identifier, operationDigest: hash, cells, acceptedRevision: nullable(positive) });
const memberShape = object({ v: literal(2), roomId: identifier, memberId: identifier, installationId: identifier, role: oneOf(['creator', 'partner']), memberToken: capability, lastAttempt: positive, lastCounter: uint, lastReceipt: nullable(receipt), outstanding: nullable(outstandingOperation), safeExpiryWall: positive, lastSeenWall: positive, retryRequired: bool, invitationSecret: nullable(invitationCode), invitationExpiresAt: nullable(positive), head: gridState, confirmed: gridState });
export function memberRecord(value: unknown) {
    const m = memberShape(value);
    requireValue(m.safeExpiryWall <= m.lastSeenWall + 600000 && m.lastCounter <= m.head.revision);
    requireValue(m.head.hash === gridHash(m.roomId, m.head.revision, m.head.pixels) && m.confirmed.hash === gridHash(m.roomId, m.confirmed.revision, m.confirmed.pixels) && m.confirmed.revision <= m.head.revision && m.head.revision - m.confirmed.revision <= 2);
    requireValue((m.lastCounter === 0) === (m.lastReceipt === null));
    if (m.lastReceipt)
        requireValue(m.lastReceipt.counter === m.lastCounter && m.lastReceipt.revision <= m.head.revision && (m.lastReceipt.cells === null) === (m.lastReceipt.revision <= m.confirmed.revision));
    requireValue((m.invitationSecret === null) === (m.invitationExpiresAt === null) && (m.role === 'creator' || m.invitationSecret === null));
    if (m.outstanding) {
        const o = m.outstanding;
        requireValue(o.operationDigest === operationHash(m.roomId, m.memberId, o.counter, o.operationId, o.cells));
        if (o.acceptedRevision === null)
            requireValue(o.counter === m.lastCounter + 1);
        else
            requireValue(o.counter === m.lastCounter && o.acceptedRevision === m.lastReceipt?.revision && o.operationId === m.lastReceipt.operationId && o.operationDigest === m.lastReceipt.operationDigest);
    }
    return m;
}
export type MemberRecord = Infer<typeof memberRecord>;
export const endEntry = object({ roomId: identifier, localEndedAt: positive, rejectUntil: positive, deletion: oneOf(['local-only', 'acknowledged', 'failed']) });
const endedShape = object({ v: literal(2), entries: list(endEntry, 128) });
export function endedRecord(value: unknown) {
    const r = endedShape(value), ids = new Set<string>();
    for (const e of r.entries) {
        requireValue(e.rejectUntil === e.localEndedAt + 600000 && !ids.has(e.roomId));
        ids.add(e.roomId);
    }
    return r;
}
