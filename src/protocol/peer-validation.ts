import { LIMITS } from './constants.js';
import type { Cells, LastOperations, Operation, OperationStamp, PeerMessage, PeerPayloads, PeerType, PreparedSummary, Role, State, TransactionAck } from './model.js';
import { digest, id, palette, parseBoundedJson, positive, record, requireValid, uint } from './validation.js';

export function validateState(value: unknown): State {
  record(value, ['revision', 'hash', 'ownerWatermark', 'guestWatermark']);
  requireValid(uint(value.revision) && digest(value.hash) && uint(value.ownerWatermark) && uint(value.guestWatermark));
  if (value.revision === 0) requireValid(value.ownerWatermark === 0 && value.guestWatermark === 0);
  return { revision: value.revision, hash: value.hash, ownerWatermark: value.ownerWatermark, guestWatermark: value.guestWatermark };
}
export function validateCells(value: unknown): Cells {
  requireValid(Array.isArray(value) && value.length >= 1 && value.length <= LIMITS.batchCells);
  return value.map((cell: unknown) => {
    requireValid(Array.isArray(cell) && cell.length === 2 && uint(cell[0]) && cell[0] < 4096 && palette(cell[1]));
    return [cell[0], cell[1]] as const;
  });
}
function stamp(value: unknown): OperationStamp {
  record(value, ['counter', 'operationId', 'operationDigest']);
  requireValid(positive(value.counter) && id(value.operationId) && digest(value.operationDigest));
  return { counter: value.counter, operationId: value.operationId, operationDigest: value.operationDigest };
}
function lastOperations(value: unknown, state: State): LastOperations {
  record(value, ['owner', 'guest']);
  const owner = value.owner === null ? null : stamp(value.owner);
  const guest = value.guest === null ? null : stamp(value.guest);
  requireValid(owner === null ? state.ownerWatermark === 0 : owner.counter === state.ownerWatermark);
  requireValid(guest === null ? state.guestWatermark === 0 : guest.counter === state.guestWatermark);
  return { owner, guest };
}
export function validateOperation(value: unknown): Operation {
  record(value, ['actorId', 'counter', 'operationId', 'operationDigest', 'cells']);
  requireValid(id(value.actorId) && positive(value.counter) && id(value.operationId) && digest(value.operationDigest));
  return { actorId: value.actorId, counter: value.counter, operationId: value.operationId,
    operationDigest: value.operationDigest, cells: validateCells(value.cells) };
}
function preparedSummary(value: unknown): PreparedSummary {
  record(value, ['base', 'next', 'actorId', 'operation']);
  const base = validateState(value.base), next = validateState(value.next), operation = stamp(value.operation);
  requireValid(id(value.actorId) && next.revision === base.revision + 1);
  const ownerChanged = next.ownerWatermark > base.ownerWatermark && next.ownerWatermark === operation.counter && next.guestWatermark === base.guestWatermark;
  const guestChanged = next.guestWatermark > base.guestWatermark && next.guestWatermark === operation.counter && next.ownerWatermark === base.ownerWatermark;
  requireValid(ownerChanged || guestChanged);
  return { base, next, actorId: value.actorId, operation };
}
function ack(value: unknown): TransactionAck {
  record(value, ['refMessageNo', 'revision', 'hash', 'operationId', 'operationDigest']);
  requireValid(positive(value.refMessageNo) && positive(value.revision) && digest(value.hash) && id(value.operationId) && digest(value.operationDigest));
  return { refMessageNo: value.refMessageNo, revision: value.revision, hash: value.hash,
    operationId: value.operationId, operationDigest: value.operationDigest };
}
type Validators = { [K in PeerType]: (value: unknown) => PeerPayloads[K] };
const validators: Validators = {
  hello(value) {
    record(value, ['role', 'participantId', 'peerParticipantId', 'fingerprint', 'peerFingerprint', 'offerHash', 'readyChallenge']);
    requireValid((value.role === 'owner' || value.role === 'guest') && id(value.participantId) && id(value.peerParticipantId) &&
      digest(value.fingerprint) && digest(value.peerFingerprint) && digest(value.offerHash) && id(value.readyChallenge));
    return { role: value.role, participantId: value.participantId, peerParticipantId: value.peerParticipantId,
      fingerprint: value.fingerprint, peerFingerprint: value.peerFingerprint, offerHash: value.offerHash, readyChallenge: value.readyChallenge };
  },
  'sync.summary'(value) {
    record(value, ['committed', 'lastOperations', 'prepared']);
    const committed = validateState(value.committed);
    return { committed, lastOperations: lastOperations(value.lastOperations, committed),
      prepared: value.prepared === null ? null : preparedSummary(value.prepared) };
  },
  'sync.snapshot'(value) {
    record(value, ['state', 'lastOperations', 'pixels']);
    requireValid(typeof value.pixels === 'string' && /^[0-7]{4096}$/.test(value.pixels));
    const state = validateState(value.state);
    return { state, lastOperations: lastOperations(value.lastOperations, state), pixels: value.pixels };
  },
  'sync.applied'(value) { record(value, ['state']); return { state: validateState(value.state) }; },
  ready(value) {
    record(value, ['state', 'challengeResponse']); requireValid(id(value.challengeResponse));
    return { state: validateState(value.state), challengeResponse: value.challengeResponse };
  },
  proposal: validateOperation,
  prepare(value) {
    record(value, ['base', 'next', 'operation']);
    const base = validateState(value.base), next = validateState(value.next), operation = validateOperation(value.operation);
    requireValid(next.revision === base.revision + 1);
    const ownerChanged = next.ownerWatermark > base.ownerWatermark && next.ownerWatermark === operation.counter && next.guestWatermark === base.guestWatermark;
    const guestChanged = next.guestWatermark > base.guestWatermark && next.guestWatermark === operation.counter && next.ownerWatermark === base.ownerWatermark;
    requireValid(ownerChanged || guestChanged);
    return { base, next, operation };
  },
  prepared: ack,
  commit: ack,
  commit_ack: ack,
  ping(value) { record(value, ['nonce']); requireValid(id(value.nonce)); return { nonce: value.nonce }; },
  pong(value) {
    record(value, ['refMessageNo', 'nonce']); requireValid(positive(value.refMessageNo) && id(value.nonce));
    return { refMessageNo: value.refMessageNo, nonce: value.nonce };
  },
  leave(value) { record(value, []); return {}; },
  reject(value) {
    record(value, ['refMessageNo', 'code', 'operationId']);
    requireValid(positive(value.refMessageNo) &&
      ((value.code === 'STALE_OPERATION' && id(value.operationId)) || (value.code === 'STATE_MISMATCH' && value.operationId === null)));
    return { refMessageNo: value.refMessageNo, code: value.code, operationId: value.operationId };
  },
};
export function validatePeerMessage(value: unknown): PeerMessage {
  record(value, ['v', 'type', 'sessionId', 'generation', 'messageNo', 'payload']);
  requireValid(value.v === 1 && typeof value.type === 'string' && Object.hasOwn(validators, value.type) &&
    id(value.sessionId) && uint(value.generation) && positive(value.messageNo));
  const type = value.type as PeerType;
  const payload = validators[type](value.payload);
  // Each branch above constructs a new exact typed payload; this assertion joins its discriminant.
  return { v: 1, type, sessionId: value.sessionId, generation: value.generation,
    messageNo: value.messageNo, payload } as PeerMessage;
}
export function decodePeerFrame(value: unknown): PeerMessage {
  requireValid(typeof value === 'string');
  return validatePeerMessage(parseBoundedJson(value, {
    bytes: LIMITS.peerBytes, depth: 5, tokens: 2048, properties: 12, keyLength: 32, stringLength: 4096,
  }));
}
export function canonicalPeerFrame(frame: PeerMessage): string {
  return JSON.stringify(validatePeerMessage(frame));
}
export function validatePeerContext(frame: PeerMessage, sessionId: string, generation: number, peerRole: Role): void {
  requireValid(frame.sessionId === sessionId && frame.generation === generation);
  if (frame.type === 'proposal' || frame.type === 'prepared' || frame.type === 'commit_ack') requireValid(peerRole === 'guest');
  if (frame.type === 'prepare' || frame.type === 'commit' || frame.type === 'sync.snapshot') requireValid(peerRole === 'owner');
  if (frame.type === 'hello') requireValid(frame.payload.role === peerRole);
  if (frame.type === 'reject' && frame.payload.code === 'STALE_OPERATION') requireValid(peerRole === 'owner');
}
