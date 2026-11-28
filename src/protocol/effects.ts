import type { CanvasOutput, CommittedSnapshot, ErrorCode, PeerMessage, PreparedSnapshot, SessionStatus } from './model.js';
// The peer reducer can choose only these finite effects. Storage location, UI
// destination and transport instance are selected by local runner context.
export type ProtocolEffect =
  | { type: 'peer.send'; message: PeerMessage }
  | { type: 'session.persist'; committed: CommittedSnapshot; prepared: PreparedSnapshot | null }
  | { type: 'canvas.publish'; canvas: CanvasOutput }
  | { type: 'status.publish'; status: SessionStatus }
  | { type: 'session.leave' }
  | { type: 'protocol.close'; error: ErrorCode };
