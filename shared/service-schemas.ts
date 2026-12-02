import { INVITATION_TTL_MS } from './invitation.js';
import { boundedValue, object, literal, identifier, hash, positive, capability, nullable, bool, checkpoint, gridState, uint, maximum, oneOf, cells, requireValue, ERROR_CODES, invitationCode } from './primitives.js';
import type { Infer, Schema } from './primitives.js';
import { receipt } from './grid.js';
export const grant = object({ v: literal(2), purpose: literal('create'), generation: identifier, roomId: identifier,
    requestId: identifier, installationId: identifier, memberId: identifier, ownerTokenHash: hash, invitationHash: hash,
    issuedAt: positive, notAfter: positive, mac: capability });
export type Grant = Infer<typeof grant>;
export const operation = object({ counter: positive, operationId: identifier, operationDigest: hash, cells });
export type Operation = Infer<typeof operation>;
export const connections = object({ creator: identifier, partner: identifier });
export const roomView = object({ phase: oneOf(['waiting', 'synchronizing', 'reconnecting', 'error']), creatorId: identifier, partnerId: nullable(identifier),
    head: gridState, confirmed: gridState, creatorReceipt: nullable(receipt), partnerReceipt: nullable(receipt),
    invitationRemainingMs: maximum(INVITATION_TTL_MS), pairingRemainingMs: maximum(30000), recoveryRemainingMs: maximum(600000), retryRequired: bool });
export type RoomView = Infer<typeof roomView>;
export const errorCode = oneOf(ERROR_CODES);
export const clientRegistry = {
    'create.prepare': object({ requestId: identifier, installationId: identifier, memberId: identifier, ownerTokenHash: hash, invitationHash: hash }),
    'create.commit': object({ grant, memberToken: capability, connectionAttempt: positive }),
    'room.join': object({ requestId: identifier, installationId: identifier, memberId: identifier, memberToken: capability, invitationSecret: invitationCode, connectionAttempt: positive }),
    'room.resume': object({ memberId: identifier, memberToken: capability, connectionAttempt: positive, retryConsent: bool }),
    'room.end': object({ requestId: identifier, memberId: identifier, memberToken: capability, creationGrant: nullable(grant) }),
    'sync.request': object({}), 'sync.applied': object({ checkpoint }), 'draw.propose': operation,
    'presence.request': object({ nonce: identifier }),
    'presence.answer': object({ roundId: identifier, nonce: identifier, prefix: checkpoint }),
} as const;
export const serverRegistry = {
    'create.prepared': object({ grant }),
    'room.opened': object({ memberId: identifier, role: oneOf(['creator', 'partner']), connectionAttempt: positive, view: roomView }),
    'room.snapshot': object({ view: roomView }),
    'canvas.accepted': object({ counter: positive, operationId: identifier, operationDigest: hash, revision: positive, hash, shared: bool }),
    'canvas.obsolete': object({ counter: positive, lastCounter: positive }),
    'canvas.patch': object({ base: checkpoint, head: checkpoint, memberId: identifier, operation }),
    'canvas.confirmed': object({ checkpoint }),
    'presence.challenge': object({ roundId: identifier, nonce: identifier, prefix: checkpoint, connections, remainingMs: maximum(5000) }),
    'presence.result': object({ nonce: identifier, ready: bool, roundId: nullable(identifier), prefix: nullable(checkpoint), connections: nullable(connections), validForMs: maximum(5000), recoveryRemainingMs: maximum(600000), code: nullable(errorCode) }),
    'room.state': object({ state: oneOf(['waiting', 'synchronizing', 'reconnecting', 'error']), code: nullable(errorCode), invitationRemainingMs: maximum(INVITATION_TTL_MS), recoveryRemainingMs: maximum(600000) }),
    'room.ended': object({ outcome: oneOf(['deleted', 'already-ended']) }),
    'ack': object({ requestType: oneOf(['sync.applied', 'presence.answer']) }), 'error': object({ code: errorCode }),
} as const;
type Registry = Record<string, Schema<unknown>>;
export type Envelope = {
    v: 2;
    roomId: string | null;
    connectionId: string | null;
    messageNo: number;
    replyTo: number | null;
};
export type Frame<R extends Registry> = {
    [K in keyof R]: Envelope & {
        type: K;
        payload: Infer<R[K]>;
    };
}[keyof R];
export type ClientFrame = Frame<typeof clientRegistry>;
export type ServerFrame = Frame<typeof serverRegistry>;
const common = { v: literal(2), type: oneOf([...Object.keys(clientRegistry), ...Object.keys(serverRegistry)]), roomId: nullable(identifier), connectionId: nullable(identifier), messageNo: positive, replyTo: nullable(positive), payload: (v: unknown) => v };
function validate<R extends Registry>(value: unknown, registry: R): Frame<R> {
    boundedValue(value);
    const frame = object(common)(value);
    requireValue(Object.hasOwn(registry, frame.type));
    registry[frame.type]!(frame.payload);
    if (frame.type === 'create.prepare')
        requireValue(frame.roomId === null);
    else if (frame.type !== 'create.prepared' && frame.type !== 'error')
        requireValue(frame.roomId !== null);
    return frame as Frame<R>;
}
export function validateClientFrame(value: unknown): ClientFrame {
    const frame = validate(value, clientRegistry);
    requireValue(frame.replyTo === null);
    if (frame.type === 'create.commit') {
        requireValue(frame.roomId === frame.payload.grant.roomId && frame.payload.grant.notAfter === frame.payload.grant.issuedAt + 30000);
    }
    if (frame.type === 'room.end' && frame.payload.creationGrant)
        requireValue(frame.roomId === frame.payload.creationGrant.roomId);
    return frame;
}
export function validateServerFrame(value: unknown): ServerFrame {
    const frame = validate(value, serverRegistry);
    if (frame.type === 'presence.result') {
        const p = frame.payload;
        if (p.ready)
            requireValue(p.roundId !== null && p.prefix !== null && p.connections !== null && p.validForMs > 0 && p.code === null);
        else
            requireValue(p.roundId === null && p.prefix === null && p.connections === null && p.validForMs === 0);
    }
    if (frame.type === 'presence.challenge')
        requireValue(frame.payload.remainingMs > 0);
    if ((frame.type === 'presence.challenge') || (frame.type === 'presence.result' && frame.payload.ready)) {
        const pair = frame.payload.connections!;
        requireValue(pair.creator !== pair.partner && (pair.creator === frame.connectionId || pair.partner === frame.connectionId));
    }
    if (frame.type === 'canvas.obsolete')
        requireValue(frame.payload.counter < frame.payload.lastCounter);
    return frame;
}
export type ClientPayload<T extends ClientFrame['type']> = Extract<ClientFrame, {
    type: T;
}>['payload'];
