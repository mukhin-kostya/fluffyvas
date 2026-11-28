// Private build-only fault controls; no product runtime entry or switch exists.
import { sendAttack, type Attack } from './attacks.js';
import { NativeRtc, DISCOVERY, type RtcHooks } from '../../src/offscreen/rtc-adapter.js';
import type { Clock } from '../../src/protocol/clock.js';
import type { PeerMessage, PeerType, Role, SessionKey, Operation } from '../../src/protocol/model.js';
let active: ControlledRtc | null = null;
let activeHooks: RtcHooks | null = null;
let incomingHold: PeerType | null = null;
let incoming: string[] = [];
let openingDelay = 0;
let receivedFrames = 0;
let rawChannel: RTCDataChannel | null = null, rawMuted = false;
let lastSent: PeerMessage | null = null;
let hello: import('../../src/protocol/model.js').PeerPayloads['hello'] | null = null;
let nativePeer: RTCPeerConnection | null = null;
const sentCounts: Partial<Record<PeerType, number>> = {};
class ControlledRtc extends NativeRtc {
  delayMs = 0;
  private delayed: { due: number; frame: PeerMessage; bytes: number }[] = [];
  private delayTimer: ReturnType<typeof setTimeout> | null = null;
  private forward(frame: PeerMessage): void {
    if (!this.delayMs) { this.deliver(frame); return; }
    const bytes = new TextEncoder().encode(JSON.stringify(frame)).length;
    if (this.delayed.length >= 32 || this.delayed.reduce((sum, entry) => sum + entry.bytes, bytes) > 512 * 1024) throw new Error('Private delay queue full');
    this.delayed.push({ due: performance.now() + this.delayMs, frame: structuredClone(frame), bytes }); this.schedule();
  }
  private deliver(frame: PeerMessage): void {
    super.send(frame); lastSent = structuredClone(frame); if (frame.type === 'hello') hello = structuredClone(frame.payload);
  }
  private schedule(): void {
    if (this.delayTimer || !this.delayed.length) return;
    this.delayTimer = setTimeout(() => {
      this.delayTimer = null;
      while (this.delayed.length && this.delayed[0]!.due <= performance.now()) this.deliver(this.delayed.shift()!.frame);
      this.schedule();
    }, Math.max(1, this.delayed[0]!.due - performance.now()));
  }
  override close(): void { if (this.delayTimer) clearTimeout(this.delayTimer); this.delayTimer = null; this.delayed.length = 0; super.close(); }
  hold: PeerType | null = null;
  held: PeerMessage[] = [];
  duplicate: PeerType | null = null;
  pressure = 0;
  alter: PeerType | null = null;
  operation: Operation | null = null;
  override send(frame: PeerMessage): void {
    sentCounts[frame.type] = (sentCounts[frame.type] ?? 0) + 1;
    if (frame.type === 'proposal') this.operation = structuredClone(frame.payload);
    if (frame.type === 'prepare') this.operation = structuredClone(frame.payload.operation);
    if (this.held.length || frame.type === this.hold) {
      if (this.held.length >= 32) throw new Error('Private fault queue full');
      this.held.push(structuredClone(frame)); return;
    }
    if (frame.type === this.alter) {
      this.alter = null; frame = structuredClone(frame);
      if (frame.type === 'prepare') frame.payload.next.hash = '0'.repeat(64);
      else if (frame.type === 'prepared' || frame.type === 'commit' || frame.type === 'commit_ack') frame.payload.refMessageNo++;
    }
    this.forward(frame);
    if (frame.type === this.duplicate) { this.duplicate = null; this.forward(frame); }
  }
  release(): void { this.hold = null; const frames = this.held.splice(0); for (const frame of frames) this.forward(frame); }
  override get bufferedAmount(): number { return Math.max(this.pressure, super.bufferedAmount); }
}
export const controls = {
  delay45() { if (!active) throw new Error('No test transport'); active.delayMs = 45; },
  async timing() {
    if (!nativePeer) throw new Error('No native peer');
    const stats = await nativePeer.getStats(); let rttMs: number | null = null;
    stats.forEach(value => { if (value.type === 'candidate-pair' && value.state === 'succeeded' && value.nominated && typeof value.currentRoundTripTime === 'number') rttMs = value.currentRoundTripTime * 1000; });
    return { nativeRttMs: rttMs, addedOneWayMs: active?.delayMs ?? 0 };
  },
  attack(kind: Attack) {
    if (!rawChannel || !lastSent || !hello) throw new Error('Missing private attack transport');
    rawMuted = kind !== 'duplicate'; return sendAttack(rawChannel, lastSent, hello, kind);
  },
  received: () => receivedFrames,
  summary: () => ({ ...sentCounts }),
  close() { active?.close(); activeHooks?.failed(); },
  delayOpen() { openingDelay = 50; },
  lost() { activeHooks?.lost(); },
  holdIncoming(type: PeerType) { incomingHold = type; },
  releaseIncoming() { incomingHold = null; const frames = incoming.splice(0); for (const frame of frames) activeHooks?.frame(frame); },
  hold(type: PeerType) { if (!active) throw new Error('No test transport'); active.hold = type; },
  release() { active?.release(); },
  duplicate(type: PeerType) { if (!active) throw new Error('No test transport'); active.duplicate = type; },
  alter(type: PeerType) { if (!active) throw new Error('No test transport'); active.alter = type; },
  pressure(bytes: number) { if (!active) throw new Error('No test transport'); active.pressure = bytes; },
  operation: () => active?.operation,
};
export function controlledRtc(role: Role, key: SessionKey, hooks: RtcHooks, clock: Clock,
  observed: (pc: RTCPeerConnection) => void = () => {}): NativeRtc {
  activeHooks = hooks; incomingHold = null; incoming = []; rawMuted = false; rawChannel = null; lastSent = null; hello = null;
  const gated = { ...hooks, async opened() {
    const delay = openingDelay; openingDelay = 0;
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    await hooks.opened();
  }, frame(value: unknown) {
    receivedFrames++;
    if (rawMuted) return;
    if (typeof value === 'string' && (incoming.length || incomingHold !== null && JSON.parse(value).type === incomingHold)) {
      if (incoming.length >= 32) throw new Error('Private incoming fault queue full'); incoming.push(value); return;
    }
    hooks.frame(value);
  } };
  active = new ControlledRtc(role, key, gated, clock, configuration => {
    if (configuration.iceServers?.length !== 1 || configuration.iceServers[0]?.urls !== DISCOVERY) throw new Error('Discovery policy mismatch');
    const pc = new RTCPeerConnection({ ...configuration, iceServers: [] }); nativePeer = pc;
    const create = pc.createDataChannel.bind(pc);
    pc.createDataChannel = (label, options) => { const channel = create(label, options); rawChannel = channel; return channel; };
    pc.addEventListener('datachannel', event => { rawChannel = event.channel; });
    observed(pc); return pc;
  });
  return active;
}
