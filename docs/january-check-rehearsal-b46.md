# B46 — January 2027 executed-check rehearsal (synthetic dry-run)

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification; zero VERIFIED rows until independently
checked). Rating **3.8/5** frozen; frozen grader/scoring
unchanged; real **resolved N=0**; cohort 51/60 (counts only — no
cohort claim content was inspected or is communicated here);
queue 60; labellers remain unsecured (owner-blocked). Nothing
here locks, resolves, scores a real record, publishes, deploys,
pushes, spends or contacts anyone, and no owner decision is made
or recorded. Synthetic fixtures only: real ledgers were not read
or touched, and no real ledger content appears here beyond the
counts/dates already in the B44 doc.

## Purpose

B27 built the executed-check packet, B44 refreshed January
readiness (11 January 2027 deadline-due = 7 documented + 3 flagged
+ 0 refused-undecided seeds + 1 source-ineligible; first
source-ineligible checkAt 2027-01-05, first gate-countable
deadline 2027-01-06, first B37 decision deadline 2027-01-18),
and B45 built the calibration scoring dry-run. B46 rehearses the
whole January flow end to end on synthetic records while real
resolved N=0, so the first real executed checks follow a proven
path instead of improvising one:

1. **Preview before due** — B44 readiness at `previewAsOf`; every
   January record must be `preview-not-yet-due` with
   `resolvable:false`. A preview at/after any January deadline is
   refused: preview is not execution.
2. **Executed checks at/after due** — B44 validation (B27 packet
   unchanged) over documented + flagged records: citation-bound,
   hash-bound, source/locator/retrieval/evidence complete.
3. **Gate-N accounting** — only accepted documented binary checks
   count. Flagged (B37) records are
   resolved-but-not-comparator-gate-countable: accounted in the
   partition, excluded from gate N and from the B45 comparator
   gate until an owner decision recorded strictly before each
   flagged deadline. Source-ineligible records are executed and
   accounted but never countable, and never enter the calibration
   universe. Accepted void/tie is accounted only, never gate N.
4. **Partition arithmetic exact** — re-asserted before any report
   is emitted (B40/B45 style); a mismatch refuses the report.
5. **Calibration handoff** — accepted locked records are shaped
   into the B45 input (`{totalLocked, unresolvedCount, records}`)
   and scored by the B45 dry-run unchanged.

## Tool and contract

`tools/january-check-rehearsal.js` — pure, deterministic, offline;
inputs never mutated; output is counts, dates, categories and
12-char id hashes only (proposition/source/evidence text and raw
ids are never echoed).

```
node tools/january-check-rehearsal.js rehearse <input.json>
# input: {records, checks, flaggedIds, expectedFlaggedCount?,
#         previewAsOf, executeAsOf}
```

Exit 0 only for a clean, completely-accounted rehearsal; 1 for
refused/incomplete/with-refusals (report still printed as JSON);
2 on usage/read/parse errors. Input files are synthetic operator
records and must never be committed. Rehearsal scope is January
2027 deadline-due records only — a non-January record refuses the
run, so the partition is exact by construction. Explicit
`previewAsOf`/`executeAsOf` and an explicit flagged set are
required (no implicit today); `previewAsOf` must precede
`executeAsOf`.

Partition (asserted exactly):

```
januaryTotal = gateScored + flaggedScoredAccounted
             + voidTieAccounted + neverCountableAccounted
             + unresolvedDue + notYetDue
calibrationTotalLocked = calibrationRecords
                       + calibrationUnresolved
calibrationTotalLocked + neverCountableTotal = januaryTotal
```

The calibration universe is the locked January set (documented +
flagged); source-ineligible/seed/owner-excluded records are
accounted in the rehearsal partition but excluded from it.
Never-countable checks are completeness/timing-validated here
(executed flag, outcome, checker, source, locator, retrieval,
evidence ≥ 20 chars, void/tie citation + condition evidence,
not before the record's `checkAt` — 2027-01-05 for the January
source-ineligible record — else its deadline, not future-dated,
no duplicate) because B44 refuses them on the gate path outright
while B44 accounting still requires their check to execute and
be reported.

## Refusals (refused = never counted, record stays unresolved-due)

Inherited unchanged from B27 via B44 for documented/flagged
records, and mirrored for never-countable records:

- **Early** — `resolvedAt`/`sourceRetrievedAt` before the locked
  deadline (or `checkAt`), even with `earlyResolutionEvidence`.
- **Incomplete** — missing source, locator, retrieval time,
  outcome evidence, checker, record-hash binding or rule
  citation.
- **Uncited void/tie** — void/tie without the locked rule cited
  exactly plus condition evidence, or where the locked rule does
  not authorize it; an accepted void/tie is accounted only,
  never gate N.
- **Duplicate** — a second check after an accepted check never
  replaces or double-counts it.
- **Future-dated** — `resolvedAt` after the execute as-of date.
- **Selective exclusion** — every due record (documented,
  flagged and source-ineligible alike) must be accounted or
  remain listed unresolved-due by idHash; skipping one blocks
  any gate claim and declares it unresolved in the calibration
  handoff.

A rehearsal with refused checks but complete accounting reports
`rehearsed-with-refusals` and exits non-zero; incomplete
accounting reports `incomplete-accounting` with
`gateClaimBlocked: true`.

## Hand-verified synthetic fixtures

`tests/b46-january-check-rehearsal.test.js` (synthetic only,
mirroring the B44 January shape with invented propositions;
arithmetic worked in test comments before assertion):

- Clean full-January run: 11 = 6 gate-scored + 3 flagged
  accounted + 1 cited void + 1 source-ineligible accounted.
  Gate set p=0.70, outcome 1 → engine Brier (0.30)² = 0.09;
  comparator 0.42, outcome 1 → (0.58)² = 0.3364, paired on the
  same 6 records. Flagged rows arrive `gateCountable: false`,
  `comparatorDefault050: true`, `comparatorP: 0.5` — scored in
  engine-all-scored only, comparator gate N=6.
- Varied fixture: p 0.80/0.60, outcomes 1/0 → engine Brier
  (0.04+0.36)/2 = 0.20; comparator 0.40/0.40 → (0.36+0.16)/2 =
  0.26.
- Unscored handoff (execute stage before every deadline/check
  date): calibration `status: "unscored"`, N=0 and null metrics
  (Brier/log-loss/ECE/beats flags all null, never 0.0), gate
  claim blocked, real resolved N=0.
- Plus preview `resolvable:false` and late-preview refusal;
  early/incomplete/uncited-void/duplicate/future/selective
  refusals; source-ineligible accounted at checkAt and
  early/incomplete/duplicate refusals for it; cited tie accounted
  never gate N; fail-closed inputs; partition-assert throw; CLI
  exit codes; these doc pins. Full-suite results are in the
  milestone report / commit message, not asserted here ahead of
  the run.

## Limits and undo

- Synthetic plumbing only: real resolved N=0, rating 3.8/5,
  Gate B FAIL/BLOCKED on cohort completion, executed resolutions
  beating documented comparators, and independent labelling.
  This rehearsal proves none of those and moves nothing; a clean
  synthetic rehearsal is not a gate pass and no synthetic number
  is evidence of accuracy or calibration.
- Completeness is not truth: validation proves binding,
  citation, timing, non-duplication and partition arithmetic. It
  cannot prove a real named source says what a checker claims;
  that remains a human/independent verification step. The tool
  trusts the supplied flagged set (run B36/B37 provenance
  alongside it for any real gate report), and B19 methodology
  approval is still required before any real record is scored.
- Not pushed, not deployed, nothing published; production,
  `site/`, the frozen grader, real ledgers, the register,
  morning review and deploy-prep docs untouched. Undo: revert
  the B46 commit / delete branch
  `milestone/b46-jan-rehearsal`; no other file depends on it.
