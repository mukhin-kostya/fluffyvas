import { LocalDatabase } from './database.js';
import type { Cells, Operation, Session } from '../protocol/model.js';
import { DomainError } from '../protocol/errors.js';
import { operationDigest } from '../protocol/digests.js';
import { positive, randomId, requireValid } from '../protocol/validation.js';
export class OperationStore {
  constructor(private readonly database: LocalDatabase, private readonly current: () => Session,
    private readonly updated: (session: Session) => void, private readonly authorized: () => boolean) {}
  async reserve(cells: Cells): Promise<Operation> {
    if (!this.authorized()) throw new DomainError('STALE_ATTEMPT');
    const expected = this.current();
    const reserved = await this.database.atomic(draft => {
      const session = draft.session as Session | undefined;
      requireValid(session && session.sessionId === expected.sessionId && session.role === expected.role &&
        session.lastAuthenticatedGeneration === expected.lastAuthenticatedGeneration && session.established && this.authorized() &&
        positive(session.nextLocalCounter) && session.nextLocalCounter < Number.MAX_SAFE_INTEGER);
      const counter = session.nextLocalCounter;
      const next = { ...session, nextLocalCounter: counter + 1 }; draft.session = next;
      return { counter, session: next };
    });
    if (!this.authorized() || this.current().sessionId !== expected.sessionId) throw new DomainError('STALE_ATTEMPT');
    this.updated(reserved.session);
    const value = { actorId: expected.role === 'owner' ? expected.ownerParticipantId : expected.guestParticipantId,
      counter: reserved.counter, operationId: randomId(), cells: structuredClone(cells) };
    const operationDigestValue = await operationDigest(expected.sessionId, value);
    if (!this.authorized()) throw new DomainError('STALE_ATTEMPT');
    return { ...value, operationDigest: operationDigestValue };
  }
}
