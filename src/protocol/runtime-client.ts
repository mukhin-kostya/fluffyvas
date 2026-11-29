import type { NativePort } from '../background/runtime-router.js';
import { systemClock, TokenBucket } from './clock.js';
import { MessageWindow } from '../../shared/window.js';
import { hashArray, sortedJson } from '../../shared/canonical.js';
import { object, identifier, requireValue } from '../../shared/primitives.js';
import { validateRoomRuntimeMessage, outputRegistry } from '../../shared/runtime-schemas.js';
import type { RoomRequest, RoomOutput, RoomOutcome, RoomPayload } from '../../shared/runtime-schemas.js';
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
    constructor(private readonly native: NativePort, private readonly event: (message: RoomOutput) => void, private readonly disconnected: () => void, private readonly now: () => number = () => systemClock.now()) {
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
    request<K extends RoomRequest['type']>(type: K, payload: RoomPayload<K>): Promise<{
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
