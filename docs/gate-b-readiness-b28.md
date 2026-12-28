# B28 — Gate B readiness refresh (counts only)

Status as of **2026-12-27**: **Gate B NOT ready** (fail/blocked).
Cohort **51/60 included, 3 excluded** — the **48-case minimum is
met**, 9 short of the 60 target; queue **60
draft-awaiting-Tyson** (DS-08 escalation, threshold ≥50); **58
eligible locked predictions, resolved N=0**; labellers
**unsecured (owner-blocked)**; rating **3.8/5 frozen**; Gate A
remains conditional fail (A6/A7/A8 owner decisions). Nothing here
locks, resolves, scores, publishes or deploys; the frozen grader
is unchanged. Same-model work is unverified until independently
checked. This refresh supersedes the counts in
`docs/gate-b-readiness-b26.md` and carries forward its resolution
calendar and gate20/gate50 arithmetic unchanged.

> **Correction (2026-12-28, A70):** the gate arithmetic carried
> forward here was corrected by B31 (`docs/ledger-inventory-b31.md`).
> "58 eligible" mis-composes the set (the UK-warmest-2026 record is
> `brierEligible:false`; eligible `Mission003` due 2028 was omitted),
> so Jan–Jun 2027 eligible supply is **57, not 58**; gate20/gate50
> buffers are **37 and 7** (not 38 and 8); earliest 50th eligible
> resolution is **2027-06-23** (not 2027-06-22); earliest 20th stays
> 2027-03-18 but allows **0 voids** among the first 20. Historical
> text below is unchanged — rely on the B31 numbers today.

## 1. New counts (2026-12-27 scheduled jobs, counts only)

Source: the 2026-12-27 morning scan and cohort logger reports.
B28 inspected no queue or cohort content; every figure below is a
count, status or date from those reports.

| Count | B26 | B28 | Change |
|---|---|---|---|
| Cohort included | 45 | **51** | +6 |
| Cohort excluded | 3 | **3** | 0 |
| Cohort intake records | 48 | **54** | +6 |
| Queue draft-awaiting-Tyson | 54 | **60** | +6 |
| Eligible locked predictions | 58 | **58** | 0 |
| Resolved predictions | 0 | **0** | 0 |

- **Morning scan:** +6 drafts, queue **54 → 60**, all 60 status
  draft-awaiting-Tyson; feeds **6/6** healthy; expiry archived
  **0**. Nothing is published from the queue; the 60 are not 60
  decisions.
- **Cohort logger:** **51 included / 3 excluded** against target
  60, max 84; **9 short** of target; intake chain re-verified;
  **0 unlogged**. All 6 of today's intake records were included
  (excluded count unchanged at 3).
- **Predictions:** **58 eligible locked, resolved N=0** —
  unchanged. 58 locked is not 58 resolved. Next executed check
  remains due **2027-01-05** (9 days after 2026-12-27); no check
  was executed in B28 and none is due before then. A scheduled
  date without an executed check must never be represented as
  completed.

## 2. Cohort arithmetic — 9 to target, 48-minimum met

- 51/60 = **85% of target**; **60 − 51 = 9** more included to
  reach 60. Inclusion to date: 51/54 intake records.
- **48-minimum met:** 51 ≥ 48, a surplus of **51 − 48 = 3**. The
  2027-02-15 deadline is 50 days after 2026-12-27, so the
  minimum is met **50 days before its deadline** as of this
  count. This removes the B26 "3 short of the 48-case minimum"
  sub-blocker; it does not pass Gate B, whose target is still
  60 included plus sealed labels, labelling and resolution
  evidence.
- **Earliest date to 60:** at the ≤6 records/scan-day cap,
  ceil(9/6) = **2 scan days minimum** — one day can add at most
  6 included (51 → 57 at best), so 60 cannot be reached on the
  next scan day. If scans run on consecutive days, the earliest
  possible date is **2026-12-29** (scan days 2026-12-28 and
  2026-12-29). That requires ≥9 included across the two days:
  at least 3 included on each day (a ≤2-included first day makes
  9 unreachable in two days), and, if both days intake a full 6
  records (12 total), at most **3 exclusions** among them.
  A fourth exclusion in the next 12 records pushes the earliest
  date to a third scan day (2026-12-30 if consecutive). If a
  scan day is skipped, the date slips day-for-day. This is a
  cap-arithmetic bound, not a commitment or a forecast of the
  inclusion rate.
- **Stop-at-60 + blind extension check:** intake stops when the
  60th included case is recorded — mid-batch if necessary. The
  remainder of that day's batch is not intaken to fill the batch
  or drift toward the max of 84. Extension beyond 60 is
  permitted only through the **counts-only blind extension
  check before unblinding** (before any arm output or labels are
  seen), up to max_n=84 — headroom of **84 − 60 = 24** above
  target. The extension decision must not be based on labels,
  results or arm performance, is not automatic on reaching 60,
  and sealed labels remain a separate gate. If the check is not
  invoked, 60 included is the final cohort N. Continued queue
  drafts do not extend the cohort.

## 3. Queue 60 — DS-08 implications

- DS-08 escalates at **≥50** pending drafts. The queue was
  already over threshold at 54 (4 over); at **60 it is 10 over**
  (60 − 50 = 10). Today's +6 deepened an existing escalation; it
  did not newly trigger it.
- With expiry archiving 0 and no releases, each further +6 scan
  day grows the queue by 6 (66, then 72, …) and the overage by
  the same. Merely stopping additions does not clear DS-08: the
  queue would sit at 60, still ≥50. Clearing the threshold needs
  a net reduction of **11** (60 → 49), i.e. releases/archivals
  exceeding new drafts by 11.
- Feeds 6/6 means the growth is not a feed-health artifact; it is
  intake outpacing owner review/release. What clears it is an
  owner decision (review/release cadence and/or expiry policy),
  not agent action: nothing auto-publishes, and the
  human-publication gate is unchanged.

## 4. Expiry / cohort-accounted interaction

- Expiry as run today archived **0** while the scan added 6, so
  expiry provided **zero offset** to queue growth. Cohort intake
  advancing 45 → 51 likewise did not reduce the queue — the same
  scan added +6 to both counts. Cohort intake and the draft
  queue are separate ledgers, and progress in one is not relief
  in the other.
- The cohort-accounted subset of the queue (split not
  re-inspected in B28; counts only) is not shown to be released
  or archived by cohort intake, by expiry as run, or — by
  extension — by cohort completion at stop-at-60. Queue relief
  must therefore not be assumed when the cohort reaches 60: if
  scans keep drafting, the queue can keep growing past 60 even
  after cohort intake stops, unless scan/queue policy changes.
- Conversely, any future queue archiving must not delete or
  orphan cohort intake records: the intake chain was
  re-verified with 0 unlogged, and that record is Gate B
  evidence. The cohort-release/expiry step remains an open owner
  decision (carried from B26); B28 does not set that policy.

## 5. What did not change

- **Gate20 / gate50:** resolved **0/20** and **0/50**; buffers
  **58 − 20 = 38** and **58 − 50 = 8** (gate50 reachable from
  this set only if ≤8 of 58 void/tie/exclude); earliest possible
  20th resolution **2027-03-18**, 50th **2027-06-22**, each only
  if every due check is actually executed (B26 §3, unchanged).
  Count alone never passes either gate.
- **Labellers unsecured — BLOCKED (owner).** None were contacted
  in B28. Until two independent labellers + a distinct
  adjudicator complete the B14/B17 packet, no human-labelling
  evidence exists; agents/AI/same-model reviewers are not
  labellers.
- **Gate A** conditional fail (A6/A7/A8) and the **3.8/5**
  rating are untouched by these counts. The 48-minimum being
  met is the only Gate B sub-condition that changed state.

## 6. Limits and undo

- Counts/statuses/dates only, taken from the 2026-12-27
  scheduled-job reports; queue and cohort claim content was not
  inspected in B28, and the underlying records were not
  recomputed here. If a job report is wrong, this refresh is
  wrong in the same place.
- A readiness refresh proves no prediction accurate, no check
  honestly executed, and no gate met. Resolved N remains 0;
  rating remains 3.8/5; frozen grader/scoring unchanged.
- Not pushed, not deployed, nothing published. Undo: revert
  the B28 commit / delete branch
  `milestone/b28-gate-b-readiness`; no other file depends on it.
