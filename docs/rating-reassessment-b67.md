# B67 — Synthetic rating-reassessment dry-run combiner

Status as of **2026-12-28**: rating **3.8/5 frozen**; cohort
**51/60 included, 3 excluded**, queue **60** (counts only — no
claim content was opened or inspected); predictions partition
**74 = 64 + 5 + 4 + 1**; **resolved N=0**; independent
labellers **unsecured**, nobody contacted, nothing spent;
anchoring undecided (A7); physical-device UAT not done (A8);
frozen grader/scoring unchanged. Best verdict
**SYNTHETIC-ONLY**; `verified`, `gatePass` and `ratingChange`
are pinned false, and the actual rating stays 3.8/5 whatever
the synthetic tier. Same-model work is
IMPLEMENTED-UNVERIFIED, not independent verification. Nothing
here publishes, deploys, pushes, contacts or spends.

Tool: `tools/rating-reassessment-dry-run.js` — pure,
deterministic, offline, synthetic/counts-only. CLI:
`node tools/rating-reassessment-dry-run.js simulate`
(exit 0 only if all 61 scenarios match their pre-stated
expectations; there is deliberately no file-input mode).

## Why this milestone

B65 rehearsed combining sealed summaries into a Gate B
verdict; B66 did Gate A. The rating step itself had never
been rehearsed: evidence summaries combined into a supported
rating. That is where a compensatory average, a weakened bar,
a selectively excluded partition, synthetic/mixed/
operator-coded evidence counted as real, or counts alone
treated as a pass would manufacture a rating. B67 validates
that combiner now, fail-closed, before any real leg exists.
It reports the supported rating as **min(evidence)**: if the
evidence supports only 3.8, it says 3.8 — no rounding up, no
partial credit, and no 4.2 tier (no criteria define one, so
the combiner never outputs it and claiming it is refused).

## What it validates

- **4.0, either path** (the OR is the definition of the two
  routes; each path is internally all-or-nothing, and no leg
  compensates for another):
  - **Path A:** completed pre-registered cohort beating fixed
    **and** sham under pre-registered bars, multiplicity-
    corrected (`floor(log2(candidatesTested)) + priorAttempts`,
    attempts accounted). Beating fixed but not sham fails.
  - **Path B:** ≥20 eligible resolved predictions with Brier
    strictly better than the locked comparator/base-rate on
    **identical records** (record-set hashes must match).
    N=19 blocks; a tie or comparator win fails.
- **4.5 additional legs per the B19 draft (G2–G7):**
  replication cohort (disjoint, overlap 0, beats fixed and
  sham again), ≥50 resolved beating comparators on Brier
  **and** log-loss with calibration (5 fixed buckets, ECE
  ≤ 0.10, bucket miss ≤ 0.25, zero unresolved-due),
  kappa ≥ 0.60 with two labellers and distinct adjudicator,
  independent reproduction (same-model reviewer blocks),
  anchored integrity (anchor binds bars + all leg hashes,
  recorded before results), and no critical defects +
  physical UAT + disclosed limitations. **B19 criteria are
  proposed, not owner-approved** — so a 4.5 verdict here can
  never exceed `4.5-proposed-synthetic`, and claiming owner
  approval inside a synthetic record is refused as
  unverifiable here.
- **Non-compensatory tiering:** 4.5-proposed requires the 4.0
  tier **and** every B19 leg; any leg missing/failed/blocked
  caps the tier at whatever the surviving evidence supports
  (4.0-synthetic or 3.8), with the legs named.
- **Sealed counts/hashes only.** Every field allowlisted;
  content-bearing fields refused whole, value never echoed.
  Each leg hash-sealed; unresealed edits refused; post-hoc
  edits under a stale anchor fail.
- **Counts alone never pass; synthetic/mixed/operator-coded
  evidence never counts.** Only `sealed-counts` summaries are
  countable, and only inside this rehearsal. A leg missing
  its evidence hash or recomputable metrics is BLOCKED,
  however good its counts look.
- **Weakened bars refused even resealed/re-anchored:**
  cohort/replication min ≥ 48, arm margin ≥ 3, resolved
  ≥ 20 (Path B) / ≥ 50 (4.5), kappa ≥ 0.60, Brier/log-loss
  margins ≥ 0 (strictly beat), ECE ≤ 0.10, bucket miss
  ≤ 0.25. Stricter bars allowed.
- **Selective exclusion fails the leg:** partitions reconcile
  exactly (declared = included + excluded; prediction
  partition sums to total; kappa pairs + abstentions =
  cases; anchoring covers all 8 legs). Claimed margins/kappa/
  tier disagreeing with recomputation yield
  `FAIL-DISCREPANCY` with both numbers. Claiming plain `4.5`,
  `4.2`, `PASS`/`VERIFIED`, or `verified`/`gatePass`/
  `ratingChange: true` is refused — that vocabulary does not
  exist here.

Hand-verified full fixture (independent recomputation in the
test): Path A cohort 63 = 60 + 3; learning 48, fixed 39,
sham 36 ⇒ margins 9 and 12; multiplicity floor(log2 4) + 1 =
3; required margin 6. Path B resolved 24 ≥ 20; Brier 0.1700
vs 0.1780, diff 0.0080, identical record sets. Replication
63 = 60 + 3, overlap 0; learning 47, fixed 38, sham 35 ⇒
margins 9 and 12; multiplicity floor(log2 4) + 0 = 2;
required 5. Prediction50 partition 64 + 5 + 4 + 1 = 74;
resolved 52 ≥ 50; Brier diff 0.0080, log-loss 0.5130 vs
0.5363 diff 0.0233; ECE 0.06 ≤ 0.10; bucket miss 0.18 ≤
0.25; unresolved-due 0. Kappa 54 + 6 = 60, 0.6806 ≥ 0.60.
Independence 5/5, 0 discrepancies. Product 0 critical
defects, physical UAT done. Anchoring 8/8 before results.
Tier `4.5-proposed-synthetic` — still not a rating change:
actual rating remains 3.8/5, pins remain false.

Near-misses hand-checked in the battery: cohort margin 5 vs
required 6; beats fixed (9 ≥ 6) not sham (2 < 6) with N=19 ⇒
tier 3.8; Path B alone with cohort failing ⇒ 4.0-synthetic;
Brier tie and comparator win fail; kappa 0.59, ECE 0.11,
bucket miss 0.26, resolved 49, replication overlap 1,
unresolved-due 1, one critical defect, UAT not done each cap
the tier at 4.0-synthetic.

**Real state evaluates tier 3.8 with all eight legs blocked
and named:** cohort counts-only (51/60, no sealed arm
evidence), prediction20/prediction50 (resolved N=0),
replication (not started; B19 unapproved), kappa/labeller
(labellers unsecured), independence (no reviewer secured),
product gate (physical UAT not done), anchoring (none; A7
pending). Supported rating today: **3.8/5**.

## Limits — what this is not

- **Synthetic mechanism only.** A 4.0/4.5-proposed synthetic
  tier proves combiner arithmetic, not performance. Leg
  summaries are caller-asserted counts/hashes; the combiner
  recomputes margins/partitions/gates but cannot prove the
  underlying evidence exists. Identity/independence of future
  labellers/reviewers remain caller-asserted.
- B19 thresholds are proposals. Real 4.5 needs owner approval
  of the criteria recorded (with hash, anchored per A7)
  before results exist; until then no 4.5 read is possible
  and this tool cannot be used to imply one.
- Unkeyed hashes: a consistent rewrite of bars, legs and
  anchor together is undetectable inside one record — real
  external anchoring (A7) remains an owner decision and is
  not performed here.
- Rating stays blocked on cohort completion/sealing,
  securing independent labellers + adjudicator + reviewer,
  resolved predictions reaching gate20/gate50, anchoring,
  and physical UAT. Resolved N=0 and the 3.8/5 rating are
  untouched; synthetic results never move them or mark
  anything VERIFIED.

Undo: revert the B67 commit / delete branch
`milestone/b67-rating-reassessment`; no other file depends
on it.
