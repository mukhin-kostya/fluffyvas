import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { cells as validateCells, identifier, positive, pixels as validatePixels, uint } from './primitives.js';
import type { Cells } from './primitives.js';
export const hashBytes = (bytes: Uint8Array): string => bytesToHex(sha256(bytes));
export const hashArray = (value: readonly unknown[]): string => hashBytes(utf8ToBytes(JSON.stringify(value)));
export function gridHash(roomId: string, revision: number, pixels: string): string {
    identifier(roomId);
    uint(revision);
    validatePixels(pixels);
    return hashArray([2, 'grid', roomId, revision, pixels]);
}
export function operationHash(roomId: string, memberId: string, counter: number, operationId: string, cells: Cells): string {
    identifier(roomId);
    identifier(memberId);
    positive(counter);
    identifier(operationId);
    validateCells(cells);
    return hashArray([2, 'operation', roomId, memberId, counter, operationId, cells]);
}
export function sortedJson(value: unknown): string {
    function sorted(v: unknown): unknown {
        if (Array.isArray(v))
            return v.map(sorted);
        if (v !== null && typeof v === 'object')
            return Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted((v as Record<string, unknown>)[k])]));
        return v;
    }
    return JSON.stringify(sorted(value));
}
