import type { LocalContext } from './runtime-router.js';
import type { Lease, Preferences, SessionStatus } from '../protocol/model.js';
import { requireValid } from '../protocol/validation.js';
export function roomViewState(context: LocalContext, status: import('../../shared/runtime-schemas.js').RoomStatus, canvas: import('../../shared/runtime-schemas.js').RoomViewState['canvas'], preferences: Preferences, lease: Lease | null, siteAccess: SessionStatus['siteAccess']): import('../../shared/runtime-schemas.js').RoomViewState {
    requireValid(context.active && (context.kind === 'popup' || context.kind === 'overlay'));
    const projected = context.kind === 'overlay' && lease ? canvas : null, currentLease = context.kind === 'overlay' ? lease : null;
    const enabled = !!projected && !!currentLease && status.state === 'connected' && status.proofExpiresInMs > 0 && siteAccess === 'granted';
    return { canvas: projected, status: { ...status, siteAccess, drawingEnabled: enabled, paletteEnabled: enabled }, preferences: structuredClone(preferences), lease: currentLease };
}
