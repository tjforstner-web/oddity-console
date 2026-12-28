# B40 — Comparator-gate supply + Gate B calendar refresh after B39

Status: **IMPLEMENTED-UNVERIFIED** (same-model work; zero VERIFIED
rows until independently checked — same-model agreement is not
independent verification). Rating remains **3.8/5 frozen**; frozen
grader and frozen scoring unchanged. Gate B remains **FAIL/BLOCKED**
(cohort 51/60, queue 60, executed resolutions beating comparators,
and independent labelling are untouched by this milestone).
Nothing here locks, resolves, scores, publishes, deploys or pushes,
no sidecar is built, and **no owner decision is made or recorded** —
the B33/B34 seed decision and the B37 comparator decision
remain Tyson's; recommended options are not decided. This doc carries
dates and counts only, no proposition or claim content; real ledger
records stay workspace-only and hash-bound records are never edited.

B39 locked 7 additional Jan–Mar 2027 predictions (combined
69-record prediction-ledger chain), restoring the gate20 void
buffer B38 found thin under B37 Option A. This milestone refreshes
the current-facing supply/calendar accounting in
`tools/comparator-gate-supply.js` (B38) and
`tools/gate-b-calendar.js` (B35) to the post-B39 state, annotates
the superseded B35/B38 numbers in their docs (history preserved,
not rewritten), and hardens both tools to fail closed on
inconsistent partition/scenario arithmetic. Definitions are
unchanged from B35/B38: monthly due buckets by deadline month
(UTC); gate20 window due on/before 2027-03-17; gate50 window
Jan–Jun 2027; signed void buffers; earliest-Nth dates assume 0
further voids/ties; voids/ties never inflate effective supply or
resolved N; locked is not resolved, resolved is not
beating-comparator, and neither is independent.

## 1. Current partition (post-B39, read-only validation 2026-12-28)

Run at `--as-of 2026-12-28T06:30:00Z --expect-flagged 5` over the
seven prediction-ledger tranche files (5+13+14+14+8+8+7 = 69-record
chain) plus the 5-record resolution ledger, B36 flagged ids
supplied explicitly, ledger files opened read-only (counts/dates
only extracted). Refined partition:
**74 = 64 documented scorable + 5 flagged-undocumented-0.50 +
4 refused-undecided seeds + 1 source-ineligible** (owner-excluded
0); scorable 69; **eligible 73**; **resolved N=0** under every
scenario; void/tie N=0. 73 eligible locked is not 73 resolved and
not 73 independent bets (correlation caps still govern gate
reporting).

## 2. Comparator-gate supply — all six scenarios (current)

| Scenario | Monthly due Jan–Jun | Eff. Jan–Jun | Eff. ≤2027-03-17 | gate20 buffer / earliest 20th due | gate50 buffer / earliest 50th due | Gate-countable total |
|---|---|---|---|---|---|---|
| **Seeds excl. + flagged excl. (B37 A, today)** | **7, 10, 11, 6, 13, 17** | **64** | **28** | **8 / 2027-03-13** | **14 / 2027-06-03** | **64** |
| Seeds excl. + flagged strawman (B37 C, hyp.) | 10, 11, 12, 6, 13, 17 | 69 | 32 | 12 / 2027-02-15 | 19 / 2027-05-16 | 64 |
| Seeds excl. + flagged contemporaneous (B37 B, hyp.) | 10, 11, 12, 6, 13, 17 | 69 | 32 | 12 / 2027-02-15 | 19 / 2027-05-16 | 69 |
| Seeds countable (hyp.) + flagged excl. (A) | 7, 11, 13, 6, 13, 17 | 67 | 31 | 11 / 2027-03-01 | 17 / 2027-05-31 | 68 |
| Seeds countable + flagged strawman (both hyp.) | 10, 12, 14, 6, 13, 17 | 72 | 35 | 15 / 2027-02-15 | 22 / 2027-05-13 | 68 |
| Seeds countable + flagged contemporaneous (both hyp.) | 10, 12, 14, 6, 13, 17 | 72 | 35 | 15 / 2027-02-15 | 22 / 2027-05-13 | 73 |

Under the recommended fail-closed accounting (Option A; Option E
accounts identically while the B37 decision is unrecorded):
effective supply 64 Jan–Jun, cumulative 7, 17, 28, 34, 47, 64;
28 effective due on/before 2027-03-17; gate20 void buffer **8**
(up from B38's 1), earliest possible 20th due **2027-03-13**;
gate50 void buffer **14** (up from 7), earliest possible 50th due
**2027-06-03**. Up to 8 voids/ties among the 28 gate20-window
records, and 14 among the 64 Jan–Jun records, can be absorbed and
still leave 20/50 in window. Strawman rows are
strawman-inclusive arithmetic only — their gate-countable totals
(64/68) earn no comparator-gate credit for the flagged records.
Contemporaneous rows match strawman arithmetic; only credit
differs, and only with genuinely contemporaneous evidence plus a
validating B37 sidecar per record, decided before each deadline
(first flagged deadline 2027-01-18). Seed-countable rows remain
hypothetical until Tyson records the B33/B34 decision before each
seed deadline. Resolved N=0 in every row: supply is not a gate
pass.

## 3. Gate B calendar — both seed scenarios (current)

| Measure | A: seeds excluded/refused (today) | B: seeds countable (hypothetical) |
|---|---|---|
| Monthly due Jan–Jun 2027 (deadline month) | 10, 11, 12, 6, 13, 17 | 10, 12, 14, 6, 13, 17 |
| Cumulative effective supply by month-end | 10, 21, 33, 39, 52, 69 | 10, 22, 36, 42, 55, 72 |
| Due Jan–Jun 2027 | 69 | 72 |
| Due on/before 2027-03-17 | 32 | 35 |
| gate20 void buffer | **12** | **15** |
| gate20 earliest 20th due (0 voids) | **2027-02-15** | **2027-02-15** |
| gate50 void buffer | **19** | **22** |
| gate50 earliest 50th due (0 voids) | **2027-05-16** | **2027-05-13** |
| Resolved N | 0/20, 0/50 | 0/20, 0/50 |

The calendar tool does not apply the B37 flagged exclusion, so
its buffers (12/19 today) are **not** comparator-gate buffers;
§2's Option A row (8/14) is the current gate-facing accounting
while the B37 decision is unrecorded. Cross-tool reconciliation:
the strawman rows in §2 reproduce this calendar's seed scenarios
exactly (monthly, supply, buffers, earliest dates), and the tool
refuses to emit a report if that reconciliation breaks.

## 4. Superseded numbers (annotated, not rewritten)

- B35 (`docs/gate-b-calendar-b35.md` §2): partition 67, monthly
  10/9/7/6/13/17, buffers 5/12 (A) and 8/15 (B) — pre-B39,
  superseded by §3 above. B35's definitions and its §4
  discrepancy analysis stand.
- B38 (`docs/comparator-gate-supply-b38.md` §2–3): partition 67,
  Option A supply 57, buffers 1/7, earliest 2027-03-15 /
  2027-06-23 — pre-B39, superseded by §2 above. That thin gate20
  buffer of 1 is what B39's 7 locks addressed (1 → 8).
- Both docs now carry a SUPERSEDED banner pointing here; their
  historical tables are unchanged.

## 5. Fail-closed arithmetic hardening (B40 code change)

Both tools now validate their own arithmetic before emitting any
report and refuse (throw / exit 1, no partial calendar) on
inconsistency: partition components sum to total and eligible
reconciles; refined partition (documented + flagged = scorable)
reconciles; monthly due sums to Jan–Jun total; monthly/cumulative
effective supply reconcile; effective never exceeds due in any
month (voids/ties cannot inflate supply); void/tie exclusion
count reconciles in- and outside-window; gate buffers equal
supply − target with matching shortfall/remaining/resolved-target
fields; resolved N never exceeds effective supply or the
gate-countable total; scenario decompositions sum to countable
total with flagged/seeds counted+not-counted reconciling against
the partition and strawman-only = countable − gate-countable.
The invariant checkers (`assertPartitionArithmetic`,
`assertScenarioArithmetic`, `assertSupplyArithmetic`) are exported
so tests prove the refusal paths directly. No definition,
scenario, or classification behaviour changed.

## 6. Tests

`tests/b40-gate-supply-refresh.test.js` (9 tests, synthetic
records only; the 74-record fixture reuses deadline/check dates
so §1–§3 numbers are locked by test): post-B39 partition in both
tools; calendar A/B exact monthly/cumulative/buffers/earliest;
Option A current-facing row; all six supply scenarios exact;
cross-tool strawman↔calendar reconciliation with credit split;
void never inflating supply/N with locked ≠ resolved; fail-closed
arithmetic refusals (partition, buffer, monthly, decomposition,
refined partition); superseded-banner and current-number doc
checks; determinism and non-mutation. B35/B38 test files are
unchanged and still lock their historical fixtures. Full suite
results are in the milestone report / commit message, not asserted
here ahead of the run.

## 7. Limits and undo

- A supply calendar is not readiness: it proves no prediction
  accurate, executes no check, secures no labeller, meets no gate
  and moves no rating (3.8/5 frozen, resolved N=0). Gate B stays
  FAIL/BLOCKED on cohort completion, executed resolutions beating
  documented comparators, and independent labelling.
- The tools trust supplied metadata classification and the
  supplied B36 flagged set; run provenance (B36), sidecar (B37,
  once a decision exists) and these tools together for a gate
  report.
- Earliest dates are deadline arithmetic assuming 0 further
  voids/ties, not promises that checks will execute then.
- Not pushed, not deployed, nothing published. Undo: revert the
  B40 commit / delete branch `milestone/b40-gate-supply-refresh`;
  the only dependents are the B35/B38 tools' own invariant
  checkers. `MILESTONE-REGISTER`, `MORNING_REVIEW` and deploy-prep
  docs were not edited (coordinator integrates).
