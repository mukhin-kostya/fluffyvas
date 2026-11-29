export class Bucket {
    private tokens: number;
    private last: number;
    constructor(private readonly rate: number, private readonly burst: number, private readonly now: () => number = () => performance.now()) {
        this.tokens = burst;
        this.last = now();
    }
    take(cost = 1): boolean {
        const now = this.now();
        if (!Number.isFinite(now) || now < this.last || !Number.isFinite(cost) || cost < 0)
            return false;
        this.tokens = Math.min(this.burst, this.tokens + (now - this.last) * this.rate / 1000);
        this.last = now;
        if (this.tokens < cost)
            return false;
        this.tokens -= cost;
        return true;
    }
}
export class OpeningLimits {
    private readonly ordinary: Bucket;
    private readonly control: Bucket;
    private readonly sources = new Map<string, {
        last: number;
        ordinary: Bucket;
        control: Bucket;
    }>();
    constructor(private readonly now: () => number = () => performance.now()) {
        this.ordinary = new Bucket(16, 32, now);
        this.control = new Bucket(8, 16, now);
    }
    open(source: string, control: boolean): boolean {
        const now = this.now();
        for (const [key, value] of this.sources)
            if (now - value.last >= 60000)
                this.sources.delete(key);
        let value = this.sources.get(source);
        if (!value) {
            if (this.sources.size >= 256)
                return false;
            value = { last: now, ordinary: new Bucket(2, 8, this.now), control: new Bucket(2, 4, this.now) };
            this.sources.set(source, value);
        }
        value.last = now;
        return (control ? value.control : value.ordinary).take() && (control ? this.control : this.ordinary).take();
    }
}
export const LIMITS = { rooms: 8, metadata: 256, dataSockets: 32, unauthenticated: 16, controlSockets: 8, frame: 16384, queueCount: 32, queueBytes: 524288, pauseBytes: 65536, resumeBytes: 16384, authMs: 5000, stallMs: 2000 } as const;
