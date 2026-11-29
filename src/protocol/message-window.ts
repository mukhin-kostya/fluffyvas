import { LIMITS } from './constants.js';
import { sha256Hex } from './digests.js';
import { DomainError } from './errors.js';
import type { RuntimeMessage } from './model.js';
import { runtimeObjectSize, validateRuntimeMessage } from './runtime-validation.js';
import { digest, positive, requireValid } from './validation.js';

export type Admission = 'new' | 'duplicate' | 'old';
export type ResponseScope = 'control' | 'code' | 'session';
export async function frameDigest(canonical: string): Promise<string> {
  return sha256Hex(new TextEncoder().encode(canonical));
}
export function canonicalRuntimeFrame(value: RuntimeMessage): string {
  const validated = validateRuntimeMessage(value);
  function sorted(v: unknown): unknown {
    if (Array.isArray(v)) return v.map(sorted);
    if (v !== null && typeof v === 'object') return Object.fromEntries(
      Object.keys(v).sort().map(key => [key, sorted(Reflect.get(v, key))]));
    return v;
  }
  return JSON.stringify(sorted(validated));
}
export class PeerMessageWindow {
  lastReceivedNo = 0;
  nextSendMessageNo = 1;
  private readonly recent = new Map<number, string>();
  private pending: { messageNo: number; hash: string } | null = null;
  nextSend(): number {
    if (!positive(this.nextSendMessageNo)) throw new DomainError('PROTOCOL_VIOLATION');
    return this.nextSendMessageNo++;
  }
  reserve(messageNo: number, hash: string): Admission {
    requireValid(positive(messageNo) && digest(hash));
    const pending = this.pending;
    if (pending?.messageNo === messageNo) { requireValid(pending.hash === hash); return 'duplicate'; }
    if (messageNo <= this.lastReceivedNo) {
      const retained = this.recent.get(messageNo);
      if (retained !== undefined) { requireValid(retained === hash); return 'duplicate'; }
      return 'old';
    }
    requireValid(!pending && messageNo === this.lastReceivedNo + 1);
    this.pending = { messageNo, hash }; return 'new';
  }
  commit(messageNo: number): void {
    requireValid(this.pending?.messageNo === messageNo);
    this.lastReceivedNo = messageNo; this.recent.set(messageNo, this.pending.hash); this.pending = null;
    if (this.recent.size > LIMITS.peerDigests) this.recent.delete(this.recent.keys().next().value!);
  }
  get retainedCount(): number { return this.recent.size; }
}
interface Pending { hash: string | null; scope: ResponseScope; cleared: boolean }
interface Cached { response: RuntimeMessage; bytes: number; scope: ResponseScope }
export class RuntimeMessageWindow {
  lastReceivedNo = 0;
  nextSendMessageNo = 1;
  private readonly recent = new Map<number, string>();
  private readonly scopes = new Map<number, ResponseScope>();
  private readonly pending = new Map<number, Pending>();
  private readonly cached = new Map<number, Cached>();
  private cacheBytes = 0;
  nextSend(): number {
    if (!positive(this.nextSendMessageNo)) throw new DomainError('CHANNEL_CLOSED');
    return this.nextSendMessageNo++;
  }
  admit(messageNo: number, hash: string, scope: ResponseScope, leave = false): Admission {
    requireValid(positive(messageNo) && digest(hash));
    const pending = this.pending.get(messageNo);
    const retained = this.recent.get(messageNo) ?? pending?.hash ?? undefined;
    if (messageNo <= this.lastReceivedNo) {
      if (retained !== undefined) { requireValid(retained === hash); return 'duplicate'; }
      return 'old';
    }
    requireValid(messageNo === this.lastReceivedNo + 1);
    // Reserve a control slot so Leave is not blocked behind slow ordinary requests.
    if (this.pending.size >= (leave ? LIMITS.runtimeRequests : LIMITS.runtimeRequests - 1)) throw new DomainError('RATE_LIMITED');
    this.lastReceivedNo = messageNo; this.recent.set(messageNo, hash); this.scopes.set(messageNo, scope);
    this.pending.set(messageNo, { hash, scope, cleared: false });
    while (this.recent.size > LIMITS.runtimeDigests) {
      const oldest = this.recent.keys().next().value!; this.recent.delete(oldest); this.scopes.delete(oldest);
    }
    return 'new';
  }
  complete(requestNo: number, response: RuntimeMessage): RuntimeMessage {
    const pending = this.pending.get(requestNo); requireValid(pending);
    requireValid((response.type === 'runtime.result' || response.type === 'coordinator.result') && response.replyTo === requestNo);
    this.pending.delete(requestNo);
    if (pending.cleared) {
      const outcome = response.payload.outcome;
      if (!outcome.ok || (pending.scope === 'code' && !('code' in outcome.result))) return validateRuntimeMessage(response);
      return validateRuntimeMessage({ ...response, payload: { ...response.payload, outcome: { ok: false, code: 'STALE_ATTEMPT' } } });
    }
    const checked = validateRuntimeMessage(response), bytes = runtimeObjectSize(checked);
    if (bytes > LIMITS.runtimeResultBytes) return checked;
    while (this.cached.size >= LIMITS.runtimeResults || this.cacheBytes + bytes > LIMITS.runtimeResultBytes) {
      const oldest = this.cached.keys().next().value;
      if (oldest === undefined) break;
      this.removeCached(oldest);
    }
    this.cached.set(requestNo, { response: checked, bytes, scope: pending.scope }); this.cacheBytes += bytes;
    return checked;
  }
  result(requestNo: number): RuntimeMessage | undefined { return this.cached.get(requestNo)?.response; }
  isPending(requestNo: number): boolean { return this.pending.has(requestNo); }
  finish(messageNo: number): void { requireValid(this.pending.delete(messageNo)); }
  clearScope(scope: ResponseScope): void {
    for (const [no, entry] of this.cached) if (entry.scope === scope) this.removeCached(no);
    for (const [no, value] of this.scopes) if (value === scope) { this.recent.delete(no); this.scopes.delete(no); }
    for (const value of this.pending.values()) if (value.scope === scope) { value.hash = null; value.cleared = true; }
  }
  private removeCached(no: number): void {
    const entry = this.cached.get(no); if (entry) this.cacheBytes -= entry.bytes;
    this.cached.delete(no);
  }
  close(): void {
    this.recent.clear(); this.scopes.clear(); this.cached.clear(); this.pending.clear(); this.cacheBytes = 0;
  }
  get cachedBytes(): number { return this.cacheBytes; }
  get retainedCount(): number { return this.recent.size; }
}

// Peer processing serializes complete effects; runtime processing serializes admission
// only and starts bounded asynchronous commands separately, keeping Leave responsive.
export class BoundedSerialQueue<T> {
  private readonly queue: { value: T; bytes: number }[] = [];
  private count = 0;
  private bytes = 0;
  private active = false;
  private closed = false;
  constructor(private readonly process: (value: T) => Promise<void>,
    private readonly onError: (error: unknown) => void,
    private readonly maximumCount: number = LIMITS.inboundFrames,
    private readonly maximumBytes: number = LIMITS.inboundBytes) {}
  push(value: T, bytes: number): boolean {
    if (this.closed) return false;
    if (!Number.isSafeInteger(bytes) || bytes < 0 || this.count + 1 > this.maximumCount || this.bytes + bytes > this.maximumBytes) {
      this.close(); this.onError(new DomainError('RATE_LIMITED')); return false;
    }
    this.queue.push({ value, bytes }); this.count++; this.bytes += bytes;
    if (!this.active) void this.drain();
    return true;
  }
  private async drain(): Promise<void> {
    this.active = true;
    while (!this.closed) {
      const next = this.queue.shift(); if (!next) break;
      try { await this.process(next.value); }
      catch (error) { this.close(); this.onError(error); break; }
      finally { this.count--; this.bytes -= next.bytes; }
    }
    this.active = false;
  }
  close(): void {
    this.closed = true;
    for (const value of this.queue) { this.count--; this.bytes -= value.bytes; }
    this.queue.length = 0;
  }
}

export { MessageWindow as RoomMessageWindow } from '../../shared/window.js';
