import type { RuntimeCell, ViewState } from '../protocol/model.js';
import { systemClock } from '../protocol/clock.js';
import { DomainError } from '../protocol/errors.js';
import { PendingLayer } from './pending.js';
interface InputHooks { canvas(): HTMLCanvasElement | null; ready(): boolean; color(): number; send(cells: RuntimeCell[]): Promise<void>; refresh(): void }
export class CanvasInput {
  private pointer: number | null = null;
  private previous: [number, number] | null = null;
  private readonly cells = new Map<number, number>();
  private flushing = false;
  private inFlightCells = 0;
  private acceptedCells = 0;
  private confirmationFence = -1;
  private baseRevision = -1;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private owner = 0;
  constructor(parent: HTMLElement, private readonly pending: PendingLayer, private readonly hooks: InputHooks) {
    parent.addEventListener('pointerdown', event => {
      if (!event.isTrusted || event.button !== 0 || !event.isPrimary || this.pointer !== null || event.target !== hooks.canvas() || !hooks.ready()) return;
      const point = this.point(event); if (!point) return; event.preventDefault();
      this.pointer = event.pointerId; this.previous = point;
      try { hooks.canvas()!.setPointerCapture(event.pointerId); } catch { this.end(true); return; }
      this.line(point, point);
    });
    parent.addEventListener('pointermove', event => {
      if (!event.isTrusted || event.pointerId !== this.pointer) return;
      if (!hooks.ready()) { this.lock(); return; }
      const point = this.point(event); if (!point) { this.end(false); return; }
      this.line(this.previous ?? point, point); this.previous = point;
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) parent.addEventListener(type, event => {
      if (event.pointerId === this.pointer) this.end(type !== 'pointerup');
    });
    window.addEventListener('blur', () => this.end(true));
  }
  private point(event: PointerEvent): [number, number] | null {
    const rect = this.hooks.canvas()?.getBoundingClientRect(); if (!rect || !rect.width || !rect.height) return null;
    const x = Math.floor((event.clientX - rect.left) * 64 / rect.width), y = Math.floor((event.clientY - rect.top) * 64 / rect.height);
    return x >= 0 && y >= 0 && x < 64 && y < 64 ? [x, y] : null;
  }
  private line(from: [number, number], to: [number, number]): void {
    let [x, y] = from; const [endX, endY] = to;
    const dx = Math.abs(endX - x), dy = -Math.abs(endY - y), sx = x < endX ? 1 : -1, sy = y < endY ? 1 : -1;
    let error = dx + dy; const changed: RuntimeCell[] = [];
    while (true) {
      const index = y * 64 + x;
      if (!this.cells.has(index) && this.cells.size + this.inFlightCells + this.acceptedCells >= 512) { this.end(false); break; }
      this.cells.set(index, this.hooks.color()); changed.push({ index, color: this.hooks.color() });
      if (x === endX && y === endY) break;
      const twice = 2 * error; if (twice >= dy) { error += dy; x += sx; } if (twice <= dx) { error += dx; y += sy; }
    }
    this.pending.add(changed); this.schedule(16);
  }
  private schedule(delay: number): void { if (!this.timer) this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, delay); }
  private async flush(): Promise<void> {
    if (this.flushing || !this.cells.size) return;
    if (!this.hooks.ready()) { this.lock(); return; }
    const cells = [...this.cells].sort(([a], [b]) => a - b).slice(0, 128).map(([index, color]) => ({ index, color }));
    for (const cell of cells) this.cells.delete(cell.index);
    const owner = this.owner; this.flushing = true; this.inFlightCells = cells.length;
    try {
      await this.hooks.send(cells);
      if (owner !== this.owner) return;
      this.acceptedCells += cells.length; this.confirmationFence = systemClock.now(); this.hooks.refresh();
    } catch (error) {
      if (owner !== this.owner) return;
      if (this.hooks.ready() && error instanceof DomainError && (error.code === 'BUSY' || error.code === 'RATE_LIMITED')) {
        for (const cell of cells) if (!this.cells.has(cell.index)) this.cells.set(cell.index, cell.color); this.schedule(100);
      } else this.lock();
    } finally {
      if (owner === this.owner) { this.flushing = false; this.inFlightCells = 0; if (this.cells.size) this.schedule(16); }
    }
  }
  observe(state: ViewState, issuedAt?: number): void {
    if (state.canvas && this.baseRevision < 0) this.baseRevision = state.canvas.value.revision;
    if (!this.hooks.ready()) { this.lock(); return; }
    if (issuedAt !== undefined && issuedAt >= this.confirmationFence && !this.flushing && !this.cells.size && state.status.pendingCells === 0 &&
      state.canvas && state.canvas.value.revision > this.baseRevision) {
      this.acceptedCells = 0; this.baseRevision = state.canvas.value.revision; this.pending.clear('All changes confirmed');
    }
  }
  private end(cancel: boolean): void {
    const pointer = this.pointer; this.pointer = null; this.previous = null;
    if (pointer !== null) { try { this.hooks.canvas()?.releasePointerCapture(pointer); } catch { /* The old frame may already be detached. */ } }
    if (cancel) this.cells.clear(); else if (this.cells.size) this.schedule(16);
  }
  lock(): void {
    const discarded = this.cells.size > 0 || this.inFlightCells > 0 || this.acceptedCells > 0 || this.pending.size > 0;
    this.owner++; this.end(true); if (this.timer) clearTimeout(this.timer); this.timer = null;
    this.flushing = false; this.inFlightCells = 0; this.acceptedCells = 0; this.baseRevision = -1; this.confirmationFence = -1;
    this.pending.clear(discarded ? 'Unconfirmed input was cleared' : '');
  }
}
