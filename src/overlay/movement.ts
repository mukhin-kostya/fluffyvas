import type { Position, Preferences } from '../protocol/model.js';
import { systemClock } from '../protocol/clock.js';
export class MovementControls {
    private position: Position = { x: 1, y: 1 };
    private writtenAt = -1;
    private writing = false;
    private readonly buttons: HTMLButtonElement[] = [];
    constructor(parent: HTMLElement, private readonly bound: () => boolean, private readonly save: (position: Position) => Promise<Preferences | Pick<Preferences, 'position'>>, private readonly failed: () => void) {
        for (const [name, glyph, x, y] of [['left', '←', -.05, 0], ['up', '↑', 0, -.05], ['down', '↓', 0, .05], ['right', '→', .05, 0]] as const) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = glyph;
            button.setAttribute('aria-label', `Move canvas ${name}`);
            button.title = `Move canvas ${name}`;
            button.addEventListener('click', event => {
                if (!event.isTrusted || !this.bound() || this.writing)
                    return;
                const next = { x: Math.max(0, Math.min(1, this.position.x + x)), y: Math.max(0, Math.min(1, this.position.y + y)) };
                this.writing = true;
                this.refresh();
                void this.save(next).then(value => { this.position = value.position; this.writtenAt = systemClock.now(); }, this.failed)
                    .finally(() => { this.writing = false; this.refresh(); });
            });
            parent.append(button);
            this.buttons.push(button);
        }
        this.refresh();
    }
    hydrate(position: Position, issuedAt?: number): void {
        if (this.writtenAt >= 0 && (issuedAt === undefined || issuedAt < this.writtenAt))
            return;
        this.position = position;
        this.refresh();
    }
    refresh(): void { for (const button of this.buttons)
        button.disabled = this.writing || !this.bound(); }
}
