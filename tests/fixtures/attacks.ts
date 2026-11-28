import type { PeerMessage, PeerPayloads } from '../../src/protocol/model.js';
export const ATTACKS = ['preferences', 'privileged', 'network', 'status', 'html', 'extra-field', 'wrong-role', 'wrong-generation', 'future-ack', 'altered-repeat', 'oversize', 'binary', 'flood', 'duplicate', 'leave'] as const;
export type Attack = typeof ATTACKS[number];
const nonce = 'AgICAgICAgICAgICAgICAg', hash = '0'.repeat(64);
export function sendAttack(channel: RTCDataChannel, last: PeerMessage, hello: PeerPayloads['hello'], kind: Attack): number {
  const base = { v: 1, type: 'ping', sessionId: last.sessionId, generation: last.generation, messageNo: last.messageNo + 1, payload: { nonce } };
  const ack = { refMessageNo: 1, revision: 1, hash, operationId: nonce, operationDigest: hash };
  let frame: unknown = base;
  switch (kind) {
    case 'preferences': frame = { ...base, type: 'preferences.commit', payload: { target: 'both', position: { x: 0, y: 0 }, color: 7, key: 'unrelated-sentinel' } }; break;
    case 'privileged': frame = { ...base, type: 'coordinator.command', payload: { source: 'popup', command: { type: 'site.requestAccess', payload: {} }, clipboard: 'changed', key: 'unrelated-sentinel' } }; break;
    case 'network': frame = { ...base, type: 'fetch', payload: { url: 'https://example.invalid/', method: 'POST' } }; break;
    case 'status': frame = { ...base, type: 'view.state', payload: { state: 'connected', drawingEnabled: true, paletteEnabled: true } }; break;
    case 'html': frame = { ...base, type: 'canvas.html', payload: { html: '<script>globalThis.escaped = true</script>', selector: 'body' } }; break;
    case 'extra-field': frame = { ...base, payload: { nonce, selector: 'body' } }; break;
    case 'wrong-role': frame = hello.role === 'owner' ? { ...base, type: 'proposal', payload: { actorId: hello.participantId, counter: 1, operationId: nonce, operationDigest: hash, cells: [[0, 7]] } } :
      { ...base, type: 'prepare', payload: { base: { revision: 0, hash, ownerWatermark: 0, guestWatermark: 0 }, next: { revision: 1, hash, ownerWatermark: 1, guestWatermark: 0 }, operation: { actorId: hello.peerParticipantId, counter: 1, operationId: nonce, operationDigest: hash, cells: [[0, 7]] } } }; break;
    case 'wrong-generation': frame = { ...base, generation: last.generation + 1 }; break;
    case 'future-ack': frame = { ...base, type: hello.role === 'guest' ? 'commit_ack' : 'commit', payload: ack }; break;
    case 'altered-repeat': frame = { ...base, messageNo: last.messageNo, payload: { nonce: last.type === 'ping' && last.payload.nonce === nonce ? 'AAAAAAAAAAAAAAAAAAAAAA' : nonce } }; break;
    case 'oversize': channel.send('x'.repeat(16385)); return 1;
    case 'binary': channel.send(new Uint8Array([1, 2, 3])); return 1;
    case 'flood': for (let n = 0; n < 1001; n++) channel.send(JSON.stringify({ ...base, messageNo: base.messageNo + n })); return 1001;
    case 'duplicate': channel.send(JSON.stringify(last)); return 1;
    case 'leave': frame = { ...base, type: 'leave', payload: {} }; break;
  }
  channel.send(JSON.stringify(frame)); return 1;
}
