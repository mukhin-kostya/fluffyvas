import { requireValue } from '../../shared/primitives.js';
const SCHEDULE = [0, 1000, 3000, 7000, 15000] as const;
interface Attempt {
    owner: number;
    ordinal: number;
    deadline: number;
}
export class RoomRecovery {
    private owner = 0;
    private started: number | null = null;
    private index = 0;
    private pending: number | null = null;
    constructor(private readonly now: () => number) { }
    start(): void {
        if (this.started !== null)
            return;
        this.owner++;
        this.started = this.now();
        this.index = 0;
        this.pending = null;
    }
    due(): boolean { return this.started !== null && this.pending === null && this.index < SCHEDULE.length && this.now() >= this.started + SCHEDULE[this.index]! && !this.expired(); }
    begin(): Attempt { requireValue(this.due(), 'ATTEMPT_SUPERSEDED'); const ordinal = this.index++; this.pending = ordinal; return { owner: this.owner, ordinal, deadline: this.started! + 30000 }; }
    finish(attempt: Attempt): void {
        if (attempt.owner === this.owner && attempt.ordinal === this.pending)
            this.pending = null;
    }
    expired(): boolean { return this.started !== null && this.now() >= this.started + 30000; }
    reset(): void { this.owner++; this.started = null; this.index = 0; this.pending = null; }
}
