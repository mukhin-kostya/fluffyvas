import { LIMITS } from './constants.js';
import { DomainError } from './errors.js';
import type { ErrorCode } from './model.js';
import { requireValid } from './validation.js';

export interface Clock { now(): number; wallNow(): number }
const nativeClock: Clock = { now: () => performance.now(), wallNow: () => Date.now() };
export class SystemClock implements Clock {
  private readonly wallAnchor: number;
  private readonly monotonicAnchor: number;
  private lastWall: number;
  private lastMonotonic: number;
  constructor(private readonly source: Clock = nativeClock) {
    this.wallAnchor = this.lastWall = source.wallNow();
    this.monotonicAnchor = this.lastMonotonic = source.now();
  }
  now(): number {
    const wall = this.source.wallNow();
    if (wall < this.lastWall) { this.lastWall = wall; throw new DomainError('RECOVERY_EXPIRED'); }
    this.lastWall = wall;
    // Some platforms pause the performance clock in system sleep; wall elapsed time
    // may only shorten a lease, never extend it. A detected rollback fails closed.
    this.lastMonotonic = Math.max(this.lastMonotonic, this.source.now(),
      this.monotonicAnchor + wall - this.wallAnchor);
    return this.lastMonotonic;
  }
  wallNow(): number { return this.source.wallNow(); }
}
export const systemClock: Clock = new SystemClock();

export class TokenBucket {
  private tokens: number;
  private updated: number;
  constructor(private readonly rate: number, private readonly capacity: number, private readonly clock: Clock = systemClock) {
    this.tokens = capacity; this.updated = clock.now();
  }
  consume(cost = 1): boolean {
    const now = this.clock.now();
    if (!Number.isFinite(cost) || cost < 0 || now < this.updated) return false;
    this.tokens = Math.min(this.capacity, this.tokens + (now - this.updated) * this.rate / 1000);
    this.updated = now;
    if (cost > this.tokens) return false;
    this.tokens -= cost; return true;
  }
}
export class WorkAttempt {
  readonly deadline: number;
  private cancelled = false;
  constructor(readonly owner: string, private readonly clock: Clock = systemClock, duration: number = LIMITS.workMs) {
    this.deadline = clock.now() + duration;
  }
  cancel(): void { this.cancelled = true; }
  check(owner: string, failure: ErrorCode = 'DIRECT_CONNECTION_FAILED'): void {
    if (this.cancelled || owner !== this.owner) throw new DomainError(failure);
    try {
      if (this.clock.now() >= this.deadline) { this.cancelled = true; throw new DomainError(failure); }
    } catch (error) { this.cancelled = true; throw error; }
  }
}
export class StatusDeadline {
  private deadline = 0;
  private lastIssue = -1;
  private minimumIssue = -1;
  constructor(private readonly clock: Clock = systemClock) {}
  private now(): number {
    try { return this.clock.now(); } catch (error) { this.invalidate(); throw error; }
  }
  acceptCorrelated(issuedAt: number, remainingMs: number): boolean {
    requireValid(Number.isFinite(issuedAt) && issuedAt >= 0 && issuedAt <= this.now() &&
      Number.isInteger(remainingMs) && remainingMs >= 0 && remainingMs <= LIMITS.proofMs);
    if (issuedAt < this.lastIssue || issuedAt <= this.minimumIssue) return false;
    this.lastIssue = issuedAt;
    this.deadline = issuedAt + remainingMs;
    return true;
  }
  invalidate(): void {
    this.deadline = 0;
    try { this.minimumIssue = Math.max(this.minimumIssue, this.clock.now()); }
    catch { this.minimumIssue = Number.POSITIVE_INFINITY; }
  }
  valid(): boolean { try { return this.now() < this.deadline; } catch { return false; } }
  remainingMs(): number { try { return Math.max(0, Math.floor(this.deadline - this.now())); } catch { return 0; } }
}
