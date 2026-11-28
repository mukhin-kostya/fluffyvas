import { LocalDatabase } from './database.js';
import { LIMITS } from '../protocol/constants.js';
import { DomainError } from '../protocol/errors.js';
import type { Role, SessionKey } from '../protocol/model.js';
import { normalizedFingerprint } from '../protocol/manual-codec.js';
import { digest, id, positive, record, requireValid } from '../protocol/validation.js';
export function certificateFingerprint(certificate: RTCCertificate): string {
  requireValid(certificate instanceof RTCCertificate);
  const matches = certificate.getFingerprints().filter(value => value.algorithm?.toLowerCase() === 'sha-256');
  requireValid(matches.length === 1 && typeof matches[0]?.value === 'string');
  return normalizedFingerprint(matches[0]!.value);
}
export function validateSessionKey(value: unknown, now: number): SessionKey {
  try {
    record(value, ['sessionId', 'localParticipantId', 'role', 'localCertificate', 'fingerprint', 'createdAt', 'retentionDeadline', 'nativeExpiresAt']);
    requireValid(id(value.sessionId) && id(value.localParticipantId) && (value.role === 'owner' || value.role === 'guest') &&
      value.localCertificate instanceof RTCCertificate && digest(value.fingerprint) && positive(value.createdAt) &&
      positive(value.retentionDeadline) && positive(value.nativeExpiresAt) && value.createdAt <= now &&
      now < value.retentionDeadline && now < value.nativeExpiresAt &&
      value.retentionDeadline <= now + LIMITS.recoveryMs && value.retentionDeadline <= value.nativeExpiresAt &&
      value.nativeExpiresAt === value.localCertificate.expires && certificateFingerprint(value.localCertificate) === value.fingerprint);
    return { sessionId: value.sessionId, localParticipantId: value.localParticipantId, role: value.role,
      localCertificate: value.localCertificate, fingerprint: value.fingerprint, createdAt: value.createdAt,
      retentionDeadline: value.retentionDeadline, nativeExpiresAt: value.nativeExpiresAt };
  } catch { throw new DomainError('IDENTITY_UNAVAILABLE'); }
}
export class CertificateStore {
  constructor(private readonly database: LocalDatabase) {}
  async create(sessionId: string, localParticipantId: string, role: Role, now: number, authorized: () => boolean = () => true): Promise<SessionKey> {
    requireValid(id(sessionId) && id(localParticipantId) && positive(now));
    let certificate: RTCCertificate;
    const algorithm: EcKeyGenParams = { name: 'ECDSA', namedCurve: 'P-256' };
    try { certificate = await RTCPeerConnection.generateCertificate(algorithm); }
    catch { throw new DomainError('IDENTITY_UNAVAILABLE'); }
    const key: SessionKey = { sessionId, localParticipantId, role, localCertificate: certificate,
      fingerprint: certificateFingerprint(certificate), createdAt: now,
      retentionDeadline: Math.min(now + LIMITS.invitationMs, certificate.expires), nativeExpiresAt: certificate.expires };
    validateSessionKey(key, now);
    await this.database.atomic(draft => {
      if (!authorized()) throw new DomainError('STALE_ATTEMPT');
      if (draft.session !== undefined || draft.sessionKey !== undefined) throw new DomainError('ALREADY_PAIRED');
      draft.sessionKey = key;
    });
    // Exercise the actual native structured-clone path before any code is exported.
    return this.load(sessionId, localParticipantId, role, now, key.fingerprint);
  }
  async load(sessionId: string, localParticipantId: string, role: Role, now: number, fingerprint: string): Promise<SessionKey> {
    const key = validateSessionKey((await this.database.snapshot()).sessionKey, now);
    if (key.sessionId !== sessionId || key.localParticipantId !== localParticipantId || key.role !== role || key.fingerprint !== fingerprint) throw new DomainError('IDENTITY_MISMATCH');
    return key;
  }
}
