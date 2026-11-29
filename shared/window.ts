import { positive, requireValue, ServiceFault, isHash, isUint } from './primitives.js';
export type Scope = 'invitation' | 'session' | 'control';
export class MessageWindow {
    lastReceived = 0;
    private next = 1;
    private readonly digests = new Map<number, {
        digest: string;
        scope: Scope;
    }>();
    private readonly pending = new Map<number, {
        scope: Scope;
        cleared: boolean;
        digest: string | null;
    }>();
    private readonly replies = new Map<number, {
        value: unknown;
        bytes: number;
        scope: Scope;
    }>();
    private bytes = 0;
    constructor(private readonly digestLimit = 64, private readonly byteLimit = 65536) { }
    get nextSendNo(): number { return positive(this.next); }
    nextSend(): number { positive(this.next); return this.next++; }
    admit(no: number, digest: string, scope: Scope = 'session', control = false): 'new' | 'duplicate' | 'old' {
        positive(no);
        requireValue(isHash(digest));
        const known = this.digests.get(no)?.digest ?? this.pending.get(no)?.digest;
        if (no <= this.lastReceived) {
            if (!known)
                return 'old';
            requireValue(known === digest, 'PROTOCOL_VIOLATION');
            return 'duplicate';
        }
        requireValue(no === this.lastReceived + 1, 'PROTOCOL_VIOLATION');
        if (this.pending.size >= (control ? 16 : 15))
            throw new ServiceFault('RATE_LIMITED');
        this.lastReceived = no;
        this.digests.set(no, { digest, scope });
        this.pending.set(no, { scope, cleared: false, digest });
        while (this.digests.size > this.digestLimit)
            this.digests.delete(this.digests.keys().next().value!);
        return 'new';
    }
    finish(no: number, value?: unknown, bytes = 0): boolean {
        requireValue(isUint(bytes));
        const pending = this.pending.get(no);
        requireValue(pending, 'PROTOCOL_VIOLATION');
        this.pending.delete(no);
        if (pending.cleared)
            return false;
        if (value === undefined || bytes > this.byteLimit)
            return true;
        while (this.replies.size >= 16 || this.bytes + bytes > this.byteLimit) {
            const oldest = this.replies.keys().next().value;
            if (oldest === undefined)
                break;
            this.remove(oldest);
        }
        this.replies.set(no, { value, bytes, scope: pending.scope });
        this.bytes += bytes;
        return true;
    }
    cached(no: number): unknown { return this.replies.get(no)?.value; }
    isPending(no: number): boolean { return this.pending.has(no); }
    clear(scope: Scope): void {
        for (const [no, p] of this.pending)
            if (p.scope === scope) {
                p.cleared = true;
                p.digest = null;
            }
        for (const [no, d] of this.digests)
            if (d.scope === scope)
                this.digests.delete(no);
        for (const [no, r] of this.replies)
            if (r.scope === scope)
                this.remove(no);
    }
    private remove(no: number): void {
        const r = this.replies.get(no);
        if (r)
            this.bytes -= r.bytes;
        this.replies.delete(no);
    }
    close(): void { this.pending.clear(); this.digests.clear(); this.replies.clear(); this.bytes = 0; }
}
