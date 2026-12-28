# B54 — Synthetic three-role decorrelation measurement dry run

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification). Synthetic plumbing only. Nothing here
is VERIFIED, establishes independence, passes Gate B, or moves
the rating.

Real state, unchanged by this milestone: cohort **51/60**,
resolved N=0, labellers unsecured, **Gate B FAIL/BLOCKED**,
rating **3.8/5** frozen, frozen grader/scoring untouched.
No claim content from the real cohort/queue was inspected;
counts only. Nothing was contacted, spent, published, pushed
to main/gh-pages, or deployed.

## 1. Why

The three-role pipeline (discoverer → investigator → verifier,
`site/assets/three-role.js`) only adds evidence if the roles are
actually decorrelated. Three copies of one model agreeing is one
vote echoed three times. `three-role.js` already defines the
measurement vocabulary — pairwise Cohen kappa, error phi
coefficient against human/gold labels, effective independent
votes, human-audit error rate with a Wilson interval, abstentions
reported separately — but no real measurement exists, because
there are no real sealed stage outcomes with human labels yet
(cohort 51/60, resolved N=0, labellers unsecured).

`tools/decorrelation-dry-run.js` rehearses that measurement now,
offline and fail-closed, on a synthetic sealed packet generated
in-code (following the B43/B45/B53 synthetic patterns), so
actor-collision, mirror-risk, selective-exclusion and arithmetic
failures surface before any real packet exists.

Protocol, in strict order (out-of-order refused):

1. `verify-seals` — manifest hashes/counts vs packet sections,
   declared total/audited/abstention counts reconciled exactly.
2. `check-actor-separation` — same actor in two roles refused;
   human auditor who is also a role actor refused; two roles
   sharing a model family cap the verdict (see §3).
3. `compute-agreement-kappa` — pairwise raw agreement and Cohen
   kappa for discoverer/investigator, discoverer/verifier,
   investigator/verifier; verifier abstentions excluded from
   denominators and reported separately; unanimous rate too.
4. `compute-error-phi` — pairwise phi between roles' error
   indicators vs the synthetic human-audit labels, mean phi, and
   effective independent votes `3 / (1 + 2·clamp(meanPhi, 0, 1))`.
5. `compute-human-audit` — verifier error rate vs human labels
   over decided audited cases, Wilson 95% interval (z = 1.96),
   audited abstentions separate, audit coverage reported.
6. `verdict` — claimed vs recomputed metrics, mirror-risk flag,
   caps, pinned honesty fields.

Verdict vocabulary is exactly `SYNTHETIC-ONLY` (best possible),
`CONDITIONAL-SYNTHETIC-ONLY`, and `FAIL-DISCREPANCY`.
`verified`, `independent`, `independenceEstablished` and
`ratingChange` are pinned `false` in every output; claiming a
VERIFIED / independent / pass verdict is refused.

## 2. Hand-verified synthetic arithmetic

Fixture: 20 synthetic cases, binary codes. Decided cases
(verifier not abstaining) by (discover, investigate, verify)
type: `111`×6, `110`, `101`, `100`, `011`, `010`, `001`,
`000`×6 — plus `11/abstain` and `00/abstain`. Human labels on
10 decided cases realise error patterns: all three roles err
×1, each single-role-only error ×1, no errors ×6.

- **Agreement / kappa:** discoverer–investigator agree 16/20 =
  0.8 (both abstain cases agree), marginals 10/10 each, pe = 0.5,
  **kappa = 0.6**. Discoverer–verifier and investigator–verifier
  exclude the 2 abstentions: agree 14/18 = 7/9, marginals 9/9,
  pe = 0.5, **kappa = 5/9**. Mean raw agreement =
  (4/5 + 7/9 + 7/9)/3 = **106/135 ≈ 0.785185**; mean kappa =
  (3/5 + 5/9 + 5/9)/3 = **77/135 ≈ 0.570370**. Unanimous among
  decided: (6 + 6)/18 = **2/3**.
- **Error phi:** every pair has both-error 1, only-first 1,
  only-second 1, neither 7, so
  phi = (1·7 − 1·1)/√(2·8·2·8) = 6/16 = **0.375** for all three
  pairs; mean phi **0.375**. Effective independent votes =
  3/(1 + 2·0.375) = 3/1.75 = **12/7 ≈ 1.714286** — i.e. in this
  fixture three roles carry about 1.71 independent votes' worth
  of error decorrelation, by construction, not by discovery.
- **Human audit:** verifier errs on the all-three and
  verifier-only audited cases: **2/10 = 0.2**, coverage 10/20 =
  0.5. Wilson 95: denominator 1.38416, centre 0.39208/1.38416,
  half-width 1.96·√0.025604/1.38416, interval
  **[0.056680947980693314, 0.5098431532792765]**.
- Mirror risk: max pairwise agreement 0.8 < 0.98, so no flag.
  Main-walk verdict `SYNTHETIC-ONLY`, 5/5 claimed metrics
  reproduced within 1e-6, zero discrepancies.

Undefined values are reported as `null`, never as 0 or 1: kappa
when pe = 1 (single category), a phi pair when its denominator
is 0 (a role that never/always errs in the audited set), and
means/effective votes when no pair is defined. Means state how
many defined pairs they average.

## 3. Caps, flags and refusals (fail closed, never repaired)

Caps (arithmetic still reported, verdict lowered):

- **Same model family** in any two roles →
  `CONDITIONAL-SYNTHETIC-ONLY`, `independent: false`.
  Same-model agreement is not corroboration.
- **Mirror risk** → any pairwise raw agreement ≥ 0.98 together
  with human-audit coverage < 0.20 sets `mirrorRisk: true` and
  caps at `CONDITIONAL-SYNTHETIC-ONLY`. Near-perfect agreement
  almost nobody human-checked is what one model mirroring itself
  looks like. Both thresholds are dry-run heuristics, **not**
  owner-approved bars. The same agreement at 0.5 coverage does
  not flag (tested).

Refusals (throw; nothing is silently fixed):

- same actorId in any two of discoverer/investigator/verifier;
  human auditor equal to a role actor;
- selective exclusion: declared total/audited/abstention counts
  not reconciling with cases present, duplicate caseIds, or
  manifest counts disagreeing with section lengths — even in a
  fully resealed packet;
- content-bearing input: every field at every level is
  allowlisted, stage outcomes are numeric codes (0/1/2) only,
  ids are slugs; a `claim`/`text`/`name`-style field is refused
  whole and its value is never echoed;
- out-of-order sealing: packet step list not in protocol order,
  or any case whose `sealSeq` does not satisfy
  discover < investigate < verify;
- tampered section/manifest (seal hash mismatch), missing seal,
  non-synthetic packet, empty case set, discoverer/investigator
  abstention (only the verifier may abstain), claimed
  VERIFIED/independent/pass verdict.

Reported, not refused: a claimed metric that disagrees with
recomputation beyond 1e-6 yields `FAIL-DISCREPANCY` with both
numbers (claimed and recomputed) in `discrepancies`. A claimed
metric of `null` means unclaimed and is not compared.

15 scenarios run in `simulate`, all matching expectation,
including discrepancy-as-FAIL and both caps.

```
node tools/decorrelation-dry-run.js simulate
node tools/decorrelation-dry-run.js check <packet.json>
node --test tests/b54-decorrelation-dry-run.test.js
```

Exit 0 = scenarios as expected / synthetic verdict;
1 = FAIL-DISCREPANCY or scenario mismatch; 2 = usage/refused.
The CLI has no write mode; packet files are never committed.

## 4. Limits — what this does not establish

- **No real decorrelation was measured.** Synthetic agreement,
  kappa, phi and effective votes prove the arithmetic and the
  refusals only. Whether real discoverer/investigator/verifier
  roles are decorrelated needs real sealed stage outcomes plus
  secured human labellers — neither exists yet (cohort 51/60,
  resolved N=0, labellers unsecured, Gate B FAIL/BLOCKED).
- Distinct synthetic model families do not establish
  independence; `independent` stays pinned `false` even on the
  best synthetic walk. Real independence is an actor/provenance
  fact, not an arithmetic output.
- Hashes prove internal consistency of the packet as received,
  not that it is an original sealed packet: external anchoring
  (A7) is not performed here and remains an owner decision.
- Mirror-risk thresholds and the 1e-6 match tolerance are
  dry-run choices awaiting owner approval before any real use;
  no bar in this tool gates anything real.
- Rating stays 3.8/5 frozen; the frozen grader/scoring is
  untouched; nothing is published, pushed or deployed.

## 5. Undo

Branch-only change (`milestone/b54-decorrelation-dry-run`):
delete the branch / drop the commit, or revert it. Files added:
`tools/decorrelation-dry-run.js`,
`tests/b54-decorrelation-dry-run.test.js`, and this doc. No
existing file was modified, so removal cannot affect the
deployed site or the frozen grader.
