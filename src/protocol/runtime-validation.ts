import { LIMITS } from './constants.js';
import { ERROR_CODES, type ContextKind, type CoordinatorCommandType, type RequestType, type RuntimeMessage, type RuntimeType } from './model.js';
import { capability, id, palette, positive, record, requireValid, uint, utf8Length } from './validation.js';

const requests = ['runtime.open', 'pair.create', 'pair.readCode', 'pair.acceptOffer', 'pair.acceptReply', 'pair.cancel',
  'pair.resumeOffer', 'pair.resumeReply', 'pair.rejectOversized', 'view.register', 'view.mount',
  'view.renew', 'view.detach', 'draw.propose', 'preferences.read', 'preferences.commit',
  'session.retry', 'session.leave', 'site.requestAccess', 'view.read'] as const;
const coordinatorCommands: readonly CoordinatorCommandType[] = ['pair.create', 'pair.readCode', 'pair.acceptOffer', 'pair.acceptReply',
  'pair.cancel', 'pair.resumeOffer', 'pair.resumeReply', 'pair.rejectOversized', 'draw.propose',
  'session.retry', 'session.leave', 'view.read'];
const outputs = ['runtime.result', 'coordinator.command', 'coordinator.result', 'coordinator.state',
  'view.state', 'view.place', 'view.revoke'] as const;
const states = ['not-connected', 'gathering-offer', 'waiting-for-reply', 'gathering-reply', 'waiting-for-owner',
  'connecting', 'synchronizing', 'connected', 'reconnecting', 'error'];
const modes = ['none', 'existing-path', 'manual-exchange', 'fresh-pairing'];
const inList = (v: unknown, choices: readonly string[]): v is string => typeof v === 'string' && choices.includes(v);
const bool = (v: unknown): v is boolean => typeof v === 'boolean';
const bounded = (v: unknown, max: number): v is number => uint(v) && v <= max;
const code = (v: unknown, generated = false): void => {
  requireValid(typeof v === 'string'); utf8Length(v, LIMITS.manualCodeBytes);
  if (generated) requireValid(/^FV1:[A-Za-z0-9_-]+$/.test(v));
};
function position(v: unknown): void {
  record(v, ['x', 'y']);
  requireValid(typeof v.x === 'number' && Number.isFinite(v.x) && v.x >= 0 && v.x <= 1 &&
    typeof v.y === 'number' && Number.isFinite(v.y) && v.y >= 0 && v.y <= 1);
}
function preferences(v: unknown): void { record(v, ['position', 'color']); position(v.position); requireValid(palette(v.color)); }
function lease(v: unknown): void { record(v, ['leaseId', 'expiresInMs']); requireValid(capability(v.leaseId) && bounded(v.expiresInMs, LIMITS.leaseMs)); }
function cells(v: unknown): void {
  requireValid(Array.isArray(v) && v.length > 0 && v.length <= LIMITS.batchCells);
  let previous = -1;
  for (const cell of v) {
    record(cell, ['index', 'color']);
    requireValid(uint(cell.index) && cell.index < 4096 && cell.index > previous && palette(cell.color));
    previous = cell.index;
  }
}
export function validateStatus(v: unknown, coordinator: boolean): void {
  record(v, ['state', 'error', 'siteAccess', 'drawingEnabled', 'paletteEnabled', 'retryMode',
    'retryRequiresAction', 'proofExpiresInMs', 'recoveryRemainingMs', 'codeRemainingMs',
    'generationWaitMs', 'invalidImportWaitMs', 'pendingCells', 'discardedUnconfirmed', 'recoveryRole']);
  requireValid(inList(v.state, states) && (v.error === null || inList(v.error, ERROR_CODES)) &&
    inList(v.siteAccess, ['granted', 'not-granted', 'unsupported', 'unknown', 'no-active-page']) &&
    bool(v.drawingEnabled) && bool(v.paletteEnabled) && inList(v.retryMode, modes) &&
    (v.recoveryRole === null || inList(v.recoveryRole, ['owner', 'guest'])) && bool(v.retryRequiresAction) && bounded(v.proofExpiresInMs, LIMITS.proofMs) &&
    bounded(v.recoveryRemainingMs, LIMITS.recoveryMs) && bounded(v.codeRemainingMs, LIMITS.invitationMs) &&
    bounded(v.generationWaitMs, 60_000) && bounded(v.invalidImportWaitMs, 60_000) &&
    bounded(v.pendingCells, LIMITS.pendingCells) && bool(v.discardedUnconfirmed));
  if (coordinator) requireValid(v.siteAccess === 'unknown' && v.drawingEnabled === false && v.paletteEnabled === false);
  if (v.drawingEnabled || v.paletteEnabled) requireValid(v.state === 'connected' && v.siteAccess === 'granted' && v.proofExpiresInMs > 0);
}
export function validateCanvas(v: unknown): void {
  if (v === null) return;
  record(v, ['kind', 'value']);
  if (v.kind === 'snapshot') {
    record(v.value, ['sessionId', 'generation', 'revision', 'pixels']);
    requireValid(id(v.value.sessionId) && uint(v.value.generation) && uint(v.value.revision) &&
      typeof v.value.pixels === 'string' && /^[0-7]{4096}$/.test(v.value.pixels));
  } else {
    requireValid(v.kind === 'diff');
    record(v.value, ['sessionId', 'generation', 'baseRevision', 'revision', 'cells']);
    requireValid(id(v.value.sessionId) && uint(v.value.generation) && uint(v.value.baseRevision) &&
      uint(v.value.revision) && v.value.revision === v.value.baseRevision + 1);
    cells(v.value.cells);
  }
}
function view(v: unknown, coordinator: boolean): void {
  record(v, coordinator ? ['canvas', 'status'] : ['canvas', 'status', 'preferences', 'lease']);
  validateCanvas(v.canvas); validateStatus(v.status, coordinator);
  if (!coordinator) {
    preferences(v.preferences); if (v.lease !== null) lease(v.lease);
    const checkedStatus = v.status as Record<string, unknown>;
    if (checkedStatus.drawingEnabled || checkedStatus.paletteEnabled) requireValid(v.lease !== null);
  }
}
function requestKey(v: unknown): void {
  record(v, ['channelId', 'messageNo']); requireValid(id(v.channelId) && positive(v.messageNo));
}
export function validateRequestPayload(type: RequestType, v: unknown): void {
  switch (type) {
    case 'runtime.open':
      requireValid(v && typeof v === 'object');
      // The structural walk has already ruled out accessors/prototype traps.
      if (Reflect.get(v, 'kind') === 'overlay') {
        record(v, ['kind', 'mountCapability']); requireValid(capability(v.mountCapability));
      } else { record(v, ['kind']); requireValid(inList(v.kind, ['popup', 'shell', 'offscreen'])); }
      break;
    case 'pair.create': record(v, ['consent']); requireValid(v.consent === true); break;
    case 'pair.acceptOffer': record(v, ['code', 'consent']); code(v.code); requireValid(v.consent === true); break;
    case 'pair.acceptReply': case 'pair.resumeReply': record(v, ['code']); code(v.code); break;
    case 'view.mount': record(v, ['mountCapability']); requireValid(capability(v.mountCapability)); break;
    case 'view.renew': case 'view.detach': record(v, ['leaseId']); requireValid(capability(v.leaseId)); break;
    case 'draw.propose':
      record(v, ['leaseId', 'sessionId', 'generation', 'cells']);
      requireValid(capability(v.leaseId) && id(v.sessionId) && uint(v.generation)); cells(v.cells); break;
    case 'preferences.commit':
      requireValid(v && typeof v === 'object');
      switch (Reflect.get(v, 'target')) {
        case 'position': record(v, ['target', 'position']); position(v.position); break;
        case 'color': record(v, ['target', 'color']); requireValid(palette(v.color)); break;
        case 'both': record(v, ['target', 'position', 'color']); position(v.position); requireValid(palette(v.color)); break;
        default: requireValid(false);
      }
      break;
    default: record(v, []);
  }
}
function success(type: RequestType, v: unknown, coordinator: boolean): void {
  switch (type) {
    case 'runtime.open': record(v, ['channelId']); requireValid(id(v.channelId)); break;
    case 'pair.readCode':
      record(v, ['kind', 'code', 'expiresInMs']); code(v.code, true);
      requireValid(inList(v.kind, ['offer', 'answer', 'resume-offer', 'resume-answer']) && bounded(v.expiresInMs, LIMITS.invitationMs)); break;
    case 'pair.create': case 'pair.acceptOffer': case 'pair.resumeOffer': case 'pair.resumeReply':
      record(v, ['kind', 'code', 'expiresInMs']); code(v.code, true);
      requireValid(v.kind === ({ 'pair.create': 'offer', 'pair.acceptOffer': 'answer',
        'pair.resumeOffer': 'resume-offer', 'pair.resumeReply': 'resume-answer' } as const)[type] &&
        bounded(v.expiresInMs, LIMITS.invitationMs)); break;
    case 'pair.rejectOversized': requireValid(false); break;
    case 'view.register': record(v, ['mountCapability', 'position']); requireValid(capability(v.mountCapability)); position(v.position); break;
    case 'view.mount': case 'view.renew': lease(v); break;
    case 'draw.propose': record(v, ['accepted', 'actorCounter']); requireValid(v.accepted === true && positive(v.actorCounter)); break;
    case 'preferences.read': case 'preferences.commit':
      requireValid(v && typeof v === 'object');
      if (Reflect.ownKeys(v).length === 1) { record(v, ['position']); position(v.position); }
      else preferences(v);
      break;
    case 'session.retry': record(v, ['mode']); requireValid(inList(v.mode, modes.slice(1))); break;
    case 'site.requestAccess': record(v, ['requested']); requireValid(v.requested === true); break;
    case 'view.read': view(v, coordinator); break;
    default: record(v, ['accepted']); requireValid(v.accepted === true);
  }
}
function outcome(type: RequestType, v: unknown, coordinator: boolean): void {
  requireValid(v && typeof v === 'object');
  if (Reflect.get(v, 'ok') === true) { record(v, ['ok', 'result']); success(type, v.result, coordinator); }
  else { record(v, ['ok', 'code']); requireValid(v.ok === false && inList(v.code, ERROR_CODES)); }
}
function payload(type: RuntimeType, value: unknown): void {
  if (inList(type, requests)) { validateRequestPayload(type as RequestType, value); return; }
  switch (type) {
    case 'runtime.result':
      record(value, ['requestType', 'outcome']); requireValid(inList(value.requestType, requests));
      outcome(value.requestType as RequestType, value.outcome, false); break;
    case 'coordinator.command': {
      record(value, ['requestKey', 'source', 'command']); requestKey(value.requestKey);
      requireValid(value.source === 'popup' || value.source === 'overlay');
      record(value.command, ['type', 'payload']); requireValid(inList(value.command.type, coordinatorCommands));
      if (value.source === 'overlay') requireValid(inList(value.command.type, ['draw.propose', 'session.retry', 'session.leave', 'view.read']));
      validateRequestPayload(value.command.type as CoordinatorCommandType, value.command.payload); break;
    }
    case 'coordinator.result':
      record(value, ['requestKey', 'requestType', 'outcome']); requestKey(value.requestKey);
      requireValid(inList(value.requestType, coordinatorCommands)); outcome(value.requestType as RequestType, value.outcome, true); break;
    case 'coordinator.state': record(value, ['state']); view(value.state, true); break;
    case 'view.state': record(value, ['state']); view(value.state, false); break;
    case 'view.place': record(value, ['position']); position(value.position); break;
    case 'view.revoke':
      record(value, ['reason']); requireValid(inList(value.reason, ['permission-removed', 'inactive-view', 'document-changed', 'lease-expired', 'channel-closed'])); break;
    default: requireValid(false);
  }
}
function stringSize(v: string): number {
  let bytes = 2;
  for (let i = 0; i < v.length; i++) {
    const c = v.charCodeAt(i);
    if (c === 34 || c === 92 || c === 8 || c === 9 || c === 10 || c === 12 || c === 13) bytes += 2;
    else if (c < 32) bytes += 6;
    else if (c < 128) bytes++;
    else if (c < 2048) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      const low = v.charCodeAt(++i); requireValid(low >= 0xdc00 && low <= 0xdfff); bytes += 4;
    } else { requireValid(c < 0xdc00 || c > 0xdfff); bytes += 3; }
    requireValid(bytes <= LIMITS.codeEnvelopeBytes);
  }
  return bytes;
}
export function runtimeObjectSize(value: unknown): number {
  const pending = [{ value, depth: 1, key: '' }];
  const seen = new Set<object>();
  let values = 0, bytes = 0;
  while (pending.length) {
    const item = pending.pop()!; const v = item.value;
    requireValid(++values <= 1024);
    if (v === null) bytes += 4;
    else if (typeof v === 'boolean') bytes += v ? 4 : 5;
    else if (typeof v === 'number') { requireValid(Number.isFinite(v)); bytes += String(v).length; }
    else if (typeof v === 'string') {
      utf8Length(v, item.key === 'code' ? LIMITS.manualCodeBytes : item.key === 'pixels' ? 4096 : 256);
      bytes += stringSize(v);
    } else {
      requireValid(typeof v === 'object' && item.depth <= 8 && !seen.has(v)); seen.add(v);
      const array = Array.isArray(v);
      requireValid(Object.getPrototypeOf(v) === (array ? Array.prototype : Object.prototype) || Object.getPrototypeOf(v) === null);
      const own = Reflect.ownKeys(v);
      requireValid(own.every(k => typeof k === 'string'));
      const keys = array ? own.filter(k => k !== 'length') : own;
      requireValid(array ? keys.length <= 128 && v.length === keys.length : keys.length <= 24);
      bytes += 2 + Math.max(0, keys.length - 1);
      for (let i = keys.length - 1; i >= 0; i--) {
        const key = keys[i]!;
        requireValid(typeof key === 'string' && key.length <= 32 && /^[\x20-\x7e]*$/.test(key) &&
          !['__proto__', 'prototype', 'constructor'].includes(key));
        if (array) requireValid(key === String(i));
        const d = Object.getOwnPropertyDescriptor(v, key);
        requireValid(d && 'value' in d && d.enumerable);
        if (!array) bytes += stringSize(key) + 1;
        pending.push({ value: d.value as unknown, depth: item.depth + 1, key });
      }
    }
    requireValid(bytes <= LIMITS.codeEnvelopeBytes);
  }
  return bytes;
}
// Preflight the largest forwarded input envelope before copying/posting pasted text.
// Maximum-width numbers also leave room for the worker's request key and wrapper.
export function validatePastedCodeSize(value: string): void {
  code(value);
  const channelId = 'A'.repeat(22), messageNo = Number.MAX_SAFE_INTEGER;
  runtimeObjectSize({ v: 1, type: 'coordinator.command', channelId, messageNo, replyTo: null,
    payload: { requestKey: { channelId, messageNo }, source: 'popup', command: { type: 'pair.acceptOffer', payload: { code: value, consent: true } } } });
}
export function validateRuntimeMessage(value: unknown): RuntimeMessage {
  const size = runtimeObjectSize(value);
  record(value, ['v', 'type', 'channelId', 'messageNo', 'replyTo', 'payload']);
  requireValid(value.v === 1 && inList(value.type, [...requests, ...outputs]) &&
    (value.channelId === null || id(value.channelId)) && positive(value.messageNo) &&
    (value.replyTo === null || positive(value.replyTo)));
  const type = value.type as RuntimeType;
  if (type === 'runtime.open') requireValid(value.channelId === null && value.messageNo === 1 && value.replyTo === null);
  else requireValid(id(value.channelId));
  if (type === 'runtime.result' || type === 'coordinator.result') requireValid(positive(value.replyTo));
  else requireValid(value.replyTo === null);
  payload(type, value.payload);
  let limit: number = LIMITS.controlBytes;
  if (type === 'view.state' || type === 'coordinator.state') limit = LIMITS.peerBytes;
  const p = value.payload as Record<string, unknown>;
  const requestType = type === 'coordinator.command' ? (p.command as Record<string, unknown>).type : p.requestType ?? type;
  if (typeof requestType === 'string' && requestType.startsWith('pair.')) limit = LIMITS.codeEnvelopeBytes;
  if (requestType === 'view.read') limit = LIMITS.peerBytes;
  requireValid(size <= limit);
  // Deep copying happens only after the complete finite JSON shape/size checks.
  return structuredClone(value) as unknown as RuntimeMessage;
}
export function authorizeRuntimeRequest(frame: RuntimeMessage, kind: ContextKind): void {
  requireValid(inList(frame.type, requests));
  if (frame.type === 'runtime.open') {
    requireValid(frame.payload.kind === kind); return;
  }
  if (frame.type.startsWith('pair.') || frame.type === 'site.requestAccess') requireValid(kind === 'popup');
  else if (frame.type === 'view.register') requireValid(kind === 'shell');
  else if (frame.type === 'view.mount' || frame.type === 'view.renew' || frame.type === 'view.detach' || frame.type === 'draw.propose') requireValid(kind === 'overlay');
  else requireValid(kind === 'popup' || kind === 'overlay' || ((frame.type === 'preferences.read' || frame.type === 'preferences.commit') && kind === 'shell'));
  if (frame.type === 'preferences.commit' && kind === 'shell') requireValid(frame.payload.target === 'position');
}
export function validateBootstrap(value: unknown): string {
  requireValid(runtimeObjectSize(value) <= LIMITS.controlBytes);
  record(value, ['v', 'type', 'messageNo', 'mountCapability']);
  requireValid(value.v === 1 && value.type === 'view.bootstrap' && value.messageNo === 1 && capability(value.mountCapability));
  return value.mountCapability;
}

export { validateRoomRuntimeMessage, authorizeRoomRequest } from '../../shared/runtime-schemas.js';
