import { COLORS } from '../protocol/constants.js';
import type { CanvasOutput } from '../protocol/model.js';
export class CanvasRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private revision = -1;
  private sessionId = '';
  private readonly pixels = new Uint8Array(4096);
  constructor(private readonly parent: HTMLElement) {}
  apply(output: CanvasOutput): boolean {
    const value = output.value;
    if (this.sessionId && this.sessionId !== value.sessionId) this.clear();
    if (output.kind === 'snapshot') {
      if (value.revision < this.revision) return false;
      for (let i = 0; i < 4096; i++) this.pixels[i] = Number(output.value.pixels[i]);
    } else {
      if (output.value.baseRevision !== this.revision) return false;
      for (const cell of output.value.cells) this.pixels[cell.index] = cell.color;
    }
    this.sessionId = value.sessionId; this.revision = value.revision; this.render(); return true;
  }
  private render(): void {
    if (!this.canvas) {
      this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = 64;
      this.canvas.style.width = this.canvas.style.height = '256px'; this.canvas.setAttribute('aria-label', 'Shared pixel canvas');
      this.parent.replaceChildren(this.canvas);
    }
    const context = this.canvas.getContext('2d', { alpha: false }); if (!context) return;
    for (let i = 0; i < 4096; i++) { context.fillStyle = COLORS[this.pixels[i]!]!; context.fillRect(i % 64, Math.floor(i / 64), 1, 1); }
  }
  clear(): void { this.canvas?.remove(); this.canvas = null; this.revision = -1; this.sessionId = ''; this.pixels.fill(0); }
}
