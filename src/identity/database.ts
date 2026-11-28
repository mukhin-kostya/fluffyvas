import { DomainError } from '../protocol/errors.js';
const DATABASE = 'fluffyvas-v1';
const STORE = 'records';
const KEYS = ['installation', 'localAdmission', 'session', 'sessionKey', 'replayMarkers'] as const;
type RecordKey = typeof KEYS[number];
export type DatabaseDraft = { [K in RecordKey]: unknown };
export interface StorageFaults { check(stage: 'before-write' | 'before-commit'): void }

// Fixed local keys only. This interface is never registered as a runtime capability.
// Reads remain unknown until the owning record validator has checked them.
export class LocalDatabase {
  private opened: Promise<IDBDatabase> | undefined;
  constructor(private readonly factory: IDBFactory = indexedDB, private readonly faults?: StorageFaults) {}
  private open(): Promise<IDBDatabase> {
    if (this.opened) return this.opened;
    this.opened = new Promise((resolve, reject) => {
      let failed = false;
      const request = this.factory.open(DATABASE, 1);
      const timer = setTimeout(() => { failed = true; this.opened = undefined; reject(new DomainError('STORAGE_FAILED')); }, 2000);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onerror = request.onblocked = () => { clearTimeout(timer); failed = true; this.opened = undefined; reject(new DomainError('STORAGE_FAILED')); };
      request.onsuccess = () => {
        const db = request.result;
        clearTimeout(timer);
        if (failed) { db.close(); return; }
        db.onversionchange = () => { db.close(); this.opened = undefined; };
        resolve(db);
      };
    });
    return this.opened;
  }
  async snapshot(): Promise<DatabaseDraft> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const timer = setTimeout(() => { try { tx.abort(); } catch { /* Already settled. */ } reject(new DomainError('STORAGE_FAILED')); }, 2000);
      const draft = Object.fromEntries(KEYS.map(key => [key, undefined])) as DatabaseDraft;
      for (const key of KEYS) {
        const request = tx.objectStore(STORE).get(key);
        request.onsuccess = () => { draft[key] = request.result as unknown; };
      }
      tx.oncomplete = () => { clearTimeout(timer); resolve(draft); };
      tx.onerror = tx.onabort = () => { clearTimeout(timer); reject(new DomainError('STORAGE_FAILED')); };
    });
  }
  async atomic<T>(mutate: (draft: DatabaseDraft) => T): Promise<T> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const timer = setTimeout(() => { try { tx.abort(); } catch { /* Already settled. */ } reject(new DomainError('STORAGE_FAILED')); }, 2000);
      const store = tx.objectStore(STORE);
      const draft = Object.fromEntries(KEYS.map(key => [key, undefined])) as DatabaseDraft;
      let remaining = KEYS.length;
      let result: T;
      let failure: unknown;
      for (const key of KEYS) {
        const request = store.get(key);
        request.onsuccess = () => {
          draft[key] = request.result as unknown;
          if (--remaining !== 0) return;
          try {
            this.faults?.check('before-write');
            result = mutate(draft);
            if (result instanceof Promise) throw new Error('Atomic mutations must be synchronous');
            for (const fixedKey of KEYS) {
              if (draft[fixedKey] === undefined) store.delete(fixedKey);
              else store.put(draft[fixedKey], fixedKey);
            }
            this.faults?.check('before-commit');
          } catch (error) { failure = error; tx.abort(); }
        };
      }
      tx.oncomplete = () => { clearTimeout(timer); resolve(result); };
      tx.onerror = tx.onabort = () => { clearTimeout(timer); reject(failure ?? new DomainError('STORAGE_FAILED')); };
    });
  }
  async close(): Promise<void> {
    if (this.opened) (await this.opened).close();
    this.opened = undefined;
  }
}
