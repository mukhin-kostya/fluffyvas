import type { Page } from '@playwright/test';
// Inspect one unrelated synthetic record only. Never serialize session/key records.
export function unrelatedRecord(page: Page, write = false): Promise<unknown> {
  return page.evaluate(write => new Promise((resolve, reject) => {
    const opening = indexedDB.open('fluffyvas-v1', 1);
    opening.onerror = () => reject(new Error('Synthetic record unavailable'));
    opening.onsuccess = () => {
      const database = opening.result, transaction = database.transaction('records', write ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('records'); let value: unknown;
      const request = write ? store.put('unchanged', 'unrelated-sentinel') : store.get('unrelated-sentinel');
      request.onsuccess = () => { value = write ? 'unchanged' : request.result as unknown; };
      transaction.oncomplete = () => { database.close(); resolve(value); };
      transaction.onerror = () => { database.close(); reject(new Error('Synthetic record unavailable')); };
    };
  }), write);
}
