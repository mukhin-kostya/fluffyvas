import type { ContextKind, PreferenceCommit, Preferences } from '../protocol/model.js';
import { DomainError } from '../protocol/errors.js';
import { palette, record, requireValid } from '../protocol/validation.js';
export interface PreferenceStorage {
    read(): Promise<unknown>;
    write(value: Preferences): Promise<void>;
}
export const preferenceStorage: PreferenceStorage = {
    async read() {
        await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
        return (await chrome.storage.local.get('preferences')).preferences as unknown;
    },
    async write(preferences) { await chrome.storage.local.set({ preferences }); },
};
const defaults = (): Preferences => ({ position: { x: 1, y: 1 }, color: 1 });
function validated(value: unknown): Preferences {
    record(value, ['position', 'color']);
    record(value.position, ['x', 'y']);
    const { x, y } = value.position;
    requireValid(typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1 &&
        typeof y === 'number' && Number.isFinite(y) && y >= 0 && y <= 1 && palette(value.color));
    return { position: { x, y }, color: value.color };
}
// Worker-only service. The router supplies actual, currently bound native-Port context;
// neither peer effects nor offscreen messages can call this write route.
export class PreferenceStore {
    private serial: Promise<unknown> = Promise.resolve();
    constructor(private readonly storage: PreferenceStorage = preferenceStorage) { }
    private exclusive<T>(work: () => Promise<T>): Promise<T> {
        const next = this.serial.then(work);
        this.serial = next.catch(() => { });
        return next;
    }
    private async load(): Promise<Preferences> {
        try {
            const value = await this.storage.read();
            return value === undefined ? defaults() : validated(value);
        }
        catch {
            throw new DomainError('STORAGE_FAILED');
        }
    }
    read(kind: ContextKind, authorized: () => boolean): Promise<Preferences | Pick<Preferences, 'position'>> {
        return this.exclusive(async () => {
            if (!authorized())
                throw new DomainError('UNAUTHORIZED');
            const value = await this.load();
            if (!authorized())
                throw new DomainError('UNAUTHORIZED');
            return kind === 'shell' ? { position: value.position } : value;
        });
    }
    commit(kind: ContextKind, command: PreferenceCommit, authorized: () => boolean): Promise<Preferences | Pick<Preferences, 'position'>> {
        return this.exclusive(async () => {
            if (!authorized() || (kind === 'shell' && command.target !== 'position'))
                throw new DomainError('UNAUTHORIZED');
            const old = await this.load();
            const value = validated({ position: command.target === 'color' ? old.position : command.position,
                color: command.target === 'position' ? old.color : command.color });
            if (!authorized())
                throw new DomainError('UNAUTHORIZED');
            try {
                await this.storage.write(value);
            }
            catch {
                throw new DomainError('STORAGE_FAILED');
            }
            return kind === 'shell' ? { position: value.position } : value;
        });
    }
}
