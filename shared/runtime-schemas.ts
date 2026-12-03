import { INVITATION_TTL_MS } from './invitation.js';
import { boundedValue, object, literal, identifier, capability, hash, uint, positive, nullable, bool, maximum, oneOf, text, pixels, list, requireValue, ERROR_CODES, invitationCode } from './primitives.js';
import type { Infer } from './primitives.js';
import type { Frame } from './runtime-types.js';
const fraction = (v: unknown): number => { requireValue(typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1); return v; };
export const position = object({ x: fraction, y: fraction });
export const preferences = object({ position, color: maximum(7) });
export const lease = object({ leaseId: capability, expiresInMs: maximum(5000) });
export const LOCAL_CODES = [...ERROR_CODES, 'INVALID_INVITATION', 'STALE_ATTEMPT', 'INVALID_MESSAGE', 'UNAUTHORIZED', 'CHANNEL_CLOSED', 'BUSY', 'SITE_ACCESS_REQUIRED', 'SITE_ACCESS_UNAVAILABLE'] as const;
export const localError = oneOf(LOCAL_CODES);
export type LocalError = Infer<typeof localError>;
export const status = object({ state: oneOf(['not-connected', 'creating', 'waiting', 'joining', 'synchronizing', 'connected', 'reconnecting', 'error']), error: nullable(localError), siteAccess: oneOf(['granted', 'not-granted', 'unsupported', 'unknown', 'no-active-page']), drawingEnabled: bool, paletteEnabled: bool, retryRequired: bool, discardedUnsent: bool, proofExpiresInMs: maximum(5000), invitationRemainingMs: maximum(INVITATION_TTL_MS), recoveryRemainingMs: maximum(600000), generationWaitMs: maximum(60000), invalidJoinWaitMs: maximum(60000), pendingCells: maximum(512), deletion: oneOf(['none', 'local-only', 'acknowledged', 'failed']) });
export const canvas = object({ roomId: identifier, roomEpoch: positive, revision: uint, hash, pixels, confirmedRevision: uint, confirmedHash: hash, confirmedPixels: pixels });
const viewShape = object({ canvas: nullable(canvas), status, preferences, lease: nullable(lease) });
export const viewState = (v: unknown) => {
    const view = viewShape(v), s = view.status;
    requireValue(s.drawingEnabled === s.paletteEnabled);
    if (s.state === 'connected')
        requireValue(s.proofExpiresInMs > 0 && s.error === null && !s.retryRequired);
    else
        requireValue(s.proofExpiresInMs === 0 && !s.drawingEnabled);
    if (s.drawingEnabled)
        requireValue(view.canvas !== null && view.lease !== null && view.lease.expiresInMs > 0 && s.state === 'connected');
    if (view.canvas)
        requireValue(view.canvas.confirmedRevision <= view.canvas.revision && view.canvas.revision - view.canvas.confirmedRevision <= 2);
    return view;
};
export type RoomViewState = Infer<typeof viewState>;
export type RoomStatus = Infer<typeof status>;
const localCells = (v: unknown): {
    index: number;
    color: number;
}[] => {
    const result = list(object({ index: maximum(4095), color: maximum(7) }), 128, 1)(v);
    let previous = -1;
    for (const cell of result) {
        requireValue(cell.index > previous);
        previous = cell.index;
    }
    return result;
};
const preferenceCommit = (v: unknown) => {
    requireValue(v !== null && typeof v === 'object');
    const d = Object.getOwnPropertyDescriptor(v, 'target');
    requireValue(d && 'value' in d);
    if (d.value === 'position')
        return object({ target: literal('position'), position })(v);
    if (d.value === 'color')
        return object({ target: literal('color'), color: maximum(7) })(v);
    return object({ target: literal('both'), position, color: maximum(7) })(v);
};
const opening = (v: unknown) => {
    requireValue(v !== null && typeof v === 'object');
    const d = Object.getOwnPropertyDescriptor(v, 'kind');
    requireValue(d && 'value' in d);
    if (d.value === 'overlay')
        return object({ kind: literal('overlay'), mountCapability: capability })(v);
    return object({ kind: oneOf(['popup', 'shell']) })(v);
};
export const runtimeRegistry = {
    'runtime.open': opening,
    'room.create': object({ consent: literal(true) }),
    'room.join': object({ invitation: text(), consent: literal(true) }),
    'room.readInvitation': object({}), 'room.rejectOversized': object({}), 'room.cancel': object({}),
    'session.retry': object({}), 'session.leave': object({}),
    'draw.propose': object({ leaseId: capability, roomId: identifier, roomEpoch: positive, cells: localCells }),
    'view.register': object({}), 'view.mount': object({ mountCapability: capability }),
    'view.renew': object({ leaseId: capability }), 'view.detach': object({ leaseId: capability }),
    'preferences.read': object({}), 'preferences.commit': preferenceCommit,
    'site.requestAccess': object({}), 'view.read': object({}),
    'canvas.visibility.read': object({}), 'canvas.visibility.set': object({ enabled: bool }),
} as const;
export type RoomRequest = Frame<typeof runtimeRegistry>;
export type RoomPayload<K extends keyof typeof runtimeRegistry> = Infer<(typeof runtimeRegistry)[K]>;
const invitationResult = (v: unknown) => {
    const result = object({ invitation: nullable(invitationCode), expiresInMs: maximum(INVITATION_TTL_MS) })(v);
    if (result.invitation === null)
        requireValue(result.expiresInMs === 0);
    return result;
};
const leaveResult = object({ localCleared: literal(true), remoteDeletion: oneOf(['acknowledged', 'unconfirmed']) });
const accepted = object({ accepted: literal(true) });
function success(type: keyof typeof runtimeRegistry, v: unknown): unknown {
    switch (type) {
        case 'runtime.open': return object({ channelId: identifier })(v);
        case 'room.create': {
            const r = invitationResult(v);
            requireValue(r.invitation !== null);
            return r;
        }
        case 'room.readInvitation': return invitationResult(v);
        case 'room.join':
        case 'session.retry':
        case 'view.detach': return accepted(v);
        case 'room.cancel':
        case 'session.leave': return leaveResult(v);
        case 'draw.propose': return object({ accepted: literal(true), actorCounter: positive })(v);
        case 'view.register': return object({ mountCapability: capability, position })(v);
        case 'view.mount':
        case 'view.renew': return lease(v);
        case 'preferences.read': {
            try {
                return preferences(v);
            }
            catch {
                return object({ position })(v);
            }
        }
        case 'preferences.commit': {
            try {
                return preferences(v);
            }
            catch {
                return object({ position })(v);
            }
        }
        case 'site.requestAccess': return object({ requested: literal(true) })(v);
        case 'canvas.visibility.read':
        case 'canvas.visibility.set': return object({ enabled: bool })(v);
        case 'view.read': return viewState(v);
        default: requireValue(false);
    }
}
export type ResultValue = unknown;
export type RoomOutcome = {
    ok: true;
    result: unknown;
} | {
    ok: false;
    code: LocalError;
};
export interface RoomResult {
    requestType: keyof typeof runtimeRegistry;
    outcome: RoomOutcome;
}
function resultPayload(v: unknown): RoomResult {
    const p = object({ requestType: oneOf(Object.keys(runtimeRegistry) as (keyof typeof runtimeRegistry)[]), outcome: (x: unknown) => x })(v);
    requireValue(p.outcome !== null && typeof p.outcome === 'object');
    const d = Object.getOwnPropertyDescriptor(p.outcome, 'ok');
    requireValue(d && 'value' in d);
    if (d.value === false)
        return { requestType: p.requestType, outcome: object({ ok: literal(false), code: localError })(p.outcome) };
    const o = object({ ok: literal(true), result: (x: unknown) => x })(p.outcome);
    success(p.requestType, o.result);
    return { requestType: p.requestType, outcome: o };
}
export const outputRegistry = {
    'runtime.result': resultPayload,
    'view.state': object({ state: viewState }),
    'view.place': object({ position }),
    'view.revoke': object({ reason: oneOf(['inactive-view', 'document-changed', 'permission-removed', 'lease-expired', 'channel-closed']) }),
} as const;
export type RoomOutput = Frame<typeof outputRegistry>;
export type RoomMessage = RoomRequest | RoomOutput;
const envelope = object({ v: literal(2), type: text(), channelId: nullable(identifier), messageNo: positive, replyTo: nullable(positive), payload: (v: unknown) => v });
export function validateRoomRuntimeMessage(value: unknown): RoomMessage {
    boundedValue(value);
    const frame = envelope(value);
    if (Object.hasOwn(runtimeRegistry, frame.type)) {
        const type = frame.type as keyof typeof runtimeRegistry;
        runtimeRegistry[type](frame.payload);
        requireValue(frame.replyTo === null);
        if (type === 'runtime.open')
            requireValue(frame.channelId === null && frame.messageNo === 1);
        else
            requireValue(frame.channelId !== null);
        return frame as RoomRequest;
    }
    requireValue(Object.hasOwn(outputRegistry, frame.type) && frame.channelId !== null);
    const type = frame.type as keyof typeof outputRegistry;
    outputRegistry[type](frame.payload);
    requireValue(type === 'runtime.result' ? frame.replyTo !== null : frame.replyTo === null);
    if (type === 'runtime.result')
        requireValue(frame.payload !== null && typeof frame.payload === 'object');
    if (!['view.state', 'runtime.result'].includes(type))
        boundedValue(value, 4096);
    else if (type === 'runtime.result' && (frame.payload as RoomResult).requestType !== 'view.read')
        boundedValue(value, 4096);
    return frame as RoomOutput;
}
export function authorizeRoomRequest(kind: string, message: RoomMessage): boolean {
    if (!Object.hasOwn(runtimeRegistry, message.type))
        return false;
    const request = message as RoomRequest;
    if (request.type === 'runtime.open')
        return request.payload.kind === kind;
    if (kind === 'popup')
        return ['room.create', 'room.join', 'room.readInvitation', 'room.rejectOversized', 'room.cancel', 'session.retry', 'session.leave', 'preferences.read', 'preferences.commit', 'site.requestAccess', 'view.read', 'canvas.visibility.read', 'canvas.visibility.set'].includes(request.type);
    if (kind === 'shell')
        return ['view.register', 'preferences.read'].includes(request.type) || (request.type === 'preferences.commit' && request.payload.target === 'position');
    if (kind === 'overlay')
        return ['session.retry', 'draw.propose', 'view.mount', 'view.renew', 'view.detach', 'preferences.read', 'preferences.commit', 'view.read'].includes(request.type);
    return false;
}
