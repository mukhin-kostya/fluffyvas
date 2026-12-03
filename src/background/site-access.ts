import type { LocalContext } from './runtime-router.js';
import type { RuntimeOutputs } from '../protocol/model.js';
import { DomainError } from '../protocol/errors.js';
import { ActiveView, type ActiveDocument } from './active-view.js';
export class SiteAccess {
    readonly authority: ActiveView;
    private refreshing: Promise<void> | null = null;
    private mountedDocument: string | null = null;
    constructor(retired: (reason: RuntimeOutputs['view.revoke']['reason']) => void = () => { }, private readonly enabled: () => boolean = () => true) {
        this.authority = new ActiveView(reason => { this.mountedDocument = null; retired(reason); });
    }
    get tabId() { return this.authority.value.tabId; }
    get status() { return this.authority.value.status; }
    invalidate(reason: RuntimeOutputs['view.revoke']['reason']): void { this.authority.invalidate(reason); }
    retired(): void { this.mountedDocument = null; }
    refresh(): Promise<void> {
        if (!this.refreshing)
            this.refreshing = this.discover().finally(() => { this.refreshing = null; });
        return this.refreshing;
    }
    private async discover(): Promise<void> {
        const deadline = performance.now() + 2000;
        do {
            const epoch = this.authority.epoch;
            let value: ActiveDocument = { tabId: null, windowId: null, documentId: null, status: 'no-active-page' };
            try {
                const focused = await chrome.windows.getLastFocused();
                if (focused.focused && focused.type === 'normal' && !focused.incognito && focused.id !== undefined) {
                    const tab = (await chrome.tabs.query({ active: true, windowId: focused.id }))[0];
                    if (tab?.id !== undefined && !tab.incognito) {
                        value = { ...value, tabId: tab.id, windowId: focused.id, status: 'not-granted' };
                        if (tab.url) {
                            const url = new URL(tab.url);
                            if (!['http:', 'https:'].includes(url.protocol))
                                value.status = 'unsupported';
                            else if (await chrome.permissions.contains({ origins: [url.origin + '/*'] })) {
                                if (!this.enabled())
                                    value.status = 'granted';
                                else {
                                    // The native result supplies identity. The function reads no page data.
                                    const result = await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [0] }, world: 'ISOLATED', func: () => undefined });
                                    const documentId = result.find(entry => entry.frameId === 0)?.documentId;
                                    if (documentId) {
                                        value.documentId = documentId;
                                        value.status = 'granted';
                                    }
                                }
                            }
                        }
                    }
                }
            }
            catch { /* Navigation/permission races stay denied until a fresh browser event/read. */ }
            if (this.authority.commit(epoch, value))
                return;
        } while (performance.now() < deadline);
    }
    current(context: LocalContext): boolean { return this.enabled() && this.authority.current(context); }
    async request(): Promise<{
        requested: true;
    }> {
        await this.refresh();
        if (this.tabId === null || this.status === 'unsupported')
            throw new DomainError('SITE_ACCESS_UNAVAILABLE');
        // The popup requests persistent host access directly in its trusted click.
        // A temporary activeTab grant alone must never enable page integration.
        if (this.status !== 'granted')
            throw new DomainError('SITE_ACCESS_REQUIRED');
        return { requested: true };
    }
    async inject(force = false): Promise<void> {
        if (!this.enabled()) return;
        await this.refresh();
        const { tabId, documentId, status } = this.authority.value;
        if (!this.enabled() || tabId === null || !documentId || status !== 'granted' || !force && this.mountedDocument === documentId)
            return;
        this.mountedDocument = documentId;
        try {
            await chrome.scripting.executeScript({ target: { tabId, documentIds: [documentId] }, files: ['content/main.js'], world: 'ISOLATED' });
        }
        catch {
            if (this.mountedDocument === documentId)
                this.mountedDocument = null;
        }
    }
}
