import { PIXEL_COUNT } from './constants.js';
import type { Operation, State } from './model.js';
import { id, positive, requireValid, uint } from './validation.js';

export async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
}
function rawId(value: string): Uint8Array<ArrayBuffer> {
  requireValid(id(value));
  const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/') + '==');
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
export async function snapshotDigest(sessionId: string,
  state: Pick<State, 'revision' | 'ownerWatermark' | 'guestWatermark'>, grid: Uint8Array): Promise<string> {
  requireValid(uint(state.revision) && uint(state.ownerWatermark) && uint(state.guestWatermark) &&
    grid.length === PIXEL_COUNT && grid.every(c => c <= 7));
  const bytes = new Uint8Array(4 + 16 + 24 + PIXEL_COUNT);
  bytes.set([70, 86, 49, 0]); bytes.set(rawId(sessionId), 4);
  const view = new DataView(bytes.buffer);
  view.setBigUint64(20, BigInt(state.revision)); view.setBigUint64(28, BigInt(state.ownerWatermark));
  view.setBigUint64(36, BigInt(state.guestWatermark)); bytes.set(grid, 44);
  return sha256Hex(bytes);
}
export async function operationDigest(sessionId: string, op: Omit<Operation, 'operationDigest'>): Promise<string> {
  requireValid(positive(op.counter) && op.cells.length > 0 && op.cells.length <= 128);
  const bytes = new Uint8Array(63 + op.cells.length * 3), view = new DataView(bytes.buffer);
  bytes.set([70, 86, 79, 49, 0]); bytes.set(rawId(sessionId), 5); bytes.set(rawId(op.actorId), 21);
  view.setBigUint64(37, BigInt(op.counter)); bytes.set(rawId(op.operationId), 45);
  view.setUint16(61, op.cells.length);
  for (const [i, [index, color]] of op.cells.entries()) {
    requireValid(uint(index) && index < 4096 && uint(color) && color < 8);
    view.setUint16(63 + i * 3, index); view.setUint8(65 + i * 3, color);
  }
  return sha256Hex(bytes);
}
