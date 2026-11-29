export type Id = string;
export type Nonce = Id;
export type Digest = string;
export type Fingerprint = string;
export type Role = 'owner' | 'guest';
export type Cell = readonly [index: number, color: number];
export type Cells = readonly Cell[];
export interface State { revision: number; hash: Digest; ownerWatermark: number; guestWatermark: number }
export interface OperationStamp { counter: number; operationId: Id; operationDigest: Digest }
export interface LastOperations { owner: OperationStamp | null; guest: OperationStamp | null }
export interface Operation extends OperationStamp { actorId: Id; cells: Cells }
export interface PreparedSummary { base: State; next: State; actorId: Id; operation: OperationStamp }
export interface TransactionAck { refMessageNo: number; revision: number; hash: Digest; operationId: Id; operationDigest: Digest }
export interface PeerPayloads {
  hello: { role: Role; participantId: Id; peerParticipantId: Id; fingerprint: Fingerprint;
    peerFingerprint: Fingerprint; offerHash: Digest; readyChallenge: Nonce };
  'sync.summary': { committed: State; lastOperations: LastOperations; prepared: PreparedSummary | null };
  'sync.snapshot': { state: State; lastOperations: LastOperations; pixels: string };
  'sync.applied': { state: State };
  ready: { state: State; challengeResponse: Nonce };
  proposal: Operation;
  prepare: { base: State; next: State; operation: Operation };
  prepared: TransactionAck;
  commit: TransactionAck;
  commit_ack: TransactionAck;
  ping: { nonce: Nonce };
  pong: { refMessageNo: number; nonce: Nonce };
  leave: Record<string, never>;
  reject: { refMessageNo: number; code: 'STALE_OPERATION' | 'STATE_MISMATCH'; operationId: Id | null };
}
export type PeerType = keyof PeerPayloads;
export type PeerMessage = { [K in PeerType]: {
  v: 1; type: K; sessionId: Id; generation: number; messageNo: number; payload: PeerPayloads[K]
} }[PeerType];

export type ConnectionState = 'not-connected' | 'gathering-offer' | 'waiting-for-reply' |
  'gathering-reply' | 'waiting-for-owner' | 'connecting' | 'synchronizing' |
  'connected' | 'reconnecting' | 'error';
export const ERROR_CODES = ['INVALID_MESSAGE', 'UNAUTHORIZED', 'CHANNEL_CLOSED', 'OUTCOME_UNKNOWN',
  'BUSY', 'RATE_LIMITED', 'INVALID_CODE', 'WRONG_OFFER', 'EXPIRED_CODE', 'STALE_ATTEMPT',
  'SELF_PAIRING', 'ALREADY_PAIRED', 'ANSWER_ALREADY_SELECTED', 'IDENTITY_MISMATCH',
  'IDENTITY_UNAVAILABLE', 'GATHERING_FAILED', 'DIRECT_CONNECTION_FAILED', 'RECOVERY_EXPIRED',
  'STATE_MISMATCH', 'STORAGE_FAILED', 'PROTOCOL_VIOLATION', 'CAPACITY_REACHED',
  'SITE_ACCESS_REQUIRED', 'SITE_ACCESS_UNAVAILABLE'] as const;
export type ErrorCode = typeof ERROR_CODES[number];
export type RetryMode = 'none' | 'existing-path' | 'manual-exchange' | 'fresh-pairing';
export interface Position { x: number; y: number }
export interface Preferences { position: Position; color: number }
export interface Lease { leaseId: string; expiresInMs: number }
export interface RuntimeCell { index: number; color: number }
export interface CanvasSnapshot { sessionId: Id; generation: number; revision: number; pixels: string }
export interface CanvasDiff { sessionId: Id; generation: number; baseRevision: number; revision: number; cells: RuntimeCell[] }
export type CanvasOutput = { kind: 'snapshot'; value: CanvasSnapshot } | { kind: 'diff'; value: CanvasDiff };
export interface SessionStatus {
  state: ConnectionState; error: ErrorCode | null;
  siteAccess: 'granted' | 'not-granted' | 'unsupported' | 'unknown' | 'no-active-page';
  drawingEnabled: boolean; paletteEnabled: boolean; retryMode: RetryMode; recoveryRole: Role | null;
  retryRequiresAction: boolean; proofExpiresInMs: number; recoveryRemainingMs: number; codeRemainingMs: number;
  generationWaitMs: number; invalidImportWaitMs: number; pendingCells: number; discardedUnconfirmed: boolean;
}
export interface CoordinatorState { canvas: CanvasOutput | null; status: SessionStatus }
export interface ViewState extends CoordinatorState { preferences: Preferences; lease: Lease | null }
export interface CodeResult { kind: BundleKind; code: string; expiresInMs: number }
export type PreferenceCommit = { target: 'position'; position: Position } |
  { target: 'color'; color: number } | { target: 'both'; position: Position; color: number };
export type ContextKind = 'popup' | 'shell' | 'overlay' | 'offscreen';
export interface RuntimeRequests {
  'runtime.open': { kind: Exclude<ContextKind, 'overlay'> } | { kind: 'overlay'; mountCapability: string };
  'pair.create': { consent: true };
  'pair.readCode': Record<string, never>;
  'pair.acceptOffer': { code: string; consent: true };
  'pair.acceptReply': { code: string };
  'pair.cancel': Record<string, never>;
  'pair.resumeOffer': Record<string, never>;
  'pair.resumeReply': { code: string };
  'pair.rejectOversized': Record<string, never>;
  'view.register': Record<string, never>;
  'view.mount': { mountCapability: string };
  'view.renew': { leaseId: string };
  'view.detach': { leaseId: string };
  'draw.propose': { leaseId: string; sessionId: Id; generation: number; cells: RuntimeCell[] };
  'preferences.read': Record<string, never>;
  'preferences.commit': PreferenceCommit;
  'session.retry': Record<string, never>;
  'session.leave': Record<string, never>;
  'site.requestAccess': Record<string, never>;
  'view.read': Record<string, never>;
}
export type RequestType = keyof RuntimeRequests;
export type CoordinatorCommandType = 'pair.create' | 'pair.readCode' | 'pair.acceptOffer' | 'pair.acceptReply' |
  'pair.cancel' | 'pair.resumeOffer' | 'pair.resumeReply' | 'pair.rejectOversized' |
  'draw.propose' | 'session.retry' | 'session.leave' | 'view.read';
export type CoordinatorCommand = { [K in CoordinatorCommandType]: { type: K; payload: RuntimeRequests[K] } }[CoordinatorCommandType];
export interface RequestKey { channelId: Id; messageNo: number }
export type ResultValue = { channelId: Id } | CodeResult | { accepted: true } |
  { mountCapability: string; position: Position } | Lease | { accepted: true; actorCounter: number } |
  Preferences | { position: Position } | { mode: Exclude<RetryMode, 'none'> } | { requested: true } |
  ViewState | CoordinatorState;
export type Outcome = { ok: true; result: ResultValue } | { ok: false; code: ErrorCode };
export interface RuntimeOutputs {
  'runtime.result': { requestType: RequestType; outcome: Outcome };
  'coordinator.command': { requestKey: RequestKey; source: 'popup' | 'overlay'; command: CoordinatorCommand };
  'coordinator.result': { requestKey: RequestKey; requestType: CoordinatorCommandType; outcome: Outcome };
  'coordinator.state': { state: CoordinatorState };
  'view.state': { state: ViewState };
  'view.place': { position: Position };
  'view.revoke': { reason: 'permission-removed' | 'inactive-view' | 'document-changed' | 'lease-expired' | 'channel-closed' };
}
export type RuntimePayloads = RuntimeRequests & RuntimeOutputs;
export type RuntimeType = keyof RuntimePayloads;
export type RuntimeMessage = { [K in RuntimeType]: {
  v: 1; type: K; channelId: Id | null; messageNo: number; replyTo: number | null; payload: RuntimePayloads[K]
} }[RuntimeType];

export type BundleKind = 'offer' | 'answer' | 'resume-offer' | 'resume-answer';
export interface ManualBundle {
  v: 1; kind: BundleKind; messageNo: 1 | 2; sessionId: Id; invitationId: Id;
  generation: number; participantId: Id; installationId: Id; role: Role;
  createdAt: number; expiresAt: number; challenge: Nonce; sdp: string; fingerprint: Fingerprint;
}
export interface AnswerBundle extends ManualBundle { offerHash: Digest; ownerFingerprint: Fingerprint }

export interface CommittedSnapshot extends State { grid: Uint8Array; lastOperations: LastOperations }
export interface PreparedSnapshot extends State { baseRevision: number; baseHash: Digest; operation: Operation; grid: Uint8Array }
export interface SessionKey {
  sessionId: Id; localParticipantId: Id; role: Role; localCertificate: RTCCertificate;
  fingerprint: Fingerprint; createdAt: number; retentionDeadline: number; nativeExpiresAt: number;
}
export interface Session {
  sessionId: Id; ownerParticipantId: Id; guestParticipantId: Id;
  ownerInstallationId: Id; guestInstallationId: Id; role: Role;
  localFingerprint: Fingerprint; peerFingerprint: Fingerprint; established: boolean;
  issuedGeneration: number; lastAuthenticatedGeneration: number; lastMutualContactWallTime: number;
  recoveryExpiresAt: number; lastSeenWallTime: number; nextLocalCounter: number;
  committed: CommittedSnapshot; prepared: PreparedSnapshot | null;
}
export interface LocalAdmission {
  v: 1; generationStarts: number[]; invalidImports: number[]; lastSeenClock: number;
}
export interface ReplayMarker { invitationId: Id | null; sessionId: Id | null; createdAt: number; rejectUntil: number }
export interface Invitation {
  invitationId: Id; sessionId: Id; ownerInstallationId: Id; ownerParticipantId: Id;
  createdAt: number; expiresAt: number; monotonicDeadline: number; offerChallenge: Nonce;
  offerDigest: Digest | null; pendingConnectionIdentity: Fingerprint; state: 'pending' | 'selected' | 'cancelled' | 'expired';
  acceptedBundleDigest: Digest | null; pendingReply: string | null;
}
export interface PeerProof { nonce: Nonce; issuedAt: number; expiresAt: number; messageNo: number }
export interface OverlayView {
  mountCapability: string; mountDeadline: number; parentDocumentId: string; tabId: number; frameId: number;
  documentId: string | null; leaseId: string | null; leaseDeadline: number; active: boolean;
}

export type { RoomMessage, RoomRequest, RoomOutput, RoomViewState, RoomStatus, RoomOutcome } from '../../shared/runtime-schemas.js';
