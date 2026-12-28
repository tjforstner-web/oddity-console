# B49 — Unified Jan–Jun 2027 resolution operations calendar/readiness

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification; zero VERIFIED rows until independently
checked). Rating **3.8/5** frozen; frozen grader/scoring unchanged;
**resolved N=0**; cohort 51/60, queue 60 (counts only — no cohort
claim content was inspected or is communicated here); labellers
remain unsecured (owner-blocked). Nothing here locks, resolves,
scores, publishes, deploys, pushes, contacts or spends: **nothing
is resolved and no check is executed early**. Readiness/supply
arithmetic is not accuracy, not a gate pass, not learning and not
native intelligence.

This consolidates B44 January
(`docs/january-resolution-readiness-b44.md`), B47 February–March
(`docs/feb-mar-resolution-readiness-b47.md`) and B48 April–June
(`docs/apr-jun-resolution-readiness-b48.md`) into one operations
calendar **by reuse, not re-derivation**: the tool runs all three
builders over the identical supplied set and options, cross-checks
every figure they share, and refuses the whole calendar on any
disagreement, so no fourth accounting exists to drift. Check
validation likewise runs all three validators (each the B27
validator, `docs/resolution-check-packet-b27.md`, plus gate-N
overlay) and refuses on any disagreement. Real ledger files were
read read-only, counts/dates/id-hashes only, SHA-256 hashes
verified unchanged after the run; no proposition, source or
resolution-test text appears here or in tool output, and ledger
files are never committed.

## 1. Unified partition and month table (deadline basis, UTC)

Read-only validation at `--as-of 2026-12-28T12:00:00Z` over the
seven prediction-ledger tranche files (5+13+14+14+8+8+7 = 69-record
chain) plus the 5-record resolution ledger, B36 flagged ids
supplied explicitly with `expectedFlaggedCount: 5` and the
partition pinned via `expectedPartition`. The flagged set's
id-hashes match B44/B47's published flagged rows exactly. Exact
partition: **74 = 64 documented-scorable + 5
flagged-undocumented-0.50 + 4 refused-undecided seeds + 1
source-ineligible** (owner-excluded 0); **eligible 73**; resolved
N=0. Jan–Jun 2027 deadline-due is 73 of the 74 — the one record
outside the window is the 2028-02-29 seed, accounted separately
and never folded into the calendar. Due at as-of: **0** — every
Jan–Jun record is `preview-not-yet-due`, none resolvable before
its deadline.

| Month | Documented | Flagged | Seeds | Source-ineligible | Total due | Gate-countable today |
|---|---|---|---|---|---|---|
| 2027-01 (B44) | 7 | 3 | 0 | 1 | 11 | 7 |
| 2027-02 (B47) | 10 | 1 | 1 | 0 | 12 | 10 |
| 2027-03 (B47) | 11 | 1 | 2 | 0 | 14 | 11 |
| 2027-04 (B48) | 6 | 0 | 0 | 0 | 6 | 6 |
| 2027-05 (B48) | 13 | 0 | 0 | 0 | 13 | 13 |
| 2027-06 (B48) | 17 | 0 | 0 | 0 | 17 | 17 |
| **Jan–Jun** | **64** | **5** | **3** | **1** | **73** | **64** |
| 2028-02 (outside) | 0 | 0 | 1 | 0 | 1 | 0 |

Monthly deadline-due documented under B37 Option A:
**7 / 10 / 11 / 6 / 13 / 17 = 64**; cumulative by month-end
**cumulative 7, 17, 28, 34, 47, 64**. Column sums reconcile with
the supplied partition (documented 64; flagged 3+1+1 = 5; seeds
1+2 in window + 1 in 2028 = 4; source-ineligible 1, January only).
Flagged, seed and source-ineligible records earn no gate N today;
only documented binary acceptances count. Source of truth is
named per record category exactly as in B44 §2 (imported from the
B44 tool): the locked record's own `sourceOfTruth` governs
documented/flagged lookups; seeds and the source-ineligible
record use the resolution-ledger record's own check source; text
is never echoed.

## 2. Gate supply (Option A today; six B40 scenarios carried)

- **gate20 buffer 8**, supply 28 due on/before 2027-03-17,
  **earliest 20th 2027-03-13** (2027-03-13T23:00:00Z): 7 January
  + 10 February = 17 by 2027-02-28, so 3 of March's 11 documented
  records (all due on/before 2027-03-17) must resolve binary.
- **gate50 buffer 14**, Jan–Jun supply 64,
  **earliest 50th 2027-06-03** (2027-06-03T23:59:00Z,
  `c1a5a1729ba5`): 47 documented due by 2027-05-31, so the 50th
  documented deadline is the third June record — the cumulative
  crossing is in June, not May.

Signed void buffers: up to 8 accepted void/tie outcomes among the
28 gate20-window records, and 14 among the 64 Jan–Jun records,
can be absorbed and still leave 20/50 binary resolutions
possible; voids/ties are accounted only and never inflate supply
or resolved N. All six B40 scenarios are carried unchanged from
B47/B48 (strawman rows earn no gate credit for flagged records;
contemporaneous/seed-countable rows are hypothetical until the
owner decisions are recorded before each deadline, §3) and every
scenario's gate20 figures are cross-checked between B47 and B48
before the calendar is emitted. Supply is deadline arithmetic,
not executed resolutions and not a gate pass: resolved N=0 in
every row.

## 3. Decision clocks (all of them, one list)

- **B37 (flagged-5):** a sidecar decision must be recorded
  **strictly before 2027-01-18T15:00:00Z** for the first flagged
  record (`8ee8ea3a0025`), and strictly before each later flagged
  deadline: 2027-01-27T15:00:00Z (`90a0f1f0daa1`),
  2027-01-27T20:00:00Z (`1ae48f65a092`), 2027-02-15T05:00:00Z
  (`cffff27b5cf9`), 2027-03-31T23:59:00Z (`b131bbb65d5b`). After
  a deadline passes, only exclusion accounting remains for that
  record. The decision window is open at the validation as-of.
- **B33/B34 (seeds):** seed deadlines
  **2027-02-28, 2027-03-17 ×2, 2028-02-29** — strictly before
  2027-02-28T23:59:59Z
  (`3696ad59777e`, checkAt 2027-03-01), 2027-03-17T23:59:59Z ×2
  (`44d6a8a73edd`, `b1d3eb8f3293`, checkAt 2027-03-18) and
  2028-02-29T23:59:59Z (`0193c4070741`, checkAt 2028-03-01).
  Until then seeds earn no gate N and no comparator credit.
- **Source-ineligible:** the single such record is January's
  (`c3b3cd2b4d55`, deadline 2027-01-31T23:59:59Z, checkAt
  2027-01-05T17:59:20Z). It has no decision clock: it never
  counts, in any scenario, however complete its check.

No owner decision is made or recorded by this milestone. By
2027-04-01 every B37 and 2027 seed clock has expired or been
decided; Apr–Jun adds 36 documented records whose checks simply
execute as their deadlines pass.

## 4. Deadline vs checkAt; operator workload

Deadline-due supply buckets by deadline month (UTC); execution
follows the existing rules and nothing executes early:
documented/flagged locked checks execute only at/after the locked
deadline (B27 early refusal, even with `earlyResolutionEvidence`);
seed checks execute at their scheduled `checkAt`, after the seed
deadline (2027-03-01, 2027-03-18 ×2, 2028-03-01); the
source-ineligible check executes at its checkAt 2027-01-05 — the
first executed-check date of the year — and is reported but never
countable (B31/B44). A check date never moves a deadline: deadline
supply by 2027-03-17 and by 2027-03-18 is identical (28, Option
A), reported separately in B47 so the two bases are never
conflated. The first gate-countable deadline is 2027-01-06.

Operator workload counts every check falling due (flagged/seed/
source-ineligible checks still execute and are accounted), by
deadline month and date cluster (dates with ≥2 checks due):

| Month | Checks due | Gate-countable | Accounted-only | Deadline dates | Busiest date | Clusters (≥2) |
|---|---|---|---|---|---|---|
| 2027-01 | 11 | 7 | 4 | 8 | 2027-01-31 (3) | 01-27 (2), 01-31 (3) |
| 2027-02 | 12 | 10 | 2 | 8 | 2027-02-01 (3) | 02-01 (3), 02-08 (2), 02-15 (2) |
| 2027-03 | 14 | 11 | 3 | 6 | 2027-03-17 (5) | 03-01 (2), 03-14 (2), 03-15 (3), 03-17 (5) |
| 2027-04 | 6 | 6 | 0 | 5 | 2027-04-29 (2) | 04-29 (2) |
| 2027-05 | 13 | 13 | 0 | 9 | 2027-05-07 (3) | 05-07 (3), 05-13 (2), 05-16 (2) |
| 2027-06 | 17 | 17 | 0 | 9 | 2027-06-30 (7) | 06-02 (2), 06-06 (2), 06-30 (7) |

The two heaviest operator days are 2027-03-17 (5 deadline-due,
including both seed deadlines, whose checks execute 2027-03-18)
and 2027-06-30 (7 documented deadlines). Workload is scheduling
arithmetic from supplied metadata, not a staffing decision.

## 5. Executed-check completeness rules (B27 validator, reused)

`tools/resolution-operations-calendar.js` runs B44/B47/B48
unchanged; each reuses `tools/resolution-check-packet.js` (B27)
for documented + flagged locked records, then overlays gate-N
accounting. Refused = never counted, record stays unresolved-due:

- **Early** — `resolvedAt`/`sourceRetrievedAt` before the locked
  deadline, even with `earlyResolutionEvidence`.
- **Incomplete** — missing source, locator, retrieval time,
  outcome evidence, checker, record-hash binding or rule
  citation.
- **Uncited void/tie** — void/tie without the locked rule cited
  exactly plus condition evidence, or where the locked rule does
  not authorize it; an accepted void/tie is accounted only,
  never gate N.
- **Duplicate** — a second check after an accepted check.
- **Future-dated** — `resolvedAt` after the as-of date.
- **Selective exclusion** — every due documented/flagged record
  across the whole Jan–Jun set must be checked or remain listed
  unresolved-due; skipping one (including a flagged record, whose
  accounting still matters) blocks any gate claim. The batch is
  not per-month, so no month can be cherry-picked.
- **Flagged-5 / seeds excluded from gate N** until the B37 /
  B33/B34 owner decisions; **source-ineligible never counts**.
  Seed/source-ineligible checks submitted to this gate path are
  refused for gate accounting.

Fail-closed inputs: explicit `asOf` and explicit B36 flagged set
(pinned count) required; duplicate ids, indeterminate
classification, backdated snapshots, records claiming resolved
state without a validated executed check, a supplied partition
that does not match an optional pinned `expectedPartition`, and
any disagreement between B44/B47/B48 accountings are refused.
Output is counts, dates, categories and 12-char id hashes only —
raw ids embedded in underlying messages are sanitized to idHash
form.

## 6. Tool and tests

```
node tools/resolution-operations-calendar.js calendar <input.json>
  # input: {records, asOf, flaggedIds, expectedFlaggedCount?,
  #         expectedPartition?}
node tools/resolution-operations-calendar.js validate <input.json>
  # input: {records, checks, asOf, flaggedIds,
  #         expectedFlaggedCount?}
```

Exit 0 only when ok (and, for validate, complete — every due
documented/flagged record accounted); 1 refused/incomplete; 2
usage/parse. `tests/b49-resolution-operations.test.js` (synthetic
fixtures only, mirroring the Jan 11 + Feb 12 + Mar 14 + Apr 6 +
May 13 + Jun 17 shape and the 2028 seed): unified partition
74 = 64 + 5 + 4 + 1 with eligible 73 and resolved N=0; monthly
documented 7/10/11/6/13/17 and cumulative 7/17/28/34/47/64;
gate20 buffer 8 / earliest 2027-03-13 and gate50 buffer 14 /
earliest 2027-06-03; decision clocks and deadline-vs-checkAt
schedule; operator workload clusters; mutations move the calendar
or are refused; fail-closed inputs; documented counts while
flagged/void is accounted-only and seed/source-ineligible checks
are refused for gate; B27 early/incomplete/uncited-void/
duplicate/future/selective-exclusion refusals inherited; CLI exit
codes; this doc's pins.

## 7. Limits and undo

- Readiness is not resolution: it proves no prediction accurate,
  executes no check, secures no labeller, meets no gate and
  moves no rating. Completeness validation cannot prove the
  named source says what the checker claims; that remains a
  human/independent verification step. B45 calibration scoring
  and the B46 January rehearsal remain synthetic-only plumbing
  until real executed checks exist and owner methodology
  approval is recorded.
- The tool trusts the supplied B36 flagged set and metadata
  classification; run B36/B37 provenance alongside it for a gate
  report. Gate B stays FAIL/BLOCKED (cohort 51/60, queue 60,
  resolved N=0, labellers unsecured).
- Not pushed, not deployed, nothing published; production and
  the frozen grader untouched. Undo: revert the B49 commit /
  delete branch `milestone/b49-resolution-operations`;
  `MILESTONE-REGISTER`, `MORNING_REVIEW` and deploy-prep docs
  were not edited (coordinator integrates).
