import type { ConnectionState, ErrorCode, SessionStatus, State } from './model.js';
import { PeerReadiness } from './readiness.js';
import { systemClock, type Clock, WorkAttempt } from './clock.js';
import { randomId } from './validation.js';
import { DomainError } from './errors.js';
export interface Connection {
  state: ConnectionState; attemptOwner: string; generation: number; offerDigest: string | null;
  answerDigest: string | null; challenge: string | null; peerFingerprint: string | null;
  workDeadline: number; appliedRevision: number | null; appliedHash: string | null;
}
export class ConnectionStateMachine {
  readonly readiness: PeerReadiness;
  readonly value: Connection = { state: 'not-connected', attemptOwner: randomId(), generation: 0,
    offerDigest: null, answerDigest: null, challenge: null, peerFingerprint: null,
    workDeadline: 0, appliedRevision: null, appliedHash: null };
  private attempt: WorkAttempt | null = null;
  error: ErrorCode | null = null;
  constructor(private readonly clock: Clock = systemClock) { this.readiness = new PeerReadiness(clock); }
  begin(state: 'gathering-offer' | 'gathering-reply' | 'connecting' | 'reconnecting'): string {
    this.attempt?.cancel(); this.readiness.loseSynchronization();
    const owner = randomId(); this.attempt = new WorkAttempt(owner, this.clock);
    Object.assign(this.value, { state, attemptOwner: owner, workDeadline: this.attempt.deadline });
    this.error = null; return owner;
  }
  check(owner: string): void {
    if (!this.attempt || owner !== this.value.attemptOwner) throw new DomainError('STALE_ATTEMPT');
    this.attempt.check(owner);
  }
  wait(state: 'waiting-for-reply' | 'waiting-for-owner'): void {
    this.attempt?.cancel(); this.attempt = null; this.value.workDeadline = 0; this.value.state = state;
  }
  applied(state: State): void { this.value.appliedRevision = state.revision; this.value.appliedHash = state.hash; }
  synchronized(): void { this.readiness.markSynchronized(); this.value.state = 'synchronizing'; }
  refresh(): boolean {
    const ready = this.readiness.ready();
    if (ready && (this.value.state === 'synchronizing' || this.value.state === 'connected')) {
      this.value.state = 'connected'; this.attempt?.cancel(); this.attempt = null; return true;
    }
    if (!ready && this.value.state === 'connected') this.value.state = 'reconnecting';
    return false;
  }
  lock(error: ErrorCode | null, state: 'error' | 'reconnecting' | 'not-connected' = 'error'): void {
    this.readiness.loseSynchronization(); this.attempt?.cancel(); this.attempt = null;
    this.value.state = state; this.error = error;
  }
  status(): SessionStatus {
    const ready = this.refresh();
    return { state: this.value.state, error: this.error, siteAccess: 'unknown', drawingEnabled: false,
      paletteEnabled: false, retryMode: 'none', recoveryRole: null, retryRequiresAction: false, proofExpiresInMs: ready ? this.readiness.remainingMs() : 0,
      recoveryRemainingMs: 0, codeRemainingMs: 0, generationWaitMs: 0, invalidImportWaitMs: 0, pendingCells: 0, discardedUnconfirmed: false };
  }
}
