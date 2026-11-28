import { Coordinator } from './coordinator.js';
import { RuntimeEndpoint } from './runtime-endpoint.js';
let endpoint: RuntimeEndpoint;
let retry: ReturnType<typeof setTimeout> | null = null;
const coordinator = new Coordinator(undefined, state => endpoint?.publish(state), scope => endpoint?.clear(scope));
endpoint = new RuntimeEndpoint({
  handle: (source, key, command) => coordinator.handle(source, key, command),
  disconnected() { if (!retry) retry = setTimeout(() => { retry = null; void connect(); }, 500); },
});
async function connect(): Promise<void> {
  try { await coordinator.initialize(); await endpoint.connect(chrome.runtime.connect({ name: 'fluffyvas-v1' })); endpoint.publish(coordinator.state()); }
  catch { if (!retry) retry = setTimeout(() => { retry = null; void connect(); }, 1000); }
}
void connect();
