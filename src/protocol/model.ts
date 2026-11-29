export type ErrorCode = import('../../shared/runtime-schemas.js').LocalError;
export type SessionStatus = import('../../shared/runtime-schemas.js').RoomStatus;
export type RuntimeOutputs = {
    [K in import('../../shared/runtime-schemas.js').RoomOutput['type']]: Extract<import('../../shared/runtime-schemas.js').RoomOutput, {
        type: K;
    }>['payload'];
};
export type ContextKind = 'popup' | 'shell' | 'overlay';
export interface Position {
    x: number;
    y: number;
}
export interface Preferences {
    position: Position;
    color: number;
}
export interface Lease {
    leaseId: string;
    expiresInMs: number;
}
export interface RuntimeCell {
    index: number;
    color: number;
}
export type PreferenceCommit = {
    target: 'position';
    position: Position;
} | {
    target: 'color';
    color: number;
} | {
    target: 'both';
    position: Position;
    color: number;
};
export type { RoomMessage, RoomRequest, RoomOutput, RoomViewState, RoomStatus, RoomOutcome } from '../../shared/runtime-schemas.js';
