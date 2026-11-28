import type { Session, SessionKey, CommittedSnapshot, PreparedSnapshot } from '../protocol/model.js';
import { id, digest, positive, record, requireValid, uint } from '../protocol/validation.js';
import { committedSnapshot } from '../protocol/grid.js';
import { prepareOperation, sameOperation } from '../protocol/sequencer.js';
import { validateSessionKey } from './certificates.js';
export async function validateSessionRecord(value: unknown, savedKey: unknown, installation: string, now: number): Promise<{ session: Session; key: SessionKey }> {
  record(value, ['sessionId', 'ownerParticipantId', 'guestParticipantId', 'ownerInstallationId', 'guestInstallationId', 'role',
    'localFingerprint', 'peerFingerprint', 'established', 'issuedGeneration', 'lastAuthenticatedGeneration', 'lastMutualContactWallTime',
    'recoveryExpiresAt', 'lastSeenWallTime', 'nextLocalCounter', 'committed', 'prepared']);
  for (const name of ['sessionId', 'ownerParticipantId', 'guestParticipantId', 'ownerInstallationId', 'guestInstallationId']) requireValid(id(value[name]));
  requireValid(value.role === 'owner' || value.role === 'guest'); const owner = value.role === 'owner';
  requireValid(value.ownerParticipantId !== value.guestParticipantId && value.ownerInstallationId !== value.guestInstallationId &&
    (owner ? value.ownerInstallationId : value.guestInstallationId) === installation &&
    digest(value.localFingerprint) && digest(value.peerFingerprint) && value.established === true &&
    uint(value.issuedGeneration) && uint(value.lastAuthenticatedGeneration) && value.issuedGeneration >= value.lastAuthenticatedGeneration &&
    positive(value.nextLocalCounter) && positive(value.lastMutualContactWallTime) && positive(value.lastSeenWallTime) &&
    value.lastSeenWallTime >= value.lastMutualContactWallTime && now >= value.lastSeenWallTime &&
    positive(value.recoveryExpiresAt) && now < value.recoveryExpiresAt && value.recoveryExpiresAt <= value.lastMutualContactWallTime + 600_000);
  const key = validateSessionKey(savedKey, now);
  requireValid(key.sessionId === value.sessionId && key.role === value.role && key.localParticipantId === (owner ? value.ownerParticipantId : value.guestParticipantId) &&
    key.fingerprint === value.localFingerprint && key.retentionDeadline === value.recoveryExpiresAt && key.createdAt <= value.lastMutualContactWallTime);
  record(value.committed, ['revision', 'hash', 'ownerWatermark', 'guestWatermark', 'grid', 'lastOperations']);
  const c = value.committed; requireValid(c.grid instanceof Uint8Array && c.grid.length === 4096);
  const committed = await committedSnapshot(value.sessionId as string, { revision: c.revision, hash: c.hash, ownerWatermark: c.ownerWatermark, guestWatermark: c.guestWatermark } as CommittedSnapshot, c.grid, c.lastOperations as CommittedSnapshot['lastOperations']);
  requireValid(committed.revision !== 0 || committed.grid.every(color => color === 0));
  requireValid(value.nextLocalCounter > (owner ? committed.ownerWatermark : committed.guestWatermark));
  const session = { ...value, committed, prepared: null } as unknown as Session;
  if (value.prepared !== null) {
    record(value.prepared, ['revision', 'hash', 'ownerWatermark', 'guestWatermark', 'baseRevision', 'baseHash', 'operation', 'grid']);
    const p = value.prepared as unknown as PreparedSnapshot;
    requireValid(p.grid instanceof Uint8Array && p.grid.length === 4096);
    const expected = await prepareOperation(session, p.operation);
    requireValid(p.baseRevision === expected.baseRevision && p.baseHash === expected.baseHash && p.revision === expected.revision && p.hash === expected.hash &&
      p.ownerWatermark === expected.ownerWatermark && p.guestWatermark === expected.guestWatermark && sameOperation(p.operation, expected.operation) &&
      p.grid.every((color, index) => color === expected.grid[index]));
    if (p.operation.actorId === key.localParticipantId) requireValid(value.nextLocalCounter > p.operation.counter);
    session.prepared = expected;
  }
  return { session, key };
}
