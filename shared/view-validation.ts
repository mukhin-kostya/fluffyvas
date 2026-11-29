import { roomView } from './service-schemas.js';
import { requireValue } from './primitives.js';
import { gridHash, operationHash } from './canonical.js';
import { applyCells } from './grid.js';
export function validateRoomView(roomId: string, value: unknown) {
    const view = roomView(value), { head, confirmed } = view;
    requireValue(view.partnerId !== view.creatorId && head.hash === gridHash(roomId, head.revision, head.pixels) && confirmed.hash === gridHash(roomId, confirmed.revision, confirmed.pixels) && head.revision >= confirmed.revision && head.revision - confirmed.revision <= 2, 'STATE_MISMATCH');
    const pending: {
        memberId: string;
        receipt: NonNullable<typeof view.creatorReceipt>;
    }[] = [];
    for (const [memberId, r] of [[view.creatorId, view.creatorReceipt], [view.partnerId, view.partnerReceipt]] as const) {
        if (!r)
            continue;
        requireValue(memberId !== null && r.revision <= head.revision && (r.cells === null) === (r.revision <= confirmed.revision), 'STATE_MISMATCH');
        if (r.cells) {
            requireValue(r.operationDigest === operationHash(roomId, memberId, r.counter, r.operationId, r.cells), 'STATE_MISMATCH');
            pending.push({ memberId, receipt: r });
        }
    }
    pending.sort((a, b) => a.receipt.revision - b.receipt.revision);
    let grid = confirmed;
    for (const p of pending) {
        requireValue(p.receipt.revision === grid.revision + 1, 'STATE_MISMATCH');
        grid = applyCells(roomId, grid, p.receipt.cells!);
        requireValue(grid.hash === p.receipt.hash, 'STATE_MISMATCH');
    }
    requireValue(grid.revision === head.revision && grid.hash === head.hash && grid.pixels === head.pixels, 'STATE_MISMATCH');
    if (view.partnerId === null)
        requireValue(view.partnerReceipt === null && view.head.revision === 0, 'STATE_MISMATCH');
    return view;
}
