import { gridHash } from './canonical.js';
import { cells as validateCells, gridState, object, positive, identifier, hash, nullable } from './primitives.js';
import type { Cells, GridState } from './primitives.js';
export const receipt = object({ counter: positive, operationId: identifier, operationDigest: hash, revision: positive, hash, cells: nullable(validateCells) });
export type Receipt = ReturnType<typeof receipt>;
export function blankGrid(roomId: string): GridState { const pixels = '0'.repeat(4096); return { revision: 0, pixels, hash: gridHash(roomId, 0, pixels) }; }
export function applyCells(roomId: string, base: GridState, cells: Cells): GridState {
    gridState(base);
    validateCells(cells);
    positive(base.revision + 1);
    const pixels = base.pixels.split('');
    for (const [index, color] of cells)
        pixels[index] = String(color);
    const joined = pixels.join(''), revision = base.revision + 1;
    return { revision, pixels: joined, hash: gridHash(roomId, revision, joined) };
}
