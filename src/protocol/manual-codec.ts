import { LIMITS } from './constants.js';
import { sha256Hex } from './digests.js';
import { DomainError } from './errors.js';
import type { AnswerBundle, BundleKind, ManualBundle } from './model.js';
import { digest, id, parseBoundedJson, positive, record, requireValid, uint, utf8Length } from './validation.js';

const common = ['v', 'kind', 'messageNo', 'sessionId', 'invitationId', 'generation', 'participantId',
  'installationId', 'role', 'createdAt', 'expiresAt', 'challenge', 'sdp', 'fingerprint'];
const kinds: readonly BundleKind[] = ['offer', 'answer', 'resume-offer', 'resume-answer'];
export interface DecodedBundle {
  bundle: ManualBundle | AnswerBundle;
  hash: string;
  remainingMs: number;
}
export function normalizedFingerprint(value: string): string {
  const normalized = value.replace(/:/g, '').toLowerCase();
  requireValid(digest(normalized)); return normalized;
}
export function validateSdp(sdp: string, expectedFingerprint: string): void {
  utf8Length(sdp, LIMITS.sdpBytes); requireValid(sdp.length > 0 && !sdp.includes('\0'));
  const lines = sdp.split('\n'); requireValid(lines.length <= 256);
  let media = 0, candidates = 0;
  const fingerprints = new Set<string>();
  for (let line of lines) {
    if (line.endsWith('\r')) line = line.slice(0, -1);
    utf8Length(line, 1024); requireValid(!line.includes('\r'));
    if (line.startsWith('m=')) {
      requireValid(/^m=application [0-9]+ (UDP\/DTLS\/SCTP|DTLS\/SCTP) (webrtc-datachannel|[0-9]+)$/.test(line));
      media++;
    }
    if (line.startsWith('a=candidate:')) {
      requireValid(++candidates <= LIMITS.candidates && /\styp (host|srflx|prflx)(?:\s|$)/.test(line));
    }
    requireValid(!/^(?:a=)?(?:ice-servers?|turn|stun):/i.test(line));
    if (line.startsWith('a=fingerprint:')) {
      const match = /^a=fingerprint:sha-256 ([A-Fa-f0-9]{2}(?::[A-Fa-f0-9]{2}){31})$/.exec(line);
      requireValid(match); fingerprints.add(normalizedFingerprint(match[1]!));
    }
  }
  requireValid(media === 1 && fingerprints.size === 1 && fingerprints.has(expectedFingerprint));
  // The RTC adapter still performs the native SDP syntax/state validation after admission.
}
function validateBundle(value: unknown): ManualBundle | AnswerBundle {
  requireValid(value && typeof value === 'object');
  const kind: unknown = Object.getOwnPropertyDescriptor(value, 'kind')?.value;
  requireValid(typeof kind === 'string' && kinds.includes(kind as BundleKind));
  const answer = kind === 'answer' || kind === 'resume-answer';
  record(value, answer ? [...common, 'offerHash', 'ownerFingerprint'] : common);
  requireValid(value.v === 1 && value.kind === kind && value.messageNo === (answer ? 2 : 1) &&
    id(value.sessionId) && id(value.invitationId) && uint(value.generation) &&
    id(value.participantId) && id(value.installationId) && value.role === (answer ? 'guest' : 'owner') &&
    positive(value.createdAt) && positive(value.expiresAt) && value.createdAt < value.expiresAt &&
    value.expiresAt - value.createdAt <= LIMITS.invitationMs && id(value.challenge) &&
    typeof value.sdp === 'string' && digest(value.fingerprint));
  requireValid(kind.startsWith('resume-') ? value.generation > 0 : value.generation === 0);
  validateSdp(value.sdp, value.fingerprint);
  const bundle: ManualBundle = { v: 1, kind: kind as BundleKind, messageNo: answer ? 2 : 1,
    sessionId: value.sessionId, invitationId: value.invitationId, generation: value.generation,
    participantId: value.participantId, installationId: value.installationId, role: answer ? 'guest' : 'owner',
    createdAt: value.createdAt, expiresAt: value.expiresAt, challenge: value.challenge, sdp: value.sdp, fingerprint: value.fingerprint };
  if (answer) {
    requireValid(digest(value.offerHash) && digest(value.ownerFingerprint));
    return { ...bundle, offerHash: value.offerHash, ownerFingerprint: value.ownerFingerprint };
  }
  return bundle;
}
function base64url(bytes: Uint8Array): string {
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += 8192) chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  return btoa(chunks.join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function encodeBundle(input: ManualBundle | AnswerBundle): string {
  try {
    const value = validateBundle(input), text = JSON.stringify(value);
    utf8Length(text, LIMITS.manualJsonBytes);
    const encoded = 'FV1:' + base64url(new TextEncoder().encode(text));
    utf8Length(encoded, LIMITS.manualCodeBytes);
    return encoded;
  } catch { throw new DomainError('INVALID_CODE'); }
}
export async function decodeBundle(input: string, now: number, recoveryRemainingMs: number = LIMITS.recoveryMs): Promise<DecodedBundle> {
  try {
    utf8Length(input, LIMITS.manualCodeBytes);
    const trimmed = input.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
    requireValid(trimmed.startsWith('FV1:'));
    const text = trimmed.slice(4);
    requireValid(/^[A-Za-z0-9_-]+$/.test(text) && text.length % 4 !== 1 &&
      Math.floor(text.length * 3 / 4) <= LIMITS.manualJsonBytes);
    const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - text.length % 4) % 4));
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    requireValid(bytes.length <= LIMITS.manualJsonBytes && base64url(bytes) === text);
    const json = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    const value = validateBundle(parseBoundedJson(json, { bytes: LIMITS.manualJsonBytes, depth: 1,
      tokens: 256, properties: 16, keyLength: 16, stringLength: LIMITS.sdpBytes, integerTokens: true }));
    requireValid(uint(now) && uint(recoveryRemainingMs) && recoveryRemainingMs <= LIMITS.recoveryMs && value.createdAt <= now + 30_000);
    const remainingMs = Math.min(value.expiresAt - now, LIMITS.invitationMs,
      value.kind.startsWith('resume-') ? recoveryRemainingMs : LIMITS.invitationMs);
    if (remainingMs <= 0) throw new DomainError('EXPIRED_CODE');
    return { bundle: value, hash: await sha256Hex(bytes), remainingMs };
  } catch (error) {
    if (error instanceof DomainError) throw error;
    throw new DomainError('INVALID_CODE');
  }
}
