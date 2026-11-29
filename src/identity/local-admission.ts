import { validateAdmission } from './migration.js';
import { LocalDatabase } from './database.js';
import { systemClock, type Clock } from '../protocol/clock.js';
import { DomainError } from '../protocol/errors.js';
import { record, requireValid, uint } from '../protocol/validation.js';
import type { LocalAdmission } from '../protocol/model.js';
const WINDOW = 60_000;
export class LocalAdmissionStore {
  private clockAnchor: { wall: number; monotonic: number } | null = null;
  private fallbackDeadline = 0;
  constructor(private readonly database: LocalDatabase, private readonly clock: Clock = systemClock) {}
  private monotonic(): number { try { return this.clock.now(); } catch { return this.clock.now(); } }
  private async update(action: 'generation' | 'invalid' | 'read' | 'check-import'): Promise<{ generationWaitMs: number; invalidImportWaitMs: number }> {
    const wall = this.clock.wallNow(), monotonic = this.monotonic();
    return this.database.atomic(draft => {
      let value: LocalAdmission;
      let invalid = false;
      try {
        if (draft.localAdmission === undefined) value = { v: 1, generationStarts: [], invalidImports: [], lastSeenClock: wall };
        else {
          record(draft.localAdmission, ['v', 'generationStarts', 'invalidImports', 'lastSeenClock']);
          const saved = draft.localAdmission;
          requireValid(saved.v === 1 && uint(saved.lastSeenClock) && wall >= saved.lastSeenClock);
          const times = (list: unknown, max: number): number[] => {
            requireValid(Array.isArray(list) && list.length <= max);
            let previous = 0;
            for (const time of list) { requireValid(uint(time) && time >= previous && time <= wall); previous = time; }
            return (list as number[]).filter(t => wall - t < WINDOW);
          };
          value = { v: 1, generationStarts: times(saved.generationStarts, 3), invalidImports: times(saved.invalidImports, 5), lastSeenClock: wall };
        }
        if (this.clockAnchor && (wall < this.clockAnchor.wall || monotonic < this.clockAnchor.monotonic ||
          wall - this.clockAnchor.wall + 1000 < monotonic - this.clockAnchor.monotonic)) invalid = true;
      } catch { value = { v: 1, generationStarts: [], invalidImports: [], lastSeenClock: wall }; invalid = true; }
      if (invalid) {
        if (this.fallbackDeadline === 0) this.fallbackDeadline = monotonic + WINDOW;
        // Preserve the original wait across another discontinuity and a restart,
        // without extending it on repeated blocked work.
        const start = Math.max(0, wall - WINDOW + Math.max(0, this.fallbackDeadline - monotonic));
        value.generationStarts = [start, start, start]; value.invalidImports = [start, start, start, start, start];
      }
      this.clockAnchor = { wall, monotonic };
      const fallback = Math.max(0, this.fallbackDeadline - monotonic);
      if (this.fallbackDeadline && fallback === 0) {
        this.fallbackDeadline = 0; value.generationStarts = []; value.invalidImports = [];
      }
      const wait = (list: number[], max: number) => Math.ceil(Math.max(fallback, list.length >= max ? WINDOW - wall + list[0]! : 0));
      const generationWaitMs = Math.min(WINDOW, wait(value.generationStarts, 3)), invalidImportWaitMs = Math.min(WINDOW, wait(value.invalidImports, 5));
      // Persist the pruned/non-secret clock record even when work is blocked.
      if (action === 'generation' && generationWaitMs === 0) value.generationStarts.push(wall);
      if (action === 'invalid' && invalidImportWaitMs === 0) value.invalidImports.push(wall);
      draft.localAdmission = value;
      return { generationWaitMs, invalidImportWaitMs };
    });
  }
  async generation(): Promise<void> { const state = await this.update('generation'); if (state.generationWaitMs > 0) throw new DomainError('RATE_LIMITED'); }
  async checkImport(): Promise<void> { const state = await this.update('check-import'); if (state.invalidImportWaitMs > 0) throw new DomainError('RATE_LIMITED'); }
  async invalidImport(): Promise<void> { await this.update('invalid'); }
  read(): Promise<{ generationWaitMs: number; invalidImportWaitMs: number }> { return this.update('read'); }
}

export class RoomAdmissionStore {
    constructor(private readonly roomDatabase: import('./database.js').RoomDatabase, private readonly wall: () => number = Date.now) { }
    async update(action: 'generation' | 'invalid' | 'read'): Promise<{
        generationWaitMs: number;
        invalidJoinWaitMs: number;
    }> {
        const now = this.wall();
        return this.roomDatabase.atomic(draft => {
            let value: import('./migration.js').AdmissionLimits;
            try {
                value = validateAdmission(draft.admissionLimits, now);
            }
            catch {
                value = { v: 2, lastSeenWall: now, generationStarts: [now, now, now], invalidJoins: [now, now, now, now, now] };
            }
            const wait = (list: number[], max: number) => list.length === max ? Math.max(0, Math.min(60000, 60000 + list[0]! - now)) : 0;
            const generationWaitMs = wait(value.generationStarts, 3), invalidJoinWaitMs = wait(value.invalidJoins, 5);
            if (action === 'generation' && generationWaitMs === 0)
                value.generationStarts.push(now);
            if (action === 'invalid' && invalidJoinWaitMs === 0)
                value.invalidJoins.push(now);
            draft.admissionLimits = value;
            return { generationWaitMs, invalidJoinWaitMs };
        });
    }
}
