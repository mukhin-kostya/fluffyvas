import { INVITATION_TTL_MS } from '../../shared/invitation.js';
import type { Store } from './store.js';
import type { Grants } from './grants.js';
import type { RoomRecord } from './records.js';
export const deadline = (room: RoomRecord): number => room.phase === 'waiting' ? Math.min(room.invitationExpiresAt, room.createdAt + INVITATION_TTL_MS) : room.phase === 'pairing' ? room.joinDeadline! : room.recoveryUntil!;
export function purgeExpired(store: Store, grants: Grants): string[] {
    const now = grants.checkClock(), ended: string[] = [];
    store.transaction(() => {
        for (const room of store.rooms())
            if (room.lastSeenWall > now || deadline(room) <= now) {
                store.deleteRoom(room.roomId);
                ended.push(room.roomId);
            }
        for (const record of store.prepares())
            if (record.expiresAt <= now || record.grant.issuedAt > now)
                store.deletePrepare(record.requestId);
        for (const record of store.ends())
            if (record.rejectUntil <= now || record.endedAt > now)
                store.deleteEnd(record.roomId);
    });
    return ended;
}
export function reservations(store: Store, grants: Grants): {
    rooms: number;
    metadata: number;
} {
    const rooms = store.rooms(), prepares = store.prepares(), ends = store.ends();
    const locators = new Set(rooms.map(room => room.roomId));
    for (const record of prepares)
        if (!record.committed && !store.getEnd(record.grant.roomId) && grants.valid(record.grant))
            locators.add(record.grant.roomId);
    return { rooms: locators.size, metadata: prepares.length + ends.length + locators.size };
}
