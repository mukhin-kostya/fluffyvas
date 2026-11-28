import type { SessionStatus } from '../protocol/model.js';
import { labels } from '../popup/copy.js';
export function statusLabel(status: SessionStatus, fresh: boolean): string {
  return status.state === 'connected' && !fresh ? 'Checking the connection…' : labels[status.state];
}
