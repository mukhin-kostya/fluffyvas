# Controlled acceptance measurements

Observed: 2026-11-28. Node 26.13.1, Playwright 1.65.1, bundled Chromium
159.0.8154.6, macOS; separate disposable installations on one development machine.
Reproduce with `npm run test:performance` after the functional suites finish. The
performance project uses one worker and does not run beside other browser suites.

These are controlled local measurements, not a two-physical-computer/network or
first-time-user observation. T070's missing human observations remain explicitly
pending while this independent automated work proceeds, as the final-task checkpoint
allows. Production discovery is not replaced or configured through any product setting;
only the separately built private package substitutes native host-only ICE.

| Criterion | Method and observed checkpoint |
| --- | --- |
| SC-002 | 100 actual core drawing attempts: 20 absent, 20 following invalid manual input, 20 during synchronization, 20 disconnected, 10 expired, 10 ended. All rejected. Core-entry testing deliberately bypasses UI hiding to check readiness itself; runtime/lease authorization has separate functional coverage. |
| SC-003 | 2,000 accepted cells, 20 batches of 50 cells per actor, disjoint cell sets, batch starts at least 500 ms apart (up to 100 changed cells/second/actor). Both actors run concurrently. Native channels plus private bounded FIFO delay of 45 ms each way; sampled native nominated-pair RTT maximum 1.00 ms, configured total envelope <=100 ms, no induced loss. Final clean-install run: p95 447 ms, maximum 450 ms. |
| SC-004 | 100 simultaneous same-cell conflict trials under the same delay. Both actual rendered 64×64 RGBA bitmaps match, after both visible revisions advance twice; maximum 476 ms after accepted input stops. No winner order is assumed. |
| SC-005 | 20 actual native tab selections plus 10 supported-page reloads. Maximum usable-view delay 55 ms after ready destination/selection; one original hello, identical retained bitmap after every trial. |
| SC-006 | Functional placement acceptance performs all four edges, out-of-viewport release, zoom, keyboard, compact viewport and 20 actual scrolls on a transformed root. Maximum scroll displacement 0 displayed pixels. Movement/color selection does not paint; see us4.md and placement.spec.ts. |
| SC-007 | Deterministic proof test issues at t=0, receives at t=4 seconds, and expires/locks at t=5. Known-loss trials reject core input immediately; functional browser tests hold pongs past expiry, hide the canvas and disable palette controls. Work-attempt tests enforce the 30-second deadline and stale/canceled ownership. No wall-clock shortcut is used to claim the exact proof boundary. |
| SC-008 | 10 injected known-loss interruptions on an intact native channel plus 10 complete coordinator restart/manual replacement exchanges, each new manual trial on fresh installations to preserve admission limits. Maximum observed recovery 274 ms. Original pins and confirmed revision/hash/watermarks match before accepting Connected. No extra handshake in the same-channel trials; one new authenticated generation per replacement. |

SC-003 uses a private probe on the **actual bound overlay** to call its real local
RuntimeClient, worker authorization, durable actor reservation, native peer protocol,
view publication and renderer. Accepted input is measured from the correlated durable
admission result, not from the start of an unsent mouse gesture. The remote observer
checks actual confirmed canvas pixels on animation frames. A conservative additional
16 ms covers one input-coalescing/render frame. Each batch's latency is weighted by its
50 cells for the 2,000-cell percentile. Native pointer/coalescing/preview behavior is
independently exercised in drawing.spec.ts; this controlled workload does not pretend
to measure physical hand motion or external monitor presentation.

Conflict trials wait for both visible revisions, compare bitmap hashes internally and
assert the two-second maximum. Reports expose aggregate timings only, never pixel
arrays, connection codes, addresses or identity pins. The injected delay queue is
bounded to 32 frames/512 KiB and preserves numbered order. The production package audit
rejects the instrumentation and contains no delay/test switch.

A private rejection probe initially failed to recognize fixed validation errors. The
probe was corrected; the product already rejected the input. The final clean-install
run passed all four measurement tests, including all 100 refusal and 20 recovery trials.
Functional regression results are in validation.md.

## Independent Linux CI checkpoint

[GitHub run 46190238897](https://github.com/mukhin-kostya/fluffyvas/actions/runs/46190238897)
passed the same four isolated tests on Ubuntu 24.04 after all functional suites:

| Measurement | Observed Linux result |
| --- | --- |
| Locked input | 100/100 rejected |
| Accepted changes | 2,000 cells; p95 427 ms; maximum 429 ms |
| Transport envelope | Sampled native RTT maximum 2.00 ms plus configured 90 ms round trip |
| Simultaneous conflicts | 100 trials; maximum convergence 450 ms |
| View return | 20 selections + 10 reloads; maximum 112 ms; one original handshake |
| Recovery | 10 same-channel + 10 manual replacement; maximum 296 ms |

The functional Linux placement suite also observed 0 px drift across 20 scrolls.
These are a second controlled implementation/toolchain checkpoint; physical-network
and human acceptance remain pending as stated above.
