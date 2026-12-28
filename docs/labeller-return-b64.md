# B64 — Synthetic labeller label-return / kappa sealing / adjudication dry run

Status as of **2026-12-28**: **Gate B FAIL/BLOCKED**. Cohort
**51/60 included, 3 excluded**, queue **60** (counts only — no
claim content was inspected); **resolved predictions N=0**;
independent labellers **unsecured** (owner route/pay decision
pending), nobody has been contacted, nothing spent, **no real
labels exist**; rating **3.8/5 frozen**; frozen grader
unchanged. Best verdict **SYNTHETIC-ONLY**; `verified`,
`independenceProven`, `labellersSecured`, `gatePass` and
`ratingChange` are pinned false. Same-model work is
IMPLEMENTED-UNVERIFIED, not independent verification. Nothing
here recruits, contacts, pays, labels, publishes or deploys.

Tool: `tools/labeller-return-dry-run.js` — pure, deterministic,
offline, synthetic-only. CLI:
`node tools/labeller-return-dry-run.js simulate`
(exit 0 only if all 43 scenarios match their pre-stated
expectations; there is deliberately no file-input mode —
synthetic label codes are generated in-code and the tool reads
no files at all).

## Why this milestone

B63 rehearsed packet distribution/receipt. The step after
return had never been rehearsed: two blind submissions come
back, are validated and sealed, Cohen's kappa is computed and
**sealed before adjudication**, and only then does a distinct
adjudicator resolve exactly the disagreement / single-
abstention set. That is where a quietly dropped case
(selective exclusion), labels edited after kappa, kappa
inflated or computed over abstentions, adjudication started
before kappa was sealed, the adjudicator being one of the
labellers, or abstentions silently guessed would corrupt a
real Gate B read. B64 validates that step now, fail-closed, on
synthetic label codes, so mechanical failures surface before
any human is recruited.

## What it validates

- **Sealed manifest, hashes/counts only.** Case count inside
  the cohort frame (48–84; floor refused even resealed),
  `caseSetHash`/`manifestHash` recomputed. Any content-bearing
  field (claim/passage/rationale/arm/grade/…) anywhere is
  refused whole, value never echoed. The only label material
  in the record is synthetic per-case label **codes**
  (`supported|contradicted|uncertain|abstain`) keyed by
  synthetic case refs; reports carry hashes/counts only.
- **Exactly two labellers + distinct adjudicator**, all
  pairwise distinct from intake/scorer/tuner/owner. Same-person
  collisions are refused even resealed, including an
  adjudication record naming a labeller.
- **Label-return validation.** Each submission covers exactly
  the sealed case set — missing/extra/duplicate cases
  (selective exclusion) refused even resealed; counts
  recomputed from the codes; submission hash sealed; return
  before the manifest seal refused.
- **Labels sealed before kappa.** The kappa seal binds both
  submission hashes (`labelsHash`), is timestamped after both
  submissions, and its n/agree/agreement/kappa/contingency are
  **recomputed** from the sealed codes (cross-checked against
  the frozen prediction-ledger `labellingAgreement`) — a
  supplied kappa is never trusted, and inflated kappa or an n
  that folds in abstentions is refused even resealed. Labels
  edited after kappa are caught by the hash binding.
- **Abstentions accounted, never guessed.** Abstention pairs
  are excluded from kappa n; per-labeller, single- and
  both-abstain counts are reported. A both-abstain case must
  not be adjudicated. The adjudicator may abstain; that case
  stays unresolved. Policy floors
  (`abstentionsGuessed`, `adjudicationBeforeKappaSeal`,
  `selectiveExclusion` = false) cannot be weakened.
- **Adjudication only after kappa sealed.** It binds the
  kappa hash, starts after the kappa seal, and decides
  **exactly** the disagreement + single-abstention set —
  missing a case, re-deciding an agreed case, or duplicating
  a decision is refused even resealed.
- **Exact partition accounting:**
  `cases = agreed + adjudicatedDecided + unresolvedAbstain`.
  A claimed partition that disagrees yields
  `FAIL-DISCREPANCY` with both numbers, never hidden. Stages
  surface as `LABELS_SEALED_AWAITING_KAPPA` /
  `KAPPA_SEALED_AWAITING_ADJUDICATION` /
  `COMPLETE_ADJUDICATED`; low-kappa (< 0.40 floor) and
  single-category (kappa null) synthetic variants are flagged,
  never passed.

Hand-verified fixture (independent recomputation in the test):
both-decided contingency (labeller1 × labeller2, S/C/U)
`20/3/2, 2/15/1, 1/2/8` → n=54, agree=43, marginals
25/18/11 and 23/20/11, po=43/54=0.7963,
pe=1056/2916=0.3621, **kappa = 1266/1860 = 211/310 = 0.6806**.
Plus 6 abstention cases (labeller1 abstains 5, labeller2
abstains 4; single-abstain 3, both-abstain 3). Partition:
cases 60 = agreed 43 + adjudicatedDecided 13 +
unresolvedAbstain 4 (3 both-abstain + 1 adjudicator abstain);
adjudication set 14 = disagreements 11 + single-abstain 3.
60-case set → caseSetHash `0b56b8b7…fca693` (recomputed in
the test via `node:crypto` over a manually built canonical
string).

## Limits — what this is not

- **Synthetic mechanism only.** No real labels exist, nobody
  was contacted, and no labeller is secured. Kappa 0.6806 on
  synthetic codes proves arithmetic and ordering mechanics,
  not labelling reliability or independence.
  Identity/humanity/independence of any future real labeller
  remain caller-asserted.
- Hashes are unkeyed: a consistent rewrite of the whole
  record including the manifest anchor is undetectable inside
  one record — external anchoring (A7) remains an owner
  decision and is not performed here.
- Timestamps are caller-asserted in the synthetic record;
  real return/kappa/adjudication ordering evidence depends on
  the owner's chosen channel (B14/B17), which is undecided.
- Gate B stays blocked on the same owner decisions: secure
  two independent labellers + a distinct adjudicator
  (route/pay), cohort to 60 and seal, anchoring method.
  Resolved N=0 and the 3.8/5 rating are untouched; this
  cannot move them.

Undo: revert the B64 commit / delete branch
`milestone/b64-dryrun`; no other file depends on it.
