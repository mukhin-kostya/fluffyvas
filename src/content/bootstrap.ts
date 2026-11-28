import { RuntimeClient } from '../protocol/runtime-client.js';
import type { Position, RuntimeMessage } from '../protocol/model.js';
import { DomainError } from '../protocol/errors.js';
export async function bootstrapShell(onMessage: (message: RuntimeMessage) => void, onClose: () => void): Promise<{
  client: RuntimeClient; mountCapability: string; position: Position;
}> {
  const client = new RuntimeClient(chrome.runtime.connect({ name: 'fluffyvas-v1' }), onMessage, onClose);
  try {
    if (!(await client.open({ kind: 'shell' })).outcome.ok) throw new DomainError('UNAUTHORIZED');
    const result = await client.request('view.register', {});
    if (!result.outcome.ok || !('mountCapability' in result.outcome.result)) throw new DomainError('UNAUTHORIZED');
    return { client, mountCapability: result.outcome.result.mountCapability, position: result.outcome.result.position };
  } catch (error) { client.close(); throw error; }
}
