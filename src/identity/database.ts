import { ServiceFault } from '../../shared/primitives.js';
import { migrateRecords } from './migration.js';
import { DomainError } from '../protocol/errors.js';
import { record, requireValid } from '../protocol/validation.js';
const DATABASE = 'fluffyvas-v1';
const STORE = 'records';
export type RoomKey = 'installation' | 'migration' | 'admissionLimits' | 'pendingAdmission' | 'member' | 'ended';
export type RoomDraft = Record<RoomKey, unknown>;
const ROOM_KEYS: RoomKey[] = ['installation', 'migration', 'admissionLimits', 'pendingAdmission', 'member', 'ended'];
export class RoomDatabase {
    private opened: Promise<IDBDatabase> | null = null;
    constructor(private readonly factory: IDBFactory = indexedDB) { }
    private open(): Promise<IDBDatabase> {
        if (this.opened)
            return this.opened;
        this.opened = new Promise((resolve, reject) => {
            let settled = false;
            const request = this.factory.open(DATABASE, 2);
            const fail = () => {
                if (settled)
                    return;
                settled = true;
                this.opened = null;
                reject(new DomainError('STORAGE_FAILED'));
            };
            const timer = setTimeout(fail, 2000);
            request.onerror = request.onblocked = () => { clearTimeout(timer); fail(); };
            request.onupgradeneeded = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains(STORE))
                    db.createObjectStore(STORE);
                migrateRecords(request.transaction!.objectStore(STORE));
            };
            request.onsuccess = () => {
                clearTimeout(timer);
                const db = request.result;
                if (settled) {
                    db.close();
                    return;
                }
                settled = true;
                db.onversionchange = () => { db.close(); this.opened = null; };
                resolve(db);
            };
        });
        return this.opened;
    }
    private async run<T>(write: boolean, mutate: (draft: RoomDraft) => T): Promise<T> {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, write ? 'readwrite' : 'readonly'), store = tx.objectStore(STORE);
            const timer = setTimeout(() => {
                try {
                    tx.abort();
                }
                catch { }
                reject(new DomainError('STORAGE_FAILED'));
            }, 2000);
            const draft = Object.fromEntries(ROOM_KEYS.map(key => [key, undefined])) as RoomDraft;
            let remaining = ROOM_KEYS.length, result: T, failure: unknown;
            for (const key of ROOM_KEYS) {
                const request = store.get(key);
                request.onsuccess = () => {
                    draft[key] = request.result as unknown;
                    if (--remaining)
                        return;
                    try {
                        requireValid(draft.migration && typeof draft.migration === 'object');
                        record(draft.migration, ['version', 'complete']);
                        requireValid(draft.migration.version === 2 && draft.migration.complete === true);
                        result = mutate(draft);
                        if (result instanceof Promise)
                            throw new Error('STORAGE_FAILED');
                        if (write)
                            for (const key of ROOM_KEYS) {
                                if (draft[key] === undefined)
                                    store.delete(key);
                                else
                                    store.put(draft[key], key);
                            }
                    }
                    catch (error) {
                        failure = error instanceof DomainError || error instanceof ServiceFault ? error : new DomainError('STORAGE_FAILED');
                        tx.abort();
                    }
                };
            }
            tx.oncomplete = () => { clearTimeout(timer); resolve(result); };
            tx.onerror = tx.onabort = () => { clearTimeout(timer); reject(failure ?? new DomainError('STORAGE_FAILED')); };
        });
    }
    snapshot(): Promise<RoomDraft> { return this.run(false, draft => draft); }
    atomic<T>(mutate: (draft: RoomDraft) => T): Promise<T> { return this.run(true, mutate); }
    async close(): Promise<void> {
        const opened = this.opened;
        this.opened = null;
        if (opened)
            (await opened).close();
    }
}
