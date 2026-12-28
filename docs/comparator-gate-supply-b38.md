# B38 — Comparator-gate-countable supply under B37 Option A

> **SUPERSEDED NUMBERS (B40):** the §2–3 supply figures below are
> pre-B39 history (67 records; Option A supply 57, buffers 1/7).
> B39's 7 Jan–Mar locks restored the buffers; current post-B39
> accounting (74 records; Option A supply 64, buffers 8/14,
> earliest 20th 2027-03-13, earliest 50th 2027-06-03) is in
> `docs/gate-supply-refresh-b40.md`. Definitions below stand;
> historical tables are unchanged.

Status: **IMPLEMENTED-UNVERIFIED** (same-model work; zero VERIFIED
rows until independently checked — same-model agreement is not
independent verification). Rating remains **3.8/5 frozen**; frozen
grader and frozen scoring unchanged. Gate B remains **FAIL/BLOCKED**
(cohort, executed resolutions beating comparators, and independent
labelling are untouched by this milestone). Nothing here locks,
resolves, scores, publishes, deploys or pushes, no sidecar is built,
and **no owner decision is made or recorded** — the B37 decision
remains Tyson's. This doc carries dates and counts only, no
proposition or claim content; real ledger records stay
workspace-only and hash-bound records are never edited.

Tool: `tools/comparator-gate-supply.js` (pure Node, read-only,
deterministic, fail-closed). It answers the question B37 left open:
what does excluding the 5 undocumented comparator-0.50 records
(Option A, recommended) cost gate supply, compared with counting
them as a disclosed strawman (Option C) or as contemporaneously
documented (Option B), crossed with both B35 seed scenarios?

## 1. Definitions (fixed in code, so prose cannot drift)

- **Flagged set is an input, never re-derived.** The caller supplies
  the B36 flagged ids explicitly, pinnable with
  `--expect-flagged 5`. Every flagged id must exist and be scorable;
  metadata showing a flagged comparator other than exactly 0.50, a
  flagged record marked documented, or an unflagged scorable
  exactly-0.50-undocumented record (stale/incomplete flagged set)
  is refused. This tool does not re-audit provenance (B36) and does
  not validate a sidecar (B37).
- **Six scenarios, one non-hypothetical.** Seeds excluded/refused
  (today) or owner-decided countable (hypothetical, B33/B34), crossed
  with flagged excluded (B37 A), strawman-counted (B37 C,
  hypothetical) or contemporaneous-evidence (B37 B, hypothetical).
  Only seeds-excluded + flagged-excluded exists today: exclusion is
  the fail-closed accounting while the B37 decision is unrecorded,
  and Option E (do nothing) accounts identically. Calling it
  "recommended" records no decision.
- **Strawman arithmetic is not gate credit.** Strawman scenarios
  report supply/buffers/dates on a
  `strawman-inclusive-not-gate-countable` basis, with the
  gate-countable total stated separately in every decomposition.
  Resolved N per scenario counts gate-countable resolutions only;
  a resolved strawman record appears only in
  `resolvedNArithmeticIncludingStrawman`.
- **Decision timing mirrors B37.** A strawman acceptance or
  contemporaneous attestation must be decided strictly before the
  record deadline, so a flagged record at/past its deadline at
  `asOf` drops out of those hypothetical scenarios. Exclusion never
  expires. Seeds are countable only while their deadline is after
  `asOf` (B35). Source-ineligible and owner-excluded records never
  count under any scenario.
- **Calendar arithmetic is B35's, delegated not reimplemented**
  (deadline-month bucketing UTC, gate20 window due on/before
  2027-03-17, gate50 window Jan–Jun 2027, signed void buffers,
  earliest-Nth due/checkable assuming 0 further voids/ties).
  Voids/ties never inflate effective supply or resolved N.
  Internal invariants cross-check flagged-counted arithmetic
  against B35's own seed scenarios and refuse on mismatch.
- **Metadata only.** Claim/evidence/derivation text is stripped
  before computation and never printed; output is counts, dates,
  ids and scenario labels. `--as-of` is required: the snapshot
  instant is part of the result.

## 2. Real-ledger validation (read-only, 2026-12-28)

Run at `--as-of 2026-12-28T06:03:00Z --expect-flagged 5` over the
six prediction-ledger tranche files (5+13+14+14+8+8 = 62-record
chain) plus the 5-record resolution ledger, with the B36 flagged
ids supplied explicitly. Ledger files were opened read-only and
their SHA-256 hashes verified unchanged after the run (hashes and
record content stay workspace-only). Refined partition:
**67 = 57 scorable-not-flagged + 5 flagged-undocumented-0.50 +
1 source-ineligible + 4 refused-undecided seeds**; eligible 66;
**resolved N=0** under every scenario; void/tie N=0.

The 5 flagged deadlines are 2027-01-18, 2027-01-27, 2027-01-27,
2027-02-15 and 2027-03-31 (monthly Jan 3 / Feb 1 / Mar 1): 4 of 5
fall inside the gate20 window, which is why Option A costs the
gate20 buffer almost as much as the whole flagged set.

| Scenario | Monthly due Jan–Jun | Eff. Jan–Jun | Eff. ≤2027-03-17 | gate20 buffer / earliest 20th due | gate50 buffer / earliest 50th due |
|---|---|---|---|---|---|
| **Seeds excl. + flagged excl. (A, today)** | **7, 8, 6, 6, 13, 17** | **57** | **21** | **1 / 2027-03-15** | **7 / 2027-06-23** |
| Seeds excl. + flagged strawman (C, hyp.) | 10, 9, 7, 6, 13, 17 | 62 | 25 | 5 / 2027-03-13 | 12 / 2027-06-06 |
| Seeds excl. + flagged contemporaneous (B, hyp.) | 10, 9, 7, 6, 13, 17 | 62 | 25 | 5 / 2027-03-13 | 12 / 2027-06-06 |
| Seeds countable (hyp.) + flagged excl. (A) | 7, 9, 8, 6, 13, 17 | 60 | 24 | 4 / 2027-03-15 | 10 / 2027-06-14 |
| Seeds countable + flagged strawman (both hyp.) | 10, 10, 9, 6, 13, 17 | 65 | 28 | 8 / 2027-02-28 | 15 / 2027-06-02 |
| Seeds countable + flagged contemporaneous (both hyp.) | 10, 10, 9, 6, 13, 17 | 65 | 28 | 8 / 2027-02-28 | 15 / 2027-06-02 |

Cumulative effective supply under the recommended scenario:
7, 15, 21, 27, 40, 57. Checkable-basis earliest dates equal the
due-basis dates in the first four rows; in the maximum rows the
20th checkable is 2027-03-01 (S1's check date), as in B35.
Strawman rows restore B35's published buffers (5/12, 8/15) on
paper only — their gate-countable totals remain 57 and 61
respectively. Contemporaneous rows have identical arithmetic;
only the credit differs, and only if genuinely contemporaneous
evidence plus a validating B37 sidecar exist per record.

## 3. What Option A costs — and what it does not break

- **Gate20 is the exposed gate.** Buffer falls 5 → **1**: one
  void/tie among the 21 effective records due on/before
  2027-03-17 can be absorbed; a second pushes the 20th effective
  record past the window (next due 2027-04-12). Earliest possible
  20th due slips 2027-03-13 → 2027-03-15.
- **Gate50 stays workable.** Buffer falls 12 → **7**; earliest
  possible 50th due slips 2027-06-06 → 2027-06-23. Eight
  voids/ties among the 57 would leave fewer than 50 in Jan–Jun.
- **No new locks are required for count alone.** 57 ≥ 50 and
  21 ≥ 20, so B37 Option D (prospective superseding locks) is not
  forced by arithmetic. Whether a gate20 margin of 1 is too thin
  to accept — given voids, correlation caps (B32) and that supply
  is not independence or accuracy — is an owner judgement this
  tool does not make.
- **Decision clock.** Fail-closed exclusion applies regardless of
  timing, but recording any B37 option in a sidecar must precede
  each record's deadline: the first flagged deadline is
  2027-01-18. After a deadline passes, only exclusion accounting
  remains available for that record.
- Seed decisions and flagged decisions are independent levers:
  counting seeds while excluding flagged (buffer 4/10) recovers
  most of the gate20 margin without touching comparator integrity,
  but remains hypothetical until Tyson records the B33/B34
  decision.

## 4. Tests

`tests/b38-comparator-gate-supply.test.js` (13 tests, synthetic
records only; the 67-record fixture reuses deadline/check dates
and the five flagged deadlines so §2 numbers are locked by test):
refined partition and flagged calendar; exact monthly/cumulative/
buffers/earliest dates for all six scenarios; strawman vs
contemporaneous credit decomposition; void/tie never inflating
supply or N and resolved-strawman earning no gate resolved N;
expired flagged records dropping out of decidable scenarios while
exclusion is unchanged; source-ineligible/owner-excluded never
counting; fail-closed flagged-set rules (explicit, pinned,
scorable, metadata-consistent) and inherited B35 validation;
input-order determinism and non-mutation; CLI pinning and
no-claim-text output. Full suite results are in the milestone
report / commit message, not asserted here ahead of the run.

## 5. Limits and undo

- A supply calendar is not readiness: it proves no prediction
  accurate, executes no check, secures no labeller, meets no gate
  and moves no rating (3.8/5 frozen, resolved N=0). B36 remains
  `ok:false` with the same 5 errors under every scenario here.
- The tool trusts the supplied B36 flagged set and metadata
  classification; run B36 (provenance), B37 (sidecar, once a
  decision exists) and this tool together for a gate report.
- Earliest dates are deadline/checkable arithmetic assuming 0
  further voids/ties, not promises that checks will execute then.
- Not pushed, not deployed, nothing published. Undo: revert the
  B38 commit / delete branch `milestone/b38-comparator-gate-supply`;
  no other file depends on it. `MILESTONE-REGISTER` and
  `MORNING_REVIEW` were not edited (coordinator integrates).
