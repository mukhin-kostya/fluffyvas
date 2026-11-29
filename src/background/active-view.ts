import type { LocalContext } from './runtime-router.js';
import type { SessionStatus, RuntimeOutputs } from '../protocol/model.js';
export interface ActiveDocument {
    tabId: number | null;
    windowId: number | null;
    documentId: string | null;
    status: SessionStatus['siteAccess'];
}
const empty = (): ActiveDocument => ({ tabId: null, windowId: null, documentId: null, status: 'no-active-page' });
// Browser events retire authority synchronously; asynchronous discovery may only commit
// to the current epoch. No URL/title/history is retained in this authority record.
export class ActiveView {
    private version = 0;
    value = empty();
    constructor(private readonly retired: (reason: RuntimeOutputs['view.revoke']['reason']) => void = () => { }) { }
    get epoch(): number { return this.version; }
    invalidate(reason: RuntimeOutputs['view.revoke']['reason']): void {
        this.version++;
        this.value = empty();
        this.retired(reason);
    }
    commit(epoch: number, value: ActiveDocument): boolean {
        if (epoch !== this.version)
            return false;
        const old = this.value;
        if (old.tabId !== value.tabId || old.windowId !== value.windowId || old.documentId !== value.documentId || old.status !== value.status)
            this.retired(old.documentId && old.tabId === value.tabId ? 'document-changed' : 'inactive-view');
        this.value = value;
        return true;
    }
    current(context: LocalContext): boolean {
        const value = this.value;
        return context.active && value.status === 'granted' && !!value.documentId && context.tabId === value.tabId &&
            (context.kind !== 'shell' || context.frameId === 0 && context.documentId === value.documentId);
    }
}
