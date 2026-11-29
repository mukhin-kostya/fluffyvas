import type { SessionStatus } from '../protocol/model.js';
const labels: Record<SessionStatus['siteAccess'], string> = {
    granted: 'Site access granted', 'not-granted': 'Site access required', unsupported: 'Unsupported page — open a website',
    unknown: 'Checking site access…', 'no-active-page': 'No active page',
};
export function siteStatus(value: SessionStatus['siteAccess']): string { return labels[value]; }
