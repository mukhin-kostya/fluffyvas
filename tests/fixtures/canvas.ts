import { CanvasSession } from '../../src/offscreen/canvas.js';
import type { Session, PeerMessage } from '../../src/protocol/model.js';
import { validatePeerMessage } from '../../src/protocol/peer-validation.js';
import { operationDigest } from '../../src/protocol/digests.js';
import { blankSnapshot } from '../../src/protocol/grid.js';
import { DomainError } from '../../src/protocol/errors.js';
import { ManualClock } from './faults.js';
import { ID, ACTOR, OP, HASH } from './protocol.js';
export async function canvasPair(cut: string | null = null) {
  const clock = new ManualClock(), wire: { role: 'owner' | 'guest'; frame: PeerMessage }[] = [];
  const writes: string[] = [], failures: string[] = [];
  const initial: Session = { sessionId: ID, ownerParticipantId: ID, guestParticipantId: ACTOR,
    ownerInstallationId: ID, guestInstallationId: ACTOR, role: 'owner', localFingerprint: HASH, peerFingerprint: HASH,
    established: true, issuedGeneration: 0, lastAuthenticatedGeneration: 0, lastMutualContactWallTime: 1,
    recoveryExpiresAt: 600001, lastSeenWallTime: 1, nextLocalCounter: 1, committed: await blankSnapshot(ID), prepared: null };
  const records: Record<'owner' | 'guest', Session> = { owner: structuredClone(initial), guest: { ...structuredClone(initial), role: 'guest' as const } };
  function driver(role: 'owner' | 'guest') {
    let nextNo = 1;
    return new CanvasSession({
      current: () => records[role], ready: () => true, backpressured: () => false,
      async reserve(cells) {
        const counter = records[role].nextLocalCounter++, actorId = role === 'owner' ? ID : ACTOR;
        const value = { actorId, counter, operationId: OP, cells };
        return { ...value, operationDigest: await operationDigest(ID, value) };
      },
      async persist(committed, prepared) {
        const stage = role + (prepared ? ':prepare' : ':commit');
        if (stage === cut) throw new DomainError('STORAGE_FAILED');
        records[role] = { ...records[role], committed: structuredClone(committed), prepared: structuredClone(prepared) };
        writes.push(stage);
      },
      send(type, payload) {
        // Assertions at the observable wire boundary prove persistence precedes output.
        if (type === 'prepare' || type === 'prepared') {
          if (!records[role].prepared) throw new Error('Preparation sent before persistence');
        }
        if (type === 'commit' || type === 'commit_ack') {
          if (records[role].committed.revision === 0) throw new Error('Decision sent before persistence');
        }
        const messageNo = nextNo++;
        wire.push({ role, frame: validatePeerMessage({ v: 1, type, sessionId: ID, generation: 0, messageNo, payload }) }); return messageNo;
      },
      changed() {}, failed() { failures.push(role); },
    }, clock);
  }
  const owner = driver('owner'), guest = driver('guest');
  const deliver = async () => { const entry = wire.shift(); if (!entry) throw new Error('Missing expected transaction frame');
    await (entry.role === 'owner' ? guest : owner).receive(entry.frame); return entry.frame; };
  const flush = async () => {
    for (let i = 0; i < 1000; i++) {
      if (wire.length) await deliver();
      else if (!owner.unresolved && !guest.unresolved) return;
      else await new Promise(resolve => setTimeout(resolve, 0));
    }
    throw new Error('Transaction did not settle');
  };
  return { owner, guest, records, wire, writes, failures, clock, deliver, flush, close() { owner.stop(); guest.stop(); } };
}
