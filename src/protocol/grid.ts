import { PIXEL_COUNT } from './constants.js';
import { snapshotDigest } from './digests.js';
import type { Cells, CommittedSnapshot, LastOperations, State } from './model.js';
import { validatePeerMessage } from './peer-validation.js';
import { requireValid, uint } from './validation.js';

export async function blankSnapshot(sessionId: string): Promise<CommittedSnapshot> {
  const grid = new Uint8Array(PIXEL_COUNT);
  const state = { revision: 0, ownerWatermark: 0, guestWatermark: 0 };
  return { ...state, hash: await snapshotDigest(sessionId, state, grid), grid,
    lastOperations: { owner: null, guest: null } };
}
export async function committedSnapshot(sessionId: string, state: State, grid: Uint8Array, lastOperations: LastOperations): Promise<CommittedSnapshot> {
  const metadata = { revision: state.revision, hash: state.hash, ownerWatermark: state.ownerWatermark, guestWatermark: state.guestWatermark };
  validatePeerMessage({ v: 1, type: 'sync.snapshot', sessionId, generation: 0, messageNo: 1,
    payload: { state: metadata, lastOperations, pixels: gridToPixels(grid) } });
  requireValid(await snapshotDigest(sessionId, metadata, grid) === metadata.hash);
  return { ...metadata, grid: grid.slice(), lastOperations: structuredClone(lastOperations) };
}
export function applyCells(base: Uint8Array, cells: Cells): Uint8Array {
  requireValid(base.length === PIXEL_COUNT && base.every(c => c <= 7) && cells.length > 0 && cells.length <= 128);
  const grid = base.slice();
  for (const [index, color] of cells) {
    requireValid(uint(index) && index < PIXEL_COUNT && uint(color) && color < 8);
    grid[index] = color;
  }
  return grid;
}
export function gridToPixels(grid: Uint8Array): string {
  requireValid(grid.length === PIXEL_COUNT && grid.every(c => c <= 7));
  return Array.from(grid).join('');
}
export function pixelsToGrid(pixels: string): Uint8Array<ArrayBuffer> {
  requireValid(/^[0-7]{4096}$/.test(pixels));
  return Uint8Array.from(pixels, c => c.charCodeAt(0) - 48);
}
export function sameState(a: State, b: State): boolean {
  return a.revision === b.revision && a.hash === b.hash &&
    a.ownerWatermark === b.ownerWatermark && a.guestWatermark === b.guestWatermark;
}
