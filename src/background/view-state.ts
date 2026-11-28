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
