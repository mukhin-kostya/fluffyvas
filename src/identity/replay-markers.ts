import { LocalDatabase, type DatabaseDraft } from './database.js';
import type { ReplayMarker } from '../protocol/model.js';
import { DomainError } from '../protocol/errors.js';
import { id, positive, record, requireValid } from '../protocol/validation.js';
export function replayMarkers(draft: DatabaseDraft, now: number): ReplayMarker[] {
  if (draft.replayMarkers === undefined) return [];
  const saved = draft.replayMarkers; requireValid(Array.isArray(saved) && saved.length <= 128);
  const markers = saved.map((value: unknown): ReplayMarker => {
    record(value, ['invitationId', 'sessionId', 'createdAt', 'rejectUntil']);
    requireValid((id(value.invitationId) || value.invitationId === null) && (id(value.sessionId) || value.sessionId === null) &&
      (value.invitationId !== null || value.sessionId !== null) && positive(value.createdAt) && positive(value.rejectUntil) &&
      value.createdAt <= now && value.rejectUntil > value.createdAt && value.rejectUntil <= value.createdAt + 600_000);
    return { invitationId: value.invitationId, sessionId: value.sessionId, createdAt: value.createdAt, rejectUntil: value.rejectUntil };
  }).filter(v => v.rejectUntil > now);
  return markers;
}
export function addReplayMarker(draft: DatabaseDraft, marker: ReplayMarker, now: number): void {
  const markers = replayMarkers(draft, now);
  const existing = markers.find(m => (marker.sessionId !== null && m.sessionId === marker.sessionId) || (marker.invitationId !== null && m.invitationId === marker.invitationId));
  if (existing) {
    existing.invitationId = marker.invitationId ?? existing.invitationId; existing.sessionId = marker.sessionId ?? existing.sessionId;
    existing.createdAt = now; existing.rejectUntil = Math.min(now + 600_000, Math.max(existing.rejectUntil, marker.rejectUntil));
  }
  else { if (markers.length >= 128) throw new DomainError('CAPACITY_REACHED'); markers.push(marker); }
  draft.replayMarkers = markers;
}
export class ReplayMarkerStore {
  constructor(private readonly database: LocalDatabase) {}
  async check(invitationId: string, sessionId: string, now: number): Promise<void> {
    await this.database.atomic(draft => {
      const markers = replayMarkers(draft, now); draft.replayMarkers = markers;
      if (markers.some(m => m.invitationId === invitationId || m.sessionId === sessionId)) throw new DomainError('STALE_ATTEMPT');
      if (markers.length >= 128) throw new DomainError('CAPACITY_REACHED');
    });
  }
}

// Credential deletion must not depend on writable/valid optional replay metadata.
// Preserve a full valid set; only unreadable marker metadata is replaced.
export function addEndMarker(draft: DatabaseDraft, marker: ReplayMarker, now: number): void {
  try { addReplayMarker(draft, marker, now); }
  catch (error) {
    if (error instanceof DomainError && error.code === 'CAPACITY_REACHED') return;
    draft.replayMarkers = []; addReplayMarker(draft, marker, now);
  }
}
