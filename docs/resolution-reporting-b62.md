# B62 — Synthetic resolution-reporting / self-score publication dry-run

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification). Synthetic plumbing only. Nothing here
is VERIFIED, publishes a self-score, passes Gate B, or moves
the rating.

Real state, unchanged by this milestone: resolved **N=0**,
cohort **51/60 included, 3 excluded, queue 60** (counts only —
no claim content inspected), labellers unsecured, **Gate B
FAIL/BLOCKED**, rating **3.8/5** frozen, frozen grader/scoring
untouched. Nothing was contacted, spent, published, pushed to
main/gh-pages, or deployed.

## 1. Why

B45 rehearsed scoring arithmetic (Brier/log-loss/ECE, paired
comparator) and B56–B60 rehearsed the resolution-check
pipeline (runbook, source capture, checker independence,
adjudication, appeal/correction). None rehearses the
**reporting** layer: the moment scored results become a
published self-score. That is where N=0 dressed up as 0.0,
selective omission of void/tie/unresolved/missing-due records,
a subset or window cherry-picked after outcomes are known, an
unpaired comparator comparison, a suppressed comparator win,
or a disclosure missing its N, voids, buckets, date range or
methodology would corrupt a real self-score even if every
upstream check was honest.

`tools/resolution-reporting-dry-run.js` rehearses that layer
now, offline and fail-closed, on synthetic records generated
in-code (B45/B61 patterns). Reporting rules — any violation is
refused even fully resealed, unless noted as a discrepancy:

1. **N=0 is unscored.** Metrics (engine/paired/comparator
   Brier, ECE, winner) are `null`, never 0.0. A claimed number
   at N=0 — 0.0 included — is a `FAIL-DISCREPANCY`, and the
   tool still emits nulls.
2. **Exact partition, declared up front:**
   `totalLocked = scored + void + tie + unresolved +
   missingDue`. Missing-due (due, but no executed check) is a
   disclosed partition member, never silently dropped;
   unresolved/missing-due presence is flagged on the report.
3. **No cherry-picking.** The pre-declaration — subset rule
   `all-locked`, fixed B45 buckets (`b45-fixed-5`), comparator
   rule `paired-identical`, window, methodology hash,
   `totalLocked` — is hash-anchored together with the locked
   id-hash set, and must be declared before the window opens.
   The reported id set must be exactly the locked set and the
   reported window exactly the pre-declared window. Any other
   subset rule, bucket scheme or comparator rule is refused.
4. **Comparator paired on identical records.** Engine and
   comparator Brier are computed over exactly the same scored
   subset (comparator present, unflagged, not excluded). If
   the comparator's paired Brier is lower, the report says the
   **comparator wins** (`winner: "comparator"`,
   `comparatorWins: true`); claiming the engine won is a
   discrepancy. A paired subset smaller than the scored set
   sets `fullSetComparatorClaimBlocked` — no full-set
   comparator claim may be made from such a report. An empty
   paired set reports null comparator metrics and null winner.
5. **Disclosure is mandatory and exact:** N, void/tie/
   unresolved/missing-due counts, flagged and excluded counts,
   all five calibration buckets (empty ones included) plus
   ECE, scored date range, window and methodology hash. A
   missing disclosure field, or a disclosed value that
   disagrees with recomputation, refuses the report — no
   metrics are emitted.
6. **Synthetic data never moves anything.** Best verdict is
   `SYNTHETIC-ONLY`; `verified`, `gatePass`, `ratingChange`
   and `selfScorePublished` are pinned `false` however good
   the synthetic numbers look. Claiming VERIFIED/pass/
   GATE-PASS is refused — no such verdict value exists.

Claimed headline metrics (engine Brier, paired Briers, ECE,
winner) that disagree with recomputation yield
`FAIL-DISCREPANCY` with both numbers shown — never hidden,
never silently corrected into a pass. Every field at every
level is allowlisted: id-hashes, an enum disposition,
probabilities, booleans, dates and counts only. Content-bearing
input is refused whole and its value is never echoed.

## 2. Hand-verified synthetic arithmetic

Fixture: **12 locked = 6 scored + 1 void + 1 tie +
2 unresolved + 2 missing-due**. Scored records
(p, comparatorP, outcome): .10/.20/1, .30/.40/0, .50/.50/1,
.70/.60/1, .90/.80/0, and .80/flagged-default-.50/excluded/1.

- **Engine Brier (all 6 scored):**
  (.81 + .09 + .25 + .09 + .81 + .04) / 6 = **2.09/6 =
  0.348333…** The flagged/excluded record stays in the
  partition, the disclosure and the engine headline.
- **Paired comparator set (first five only):** engine
  2.05/5 = **0.41**, comparator 1.85/5 = **0.37** — the
  comparator wins and the report says so.
  `fullSetComparatorClaimBlocked` is true (paired 5 ≠ scored 6).
- **Calibration buckets / ECE** (B45 fixed buckets):
  [0.02,0.20) n=1 mean .10 obs 1 gap .90; [0.20,0.40) n=1
  mean .30 obs 0 gap .30; [0.40,0.60) n=1 mean .50 obs 1
  gap .50; [0.60,0.80) n=1 mean .70 obs 1 gap .30;
  [0.80,0.98] n=2 (p .90 and .80) mean .85 obs .50 gap .35.
  ECE = (.9 + .3 + .5 + .3 + 2×.35) / 6 = 2.7/6 = **0.45**
  exactly.
- **Disclosure:** N=6, voids 1, ties 1, unresolved 2,
  missing-due 2, flagged 1, excluded 1, scored date range
  2027-01-10 to 2027-06-10 inside the pre-declared window
  2027-01-01 to 2027-06-30 (declared 2026-12-28).

Counterfactuals tested: N=0 (all scored converted to
unresolved) reports `unscored` with null metrics; claiming
Brier 0.0 there is a discrepancy. A maximal synthetic engine
win (p .98/.02 against comparator .02/.98) still returns
`SYNTHETIC-ONLY` with every pin false. Equal paired Briers
report `winner: "tie"`; no paired records report null
comparator metrics, never 0.0.

33 scenarios run in `simulate`, all matching expectation,
including every refusal class below.

```
node tools/resolution-reporting-dry-run.js simulate
node tools/resolution-reporting-dry-run.js check <packet.json>
node --test tests/b62-resolution-reporting.test.js
```

Exit 0 = scenarios as expected / reported synthetic verdict;
1 = FAIL-DISCREPANCY, unscored (N=0 — no metrics to report)
or scenario mismatch; 2 = usage/refused. The CLI has no write
mode; packet files are never committed.

## 3. Refusals (fail closed, never repaired)

- **Selective omission:** a dropped record breaking the exact
  partition, an inflated `totalLocked`, manifest count/hash
  mismatch — even fully resealed.
- **Under-disclosure:** missing-due/void/flagged/excluded
  counts, date range, bucket or ECE values disagreeing with
  recomputation; any missing disclosure field (ECE,
  methodology hash, a bucket) — the report is refused whole.
- **Cherry-picking:** reported id set smaller than the locked
  set, a `winners-only` subset rule, a reported window
  narrower than pre-declared, the window changed and resealed
  with the pre-declaration anchor held, declaration dated
  after the window opens, a post-hoc bucket scheme, an
  unpaired (`best-available`) comparator rule, a scored date
  outside the pre-declared window.
- **Classification abuse:** void/tie/unresolved/missing-due
  carrying an outcome or resolution date, flagged/excluded on
  a non-scored record, flagged default-0.50 with a comparator
  present and ≠ 0.50, duplicate id-hashes, p outside the
  locked grading range [0.02, 0.98], an empty locked set.
- **Content-bearing input:** any non-allowlisted field at any
  level (e.g. a `claim` field) is refused whole; its value is
  never echoed. Counts/dates/id-hashes only.
- Non-synthetic packet, tampered section/manifest, claimed
  VERIFIED/pass/GATE-PASS verdict.

Reported, not refused: claimed headline metrics or winner
disagreeing with recomputation (`FAIL-DISCREPANCY`, both
numbers shown) — including a suppressed comparator win, an
all-scored Brier passed off as the paired Brier, and a 0.0
Brier claimed at N=0.

## 4. Limits — what this does not establish

- **No self-score was published and no gate passed.**
  Synthetic reporting proves the reporting protocol only. A
  real report needs executed resolutions (resolved N=0 today),
  the cohort completed (51/60, queue 60), secured independent
  labellers, and owner-approved methodology (B19 remains a
  draft) — none exists yet. The 3.8/5 rating cannot move on
  synthetic results.
- The pre-declaration anchor catches resealed post-hoc
  window/subset/methodology/totalLocked changes only while the
  anchor itself is held from before the window opens. A
  consistent rewrite with a fresh anchor is undetectable
  inside one packet — external anchoring (A7) is not
  performed and remains an owner decision.
- Disposition, flagged/excluded classification and the locked
  set are caller-attested. Executed-check truth (B56–B60),
  comparator provenance (B36/B37 sidecar decision, still the
  owner's) and the locked set itself (B40) must be established
  separately; completeness of the partition proves the
  arithmetic accounts for every declared record, not that any
  forecast was good or any check honestly executed.
- Brier/ECE/buckets follow the B19 draft via B45 (log-loss is
  B45's, not re-reported here). Owner methodology approval is
  required before any real record is reported under these
  definitions, and criteria are never edited after
  corresponding results are visible.
- Rating stays 3.8/5 frozen; the frozen grader/scoring is
  untouched; real cohort/queue/ledgers untouched; nothing is
  published, pushed or deployed.

## 5. Undo

Branch-only change (`milestone/b62-resolution-reporting`):
delete the branch / drop the commit, or revert it. Files
added: `tools/resolution-reporting-dry-run.js`,
`tests/b62-resolution-reporting.test.js`, and this doc. No
existing file was modified, so removal cannot affect the
deployed site or the frozen grader.
