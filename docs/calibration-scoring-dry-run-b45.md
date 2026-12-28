# B45 — Calibration scoring dry-run validator

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification; zero VERIFIED rows until independently
checked). Rating remains **3.8/5** frozen; frozen grader and
frozen scoring methodology unchanged — this is a new dry-run
validator, not a change to locked methodology. Real **resolved
N=0**; cohort 51/60; queue 60. Gate B remains FAIL/BLOCKED.
Nothing here locks, resolves, scores a real record, publishes,
deploys, pushes or contacts anyone, and no owner decision is
made or recorded. This doc and its tests use synthetic records
only; real ledgers were not read or touched.

## Purpose

When the first executed checks land (B27/B44), the arithmetic
that turns resolved records into Brier, log-loss, comparator
comparison and calibration buckets should already exist, be
fail-closed, and be proven on synthetic fixtures with
hand-computed expected values — not improvised around real
outcomes. B45 builds that plumbing now, while resolved N=0,
against the B19 pre-registration draft (G1–G7; G3 proposes
≥50 resolved beating locked comparators on Brier and log-loss
with fixed calibration buckets and ECE) and the B40 supply
accounting (74 = 64 documented + 5 flagged + 4 refused seeds +
1 source-ineligible; flagged records earn no gate N today).

**Synthetic plumbing only.** No number this tool produces on
synthetic fixtures is evidence of accuracy or calibration, has
no rating implication, and meets no gate.
Completeness is not accuracy: a reconciled partition proves
the arithmetic accounts for every declared record, not that
any forecast was good or
any check honestly executed. **Owner methodology approval is
still required before real use** — B19 is a draft, its bars are
proposals, and approval must be recorded before results exist.

## Tool and input contract

`tools/calibration-scoring-dry-run.js` — pure, deterministic,
offline; inputs never mutated; summation in idHash order so the
report is invariant under input permutation.

```
node tools/calibration-scoring-dry-run.js score <input.json>
# input: {totalLocked, unresolvedCount, records}
```

Exit 0 only for a valid report whose gate claim is not blocked;
1 for refused / blocked / unscored (report still printed as
JSON); 2 on usage/read/parse errors. Input files are operator
records (synthetic or workspace-only) and must never be
committed.

Each record: `{idHash, p, comparatorP, outcome, disposition,
gateCountable, comparatorDefault050?}` where `idHash` is 12
lowercase hex chars, `disposition` is `scored`, `void` or
`tie`, `gateCountable` is an explicit boolean, and
`comparatorDefault050` flags the undocumented-default-0.50
comparator case (B36/B37). Unknown fields, top-level or per
record, are refused — proposition text never enters this tool.

## Definitions (fixed here, owner approval pending)

- **Partition:** `totalLocked = scored + void + tie +
  unresolved`, declared up front and reconciled exactly.
  Undeclared totals or a mismatch are refused as selective
  exclusion. Declared unresolved records keep descriptive
  scores visible but block any gate claim (B19 G6, B27).
- **Brier:** `mean((p − outcome)^2)`, unclipped, over all
  scored records (`engineAllScored`) and, paired, over the
  comparator-gate set.
- **Log-loss:** `mean(−(y·ln q + (1−y)·ln(1−q)))` with q
  clipped to `[epsilon, 1−epsilon]`, **epsilon = 0.001**,
  matching the frozen scorer's clip bound. Gate-countable p
  outside the locked grading range [0.02, 0.98] is refused, so
  clipping never binds for gate engine forecasts (and the
  frozen scorer's clip-before-Brier never binds there either);
  it can bind only for an extreme comparator. Full float
  precision is returned; the frozen scorer rounds to 4dp.
- **Comparator gate:** gate-countable scored records with a
  present, unflagged comparator. Engine and comparator Brier
  and log-loss are computed paired on exactly the same records.
  Missing or default-0.50-flagged comparators are excluded
  from that gate but accounted in the partition, and any such
  exclusion blocks a full-set comparator claim (B19: no
  selective exclusion). An unflagged comparatorP of exactly
  0.50 counts as documented; only the explicit flag marks the
  undocumented default. Under today's B40 Option A accounting
  flagged records should also arrive `gateCountable: false`;
  the tool reports both partitions so a mismatch is visible
  rather than silently absorbed.
- **Calibration:** B19 proposed fixed buckets [0.02,0.20),
  [0.20,0.40), [0.40,0.60), [0.60,0.80), [0.80,0.98]
  (lower-inclusive, last bucket closed) over gate-countable
  scored records; every bucket reported (N, mean forecast,
  observed frequency, absolute gap), empty buckets shown
  empty. ECE = Σ (n_b/N)·|meanForecast_b − observed_b|.
  B19's proposed bars (ECE ≤ 0.10; no bucket with N ≥ 8
  missing by more than 0.25) are reported descriptively as
  proposed-unapproved, never as a gate pass.
- **Empty scored set:** reported `unscored` with N=0 and null
  Brier/log-loss/ECE — never 0.0. A comparator gate with N=0
  likewise reports null metrics and null beats flags.
- **Thresholds:** gate20/gate50 count arithmetic only; meeting
  a count is not a gate pass.

## Refusals (refused = no scores emitted)

- p or comparatorP outside (0,1) exclusive, non-finite, or
  non-numeric; gate-countable p outside [0.02, 0.98].
- Scored outcome not exactly 0 or 1.
- Void/tie carrying an outcome, or marked gate-countable
  (void/tie is accounted, never counted in N).
- Duplicate or malformed idHash; unknown fields; missing or
  non-boolean gateCountable / comparatorDefault050 flag.
- Flagged default-0.50 with comparatorP present and ≠ 0.50.
- Undeclared totalLocked/unresolvedCount, or a partition that
  does not reconcile exactly (selective exclusion).
- Internal partition arithmetic is re-asserted before any
  report is emitted (`assertPartitionArithmetic`, B40 style).

Blocked-but-scored (descriptive numbers shown, gate claim
blocked): any declared unresolved record; any gate-countable
scored record excluded from the comparator gate; no scored or
no gate-countable scored records. Non-gate scored and void/tie
counts raise warnings because those classifications are
caller-attested.

## Hand-verified synthetic fixtures

`tests/b45-calibration-dry-run.test.js` (synthetic only;
arithmetic worked in test comments before assertion):

- Five gate records, one per bucket (p .10/.30/.50/.70/.90,
  comparators .20/.40/.50/.60/.80, outcomes 1/0/1/1/0):
  engine Brier 2.05/5 = 0.41, comparator Brier 1.85/5 = 0.37
  (comparator wins; the tool says so), engine log-loss
  1.202333450885100, comparator log-loss 0.986734850592025,
  ECE 2.9/5 = 0.58.
- Four records with bucket aggregation and boundary p values
  0.20/0.80: engine Brier 0.025, comparator Brier 0.16,
  engine log-loss 0.164252033486018, comparator log-loss
  −ln 0.6 = 0.510825623765991, ECE 0.15, two empty buckets.
- Partition fixture (9 locked = 5 scored + 1 void + 1 tie +
  2 unresolved; 1 flagged, 1 missing comparator, 1 non-gate
  scored): paired gate N=2 on the same records (engine Brier
  0.04 vs comparator 0.16), all-scored Brier 0.59/5 = 0.118,
  calibration ECE exactly 0.10, gate claim blocked.
- Epsilon clip: comparatorP 0.0005, outcome 1 → log-loss
  −ln(0.001) = 6.907755278982137, Brier unclipped 0.99900025.
- Plus every refusal above, empty-set unscored reporting,
  determinism/permutation/non-mutation, CLI exit codes, and
  these doc pins. Full-suite results are in the milestone
  report / commit message, not asserted here ahead of the run.

## Limits and undo

- Synthetic plumbing only: real resolved N=0, rating 3.8/5,
  Gate B FAIL/BLOCKED on cohort completion, executed
  resolutions beating documented comparators, and independent
  labelling. This tool proves none of those and moves nothing.
- The tool trusts caller-attested disposition, gateCountable
  and comparatorDefault050 classification and the declared
  totalLocked. Executed-check truth (B27 validator), comparator
  provenance (B36/B37 sidecar decision, still the owner's,
  first flagged deadline 2027-01-18 per B44) and the locked
  set itself (B40) must be established separately; run those
  alongside this tool for any real gate report. Independent
  reproduction from sealed records (B19 G5) has not happened.
- Definitions here are dry-run proposals aligned to the B19
  draft; owner methodology approval (thresholds, buckets,
  epsilon, comparator handling) is required before any real
  record is scored under them, and criteria are never edited
  after corresponding results are visible.
- Not pushed, not deployed, nothing published; production,
  `site/`, the frozen grader, real ledgers, the register,
  morning review and deploy-prep docs untouched. Undo: revert
  the B45 commit / delete branch
  `milestone/b45-calibration-dry-run`; no other file depends
  on it.
