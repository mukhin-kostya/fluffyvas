import type { NativePort } from '../../src/background/runtime-router.js';
export class TestPort implements NativePort {
  readonly messages: unknown[] = [];
  disconnected = false;
  peer: TestPort | null = null;
  private incoming: ((value: unknown) => void)[] = [];
  private disconnecting: (() => void)[] = [];
  constructor(readonly sender?: chrome.runtime.MessageSender,readonly name:string='fluffyvas-v2') {}
  onMessage = { addListener: (listener: (value: unknown) => void): void => { this.incoming.push(listener); } };
  onDisconnect = { addListener: (listener: () => void): void => { this.disconnecting.push(listener); } };
  receive(value: unknown): void { for (const callback of this.incoming) callback(value); }
  postMessage(value: unknown): void {
    if (this.disconnected) throw new Error('Closed');
    this.messages.push(structuredClone(value));
    if (this.peer) queueMicrotask(() => this.peer?.receive(structuredClone(value)));
  }
  disconnect(): void {
    if (this.disconnected) return; this.disconnected = true;
    for (const callback of this.disconnecting) callback(); this.peer?.disconnect();
  }
}
export const settle = () => new Promise<void>(resolve => setTimeout(resolve, 10));
