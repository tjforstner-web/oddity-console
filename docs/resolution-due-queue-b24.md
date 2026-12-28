# B24 — Executable prediction-resolution due-queue

Status: **58 eligible locked predictions, resolved N=0; cohort
45/60 (counts only)**. Rating remains **3.8/5**. Nothing here
resolves, scores a new outcome, publishes, deploys, or changes
frozen scoring. Same-model work is unverified until independently
checked.

> **Correction (2026-12-28, A70):** B31
> (`docs/ledger-inventory-b31.md`) corrected the "58 eligible"
> composition (UK-warmest-2026 `brierEligible:false`; eligible
> `Mission003` due 2028 omitted). Jan–Jun 2027 eligible supply is
> **57, not 58**, so the gate50 void buffer across the full set is
> **7, not 8** (4 within the 54 files, unchanged), earliest 50th
> **2027-06-23**, and gate20's earliest 20th (2027-03-18) allows
> **0 voids** among the first 20. Historical text below is
> unchanged — rely on the B31 numbers today.

## What was built

`site/assets/resolution-due-queue.js` — a pure, deterministic
module (`ApexResolutionDueQueue.resolutionDueQueue(records,
resolutions, {asOf, now?, floorDate?, knownThrough?,
preregisteredExclusions?})`). It never resolves anything itself:
a deadline passing changes only the due listing, never an
outcome, and inputs are not mutated. Classification of a supplied
resolution as valid binary / void / tie / excluded, or as a
refused attempt that stays unresolved, is delegated to the
existing `prediction-ledger.js` `scoreResolved` rules (executed
check, locked-record hash binding, locked void/tie rule cited
exactly with condition evidence, no post-hoc voids) — B24 adds
queue accounting, it does not re-invent resolution validity.

Every record is accounted for exactly once: resolved, voided,
tied, excluded, or unresolved. Unresolved records split into:

- **due** — deadline at/before the effective as-of (always
  listed; blocks gate20/gate50 readiness);
- **overdue** — the subset of due with deadline before the
  as-of UTC day; **dueToday** — the rest of due;
- **upcoming** — deadline after the effective as-of.

Lists are sorted by deadline, then id, so the same inputs always
produce the same queue. Refused resolution attempts (for example
a post-hoc void or a resolution without an executed check) are
listed in `invalidResolutions` with the refusal reason and the
record stays in due/upcoming — it is never dropped. Resolutions
for unknown ids are reported as orphans and never counted. A
ledger that fails `verifyLedger` scores and resolves nothing.

## Backdated as-of refusal

An explicit `asOf` is required; there is no implicit today. A
date-only as-of means the end of that UTC day. The effective
date is never earlier than the latest `lockedAt`, the latest
resolution `resolvedAt`, or a caller-supplied `now` / `floorDate`
/ `knownThrough`. A requested as-of earlier than that floor is
refused (`ok:false`, `refusedBackdatedAsOf:true`) and the queue
is still computed at the floor date, so a backdated report
cannot hide due records. Production callers must pass `now`
(their real clock); without it the floor still covers everything
the inputs themselves prove, but a caller who withholds both a
clock and the resolutions could still ask about a past date —
that residual is a caller-discipline limit, disclosed here.

## Gate arithmetic (honest counts)

- Locked is not resolved: gate N is valid binary resolutions
  only. Voided, tied and excluded records never inflate N.
- Each gate reports target, locked, resolved N, void/tie and
  excluded counts, unresolved, due-unresolved, shortfall,
  maximum possible resolved from current locks
  (resolved + unresolved), whether the target is still reachable
  from current locks, and the remaining void buffer
  (maximum possible − target).
- `ready` is queue arithmetic plus clean accounting only
  (resolved ≥ target, due-unresolved = 0, ledger verified, no
  orphans, no backdating refusal). `readyForGateClaim`
  additionally requires beating the locked comparators.
  Calibration, replication, labelling and owner acceptance are
  separate evidence gates; this module awards no rating.

## Correlation / cluster counts

If records carry `correlationCluster`, `cluster`, `clusterId` or
`correlationGroup`, the report counts records per cluster, the
largest cluster and its share of locked, and clustered vs
unclustered records. Subject counts are reported separately and
are not clusters. The real ledger records below carry no cluster
field, so cluster counts are absent there — the documented
macro/sports correlation caveats in the B18/B20/B22/B23 docs
still govern interpretation; 58 locked is not 58 independent
bets.

## Validation against the real workspace ledgers (read-only)

Run 2026-12-27 against the five workspace-only ledger files in
`~/workspace/oddity-intelligence/` (`prediction-ledger-2026-12-26.json`
5 records, `prediction-ledger-b16-2026-12-27.json` 13,
`prediction-ledger-b20-2026-12-27.json` 14,
`prediction-ledger-b22-2026-12-27.json` 14,
`prediction-ledger-b23-2026-12-27.json` 8). Records stay
workspace-only and are not committed; only counts and dates are
reported here. Cohort claim content was not inspected.

- Combined: **54 records, `verifyLedger` ok, no errors/warnings**.
  These 54 are part of the **58 eligible locked** total; the
  other 4 prior eligible predictions are not in these files.
- As-of **2026-12-27**: **resolved N=0, due 0, overdue 0,
  upcoming 54**, accounted 54/54, no invalid or orphan
  resolutions (none supplied — nothing has been resolved).
- Next due in the validated files: **2027-01-06T12:00:00.000Z**
  (`pred-20261227-euro-dec-inflation-le36`). Across all 58
  eligible, the earliest check date in the repo docs is
  **2027-01-05** (one of the 4 prior eligible), so the next due
  date overall is 2027-01-05.
- Upcoming by deadline month (validated 54): 2027-01: 9,
  2027-02: 4, 2027-03: 5, 2027-04: 6, 2027-05: 13, 2027-06: 17.
  Cumulative due if no check is executed: 9 by end of Jan 2027,
  13 by end of Feb, 18 by end of Mar, 24 by end of Apr, 37 by
  end of May, 54 by end of Jun 2027.
- Subjects (validated 54, not clusters): sports 13, money 10,
  culture 7, politics 7, technology 6, science 4, health 3,
  business 2, economy 2. No cluster field present on any record.
- Gate arithmetic on the validated 54 at 2026-12-27: gate20
  resolved 0/20, shortfall 20, maximum possible 54, void buffer
  34, not ready; gate50 resolved 0/50, shortfall 50, maximum
  possible 54, void buffer 4 within these files (8 across all
  58 eligible), not ready. 58 locked is not 58 resolved.

## Limits

- Mechanism only: a correct due-queue proves no prediction was
  accurate, no resolution check was honestly executed, and no
  gate is met. Resolved N remains 0.
- Resolution validity inherits `scoreResolved` and the
  unanchored hash chain (owner anchoring decision A7 pending);
  operator self-attestation limits from the B18 packet apply.
- The 4 prior eligible predictions were not in the validated
  files, so their queue state is taken from repo docs, not
  recomputed here.
- Loaded on the intelligence page after `prediction-ledger.js`
  (pure module, no UI change) and precached in the offline shell
  (`CACHE_VERSION` bumped to `b24-v1`); not deployed, nothing
  published. Headless browser verification was not run in B24;
  the full node suite is the tested scope.
  Undo: revert the B24 commit / delete branch
  `milestone/b24-resolution-due`; no other file depends on it.
