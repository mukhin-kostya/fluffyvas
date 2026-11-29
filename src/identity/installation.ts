import { LocalDatabase } from './database.js';
import { DomainError } from '../protocol/errors.js';
import { id, randomId, record, requireValid } from '../protocol/validation.js';
export async function installationId(database: LocalDatabase): Promise<string> {
  return database.atomic(draft => {
    if (draft.installation === undefined) {
      const installationId = randomId(); draft.installation = { installationId }; return installationId;
    }
    try {
      record(draft.installation, ['installationId']);
      if (!id(draft.installation.installationId)) throw new Error();
      return draft.installation.installationId;
    } catch { throw new DomainError('IDENTITY_UNAVAILABLE'); }
  });
}

export async function roomInstallationId(database: import('./database.js').RoomDatabase): Promise<string> {
    try {
        const stored = (await database.snapshot()).installation;
        record(stored, ['v', 'id']);
        requireValid(stored.v === 2 && id(stored.id));
        return stored.id;
    } catch { throw new DomainError('STORAGE_FAILED'); }
}
