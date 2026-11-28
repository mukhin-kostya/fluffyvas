import { RuntimeClient } from '../protocol/runtime-client.js';
import type { NativePort } from '../background/runtime-router.js';
import type { CoordinatorCommand, CoordinatorState, RequestKey, ResultValue, RuntimeMessage } from '../protocol/model.js';
import { errorCode } from '../protocol/errors.js';
import { requireValid } from '../protocol/validation.js';
export interface CoordinatorHandler {
  handle(source: 'popup' | 'overlay', key: RequestKey, command: CoordinatorCommand): Promise<ResultValue>;
  disconnected(): void;
}
export class RuntimeEndpoint {
  private client: RuntimeClient | null = null;
  private ready = false;
  constructor(private readonly coordinator: CoordinatorHandler) {}
  async connect(port: NativePort): Promise<void> {
    requireValid(!this.client);
    const client = new RuntimeClient(port, message => this.receive(message), () => {
      if (this.client === client) { this.client = null; this.ready = false; this.coordinator.disconnected(); }
    });
    this.client = client;
    const result = await client.open({ kind: 'offscreen' });
    if (!result.outcome.ok) client.close();
    else if (this.client === client) this.ready = true;
  }
  private async receive(message: RuntimeMessage): Promise<void> {
    requireValid(message.type === 'coordinator.command');
    const client = this.client; requireValid(client);
    try {
      const result = await this.coordinator.handle(message.payload.source, message.payload.requestKey, message.payload.command);
      if (this.client === client) client.coordinatorResult(message, { ok: true, result });
    } catch (error) {
      if (this.client === client) client.coordinatorResult(message, { ok: false, code: errorCode(error, 'INVALID_MESSAGE') });
    }
  }
  publish(state: CoordinatorState): void {
    if (!this.ready || !this.client) return;
    try { this.client.state({ state }); } catch { this.client.close(); }
  }
  clear(scope: 'code' | 'session'): void { this.client?.clear(scope); }
  close(): void { this.ready = false; this.client?.close(); }
}
