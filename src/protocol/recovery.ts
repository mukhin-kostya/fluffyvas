import type { CommittedSnapshot, LastOperations, PeerPayloads, PreparedSnapshot, Session } from './model.js';
import { validatePeerMessage } from './peer-validation.js';
import { sameState } from './grid.js';
import { commitCandidate, wireState } from './sequencer.js';
import { requireValid } from './validation.js';
import { DomainError } from './errors.js';
const sameStamps = (a: LastOperations, b: LastOperations) => JSON.stringify(a) === JSON.stringify(b);
export function recoverySummary(session: Session): PeerPayloads['sync.summary'] {
  const p = session.prepared;
  return { committed: wireState(session.committed), lastOperations: structuredClone(session.committed.lastOperations),
    prepared: p ? { base: { ...wireState(session.committed), revision: p.baseRevision, hash: p.baseHash }, next: wireState(p),
      actorId: p.operation.actorId, operation: { counter: p.operation.counter, operationId: p.operation.operationId, operationDigest: p.operation.operationDigest } } : null };
}
function checkPrepared(session: Session, peer: PeerPayloads['sync.summary']): void {
  const p = peer.prepared; if (!p) return;
  const owner = p.actorId === session.ownerParticipantId;
  requireValid(owner || p.actorId === session.guestParticipantId);
  requireValid(sameState(p.base, peer.committed) && p.next.revision === peer.committed.revision + 1 &&
    p.next.ownerWatermark === (owner ? p.operation.counter : peer.committed.ownerWatermark) &&
    p.next.guestWatermark === (owner ? peer.committed.guestWatermark : p.operation.counter) &&
    p.operation.counter > (owner ? peer.committed.ownerWatermark : peer.committed.guestWatermark));
}
function assertAhead(session: Session, higher: CommittedSnapshot, lower: PeerPayloads['sync.summary']): void {
  const p = lower.prepared; requireValid(p && sameState(p.next, higher));
  const owner = p.actorId === session.ownerParticipantId;
  const expected: LastOperations = { ...lower.lastOperations, [owner ? 'owner' : 'guest']: p.operation };
  requireValid(sameStamps(higher.lastOperations, expected));
}
export async function reconcile(session: Session, supplied: PeerPayloads['sync.summary']): Promise<{ committed: CommittedSnapshot; discarded: boolean }> {
  try {
    const checked = validatePeerMessage({ v: 1, type: 'sync.summary', sessionId: session.sessionId, generation: 0, messageNo: 1, payload: supplied });
    requireValid(checked.type === 'sync.summary'); const peer = checked.payload, local = session.committed;
    checkPrepared(session, peer);
    if (peer.committed.revision === local.revision) {
      requireValid(sameState(peer.committed, local) && sameStamps(peer.lastOperations, local.lastOperations));
      return { committed: local, discarded: !!session.prepared || !!peer.prepared };
    }
    if (session.role === 'owner') {
      requireValid(local.revision === peer.committed.revision + 1); assertAhead(session, local, peer);
      return { committed: local, discarded: !!session.prepared };
    }
    requireValid(peer.committed.revision === local.revision + 1 && session.prepared);
    const next = await commitCandidate(session, session.prepared as PreparedSnapshot);
    requireValid(sameState(next, peer.committed) && sameStamps(next.lastOperations, peer.lastOperations));
    return { committed: next, discarded: false };
  } catch { throw new DomainError('STATE_MISMATCH'); }
}
