import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NativeRtc } from '../../src/offscreen/rtc-adapter.js';
import type { PeerMessage, SessionKey } from '../../src/protocol/model.js';
import { validatePeerMessage } from '../../src/protocol/peer-validation.js';
import { frame } from '../fixtures/protocol.js';
function transport() {
  const sent: string[] = [];
  const channel = { label: 'fluffyvas-canvas-v1', ordered: true, maxPacketLifeTime: null, maxRetransmits: null,
    negotiated: false, readyState: 'open', bufferedAmount: 65536, bufferedAmountLowThreshold: 0,
    onbufferedamountlow: null as null | (() => void), close() {}, send(text: string) { sent.push(text); } };
  const pc = { createDataChannel: () => channel, close() {}, connectionState: 'connected' };
  const rtc = new NativeRtc('owner', {} as SessionKey, {
    async opened() {}, frame() {}, lost() {}, failed() {}, violation() {},
  }, undefined, () => pc as unknown as RTCPeerConnection);
  const message = (messageNo: number): PeerMessage => validatePeerMessage({ ...frame('ping'), messageNo });
  return { rtc, channel, sent, message };
}
test('native outgoing pressure preserves numbered frame order in a bounded queue and drains below low water', () => {
  const { rtc, channel, sent, message } = transport();
  try {
    rtc.send(message(1)); rtc.send(message(2)); assert.equal(sent.length, 0);
    channel.bufferedAmount = 16384; channel.onbufferedamountlow?.(); assert.equal(sent.length, 0);
    channel.bufferedAmount = 16383; channel.onbufferedamountlow?.();
    assert.deepEqual(sent.map(text => JSON.parse(text).messageNo), [1, 2]);
    assert.equal(rtc.bufferedAmount, 16383);
    channel.bufferedAmount = 65536;
    for (let n = 3; n < 35; n++) rtc.send(message(n));
    assert.throws(() => rtc.send(message(35)), { code: 'BUSY' });
    rtc.close(); assert.equal(rtc.bufferedAmount, 65536); // Native bytes only; retained application queue was cleared.
  } finally { rtc.close(); }
});
