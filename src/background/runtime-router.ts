import { LIMITS } from '../protocol/constants.js';
import { TokenBucket, systemClock, type Clock } from '../protocol/clock.js';
import { DomainError, errorCode } from '../protocol/errors.js';
import { BoundedSerialQueue, RuntimeMessageWindow, canonicalRuntimeFrame } from '../protocol/message-window.js';
import { runtimeFrameDigest } from '../protocol/runtime-digest.js';
import type { ContextKind, CoordinatorCommand, Outcome, ResultValue, RuntimeMessage, RuntimeOutputs } from '../protocol/model.js';
import { authorizeRuntimeRequest, runtimeObjectSize, validateRuntimeMessage } from '../protocol/runtime-validation.js';
import { randomId, requireValid } from '../protocol/validation.js';

export interface NativePort {
  name: string; sender?: chrome.runtime.MessageSender | undefined;
  postMessage(message: unknown): void;
  disconnect(): void;
  onMessage: { addListener(callback: (message: unknown) => void): void };
  onDisconnect: { addListener(callback: () => void): void };
}
export interface LocalContext {
  readonly kind: ContextKind; readonly channelId: string; readonly port: NativePort;
  readonly tabId: number | null; readonly frameId: number | null; readonly documentId: string | null;
  active: boolean;
}
export interface RouterHooks {
  // Synchronous capability/current-document reservation: called only after schema,
  // native sender, opening rate and channel-capacity checks. Never grants by kind alone.
  authorize(context: LocalContext, opening: Extract<RuntimeMessage, { type: 'runtime.open' }>): boolean;
  current(context: LocalContext): boolean;
  handle(context: LocalContext, message: RuntimeMessage): Promise<ResultValue>;
  state(context: LocalContext, state: RuntimeOutputs['coordinator.state']): void;
  closed(context: LocalContext): void;
}
interface PendingCommand { type: CoordinatorCommand['type']; key: { channelId: string; messageNo: number };
  resolve(outcome: Outcome): void; timer: ReturnType<typeof setTimeout> }
interface Channel {
  context: LocalContext; window: RuntimeMessageWindow; openingDigest: string;
  commands: Map<number, PendingCommand>; send(message: RuntimeMessage): void; close(): void;
}
const SCOPE = (type: string) => type.startsWith('pair.') ? 'code' as const :
  ['view.read', 'draw.propose'].includes(type) ? 'session' as const : 'control' as const;

export class RuntimeRouter {
  private readonly channels = new Set<Channel>();
  private readonly openingRate: TokenBucket;
  constructor(private readonly extensionId: string, private readonly hooks: RouterHooks, private readonly clock: Clock = systemClock) {
    this.openingRate = new TokenBucket(32, 64, clock);
  }
  private senderKind(port: NativePort): ContextKind {
    const sender = port.sender;
    requireValid(port.name === 'fluffyvas-v1' && sender?.id === this.extensionId && !sender.tab?.incognito && sender.documentLifecycle !== 'prerender');
    const origin = `chrome-extension://${this.extensionId}`;
    if (sender.url === `${origin}/popup/index.html` && (sender.tab === undefined || sender.frameId === 0)) return 'popup';
    if (sender.url === `${origin}/offscreen/index.html` && sender.tab === undefined) return 'offscreen';
    requireValid(Number.isInteger(sender.tab?.id) && typeof sender.documentId === 'string');
    if (sender.url === `${origin}/overlay/index.html` && (sender.frameId ?? 0) > 0) return 'overlay';
    requireValid(sender.frameId === 0 && typeof sender.url === 'string' && /^https?:\/\//.test(sender.url));
    return 'shell';
  }
  attach(port: NativePort): void {
    let kind: ContextKind;
    try { kind = this.senderKind(port); } catch { port.disconnect(); return; }
    let channel: Channel | null = null, closed = false;
    const rate = new TokenBucket(500, 1000, this.clock);
    const timer = setTimeout(() => close(), LIMITS.leaseMs);
    const close = () => {
      if (closed) return; closed = true; clearTimeout(timer); queue.close();
      if (channel) {
        channel.context.active = false; channel.window.close(); this.channels.delete(channel);
        for (const pending of channel.commands.values()) { clearTimeout(pending.timer); pending.resolve({ ok: false, code: 'OUTCOME_UNKNOWN' }); }
        channel.commands.clear(); this.hooks.closed(channel.context);
      }
      try { port.disconnect(); } catch { /* Already disconnected. */ }
    };
    const send = (message: RuntimeMessage) => {
      if (closed) throw new DomainError('CHANNEL_CLOSED');
      const checked = validateRuntimeMessage(message);
      try { port.postMessage(checked); } catch { close(); throw new DomainError('CHANNEL_CLOSED'); }
    };
    const queue = new BoundedSerialQueue<RuntimeMessage>(async message => {
      const hash = await runtimeFrameDigest(canonicalRuntimeFrame(message));
      if (closed) return;
      if (message.type === 'runtime.open') {
        authorizeRuntimeRequest(message, kind);
        if (channel) {
          requireValid(hash === channel.openingDigest);
          const cached = channel.window.result(1); if (cached) send(cached); return;
        }
        requireValid(this.channels.size < LIMITS.runtimeChannels &&
          !(kind === 'offscreen' && [...this.channels].some(c => c.context.kind === 'offscreen')));
        const sender = port.sender!;
        const context: LocalContext = { kind, channelId: randomId(), port, tabId: sender.tab?.id ?? null,
          frameId: sender.frameId ?? null, documentId: sender.documentId ?? null, active: true };
        requireValid(this.hooks.authorize(context, message));
        const window = new RuntimeMessageWindow(); window.admit(1, hash, 'control');
        channel = { context, window, openingDigest: hash, commands: new Map(), send, close }; this.channels.add(channel); clearTimeout(timer);
        const result: RuntimeMessage = { v: 1, type: 'runtime.result', channelId: context.channelId,
          messageNo: window.nextSend(), replyTo: 1, payload: { requestType: 'runtime.open', outcome: { ok: true, result: { channelId: context.channelId } } } };
        window.complete(1, result); send(result); return;
      }
      requireValid(channel && message.channelId === channel.context.channelId && this.hooks.current(channel.context));
      const current = channel, window = current.window;
      if (kind === 'offscreen') requireValid(message.type === 'coordinator.result' || message.type === 'coordinator.state');
      else authorizeRuntimeRequest(message, kind);
      const admitted = window.admit(message.messageNo, hash, SCOPE(message.type), message.type === 'session.leave');
      if (admitted !== 'new') {
        if (admitted === 'duplicate' && kind !== 'offscreen') { const result = window.result(message.messageNo); if (result) send(result); }
        return;
      }
      if (message.type === 'coordinator.result') {
        const pending = current.commands.get(message.replyTo!);
        requireValid(pending && pending.type === message.payload.requestType && pending.key.channelId === message.payload.requestKey.channelId &&
          pending.key.messageNo === message.payload.requestKey.messageNo);
        clearTimeout(pending.timer); current.commands.delete(message.replyTo!); window.finish(message.messageNo);
        pending.resolve(message.payload.outcome); return;
      }
      if (message.type === 'coordinator.state') { window.finish(message.messageNo); this.hooks.state(current.context, message.payload); return; }
      // Admit first, then execute asynchronously. A slow command cannot queue Leave
      // behind its native work; command ownership/cancellation is enforced by handlers.
      void this.hooks.handle(current.context, message).then(
        result => answer({ ok: true, result }), error => answer({ ok: false, code: errorCode(error, 'INVALID_MESSAGE') }),
      ).catch(() => close());
      const request = message;
      function answer(outcome: Outcome): void {
        if (closed || !current.context.active || !current.window.isPending(request.messageNo)) return;
        requireValid(!request.type.startsWith('coordinator.') && !request.type.startsWith('view.state'));
        const response = validateRuntimeMessage({ v: 1, type: 'runtime.result', channelId: current.context.channelId,
          messageNo: window.nextSend(), replyTo: request.messageNo, payload: { requestType: request.type, outcome } });
        send(window.complete(request.messageNo, response));
      }
    }, () => close());
    port.onMessage.addListener(value => {
      try {
        if (closed || !rate.consume() || (!channel && !this.openingRate.consume())) { close(); return; }
        const checked = validateRuntimeMessage(value); queue.push(checked, runtimeObjectSize(checked));
      } catch { close(); }
    });
    port.onDisconnect.addListener(close);
  }
  command(source: LocalContext, message: RuntimeMessage, command: CoordinatorCommand): Promise<Outcome> {
    requireValid(source.active && (source.kind === 'popup' || source.kind === 'overlay') && this.hooks.current(source));
    const channel = [...this.channels].find(c => c.context.kind === 'offscreen');
    if (!channel) return Promise.resolve({ ok: false, code: 'CHANNEL_CLOSED' });
    const maximum = command.type === 'session.leave' ? LIMITS.runtimeRequests : LIMITS.runtimeRequests - 1;
    if (channel.commands.size >= maximum) return Promise.resolve({ ok: false, code: 'BUSY' });
    const no = channel.window.nextSendMessageNo, key = { channelId: source.channelId, messageNo: message.messageNo };
    const frame = validateRuntimeMessage({ v: 1, type: 'coordinator.command', channelId: channel.context.channelId, messageNo: no,
      replyTo: null, payload: { requestKey: key, source: source.kind, command } });
    channel.window.nextSend();
    return new Promise(resolve => {
      const timer = setTimeout(() => { channel.close(); }, LIMITS.workMs);
      channel.commands.set(no, { type: command.type, key, resolve, timer });
      try { channel.send(frame); } catch { channel.close(); }
    });
  }
  event(context: LocalContext, type: 'view.state' | 'view.place' | 'view.revoke', payload: RuntimeOutputs[typeof type]): void {
    const channel = [...this.channels].find(c => c.context === context);
    if (!channel || !context.active) return;
    requireValid(context.kind !== 'offscreen' && (context.kind !== 'shell' || type === 'view.place' || type === 'view.revoke'));
    if (context.kind === 'popup' && type === 'view.state') requireValid((payload as RuntimeOutputs['view.state']).state.canvas === null);
    channel.send(validateRuntimeMessage({ v: 1, type, channelId: context.channelId, messageNo: channel.window.nextSend(), replyTo: null, payload }));
  }
  clear(scope: 'code' | 'session'): void { for (const channel of this.channels) channel.window.clearScope(scope); }
  close(context: LocalContext): void { [...this.channels].find(c => c.context === context)?.close(); }
  get contexts(): readonly LocalContext[] { return [...this.channels].map(c => c.context); }
}

export { RoomRuntimeRouter } from './room-runtime-router.js';
