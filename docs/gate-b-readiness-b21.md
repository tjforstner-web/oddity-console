# B21 — Gate B readiness (DRAFT, uncommitted)

Status: **DRAFT prepared 2026-12-27 outside the repo; NOT committed,
NOT in a worktree, no tests run.** A security notice flagged the repo
listing result as failed execution-risk check and prohibited running
git/tests/repo code, so branch `milestone/b21-readiness`, pinning
tests, full suite and commit are pending explicit approval to go
ahead. Intended destination on approval: update
`docs/prediction-resolution-readiness.md` (B18, 22 locked) to the
36-locked Jan–Jun 2027 calendar below, or add this as a new B21 doc,
plus pinning tests in the B18/B20 test style.

Headline: **36 eligible locked predictions, resolved N=0; cohort
45/60 included; queue 54 pending.** Nothing here locks, resolves,
scores, publishes or deploys. No resolution is due as of
2026-12-27 (earliest check 2027-01-05). Rating remains 3.8/5.
Cohort figures are counts only — no claim content was read or is
communicated here.

## 1. Cohort intake counts (counts only)

Source: `~/workspace/oddity-intelligence/cohort-intake-2026-12-17/`
(7 top-level files + `roles/` with 6 entries; 13 files total).
`intake-ledger.jsonl` (mtime 2026-12-26T14:36:55Z): 49 lines =
1 `intake_open` record (target_n=60, max_n=84) + 48
`intake_record`s, seq 0–48, entry hash present 49/49.

- Eligibility: **45 included, 3 excluded** (48 total).
- Included: 45 records, 45 distinct case_id, 45 distinct
  claim_sha256 — no duplicate included case.
- Excluded: 3 records sharing 1 distinct case_id, 3 distinct
  claim_sha256 (counts-only observation; included set unaffected).
- Presence flags: claim/source/sourceUrl/subject present 48/48.
- Intake cadence: 8 scan days × 6 records = 48
  (2026-12-18, 19, 20, 22, 23, 24, 25, 26; none 2026-12-21).
  Included by day: 5, 6, 5, 6, 6, 6, 6, 5. Cumulative included:
  5 → 11 → 16 → 22 → 28 → 34 → 40 → **45**.
- Gap arithmetic: 45/60 target = **15 more included** to reach 60;
  45 is **3 short of the 48-case minimum** (B2: 60 included or
  48-min by 2027-02-15). At the observed 6 records/scan-day and
  45/48 = 93.75% inclusion rate, 15 included needs at least
  3 further scan days (18 records, allowing ≤3 exclusions);
  48-min needs 3 included, i.e. 1 scan day if ≥3 of 6 included.
  These are cadence projections, not commitments — intake must
  stop at 60 included and the blind extension check / sealed
  labels (B2/B3) remain separate gates.
- Queue: `claim-queue.json` (mtime 2026-12-26T13:58:47Z) holds
  **54 records, all status `draft-awaiting-tyson`**, outcome
  non-null 0/54. That is the file state at last write, not a live
  2026-12-27 scan result; nothing is published from it.

## 2. Prediction ledgers — verified counts, resolved N=0

Workspace JSONs parsed directly (repo ledger code not run):

| File | Records | Status | Deadline months |
|---|---|---|---|
| `prediction-ledger-2026-12-26.json` | 5 | locked 5/5 | Jan 3, Feb 1, Mar 1 |
| `prediction-ledger-b16-2026-12-27.json` | 13 | locked 13/13 | Jan 6, Feb 3, Mar 4 |
| `prediction-ledger-b20-2026-12-27.json` | 14 | locked 14/14 | Apr 4, May 3, Jun 7 |
| **Workspace combined** | **32** | **locked 32/32** | Jan 9, Feb 4, Mar 5, Apr 4, May 3, Jun 7 |

- Plus 4 prior eligible recorded elsewhere = **36 eligible locked**.
- **Resolved N=0**: no record carries a resolved status/outcome;
  every record is `locked` with `notAlreadyResolved=true` at lock.
- Hash linkage by field comparison: 31/31 `prevHash` values equal
  the previous record's `hash` across the combined 32; 32 unique
  ids, 32 unique hashes; B16 chains from the Dec 26 head, B20
  from the B16 head (head prefix `1d55806610eb…`). This is
  field-level linkage only — full `verifyLedger` recomputation
  was NOT run in B21 (repo code not executed; see status note).
  B20 doc records `verifyLedger` ok at lock time.
- No new locks and no resolutions were made in B21; none is due
  before 2027-01-05.

## 3. Resolution calendar — 36 locked, Jan–Jun 2027

Chronological by check/deadline date. Origin: P = prior eligible
(4), D26 = locked 2026-12-26 (5), B16 = locked 2026-12-27 (13),
B20 = locked 2026-12-27 (14). 4+5+13+14 = 36. Exact proposition,
probability, comparator, tie/void rules and source of truth live
in the locked records / B18+B20 docs and govern over summaries.
Super Bowl deadline is 2027-02-15T05:00Z (2027-02-14 ET).

| # | Date | Origin | Proposition (summary) |
|---|---|---|---|
| 1 | 2027-01-05 | P | UK warmest 2026 |
| 2 | 2027-01-06 | B16 | Euro area Dec 2026 inflation flash ≤3.6% |
| 3 | 2027-01-18 | D26 | Canada Dec 2026 CPI ≤2.4% first release |
| 4 | 2027-01-20 | B16 | UK Dec 2026 CPI ≤3.5% first release |
| 5 | 2027-01-22 | B16 | Bank of Japan holds ~1.5% |
| 6 | 2027-01-27 | D26 | Bank of Canada holds 2.75% |
| 7 | 2027-01-27 | D26 | FOMC holds 4–4.25% |
| 8 | 2027-01-28 | B16 | US Q4 2026 GDP advance ≥1.5% ann. |
| 9 | 2027-01-30 | B16 | No Nigeria president-elect from 16 Jan first ballot |
| 10 | 2027-01-31 | B16 | Alcaraz wins Australian Open |
| 11 | 2027-02-04 | B16 | Bank of England raises above 4% |
| 12 | 2027-02-08 | B16 | ROSALÍA *LUX* wins Grammy Album of the Year |
| 13 | 2027-02-09 | B16 | RBA holds cash rate 4.85% |
| 14 | 2027-02-15 | D26 | NFC champion wins Super Bowl LXI |
| 15 | 2027-03-01 | P | S1: BTC ≤$35,000 USD by 2027-02-28 |
| 16 | 2027-03-13 | B16 | France wins Six Nations |
| 17 | 2027-03-14 | B16 | Estonian Centre Party most votes, Riigikogu |
| 18 | 2027-03-15 | B16 | *The Odyssey* wins Best Picture |
| 19 | 2027-03-15 | B16 | NVIDIA Q4 FY27 revenue >$130.4B |
| 20 | 2027-03-18 | P | S3: MetaMask AI GA by 2027-03-17 |
| 21 | 2027-03-18 | P | S4: MH370 wreckage found by 2027-03-17 |
| 22 | 2027-03-31 | D26 | Copernicus warmest January 2027 |
| 23 | 2027-04-12 | B20 | Scheffler wins Masters |
| 24 | 2027-04-18 | B20 | Mélenchon reaches French runoff |
| 25 | 2027-04-29 | B20 | ECB deposit rate ≥3.00% after 29 Apr |
| 26 | 2027-04-29 | B20 | US Q1 2027 GDP advance ≥2.0% ann. |
| 27 | 2027-05-13 | B20 | Conservatives most English council seats |
| 28 | 2027-05-16 | B20 | Italy wins Eurovision |
| 29 | 2027-05-31 | B20 | Arsenal wins Premier League |
| 30 | 2027-06-02 | B20 | Bank of Canada rate above 2.75% after 2 Jun |
| 31 | 2027-06-02 | B20 | *Starfighter* opening ≥$100M NA 28–30 May |
| 32 | 2027-06-07 | B20 | Alcaraz wins French Open |
| 33 | 2027-06-20 | B20 | El Niño persists Mar–May 2027 |
| 34 | 2027-06-22 | B20 | Spurs win NBA championship |
| 35 | 2027-06-30 | B20 | Apple unveils smart glasses at WWDC keynote |
| 36 | 2027-06-30 | B20 | Artemis III launches on/before 30 Jun |

Monthly due: Jan 10, Feb 4, Mar 8, Apr 4, May 3, Jun 7 = 36.
Cumulative due: 10 (Jan 31), 14 (Feb 15), 22 (Mar 31),
26 (Apr 29), 29 (May 31), 36 (Jun 30).

## 4. Gate arithmetic

### Gate20 (≥20 resolved beating locked comparators; 4.0 route)

- Locked supply 36 vs need 20 resolved: void/tie/unresolved
  buffer = **16**. Gate20 stays reachable from this set unless
  ≥17 of 36 void/tie (or remain unresolved-due).
- Earliest possible 20th resolution: cumulative due is 19 by
  2027-03-15 and 21 by 2027-03-18, so **2027-03-18** at the
  earliest, and only if ≤1 of the first 21 due has voided/tied
  and every due check has actually been executed. With 2 voids
  among the first 21, the 20th cannot exist before 2027-03-31
  (22 due, 20 resolved if no further voids).
- Count alone never passes gate20: resolved set must beat the
  locked comparators on Brier/log-loss, unresolved-due = 0,
  no selective exclusion (B18 rules carry over to all 36).

### Gate50 (≥50 resolved + calibration; B19 draft 4.5 evidence)

- Locked supply 36 vs need 50 resolved: **shortfall ≥14
  resolved**. Future locks needed = 14 + (voids/ties among the
  current 36) + (voids/ties among future locks). Examples:
  0 voids → 14 more locks, all resolving; 3 voids total → 17;
  6 voids total → 20. Unresolved-due blocks the claim outright.
- Correlation cap (B19 draft, B20 accounting): macro cluster is
  11/36 (31%), above the proposed 25% cap. If the next ≥14 locks
  are all non-macro and all 50 resolve, macro share falls to
  11/50 = 22%. Any future macro lock must be offset by extra
  non-macro locks to stay under cap at the resolved N claimed.
- 36 locked is not 36 independent bets (macro cluster, Alcaraz
  ×2, climate pair — B18/B20 caveats). Gate reports must state
  raw N, cluster composition and the correlation caveat; no
  significance claim without a pre-registered method.
- B19 criteria remain DRAFT and owner-approval-gated; B21 does
  not approve them, start a replication cohort, or move the
  3.8/5 rating.

## 5. Labeller next steps (B6 still BLOCKED — owner)

No labellers are secured or contacted; B14 packet + B17
practice/runbook are ready. Next steps are owner decisions, in
order (B17 §8 checklist):

1. Choose route order: (1) owner-network warm introductions,
   (2) academic/community, (3) paid platform — Route 3 platform
   and any spend need explicit owner approval before contact.
2. Decide payment-free vs flat honorarium/hourly/platform fee,
   amount/rate, screened-out practice terms; compensation never
   contingent on labels or agreement.
3. Fix sample size n (above the n<20 conditional floor if the
   verdict matters), deadlines, delivery/return channel,
   retention/deletion terms.
4. Choose A7 anchoring method; verify once on a dummy hash.
5. Screen candidates (conflict/prior-exposure/no-AI attestations,
   B17 §4), consent in writing, pseudonymous IDs; adjudicator is
   a third distinct person, identified but not engaged until
   kappa is anchored.
6. Practice gate: 12-case burned set, pre-registered pass bar
   ≥10/12 with ≥3/4 per class; sealed answers never sent.
7. Run B17 §6 async runbook with §7 anchoring order
   (packet → submissions → assess/kappa → adjudication →
   import); kappa <0.40 or n<20 caps verdict at conditional.
8. Report kappa/agreement/n, Wilson interval, abstentions;
   rating change is a separate owner/auditor decision.

Until two labellers + adjudicator are actually secured and the
packet completed, B6 stays BLOCKED (owner) and no human-labelling
evidence exists. Agents/AI/same-model reviewers are not labellers.

## 6. Pinning tests to add on approval (not yet written/run)

In B18/B20 style, a `tests/b21-gate-b-readiness.test.js` should pin:
36-row calendar (origins 4/5/13/14; monthly 10/4/8/4/3/7;
cumulative 10/14/22/26/29/36), resolved N=0 wording, gate20
buffer 16 + earliest 2027-03-18 condition, gate50 shortfall ≥14
+ macro 11/36 → 11/50 arithmetic, cohort 45/60 + 3-excluded +
48-min gap 3, queue 54 pending, B6 BLOCKED/labeller steps,
no-lock/no-resolution/no-deploy/no-rating-change statements.
Full suite must pass before commit; suite count to be reported
from the actual run, not assumed.
