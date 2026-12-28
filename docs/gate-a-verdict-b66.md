# B66 — Synthetic Gate A verdict-computation dry run

Status as of **2026-12-28**: **Gate A CONDITIONAL FAIL**.
Branch at `39251db`, suite **1630/1630** integrated and
release-audit PASS with 0 findings as documented for
A135/A136/B65, **21** site pages, **6** A6 duplicate-route
pairs (counts/hashes only — no claim or cohort content was
opened or inspected); evidence legs same-model
IMPLEMENTED-UNVERIFIED; owner legs open — **A6** React
#418/duplicate routes and **A7** ledger anchoring owner
decisions pending, **A8** physical-device UAT not
owner-confirmed, **A59** live browser run blocked on
browser-download approval (0 assertions run),
**remote-confirm UNVERIFIED** (strict checking not
bypassed), **deploy go/no-go** not given (silence is not
go); rating **3.8/5 frozen**; frozen grader unchanged;
production untouched. Best verdict **SYNTHETIC-ONLY**
(gate verdict at best `SYNTHETIC-ALL-LEGS-MET`);
`verified`, `gatePass`, `ratingChange` and
`deployAuthorized` are pinned false. Same-model work is
IMPLEMENTED-UNVERIFIED, not independent verification.
Nothing here publishes, deploys, pushes, contacts or spends.

Tool: `tools/gate-a-verdict-dry-run.js` — pure,
deterministic, offline, synthetic/counts-only. CLI:
`node tools/gate-a-verdict-dry-run.js simulate`
(exit 0 only if all 74 scenarios match their pre-stated
expectations; there is deliberately no file-input mode).

## Why this milestone

B65 rehearsed combining five sealed Gate B evidence
summaries into one verdict. Gate A (Product & Integration)
had no equivalent rehearsal, and its real verdict is the
subtler one: CONDITIONAL FAIL — no product leg hard-failed,
but nothing is independently verified and six owner
decisions are open. That is exactly where a compensatory
average, a missing leg quietly ignored, counts alone
treated as a pass, a weakened bar, or strong audit counts
offsetting an unmade owner decision would corrupt a real
read (or worse, manufacture a deploy go). B66 validates
that combiner now, fail-closed, before any real leg is
sealed.

## What it validates

- **Eleven legs, non-compensatory:** five evidence legs
  (release-audit/suite, front-door identity, offline/SW,
  security/CSP, accessibility/static audits) plus six named
  owner-decision legs (A6, A7, A8, A59, remote-confirm,
  deploy go/no-go). Every leg must independently meet its
  bar. Any leg FAIL ⇒ overall `FAIL/BLOCKED`; no failure
  but any leg BLOCKED ⇒ `CONDITIONAL FAIL` naming every
  blocker; no leg's strength offsets another's failure or
  an unmade owner decision.
- **Sealed counts/hashes-only summaries.** Every field
  allowlisted; content-bearing fields (claim/passage/text/
  route/device/…) refused whole, value never echoed. Each
  leg is hash-sealed; unresealed edits are refused. The
  deploy leg's goHash binds bars + the other ten leg
  hashes, so a post-hoc edit under a stale go fails; the
  remote-confirm leg requires remote and candidate head
  hashes to match (hashes only, values never echoed).
- **Counts alone never pass.** A leg missing its evidence
  hash (or, for owner legs, its decision hash) is BLOCKED,
  however good its counts look — same-model
  IMPLEMENTED-UNVERIFIED audit counts included.
- **Weakened bars refused even resealed:** floors
  suitePassMin ≥ 1630, releaseAuditChecksMin ≥ 20,
  front-door/offline/security/accessibility checks ≥ 4
  each, CSP/accessibility pages ≥ 21, ownerLegsRequired
  ≥ 6; ceilings auditFindingsMax, tokenBeforeIdentityMax,
  precacheMissingMax and unsafeDirectivesMax ≤ 0. Stricter
  bars are allowed (and can block, never silently pass).
- **Selective exclusion fails the leg:** partitions must
  reconcile exactly — tests passed + failed = total;
  checks passed ≤ checks total; CSP pages ≤ pages total;
  approvals recorded ≤ approvals required. Shrinking audit
  scope below a frozen bar blocks the leg instead of
  passing a smaller audit.
- **Recomputed, never trusted:** claimed metrics or a
  claimed verdict disagreeing with recomputation yield
  `FAIL-DISCREPANCY` with both numbers. Claiming
  `PASS`/`VERIFIED`, or `verified`/`gatePass`/
  `ratingChange`/`deployAuthorized: true`, is refused —
  that vocabulary does not exist here.
- **Leg specifics:** a failing test or release-audit
  finding fails despite green counts; a token mention
  before platform identity fails the front door; missing
  precache entries or an unregistered SW fail offline; an
  unsafe CSP directive, a page without CSP or a secret
  finding fails security; unpinned accessibility/static
  findings fail (known-legacy pins are counted separately
  and cannot hide new findings); an owner leg claimed
  approved with unresolved items, zero required approvals,
  a remote-head mismatch or a stale deploy go fails; any
  open owner state blocks with its blocker named.

Hand-verified full-pass fixture (independent recomputation
in the test): legs 11 = 5 evidence + 6 owner; suite
1630 + 0 = 1630 ≥ 1630, release audit 24 ≥ 20 checks,
0 findings, 12 known-legacy pins; front-door, offline,
security and accessibility checks 4/4 each (16/16); CSP
21/21 pages, accessibility over 21 pages, 0 unsafe
directives, 0 precache missing, 0 unpinned findings; each
owner leg 1/1 approvals (6/6 total), 0 unresolved,
decision + evidence hashes present, remote head hash =
candidate head hash, deploy go binding bars + 10 leg
hashes. Overall `SYNTHETIC-ALL-LEGS-MET` — still not a
gate pass or a deploy go:
`verified`/`gatePass`/`ratingChange`/`deployAuthorized`
remain false.

**Real state evaluates `CONDITIONAL FAIL` with no failed
leg and all eleven legs blocked and named:** the five
evidence legs carry documented counts without sealed
evidence hashes supplied to the combiner (counts alone
never pass; same-model IMPLEMENTED-UNVERIFIED), and the
six owner legs are open — A6 (6 duplicate pairs,
pending-owner), A7 (pending-owner), A8 (3 device classes,
not-authorized), A59 (blocked-approval), remote-confirm
(unverified), deploy go/no-go (pending-owner; silence is
not go). Conditional means exactly that shape: nothing
hard-failed, nothing passed, every blocker named.

## Limits — what this is not

- **Synthetic mechanism only.** An all-legs-met synthetic
  record proves combiner arithmetic, not Gate A. Leg
  summaries are caller-asserted counts/hashes; the combiner
  recomputes partitions/bars from them but cannot prove
  the underlying audits ran, a real device was used, or an
  owner actually decided. Owner identity and decision
  authenticity in the fixture remain caller-asserted.
- Unkeyed hashes: a consistent rewrite of bars, legs and
  deploy go together is undetectable inside one record —
  the real owner go naming an exact commit, remote-confirm
  and external anchoring (A7) remain owner decisions and
  are not performed here.
- Bar floors/ceilings are rehearsal bars pinned at
  `39251db` (suite 1630/1630, 21 pages, 6 named owner
  legs), not owner-approved Gate A bars; real bars need
  owner approval before any real read. A growing suite
  stays above the floor; a shrinking one blocks.
- Gate A stays CONDITIONAL FAIL on A6, A7, A8, A59,
  remote-confirm and deploy go/no-go. The 3.8/5 rating,
  frozen grader and production are untouched; synthetic
  results never move them, authorize a deploy or mark
  anything VERIFIED. Gate A integration evidence never
  substitutes for Gate B intelligence/learning evidence.

Undo: revert the B66 commit / delete branch
`milestone/b66-gate-a-verdict`; no other file depends on it.
