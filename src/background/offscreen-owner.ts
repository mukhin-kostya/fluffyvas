import { DomainError } from '../protocol/errors.js';
export class OffscreenOwner {
  private creating: Promise<void> | null = null;
  constructor(private readonly connected: () => boolean) {}
  ensure(): Promise<void> {
    if (this.connected()) return Promise.resolve();
    if (!this.creating) this.creating = this.create().finally(() => { this.creating = null; });
    return this.creating;
  }
  private async create(): Promise<void> {
    const contexts = await chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT], documentUrls: [chrome.runtime.getURL('offscreen/index.html')] });
    if (contexts.length === 0) await chrome.offscreen.createDocument({ url: 'offscreen/index.html', reasons: [chrome.offscreen.Reason.WEB_RTC], justification: 'Keep the direct peer connection independent of tabs and the popup.' });
    const deadline = performance.now() + 2000;
    while (!this.connected()) {
      if (performance.now() >= deadline) throw new DomainError('CHANNEL_CLOSED');
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  }
}
