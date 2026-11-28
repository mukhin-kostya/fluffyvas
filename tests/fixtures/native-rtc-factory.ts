// Build-time replacement in the PRIVATE test package only; no runtime switch exists.
import type { Clock } from '../../src/protocol/clock.js';
import type { Role, SessionKey } from '../../src/protocol/model.js';
import { NativeRtc, DISCOVERY, type RtcHooks } from '../../src/offscreen/rtc-adapter.js';
let native: RTCPeerConnection | null = null;
const history: string[] = [];
chrome.runtime.onMessage.addListener((message: unknown, _sender, respond) => {
  if (message !== 'fluffyvas-test-native-state') return;
  respond(native ? { connection: native.connectionState, ice: native.iceConnectionState, gathering: native.iceGatheringState,
    signaling: native.signalingState, localCandidates: (native.localDescription?.sdp.match(/a=candidate:/g) ?? []).length,
    remoteCandidates: (native.remoteDescription?.sdp.match(/a=candidate:/g) ?? []).length, history } : { connection: 'absent' });
});
export function createRtc(role: Role, key: SessionKey, hooks: RtcHooks, clock: Clock): NativeRtc {
  return new NativeRtc(role, key, hooks, clock, configuration => {
    if (configuration.iceServers?.length !== 1 || configuration.iceServers[0]?.urls !== DISCOVERY) throw new Error('Discovery policy mismatch');
    native = new RTCPeerConnection({ ...configuration, iceServers: [] });
    const pc = native;
    pc.addEventListener('connectionstatechange', () => { if (history.length < 16) history.push(pc.connectionState + ':' + pc.iceConnectionState + ':' + (pc.sctp?.transport.state ?? 'none')); });
    return native;
  });
}
