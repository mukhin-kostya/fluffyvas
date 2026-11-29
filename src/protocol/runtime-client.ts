import type { NativePort } from '../background/runtime-router.js';
import { LIMITS } from './constants.js';
import { systemClock, TokenBucket, type Clock } from './clock.js';
import { DomainError } from './errors.js';
import { BoundedSerialQueue, RuntimeMessageWindow, canonicalRuntimeFrame } from './message-window.js';
import { runtimeFrameDigest } from './runtime-digest.js';
import type { Outcome, RequestType, RuntimeMessage, RuntimeOutputs, RuntimeRequests } from './model.js';
import { runtimeObjectSize, validateRuntimeMessage } from './runtime-validation.js';
import { id, requireValid } from './validation.js';
interface Pending { type: RequestType; resolve(value: { outcome: Outcome; issuedAt: number }): void; timer: ReturnType<typeof setTimeout>; issuedAt: number }
export class RuntimeClient {
  private channelId: string | null = null;
  private readonly window = new RuntimeMessageWindow();
  private readonly pending = new Map<number, Pending>();
  private readonly rate: TokenBucket;
  private closed = false;
  private readonly queue: BoundedSerialQueue<RuntimeMessage>;
  constructor(private readonly port: NativePort, private readonly onEvent: (message: RuntimeMessage) => Promise<void> | void,
    private readonly onClose: () => void, private readonly clock: Clock = systemClock) {
    this.rate = new TokenBucket(500, 1000, clock);
    this.queue = new BoundedSerialQueue(async message => {
      const hash = await runtimeFrameDigest(canonicalRuntimeFrame(message));
      if (this.closed) return;
      if (this.channelId === null) {
        requireValid(message.type === 'runtime.result' && message.payload.requestType === 'runtime.open' && message.replyTo === 1 &&
          message.payload.outcome.ok && 'channelId' in message.payload.outcome.result &&
          id(message.payload.outcome.result.channelId) && message.channelId === message.payload.outcome.result.channelId);
        this.channelId = message.channelId;
      }
      requireValid(message.channelId === this.channelId);
      const type = message.type === 'coordinator.command' ? message.payload.command.type : message.type;
      const scope = type.startsWith('pair.') ? 'code' : ['view.read', 'draw.propose', 'view.state', 'coordinator.state'].includes(type) ? 'session' : 'control';
      const admitted = this.window.admit(message.messageNo, hash, scope, type === 'session.leave');
      if (admitted !== 'new') {
        if (admitted === 'duplicate' && message.type === 'coordinator.command') {
          const cached = this.window.result(message.messageNo); if (cached) this.port.postMessage(cached);
        }
        return;
      }
      if (message.type === 'runtime.result') {
        const pending = this.pending.get(message.replyTo!); requireValid(pending && pending.type === message.payload.requestType);
        this.window.finish(message.messageNo); this.pending.delete(message.replyTo!); clearTimeout(pending.timer);
        pending.resolve({ outcome: message.payload.outcome, issuedAt: pending.issuedAt });
      } else {
        requireValid(message.type === 'coordinator.command' || message.type === 'view.state' || message.type === 'view.place' || message.type === 'view.revoke');
        if (message.type !== 'coordinator.command') this.window.finish(message.messageNo);
        // Async commands are admitted independently so Leave can cancel native work.
        void Promise.resolve(this.onEvent(message)).catch(() => this.close());
      }
    }, () => this.close());
    port.onMessage.addListener(value => {
      try {
        requireValid(this.rate.consume()); const frame = validateRuntimeMessage(value);
        this.queue.push(frame, runtimeObjectSize(frame));
      } catch { this.close(); }
    });
    port.onDisconnect.addListener(() => this.close());
  }
  open(payload: RuntimeRequests['runtime.open']): Promise<{ outcome: Outcome; issuedAt: number }> { return this.request('runtime.open', payload); }
  request<K extends RequestType>(type: K, payload: RuntimeRequests[K]): Promise<{ outcome: Outcome; issuedAt: number }> {
    if (this.closed) return Promise.reject(new DomainError('CHANNEL_CLOSED'));
    requireValid(type === 'runtime.open' ? this.channelId === null && this.pending.size === 0 : this.channelId !== null);
    if (this.pending.size >= (type === 'session.leave' ? 16 : 15)) throw new DomainError('BUSY');
    const no = this.window.nextSendMessageNo, issuedAt = this.clock.now();
    const message = validateRuntimeMessage({ v: 1, type, channelId: this.channelId, messageNo: no, replyTo: null, payload });
    this.window.nextSend();
    return new Promise(resolve => {
      const timer = setTimeout(() => this.close(), LIMITS.workMs);
      this.pending.set(no, { type, issuedAt, timer, resolve });
      try { this.port.postMessage(message); } catch { this.close(); }
    });
  }
  coordinatorResult(request: Extract<RuntimeMessage, { type: 'coordinator.command' }>, outcome: Outcome): void {
    if (this.closed || !this.window.isPending(request.messageNo)) return;
    const response = validateRuntimeMessage({ v: 1, type: 'coordinator.result', channelId: this.channelId,
      messageNo: this.window.nextSend(), replyTo: request.messageNo,
      payload: { requestKey: request.payload.requestKey, requestType: request.payload.command.type, outcome } });
    this.port.postMessage(this.window.complete(request.messageNo, response));
  }
  state(payload: RuntimeOutputs['coordinator.state']): void {
    requireValid(this.channelId && !this.closed);
    this.port.postMessage(validateRuntimeMessage({ v: 1, type: 'coordinator.state', channelId: this.channelId,
      messageNo: this.window.nextSend(), replyTo: null, payload }));
  }
  clear(scope: 'code' | 'session'): void { this.window.clearScope(scope); }
  close(): void {
    if (this.closed) return; this.closed = true; this.channelId = null; this.queue.close(); this.window.close();
    for (const pending of this.pending.values()) { clearTimeout(pending.timer); pending.resolve({ outcome: { ok: false, code: 'OUTCOME_UNKNOWN' }, issuedAt: pending.issuedAt }); }
    this.pending.clear(); try { this.port.disconnect(); } catch { /* Native port already gone. */ } this.onClose();
  }
}

import { MessageWindow } from '../../shared/window.js';
import { hashArray, sortedJson } from '../../shared/canonical.js';
import { object, identifier, requireValue } from '../../shared/primitives.js';
import { validateRoomRuntimeMessage, outputRegistry } from '../../shared/runtime-schemas.js';
import type { RoomRequest, RoomOutput, RoomOutcome } from '../../shared/runtime-schemas.js';
type RoomPending = {
    type: RoomRequest['type'];
    issuedAt: number;
    resolve: (value: {
        outcome: RoomOutcome;
        issuedAt: number;
    }) => void;
    timer: ReturnType<typeof setTimeout>;
};
export class RoomRuntimeClient {
    private channelId: string | null = null;
    private closed = false;
    private readonly numbers = new MessageWindow(128, 262144);
    private readonly roomRate = new TokenBucket(500, 1000);
    private readonly requests = new Map<number, RoomPending>();
    constructor(private readonly native: NativePort, private readonly event: (message: RoomOutput) => void, private readonly disconnected: () => void, private readonly now: () => number = () => performance.now()) {
        native.onMessage.addListener(value => {
            if (this.closed)
                return;
            try {
                requireValue(this.roomRate.consume());
                const frame = validateRoomRuntimeMessage(value);
                requireValue(Object.hasOwn(outputRegistry, frame.type));
                const output = frame as RoomOutput;
                if (this.channelId === null) {
                    requireValue(output.type === 'runtime.result' && output.replyTo === 1 && output.payload.requestType === 'runtime.open' && output.payload.outcome.ok);
                    const result = object({ channelId: identifier })(output.payload.outcome.result);
                    requireValue(output.channelId === result.channelId);
                    this.channelId = result.channelId;
                }
                requireValue(output.channelId === this.channelId);
                if (this.numbers.admit(output.messageNo, hashArray([2, 'runtime', sortedJson(output)]), 'session') !== 'new')
                    return;
                this.numbers.finish(output.messageNo);
                if (output.type === 'runtime.result') {
                    const pending = this.requests.get(output.replyTo!);
                    requireValue(pending && pending.type === output.payload.requestType);
                    this.requests.delete(output.replyTo!);
                    clearTimeout(pending.timer);
                    pending.resolve({ outcome: output.payload.outcome, issuedAt: pending.issuedAt });
                }
                else
                    this.event(output);
            }
            catch {
                this.close();
            }
        });
        native.onDisconnect.addListener(() => this.close());
    }
    open(payload: Extract<RoomRequest, {
        type: 'runtime.open';
    }>['payload']): Promise<{
        outcome: RoomOutcome;
        issuedAt: number;
    }> { return this.request('runtime.open', payload); }
    request<K extends RoomRequest['type']>(type: K, payload: Extract<RoomRequest, {
        type: K;
    }>['payload']): Promise<{
        outcome: RoomOutcome;
        issuedAt: number;
    }> {
        if (this.closed)
            throw new Error('CHANNEL_CLOSED');
        requireValue(type === 'runtime.open' ? this.channelId === null && this.requests.size === 0 : this.channelId !== null);
        if (this.requests.size >= (type === 'session.leave' ? 16 : 15))
            throw new Error('BUSY');
        const no = this.numbers.nextSendNo, issuedAt = this.now();
        const frame = validateRoomRuntimeMessage({ v: 2, type, channelId: this.channelId, messageNo: no, replyTo: null, payload });
        this.numbers.nextSend();
        return new Promise(resolve => {
            const timer = setTimeout(() => this.close(), 30000);
            this.requests.set(no, { type, issuedAt, timer, resolve });
            try {
                this.native.postMessage(frame);
            }
            catch {
                this.close();
            }
        });
    }
    close(): void {
        if (this.closed)
            return;
        this.closed = true;
        this.channelId = null;
        this.numbers.close();
        for (const pending of this.requests.values()) {
            clearTimeout(pending.timer);
            pending.resolve({ outcome: { ok: false, code: 'OUTCOME_UNKNOWN' }, issuedAt: pending.issuedAt });
        }
        this.requests.clear();
        try {
            this.native.disconnect();
        }
        catch { }
        this.disconnected();
    }
}
