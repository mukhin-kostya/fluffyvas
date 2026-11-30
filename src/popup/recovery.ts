import type { RoomStatus } from '../../shared/runtime-schemas.js';
export function recoveryControls(status: RoomStatus): {
    retry: boolean;
    text: string;
} {
    return { retry: status.retryRequired, text: status.retryRequired ? 'Choose Retry to reconnect this room. Drawing stays locked until both participants are synchronized.' : status.state === 'reconnecting' ? 'Reconnecting. The cause is not yet confirmed. Drawing stays locked.' : '' };
}
