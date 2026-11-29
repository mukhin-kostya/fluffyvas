import type { LocalContext, NativePort } from './runtime-router.js';
import { TokenBucket } from '../protocol/clock.js';
import { BoundedSerialQueue } from '../protocol/message-window.js';
import { randomId } from '../protocol/validation.js';
import { MessageWindow } from '../../shared/window.js';
import { hashArray, sortedJson } from '../../shared/canonical.js';
import { requireValue, ServiceFault, boundedValue } from '../../shared/primitives.js';
import { validateRoomRuntimeMessage, authorizeRoomRequest, runtimeRegistry, LOCAL_CODES } from '../../shared/runtime-schemas.js';
import type { RoomRequest, RoomOutput, RoomOutcome, LocalError } from '../../shared/runtime-schemas.js';
interface Hooks {
    authorize(context: LocalContext, opening: Extract<RoomRequest, {
        type: 'runtime.open';
    }>): boolean;
    current(context: LocalContext): boolean;
    handle(context: LocalContext, message: RoomRequest): Promise<unknown>;
    closed(context: LocalContext): void;
}
interface Channel {
    context: LocalContext;
    numbers: MessageWindow;
    opening: string;
    send(frame: RoomOutput): void;
    close(): void;
}
const scope = (type: string) => ['room.create', 'room.join', 'room.readInvitation'].includes(type) ? 'invitation' as const : ['view.read', 'draw.propose'].includes(type) ? 'session' as const : 'control' as const;
function localCode(error: unknown): LocalError {
    if (error && typeof error === 'object' && 'code' in error && LOCAL_CODES.includes(error.code as LocalError))
        return error.code as LocalError;
    return 'INVALID_MESSAGE';
}
export class RoomRuntimeRouter {
    private readonly channels = new Set<Channel>();
    private readonly openings = new TokenBucket(32, 64);
    constructor(private readonly extensionId: string, private readonly hooks: Hooks) { }
    private kind(port: NativePort): 'popup' | 'shell' | 'overlay' {
        const s = port.sender, origin = `chrome-extension://${this.extensionId}`;
        requireValue(port.name === 'fluffyvas-v2' && s?.id === this.extensionId && !s.tab?.incognito && s.documentLifecycle !== 'prerender');
        if (s.url === `${origin}/popup/index.html` && (s.tab === undefined || s.frameId === 0))
            return 'popup';
        requireValue(Number.isInteger(s.tab?.id) && typeof s.documentId === 'string');
        if (s.url === `${origin}/overlay/index.html` && (s.frameId ?? 0) > 0)
            return 'overlay';
        requireValue(s.frameId === 0 && typeof s.url === 'string' && /^https?:\/\//.test(s.url));
        return 'shell';
    }
    attach(port: NativePort): void {
        let kind: ReturnType<RoomRuntimeRouter['kind']>;
        try {
            kind = this.kind(port);
        }
        catch {
            port.disconnect();
            return;
        }
        let channel: Channel | null = null, closed = false;
        const rate = new TokenBucket(500, 1000);
        const timer = setTimeout(() => close(), 5000);
        const close = () => {
            if (closed)
                return;
            closed = true;
            clearTimeout(timer);
            queue.close();
            if (channel) {
                channel.context.active = false;
                channel.numbers.close();
                this.channels.delete(channel);
                this.hooks.closed(channel.context);
            }
            try {
                port.disconnect();
            }
            catch { }
        };
        const send = (frame: RoomOutput) => {
            requireValue(!closed, 'SERVICE_UNAVAILABLE');
            try {
                port.postMessage(validateRoomRuntimeMessage(frame));
            }
            catch {
                close();
            }
        };
        const queue = new BoundedSerialQueue<RoomRequest>(async (frame) => {
            const digest = hashArray([2, 'runtime', sortedJson(frame)]);
            if (closed)
                return;
            requireValue(authorizeRoomRequest(kind, frame));
            if (frame.type === 'runtime.open') {
                if (channel) {
                    requireValue(channel.opening === digest);
                    const cached = channel.numbers.cached(1);
                    if (cached)
                        send(cached as RoomOutput);
                    return;
                }
                requireValue(this.channels.size < 8, 'CAPACITY_REACHED');
                const s = port.sender!;
                const context: LocalContext = { kind, channelId: randomId(), port, tabId: s.tab?.id ?? null, frameId: s.frameId ?? null, documentId: s.documentId ?? null, active: true };
                requireValue(this.hooks.authorize(context, frame));
                const numbers = new MessageWindow(128, 262144);
                numbers.admit(1, digest, 'control');
                channel = { context, numbers, opening: digest, send, close };
                this.channels.add(channel);
                clearTimeout(timer);
                const response = { v: 2, type: 'runtime.result', channelId: context.channelId, messageNo: numbers.nextSend(), replyTo: 1, payload: { requestType: 'runtime.open', outcome: { ok: true, result: { channelId: context.channelId } } } } as const;
                numbers.finish(1, response, boundedValue(response));
                send(response);
                return;
            }
            requireValue(channel && frame.channelId === channel.context.channelId && this.hooks.current(channel.context));
            const current = channel, numbers = current.numbers;
            const admitted = numbers.admit(frame.messageNo, digest, scope(frame.type), frame.type === 'session.leave');
            if (admitted !== 'new') {
                if (admitted === 'duplicate') {
                    const cached = numbers.cached(frame.messageNo);
                    if (cached)
                        send(cached as RoomOutput);
                }
                return;
            }
            void this.hooks.handle(current.context, frame).then(result => answer({ ok: true, result }), error => answer({ ok: false, code: localCode(error) })).catch(close);
            function answer(outcome: RoomOutcome): void {
                if (closed || !current.context.active || !numbers.isPending(frame.messageNo))
                    return;
                let response = { v: 2, type: 'runtime.result', channelId: current.context.channelId, messageNo: numbers.nextSend(), replyTo: frame.messageNo, payload: { requestType: frame.type, outcome } } as const;
                validateRoomRuntimeMessage(response);
                if (!numbers.finish(frame.messageNo, response, boundedValue(response)))
                    response = { ...response, payload: { requestType: frame.type, outcome: { ok: false, code: 'STALE_ATTEMPT' } } };
                send(response);
            }
        }, close);
        port.onMessage.addListener(value => {
            try {
                requireValue(!closed && rate.consume() && (channel !== null || this.openings.consume()), 'RATE_LIMITED');
                const frame = validateRoomRuntimeMessage(value);
                requireValue(Object.hasOwn(runtimeRegistry, frame.type));
                queue.push(frame as RoomRequest, boundedValue(frame));
            }
            catch {
                close();
            }
        });
        port.onDisconnect.addListener(close);
    }
    event(context: LocalContext, type: 'view.state' | 'view.place' | 'view.revoke', payload: unknown): void {
        const c = [...this.channels].find(c => c.context === context);
        if (!c || !context.active)
            return;
        requireValue((context.kind !== 'shell' || type !== 'view.state'));
        const frame = validateRoomRuntimeMessage({ v: 2, type, channelId: context.channelId, messageNo: c.numbers.nextSend(), replyTo: null, payload }) as RoomOutput;
        if (context.kind === 'popup' && frame.type === 'view.state')
            requireValue(frame.payload.state.canvas === null && frame.payload.state.lease === null);
        c.send(frame);
    }
    clear(scope: 'invitation' | 'session'): void {
        for (const c of this.channels)
            c.numbers.clear(scope);
    }
    close(context: LocalContext): void { [...this.channels].find(c => c.context === context)?.close(); }
    get contexts(): readonly LocalContext[] { return [...this.channels].map(c => c.context); }
}
