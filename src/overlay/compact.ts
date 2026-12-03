import { FRAME_WIDTH, FRAME_HEIGHT } from '../content/placement.js';
export class CompactView {
    private active = false;
    constructor(private readonly bound: () => boolean, changed: (compact: boolean) => void) {
        const update = () => {
            const next = innerWidth < FRAME_WIDTH || innerHeight < FRAME_HEIGHT;
            document.body.classList.toggle('compact', next);
            document.getElementById('compact')!.hidden = !next;
            if (next !== this.active) {
                this.active = next;
                changed(next);
            }
            this.refresh();
        };
        document.getElementById('open-controls')!.addEventListener('click', event => {
            if (!event.isTrusted || !this.bound())
                return;
            void chrome.action.openPopup().catch(() => { document.getElementById('compact-help')!.textContent = 'Open the extension using its button in Chrome’s toolbar.'; });
        });
        window.addEventListener('resize', update);
        update();
    }
    refresh(): void { (document.getElementById('open-controls') as HTMLButtonElement).disabled = !this.bound(); }
}
