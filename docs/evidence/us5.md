# US5: bounded recovery and retained identity

Date: 2026-11-28 (client date). Scope: T041–T051.

The existing native channel has one automatic recovery path: retain its completed
handshake, sequence windows, original pins and quiescent committed state, clear unsent
input, invalidate all old challenges and issue a new recovery challenge. Only a fresh
matching response can unlock or renew retention. No hello/summary/snapshot/applied/ready
messages repeat on that channel. The attempt has a single 30-second deadline; unresolved
transactions, valid lock-boundary transaction races, native closure or timeout instead
close that path and offer manual recovery. Actual protocol violations close silently and
require explicit Retry; they do not become automatic recovery attempts.

Replacement uses complete manually exchanged resume-offer/resume-answer codes, the
original native certificates and original selected pins. The owner atomically reserves
its next issued generation before export. A guest's pasted generation stays provisional
until the native DTLS key proof; its accepted watermark advances only then. The owner
imports the recovery answer through the existing pair.acceptReply command. Code creation,
imports, exact repeats and Retry do not renew retention. Existing rolling admission and
pending-exchange idempotency apply. Cancel ends the recovery exchange while retaining
eligible established state; Leave deletes it.

The full handshake compares committed/prepared summaries. Equal committed histories keep
that commit and discard preparation-only work. An owner exactly one revision ahead may
restore only the guest's matching, locally recomputed retained preparation. Guest future
claims, incompatible stamps, unexplained hashes or missing preparation fail closed. A
lost final ACK never rolls back the owner's durable decision. Winning state is persisted
before applied acknowledgments, then both sides prove readiness again. The adapter keeps
at most 32 frames / 512 KiB before its asynchronous opened hook completes, preventing a
peer summary from overtaking the local hello while generation persistence is pending.

Session hydration validates exact fields, membership, role, original certificate/pins,
local counters, snapshot bytes/hash/stamps, recomputed prepared state, deadlines and wall
clock assumptions before output. Unsafe, missing, expired or rolled-back session/key
records are purged. Session/key retention renews atomically only after fresh synchronized
contact, capped by native certificate expiry. Monotonic elapsed time can shorten live
retention; it cannot lengthen it after sleep. Leave also fences queued/partly started
intents so they cannot later write another key or session.

The popup has original-owner/original-guest recovery controls, explicit Retry/Cancel/Leave,
remaining retention and discarded-input guidance. The exact local SessionStatus adds
recoveryRole so the popup need not guess which control is authorized. The overlay remains
locked through recovery and provides fixed next-action guidance plus Retry and Leave.
This metadata is local output only; peer schemas, permissions and endpoints are unchanged.

Executed checkpoint:

- `npm test`: passed — 40 unit, 28 native contract and 8 browser tests.
- Native restart preserved both original fingerprints, restored synthetic committed pixels
  and advanced generation exactly once; the guest remained at its prior authenticated
  generation before owner import/native proof. Old recovery codes did not revive state
  after authenticated Leave.
- Native replacement at prepare, prepared, commit and final-ACK cuts preserved durable
  decisions and discarded only uncommitted work. A deliberately delayed opened hook
  exercised the asynchronous generation-write boundary.
- Missing session/key, expired state, rollback, wrong pin, changed grid, invalid counter
  and corrupt preparation all failed hydration and left both content/key records absent.
  An injected retention-write failure changed neither deadline; successful renewal changed
  both together.
- A conforming prepare crossing a quiescent lock applied no pixels and requested manual
  exchange with DIRECT_CONNECTION_FAILED, not a malformed-peer accusation. An altered ACK
  required explicit Retry; both Retry and recovery-offer generation preserved the deadline.
- Two successive idle heartbeat interruptions recovered in the real popup/overlay without
  increasing any handshake-message count. Drawing/palette stayed locked without proof.
  The complete manual popup flow restored an existing black pixel; its intermittent
  startup race was reproduced, fixed and rechecked in three isolated consecutive runs.
- Strict TypeScript, unused-local/parameter checks, production build audit and diff
  whitespace checks passed.

Native transport tests use the private host-candidate fixture described in us1.md. All
pixels are synthetic and no codes, addresses, certificates or browsing metadata are
included in reports. Expiry fault tests advance an injected clock; actual ten-minute
wall-clock release acceptance, two physical computers, human usability and human network/
permission review remain pending. This checkpoint is the granted-current-page MVP;
automatic tab following, movement and final cross-cutting acceptance remain later work.
