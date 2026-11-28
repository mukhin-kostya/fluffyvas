# US4: local movement, fixed placement and compact controls

Date: 2026-11-28 (client date). Scope: T061–T067.

The retained manual-popover shell has four visible outer edge handles in its closed
shadow root. Trusted primary-pointer gestures capture to the chosen handle, move in
viewport coordinates and persist a normalized local position only on completion.
Release/cancel/lost capture, blur, resize or view retirement ends the gesture. Cancelled
movement restores its prior position. Keyboard arrow keys on the named handles and four
named movement buttons inside the authorized frame use the same worker-owned
preferences.commit route. Movement remains available with a valid local lease when peer
drawing/color controls are locked. No peer or offscreen preference route was added.

Six-pixel handle space surrounds the 280×432 frame; the full shell is 292×444. The drawing
area remains 256×256 CSS pixels over the same 64×64 canvas. Geometry clamps to the viewport
and preserves normalized preferences on collapsed axes. On resize/zoom the frame switches
to compact status/Leave/open controls if the full view cannot fit. The compact keyboard
action invokes the local native popup, with a fixed toolbar instruction if unavailable.
Returning to enough space restores the latest ready canvas. Movement/open controls also
wait for current state hydration, independently of peer readiness.

During a local edge gesture only the retained drawing iframe temporarily has pointer
events disabled. This keeps the first pending capture move in the shell rather than
routing it into the cross-origin frame; it restores on every end/dispose path. No other
page element is modified, and no full-page blocking backdrop or page message bridge is
introduced. All shell styles are bundled as static text at build time and inserted only
in the retained shadow root; there is no runtime stylesheet fetch.

Executed validation:

- Full `npm test` checkpoint passed: 47 Node unit/integration, 28 native contract and 17
  browser tests. After the final hydration guard, all four placement browser cases passed
  again; the compact keyboard action also passed its targeted check.
- Unit geometry cases cover clamped saved inputs, zero/small/changed viewports, finite
  placement and preserved preferences on collapsed axes. Existing sender/provenance tests
  still reject peer/offscreen color writes and shell color/both commands.
- Actual mouse drags on top/right/bottom/left moved only the local shell. Releasing beyond
  the viewport clamped it safely, produced no click-through and changed no pixels.
  The partner's local preferences remained unchanged.
- Across 20 actual scroll changes with a transformed page root, maximum observed fixed
  displacement was 0 CSS pixels, satisfying this SC-006 scroll observation.
- Native browser zoom to 4× clamped the shell inside the viewport and exposed compact
  controls; returning to 1× restored drawing. Compact keyboard action reached either a
  native popup or the specified fixed toolbar fallback. Zoom changed no preferences.
- Keyboard movement persisted across a newly authorized tab. After Leave, movement still
  worked while Red remained disabled. Retiring a view during an unfinished drag discarded
  that movement; returning mounted a new authorized shell at the saved position.
- Strict TypeScript/unused-symbol checks, production package audit and diff whitespace
  checks passed. A synthetic blank connected widget was captured and visually inspected;
  no real pixels, codes, addresses or certificate data were recorded.

The native loopback and permission fixture boundaries from us1.md still apply. This
completes the five implemented stories. Cross-cutting hostile-peer/privacy/network/
accessibility/performance/CI acceptance and actual human/two-computer release observations
remain separate tasks; a passing movement checkpoint does not replace them.
