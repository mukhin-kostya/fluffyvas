import type { LocalContext } from './runtime-router.js';
import type { PreferenceCommit, Preferences } from '../protocol/model.js';
import { PreferenceStore } from './preferences.js';
import { DomainError } from '../protocol/errors.js';
export async function commitPreferences(context: LocalContext, command: PreferenceCommit, store: PreferenceStore,
  bound: () => boolean, ready: () => boolean, placed: (position: Preferences['position']) => void): Promise<Preferences | Pick<Preferences, 'position'>> {
  const color = command.target !== 'position';
  const authorized = () => context.active && context.kind !== 'offscreen' && bound() && (!color || ready());
  if (!authorized() || (context.kind === 'shell' && color)) throw new DomainError('UNAUTHORIZED');
  const result = await store.commit(context.kind, command, authorized);
  if (command.target !== 'color') placed(result.position); return result;
}
