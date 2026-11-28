# US2: convergent drawing and local palette

Date: 2026-11-28 (client date). Scope: T031–T040.

Implemented the fixed-owner stop-and-wait transaction, durable local operation-counter
reservation, actor attribution, recomputed preparation/commit state, retained operation
stamps and exact acknowledgment correlation. The same queue orders local-owner and guest
work. At most one revision is prepared and each actor has one sent proposal. Local input
is bounded to 512 cells, coalesced in batches of 128, admitted at 256 changes/s with a
512-cell burst. Native send pressure pauses new work at 64 KiB and resumes below 16 KiB;
already numbered control frames use a bounded ordered queue. Unsent gestures are cleared
on loss; there is no offline replay.

The real preferences.commit route stores the local palette selection. Only current bound
local controls with fresh peer proof may change color; shells are position-only and the
coordinator cannot write preferences. Canvas input uses trusted primary pointer events,
64×64 coordinate conversion and interpolated lines. Leaving the drawing bounds ends the
stroke. Confirmed pixels and the translucent pending layer are separate canvases. The
owner confirms only after its final matching acknowledgment; the follower confirms after
persisting the expected owner decision. A later correlated state read clears the preview.

Executed validation:

- Strict TypeScript and unused-local/parameter checks passed.
- 36 unit tests passed. New cases cover actor forgery, altered operation retries,
  same-cell ordering, every durable-write cut, simultaneous receipt order, final-ACK
  loss and bounded outgoing buffer behavior. A stored commit is never rolled back
  because its acknowledgment was lost.
- 19 native contract tests passed. New checks cover both actors, all four transaction wire cuts, every
  transaction correlation boundary, repeated numbered frames, fresh-number retained
  operation repeats, below-watermark rejection and high/low outgoing admission.
- 6 browser acceptance tests passed. Drawing acceptance uses real mouse input, both actual bound canvas frames, all eight
  palette colors through worker-owned storage, persisted Purple after iframe reload,
  continuous 64-cell interpolation, pointer-boundary release and no solo input.
  Holding the final native ACK leaves the owner's confirmed pixel white and its preview
  pending while the follower has committed black; releasing it confirms and removes
  the preview. No JavaScript synthetic click bypass is used for product controls.

The native test package asserts production discovery configuration, then uses loopback
host candidates, native certificates, DTLS and IndexedDB. Fault controls are included only
in that private package. The production package has no harness, test switch or endpoint.
The browser fixture uses actual window geometry, avoiding emulated viewport coordinates
that caused incorrect native iframe hit testing. This changes testing only.

These observations establish the current-page drawing increment. They do not claim
manual recovery, tab following, movement, performance-envelope acceptance, real Cloudflare
connectivity, two physical computers or human usability/security approval. Those remain
separate tasks. All test pixels are synthetic; no connection codes or addresses are logged.
