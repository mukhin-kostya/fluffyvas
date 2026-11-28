import type { ConnectionState, ErrorCode } from '../protocol/model.js';
export const labels: Record<ConnectionState, string> = {
  'not-connected': 'Not connected', 'gathering-offer': 'Preparing your offer…', 'waiting-for-reply': 'Offer ready — send it to your partner',
  'gathering-reply': 'Preparing your reply…', 'waiting-for-owner': 'Reply ready — send it back, then wait for your partner',
  connecting: 'Connecting directly…', synchronizing: 'Synchronizing your canvas…', connected: 'Connected',
  reconnecting: 'Connection interrupted — drawing is locked', error: 'Connection needs attention',
};
export const errors: Record<ErrorCode, string> = {
  INVALID_MESSAGE: 'This action could not be read. Reopen FluffyVas.', UNAUTHORIZED: 'This control is not available in the current view.',
  CHANNEL_CLOSED: 'The local connection was interrupted. Reopen FluffyVas.', OUTCOME_UNKNOWN: 'The action’s result is unknown. Check the current status before trying again.',
  BUSY: 'Finish or cancel the current action first.', RATE_LIMITED: 'Too many attempts. Wait for the countdown, then try again.',
  INVALID_CODE: 'That connection message is invalid or too large. Copy the complete message again.', WRONG_OFFER: 'That reply does not match your current offer.',
  EXPIRED_CODE: 'That connection message has expired. Exchange a fresh offer.', STALE_ATTEMPT: 'That exchange has ended. Use a fresh offer.',
  SELF_PAIRING: 'Use a connection message from a different installation.', ALREADY_PAIRED: 'Leave or cancel your current session before starting another.',
  ANSWER_ALREADY_SELECTED: 'A reply has already been selected for this offer.', IDENTITY_MISMATCH: 'The saved connection identity does not match. Start fresh pairing.',
  IDENTITY_UNAVAILABLE: 'The saved connection identity is unavailable. Leave this session and start fresh pairing.',
  GATHERING_FAILED: 'Network discovery did not finish within 30 seconds. Check your network and create a fresh offer.',
  DIRECT_CONNECTION_FAILED: 'A direct connection could not be established. Check both networks and exchange fresh connection messages. Some networks cannot connect without a relay; FluffyVas has no relay.',
  RECOVERY_EXPIRED: 'The recovery period has ended. Start fresh pairing.', STATE_MISMATCH: 'The saved canvases disagree. Drawing is locked; leave and pair again.',
  STORAGE_FAILED: 'Your browser could not finish saving or clearing session data. Drawing is locked; retry the action.', PROTOCOL_VIOLATION: 'An invalid peer message ended this connection. Drawing is locked. Retry requires your action.',
  CAPACITY_REACHED: 'Local replay protection is full. Wait for old exchanges to expire.', SITE_ACCESS_REQUIRED: 'Allow FluffyVas on this site to show your canvas.',
  SITE_ACCESS_UNAVAILABLE: 'FluffyVas cannot request access to this page. Open a normal website first.',
};
