# B68 — Synthetic competitive-advancement head-to-head dry-run

Status as of **2026-12-28**: rating **3.8/5 frozen**; cohort
**51/60 included, 3 excluded**, queue **60** (counts only — no
claim content was opened or inspected); **resolved N=0**;
independent labellers **unsecured**, nobody contacted, nothing
spent; **no real head-to-head run has occurred**; frozen
grader/scoring unchanged. Best verdict **SYNTHETIC-ONLY**;
`verified`, `superiorityProven`, `gatePass` and `ratingChange`
are pinned false. Same-model work is IMPLEMENTED-UNVERIFIED,
not independent verification. Nothing here publishes, deploys,
pushes, contacts or spends.

Comparator names — Hermes, Letta, Perplexity, Elicit — are
**labels only**: no external data was fetched, nobody was
contacted, those systems did not run, and fixture counts
assigned to a label are invented arithmetic inputs, never
measurements of, or claims about, any real product. They must
never be quoted as a real product's performance.

Tool: `tools/competitive-benchmark-dry-run.js` — pure,
deterministic, offline, synthetic/counts-only. CLI:
`node tools/competitive-benchmark-dry-run.js simulate`
(exit 0 only if all 54 scenarios match their pre-stated
expectations; there is deliberately no file-input mode).

## Why this milestone

Competitive-advancement claims ("better than X") are where a
cherry-picked task set, a rubric tuned per system, unblinded
scoring, selectively dropped tasks or comparators, a weakened
margin bar, unaccounted attempts, or a comparator win quietly
buried would manufacture superiority. B65/B67 rehearsed gate
and rating combination; the head-to-head combiner itself had
never been rehearsed. B68 validates it fail-closed now, before
any real run exists, so a future real comparison inherits
rules that cannot be quietly loosened after results.

## What it validates

- **Sealed counts/hashes-only manifest:** pre-registered
  declared/included/excluded task counts plus one task-set
  hash and one rubric hash. Every system summary and the
  scoring summary must carry those identical hashes —
  **identical task set and identical scoring rubric across
  systems**, or the section fails. Every field allowlisted;
  content-bearing fields (task/prompt/output/answer/claim…)
  refused whole, value never echoed. Each section/system
  hash-sealed; unresealed edits refused; post-hoc edits under
  a stale anchor fail.
- **Blind scoring:** scorers must be blinded, ≥2 independent
  scorers with distinct adjudicator and pairwise-distinct
  roles, kappa ≥ 0.60 over scored = included tasks.
  Same-model or synthetic-persona scoring blocks (same-model
  agreement is not corroboration); unblinded scoring fails;
  one scorer blocks as labellers unsecured.
- **Selective exclusion refused:** partitions reconcile
  exactly (declared = included + excluded; attempted =
  completed + missing = included for every system; kappa
  pairs + abstentions = scored = included). Dropping tasks
  after results, missing tasks, scoring a subset, or dropping
  a comparator from the sealed label set all fail/block —
  advancement requires **every** comparator.
- **Multiplicity/attempt accounting:** required margin =
  `marginMin + floor(log2(candidatesTested)) + priorAttempts`;
  attemptIndex and declaredAttempts must equal
  priorAttempts + 1, so unreported retries cannot manufacture
  a margin.
- **Weakened bars refused even resealed/re-anchored:**
  taskMin ≥ 48, marginMin ≥ 3, kappa ≥ 0.60, scorers ≥ 2,
  missing/dropped-task ceilings ≤ 0. Stricter bars allowed.
- **Comparator wins reported honestly, non-compensatory:**
  outcome vocabulary is capped at
  `apexvoidx-ahead-synthetic` / `comparator-ahead-synthetic`
  / `no-advancement-synthetic` / `blocked` / `fail` — no
  plain "superior", PASS or VERIFIED value exists, and
  claiming one is refused. Any comparator ahead yields
  `comparator-ahead-synthetic` with the winner named; a tie
  or a minimum margin below the required margin yields
  `no-advancement-synthetic`; strong margins against other
  comparators never average away a weak one. Claimed
  outcome/min-margin/kappa disagreeing with recomputation
  yields `FAIL-DISCREPANCY` with both numbers.
- **Counts alone never pass; synthetic/mixed/operator-coded
  evidence never counts.** Only `sealed-counts` summaries are
  countable, and only inside this rehearsal.

Hand-verified full fixture (invented counts, labels only):
declared 66 = 60 + 6; correct of 60 — apexvoidx 48, hermes
39, letta 41, perplexity 40, elicit 38 ⇒ margins 9, 7, 8, 10;
minimum margin 7; multiplicity floor(log2 4) + 1 = 3;
required margin 3 + 3 = 6; 7 ≥ 6 against every comparator.
Blind scoring 54 + 6 = 60, kappa 0.6806 ≥ 0.60. Outcome
`apexvoidx-ahead-synthetic` — still not superiority proven:
pins remain false, rating remains 3.8/5.

Near-misses hand-checked in the battery: minimum margin 5 vs
required 6 ⇒ no advancement despite margins 9/8/10 elsewhere;
tie 48–48 ⇒ no advancement; comparator 49 vs 48 ⇒
comparator-ahead with the winner named (claiming ahead anyway
⇒ FAIL-DISCREPANCY); multiplicity floor(log2 64) + 5 = 11 ⇒
required 14 > 7; stricter marginMin 4 ⇒ required 7, minimum
7 still ahead; kappa 0.59, unblinded scoring, differing
task-set/rubric hashes, dropped comparator, dropped tasks
after results each block or fail.

**Real state evaluates BLOCKED with named blockers:** no real
head-to-head run (manifest and every system label counts-only,
no sealed evidence), independent labellers/scorers unsecured
(scorerCount 0), comparator set untested (0 of 4), anchoring
none (A7 pending), resolved N=0. No advancement reading is
possible today.

## Limits — what this is not

- **Synthetic mechanism only.** An `apexvoidx-ahead-synthetic`
  outcome proves combiner arithmetic on invented counts, not
  performance and not superiority over anything. Section
  summaries are caller-asserted counts/hashes; the combiner
  recomputes margins/partitions/gates but cannot prove
  underlying evidence exists or that scorers were truly blind
  or independent.
- A real head-to-head still needs, before any results:
  owner-approved pre-registration (task set, rubric, bars,
  comparator set) anchored per A7; secured independent blind
  scorers + adjudicator; and a lawful, disclosed way to run
  each comparator on the identical task set. None of that
  exists yet, and this tool performs none of it — no external
  data fetched, nobody contacted.
- Unkeyed hashes: a consistent rewrite of bars, sections and
  anchor together is undetectable inside one record — real
  external anchoring (A7) remains an owner decision and is
  not performed here.
- Rating stays 3.8/5; resolved N=0 and labeller blockers are
  untouched; synthetic results never move them or mark
  anything VERIFIED.

Undo: revert the B68 commit / delete branch
`milestone/b68-competitive-dry-run`; no other file depends
on it.
