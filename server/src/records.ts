import { INVITATION_TTL_MS } from '../../shared/invitation.js';
import { object, literal, identifier, hash, positive, uint, nullable, bool, gridState, oneOf, requireValue, boundedValue } from '../../shared/primitives.js';
import { grant } from '../../shared/service-schemas.js';
import { receipt, applyCells } from '../../shared/grid.js';
import { gridHash, operationHash } from '../../shared/canonical.js';
export const memberSchema = object({ memberId: identifier, installationId: identifier, tokenHash: hash, requestId: identifier, requestHash: hash, lastAttempt: positive, lastCounter: uint, lastReceipt: nullable(receipt), retryRequired: bool });
export type Member = ReturnType<typeof memberSchema>;
const roomSchema = object({ v: literal(2), roomId: identifier, phase: oneOf(['waiting', 'pairing', 'established']), createdAt: positive, invitationExpiresAt: positive, invitationHash: nullable(hash), grantNotAfter: positive, creator: memberSchema, partner: nullable(memberSchema), joinDeadline: nullable(positive), lastMutualAt: nullable(positive), recoveryUntil: nullable(positive), head: gridState, confirmed: gridState, lastSeenWall: positive });
export type RoomRecord = ReturnType<typeof roomSchema>;
export const prepareSchema = object({ requestId: identifier, requestHash: hash, grant, expiresAt: positive, committed: bool });
export type PrepareRecord = ReturnType<typeof prepareSchema>;
export const endSchema = object({ roomId: identifier, creatorId: identifier, partnerId: nullable(identifier), creatorTokenHash: hash, partnerTokenHash: nullable(hash), endedAt: positive, rejectUntil: positive });
export type EndRecord = ReturnType<typeof endSchema>;
export function validatePrepare(v: unknown): PrepareRecord {
    boundedValue(v, 32768);
    const p = prepareSchema(v);
    requireValue(p.requestId === p.grant.requestId && p.expiresAt === p.grant.issuedAt + 600000 && p.grant.notAfter === p.grant.issuedAt + 30000);
    return p;
}
export function validateEnd(v: unknown): EndRecord {
    boundedValue(v, 32768);
    const e = endSchema(v);
    requireValue(e.rejectUntil === e.endedAt + 600000 && (e.partnerId === null) === (e.partnerTokenHash === null));
    return e;
}
export function validateRoom(v: unknown): RoomRecord {
    boundedValue(v, 32768);
    const room = roomSchema(v);
    // Read pre-short-code records without disrupting established membership; waiting expiry is capped separately.
    requireValue((room.invitationExpiresAt === room.createdAt + INVITATION_TTL_MS || room.invitationExpiresAt === room.createdAt + 600000) && room.grantNotAfter > room.createdAt && room.grantNotAfter <= room.createdAt + 30000 && room.lastSeenWall >= room.createdAt);
    for (const grid of [room.head, room.confirmed])
        requireValue(grid.hash === gridHash(room.roomId, grid.revision, grid.pixels) && (grid.revision !== 0 || grid.pixels === '0'.repeat(4096)));
    const total = room.creator.lastCounter + (room.partner?.lastCounter ?? 0);
    requireValue(Number.isSafeInteger(total) && total === room.head.revision);
    requireValue(room.head.revision >= room.confirmed.revision && room.head.revision - room.confirmed.revision <= 2);
    if (room.phase === 'waiting')
        requireValue(room.partner === null && room.invitationHash !== null && room.joinDeadline === null && room.lastMutualAt === null && room.recoveryUntil === null && room.head.revision === 0);
    else
        requireValue(room.partner !== null && room.invitationHash === null);
    if (room.phase === 'pairing')
        requireValue(room.joinDeadline !== null && room.joinDeadline > room.createdAt && room.joinDeadline <= room.invitationExpiresAt + 30000 && room.lastMutualAt === null && room.recoveryUntil === null && room.head.revision === 0);
    if (room.phase === 'established')
        requireValue(room.joinDeadline === null && room.lastMutualAt !== null && room.lastMutualAt >= room.createdAt && room.lastMutualAt <= room.lastSeenWall && room.recoveryUntil === room.lastMutualAt + 600000);
    if (room.partner)
        requireValue(room.creator.memberId !== room.partner.memberId && room.creator.installationId !== room.partner.installationId && room.creator.tokenHash !== room.partner.tokenHash);
    const pending: NonNullable<Member['lastReceipt']>[] = [];
    for (const member of [room.creator, room.partner]) {
        if (!member)
            continue;
        const r = member.lastReceipt;
        requireValue((member.lastCounter === 0) === (r === null));
        if (!r)
            continue;
        requireValue(r.counter === member.lastCounter && r.revision <= room.head.revision);
        if (r.revision > room.confirmed.revision) {
            requireValue(r.cells !== null && r.operationDigest === operationHash(room.roomId, member.memberId, r.counter, r.operationId, r.cells));
            pending.push(r);
        }
        else
            requireValue(r.cells === null);
    }
    pending.sort((a, b) => a.revision - b.revision);
    let grid = room.confirmed;
    for (const r of pending) {
        requireValue(r.revision === grid.revision + 1 && r.cells !== null);
        grid = applyCells(room.roomId, grid, r.cells);
        requireValue(grid.hash === r.hash);
    }
    requireValue(grid.revision === room.head.revision && grid.hash === room.head.hash);
    return room;
}
