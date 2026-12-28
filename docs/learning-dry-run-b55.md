# B55 — Synthetic learning-experiment end-to-end dry run

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification). Synthetic plumbing only. Nothing here
is VERIFIED, demonstrates learning, passes Gate B, or moves the
rating.

Real state, unchanged by this milestone: cohort **51/60**
(3 excluded), resolved N=0, labellers unsecured,
**Gate B FAIL/BLOCKED**, rating **3.8/5** frozen, frozen
grader/scoring untouched. No claim content from the real
cohort/ledger/queue was inspected; counts only. Nothing was
contacted, spent, published, pushed to main/gh-pages, or
deployed.

## 1. Why

The pre-registered learning-experiment harness
(`site/assets/learning-experiment.js`, B1 + B9 persistent store)
must one day decide retain/reject for a learning candidate
against a frozen fixed comparator **and** a sham comparator, on
a sealed held-out set, under a bar registered before results
exist, with a multiplicity correction. No real run is possible
yet (cohort 51/60, resolved N=0, labellers unsecured), and
synthetic results can never verify learning in that harness by
construction.

`tools/learning-dry-run.js` rehearses the whole protocol now,
offline and fail-closed, on synthetic cases generated in-code
(following the B43/B45/B53/B54 synthetic patterns), driving the
**real harness** end to end — register (hash-sealed) → record
three arms once → decide → serialize → restore into a fresh
harness — so post-hoc bar edits, leakage, burned-case reuse,
selective exclusion and multiplicity failures surface before any
real experiment exists.

Protocol, in strict order (out-of-order refused):

1. `verify-preregistration` — packet section seals and declared
   counts; dry-run bar floors; the registration hash recomputed
   from the packet (exactly as the harness seals it) must equal
   the **anchor** hash recorded before results.
2. `check-frozen-baseline` — candidate ≠ frozen baseline, fixed
   comparator **is** the frozen baseline, sham present and
   distinct from candidate/baseline/fixed.
3. `verify-sealed-heldout` — results cover exactly the sealed
   held-out set: no dropped, extra, substituted or duplicate
   cases.
4. `check-leakage-burned` — training and burned sets disjoint
   from held-out (the harness itself refuses this at
   registration), and again for training/burned ids declared at
   results time (the harness invalidates on that overlap).
5. `apply-multiplicity` — adjustment
   `floor(log2(candidatesTested)) + priorAttempts`, recomputed
   here and cross-checked against the harness effective bar.
6. `decide-retain-reject` — learning vs fixed vs sham correct
   counts and margins against the effective pre-registered bar,
   decided by the real harness. Synthetic bar-met is harness
   decision `reject` / `synthetic-bar-met-not-verified`, by
   design: a real retain needs real results.
7. `verdict` — claimed vs recomputed metrics, B9
   serialize/restore round-trip (identical decision, still
   unverified, second recording still refused), pinned honesty
   fields.

Verdict vocabulary is exactly `SYNTHETIC-ONLY` (best possible)
and `FAIL-DISCREPANCY`. `verified`, `learningDemonstrated` and
`ratingChange` are pinned `false` in every output; claiming
VERIFIED / retain / retain-verified / pass is refused.

## 2. Hand-verified synthetic arithmetic

Fixture: 40 sealed synthetic held-out cases, 12 synthetic
training ids, 6 synthetic burned ids, all disjoint. Correctness
patterns (learning, fixed, sham): `111`×18, `110`×4, `101`×2,
`100`×8, `011`×1, `010`×1, `001`×1, `000`×5 (= 40).

- **Arms:** learning 18+4+2+8 = **32/40 = 0.80**; fixed
  (frozen baseline) 18+4+1+1 = **24/40 = 0.60**; sham
  18+2+1+1 = **22/40 = 0.55**. Margins **+8** vs fixed,
  **+10** vs sham. Discordant cross-check: learning-only vs
  fixed = 10 (`101`+`100`), fixed-only = 2 (`011`+`010`),
  difference 8; learning-only vs sham = 12 (`110`+`100`),
  sham-only = 2 (`011`+`001`), difference 10.
- **Bar + multiplicity:** pre-registered raw margins 5 vs fixed
  and 5 vs sham, `minCases` 40. Multiplicity: 4 candidates
  tested, 1 prior attempt, adjustment
  **floor(log2 4) + 1 = 3**, so effective margins **8/8**.
  Margin vs fixed 8 meets 8 **exactly**; vs sham 10 clears 8
  by 2. Without the correction the fixed margin would clear by
  3 — the correction is what makes the main walk exact, which
  is the point of the fixture.
- **Counterfactual (tested):** one extra prior attempt
  (adjustment 4, effective 9/9) or 8 candidates tested
  (floor(log2 8)+1 = 4) makes margin vs fixed 8 < 9: bar not
  met, harness status `not-verified`, verdict still
  `SYNTHETIC-ONLY`. The correction can flip the decision.
- Main walk: bar met, harness decision `reject`,
  status `synthetic-bar-met-not-verified`, 8/8 claimed metrics
  reproduced, zero discrepancies, B9 restore identical with
  second recording refused. Even a maximal synthetic margin
  (40/40 vs 0/40, tested) stays `SYNTHETIC-ONLY` with all pins
  false.

## 3. Refusals (fail closed, never repaired)

- **Post-hoc bar change, even resealed:** lowering margins,
  swapping a held-out case, or shrinking multiplicity and
  resealing the packet manifest still fails the anchor check —
  the recomputed registration hash no longer equals the anchor
  recorded before results. Gutting the bar below the dry-run
  floors (`minCases` ≥ 20, raw margins ≥ 3) is refused even
  with a fresh anchor. The harness independently refuses
  re-registering the same id under a lowered bar, a second
  results recording (including after B9 restore), a
  synthetic→real dataKind upgrade (invalidating), and a B9
  store whose stored decision was flipped to
  retain/verified and resealed (decision is recomputed on load).
- **Leakage / burned-case reuse:** training∩held-out or
  burned∩held-out at registration, and training/burned ids
  declared at results time overlapping held-out.
- **Selective exclusion:** declared counts not reconciling with
  cases present, dropped/substituted/duplicate result rows, or
  manifest counts disagreeing with section lengths — even in a
  fully resealed packet.
- **Sham omitted:** a result row without boolean `shamCorrect`,
  or a sham comparator aliased to candidate/baseline/fixed.
  Candidate equal to the frozen baseline, and a fixed
  comparator that is not the frozen baseline, are also refused.
- **Content-bearing input:** every field at every level is
  allowlisted; ids are slugs, outcomes booleans, bars integers.
  A `claim`/`text`/`hypothesis`-style field is refused whole
  and its value is never echoed. The prose the harness requires
  is fixed in-code synthetic text, never packet-supplied.
- **Out-of-order stages:** packet step list not in protocol
  order, or `stageSeq` not satisfying preregistered <
  baselineFrozen < resultsRecorded.
- Non-synthetic packet, `dataKind: "real"`, a non-synthetic
  result row, tampered section/manifest, claimed
  VERIFIED/retain/pass verdict.

Reported, not refused: a claimed metric that disagrees with
recomputation yields `FAIL-DISCREPANCY` with both numbers.
A claimed metric of `null` means unclaimed and is not compared.

24 scenarios run in `simulate`, all matching expectation,
including discrepancy-as-FAIL and the multiplicity flip.

```
node tools/learning-dry-run.js simulate
node tools/learning-dry-run.js check <packet.json>
node --test tests/b55-learning-dry-run.test.js
```

Exit 0 = scenarios as expected / synthetic verdict;
1 = FAIL-DISCREPANCY or scenario mismatch; 2 = usage/refused.
The CLI has no write mode; packet files are never committed.

## 4. Limits — what this does not establish

- **No learning was demonstrated.** Synthetic arms prove the
  pre-registration, leakage, multiplicity and retain/reject
  plumbing only. A real decision needs a real candidate, real
  sealed held-out cases with independent labels, and
  owner-approved bars (B19 remains a draft) — none exists yet
  (cohort 51/60, resolved N=0, labellers unsecured,
  Gate B FAIL/BLOCKED). `learningDemonstrated` stays pinned
  `false`; the 3.8/5 rating cannot move on synthetic results.
- Anchor equality catches resealed post-hoc edits only while
  the anchor itself is held from before results. A fully
  consistent rewrite that also replaces the anchor with an
  above-floor bar is undetectable inside one packet — exactly
  why a real run must anchor the registration hash externally
  (A7) before results exist. External anchoring is not
  performed here and remains an owner decision.
- Dry-run floors (`minCases` ≥ 20, raw margins ≥ 3) are
  rehearsal floors, **not** owner-approved bars; no bar in
  this tool gates anything real.
- Case ids are caller-asserted slugs: renamed copies of a real
  case under fresh ids, and correctness booleans asserted
  falsely, are outside this rehearsal, as in the harness
  itself. Correctness here is fixture construction, not
  labelling.
- Rating stays 3.8/5 frozen; the frozen grader/scoring is
  untouched; real cohort/ledger untouched; nothing is
  published, pushed or deployed.

## 5. Undo

Branch-only change (`milestone/b55-learning-dry-run`): delete
the branch / drop the commit, or revert it. Files added:
`tools/learning-dry-run.js`,
`tests/b55-learning-dry-run.test.js`, and this doc. No existing
file was modified, so removal cannot affect the deployed site
or the frozen grader.
