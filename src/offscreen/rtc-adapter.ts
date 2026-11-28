import { LIMITS } from '../protocol/constants.js';
import { systemClock, type Clock, WorkAttempt } from '../protocol/clock.js';
import { DomainError } from '../protocol/errors.js';
import type { PeerMessage, Role, SessionKey } from '../protocol/model.js';
import { canonicalPeerFrame } from '../protocol/peer-validation.js';
import { validateSdp } from '../protocol/manual-codec.js';
import { requireValid, utf8Length } from '../protocol/validation.js';
export const DISCOVERY = 'stun:stun.cloudflare.com:3478';
export const CHANNEL_LABEL = 'fluffyvas-canvas-v1';
export interface RtcHooks { opened(): Promise<void>; frame(value: unknown): void; lost(): void; failed(): void; violation(): void }
export class NativeRtc {
  private readonly pc: RTCPeerConnection;
  private channel: RTCDataChannel | null = null;
  private closed = false;
  private readonly outgoing: string[] = [];
  private outgoingBytes = 0;
  private applicationOpened = false;
  private readonly openingFrames: string[] = [];
  private openingBytes = 0;
  private expectedFingerprint: string | null = null;
  private readonly abort = new AbortController();
  constructor(readonly role: Role, key: SessionKey, private readonly hooks: RtcHooks, private readonly clock: Clock = systemClock,
    createNative: (configuration: RTCConfiguration) => RTCPeerConnection = configuration => new RTCPeerConnection(configuration)) {
    this.pc = createNative({ iceServers: [{ urls: DISCOVERY }], certificates: [key.localCertificate], iceCandidatePoolSize: 0 });
    this.pc.onconnectionstatechange = () => {
      if (this.closed) return;
      if (this.pc.connectionState === 'failed' || this.pc.connectionState === 'closed') hooks.failed();
      else if (this.pc.connectionState === 'disconnected') hooks.lost();
    };
    this.pc.ondatachannel = event => {
      if (role !== 'guest' || this.channel !== null) { event.channel.close(); hooks.violation(); return; }
      try { this.bind(event.channel); } catch { event.channel.close(); hooks.violation(); }
    };
    if (role === 'owner') this.bind(this.pc.createDataChannel(CHANNEL_LABEL, { ordered: true }));
  }
  private bind(channel: RTCDataChannel): void {
    requireValid(channel.label === CHANNEL_LABEL && channel.ordered && channel.maxPacketLifeTime === null && channel.maxRetransmits === null && !channel.negotiated);
    this.channel = channel;
    channel.bufferedAmountLowThreshold = LIMITS.lowWater - 1;
    channel.onbufferedamountlow = () => { try { this.drain(); } catch { this.hooks.failed(); } };
    channel.onmessage = event => {
      if (this.closed) return;
      try {
        requireValid(typeof event.data === 'string'); const bytes = utf8Length(event.data, LIMITS.peerBytes);
        if (!this.applicationOpened) {
          requireValid(this.openingFrames.length < LIMITS.inboundFrames && this.openingBytes + bytes <= LIMITS.inboundBytes);
          this.openingFrames.push(event.data); this.openingBytes += bytes;
        } else this.hooks.frame(event.data);
      }
      catch { this.hooks.violation(); }
    };
    channel.onopen = () => { void this.verifyNativeIdentity().then(async () => {
      if (this.closed) return; await this.hooks.opened(); if (this.closed) return;
      this.applicationOpened = true;
      const frames = this.openingFrames.splice(0); this.openingBytes = 0;
      for (const frame of frames) { if (this.closed) break; this.hooks.frame(frame); }
    }).catch(() => { if (!this.closed) this.hooks.failed(); }); };
    channel.onclose = channel.onerror = () => { if (!this.closed) this.hooks.failed(); };
  }
  private async verifyNativeIdentity(): Promise<void> {
    const dtls = this.pc.sctp?.transport;
    requireValid(this.expectedFingerprint && dtls?.state === 'connected' && this.pc.remoteDescription?.sdp);
    // Native DTLS's connected state means it verified possession against the exact
    // remote-description fingerprint. No custom authentication crypto is involved.
    validateSdp(this.pc.remoteDescription.sdp, this.expectedFingerprint);
  }
  async localDescription(attempt: WorkAttempt, answer = false): Promise<string> {
    const owner = attempt.owner;
    const work = async () => {
      attempt.check(owner);
      const description = answer ? await this.pc.createAnswer() : await this.pc.createOffer(); attempt.check(owner);
      await this.pc.setLocalDescription(description); attempt.check(owner);
      if (this.pc.iceGatheringState !== 'complete') await new Promise<void>((resolve, reject) => {
        const finish = () => { this.pc.removeEventListener('icegatheringstatechange', changed); this.abort.signal.removeEventListener('abort', cancelled); };
        const changed = () => { if (this.pc.iceGatheringState === 'complete') { finish(); resolve(); } };
        const cancelled = () => { finish(); reject(new DomainError('STALE_ATTEMPT')); };
        this.pc.addEventListener('icegatheringstatechange', changed); this.abort.signal.addEventListener('abort', cancelled, { once: true }); changed();
      });
      attempt.check(owner); const sdp = this.pc.localDescription?.sdp; requireValid(sdp); return sdp;
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([work(), new Promise<never>((_, reject) => {
        timer = setTimeout(() => { attempt.cancel(); this.close(); reject(new DomainError('GATHERING_FAILED')); }, Math.max(0, attempt.deadline - this.clock.now()));
      })]);
    } catch (error) { this.close(); throw error instanceof DomainError ? error : new DomainError('GATHERING_FAILED'); }
    finally { if (timer) clearTimeout(timer); }
  }
  async remote(sdp: string, fingerprint: string, answer: boolean): Promise<void> {
    requireValid(!this.closed); validateSdp(sdp, fingerprint);
    this.expectedFingerprint = fingerprint;
    try { await this.pc.setRemoteDescription({ type: answer ? 'answer' : 'offer', sdp }); }
    catch { throw new DomainError('INVALID_CODE'); }
  }
  send(frame: PeerMessage): void {
    requireValid(!this.closed && this.channel?.readyState === 'open');
    const text = canonicalPeerFrame(frame); utf8Length(text, LIMITS.peerBytes);
    if (this.outgoing.length || this.channel.bufferedAmount >= LIMITS.highWater) {
      if (this.outgoing.length >= 32 || this.outgoingBytes + text.length > 512 * 1024) throw new DomainError('BUSY');
      this.outgoing.push(text); this.outgoingBytes += text.length; this.drain(); return;
    }
    try { this.channel.send(text); } catch { throw new DomainError('DIRECT_CONNECTION_FAILED'); }
  }
  private drain(): void {
    if (this.closed || !this.channel || this.channel.bufferedAmount >= LIMITS.lowWater) return;
    while (this.outgoing.length && this.channel.bufferedAmount < LIMITS.highWater) {
      const text = this.outgoing.shift()!; this.outgoingBytes -= text.length;
      try { this.channel.send(text); } catch { throw new DomainError('DIRECT_CONNECTION_FAILED'); }
    }
  }
  get open(): boolean { return !this.closed && this.channel?.readyState === 'open' && this.pc.connectionState === 'connected'; }
  get bufferedAmount(): number { return (this.channel?.bufferedAmount ?? 0) + this.outgoingBytes; }
  close(): void { if (this.closed) return; this.closed = true; this.abort.abort(); this.outgoing.length = 0; this.outgoingBytes = 0; this.openingFrames.length = 0; this.openingBytes = 0; this.channel?.close(); this.pc.close(); }
}
