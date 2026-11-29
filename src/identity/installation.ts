import { DomainError } from '../protocol/errors.js';
import { id, record, requireValid } from '../protocol/validation.js';
export async function roomInstallationId(database: import('./database.js').RoomDatabase): Promise<string> {
    try {
        const stored = (await database.snapshot()).installation;
        record(stored, ['v', 'id']);
        requireValid(stored.v === 2 && id(stored.id));
        return stored.id;
    }
    catch {
        throw new DomainError('STORAGE_FAILED');
    }
}
