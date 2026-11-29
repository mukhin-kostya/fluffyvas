import type { RoomStatus } from '../../shared/runtime-schemas.js';
import { roomLabels, roomErrors } from '../popup/copy.js';
import { recoveryControls } from '../popup/recovery.js';
export function statusLabel(status: RoomStatus, fresh: boolean) { return status.state === 'connected' && !fresh ? 'Checking the connection…' : roomLabels[status.state]; }
export function recoveryHint(status: RoomStatus) { return status.error ? roomErrors[status.error] : recoveryControls(status).text; }
