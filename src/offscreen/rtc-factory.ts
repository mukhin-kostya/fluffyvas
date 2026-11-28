import type { Clock } from '../protocol/clock.js';
import type { Role, SessionKey } from '../protocol/model.js';
import { NativeRtc, type RtcHooks } from './rtc-adapter.js';
export function createRtc(role: Role, key: SessionKey, hooks: RtcHooks, clock: Clock): NativeRtc {
  return new NativeRtc(role, key, hooks, clock);
}
