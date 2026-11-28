import type { SessionStatus } from '../protocol/model.js';
export function recoveryControls(status: SessionStatus): { owner: boolean; guest: boolean; text: string } {
  const blocked = status.error === 'PROTOCOL_VIOLATION' || status.error === 'STATE_MISMATCH';
  const manual = status.retryMode === 'manual-exchange' && !blocked;
  const text = status.retryMode === 'existing-path' ? 'Checking the existing connection. Drawing stays locked.' :
    status.recoveryRole ? `${blocked ? 'Choose Retry before a new exchange. ' : ''}${status.recoveryRole === 'owner' ?
      'Create a recovery offer and import your partner’s reply.' : 'Ask the original offer creator for a recovery offer, then send your reply back.'} Saved session: ${Math.ceil(status.recoveryRemainingMs / 1000)}s remaining.` : '';
  return { owner: manual && status.recoveryRole === 'owner', guest: manual && status.recoveryRole === 'guest',
    text: text + (status.discardedUnconfirmed ? ' Unconfirmed input was cleared; saved commits are preserved.' : '') };
}
