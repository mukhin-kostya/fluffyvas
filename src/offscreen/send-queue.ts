import { LIMITS } from '../protocol/constants.js';
import { TokenBucket, type Clock, systemClock } from '../protocol/clock.js';
import { DomainError } from '../protocol/errors.js';
import type { RuntimeCell } from '../protocol/model.js';
import { palette, uint, requireValid } from '../protocol/validation.js';
export interface StrokeRequest { cells: RuntimeCell[]; resolve(counter: number): void; reject(error: unknown): void }
export class BufferGate {
  private paused = false;
  blocked(bytes: number): boolean {
    if (bytes >= LIMITS.highWater) this.paused = true;
    else if (bytes < LIMITS.lowWater) this.paused = false;
    return this.paused;
  }
}
export class StrokeQueue {
  private readonly requests: StrokeRequest[] = [];
  private count = 0;
  private readonly admission: TokenBucket;
  constructor(clock: Clock = systemClock) { this.admission = new TokenBucket(256, 512, clock); }
  push(cells: RuntimeCell[]): { request: StrokeRequest; result: Promise<number> } {
    requireValid(cells.length > 0 && cells.length <= LIMITS.batchCells);
    let previous = -1;
    for (const cell of cells) { requireValid(uint(cell.index) && cell.index < 4096 && cell.index > previous && palette(cell.color)); previous = cell.index; }
    if (this.count + cells.length > LIMITS.pendingCells) throw new DomainError('BUSY');
    if (!this.admission.consume(cells.length)) throw new DomainError('RATE_LIMITED');
    let resolve!: (counter: number) => void, reject!: (error: unknown) => void;
    const result = new Promise<number>((yes, no) => { resolve = yes; reject = no; });
    const request = { cells: structuredClone(cells), resolve, reject }; this.requests.push(request); this.count += cells.length;
    return { request, result };
  }
  take(request: StrokeRequest): void {
    const index = this.requests.indexOf(request); requireValid(index >= 0); this.requests.splice(index, 1); this.count -= request.cells.length;
  }
  clear(): void { for (const request of this.requests) request.reject(new DomainError('OUTCOME_UNKNOWN')); this.requests.length = 0; this.count = 0; }
  get pendingCells(): number { return this.count; }
}
