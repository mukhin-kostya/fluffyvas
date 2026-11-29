import { RoomRuntimeClient } from '../protocol/runtime-client.js';
import type { RoomOutput } from '../../shared/runtime-schemas.js';
import { position } from '../../shared/runtime-schemas.js';
import { object, capability } from '../../shared/primitives.js';
export async function bootstrapShell(onMessage: (message: RoomOutput) => void, onClose: () => void) {
    const client = new RoomRuntimeClient(chrome.runtime.connect({ name: 'fluffyvas-v2' }), onMessage, onClose);
    try {
        if (!(await client.open({ kind: 'shell' })).outcome.ok)
            throw new Error('UNAUTHORIZED');
        const result = await client.request('view.register', {});
        if (!result.outcome.ok)
            throw new Error('UNAUTHORIZED');
        return { client, ...object({ mountCapability: capability, position })(result.outcome.result) };
    }
    catch (error) {
        client.close();
        throw error;
    }
}
