import type { ManualBundle, PeerPayloads, PeerType, SessionStatus } from '../../src/protocol/model.js';
export const ID = 'AAAAAAAAAAAAAAAAAAAAAA';
export const ACTOR = 'AQEBAQEBAQEBAQEBAQEBAQ';
export const OP = 'AgICAgICAgICAgICAgICAg';
export const HASH = '0'.repeat(64);
export const CAP = 'A'.repeat(43);
export const state = { revision: 0, hash: HASH, ownerWatermark: 0, guestWatermark: 0 };
export const next = { revision: 1, hash: HASH, ownerWatermark: 1, guestWatermark: 0 };
export const operation = { actorId: ACTOR, counter: 1, operationId: OP, operationDigest: HASH, cells: [[0, 1]] as const };
export const ack = { refMessageNo: 1, revision: 1, hash: HASH, operationId: OP, operationDigest: HASH };
export const payloads: PeerPayloads = {
  hello: { role: 'owner', participantId: ID, peerParticipantId: ACTOR, fingerprint: HASH,
    peerFingerprint: HASH, offerHash: HASH, readyChallenge: OP },
  'sync.summary': { committed: state, lastOperations: { owner: null, guest: null }, prepared: null },
  'sync.snapshot': { state, lastOperations: { owner: null, guest: null }, pixels: '0'.repeat(4096) },
  'sync.applied': { state }, ready: { state, challengeResponse: ID },
  proposal: operation, prepare: { base: state, next, operation }, prepared: ack, commit: ack, commit_ack: ack,
  ping: { nonce: ID }, pong: { refMessageNo: 1, nonce: ID }, leave: {},
  reject: { refMessageNo: 1, code: 'STALE_OPERATION', operationId: OP },
};
export const frame = (type: PeerType) => ({ v: 1, type, sessionId: ID, generation: 0, messageNo: 1, payload: payloads[type] });
export const status: SessionStatus = { state: 'not-connected', error: null, siteAccess: 'unknown',
  drawingEnabled: false, paletteEnabled: false, retryMode: 'none', recoveryRole: null, retryRequiresAction: false,
  proofExpiresInMs: 0, recoveryRemainingMs: 0, codeRemainingMs: 0, generationWaitMs: 0,
  invalidImportWaitMs: 0, pendingCells: 0, discardedUnconfirmed: false };
export const offer: ManualBundle = { v: 1, kind: 'offer', messageNo: 1, sessionId: ID, invitationId: OP,
  generation: 0, participantId: ACTOR, installationId: ACTOR, role: 'owner', createdAt: 100_000,
  expiresAt: 700_000, challenge: ID, fingerprint: HASH,
  sdp: 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=fingerprint:sha-256 ' + Array(32).fill('00').join(':') + '\r\n' };
export const runtime = (type: string, payload: unknown = {}, messageNo = 2) => ({ v: 1, type, channelId: ID, messageNo, replyTo: null, payload });
