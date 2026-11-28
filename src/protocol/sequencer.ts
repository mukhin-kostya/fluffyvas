import type { CommittedSnapshot, Operation, PreparedSnapshot, Session, State, TransactionAck } from './model.js';
import { validateOperation } from './peer-validation.js';
import { operationDigest, snapshotDigest } from './digests.js';
import { applyCells, committedSnapshot, sameState } from './grid.js';
import { positive, requireValid } from './validation.js';
export function wireState(value: State): State { return { revision: value.revision, hash: value.hash, ownerWatermark: value.ownerWatermark, guestWatermark: value.guestWatermark }; }
export function sameOperation(a: Operation, b: Operation): boolean {
  return a.actorId === b.actorId && a.counter === b.counter && a.operationId === b.operationId && a.operationDigest === b.operationDigest &&
    a.cells.length === b.cells.length && a.cells.every(([index, color], i) => b.cells[i]?.[0] === index && b.cells[i]?.[1] === color);
}
export async function classifyOperation(session: Session, value: Operation): Promise<'new' | 'duplicate' | 'stale'> {
  const op = validateOperation(value), owner = op.actorId === session.ownerParticipantId;
  requireValid(owner || op.actorId === session.guestParticipantId);
  const watermark = owner ? session.committed.ownerWatermark : session.committed.guestWatermark;
  if (op.counter < watermark) return 'stale';
  requireValid(await operationDigest(session.sessionId, op) === op.operationDigest);
  if (op.counter === watermark) {
    const last = session.committed.lastOperations[owner ? 'owner' : 'guest'];
    requireValid(last && op.operationId === last.operationId && op.operationDigest === last.operationDigest); return 'duplicate';
  }
  const pending = session.prepared?.operation;
  if (pending?.actorId === op.actorId && pending.counter === op.counter) { requireValid(sameOperation(pending, op)); return 'duplicate'; }
  return 'new';
}
export async function prepareOperation(session: Session, operation: Operation): Promise<PreparedSnapshot> {
  requireValid(!session.prepared && await classifyOperation(session, operation) === 'new' && Number.isSafeInteger(session.committed.revision + 1));
  const base = session.committed, grid = applyCells(base.grid, operation.cells), owner = operation.actorId === session.ownerParticipantId;
  const next = { revision: base.revision + 1, ownerWatermark: owner ? operation.counter : base.ownerWatermark,
    guestWatermark: owner ? base.guestWatermark : operation.counter };
  return { ...next, hash: await snapshotDigest(session.sessionId, next, grid), baseRevision: base.revision, baseHash: base.hash,
    operation: structuredClone(operation), grid };
}
export function transactionAck(refMessageNo: number, prepared: PreparedSnapshot): TransactionAck {
  requireValid(positive(refMessageNo)); return { refMessageNo, revision: prepared.revision, hash: prepared.hash,
    operationId: prepared.operation.operationId, operationDigest: prepared.operation.operationDigest };
}
export function matchesAck(ack: TransactionAck, refMessageNo: number, prepared: PreparedSnapshot): boolean {
  return ack.refMessageNo === refMessageNo && ack.revision === prepared.revision && ack.hash === prepared.hash &&
    ack.operationId === prepared.operation.operationId && ack.operationDigest === prepared.operation.operationDigest;
}
export async function commitCandidate(session: Session, prepared: PreparedSnapshot): Promise<CommittedSnapshot> {
  requireValid(prepared.baseRevision === session.committed.revision && prepared.baseHash === session.committed.hash);
  const derived = await prepareOperation({ ...session, prepared: null }, prepared.operation);
  requireValid(sameState(derived, prepared) && derived.grid.every((value, i) => value === prepared.grid[i]));
  const owner = prepared.operation.actorId === session.ownerParticipantId;
  const stamp = { counter: prepared.operation.counter, operationId: prepared.operation.operationId, operationDigest: prepared.operation.operationDigest };
  const lastOperations = { ...session.committed.lastOperations, [owner ? 'owner' : 'guest']: stamp };
  return committedSnapshot(session.sessionId, prepared, derived.grid, lastOperations);
}
