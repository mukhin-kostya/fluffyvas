# Convergence correction evidence

Date: 2026-11-29. Scope: T075–T081. Synthetic data only; no raw codes, addresses,
identity pins, personal pages or support drawings are recorded here.

## T075–T076: managed code lifetime and disclosure

Four new native-browser regression cases initially failed against the previous package.
After correction all four passed: Leave/Cancel clear both managed code fields, ordinary
idle reads preserve fresh input, simulated popup-clock expiry clears the fields, a canceled
create cannot repopulate them, and native peer Leave clears retained popup input.
The expiry regression advances only the popup wall clock; actual elapsed session expiry
is the separately recorded release observation, not a claim made by this short test.

Terminal exchange transitions invalidate the popup's intent owner. Local Leave/Cancel
clear input/output before awaiting their result; repeated idle status reads do not erase
new typing. Full normal popup pairing and manual recovery also passed after this change.

The consent disclosure now explicitly describes copied addresses/temporary ICE credentials
and the possibility that substituted messages select a different peer. The production
popup test verifies the text before consent. No account or exchange-method restriction
was added. The four new browser cases, native popup pairing, manual recovery and strict
TypeScript passed at this checkpoint. Later correction results follow below.
