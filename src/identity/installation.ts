import { LocalDatabase } from './database.js';
import { DomainError } from '../protocol/errors.js';
import { id, randomId, record } from '../protocol/validation.js';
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
