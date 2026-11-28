export const VERSION = 1 as const;
export const ID_BYTES = 16;
export const MAX_COUNTER = Number.MAX_SAFE_INTEGER;
export const WIDTH = 64;
export const HEIGHT = 64;
export const PIXEL_COUNT = WIDTH * HEIGHT;
export const COLORS = ['#FFFFFF', '#000000', '#E53935', '#FB8C00', '#FDD835', '#43A047', '#1E88E5', '#8E24AA'] as const;
export const COLOR_NAMES = ['White', 'Black', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple'] as const;
export const LIMITS = Object.freeze({
  manualCodeBytes: 96 * 1024, manualJsonBytes: 64 * 1024, sdpBytes: 48 * 1024,
  candidates: 64, peerBytes: 16 * 1024, codeEnvelopeBytes: 100 * 1024,
  controlBytes: 4 * 1024, invitationMs: 600_000, recoveryMs: 600_000,
  proofMs: 5_000, leaseMs: 5_000, workMs: 30_000, progressMs: 2_000,
  batchCells: 128, pendingCells: 512, replayMarkers: 128, inboundFrames: 32,
  inboundBytes: 512 * 1024, peerDigests: 64, runtimeDigests: 128,
  runtimeResults: 16, runtimeResultBytes: 256 * 1024, runtimeRequests: 16,
  runtimeChannels: 8, messageRate: 500, messageBurst: 1000,
  cellRate: 256, cellBurst: 512, highWater: 64 * 1024, lowWater: 16 * 1024,
});
