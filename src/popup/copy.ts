export const roomLabels = {
    'not-connected': 'Not connected', creating: 'Creating invitation…', waiting: 'Invitation ready — send it to your partner', joining: 'Joining room…', synchronizing: 'Synchronizing the canvas…', connected: 'Connected', reconnecting: 'Reconnecting — drawing is locked', error: 'Connection needs attention',
} as const;
export const roomErrors: Record<import('../../shared/runtime-schemas.js').LocalError, string> = Object.fromEntries(LOCAL_CODES.map(code => [code, 'The request could not be completed. Check the connection and try again.'])) as Record<import('../../shared/runtime-schemas.js').LocalError, string>;
import { LOCAL_CODES } from '../../shared/runtime-schemas.js';
Object.assign(roomErrors, {
    INVALID_INPUT: 'This invitation is not valid. Enter the 6-letter-or-digit invitation code.', INVALID_INVITATION: 'This invitation is not valid. Enter the 6-letter-or-digit invitation code.',
    INVITATION_UNAVAILABLE: 'This invitation is unavailable, expired or already used. Ask for a new invitation.', SELF_JOIN: 'This invitation belongs to this installation. Share it with another computer.',
    ALREADY_ACTIVE: 'Leave or cancel the current room before starting another.', BUSY: 'Another request is still in progress. Try again shortly.',
    ATTEMPT_SUPERSEDED: 'This connection attempt was replaced. Retry to reconcile the current room.', STALE_ATTEMPT: 'That request has ended. Use the current room controls.',
    ROOM_UNAVAILABLE: 'This room is no longer available. Leave locally, then exchange a new invitation.',
    PROTOCOL_VIOLATION: 'An invalid message stopped this connection. Both participants must choose Retry.', STATE_MISMATCH: 'The canvas could not be verified. Drawing is locked. Choose Retry.',
    RATE_LIMITED: 'Too many requests. Wait a moment and try again.', CAPACITY_REACHED: 'The service is at capacity. Try again later.',
    TIMEOUT: 'The connection timed out. Check your network and choose Retry.', SERVICE_UNAVAILABLE: 'The service is unreachable. Check your network and choose Retry.',
    PARTNER_UNAVAILABLE: 'The service is reachable, but your partner is disconnected. Wait for them to reconnect. Drawing stays locked.',
    OUTCOME_UNKNOWN: 'The connection ended before the result was confirmed. Retry to reconcile this room, or Leave to clear this device.',
    STORAGE_FAILED: 'Storage could not be updated. Drawing is locked. Retry Leave if local clearing was not confirmed.', CLOCK_UNSAFE: 'The clock changed unexpectedly. Check the device clock and start a new room.',
    CHANNEL_CLOSED: 'The extension connection ended. Reopen FluffyVas.', UNAUTHORIZED: 'This control is no longer active. Reopen FluffyVas on the current page.',
    SITE_ACCESS_REQUIRED: 'Site access was not granted. Choose Allow on this site and approve Chrome’s request.', SITE_ACCESS_UNAVAILABLE: 'Could not request site access. Reopen FluffyVas on a regular website and try again.', INVALID_MESSAGE: 'The extension received an invalid message. Reopen FluffyVas.',
});
