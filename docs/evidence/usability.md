# Accessibility and human usability status

Observed automated checks: 2026-11-28, `tests/e2e/accessibility.spec.ts`.

Both native-browser tests passed. Consent, Create, Copy, Cancel, site-access request,
invalid-message submission, all eight named palette colors, movement, Retry and Leave
are keyboard operable. The native accessibility tree exposes all four named shell
edge handles; focusing a handle and pressing an arrow moves the overlay. Connected,
locked, invalid-input and next-action guidance are textual. Copy is tested with a
method trap and never touches the system clipboard. Small-viewport keyboard controls
and permission rejection/revocation are covered by the placement/site-access suites.

SC-012 has automated evidence for non-drawing controls. This is not a screen-reader
user study or proof of universal assistive-technology compatibility.

SC-001 and SC-011 remain **pending**. No ten first-time user pairs or ten usability
participants were observed. Scripted pairing speed and assertions on status text cannot
establish that nine of ten people complete a first pixel within two minutes or correctly
interpret waiting/recovery without help. T070 remains unchecked for that reason.

For the human observation, use the production package on a reachable direct path;
give first-time users only the in-extension guidance. Record anonymous completion times,
whether both handoffs and first pixel succeed, and which next action each participant
chooses in Connected/waiting/recovery. Record aggregate outcomes only, never codes,
addresses, screenshots of personal pages or actual support drawings.
