# B26 — Gate B readiness refresh (counts only)

Status as of **2026-12-27**: **Gate B NOT ready.** Cohort
**45/60 included, 3 excluded** (counts only — no claim content was
inspected or is communicated here); queue **54
draft-awaiting-Tyson**; **58 eligible locked predictions, resolved
N=0**; labellers **unsecured (owner-blocked)**; rating **3.8/5
frozen**. Nothing here locks, resolves, scores, publishes or
deploys; the frozen grader is unchanged. Same-model work is
unverified until independently checked. This refresh supersedes
the counts in `docs/gate-b-readiness-b21.md` (36 locked at that
draft) and carries forward `docs/resolution-due-queue-b24.md`.

> **Correction (2026-12-28, A70):** B31
> (`docs/ledger-inventory-b31.md`) corrected the composition behind
> "58 eligible" (UK-warmest-2026 is `brierEligible:false`; eligible
> `Mission003` due 2028 was omitted). Jan–Jun 2027 eligible supply
> is **57, not 58**; the calendar below includes the ineligible
> 2027-01-05 check; gate50 buffer is **7** (not 8) with earliest
> 50th **2027-06-23** (not 2027-06-22); gate20 earliest 20th stays
> 2027-03-18 with **0 voids** allowed among the first 20.
> Historical text below is unchanged — rely on the B31 numbers.

## 1. Verified counts (read-only, 2026-12-27)

Workspace records under `~/workspace/oddity-intelligence/` were
read for counts, statuses and dates only:

- **Cohort intake** (`cohort-intake-2026-12-17/intake-ledger.jsonl`):
  49 rows = 1 `intake_open` (target_n=60, max_n=84) + 48
  `intake_record`s. Eligibility: **45 included, 3 excluded**.
  45/60 = 75% of target; **15 more included** to reach 60;
  **3 short of the 48-case minimum**.
- **Queue** (`claim-queue.json`): **54 records, all status
  `draft-awaiting-tyson`**. Nothing is published from it; the
  54 are not 54 decisions (cohort-accounted / fresh / exempt /
  undated split is recorded in the queue-hygiene records).
- **Prediction ledgers** (workspace-only files, not committed):
  `prediction-ledger-2026-12-26.json` 5 +
  `prediction-ledger-b16-2026-12-27.json` 13 +
  `prediction-ledger-b20-2026-12-27.json` 14 +
  `prediction-ledger-b22-2026-12-27.json` 14 +
  `prediction-ledger-b23-2026-12-27.json` 8 = **54 records, all
  `locked`**, 54 unique ids, 54 unique hashes, `verifyLedger`
  **ok, 0 errors, 0 warnings** (recomputed in B26).
- Plus **4 prior eligible** recorded elsewhere (not in those
  files) = **58 eligible locked**. **Resolved N=0**: no record
  carries a resolved status or outcome. 58 locked is not 58
  resolved, and not 58 independent bets (correlation caveats in
  the B18/B20/B22/B23 docs still govern).

## 2. Resolution calendar — Jan–Jun 2027 (dates and counts only)

Due counts per check/deadline date across all 58 eligible
(54 workspace + 4 prior; prior dues 2027-01-05, 2027-03-01,
2027-03-18 ×2). Proposition text lives in the locked records
and governs over this summary.

| Month | Due | Cumulative due |
|---|---|---|
| 2027-01 | 10 | 10 |
| 2027-02 | 4 | 14 |
| 2027-03 | 8 | 22 |
| 2027-04 | 6 | 28 |
| 2027-05 | 13 | 41 |
| 2027-06 | 17 | 58 |

10 + 4 + 8 + 6 + 13 + 17 = 58. Workspace-only months:
Jan 9, Feb 4, Mar 5, Apr 6, May 13, Jun 17 = 54.

Exact due dates (count due that date): 2027-01-05 (1),
2027-01-06 (1), 2027-01-18 (1), 2027-01-20 (1), 2027-01-22 (1),
2027-01-27 (2), 2027-01-28 (1), 2027-01-30 (1), 2027-01-31 (1),
2027-02-04 (1), 2027-02-08 (1), 2027-02-09 (1), 2027-02-15 (1),
2027-03-01 (1), 2027-03-13 (1), 2027-03-14 (1), 2027-03-15 (2),
2027-03-18 (2), 2027-03-31 (1), 2027-04-12 (1), 2027-04-18 (1),
2027-04-21 (1), 2027-04-25 (1), 2027-04-29 (2), 2027-05-02 (1),
2027-05-05 (1), 2027-05-07 (3), 2027-05-08 (1), 2027-05-09 (1),
2027-05-13 (2), 2027-05-16 (2), 2027-05-24 (1), 2027-05-31 (1),
2027-06-02 (2), 2027-06-03 (1), 2027-06-06 (2), 2027-06-07 (1),
2027-06-14 (1), 2027-06-20 (1), 2027-06-22 (1), 2027-06-23 (1),
2027-06-30 (7).

**Next executed checks due:** **2027-01-05** (1, prior eligible —
9 days after 2026-12-27), then **2027-01-06T12:00:00Z** (1,
earliest in the workspace ledgers), then 2027-01-18T15:00:00Z.
No check was executed in B26 and none is due before 2027-01-05.
A scheduled date without an executed check must never be
represented as completed; unresolved-due blocks any gate claim.

## 3. Gate arithmetic

### Gate20 (≥20 valid binary resolutions beating locked comparators; 4.0 route)

- Resolved **0/20**, shortfall **20**. Locked supply 58, so the
  void/tie/excluded buffer is **58 − 20 = 38**: gate20 stays
  reachable from this set unless ≥39 of 58 void/tie/exclude or
  remain unresolved-due.
- Earliest possible 20th resolution: cumulative due is 19 by
  2027-03-15 and 21 by **2027-03-18**, so 2027-03-18 at the
  earliest, and only if ≤1 of the first 21 due voids/ties and
  every due check has actually been executed. With 2 voids among
  the first 21, the 20th cannot exist before 2027-03-31
  (22 due).
- Count alone never passes gate20: the resolved set must beat
  the locked comparators (Brier/log-loss), unresolved-due = 0,
  no selective exclusion.

### Gate50 (≥50 valid binary resolutions + calibration; B19 draft 4.5 evidence)

- Resolved **0/50**, shortfall **50**. Locked supply 58, so the
  buffer is **58 − 50 = 8** (4 within the 54 workspace files
  alone). Gate50 is reachable from this set only if **≤8 of 58**
  void/tie/exclude; ≥9 voids makes it unreachable without new
  locks. No further locks are required by count alone — unlike
  the B21 position (36 locked, shortfall ≥14 locks) — but the
  margin is thin and every void consumes it.
- Earliest possible 50th resolution: cumulative due is 49 by
  2027-06-20 and 50 by **2027-06-22**, so 2027-06-22 at the
  earliest, only with 0 voids among the first 50 due and every
  check executed. With 1 void among the first 50, earliest is
  2027-06-23 (51 due); with 2–8 voids, 2027-06-30 (58 due).
- B19 criteria remain DRAFT and owner-approval-gated; B26 does
  not approve them, start a replication cohort, or move the
  3.8/5 rating. Calibration, correlation/cluster composition
  and labelling are separate evidence gates; no significance
  claim without a pre-registered method.

## 4. Cohort 48-minimum deadline — 2027-02-15

- Position: **45 included, 3 short of the 48-case minimum**,
  15 short of the 60 target (max_n=84).
- Deadline **2027-02-15** is **50 days** after 2026-12-27.
  Status: **not met, not yet missed** — the minimum is still
  reachable if intake continues (at the observed 6
  records/scan-day, 3 included needs 1 scan day if ≥3 of 6 are
  included; cadence projection, not a commitment). Intake must
  stop at 60 included; the blind extension check / sealed
  labels remain separate gates.
- If 2027-02-15 passes below 48 included, the cohort route to
  Gate B fails on its own terms and must be reported as such —
  not quietly extended. The 54-item draft queue is not cohort
  intake and does not close this gap by itself; queue release /
  expiry handling remains an open owner decision.

## 5. Labeller blocker (owner)

**Labellers unsecured — BLOCKED (owner).** No labellers or
adjudicator are secured, and none were contacted in B26. The
B14 recruitment/anchoring packet and B17 practice packet +
async runbook are ready; what remains is owner decisions:
route order (owner-network / academic-community / paid platform
— platform and any spend need explicit owner approval),
payment terms, sample size n, deadlines, anchoring method
(A7), screening/consent, and the practice gate (≥10/12 with
≥3/4 per class). Until two independent labellers + a distinct
adjudicator complete the packet, no human-labelling evidence
exists; agents/AI/same-model reviewers are not labellers, and
kappa <0.40 or n<20 caps any verdict at conditional.

## 6. Limits and undo

- Counts/dates/statuses only; cohort and queue claim content
  was not inspected. The 4 prior eligible predictions are taken
  from repo docs (B21/B24), not recomputed from ledger files.
- A readiness refresh proves no prediction accurate, no check
  honestly executed, and no gate met. Resolved N remains 0;
  rating remains 3.8/5; frozen grader/scoring unchanged.
- Not pushed, not deployed, nothing published. Undo: revert
  the B26 commit / delete branch
  `milestone/b26-gate-b-readiness`; no other file depends on it.
