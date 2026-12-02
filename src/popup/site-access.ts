import type { SessionStatus } from '../protocol/model.js';
const labels: Record<SessionStatus['siteAccess'], string> = {
    granted: 'Site access granted', 'not-granted': 'Site access required', unsupported: 'Unsupported page — open a website',
    unknown: 'Checking site access…', 'no-active-page': 'No active page',
};
export function siteStatus(value: SessionStatus['siteAccess']): string { return labels[value]; }

export interface SiteTarget { tabId: number; origin: string }
export async function activeSiteTarget(): Promise<SiteTarget | null> {
    // Resolve the window owning this popup. Native popup focus can differ from
    // browser-window focus, and another window may have been focused more recently.
    const window = await chrome.windows.getCurrent();
    if (window.type !== 'normal' || window.incognito || window.id === undefined)
        return null;
    const tab = (await chrome.tabs.query({ active: true, windowId: window.id }))[0];
    if (tab?.id === undefined || tab.incognito || !tab.url)
        return null;
    const url = new URL(tab.url);
    if (!['http:', 'https:'].includes(url.protocol) || url.hostname === 'chromewebstore.google.com' ||
        url.hostname === 'chrome.google.com' && url.pathname.startsWith('/webstore'))
        return null;
    // Keep only the origin locally, never the page path/title or browsing history.
    return { tabId: tab.id, origin: url.origin };
}
export function requestSiteAccess(target: SiteTarget): Promise<boolean> {
    // Called synchronously by the popup click, before any await/runtime round trip.
    return chrome.permissions.request({ origins: [target.origin + '/*'] });
}
