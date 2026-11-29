import { COLORS } from '../protocol/constants.js';
import type { RuntimeCell } from '../protocol/model.js';
export class PendingLayer {
    private readonly cells = new Map<number, number>();
    private canvas: HTMLCanvasElement | null = null;
    private notice = '';
    constructor(private readonly parent: HTMLElement, private readonly label: HTMLElement) { }
    replace(cells: RuntimeCell[], notice = ''): void {
        this.cells.clear();
        this.notice = notice;
        for (const cell of cells) {
            if (this.cells.size >= 512 && !this.cells.has(cell.index))
                break;
            this.cells.set(cell.index, cell.color);
        }
        if (!this.cells.size) {
            this.canvas?.remove();
            this.canvas = null;
            this.label.textContent = notice;
        }
        else
            this.paint();
    }
    paint(): void {
        if (!this.cells.size)
            return;
        if (!this.canvas) {
            this.canvas = document.createElement('canvas');
            this.canvas.width = this.canvas.height = 64;
            this.canvas.className = 'pending';
            this.canvas.setAttribute('aria-hidden', 'true');
        }
        if (!this.canvas.isConnected)
            this.parent.append(this.canvas);
        const context = this.canvas.getContext('2d');
        if (!context)
            return;
        context.clearRect(0, 0, 64, 64);
        for (const [index, color] of this.cells) {
            context.fillStyle = COLORS[color]!;
            context.fillRect(index % 64, Math.floor(index / 64), 1, 1);
        }
        this.label.textContent = 'Pending — waiting for confirmation' + (this.notice ? '. ' + this.notice : '');
    }
    acceptedPending(value: boolean): void {
        if (this.cells.size)
            return;
        if (value)
            this.label.textContent = 'Pending — waiting for confirmation';
        else if (this.label.textContent === 'Pending — waiting for confirmation')
            this.label.textContent = 'All visible changes confirmed';
    }
    clear(message?: string): void { this.cells.clear(); this.notice = ''; this.canvas?.remove(); this.canvas = null; if (message !== undefined)
        this.label.textContent = message; }
    get size(): number { return this.cells.size; }
}
