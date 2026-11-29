import type { RuntimeCell } from '../protocol/model.js';
import { systemClock } from '../protocol/clock.js';
import { DomainError } from '../protocol/errors.js';
import { PendingLayer } from './pending.js';
interface InputHooks {
    canvas(): HTMLCanvasElement | null;
    ready(): boolean;
    color(): number;
    send(cells: RuntimeCell[]): Promise<void>;
    refresh(): void;
}
export class CanvasInput {
    private pointer: number | null = null;
    private previous: [
        number,
        number
    ] | null = null;
    private readonly cells = new Map<number, number>();
    private readonly admitted = new Map<number, number>();
    private flight: RuntimeCell[] = [];
    private discardedUnsent = false;
    private flushing = false;
    private inFlightCells = 0;
    private acceptedCells = 0;
    private confirmationFence = -1;
    private baseRevision = -1;
    private roomId: string | null = null;
    private roomEpoch: number | null = null;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private owner = 0;
    constructor(parent: HTMLElement, private readonly pending: PendingLayer, private readonly hooks: InputHooks) {
        parent.addEventListener('pointerdown', event => {
            if (!event.isTrusted || event.button !== 0 || !event.isPrimary || this.pointer !== null || event.target !== hooks.canvas() || !hooks.ready())
                return;
            const point = this.point(event);
            if (!point)
                return;
            event.preventDefault();
            if (!this.pending.size)
                this.discardedUnsent = false;
            this.pointer = event.pointerId;
            this.previous = point;
            try {
                hooks.canvas()!.setPointerCapture(event.pointerId);
            }
            catch {
                this.end(true);
                return;
            }
            this.line(point, point);
        });
        parent.addEventListener('pointermove', event => {
            if (!event.isTrusted || event.pointerId !== this.pointer)
                return;
            if (!hooks.ready()) {
                this.lock();
                return;
            }
            const point = this.point(event);
            if (!point) {
                this.finishAtBoundary(event);
                this.end(false);
                return;
            }
            this.line(this.previous ?? point, point);
            this.previous = point;
        });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
            parent.addEventListener(type, event => {
                if (event.pointerId === this.pointer)
                    this.end(type !== 'pointerup');
            });
        window.addEventListener('blur', () => this.end(true));
    }
    private point(event: PointerEvent): [
        number,
        number
    ] | null {
        const rect = this.hooks.canvas()?.getBoundingClientRect();
        if (!rect || !rect.width || !rect.height)
            return null;
        const x = Math.floor((event.clientX - rect.left) * 64 / rect.width), y = Math.floor((event.clientY - rect.top) * 64 / rect.height);
        return x >= 0 && y >= 0 && x < 64 && y < 64 ? [x, y] : null;
    }
    private finishAtBoundary(event: PointerEvent): void {
        const from = this.previous, rect = this.hooks.canvas()?.getBoundingClientRect();
        if (!from || !rect?.width || !rect.height)
            return;
        const x = Math.floor((event.clientX - rect.left) * 64 / rect.width), y = Math.floor((event.clientY - rect.top) * 64 / rect.height);
        if (!Number.isFinite(x) || !Number.isFinite(y))
            return;
        const dx = x - from[0], dy = y - from[1];
        let fraction = 1;
        if (x < 0)
            fraction = Math.min(fraction, -from[0] / dx);
        else if (x > 63)
            fraction = Math.min(fraction, (63 - from[0]) / dx);
        if (y < 0)
            fraction = Math.min(fraction, -from[1] / dy);
        else if (y > 63)
            fraction = Math.min(fraction, (63 - from[1]) / dy);
        const clamp = (value: number) => Math.max(0, Math.min(63, Math.round(value)));
        this.line(from, [clamp(from[0] + dx * fraction), clamp(from[1] + dy * fraction)]);
    }
    private line(from: [
        number,
        number
    ], to: [
        number,
        number
    ]): void {
        let [x, y] = from;
        const [endX, endY] = to;
        const dx = Math.abs(endX - x), dy = -Math.abs(endY - y), sx = x < endX ? 1 : -1, sy = y < endY ? 1 : -1;
        let error = dx + dy;
        while (true) {
            const index = y * 64 + x;
            if (!this.cells.has(index) && this.cells.size + this.inFlightCells + this.acceptedCells >= 512) {
                this.end(false);
                break;
            }
            this.cells.set(index, this.hooks.color());
            if (x === endX && y === endY)
                break;
            const twice = 2 * error;
            if (twice >= dy) {
                error += dy;
                x += sx;
            }
            if (twice <= dx) {
                error += dx;
                y += sy;
            }
        }
        this.updatePending();
        this.schedule(16);
    }
    private updatePending(): void {
        const cells = new Map(this.admitted);
        for (const cell of this.flight)
            cells.set(cell.index, cell.color);
        for (const [index, color] of this.cells)
            cells.set(index, color);
        this.pending.replace([...cells].map(([index, color]) => ({ index, color })), this.discardedUnsent ? 'Unsent input was cleared' : '');
    }
    private schedule(delay: number): void { if (!this.timer)
        this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, delay); }
    private async flush(): Promise<void> {
        if (this.flushing || !this.cells.size)
            return;
        if (!this.hooks.ready()) {
            this.lock();
            return;
        }
        const cells = [...this.cells].sort(([a], [b]) => a - b).slice(0, 128).map(([index, color]) => ({ index, color }));
        for (const cell of cells)
            this.cells.delete(cell.index);
        const owner = this.owner;
        this.flushing = true;
        this.inFlightCells = cells.length;
        this.flight = cells;
        this.updatePending();
        try {
            await this.hooks.send(cells);
            if (owner !== this.owner)
                return;
            for (const cell of cells)
                this.admitted.set(cell.index, cell.color);
            this.acceptedCells += cells.length;
            this.confirmationFence = systemClock.now();
            this.hooks.refresh();
        }
        catch (error) {
            if (owner !== this.owner)
                return;
            if (this.hooks.ready() && error instanceof DomainError && (error.code === 'BUSY' || error.code === 'RATE_LIMITED')) {
                for (const cell of cells)
                    if (!this.cells.has(cell.index))
                        this.cells.set(cell.index, cell.color);
                this.schedule(100);
            }
            else
                this.lock();
        }
        finally {
            if (owner === this.owner) {
                this.flushing = false;
                this.inFlightCells = 0;
                this.flight = [];
                this.updatePending();
                if (this.cells.size)
                    this.schedule(16);
            }
        }
    }
    observe(state: import('../../shared/runtime-schemas.js').RoomViewState, issuedAt?: number): void {
        const identity = state.canvas;
        if (identity && this.roomId !== null && (identity.roomId !== this.roomId || identity.roomEpoch !== this.roomEpoch)) this.lock();
        this.roomId = identity?.roomId ?? null; this.roomEpoch = identity?.roomEpoch ?? null;
        const revision = identity?.revision ?? -1;
        if (state.canvas && this.baseRevision < 0)
            this.baseRevision = revision;
        if (!this.hooks.ready()) {
            this.lock();
            return;
        }
        if (this.acceptedCells > 0 && issuedAt !== undefined && issuedAt >= this.confirmationFence && !this.flushing && !this.cells.size && state.status.pendingCells === 0 &&
            state.canvas && revision > this.baseRevision) {
            this.acceptedCells = 0;
            this.admitted.clear();
            this.baseRevision = revision;
            this.pending.clear(this.discardedUnsent ? 'All submitted changes confirmed; unsent input was cleared' : 'All changes confirmed');
        }
    }
    private end(cancel: boolean): void {
        const pointer = this.pointer;
        this.pointer = null;
        this.previous = null;
        if (pointer !== null) {
            try {
                this.hooks.canvas()?.releasePointerCapture(pointer);
            }
            catch { /* The old frame may already be detached. */ }
        }
        if (cancel) {
            this.discardedUnsent ||= this.cells.size > 0;
            this.cells.clear();
            if (this.timer)
                clearTimeout(this.timer);
            this.timer = null;
            this.updatePending();
        }
        else if (this.cells.size)
            this.schedule(16);
    }
    lock(): void {
        const submitted = this.inFlightCells > 0 || this.acceptedCells > 0 || this.admitted.size > 0;
        const discarded = this.cells.size > 0 || this.pending.size > 0;
        this.owner++;
        this.end(true);
        if (this.timer)
            clearTimeout(this.timer);
        this.timer = null;
        this.flushing = false;
        this.inFlightCells = 0;
        this.flight = [];
        this.admitted.clear();
        this.acceptedCells = 0;
        this.baseRevision = -1;
        this.confirmationFence = -1;
        this.pending.clear(submitted ? 'Unsent preview cleared; submitted changes will be reconciled' : discarded ? 'Unsent input was cleared' : this.discardedUnsent ? 'Unsent input was cleared' : '');
    }
}
