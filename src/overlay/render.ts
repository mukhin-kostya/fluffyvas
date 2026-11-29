import { COLORS } from '../protocol/constants.js';
const rgb = COLORS.map(color => [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)]);
export class RoomCanvasRenderer {
    private canvas: HTMLCanvasElement | null = null;
    private accepted: HTMLCanvasElement | null = null;
    constructor(private readonly parent: HTMLElement) { }
    apply(value: NonNullable<import('../../shared/runtime-schemas.js').RoomViewState['canvas']>): boolean {
        if (!this.canvas) {
            this.canvas = document.createElement('canvas');
            this.canvas.width = this.canvas.height = 64;
            this.canvas.style.width = this.canvas.style.height = '256px';
            this.canvas.setAttribute('aria-label', 'Shared pixel canvas');
            this.parent.replaceChildren(this.canvas);
        }
        const ctx = this.canvas.getContext('2d', { alpha: false });
        if (!ctx)
            return false;
        const image = ctx.createImageData(64, 64);
        for (let i = 0; i < 4096; i++) {
            const color = rgb[Number(value.confirmedPixels[i])]!;
            image.data[i * 4] = color[0]!;
            image.data[i * 4 + 1] = color[1]!;
            image.data[i * 4 + 2] = color[2]!;
            image.data[i * 4 + 3] = 255;
        }
        ctx.putImageData(image, 0, 0);
        if (value.revision > value.confirmedRevision) {
            if (!this.accepted) {
                this.accepted = document.createElement('canvas');
                this.accepted.width = this.accepted.height = 64;
                this.accepted.className = 'accepted-pending';
                this.accepted.setAttribute('aria-hidden', 'true');
                this.parent.append(this.accepted);
            }
            const pending = this.accepted.getContext('2d')!;
            pending.clearRect(0, 0, 64, 64);
            for (let i = 0; i < 4096; i++)
                if (value.pixels[i] !== value.confirmedPixels[i]) {
                    pending.fillStyle = COLORS[Number(value.pixels[i])]!;
                    pending.fillRect(i % 64, Math.floor(i / 64), 1, 1);
                }
        }
        else {
            this.accepted?.remove();
            this.accepted = null;
        }
        return true;
    }
    get element() { return this.canvas; }
    clear() { this.canvas?.remove(); this.accepted?.remove(); this.canvas = null; this.accepted = null; }
}
