import { COLORS, COLOR_NAMES } from '../protocol/constants.js';
import type { Preferences } from '../protocol/model.js';
import { systemClock } from '../protocol/clock.js';
export class Palette {
    private readonly buttons: HTMLButtonElement[] = [];
    private writing = false;
    private writtenAt = -1;
    color = 1;
    constructor(parent: HTMLElement, private readonly ready: () => boolean, private readonly save: (color: number) => Promise<Preferences>, private readonly failed: (error: unknown) => void = () => { }) {
        for (const [index, name] of COLOR_NAMES.entries()) {
            const button = document.createElement('button');
            button.type = 'button';
            button.disabled = true;
            button.setAttribute('aria-label', name);
            button.title = name;
            button.style.backgroundColor = COLORS[index]!;
            button.addEventListener('click', event => {
                if (!event.isTrusted || !this.ready() || this.writing)
                    return;
                this.writing = true;
                this.refresh();
                void this.save(index).then(value => { this.writtenAt = systemClock.now(); this.color = value.color; }, error => this.failed(error)).finally(() => { this.writing = false; this.refresh(); });
            });
            parent.append(button);
            this.buttons.push(button);
        }
        this.refresh();
    }
    hydrate(value: Preferences, issuedAt?: number): void {
        if (this.writtenAt >= 0 && (issuedAt === undefined || issuedAt < this.writtenAt))
            return;
        this.color = value.color;
        this.refresh();
    }
    refresh(): void {
        for (const [index, button] of this.buttons.entries()) {
            button.disabled = this.writing || !this.ready();
            button.setAttribute('aria-pressed', String(index === this.color));
        }
    }
}
