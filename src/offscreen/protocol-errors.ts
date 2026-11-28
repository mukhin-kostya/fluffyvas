import { errorCode } from '../protocol/errors.js';
import type { ErrorCode } from '../protocol/model.js';
// No raw peer fields reach UI copy or an error response; malformed/flood traffic is silent.
export function incomingFailure(error: unknown): ErrorCode {
  const code = errorCode(error, 'PROTOCOL_VIOLATION');
  return code === 'DIRECT_CONNECTION_FAILED' || code === 'STATE_MISMATCH' || code === 'STORAGE_FAILED' || code === 'RECOVERY_EXPIRED'
    ? code : 'PROTOCOL_VIOLATION';
}
