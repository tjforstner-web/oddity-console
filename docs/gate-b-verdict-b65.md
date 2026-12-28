# B65 — Synthetic Gate B verdict-computation dry run

Status as of **2026-12-28**: **Gate B FAIL/BLOCKED**. Cohort
**51/60 included, 3 excluded**, queue **60** (counts only — no
claim content was opened or inspected); predictions partition
**74 = 64 + 5 + 4 + 1** (documented + flagged +
refused-undecided seeds + source-ineligible); **resolved
N=0**; independent labellers **unsecured**, nobody contacted,
nothing spent; rating **3.8/5 frozen**; frozen scoring/bars
unchanged. Best verdict **SYNTHETIC-ONLY** (gate verdict at
best `SYNTHETIC-ALL-LEGS-MET`); `verified`, `gatePass` and
`ratingChange` are pinned false. Same-model work is
IMPLEMENTED-UNVERIFIED, not independent verification. Nothing
here publishes, deploys, pushes, contacts or spends.

Tool: `tools/gate-b-verdict-dry-run.js` — pure, deterministic,
offline, synthetic/counts-only. CLI:
`node tools/gate-b-verdict-dry-run.js simulate`
(exit 0 only if all 48 scenarios match their pre-stated
expectations; there is deliberately no file-input mode).

## Why this milestone

B61 rehearsed cohort arm execution, B64 label return / kappa
sealing, B53 independent reproduction. The final combination
step had never been rehearsed: five sealed evidence summaries
combined into one Gate B verdict. That is where a compensatory
average, a missing leg quietly ignored, counts alone treated
as a pass, a weakened bar, or a selectively excluded partition
would corrupt a real read. B65 validates that combiner now,
fail-closed, before any real leg exists.

## What it validates

- **Five legs, non-compensatory:** cohort arm vs fixed+sham
  with multiplicity; kappa/labeller; prediction Brier/log-loss
  vs comparator with gate20/gate50 N; independence/
  reproduction; anchoring. Every leg must independently meet
  its bar. Any leg missing, failed or blocked ⇒ overall
  `FAIL/BLOCKED` naming the legs; no leg's strength offsets
  another's failure.
- **Sealed counts/hashes-only summaries.** Every field
  allowlisted; content-bearing fields (claim/passage/
  rationale/grade/…) refused whole, value never echoed. Each
  leg is hash-sealed; unresealed edits are refused. The
  anchoring leg's anchor binds bars + the four evidence-leg
  hashes, so a post-hoc edit under a stale anchor fails.
- **Counts alone never pass.** A leg missing its evidence hash
  or recomputable metrics is BLOCKED, however good its counts
  look.
- **Weakened bars refused even resealed/re-anchored:** floors
  cohortMin ≥ 48, kappaFloor ≥ 0.60, armMarginMin ≥ 3,
  resolvedMin ≥ 50 (gate50), Brier/log-loss margins ≥ 0
  (strictly beat the comparator). Stricter bars are allowed.
- **Selective exclusion fails the leg:** partitions must
  reconcile exactly — declared = included + excluded; kappa
  pairs + abstention pairs = cases; prediction partition sums
  to its total; anchoring must cover all five legs. Cross-leg
  case-set hash mismatch (kappa over a different set) fails.
- **Recomputed, never trusted:** arm margins and multiplicity
  (`floor(log2(candidatesTested)) + priorAttempts`, B61
  formula; attempts must be accounted), Brier/log-loss diffs,
  gate20/gate50 status. Claimed metrics or a claimed verdict
  disagreeing with recomputation yield `FAIL-DISCREPANCY` with
  both numbers. Claiming `PASS`/`VERIFIED`, or
  `verified`/`gatePass`/`ratingChange: true`, is refused —
  that vocabulary does not exist here.
- **Leg specifics:** beating only fixed or only sham fails;
  kappa below floor, non-distinct adjudicator/roles fail,
  fewer than two labellers blocks; resolved N < 50 blocks
  (gate20 status reported separately), Brier/log-loss tie or
  worse fails; same-model/synthetic reviewer blocks (same-model
  agreement is not corroboration), reproduction discrepancies
  fail; no anchoring blocks, anchoring after results or over
  a subset fails.

Hand-verified full-pass fixture (independent recomputation in
the test): cohort 63 = 60 + 3; learning 48, fixed 39, sham 36
⇒ margins 9 and 12; multiplicity floor(log2 4) + 1 = 3;
required margin 3 + 3 = 6. Kappa pairs 54 + abstention 6 = 60
cases, kappa 0.6806 ≥ 0.60, two labellers, distinct
adjudicator. Predictions 64 + 5 + 4 + 1 = 74; resolved 52 ≥ 50
(gate20 and gate50 met); Brier 0.1700 vs 0.1780, diff 0.0080;
log-loss 0.5130 vs 0.5363, diff 0.0233. Independence 5/5
steps, 0 discrepancies. Anchoring 5/5 legs before results.
Overall `SYNTHETIC-ALL-LEGS-MET` — still not a gate pass:
`verified`/`gatePass`/`ratingChange` remain false.

**Real state evaluates `FAIL/BLOCKED` with all five legs
blocked and named:** cohort arm counts-only (51/60, no sealed
arm evidence), kappa/labeller (labellers unsecured),
prediction (resolved N=0; gate20 and gate50 unmet),
independence (no reviewer secured), anchoring (none; A7 owner
decision pending).

## Limits — what this is not

- **Synthetic mechanism only.** An all-legs-met synthetic
  record proves combiner arithmetic, not Gate B. Leg summaries
  are caller-asserted counts/hashes; the combiner recomputes
  margins/partitions/gates from them but cannot prove the
  underlying evidence exists. Identity/independence of future
  labellers/reviewers remain caller-asserted.
- Unkeyed hashes: a consistent rewrite of bars, legs and
  anchor together is undetectable inside one record — real
  external anchoring (A7) remains an owner decision and is not
  performed here.
- Bar floors are rehearsal floors aligned to B19/B53/B61, not
  owner-approved Gate B bars; real bars need owner approval
  before any real read.
- Gate B stays blocked on cohort completion/sealing, securing
  independent labellers + adjudicator + reviewer (route/pay),
  resolved predictions reaching gate50, and anchoring.
  Resolved N=0 and the 3.8/5 rating are untouched; synthetic
  results never move them or mark anything VERIFIED.

Undo: revert the B65 commit / delete branch
`milestone/b65-gate-verdict`; no other file depends on it.
