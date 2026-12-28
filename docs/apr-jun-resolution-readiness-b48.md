# B48 — April–June 2027 resolution executed-check readiness

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification; zero VERIFIED rows until independently
checked). Rating **3.8/5** frozen; frozen grader/scoring unchanged;
**resolved N=0**; cohort 51/60, queue 60 (counts only — no cohort
claim content was inspected or is communicated here); labellers
remain unsecured (owner-blocked). Nothing here locks, resolves,
scores, publishes, deploys, pushes, contacts or spends: **nothing
is resolved and no check is executed early**. This is the
April–June analogue of B44 January
(`docs/january-resolution-readiness-b44.md`) and B47
February–March (`docs/feb-mar-resolution-readiness-b47.md`),
reusing the B27 validator (`docs/resolution-check-packet-b27.md`)
unchanged, the six B40 scenarios imported from the B47 tool, and
B44's per-category source-of-truth/completeness rules. Real
ledger files were read read-only, counts/dates/id-hashes only,
SHA-256 hashes verified unchanged after the run; no proposition
text appears here or in tool output, and ledger files are never
committed.

## 1. Derivation from the ledger inventory (B40 partition)

Read-only validation at `--as-of 2026-12-28T12:00:00Z` over the
seven prediction-ledger tranche files (5+13+14+14+8+8+7 = 69-record
chain) plus the 5-record resolution ledger, B36 flagged ids
supplied explicitly with `expectedFlaggedCount: 5`. The flagged
set (locked comparator exactly 0.50, no derivation/type) was
cross-checked before use: its Feb/Mar id-hashes match B47's
published flagged rows exactly (`cffff27b5cf9`, `b131bbb65d5b`).
Supplied partition reconciles with B40: **74 = 64 documented-scorable + 5
flagged-undocumented-0.50 + 4 refused-undecided seeds + 1
source-ineligible** (owner-excluded 0); **eligible 73**;
resolved N=0. Monthly decomposition of that partition (deadline
month, UTC) is where every Apr/May/Jun number below comes from:

| Month | Documented | Flagged | Seeds | Source-ineligible | Total |
|---|---|---|---|---|---|
| 2027-01 (B44) | 7 | 3 | 0 | 1 | 11 |
| 2027-02 (B47) | 10 | 1 | 1 | 0 | 12 |
| 2027-03 (B47) | 11 | 1 | 2 | 0 | 14 |
| **2027-04** | **6** | **0** | **0** | **0** | **6** |
| **2027-05** | **13** | **0** | **0** | **0** | **13** |
| **2027-06** | **17** | **0** | **0** | **0** | **17** |
| 2028-02 | 0 | 0 | 1 | 0 | 1 |

Column sums: documented 7+10+11+6+13+17 = 64; flagged 3+1+1 = 5;
seeds 1+2+1 = 4; source-ineligible 1 (January only — none due in
Apr–Jun). So **Apr+May+Jun 2027 deadline-due = 36 = 36 documented +
0 flagged + 0 refused-undecided seeds + 0 source-ineligible**:
the entire Apr–Jun window is documented-scorable, so its supply
does not depend on the B37 or B33/B34 owner decisions at all
(§4). Gate-countable today: **36** (Apr 6, May 13, Jun 17) —
reconciles with B40's Option A monthly row (Jan–Jun 7, 10, 11,
6, 13, 17). Due at as-of: **0** — every Apr–Jun record is
`preview-not-yet-due`, none resolvable before its deadline.

## 2. Apr–Jun 2027 due list (deadline basis, metadata only)

April by date: 2027-04-12 (1), 04-18 (1), 04-21 (1), 04-25 (1),
04-29 (2). May by date: 2027-05-02 (1), 05-05 (1), 05-07 (3),
05-08 (1), 05-09 (1), 05-13 (2), 05-16 (2), 05-24 (1), 05-31 (1).
June by date: 2027-06-02 (2), 06-03 (1), 06-06 (2), 06-07 (1),
06-14 (1), 06-20 (1), 06-22 (1), 06-23 (1), 06-30 (7).

| Deadline (UTC) | idHash (SHA-256/12) | Category | Gate N today |
|---|---|---|---|
| 2027-04-12T04:00:00Z | `a69ef73c182b` | documented-scorable | yes, if check accepted |
| 2027-04-18T23:59:00Z | `3f3553fb2658` | documented-scorable | yes, if check accepted |
| 2027-04-21T23:59:00Z | `ebe57124cdff` | documented-scorable | yes, if check accepted |
| 2027-04-25T23:59:00Z | `f4622ee94966` | documented-scorable | yes, if check accepted |
| 2027-04-29T13:00:00Z | `35de6b720060` | documented-scorable | yes, if check accepted |
| 2027-04-29T14:00:00Z | `b7cd4c5520ca` | documented-scorable | yes, if check accepted |
| 2027-05-02T23:59:00Z | `fe244307d393` | documented-scorable | yes, if check accepted |
| 2027-05-05T23:59:00Z | `56eb2249a1f5` | documented-scorable | yes, if check accepted |
| 2027-05-07T23:59:00Z | `03c40f99e821` | documented-scorable | yes, if check accepted |
| 2027-05-07T23:59:00Z | `db4814f76f17` | documented-scorable | yes, if check accepted |
| 2027-05-07T23:59:00Z | `fa7cb78935a0` | documented-scorable | yes, if check accepted |
| 2027-05-08T23:59:00Z | `f6ed9d6cda14` | documented-scorable | yes, if check accepted |
| 2027-05-09T23:59:00Z | `1a2bea5afe05` | documented-scorable | yes, if check accepted |
| 2027-05-13T23:59:00Z | `7911cb0bba91` | documented-scorable | yes, if check accepted |
| 2027-05-13T23:59:00Z | `8b562731ca76` | documented-scorable | yes, if check accepted |
| 2027-05-16T04:00:00Z | `5a06a7c9099c` | documented-scorable | yes, if check accepted |
| 2027-05-16T04:00:00Z | `adebd6ac9576` | documented-scorable | yes, if check accepted |
| 2027-05-24T23:59:00Z | `c63f057acdfb` | documented-scorable | yes, if check accepted |
| 2027-05-31T23:59:00Z | `db649299d697` | documented-scorable | yes, if check accepted |
| 2027-06-02T15:00:00Z | `11a9d770a277` | documented-scorable | yes, if check accepted |
| 2027-06-02T23:59:00Z | `8b0152680648` | documented-scorable | yes, if check accepted |
| 2027-06-03T23:59:00Z | `c1a5a1729ba5` | documented-scorable | yes, if check accepted |
| 2027-06-06T04:00:00Z | `d9a0f843292a` | documented-scorable | yes, if check accepted |
| 2027-06-06T23:59:00Z | `cf65671729ca` | documented-scorable | yes, if check accepted |
| 2027-06-07T04:00:00Z | `7b9f73bf133a` | documented-scorable | yes, if check accepted |
| 2027-06-14T23:59:00Z | `ef18058aa996` | documented-scorable | yes, if check accepted |
| 2027-06-20T23:59:00Z | `c4aee16a10ed` | documented-scorable | yes, if check accepted |
| 2027-06-22T04:00:00Z | `f589e24e614a` | documented-scorable | yes, if check accepted |
| 2027-06-23T23:59:00Z | `ac0139ee0fad` | documented-scorable | yes, if check accepted |
| 2027-06-30T04:00:00Z | `41e692481152` | documented-scorable | yes, if check accepted |
| 2027-06-30T23:59:00Z | `07e8df58ce4d` | documented-scorable | yes, if check accepted |
| 2027-06-30T23:59:00Z | `4968f59cd776` | documented-scorable | yes, if check accepted |
| 2027-06-30T23:59:00Z | `53235fd3863f` | documented-scorable | yes, if check accepted |
| 2027-06-30T23:59:00Z | `8e7e761410a1` | documented-scorable | yes, if check accepted |
| 2027-06-30T23:59:00Z | `bdfbaf678449` | documented-scorable | yes, if check accepted |
| 2027-06-30T23:59:00Z | `df523fc07525` | documented-scorable | yes, if check accepted |

Source of truth is named per record category exactly as in B44 §2
(imported from the B44 tool so the months cannot drift): the
locked record's own `sourceOfTruth` governs the lookup for
documented records (presence verified for all 36 Apr–Jun locked
records; text never echoed). Only documented binary acceptances
earn gate N today — in Apr–Jun that is every record due, if its
executed check is accepted.

## 3. Cumulative Jan–Jun gate50 supply, with gate20 cross-check

Cumulative deadline-due supply (January included — cumulative
means cumulative), all six B40 scenarios. The gate20 columns
reproduce B40/B47 from the same supplied set; the tool runs
B47's `buildFebMarReadiness` over the identical records/options
and refuses the whole report on any disagreement in supplied
partition or per-scenario gate20 supply/buffer/earliest-20th,
so Jan–Mar and Apr–Jun accounting cannot silently drift.

| Scenario | Cum. Jan 31 | Cum. Feb 28 | Cum. ≤Mar 17 | Cum. Mar 31 | Cum. Apr 30 | Cum. May 31 | Cum. Jun 30 (Jan–Jun) | gate20 buffer / earliest 20th | gate50 buffer / earliest 50th | Gate-countable total |
|---|---|---|---|---|---|---|---|---|---|---|
| **Seeds excl. + flagged excl. (B37 Option A, today)** | **7** | **17** | **28** | **28** | **34** | **47** | **64** | **8 / 2027-03-13** | **14 / 2027-06-03** | **64** |
| Seeds excl. + flagged strawman (B37 C, hyp.) | 10 | 21 | 32 | 33 | 39 | 52 | 69 | 12 / 2027-02-15 | 19 / 2027-05-16 | 64 |
| Seeds excl. + flagged contemporaneous (B37 B, hyp.) | 10 | 21 | 32 | 33 | 39 | 52 | 69 | 12 / 2027-02-15 | 19 / 2027-05-16 | 69 |
| Seeds countable (hyp.) + flagged excl. (A) | 7 | 18 | 31 | 31 | 37 | 50 | 67 | 11 / 2027-03-01 | 17 / 2027-05-31 | 68 |
| Seeds countable + flagged strawman (both hyp.) | 10 | 22 | 35 | 36 | 42 | 55 | 72 | 15 / 2027-02-15 | 22 / 2027-05-13 | 68 |
| Seeds countable + flagged contemporaneous (both hyp.) | 10 | 22 | 35 | 36 | 42 | 55 | 72 | 15 / 2027-02-15 | 22 / 2027-05-13 | 73 |

Every row reconciles with B40 §2 (Option A Jan–Jun 64, gate20
buffer 8 / earliest 2027-03-13, gate50 buffer 14 / earliest
2027-06-03; strawman rows 69/19/2027-05-16 with strawman-only 5
earning no gate credit; seeds-countable 67/17/2027-05-31) and
with B47 §3 at the ≤2027-03-17 column. No discrepancy was found;
nothing historical needed correction or annotation. Under
Option A the arithmetic path is cumulative 7, 17, 28, 34, 47, 64
by month-end (28 also at Mar 31 — the only March record after
the gate20 window is the flagged 2027-03-31 record, excluded
under Option A): 47 documented due by 2027-05-31, so the 50th
documented deadline is the third June record,
2027-06-03T23:59:00Z (`c1a5a1729ba5`) — **the cumulative gate50
crossing date under today's accounting is 2027-06-03**, in June,
not May. **Void buffer 14**: up to 14 accepted void/tie outcomes
among the 64 Option A records due Jan–Jun can be absorbed and
still leave 50 binary resolutions possible; voids/ties are
accounted only and never inflate supply or resolved N. The
seed-countable row's gate-countable total (68) exceeds its
Jan–Jun supply (67) by the 2028 seed, which is outside the
gate50 window; its 50th lands exactly on 2027-05-31. Supply is
deadline arithmetic, not executed resolutions and not a gate
pass: resolved N=0 in every row. Hypothetical rows change
nothing until the owner decisions are recorded before each
record's deadline (§4).

## 4. Decision clocks — all expire before the Apr–Jun window

- **B37 (flagged-5):** a sidecar decision must be recorded
  strictly before each flagged record's deadline. The first
  flagged deadline overall is **2027-01-18** (January, B44 §4);
  the five flagged deadlines are 2027-01-18, 2027-01-27 ×2,
  2027-02-15 and 2027-03-31 — **none falls in Apr–Jun**, so
  every B37 clock for Jan–Jun supply expires before the Apr–Jun
  window opens. After a deadline passes, only exclusion
  accounting remains for that record. Fail-closed exclusion
  applies meanwhile (Option A row above); Apr–Jun supply itself
  is unaffected either way because no flagged record is due
  there.
- **B33/B34 (seeds):** the four refused-undecided seeds earn no
  gate N and no comparator credit until an owner decision is
  recorded strictly before each seed deadline: 2027-02-28
  (checkAt 2027-03-01), 2027-03-17 ×2 (checkAt 2027-03-18) and
  2028-02-29 (checkAt 2028-03-01) — **none falls in Apr–Jun**.
  The three 2027 seed clocks likewise expire before April.
- **Source-ineligible:** none due in Apr–Jun; the single such
  record is January's (B44). It never counts, in any scenario.

No owner decision is made or recorded by this milestone. The
practical consequence: by 2027-04-01 the Jan–Jun gate50 supply
under every scenario is already fixed by decisions taken or
expired in Jan–Mar; Apr–Jun adds 36 documented records whose
checks simply execute as their deadlines pass.

## 5. Executed-check completeness rules (B27 validator, reused)

`tools/apr-jun-resolution-readiness.js` reuses
`tools/resolution-check-packet.js` (B27) unchanged for documented
+ flagged locked records, then overlays gate-N accounting —
identical refusals to B44 §3/B47 §5: early, incomplete, uncited
void/tie, duplicate, future-dated and selective-exclusion checks
are refused and never counted; the selective-exclusion batch
covers every due locked record supplied (Jan–Mar included), so
no due record can be skipped to inflate an Apr–Jun gate claim.
Flagged acceptances are accounted only until the B37 decision;
seed/source-ineligible checks submitted to this gate path are
refused for gate accounting. Fail-closed inputs: explicit `asOf`
and explicit B36 flagged set (pinned count) required; duplicate
ids, indeterminate classification, backdated snapshots and
records claiming resolved state without a validated executed
check are refused; per-month, combined and supplied partitions,
by-date counts, cumulative monotonicity, scenario decomposition,
signed void buffers and the B47 gate20 cross-check must all
reconcile before `ok:true`. Output is counts, dates, categories
and 12-char id hashes only — raw ids embedded in underlying
messages are sanitized to idHash form.

## 6. Tool and tests

```
node tools/apr-jun-resolution-readiness.js readiness <input.json>
  # input: {records, asOf, flaggedIds, expectedFlaggedCount?}
node tools/apr-jun-resolution-readiness.js validate <input.json>
  # input: {records, checks, asOf, flaggedIds,
  #         expectedFlaggedCount?}
```

Exit 0 only when ok (and, for validate, complete — every due
documented/flagged record accounted); 1 refused/incomplete; 2
usage/parse. `tests/b48-apr-jun-resolution-readiness.test.js`
(synthetic fixtures only, mirroring the Jan 11 + Feb 12 + Mar 14
+ Apr 6 + May 13 + Jun 17 shape and the 2028 seed): per-month/
combined partition and due list with no proposition/source/raw-id
echo and nothing resolvable early; cumulative Jan–Jun gate50
scenarios exact (Option A 7/17/28/28/34/47/64, buffer 14,
earliest 50th 2027-06-03; gate20 buffer 8, earliest 20th
2027-03-13, reconciled with B47; seeds-countable 67/17/
2027-05-31; strawman 69/19 with no gate credit); B37 clock
2027-01-18 and seed decision deadlines, none in Apr–Jun;
mutation tests (50th-record deadline slip moves supply/buffer/
crossing; flagged/seed deadlines moved into Apr–Jun move the
partition but not gate-countable; comparator/flagged-set
mutations refused); fail-closed inputs; documented counts while
flagged is accounted-only and seed/source-ineligible checks are
refused for gate; B27 early/incomplete/uncited-void/duplicate/
future/selective refusals inherited; CLI exit codes; this doc's
pins.

## 7. Limits and undo

- Readiness is not resolution: it proves no prediction accurate,
  executes no check, secures no labeller, meets no gate and
  moves no rating. Completeness validation cannot prove the
  named source says what the checker claims; that remains a
  human/independent verification step.
- The tool trusts the supplied B36 flagged set and metadata
  classification; run B36/B37 provenance alongside it for a gate
  report. Gate B stays FAIL/BLOCKED (cohort 51/60, queue 60,
  resolved N=0, labellers unsecured).
- Not pushed, not deployed, nothing published; production and
  the frozen grader untouched. Undo: revert the B48 commit /
  delete branch `milestone/b48-apr-jun-readiness`;
  `MILESTONE-REGISTER`, `MORNING_REVIEW` and deploy-prep docs
  were not edited (coordinator integrates).
