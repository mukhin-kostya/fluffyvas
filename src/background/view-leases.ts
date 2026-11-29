import type { LocalContext } from './runtime-router.js';
import type { Lease, Position, RuntimeOutputs } from '../protocol/model.js';
import { systemClock, type Clock } from '../protocol/clock.js';
import { randomId, requireValid } from '../protocol/validation.js';
interface Mount {
    capability: string;
    deadline: number;
    shell: LocalContext;
    child: LocalContext | null;
    consumed: boolean;
    leaseId: string | null;
    leaseDeadline: number;
}
export class ViewLeases {
    private mount: Mount | null = null;
    constructor(private readonly current: (context: LocalContext) => boolean, private readonly event: (context: LocalContext, type: 'view.revoke', payload: RuntimeOutputs['view.revoke']) => void, private readonly close: (context: LocalContext) => void, private readonly clock: Clock = systemClock) { }
    async initialize(): Promise<void> {
        await chrome.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
        await chrome.storage.session.remove('viewLease');
    }
    register(shell: LocalContext, position: Position): {
        mountCapability: string;
        position: Position;
    } {
        requireValid(shell.kind === 'shell' && shell.documentId && this.current(shell));
        this.revoke('inactive-view');
        const mount: Mount = { capability: randomId(32), deadline: this.clock.now() + 5000, shell,
            child: null, consumed: false, leaseId: null, leaseDeadline: 0 };
        this.mount = mount;
        return { mountCapability: mount.capability, position };
    }
    reserve(child: LocalContext, capability: string): boolean {
        const mount = this.mount;
        if (!mount || mount.consumed || mount.child || capability !== mount.capability || child.kind !== 'overlay' ||
            child.tabId !== mount.shell.tabId || !child.documentId || child.frameId === 0 ||
            !this.current(mount.shell) || !this.current(child) || this.clock.now() >= mount.deadline)
            return false;
        mount.child = child;
        return true;
    }
    async consume(child: LocalContext, capability: string): Promise<Lease> {
        const mount = this.mount;
        requireValid(mount && mount.child === child && !mount.consumed && capability === mount.capability && this.current(child) && this.clock.now() < mount.deadline);
        mount.consumed = true;
        mount.leaseId = randomId(32);
        mount.capability = '';
        return this.renew(child, mount.leaseId);
    }
    async renew(child: LocalContext, leaseId: string): Promise<Lease> {
        const mount = this.mount;
        requireValid(mount && mount.child === child && mount.consumed && leaseId === mount.leaseId && this.current(child) && this.current(mount.shell) &&
            (mount.leaseDeadline === 0 || this.clock.now() < mount.leaseDeadline));
        const issuedAt = this.clock.now();
        mount.leaseDeadline = issuedAt + 5000;
        await chrome.storage.session.set({ viewLease: { tabId: child.tabId, frameId: child.frameId, documentId: child.documentId,
                parentDocumentId: mount.shell.documentId, leaseId, active: true } });
        requireValid(this.mount === mount && this.current(child));
        return { leaseId, expiresInMs: Math.max(0, Math.floor(mount.leaseDeadline - this.clock.now())) };
    }
    valid(context: LocalContext, leaseId?: string): boolean {
        const mount = this.mount;
        return !!mount && context === mount.child && mount.consumed && (leaseId === undefined || mount.leaseId === leaseId) &&
            this.current(context) && this.current(mount.shell) && this.clock.now() < mount.leaseDeadline;
    }
    bound(context: LocalContext): boolean {
        return this.mount?.child === context && this.current(context) &&
            (this.mount.consumed ? this.valid(context) : this.clock.now() < this.mount.deadline);
    }
    shell(context: LocalContext): boolean { return this.mount?.shell === context && this.current(context); }
    lease(context: LocalContext): Lease | null {
        return this.valid(context) ? { leaseId: this.mount!.leaseId!, expiresInMs: Math.max(0, Math.floor(this.mount!.leaseDeadline - this.clock.now())) } : null;
    }
    disconnected(context: LocalContext): void { if (this.mount?.shell === context || this.mount?.child === context)
        this.revoke('channel-closed'); }
    revoke(reason: RuntimeOutputs['view.revoke']['reason']): void {
        const mount = this.mount;
        if (!mount)
            return;
        this.mount = null;
        for (const context of [mount.shell, mount.child])
            if (context?.active) {
                try {
                    this.event(context, 'view.revoke', { reason });
                }
                finally {
                    this.close(context);
                }
            }
        void chrome.storage.session.remove('viewLease').catch(() => { });
    }
}
