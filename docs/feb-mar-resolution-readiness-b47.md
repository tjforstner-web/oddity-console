# B47 — February–March 2027 resolution executed-check readiness

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification; zero VERIFIED rows until independently
checked). Rating **3.8/5** frozen; frozen grader/scoring unchanged;
**resolved N=0**; cohort 51/60, queue 60 (counts only — no cohort
claim content was inspected or is communicated here); labellers
remain unsecured (owner-blocked). Nothing here locks, resolves,
scores, publishes, deploys, pushes, contacts or spends: **nothing
is resolved and no check is executed early**. This is the
February–March analogue of B44 January
(`docs/january-resolution-readiness-b44.md`), reusing the B27
validator (`docs/resolution-check-packet-b27.md`) unchanged.
Real ledger files were read read-only, counts/dates/id-hashes
only, SHA-256 hashes verified unchanged after the run; no
proposition text appears here or in tool output, and ledger files
are never committed.

## 1. Derivation from the ledger inventory (B40 partition)

Read-only validation at `--as-of 2026-12-28T12:00:00Z` over the
seven prediction-ledger tranche files (5+13+14+14+8+8+7 = 69-record
chain) plus the 5-record resolution ledger, B36 flagged ids
supplied explicitly with `expectedFlaggedCount: 5`. The flagged
set (locked comparator exactly 0.50, no derivation/type) was
cross-checked before use: its three January id-hashes match B44's
published January flagged rows exactly. Supplied partition
reconciles with B40: **74 = 64 documented-scorable + 5
flagged-undocumented-0.50 + 4 refused-undecided seeds + 1
source-ineligible** (owner-excluded 0). Monthly decomposition of
that partition (deadline month, UTC) is where every Feb/Mar
number below comes from:

| Month | Documented | Flagged | Seeds | Source-ineligible | Total |
|---|---|---|---|---|---|
| 2027-01 (B44) | 7 | 3 | 0 | 1 | 11 |
| **2027-02** | **10** | **1** | **1** | **0** | **12** |
| **2027-03** | **11** | **1** | **2** | **0** | **14** |
| 2027-04 / 05 / 06 | 6 / 13 / 17 | 0 | 0 | 0 | 36 |
| 2028-02 | 0 | 0 | 1 | 0 | 1 |

Column sums: documented 7+10+11+6+13+17 = 64; flagged 3+1+1 = 5;
seeds 1+2+1 = 4; source-ineligible 1 (January only — none due in
Feb/Mar). So **Feb+Mar 2027 deadline-due = 26 = 21 documented +
2 flagged + 3 refused-undecided seeds + 0 source-ineligible**.
Gate-countable today: **21** (Feb 10, Mar 11) — reconciles with
B40's Option A monthly row (Jan–Jun 7, 10, 11, 6, 13, 17). Due at
as-of: **0** — every Feb/Mar record is `preview-not-yet-due`,
none resolvable before its deadline.

## 2. Feb+Mar 2027 due list (deadline basis, metadata only)

February by date: 2027-02-01 (3), 02-04 (1), 02-07 (1), 02-08 (2),
02-09 (1), 02-11 (1), 02-15 (2), 02-28 (1). March by date:
2027-03-01 (2), 03-13 (1), 03-14 (2), 03-15 (3), 03-17 (5),
03-31 (1).

| Deadline (UTC) | idHash (SHA-256/12) | Category | Gate N today |
|---|---|---|---|
| 2027-02-01T23:59:00Z | `457071f076fb` | documented-scorable | yes, if check accepted |
| 2027-02-01T23:59:00Z | `a58840d4ba69` | documented-scorable | yes, if check accepted |
| 2027-02-01T23:59:00Z | `e1ae1ef65573` | documented-scorable | yes, if check accepted |
| 2027-02-04T13:00:00Z | `3e2d2bd1da64` | documented-scorable | yes, if check accepted |
| 2027-02-07T23:59:00Z | `b6d4e206d139` | documented-scorable | yes, if check accepted |
| 2027-02-08T05:00:00Z | `5c37333f746e` | documented-scorable | yes, if check accepted |
| 2027-02-08T23:59:00Z | `ab9adb818176` | documented-scorable | yes, if check accepted |
| 2027-02-09T04:30:00Z | `c4213f2bc6e9` | documented-scorable | yes, if check accepted |
| 2027-02-11T23:59:00Z | `8cb9eb5f439e` | documented-scorable | yes, if check accepted |
| 2027-02-15T05:00:00Z | `cffff27b5cf9` | flagged-undocumented-0.50 | no — B37 decision pending |
| 2027-02-15T23:59:00Z | `cb356afec2b9` | documented-scorable | yes, if check accepted |
| 2027-02-28T23:59:59Z | `3696ad59777e` | refused-undecided-seed (checkAt 2027-03-01) | no — B33/B34 decision pending |
| 2027-03-01T23:59:00Z | `78c9eacc9845` | documented-scorable | yes, if check accepted |
| 2027-03-01T23:59:00Z | `fbd428c79d3b` | documented-scorable | yes, if check accepted |
| 2027-03-13T23:00:00Z | `43c2bbc91f24` | documented-scorable | yes, if check accepted |
| 2027-03-14T23:59:00Z | `195ff906c764` | documented-scorable | yes, if check accepted |
| 2027-03-14T23:59:00Z | `1b513572f559` | documented-scorable | yes, if check accepted |
| 2027-03-15T04:00:00Z | `382c543f3976` | documented-scorable | yes, if check accepted |
| 2027-03-15T23:59:00Z | `56cdc566610c` | documented-scorable | yes, if check accepted |
| 2027-03-15T23:59:00Z | `5e28788f8413` | documented-scorable | yes, if check accepted |
| 2027-03-17T23:59:00Z | `67f34700ae3a` | documented-scorable | yes, if check accepted |
| 2027-03-17T23:59:00Z | `bd67d6142dfb` | documented-scorable | yes, if check accepted |
| 2027-03-17T23:59:00Z | `ff646fb8013a` | documented-scorable | yes, if check accepted |
| 2027-03-17T23:59:59Z | `44d6a8a73edd` | refused-undecided-seed (checkAt 2027-03-18) | no — B33/B34 decision pending |
| 2027-03-17T23:59:59Z | `b1d3eb8f3293` | refused-undecided-seed (checkAt 2027-03-18) | no — B33/B34 decision pending |
| 2027-03-31T23:59:00Z | `b131bbb65d5b` | flagged-undocumented-0.50 | no — B37 decision pending |

Source of truth is named per record category exactly as in B44 §2
(imported from the B44 tool so the months cannot drift): the
locked record's own `sourceOfTruth` governs the lookup for
documented/flagged records (presence verified for all 23 Feb/Mar
locked records; text never echoed); seeds use the
resolution-ledger record's own check source. What differs is
what an executed check may earn — only documented binary
acceptances earn gate N today.

## 3. Cumulative gate20 supply by 2027-03-17 / 2027-03-18

Cumulative deadline-due supply (January included — cumulative
means cumulative), all six B40 scenarios. 2027-03-17 is the
gate20 window end (deadline basis); 2027-03-18 is the scheduled
`checkAt` for the two 2027-03-17-deadline seeds. No supplied
record has a 2027-03-18 deadline, so deadline supply by the two
dates is identical in every scenario — reported separately so a
check date is never conflated with a deadline.

| Scenario | Cum. Jan 31 | Cum. Feb 28 | Cum. ≤Mar 17 | Cum. ≤Mar 18 | Void buffer (≤Mar 17) | Earliest 20th due | Gate-countable total |
|---|---|---|---|---|---|---|---|
| **Seeds excl. + flagged excl. (B37 Option A, today)** | **7** | **17** | **28** | **28** | **8** | **2027-03-13** | **64** |
| Seeds excl. + flagged strawman (B37 C, hyp.) | 10 | 21 | 32 | 32 | 12 | 2027-02-15 | 64 |
| Seeds excl. + flagged contemporaneous (B37 B, hyp.) | 10 | 21 | 32 | 32 | 12 | 2027-02-15 | 69 |
| Seeds countable (hyp.) + flagged excl. (A) | 7 | 18 | 31 | 31 | 11 | 2027-03-01 | 68 |
| Seeds countable + flagged strawman (both hyp.) | 10 | 22 | 35 | 35 | 15 | 2027-02-15 | 68 |
| Seeds countable + flagged contemporaneous (both hyp.) | 10 | 22 | 35 | 35 | 15 | 2027-02-15 | 73 |

Every row reconciles with B40 §2 (Option A 28/buffer 8/earliest
2027-03-13; seeds-countable 31/11/2027-03-01; strawman rows
32/12/2027-02-15 with strawman-only 5 earning no gate credit).
Under Option A the arithmetic path is: 7 documented due in
January + 10 in February = 17 by 2027-02-28, so 3 of the 11
documented March records (all 11 due on/before 2027-03-17; the
March flagged record is due 2027-03-31, outside the gate20
window) must resolve binary — the 20th documented deadline is
2027-03-13T23:00:00Z. **Void buffer 8**: up to 8 accepted
void/tie outcomes among the 28 Option A records due in window
can be absorbed and still leave 20 binary resolutions possible;
voids/ties are accounted only and never inflate supply or
resolved N. Supply is deadline arithmetic, not executed
resolutions and not a gate pass: resolved N=0 in every row.
Hypothetical rows change nothing until the owner decisions are
recorded before each record's deadline (§4).

## 4. Decision clocks — B37 first deadline 2027-01-18

- **B37 (flagged-5):** a sidecar decision must be recorded
  strictly before each flagged record's deadline. The first
  flagged deadline overall is **2027-01-18** (January, B44 §4) —
  before either Feb/Mar flagged deadline (2027-02-15T05:00:00Z,
  `cffff27b5cf9`; 2027-03-31T23:59:00Z, `b131bbb65d5b`). The
  Feb 15 flagged record is also the earliest-20th date in the
  strawman/contemporaneous rows, so its B37 decision is the one
  that would move that date. After a deadline passes, only
  exclusion accounting remains for that record. Fail-closed
  exclusion applies meanwhile: the flagged-2 due in Feb/Mar earn
  no gate N under today's accounting (Option A row above).
- **B33/B34 (seeds):** the three Feb/Mar seeds earn no gate N
  and no comparator credit until an owner decision is recorded
  strictly before each seed deadline: 2027-02-28T23:59:59Z
  (`3696ad59777e`, checkAt 2027-03-01) and 2027-03-17T23:59:59Z
  ×2 (`44d6a8a73edd`, `b1d3eb8f3293`, checkAt 2027-03-18). The
  fourth seed (2028-02-29) is outside this window.
- **Source-ineligible:** none due in Feb/Mar; the single such
  record is January's (B44). It never counts, in any scenario.

No owner decision is made or recorded by this milestone.

## 5. Executed-check completeness rules (B27 validator, reused)

`tools/feb-mar-resolution-readiness.js` reuses
`tools/resolution-check-packet.js` (B27) unchanged for documented
+ flagged locked records, then overlays gate-N accounting —
identical refusals to B44 §3: early, incomplete, uncited void/tie,
duplicate, future-dated and selective-exclusion checks are
refused and never counted; the selective-exclusion batch covers
every due locked record supplied (January included), so no due
record can be skipped to inflate a Feb/Mar gate claim. Flagged
acceptances are accounted only until the B37 decision;
seed/source-ineligible checks submitted to this gate path are
refused for gate accounting. Fail-closed inputs: explicit `asOf`
and explicit B36 flagged set (pinned count) required; duplicate
ids, indeterminate classification, backdated snapshots and
records claiming resolved state without a validated executed
check are refused; per-month, combined and supplied partitions,
by-date counts, cumulative monotonicity, scenario decomposition
and signed void buffers must all reconcile before `ok:true`.
Output is counts, dates, categories and 12-char id hashes only —
raw ids embedded in underlying messages are sanitized to idHash
form.

## 6. Tool and tests

```
node tools/feb-mar-resolution-readiness.js readiness <input.json>
  # input: {records, asOf, flaggedIds, expectedFlaggedCount?}
node tools/feb-mar-resolution-readiness.js validate <input.json>
  # input: {records, checks, asOf, flaggedIds,
  #         expectedFlaggedCount?}
```

Exit 0 only when ok (and, for validate, complete — every due
documented/flagged record accounted); 1 refused/incomplete; 2
usage/parse. `tests/b47-feb-mar-resolution-readiness.test.js`
(synthetic fixtures only, mirroring the Jan 11 + Feb 12 + Mar 14
shape and the 2028 seed): per-month/combined partition and due
list with no proposition/source/raw-id echo and nothing
resolvable early; cumulative gate20 scenarios exact (Option A
7/17/28/28, buffer 8, earliest 20th 2027-03-13; seeds-countable
31/11/2027-03-01; strawman 32/12 with no gate credit); B37 clock
2027-01-18 and seed decision deadlines; fail-closed inputs;
documented counts while flagged is accounted-only and
seed/source-ineligible checks are refused for gate; B27
early/incomplete/uncited-void/duplicate/future/selective
refusals inherited; CLI exit codes; this doc's pins.

## 7. Limits and undo

- Readiness is not resolution: it proves no prediction accurate,
  executes no check, secures no labeller, meets no gate and
  moves no rating. Completeness validation cannot prove the
  named source says what the checker claims; that remains a
  human/independent verification step.
- The tool trusts the supplied B36 flagged set and metadata
  classification; run B36/B37 provenance alongside it for a gate
  report. Gate B stays FAIL/BLOCKED (cohort 51/60, queue 60,
  resolved N=0, labellers unsecured).
- Not pushed, not deployed, nothing published; production and
  the frozen grader untouched. Undo: revert the B47 commit /
  delete branch `milestone/b47-feb-mar-readiness`;
  `MILESTONE-REGISTER`, `MORNING_REVIEW` and deploy-prep docs
  were not edited (coordinator integrates).
