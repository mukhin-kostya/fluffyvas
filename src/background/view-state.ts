import type { LocalContext } from './runtime-router.js';
import type { CoordinatorState, Lease, Preferences, SessionStatus, ViewState } from '../protocol/model.js';
import { requireValid } from '../protocol/validation.js';
// The worker supplies these local fields after reading its own stores/authority.
// Coordinator output cannot supply preferences, permission or a lease.
export function viewState(context: LocalContext, state: CoordinatorState, preferences: Preferences, lease: Lease | null,
  siteAccess: SessionStatus['siteAccess'], proofExpiresInMs: number): ViewState {
  requireValid(context.active && (context.kind === 'popup' || context.kind === 'overlay'));
  const enabled = context.kind === 'overlay' && !!lease && state.status.state === 'connected' && proofExpiresInMs > 0 && siteAccess === 'granted';
  return { canvas: context.kind === 'overlay' && lease ? state.canvas : null,
    status: { ...state.status, siteAccess, proofExpiresInMs, drawingEnabled: enabled, paletteEnabled: enabled },
    preferences: structuredClone(preferences), lease };
}

export function roomViewState(context:LocalContext,status:import('../../shared/runtime-schemas.js').RoomStatus,canvas:import('../../shared/runtime-schemas.js').RoomViewState['canvas'],preferences:Preferences,lease:Lease|null,siteAccess:SessionStatus['siteAccess']):import('../../shared/runtime-schemas.js').RoomViewState{
 requireValid(context.active&&(context.kind==='popup'||context.kind==='overlay'));
 const projected=context.kind==='overlay'&&lease?canvas:null,currentLease=context.kind==='overlay'?lease:null;
 const enabled=!!projected&&!!currentLease&&status.state==='connected'&&status.proofExpiresInMs>0&&siteAccess==='granted';
 return {canvas:projected,status:{...status,siteAccess,drawingEnabled:enabled,paletteEnabled:enabled},preferences:structuredClone(preferences),lease:currentLease};
}
