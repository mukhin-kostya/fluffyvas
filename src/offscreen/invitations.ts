import { systemClock, type Clock } from '../protocol/clock.js';
import { DomainError } from '../protocol/errors.js';
import type { AnswerBundle, Invitation, ManualBundle, Role } from '../protocol/model.js';
export interface Exchange {
  invitation: Invitation; role: Role; localParticipantId: string;
  offer: ManualBundle; reply: AnswerBundle | null; localCode: string | null;
}
export class Invitations {
  current: Exchange | null = null;
  private serial: Promise<unknown> = Promise.resolve();
  constructor(private readonly clock: Clock = systemClock) {}
  exclusive<T>(work: () => Promise<T>): Promise<T> {
    const result = this.serial.then(work); this.serial = result.catch(() => {}); return result;
  }
  check(): Exchange {
    const exchange = this.current;
    if (!exchange || this.clock.now() >= exchange.invitation.monotonicDeadline) throw new DomainError('EXPIRED_CODE');
    return exchange;
  }
  start(offer: ManualBundle, offerDigest: string, role: Role, localParticipantId: string, remainingMs: number): Exchange {
    if (this.current) throw new DomainError('ALREADY_PAIRED');
    const invitation: Invitation = { invitationId: offer.invitationId, sessionId: offer.sessionId,
      ownerInstallationId: offer.installationId, ownerParticipantId: offer.participantId,
      createdAt: offer.createdAt, expiresAt: offer.expiresAt, monotonicDeadline: this.clock.now() + remainingMs,
      offerChallenge: offer.challenge, offerDigest, pendingConnectionIdentity: offer.fingerprint,
      state: 'pending', acceptedBundleDigest: role === 'guest' ? offerDigest : null, pendingReply: null };
    return this.current = { invitation, role, localParticipantId, offer, reply: null, localCode: null };
  }
  select(reply: AnswerBundle, hash: string): 'new' | 'duplicate' {
    const current = this.check(), offer = current.offer, invitation = current.invitation;
    if (invitation.acceptedBundleDigest) {
      if (invitation.acceptedBundleDigest === hash) return 'duplicate';
      throw new DomainError('ANSWER_ALREADY_SELECTED');
    }
    if (current.role !== 'owner' || !['answer', 'resume-answer'].includes(reply.kind) || reply.sessionId !== offer.sessionId ||
      reply.invitationId !== offer.invitationId || reply.generation !== offer.generation || reply.challenge !== offer.challenge ||
      reply.offerHash !== invitation.offerDigest || reply.ownerFingerprint !== offer.fingerprint || reply.expiresAt > offer.expiresAt ||
      reply.participantId === offer.participantId || reply.installationId === offer.installationId) throw new DomainError('WRONG_OFFER');
    invitation.state = 'selected'; invitation.acceptedBundleDigest = hash; current.reply = reply; return 'new';
  }
  clear(): void { this.current = null; }
}
