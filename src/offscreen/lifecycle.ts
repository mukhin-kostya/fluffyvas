import { LocalDatabase } from '../identity/database.js';
import { addEndMarker } from '../identity/replay-markers.js';
import { id as validId } from '../protocol/validation.js';
import { DomainError } from '../protocol/errors.js';
function savedSessionId(value: unknown): unknown {
  return value && typeof value === 'object' ? Object.getOwnPropertyDescriptor(value, 'sessionId')?.value as unknown : undefined;
}
// Fixed current-session keys only. The caller chooses membership from its retained
// local context, never an inbound peer key or caller-selected database name.
export async function purgeSession(database: LocalDatabase, sessionId: string | null, invitationId: string | null, now: number,
  authorized: () => boolean = () => true): Promise<void> {
  await database.atomic(draft => {
    if (!authorized()) throw new DomainError('STALE_ATTEMPT');
    let currentId = sessionId;
    for (const saved of [draft.session, draft.sessionKey]) {
      const id = savedSessionId(saved);
      if (sessionId !== null && id !== undefined && id !== sessionId) throw new DomainError('STALE_ATTEMPT');
      if (currentId === null && validId(id)) currentId = id;
    }
    draft.session = undefined; draft.sessionKey = undefined;
    if (currentId || invitationId) addEndMarker(draft, { invitationId, sessionId: currentId, createdAt: now, rejectUntil: now + 600_000 }, now);
  });
}
