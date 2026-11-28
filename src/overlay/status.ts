import type { SessionStatus } from '../protocol/model.js';
import { labels } from '../popup/copy.js';
export function statusLabel(status: SessionStatus, fresh: boolean): string {
  return status.state === 'connected' && !fresh ? 'Checking the connection…' : labels[status.state];
}

export function recoveryHint(status: SessionStatus): string {
  if (status.state === 'connected') return '';
  const text = status.retryMode === 'existing-path' ? 'Checking the existing connection. Drawing is locked.' :
    status.retryMode === 'manual-exchange' ? 'Open FluffyVas to exchange recovery messages. Retry is required after an invalid peer message.' :
    status.retryMode === 'fresh-pairing' ? 'Open FluffyVas to start a new pair.' : '';
  return text + (status.discardedUnconfirmed ? ' Unconfirmed input was cleared; saved commits are preserved.' : '');
}
