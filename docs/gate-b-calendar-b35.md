# B35 — Gate B readiness/calendar (both seed scenarios, exact dates)

> **SUPERSEDED NUMBERS (B40):** the §2 partition/calendar figures
> below are pre-B39 history (67 records, buffers 5/12 and 8/15).
> Current post-B39 accounting (74 records; calendar buffers 12/19
> today, 15/22 hypothetical; comparator-gate Option A buffers
> 8/14) is in `docs/gate-supply-refresh-b40.md`. Definitions and
> the §4 discrepancy analysis below stand; historical tables are
> unchanged.

Status: **IMPLEMENTED-UNVERIFIED** (same-model work; zero VERIFIED
rows until independently checked — same-model agreement is not
independent verification). Rating remains **3.8/5 frozen**; frozen
grader and frozen scoring unchanged. Gate A remains CONDITIONAL
FAIL and Gate B **FAIL/BLOCKED** (cohort 51/60 included, 3 excluded;
queue 60 draft-awaiting-Tyson; labellers unsecured — counts restated
from the coordinator handoff, not recomputed here; no labeller was
contacted). Nothing here locks, resolves, scores, publishes,
deploys or pushes, and no owner decision is made or recorded. This
doc carries ids, dates and counts only — no proposition or claim
content. Real ledger records stay workspace-only.

Tool: `tools/gate-b-calendar.js` (pure Node, read-only,
deterministic, fail-closed). It computes the Jan–Jun 2027 due
calendar from supplied record **metadata only** (id, deadline/dueAt,
lockedAt/gradedAt, checkAt, resolvedAt, status/outcome/resolution,
category/eligibility/scorable flags; for the flagless
prediction-ledger schema, presence/type of comparator/tie/void
fields only). Proposition/claim/subject/evidence text is never read
and never printed. `--as-of <ISO instant>` is required: the snapshot
instant is part of the result.

## 1. Definitions (fixed in code, so prose cannot drift)

- **Monthly due counts bucket by deadline month (UTC)**, never by
  check month. `checkAt` feeds only the separate earliest-Nth-
  *checkable* date, `max(deadline, checkAt)`. The bases are reported
  side by side and never mixed (see §4 for why this matters).
- **gate20 window**: due on/before 2027-03-17 (UTC). Void buffer =
  effective supply in that window − 20. **gate50 window**: due
  Jan–Jun 2027; buffer = effective supply in that window − 50.
  Buffers are signed; a negative buffer is a shortfall.
- **Effective supply excludes known void/tie records** — voids and
  ties never inflate supply or resolved N. Resolved records
  (outcome true/false with `resolvedAt` on/before `asOf`) count
  toward resolved N; unresolved records are supply, not resolutions.
  Locked ≠ resolved ≠ beating-comparator ≠ independent.
- **Earliest Nth due/checkable assumes 0 further voids/ties** among
  the first N effective records; each additional void/tie moves the
  date to the next effective record.
- **Scenario A — seeds excluded/refused (countable today):**
  scorable records only. Refused-undecided seeds, owner-excluded
  and source-ineligible records never count. This is the only
  scenario that exists while the B33/B34 owner decision is
  unrecorded (silence = refusal; recommendation remains EXCLUDE).
- **Scenario B — seeds owner-decided countable (HYPOTHETICAL):**
  scorable plus refused-undecided eligible records whose deadline
  is still after `asOf` (a valid prospective decision must precede
  the deadline, B33/B34; an undecided record at/past its deadline
  drops out of this scenario too). Source-ineligible
  (`brierEligible:false`) and owner-excluded records never count
  under either scenario. Scenario B is an upper bound, not supply,
  until Tyson records a decision.
- **Fail-closed:** malformed records, duplicate ids, unknown or
  conflicting classification flags, impossible dates (2027-02-30),
  bare local times (timezone-dependent), a lock on/after its
  deadline, a lock or resolution dated after `asOf` (backdated
  snapshot), a future-dated `asOf`, conflicting resolution fields,
  or a resolved/void/tie record with no `resolvedAt` all throw.
  No partial calendar is emitted; nothing is countable out of a
  failed run.

## 2. Real-ledger validation (read-only, 2026-12-28)

Run at `--as-of 2026-12-28T05:48:00Z` over the six prediction-ledger
tranche files (5+13+14+14+8+8) plus
`resolution-ledger-2026-12-17/ledger.json`, two ways with identical
output: (a) a metadata-only extract (id/dates/flags/status, built
outside the repo, not committed) and (b) the ledger files directly.
Exact partition, as B34: **67 = 62 scorable + 0 owner-excluded +
1 source-ineligible (UK-warmest-2026) + 4 refused-undecided
(S1/S3/S4, Mission003)**; eligible 66. **Resolved N=0** in both
scenarios; void/tie N=0; overdue unresolved 0.

| Measure | A: seeds excluded/refused | B: seeds countable (hypothetical) |
|---|---|---|
| Monthly due Jan–Jun 2027 (deadline month) | 10, 9, 7, 6, 13, 17 | 10, 10, 9, 6, 13, 17 |
| Cumulative effective supply by month-end | 10, 19, 26, 32, 45, 62 | 10, 20, 29, 35, 48, 65 |
| Due Jan–Jun 2027 | 62 | 65 |
| Due on/before 2027-03-17 | 25 | 28 |
| gate20 void buffer | **5** | **8** |
| gate20 earliest 20th due (0 voids) | **2027-03-13T23:00:00Z** | **2027-02-28T23:59:59Z** |
| gate20 earliest 20th checkable | 2027-03-13T23:00:00Z | 2027-03-01T17:59:20Z |
| gate50 void buffer | **12** | **15** |
| gate50 earliest 50th due (0 voids) | **2027-06-06T23:59:00Z** | **2027-06-02T23:59:00Z** |
| Resolved N | 0/20, 0/50 | 0/20, 0/50 |

Mission003 (due 2028-02-29) is the one refused record outside the
Jan–Jun 2027 window: it adds nothing to either 2027 buffer under
any option. UK-warmest-2026 (due 2027-01-31, check 2027-01-05)
counts under neither scenario. In Scenario A, 5 voids/ties among
the 25 due by 2027-03-17 can be absorbed and still leave 20 in that
window (a 6th pushes the 20th effective record to 2027-03-31); in
Scenario B, 8 among the 28. These are supply statements only:
gate20/gate50 still need executed resolutions beating locked
comparators, and 62/65 locked is not 62/65 independent bets
(correlation caps, B32, still govern gate reporting).

## 3. Reconciliation with B32/B34 — what matches

- Partition 67 = 62 + 1 + 4, eligible 66, Jan–Jun supply 62
  countable now / 65 max, due on/before 2027-03-17 25 / 28, buffers
  **5/12** (A) and **8/15** (B): all match B34 exactly.
- Scenario B gate50 earliest 50th due **2027-06-02** matches B32.
- Scenario A gate20 earliest 20th due **2027-03-13** matches the
  date B32 published — but B32 published it as the seed-inclusive
  figure. It is the scorable-only date (see §4).
- Scenario A gate50 earliest 50th due **2027-06-06** is new: B34
  reported buffers only, so no prior figure is contradicted.

## 4. Discrepancy in B31/B32 prose — reported, not fudged

B35 does **not** reproduce two B32 figures, because they mix bases:

1. **Monthly due.** B32 published Jan 10, **Feb 9, Mar 10**, Apr 6,
   May 13, Jun 17 = 65. On a consistent deadline-month basis the
   seed-inclusive figures are Feb **10**, Mar **9** (S1 is due
   2027-02-28). B32's Feb 9 / Mar 10 is exactly what results from
   bucketing S1 by its 2027-03-01 *check* month while bucketing
   every other record by deadline month. B31's pre-B32 monthly
   (Jan 9, Feb 4, Mar 8) has the same mix. Totals (65/57) and
   buffers were unaffected; the Feb/Mar split was.
2. **gate20 earliest date.** B32 published "cumulative due reaches
   19 by 2027-02-15 and 20 by **2027-03-13**" for the seed-inclusive
   supply. With S1 counted, the 20th due is **2027-02-28** (due
   basis) / **2027-03-01** (checkable basis). 2027-03-13 is the
   20th *scorable-only* due date — i.e. Scenario A's date, quoted
   in a Scenario B paragraph. No basis (due or checkable) makes
   2027-03-13 the seed-inclusive 20th.

Coordinator action suggested (not done here, per milestone scope):
correct the B32 monthly split and gate20-earliest sentence, or
annotate them as superseded by this doc, when integrating. B34's
numbers need no correction.

## 5. Tests

`tests/b35-gate-b-calendar.test.js` (12 tests, synthetic records
only; the 67-record fixture reuses deadline/check dates so the
§2 numbers are locked by test): exact partition and both scenarios'
monthly/buffers/earliest dates; source-ineligible and owner-excluded
never count (even resolved); void/tie never inflate supply or N;
expired undecided seed drops out of Scenario B; classification from
both ledger schemas with conflicts refused; duplicates, malformed/
impossible/bare-local dates refused; backdated/future `asOf` and
lock-on/after-deadline refused; resolution without `resolvedAt`,
conflicting fields and future resolutions refused; input-order
determinism; CLI `--as-of` required and claim text never printed.
Full suite and release audit results are in the milestone report /
commit message, not asserted here ahead of the run.

## 6. Limits and undo

- A calendar is not readiness: it proves no prediction accurate,
  executes no check, secures no labeller, meets no gate and moves
  no rating (3.8/5 frozen, resolved N=0). Gate B stays FAIL/BLOCKED
  on cohort completion, executed resolutions beating comparators,
  and independent labelling — none of which this tool touches.
- The tool trusts supplied metadata classification; it does not
  verify hash chains (that is `tools/ledger-inventory.js`, B31) or
  scoring-field completeness beyond flag derivation (that is
  `tools/seed-scoring-guard.js`, B33/B34). Run all three for a gate
  report; any one alone is insufficient.
- Earliest dates are deadline/checkable arithmetic, not promises
  that checks will execute on those dates (B18 procedure governs).
- Not pushed, not deployed, nothing published. Undo: revert the
  B35 commit / delete branch `milestone/b35-gate-b-calendar`; no
  other file depends on it. `MILESTONE-REGISTER` and
  `MORNING_REVIEW` were not edited (coordinator integrates).
