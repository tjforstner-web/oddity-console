# B53 — Synthetic independent-reproduction dry run (B7 prep)

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification; zero VERIFIED rows until independently
checked). Rating remains **3.8/5** frozen; frozen grader/scoring
unchanged. Real state, honestly: **B7 BLOCKED (evidence)** — no
independent reproduction has happened; cohort **51/60**,
**resolved N=0**, **labellers unsecured**, no independent
reproduction reviewer secured; Gate B **FAIL/BLOCKED**. Nothing
here locks, resolves, labels, scores a real record, publishes,
deploys, pushes, contacts or spends, and
**no real records were opened** — every figure below is synthetic or counts-only. A
synthetic arithmetic match can **never yield VERIFIED**, a B7
pass, a Gate B pass or a rating change; the verdict vocabulary
has no such value and claiming one is refused.

## 1. What it rehearses

B19 G5 (draft, owner approval still required) requires an
external reviewer — not the implementer, not a same-model agent —
to recompute from sealed records only: cohort arm scores vs
fixed/sham, Brier/log-loss vs locked comparators, calibration
buckets, kappa pre-adjudication and gate arithmetic, with
discrepancies reported, never averaged away. `tools/
reproduction-dry-run.js` rehearses the auditor's side of that
protocol now, on a synthetic sealed packet generated in-code, in
strict step order (out-of-order refused):

1. `verify-seals` — manifest hashes/counts against every packet
   section, manifest hash, and declared partitions
   (declared = included + excluded, exactly);
2. `recompute-kappa-pre-adjudication` — raw agreement and Cohen's
   kappa from the two labellers' sealed codes;
3. `recompute-arm-metrics-vs-fixed-sham` — learning/fixed/sham
   accuracy against adjudicated codes and both margins;
4. `recompute-brier-logloss-vs-comparator` — paired Brier and
   log-loss (epsilon 0.001 clip, as B45), fixed-bucket ECE;
5. `verdict` — claimed vs recomputed per metric, bar checks,
   auditor independence.

The sealed packet manifest carries **hashes and counts only**
(six sections: labels, arms, predictions, bars, actors,
claimed). Records are numeric codes (0/1/2) and probabilities;
every field at every level is allowlisted, so claim/proposition/
passage/text content is refused whole and its value never
echoed. The dry run accepts `synthetic: true` packets only.

Bars are checked against frozen floors from the B19 draft
proposals — kappa floor 0.60, cohort minimum 48, resolved
minimum 50, ECE ceiling 0.10, non-negative margins vs
fixed/sham/comparator, claimed-match tolerance at most 1e-6. A
packet with weaker bars is refused even if every hash was
recomputed, so the bar cannot be lowered after seeing results;
stricter bars are accepted and then honestly reported not met.

Verdicts: `FAIL-DISCREPANCY` (any claimed number disagrees with
recomputation beyond tolerance — both numbers reported, never
hidden or averaged), `ARITHMETIC-MATCH-NOT-INDEPENDENT`
(synthetic-persona or same-model auditor), `ARITHMETIC-MATCH-
BARS-NOT-MET`, and at best `SYNTHETIC-ARITHMETIC-MATCH-ONLY`.
`verified`, `b7Pass` and `ratingChange` are pinned `false`.

## 2. Hand-verified synthetic arithmetic

Fixture: cohort 60 (declared 63 = 60 included + 3
source-ineligible), predictions 50 resolved (declared 54 = 50 +
3 flagged-no-gate-n + 1 unresolved).

- **Kappa:** adjudicated = labeller 1 = 20/20/20 code blocks;
  labeller 2 flips 6 (2 per class, cyclically; marginals stay
  20/20/20). Agreement 54/60 = 0.9; pe = 3·(1/3)² = 1/3;
  **kappa = 0.85** ((0.9 − 1/3)/(2/3)).
- **Arms** (wrong = next code cyclically): learning wrong on 12
  → 48/60 = 0.80; fixed wrong on 21 → 39/60 = 0.65; sham wrong
  on 24 → 36/60 = 0.60. Margins +0.15 vs fixed, +0.20 vs sham.
- **Calibration:** five groups of 10, p = .1/.3/.5/.7/.9 with
  1/3/5/7/9 ones; comparator p = .2/.4/.5/.6/.8. Engine Brier
  group means .09/.21/.25/.21/.09 → **0.17**; comparator
  .10/.22/.25/.22/.10 → **0.178**. Engine log-loss
  **0.513008346290525** (group means 0.325082974, 0.610864302,
  ln 2, 0.610864302, 0.325082974); comparator log-loss
  **0.536324693561845** (0.361772987, 0.632465156, ln 2,
  0.632465156, 0.361772987). ECE = 0 exactly — each fixed
  bucket's mean forecast equals its observed frequency, by
  construction; that is fixture design, not calibration evidence.

Main walk verdict: `ARITHMETIC-MATCH-NOT-INDEPENDENT`,
barsMet true, 12/12 claimed metrics reproduced within 1e-6.

## 3. Refusals (fail closed, never silently repaired)

- tampered section or manifest (seal hash/count mismatch),
  missing or malformed seal for any of the six sections;
- weakened bars: kappa floor, cohort/resolved minima, ECE
  ceiling, negative margins, widened tolerance;
- out-of-order steps (kappa before seals, verdict before any
  recomputation, any step after verdict);
- auditor = implementer, auditor = either labeller or the
  adjudicator, labeller/adjudicator role collisions; same-model
  auditor capped at NOT-INDEPENDENT;
- selective exclusion: declared partition not reconciling, or
  manifest count disagreeing with actual section length, even
  when the packet is fully resealed;
- content fields at any level (never echoed), free-text ids,
  non-synthetic packets, claimed `verified`/`pass`/`b7-pass`
  verdicts, empty label/resolved sets (never reported as 0.0),
  single-category kappa (pe = 1), gate p outside [0.02, 0.98].

21 scenarios run in `simulate`, all matching expectation,
including discrepancy-as-FAIL and bars-not-met reported rather
than passed.

```
node tools/reproduction-dry-run.js simulate
node tools/reproduction-dry-run.js check <packet.json>
```

Exit 0 = scenarios as expected / arithmetic-match verdict;
1 = FAIL-DISCREPANCY or scenario mismatch; 2 = usage/refused.
The CLI has no write mode; packet files are never committed.

## 4. Tests

`tests/b53-reproduction-dry-run.test.js` (synthetic fixtures
only): main walk with the hand arithmetic above; synthetic
never VERIFIED/B7/rating (including external-human auditorKind
on a synthetic packet, and claimed-verdict refusals);
discrepancy FAIL with both numbers; tamper/missing-seal
refusals; every weakened bar refused resealed, stricter bar
honestly not met; strict step order; same-actor refusals and
same-model cap; selective-exclusion partitions; content fields
refused without echo; bars-not-met, determinism, non-mutation;
CLI exit codes and no-write-mode source scan; this doc's pins.
Full-suite results are in the milestone report / commit message.

## 5. Limits and undo

- Synthetic plumbing only. Real B7 still needs sealed real
  records (cohort complete at 51/60 today, independent labels,
  resolved predictions at N=0 today), an external reviewer who
  is neither implementer nor same-model, and owner-approved bars
  (B19 remains a draft). Nobody is contacted or claimed here.
- Hashes prove internal consistency of the packet as received,
  not that it is the original sealed packet: external anchoring
  (A7) is not performed and remains an owner decision. A fully
  resealed substitute packet is caught only by anchoring, the
  declared partitions and the bar floors.
- The auditor here trusts caller-attested section contents once
  seals verify; label correctness, comparator provenance
  (B36/B37), executed-check truth (B27) and labeller
  independence must be established separately, exactly as in
  B45. Reproducing arithmetic is not reproducing judgement.
- Not pushed, not deployed, nothing published; production,
  `site/`, the frozen grader, real ledgers, the register,
  morning review and deploy-prep docs untouched. Undo: revert
  the B53 commit / delete branch
  `milestone/b53-reproduction-dry-run`; no other file depends
  on it.
