import { requireValue, positive } from '../../shared/primitives.js';
interface Retained {
    memberId: string;
    lastSeenWall: number;
    safeExpiryWall: number;
}
export function conservativeDeadline(issuedAt: number, remainingMs: number, wall: number, monotonic: number): number {
    positive(wall);
    requireValue(Number.isFinite(issuedAt) && Number.isFinite(monotonic) && issuedAt >= 0 && monotonic >= issuedAt && Number.isSafeInteger(remainingMs) && remainingMs >= 0 && remainingMs <= 600000, 'CLOCK_UNSAFE');
    return Math.floor(wall + Math.max(0, remainingMs - (monotonic - issuedAt)));
}
export class RoomExpiry {
    private key: string | null = null;
    private deadline = 0;
    private lastWall = -1;
    private lastMono = -1;
    constructor(private readonly wall: () => number, private readonly monotonic: () => number) { }
    private observe(record: Retained, renew: boolean): number {
        const wall = this.wall(), mono = this.monotonic();
        requireValue(Number.isSafeInteger(wall) && wall > 0 && Number.isFinite(mono) && mono >= 0 && wall >= this.lastWall && mono >= this.lastMono && wall >= record.lastSeenWall && record.safeExpiryWall <= record.lastSeenWall + 600000, 'CLOCK_UNSAFE');
        this.lastWall = wall;
        this.lastMono = mono;
        const candidate = mono + Math.max(0, record.safeExpiryWall - wall);
        if (this.key !== record.memberId || renew) {
            this.key = record.memberId;
            this.deadline = candidate;
        }
        else
            this.deadline = Math.min(this.deadline, candidate);
        return Math.max(0, Math.floor(this.deadline - mono));
    }
    remaining(record: Retained): number { return this.observe(record, false); }
    renew(record: Retained): number { return this.observe(record, true); }
    clear(): void { this.key = null; this.deadline = 0; }
}
