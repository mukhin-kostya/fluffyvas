import type { LocalContext } from './runtime-router.js';
import type { SessionStatus } from '../protocol/model.js';
import { DomainError } from '../protocol/errors.js';
export class SiteAccess {
  tabId: number | null = null;
  windowId: number | null = null;
  status: SessionStatus['siteAccess'] = 'no-active-page';
  async refresh(): Promise<void> {
    const focused = await chrome.windows.getLastFocused();
    if (!focused.focused || focused.type !== 'normal' || focused.incognito || focused.id === undefined) { this.tabId = null; this.windowId = null; this.status = 'no-active-page'; return; }
    const tab = (await chrome.tabs.query({ active: true, windowId: focused.id }))[0];
    this.tabId = tab?.id ?? null; this.windowId = focused.id;
    if (!tab || tab.id === undefined || tab.incognito) { this.status = 'no-active-page'; return; }
    if (!tab.url) { this.status = 'not-granted'; return; }
    try {
      const url = new URL(tab.url);
      if (!['http:', 'https:'].includes(url.protocol)) { this.status = 'unsupported'; return; }
      this.status = await chrome.permissions.contains({ origins: [url.origin + '/*'] }) ? 'granted' : 'not-granted';
    } catch { this.status = 'unsupported'; }
  }
  current(context: LocalContext): boolean { return context.active && context.tabId === this.tabId && this.status === 'granted'; }
  async request(): Promise<{ requested: true }> {
    await this.refresh();
    if (this.tabId === null || this.status === 'unsupported') throw new DomainError('SITE_ACCESS_UNAVAILABLE');
    if (this.status === 'granted') return { requested: true };
    try { await chrome.permissions.addHostAccessRequest({ tabId: this.tabId }); }
    catch { throw new DomainError('SITE_ACCESS_UNAVAILABLE'); }
    return { requested: true };
  }
  async inject(): Promise<void> {
    await this.refresh(); if (this.tabId === null || this.status !== 'granted') return;
    try { await chrome.scripting.executeScript({ target: { tabId: this.tabId, frameIds: [0] }, files: ['content/main.js'], world: 'ISOLATED' }); }
    catch { this.status = 'not-granted'; }
  }
}
