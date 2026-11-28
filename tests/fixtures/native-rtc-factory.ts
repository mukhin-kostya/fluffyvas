// Build-time replacement in the PRIVATE test package only; no runtime switch exists.
import type { Clock } from '../../src/protocol/clock.js';
import type { Role, SessionKey } from '../../src/protocol/model.js';
import type { NativeRtc, RtcHooks } from '../../src/offscreen/rtc-adapter.js';
import { ATTACKS } from './attacks.js';
import { controlledRtc, controls } from './controlled-rtc.js';
let native: RTCPeerConnection | null = null;
const history: string[] = [];
chrome.runtime.onMessage.addListener((message: unknown, _sender, respond) => {
  if (typeof message === 'string' && message.startsWith('fluffyvas-test-attack:')) {
    const kind = ATTACKS.find(kind => message === 'fluffyvas-test-attack:' + kind); if (!kind) return; respond({ sent: controls.attack(kind) }); return;
  }
  if (message === 'fluffyvas-test-summary') { respond(controls.summary()); return; }
  if (message === 'fluffyvas-test-delay45') { controls.delay45(); respond({ accepted: true }); return; }
  if (message === 'fluffyvas-test-timing') { void controls.timing().then(respond); return true; }
  if (message === 'fluffyvas-test-close') { controls.close(); respond({ accepted: true }); return; }
  if (message === 'fluffyvas-test-hold-pong') { controls.hold('pong'); respond({ accepted: true }); return; }
  if (message === 'fluffyvas-test-hold-final-ack') { controls.hold('commit_ack'); respond({ accepted: true }); return; }
  if (message === 'fluffyvas-test-release') { controls.release(); respond({ accepted: true }); return; }
  if (message !== 'fluffyvas-test-native-state') return;
  respond(native ? { connection: native.connectionState, ice: native.iceConnectionState, gathering: native.iceGatheringState,
    signaling: native.signalingState, localCandidates: (native.localDescription?.sdp.match(/a=candidate:/g) ?? []).length,
    remoteCandidates: (native.remoteDescription?.sdp.match(/a=candidate:/g) ?? []).length, history } : { connection: 'absent' });
});
export function createRtc(role: Role, key: SessionKey, hooks: RtcHooks, clock: Clock): NativeRtc {
  return controlledRtc(role, key, hooks, clock, pc => {
    native = pc;
    pc.addEventListener('connectionstatechange', () => { if (history.length < 16) history.push(pc.connectionState + ':' + pc.iceConnectionState + ':' + (pc.sctp?.transport.state ?? 'none')); });
  });
}
