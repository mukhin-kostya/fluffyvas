import type { AnswerBundle, ManualBundle, Session, SessionKey } from '../protocol/model.js';
import { DomainError } from '../protocol/errors.js';
import { randomId, requireValid } from '../protocol/validation.js';
export function requireResume(session: Session | null, connected: boolean, permitted: boolean): Session {
  if (!session?.established) throw new DomainError('IDENTITY_UNAVAILABLE');
  if (connected) throw new DomainError('ALREADY_PAIRED');
  if (!permitted) throw new DomainError('STALE_ATTEMPT');
  return session;
}
export function validateResumeBundle(session: Session, bundle: ManualBundle): void {
  const peerOwner = session.role === 'guest';
  if (bundle.sessionId !== session.sessionId || bundle.role !== (peerOwner ? 'owner' : 'guest') ||
    bundle.participantId !== (peerOwner ? session.ownerParticipantId : session.guestParticipantId) ||
    bundle.installationId !== (peerOwner ? session.ownerInstallationId : session.guestInstallationId) ||
    bundle.fingerprint !== session.peerFingerprint) throw new DomainError('IDENTITY_MISMATCH');
  requireValid(bundle.kind === (peerOwner ? 'resume-offer' : 'resume-answer'));
  if (peerOwner && bundle.generation <= session.lastAuthenticatedGeneration) throw new DomainError('STALE_ATTEMPT');
  if (!peerOwner && bundle.generation !== session.issuedGeneration) throw new DomainError('STALE_ATTEMPT');
}
export function resumeOffer(session: Session, key: SessionKey, now: number, sdp: string): ManualBundle {
  requireValid(session.role === 'owner' && session.issuedGeneration > session.lastAuthenticatedGeneration);
  return { v: 1, kind: 'resume-offer', messageNo: 1, sessionId: session.sessionId, invitationId: randomId(), generation: session.issuedGeneration,
    participantId: session.ownerParticipantId, installationId: session.ownerInstallationId, role: 'owner', createdAt: now,
    expiresAt: Math.min(session.recoveryExpiresAt, now + 600_000, key.nativeExpiresAt), challenge: randomId(), sdp, fingerprint: key.fingerprint };
}
export function resumeAnswer(session: Session, offer: ManualBundle, hash: string, now: number, sdp: string): AnswerBundle {
  return { ...offer, kind: 'resume-answer', messageNo: 2, participantId: session.guestParticipantId, installationId: session.guestInstallationId,
    role: 'guest', createdAt: now, expiresAt: Math.min(offer.expiresAt, session.recoveryExpiresAt), fingerprint: session.localFingerprint,
    sdp, offerHash: hash, ownerFingerprint: offer.fingerprint };
}
