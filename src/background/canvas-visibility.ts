import { DomainError } from '../protocol/errors.js';

export interface CanvasVisibilityStorage {
    read(): Promise<unknown>;
    write(enabled: boolean): Promise<void>;
}
// Separate fixed local preference: hiding a view never changes room membership.
export class CanvasVisibility {
    private value = false;
    private serial: Promise<unknown> = Promise.resolve();
    constructor(private readonly storage: CanvasVisibilityStorage = {
        read: async () => (await chrome.storage.local.get('canvasEnabled')).canvasEnabled as unknown,
        write: async enabled => { await chrome.storage.local.set({ canvasEnabled: enabled }); },
    }) {}
    get enabled(): boolean { return this.value; }
    async initialize(): Promise<void> {
        try {
            const value = await this.storage.read();
            if (value !== undefined && typeof value !== 'boolean') throw new Error('INVALID_VISIBILITY');
            this.value = value ?? true;
        } catch { throw new DomainError('STORAGE_FAILED'); }
    }
    async read(): Promise<boolean> { await this.serial; return this.value; }
    set(enabled: boolean, authorized: () => boolean): Promise<boolean> {
        const next = this.serial.then(async () => {
            if (!authorized()) throw new DomainError('UNAUTHORIZED');
            if (typeof enabled !== 'boolean') throw new DomainError('INVALID_MESSAGE');
            try { await this.storage.write(enabled); }
            catch { throw new DomainError('STORAGE_FAILED'); }
            this.value = enabled;
            return enabled;
        });
        this.serial = next.catch(() => {});
        return next;
    }
}
