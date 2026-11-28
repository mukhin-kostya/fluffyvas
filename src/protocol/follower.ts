import type { Operation, PeerPayloads, PreparedSnapshot, Session } from './model.js';
import { validateOperation, validateState } from './peer-validation.js';
import { sameState } from './grid.js';
import { prepareOperation, sameOperation } from './sequencer.js';
import { record, requireValid } from './validation.js';
export async function validatePreparation(session: Session, payload: PeerPayloads['prepare'], ownProposal: Operation | null): Promise<PreparedSnapshot> {
  record(payload, ['base', 'next', 'operation']);
  const base = validateState(payload.base), next = validateState(payload.next), operation = validateOperation(payload.operation);
  requireValid(session.role === 'guest' && sameState(base, session.committed));
  if (operation.actorId === session.guestParticipantId) requireValid(ownProposal && sameOperation(operation, ownProposal));
  else requireValid(operation.actorId === session.ownerParticipantId);
  const prepared = await prepareOperation({ ...session, prepared: null }, operation);
  requireValid(sameState(prepared, next)); return prepared;
}
