# B44 — January 2027 resolution executed-check readiness refresh (post-B39)

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification; zero VERIFIED rows until independently
checked). Rating **3.8/5** frozen; frozen grader/scoring unchanged;
**resolved N=0**; cohort 51/60 (counts only — no cohort claim
content was inspected or is communicated here); labellers remain
unsecured (owner-blocked). Nothing here locks, resolves, scores,
publishes, deploys, pushes or contacts anyone: **nothing is resolved and no check is
executed early**. This refreshes B27
(`docs/resolution-check-packet-b27.md`) for the post-B39/B40 state
(partition **74 = 64 documented + 5 flagged + 4 refused seeds +
1 source-ineligible**; Option A gate20 buffer 8, earliest 20th
2027-03-13; gate50 buffer 14 — B40). Real ledger files were read
read-only, counts/metadata only, hashes verified unchanged after
the run; no proposition text appears here or in tool output.

## 1. January 2027 due list (deadline basis, metadata only)

Read-only validation at `--as-of 2026-12-28T12:00:00Z` over the
seven prediction-ledger tranche files (69-record chain) plus the
5-record resolution ledger, B36 flagged ids supplied explicitly
with `--expect-flagged 5`: **11 January 2027 deadline-due =
7 documented-scorable + 3 flagged-undocumented-0.50 +
0 refused-undecided seeds + 1 source-ineligible**. Gate-countable
today: **7** (reconciles with B40 Option A January effective 7).
Due at as-of: **0** — every January record is
`preview-not-yet-due`, none resolvable before its deadline.

| Deadline (UTC) | idHash (SHA-256/12) | Category | Gate N today |
|---|---|---|---|
| 2027-01-06T12:00:00Z | `dd362b916d51` | documented-scorable | yes, if check accepted |
| 2027-01-18T15:00:00Z | `8ee8ea3a0025` | flagged-undocumented-0.50 | no — B37 decision pending |
| 2027-01-20T08:00:00Z | `8912a00da5d9` | documented-scorable | yes, if check accepted |
| 2027-01-22T06:00:00Z | `2881308fe49b` | documented-scorable | yes, if check accepted |
| 2027-01-27T15:00:00Z | `90a0f1f0daa1` | flagged-undocumented-0.50 | no — B37 decision pending |
| 2027-01-27T20:00:00Z | `1ae48f65a092` | flagged-undocumented-0.50 | no — B37 decision pending |
| 2027-01-28T14:00:00Z | `2dd04919338e` | documented-scorable | yes, if check accepted |
| 2027-01-30T23:59:00Z | `979d0add7f00` | documented-scorable | yes, if check accepted |
| 2027-01-31T12:00:00Z | `abb8cb33d1ef` | documented-scorable | yes, if check accepted |
| 2027-01-31T23:59:00Z | `46f738d008a2` | documented-scorable | yes, if check accepted |
| 2027-01-31T23:59:59Z | `c3b3cd2b4d55` | source-ineligible (checkAt 2027-01-05T17:59:20Z) | never |

By date: 2027-01-06 (1), 2027-01-18 (1), 2027-01-20 (1),
2027-01-22 (1), 2027-01-27 (2), 2027-01-28 (1), 2027-01-30 (1),
2027-01-31 (3). The first executed-check date of the year is the
source-ineligible record's **checkAt 2027-01-05** (its deadline is
2027-01-31; B31 correction): its check executes and is reported,
but the outcome is not gate-countable. The first gate-countable
deadline is **2027-01-06**. No seed is due in January (seed
deadlines fall in Feb/Mar 2027 and Feb 2028), so January gate
accounting turns only on the flagged-3 exclusion.

## 2. Source of truth, named per record category

The locked record's own `sourceOfTruth` field governs the lookup
in every category (presence verified for all 10 January locked
records; text never echoed). What differs is what an executed
check may earn:

- **documented-scorable** — locked `sourceOfTruth` of the
  hash-bound ledger record; an accepted binary executed check
  counts toward gate N.
- **flagged-undocumented-0.50** — same locked source; the check
  executes and is accounted, but earns no gate N until a B37
  owner decision is recorded before its deadline.
- **refused-undecided-seed** — the resolution-ledger record's own
  check source; no gate N and no comparator credit until a
  B33/B34 owner decision is recorded before its deadline.
- **source-ineligible** — the resolution-ledger record's own
  check source; executed and reported, never gate-countable
  (`brierEligible:false`).
- **owner-excluded** — locked source; accounted only, never
  gate N. (None in January.)

## 3. Executed-check completeness rules (B27 validator, reused)

`tools/january-resolution-readiness.js` reuses
`tools/resolution-check-packet.js` (B27) unchanged for documented
+ flagged locked records, then overlays gate-N accounting.
Refused = never counted, record stays unresolved-due:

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
  must be checked or remain listed unresolved-due; skipping one
  (including a flagged record, whose accounting still matters)
  blocks any gate claim.
- **Flagged-5 excluded from gate N** until the B37 owner
  decision: an accepted flagged check is accounted only.
- **Refused-undecided seeds excluded from gate N** until the
  B33/B34 owner decision: a seed (or source-ineligible) check
  submitted to this gate path is refused for gate accounting.

Fail-closed inputs: explicit `asOf` and explicit B36 flagged set
(pinned count) required; duplicate ids, indeterminate
classification, backdated snapshots and records claiming resolved
state without a validated executed check are refused; January
by-date and by-category counts must reconcile. Output is counts,
dates, categories and 12-char id hashes only — raw ids embedded
in underlying messages are sanitized to idHash form.

## 4. B37 decision clock — 2027-01-18

A B37 sidecar decision must be recorded **strictly before each
flagged record's deadline**; the first flagged deadline, and so
the first B37 decision deadline, is **2027-01-18**
(2027-01-18T15:00:00Z), followed by two on 2027-01-27. The
decision window is open at the validation as-of. After a deadline
passes, only exclusion accounting remains for that record.
Fail-closed exclusion applies meanwhile regardless: the flagged-3
due in January earn no gate N under today's accounting, which is
exactly B40's Option A row. No owner decision is made or recorded
by this milestone.

## 5. Tool and tests

```
node tools/january-resolution-readiness.js readiness <input.json>
  # input: {records, asOf, flaggedIds, expectedFlaggedCount?}
node tools/january-resolution-readiness.js validate <input.json>
  # input: {records, checks, asOf, flaggedIds, expectedFlaggedCount?}
```

Exit 0 only when ok (and, for validate, complete — every due
documented/flagged record accounted); 1 refused/incomplete; 2
usage/parse. `tests/b44-january-resolution-readiness.test.js`
(synthetic fixtures only, mirroring the 11 = 7+3+0+1 January
shape): due list by date/category with no proposition/source/raw-
id echo and nothing resolvable early; B37 clock and per-category
source naming; fail-closed inputs; documented counts while
flagged is accounted-only and seed/source-ineligible checks are
refused for gate; B27 early/incomplete/uncited-void/duplicate/
future/selective-exclusion refusals inherited; CLI exit codes;
this doc's pins.

## 6. Limits and undo

- Readiness is not resolution: it proves no prediction accurate,
  executes no check, secures no labeller, meets no gate and
  moves no rating. Completeness validation cannot prove the
  named source says what the checker claims; that remains a
  human/independent verification step.
- The tool trusts the supplied B36 flagged set and metadata
  classification; run B36/B37 provenance alongside it for a gate
  report. Gate B stays FAIL/BLOCKED (cohort 51/60, resolved
  N=0, labellers unsecured).
- Not pushed, not deployed, nothing published; production and
  the frozen grader untouched. Undo: revert the B44 commit /
  delete branch `milestone/b44`; `MILESTONE-REGISTER`,
  `MORNING_REVIEW` and deploy-prep docs were not edited
  (coordinator integrates).
