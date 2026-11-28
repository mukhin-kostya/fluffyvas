import type { AnswerBundle, ManualBundle, Session, SessionKey } from '../protocol/model.js';
import { blankSnapshot } from '../protocol/grid.js';
export async function initialSession(offer: ManualBundle, reply: AnswerBundle, key: SessionKey, now: number): Promise<Session> {
  return { sessionId: offer.sessionId, ownerParticipantId: offer.participantId, guestParticipantId: reply.participantId,
    ownerInstallationId: offer.installationId, guestInstallationId: reply.installationId, role: key.role,
    localFingerprint: key.fingerprint, peerFingerprint: key.role === 'owner' ? reply.fingerprint : offer.fingerprint,
    established: false, issuedGeneration: 0, lastAuthenticatedGeneration: 0, lastMutualContactWallTime: now,
    recoveryExpiresAt: Math.min(key.retentionDeadline, offer.expiresAt), lastSeenWallTime: now, nextLocalCounter: 1,
    committed: await blankSnapshot(offer.sessionId), prepared: null };
}
