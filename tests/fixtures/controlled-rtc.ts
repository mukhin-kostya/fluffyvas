// Private build-only fault controls; no product runtime entry or switch exists.
import { NativeRtc, DISCOVERY, type RtcHooks } from '../../src/offscreen/rtc-adapter.js';
import type { Clock } from '../../src/protocol/clock.js';
import type { PeerMessage, PeerType, Role, SessionKey, Operation } from '../../src/protocol/model.js';
let active: ControlledRtc | null = null;
class ControlledRtc extends NativeRtc {
  hold: PeerType | null = null;
  held: PeerMessage[] = [];
  duplicate: PeerType | null = null;
  pressure = 0;
  alter: PeerType | null = null;
  operation: Operation | null = null;
  override send(frame: PeerMessage): void {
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
    super.send(frame);
    if (frame.type === this.duplicate) { this.duplicate = null; super.send(frame); }
  }
  release(): void { this.hold = null; const frames = this.held.splice(0); for (const frame of frames) super.send(frame); }
  override get bufferedAmount(): number { return Math.max(this.pressure, super.bufferedAmount); }
}
export const controls = {
  hold(type: PeerType) { if (!active) throw new Error('No test transport'); active.hold = type; },
  release() { active?.release(); },
  duplicate(type: PeerType) { if (!active) throw new Error('No test transport'); active.duplicate = type; },
  alter(type: PeerType) { if (!active) throw new Error('No test transport'); active.alter = type; },
  pressure(bytes: number) { if (!active) throw new Error('No test transport'); active.pressure = bytes; },
  operation: () => active?.operation,
};
export function controlledRtc(role: Role, key: SessionKey, hooks: RtcHooks, clock: Clock,
  observed: (pc: RTCPeerConnection) => void = () => {}): NativeRtc {
  active = new ControlledRtc(role, key, hooks, clock, configuration => {
    if (configuration.iceServers?.length !== 1 || configuration.iceServers[0]?.urls !== DISCOVERY) throw new Error('Discovery policy mismatch');
    const pc = new RTCPeerConnection({ ...configuration, iceServers: [] }); observed(pc); return pc;
  });
  return active;
}
