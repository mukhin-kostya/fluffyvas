import { LocalDatabase } from './database.js';
import { systemClock, type Clock } from '../protocol/clock.js';
import { DomainError } from '../protocol/errors.js';
import type { Session, SessionKey } from '../protocol/model.js';
import { validateSessionRecord } from './session-record.js';
import { addReplayMarker } from './replay-markers.js';
import { id, requireValid } from '../protocol/validation.js';
export class ExpiryStore {
  private monotonicDeadline = 0;
  private lastWall = 0;
  constructor(private readonly database: LocalDatabase, private readonly clock: Clock = systemClock) {}
  anchor(session: Session): void {
    this.lastWall = this.clock.wallNow(); this.monotonicDeadline = this.clock.now() + Math.max(0, session.recoveryExpiresAt - this.lastWall);
  }
  valid(session: Session): boolean {
    try {
      const wall = this.clock.wallNow();
      if (wall < this.lastWall || wall < session.lastSeenWallTime || wall >= session.recoveryExpiresAt || this.clock.now() >= this.monotonicDeadline) return false;
      this.lastWall = wall; return true;
    } catch { return false; }
  }
  async hydrate(installation: string): Promise<{ session: Session; key: SessionKey } | null> {
    const stored = await this.database.snapshot(); if (stored.session === undefined && stored.sessionKey === undefined) return null;
    try {
      const result = await validateSessionRecord(stored.session, stored.sessionKey, installation, this.clock.wallNow());
      this.anchor(result.session); await this.observe(result.session); return result;
    } catch {
      await this.purgeUnsafe(); throw new DomainError('RECOVERY_EXPIRED');
    }
  }
  async observe(session: Session): Promise<void> {
    if (!this.valid(session)) throw new DomainError('RECOVERY_EXPIRED');
    const now = this.clock.wallNow();
    await this.database.atomic(draft => {
      const current = draft.session as Session | undefined; requireValid(current?.sessionId === session.sessionId);
      draft.session = { ...current, lastSeenWallTime: now };
    });
  }
  async renew(session: Session, key: SessionKey, active: () => boolean): Promise<{ session: Session; key: SessionKey }> {
    if (!this.valid(session)) throw new DomainError('RECOVERY_EXPIRED');
    const now = this.clock.wallNow(), deadline = Math.min(now + 600_000, key.nativeExpiresAt);
    const result = await this.database.atomic(draft => {
      requireValid(active()); const saved = draft.session as Session | undefined;
      requireValid(draft.sessionKey && saved?.sessionId === session.sessionId);
      const next = { ...saved, established: true, lastSeenWallTime: now, lastMutualContactWallTime: now, recoveryExpiresAt: deadline };
      const nextKey = { ...key, retentionDeadline: deadline }; draft.session = next; draft.sessionKey = nextKey;
      return { session: next, key: nextKey };
    });
    if (!active()) throw new DomainError('STALE_ATTEMPT'); this.anchor(result.session); return result;
  }
  async purgeUnsafe(): Promise<void> {
    const now = this.clock.wallNow();
    await this.database.atomic(draft => {
      const value = draft.session;
      const candidate: unknown = value && typeof value === 'object' ? Object.getOwnPropertyDescriptor(value, 'sessionId')?.value : null;
      draft.session = undefined; draft.sessionKey = undefined;
      if (id(candidate)) {
        try { addReplayMarker(draft, { sessionId: candidate, invitationId: null, createdAt: now, rejectUntil: now + 600_000 }, now); }
        catch (error) {
          // Unreadable non-secret metadata must not prevent deletion of credentials.
          // A full valid marker set stays intact and still defers new pairing.
          if (!(error instanceof DomainError) || error.code !== 'CAPACITY_REACHED') {
            draft.replayMarkers = [];
            addReplayMarker(draft, { sessionId: candidate, invitationId: null, createdAt: now, rejectUntil: now + 600_000 }, now);
          }
        }
      }
    });
  }
}
