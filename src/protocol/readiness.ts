import { LIMITS } from './constants.js';
import { systemClock, type Clock } from './clock.js';
import type { PeerProof } from './model.js';
import { id, positive, randomId, requireValid } from './validation.js';

export class PeerReadiness {
  private readonly outstanding = new Map<number, PeerProof>();
  private proof: PeerProof | null = null;
  private synchronized = false;
  private minimumIssue = 0;
  constructor(private readonly clock: Clock = systemClock) {}
  private now(): number {
    try { return this.clock.now(); } catch (error) {
      this.synchronized = false; this.proof = null; this.outstanding.clear(); throw error;
    }
  }
  markSynchronized(): void { this.synchronized = true; }
  loseSynchronization(): void { this.synchronized = false; this.invalidate(); }
  invalidate(): void {
    this.proof = null;
    this.outstanding.clear();
    try { this.minimumIssue = this.now(); } catch { this.minimumIssue = Number.POSITIVE_INFINITY; }
  }
  issue(messageNo: number): PeerProof {
    requireValid(positive(messageNo) && !this.outstanding.has(messageNo));
    const now = this.now();
    for (const [key, proof] of this.outstanding) if (now >= proof.expiresAt) this.outstanding.delete(key);
    requireValid(this.outstanding.size < 5);
    const proof = { nonce: randomId(), issuedAt: now, expiresAt: now + LIMITS.proofMs, messageNo };
    this.outstanding.set(messageNo, proof);
    return proof;
  }
  acceptPong(messageNo: number, nonce: string, lastSentNo: number): 'stale' | 'fresh' {
    requireValid(positive(messageNo) && messageNo <= lastSentNo && id(nonce));
    const proof = this.outstanding.get(messageNo);
    if (!proof) return 'stale';
    requireValid(nonce === proof.nonce);
    this.outstanding.delete(messageNo);
    if (proof.issuedAt < this.minimumIssue || this.now() >= proof.expiresAt) return 'stale';
    if (!this.proof || proof.issuedAt >= this.proof.issuedAt) this.proof = proof;
    return 'fresh';
  }
  ready(): boolean {
    try {
      const now = this.now();
      return this.synchronized && this.proof !== null && this.proof.issuedAt >= this.minimumIssue && now < this.proof.expiresAt;
    } catch { return false; }
  }
  remainingMs(): number {
    return this.ready() ? Math.max(0, Math.floor(this.proof!.expiresAt - this.now())) : 0;
  }
}
