# B61 — Synthetic cohort arm-execution dry-run validator

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification). Synthetic plumbing only. Nothing here
is VERIFIED, demonstrates learning, passes Gate B, or moves the
rating.

Real state, unchanged by this milestone: cohort **51/60
included, 3 excluded, queue 60** (counts only — no claim content
inspected), resolved N=0, labellers unsecured, **Gate B
FAIL/BLOCKED**, rating **3.8/5** frozen, frozen grader/scoring
untouched. Nothing was contacted, spent, published, pushed to
main/gh-pages, or deployed.

## 1. Why

B43 rehearsed cohort sealing up to arm-output release, B53
rehearsed independent reproduction of sealed arithmetic, and
B55 rehearsed the learning-experiment retain/reject protocol.
None validates the cohort **arm-execution** stage itself: the
moment the learning/fixed/sham arms run over the sealed case
set. That is where order violations, label leakage to the arm
runner, per-arm selective exclusion, unaccounted re-runs and
post-hoc bar weakening would corrupt a real Gate B read.

`tools/cohort-arm-dry-run.js` rehearses that stage now, offline
and fail-closed, on synthetic cases generated in-code (B43/
B53/B55 patterns). Protocol, in strict hash-bound order — any
other order refused, even fully resealed:

1. `case-list-frozen` — included/excluded partition sealed.
2. `labels-sealed` — both labellers' codes, bound to (1).
3. `kappa-computed` — agreement/kappa pre-adjudication, bound
   to (2); recomputed from the sealed codes.
4. `adjudication-sealed` — adjudicated codes, bound to (3);
   agreed codes stand, disagreements resolve to one of the two
   labellers' codes (invented labels refused).
5. `arm-run-learning` / `arm-run-fixed` / `arm-run-sham` —
   each bound to (4) **and** to the identical case-set hash.
   Arms run only after labels sealed + kappa computed +
   adjudication sealed.
6. `scoring-verdict` — bound to all three arm hashes; margins
   vs fixed **and** vs sham both required.

Each stage record is `{stage, seq, prevHash, stageHash}`; seq
must strictly increase in exactly this order and every hash is
recomputed from the sections, so reordering or re-binding a
stage is refused even with the packet resealed.

**Blindness:** the runner's dispatch view is allowlisted to
`{caseSetHash, caseCount, labelsVisible: false,
labelMaterialIncluded: false, dispatchedAfterStage:
"adjudication-sealed"}`. Label material in the view, a visible
flag, earlier dispatch, or the runner being a labeller,
adjudicator or scorer is refused. Scoring is a separate role.

**Identical case set:** all three label sets and every arm
cover exactly the included set — no dropped, extra,
substituted, duplicate or excluded case anywhere. Declared
partition reconciles exactly: declared = included + excluded,
disjoint.

**Multiplicity/attempts:** adjustment
`floor(log2(candidatesTested)) + priorAttempts` (B55 formula)
is added to both raw margins. `attemptIndex` and
`declaredAttempts` must both equal `priorAttempts + 1`, and
exactly one run event per arm exists — a second run is an
unaccounted attempt, refused.

Verdict vocabulary is exactly `SYNTHETIC-ONLY` (best possible)
and `FAIL-DISCREPANCY`. `verified`, `learningDemonstrated`,
`gatePass` and `ratingChange` are pinned `false` in every
output; claiming VERIFIED/pass/GATE-PASS is refused.

## 2. Hand-verified synthetic arithmetic

Fixture: 63 declared = 60 included + 3 excluded. Adjudicated
codes in 20/20/20 blocks; labeller 1 = adjudicated; labeller 2
flips the first 2 of each block cyclically (marginals stay
20/20/20).

- **Kappa:** agreement 54/60 = 0.9, pe = 3·(1/3)² = 1/3,
  **kappa = 0.85** exactly ((0.9 − 1/3)/(2/3)); 6 disagreements.
- **Arms** (wrong = next code cyclically, first k cases):
  learning k=9 → **51/60 = 0.85**; fixed k=18 → **42/60 =
  0.70**; sham k=21 → **39/60 = 0.65**. Margins **+9** vs
  fixed, **+12** vs sham.
- **Bar + multiplicity:** raw margins 6/6, `minCases` 48,
  `kappaFloor` 0.60. Multiplicity: 4 candidates tested, 1
  prior attempt, adjustment **floor(log2 4) + 1 = 3**, so
  effective margins **9/9**. Margin vs fixed 9 meets 9
  **exactly**; vs sham 12 clears 9 by 3. Attempt index 2 =
  priorAttempts + 1, declared attempts 2.
- **Counterfactuals (tested):** one extra prior attempt
  (adjustment 4, effective 10/10) makes margin vs fixed
  9 < 10: bar not met. Sham copied from learning (margins
  9/0) or fixed copied from learning (margins 0/12) also
  fail the bar — both margins are required, neither alone
  suffices. Verdict stays `SYNTHETIC-ONLY` with all pins
  false, including at maximal synthetic margin (tested).

## 3. Refusals (fail closed, never repaired)

- **Order:** arm run before adjudication sealing, arm run
  before label sealing, kappa before label sealing, seq not
  strictly increasing, stage hash re-bound to the wrong
  predecessor — all refused even resealed.
- **Blindness:** `labelsVisible: true`, label material in the
  runner view, runner = labeller (or adjudicator/scorer),
  dispatch not after adjudication sealing, runner view hash/
  count not matching the sealed case set.
- **Selective exclusion:** an arm dropping a case, an arm
  including an excluded case, declared partition not
  reconciling, manifest count disagreeing with section
  lengths — even fully resealed.
- **Weakened bar, even resealed:** lowering margins with the
  pre-execution bar anchor held breaks anchor equality
  (anchor = bars + multiplicity + case-set hash). Gutting
  below the floors (`minCases` ≥ 48, `kappaFloor` ≥ 0.60, raw
  margins ≥ 3) is refused even with a fresh anchor.
- **Attempts:** attempt index/declared attempts not equal to
  priorAttempts + 1; an extra arm-run event.
- **Content-bearing input:** every field at every level is
  allowlisted; ids are slugs, codes integers 0/1/2, counts
  integers. A `claim`/`text`-style field is refused whole and
  its value is never echoed. Counts/hashes only.
- Non-synthetic packet, tampered section/manifest, claimed
  VERIFIED/pass/GATE-PASS verdict, adjudication overriding
  labeller agreement or inventing a third code, single-
  category kappa (pe = 1).

Reported, not refused: a claimed metric that disagrees with
recomputation yields `FAIL-DISCREPANCY` with both numbers.
A claimed metric of `null` means unclaimed and is not compared.

25 scenarios run in `simulate`, all matching expectation,
including discrepancy-as-FAIL, the multiplicity flip, and
both one-margin-only failures.

```
node tools/cohort-arm-dry-run.js simulate
node tools/cohort-arm-dry-run.js check <packet.json>
node --test tests/b61-cohort-arm-dry-run.test.js
```

Exit 0 = scenarios as expected / synthetic verdict;
1 = FAIL-DISCREPANCY or scenario mismatch; 2 = usage/refused.
The CLI has no write mode; packet files are never committed.

## 4. Limits — what this does not establish

- **No learning was demonstrated and no gate passed.**
  Synthetic arms prove the arm-execution protocol only. A real
  run needs the cohort at 60, two secured independent
  labellers plus a distinct adjudicator, sealed labels/kappa/
  adjudication, and owner-approved bars (B19 remains a draft)
  — none exists yet (cohort 51/60, queue 60, resolved N=0,
  labellers unsecured, Gate B FAIL/BLOCKED). The 3.8/5 rating
  cannot move on synthetic results.
- Blindness here is **structural** (allowlisted runner view,
  distinct roles), not behavioural: it cannot prove a real
  runner never saw labels outside the packet, exactly as in
  B43. Labeller independence likewise remains unproven.
- Bar-anchor equality catches resealed post-hoc weakening
  only while the anchor itself is held from before arm
  execution. A consistent rewrite replacing the anchor with
  an above-floor bar is undetectable inside one packet —
  external anchoring (A7) is not performed and remains an
  owner decision.
- Floors (`minCases` ≥ 48, `kappaFloor` ≥ 0.60, raw margins
  ≥ 3) are rehearsal floors, **not** owner-approved bars; no
  bar in this tool gates anything real.
- Case ids are caller-asserted slugs: renamed copies of a
  real case under fresh ids, and codes asserted falsely, are
  outside this rehearsal.
- Rating stays 3.8/5 frozen; the frozen grader/scoring is
  untouched; real cohort/queue untouched; nothing is
  published, pushed or deployed.

## 5. Undo

Branch-only change (`milestone/b61-arm-dry-run`): delete the
branch / drop the commit, or revert it. Files added:
`tools/cohort-arm-dry-run.js`,
`tests/b61-cohort-arm-dry-run.test.js`, and this doc. No
existing file was modified, so removal cannot affect the
deployed site or the frozen grader.
