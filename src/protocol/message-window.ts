import { LIMITS } from './constants.js';
import { DomainError } from './errors.js';
// Bounded native admission work; asynchronous commands retain a separate Leave slot.
export class BoundedSerialQueue<T> {
    private readonly queue: {
        value: T;
        bytes: number;
    }[] = [];
    private count = 0;
    private bytes = 0;
    private active = false;
    private closed = false;
    constructor(private readonly process: (value: T) => Promise<void>, private readonly onError: (error: unknown) => void, private readonly maximumCount: number = LIMITS.inboundFrames, private readonly maximumBytes: number = LIMITS.inboundBytes) { }
    push(value: T, bytes: number): boolean {
        if (this.closed)
            return false;
        if (!Number.isSafeInteger(bytes) || bytes < 0 || this.count + 1 > this.maximumCount || this.bytes + bytes > this.maximumBytes) {
            this.close();
            this.onError(new DomainError('RATE_LIMITED'));
            return false;
        }
        this.queue.push({ value, bytes });
        this.count++;
        this.bytes += bytes;
        if (!this.active)
            void this.drain();
        return true;
    }
    private async drain(): Promise<void> {
        this.active = true;
        while (!this.closed) {
            const next = this.queue.shift();
            if (!next)
                break;
            try {
                await this.process(next.value);
            }
            catch (error) {
                this.close();
                this.onError(error);
                break;
            }
            finally {
                this.count--;
                this.bytes -= next.bytes;
            }
        }
        this.active = false;
    }
    close(): void {
        this.closed = true;
        for (const value of this.queue) {
            this.count--;
            this.bytes -= value.bytes;
        }
        this.queue.length = 0;
    }
}
export { MessageWindow as RoomMessageWindow } from '../../shared/window.js';
