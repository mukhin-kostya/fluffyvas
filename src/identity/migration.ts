import { exact, isId, isPositive, requireValue } from '../../shared/primitives.js';
import { randomId } from '../protocol/validation.js';
export interface AdmissionLimits {
    v: 2;
    lastSeenWall: number;
    generationStarts: number[];
    invalidJoins: number[];
}
export function validateAdmission(value: unknown, wall: number): AdmissionLimits {
    exact(value, ['v', 'lastSeenWall', 'generationStarts', 'invalidJoins']);
    requireValue(value.v === 2 && isPositive(value.lastSeenWall) && value.lastSeenWall <= wall);
    const lastSeenWall = value.lastSeenWall;
    function times(v: unknown, max: number): number[] {
        requireValue(Array.isArray(v) && v.length <= max);
        let previous = 0;
        for (const n of v) {
            requireValue(isPositive(n) && n >= previous && n <= lastSeenWall);
            previous = n;
        }
        return (v as number[]).filter(n => wall - n < 60000);
    }
    return { v: 2, lastSeenWall: wall, generationStarts: times(value.generationStarts, 3), invalidJoins: times(value.invalidJoins, 5) };
}
export function migrateRecords(store: IDBObjectStore, wall = Date.now()): void {
    const a = store.get('installation'), b = store.get('localAdmission');
    let remaining = 2;
    function complete(): void {
        if (--remaining)
            return;
        try {
            let id: string;
            if (a.result === undefined)
                id = randomId();
            else {
                const value: unknown = a.result;
                exact(value, ['installationId']);
                requireValue(isId(value.installationId));
                id = value.installationId;
            }
            let limits: AdmissionLimits = { v: 2, lastSeenWall: wall, generationStarts: [], invalidJoins: [] };
            if (b.result !== undefined) {
                try {
                    const old: unknown = b.result;
                    exact(old, ['v', 'generationStarts', 'invalidImports', 'lastSeenClock']);
                    requireValue(old.v === 1);
                    limits = validateAdmission({ v: 2, generationStarts: old.generationStarts, invalidJoins: old.invalidImports, lastSeenWall: old.lastSeenClock }, wall);
                }
                catch {
                    limits.generationStarts = Array(3).fill(wall) as number[];
                    limits.invalidJoins = Array(5).fill(wall) as number[];
                }
            }
            for (const key of ['session', 'sessionKey', 'replayMarkers', 'localAdmission'])
                store.delete(key);
            store.put({ v: 2, id }, 'installation');
            store.put(limits, 'admissionLimits');
            store.delete('pendingAdmission');
            store.delete('member');
            store.put({ v: 2, entries: [] }, 'ended');
            store.put({ version: 2, complete: true }, 'migration');
        }
        catch {
            store.transaction.abort();
        }
    }
    a.onsuccess = complete;
    b.onsuccess = complete;
}
