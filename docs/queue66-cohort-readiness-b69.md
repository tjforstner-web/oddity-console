# B69 — Queue-66 / cohort-completion readiness refresh (counts only)

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification). Gate B: **FAIL/BLOCKED**, blockers
named in §4. Rating **3.8/5** frozen; frozen grader/scoring
unchanged; production untouched; **nothing deployed, published
or pushed**. Counts as supplied 2026-12-28 ~09:05 ET: morning
scan added **6 drafts**, queue **60 → 66 pending**
draft-awaiting-Tyson, DS-08 escalated (threshold ≥50), expiry
archived **0**, feeds **6/6**, nothing published; cohort
**51 included / 3 excluded** (54 intake), target 60, hard cap
84, 48-minimum met, deadline 2027-02-15, and the 09:35 cohort
logger had **not yet run** for today's 6. **No queue, cohort or
ledger content was opened** — every figure is a supplied count,
date or boolean checked for arithmetic consistency only.
Earliest/growth dates are **bounds, not forecasts**. Counts
alone never PASS; integration is not intelligence, and no
learning, 4.5 or pristine state is claimed.

Tool: `tools/queue66-cohort-readiness.js` — pure, deterministic,
offline, **counts only**, no write mode:

```
node tools/queue66-cohort-readiness.js canonical
node tools/queue66-cohort-readiness.js check <counts.json>
```

Exit 0 = counts consistent (the Gate B verdict in the output may
still be FAIL/BLOCKED — exit 0 is never a gate pass); 1 =
refused/inconsistent; 2 = usage/parse. It reuses, rather than
duplicates, the existing arithmetic: cohort bounds, stop-at-60,
the blind extension check, hash-bound owner authorization,
sealing order and role separation are delegated to B50
(`tools/cohort-completion-trigger.js`, itself delegating to
B29); DS-08/target/minimum constants are cross-checked against
A88 (`tools/ds08-owner-packet.js`) and B50 and refuse on drift.
Input is a strict allowlist of counts/dates/booleans at every
nesting level; content/label/claim fields and arrays
(per-record lists) are refused whole, the field named and its
value never echoed. Inconsistent counts fail closed, never
repaired, clamped or rounded.

## 1. DS-08 at queue 66

- Movement reconciles exactly: 60 previous + 6 new − 0 expiry
  archived − 0 net releases = **66 pending**, **16 over** the
  ≥50 threshold. Clearing DS-08 needs pending ≤49, i.e. a
  **net reduction of 17** (was 11 at 60; today's intake added
  exactly 6 to the requirement).
- **Protection of the 6 new records is UNKNOWN** until the
  cohort logger runs — never assumed protected, unprotected,
  cohort-accounted or exempt. The known pool is the previous
  60: **57 protected / 3 unprotected** (A66/A88). Totals are
  therefore ranges, not point values: protected **57–63**,
  unprotected **3–9**, of 66.
- Release arithmetic across that uncertainty: of the net 17,
  at least **8 must come from the known protected pool** even
  if every new record proves unprotected (at most 9 could come
  from unprotected records), and at least **14 from the
  protected pool** if every new record proves protected.
  Releasing cohort-accounted records has cohort-integrity
  consequences (intake records must not be orphaned) and needs
  an explicit owner decision; the human-publication gate still
  decides each record. This packet selects no records.
- **Expiry still cannot clear DS-08.** Known-pool expiry
  candidates are **0**; new-record candidacy is unknown
  (`expiryCandidatesNewRecords: null`, never assumed), and even
  the ceiling of expiring every protection-unknown record
  removes at most **6 < 17**. Expiry archived today: 0.
- Growth at the ≤6/day cap is bound arithmetic, not a
  forecast: **72 in 1 day, 108 in 7 days, 246 in 30 days** with
  zero releases, and the net reduction then required grows to
  **23 / 59 / 197** respectively.
- Owner options, none recommended silently: **(a)**
  review/release net **≥17** (gross grows by intake while
  review runs; protected-pool floors above); **(b)** raise the
  threshold to at least **67** to de-escalate now (warn-only,
  backlog reduced by zero, re-escalates against any fixed
  threshold while intake continues); **(c)** pause intake
  (pending stays 66, DS-08 stays escalated, net ≥17 still
  required, cohort stalls at 51/60 with the 48-minimum met and
  the 60 target put at risk; today's pending-logging batch must
  still be resolved); **(d)** do nothing (growth bound above;
  expiry does not offset it). Cohort sealing changes the queue
  by **0** — sealing does not clear DS-08.

## 2. Cohort path 51 → 60 with today's batch pending logging

51/60 included, 3 excluded, 54 intake; **9 to target**;
48-minimum met (surplus 3). Today's 6 drafts are the
pending-logging batch: they have already consumed today's
≤6/day cap, so the first intake day in the B50 bound arithmetic
is today (2026-12-28), not a future scan day. If the logger
does not run today, every bound slips day-for-day.

- **60 cannot be reached today**: even if all 6 pending records
  are intaken and included, included reaches at most **57**.
- **Earliest bound: 2026-12-29** — ceil(9/6) = 2 intake days
  (today's batch + one further scan day at the cap, zero
  additional exclusions). Finishing then requires **3–6
  included from today's batch**; ≤2 included today pushes the
  earliest bound to 2026-12-30.
- Today's-batch sensitivity (remaining after today → minimum
  further scan days at the cap → earliest bound): 6 included →
  3 left → 1 day → 2026-12-29; 5 → 4 → 1 → 2026-12-29;
  4 → 5 → 1 → 2026-12-29; 3 → 6 → 1 → 2026-12-29;
  2 → 7 → 2 → 2026-12-30; 1 → 8 → 2 → 2026-12-30;
  0 → 9 → 2 → 2026-12-30. "Not included" covers excluded and
  not-intaken alike; no inclusion rate is estimated and the
  observed 51/54 is not extrapolated.
- Exclusion sensitivity across the whole path (B50 table,
  delegated): 0–3 additional exclusions → earliest 2026-12-29;
  4–9 → 2026-12-30; 10–15 → 2026-12-31; 16–21 → 2027-01-01.
  The unconditional latest bound is **unbounded** (skipped scan
  days, a logger that does not run, zero-included or
  all-excluded days delay completion indefinitely); conditional
  latest bounds carry their included-per-day floor (B50).
- Deadline arithmetic (B50, delegated): the 2027-02-15 deadline
  binds the **48-minimum**, already met with surplus 3, **49
  days** before the deadline, so minimum-by-deadline is
  verifiable from these counts. Target slack only: 50 intake
  days from 2026-12-28 to 2027-02-15 inclusive; 9/50 = 0.18
  included/day would suffice; at the full cap the window
  absorbs up to 291 additional exclusions; latest start that
  could still reach 60 by the deadline at full cap with zero
  exclusions is 2027-02-14. Reaching 60 after 2027-02-15
  breaks no deadline stated here; reaching it before passes no
  gate by itself.

## 3. Sealing trigger — unchanged

Stop intake at **exactly 60** included, mid-batch if necessary,
unconditionally; excluded cases never count toward 60 and are
never swapped post-hoc; extension cases are never
pre-collected. The blind extension check runs once at 60,
evaluator-held, aggregate counts hashed before any arm output:
extend only if **any label class count < 8 OR any subject share
> 60%** (strict). Extension additionally requires a
**hash-bound owner authorization** record (named authorizer,
timestamped at/after the hashed check, binding the check hash
exactly, `maxIncluded` in (60, 84]); a met trigger authorizes
nothing by itself, declining is always permitted, and the tool
never self-authorizes (`selfAuthorized: false`). Sealing order
and role separation are B50/B29's, unchanged: labels sealed →
kappa recorded pre-adjudication → adjudication sealed → only
then arm outputs seen; intake ≠ labeller ≠ scorer ≠ tuner.
Labellers remain **unsecured (owner-blocked)**; nobody is
contacted.

## 4. Separate ledgers and Gate B verdict

Queue pending (66), cohort intake (54) and the prediction
partition (**74 = 64 documented + 5 flagged + 4 refused-
undecided seeds + 1 source-ineligible + 0 owner-excluded**,
eligible 73, **resolved N=0**, gate20 supply 28 / **buffer 8** /
earliest bound 2027-03-13, gate50 supply 64 / **buffer 14** /
earliest bound 2027-06-03) are **separate ledgers, never summed
into one another**; the only bridges are the consistency checks
above. Canonical run: counts consistent, Gate B
**FAIL/BLOCKED** with eight named blockers:
`resolved-n-below-gate20`, `resolved-n-below-gate50`,
`flagged-records-earn-no-gate-n`,
`refused-seeds-earn-no-gate-n`, `cohort-below-target`,
`new-records-protection-unknown`, `labellers-unsecured`,
`queue-ds08-escalated`. Even a synthetic input with every
blocker cleared earns only **COUNTS-CONSISTENT-ONLY**, never a
pass: counts cannot prove claim quality, label correctness,
resolution quality or labeller independence.

## 5. Failure modes (all fail closed)

- Content/label/claim fields or arrays at any nesting level:
  refused whole, value never echoed.
- Arithmetic inconsistencies: queue movement not reconciling;
  known pool ≠ previous pending; unknown count ≠ new drafts
  while the logger has not run (protection assumed); unknown
  carried after the logger ran; expiry candidates exceeding
  known unprotected; intake ≠ included + excluded;
  pending-logging batch ≠ today's drafts or above the cap;
  partition/eligible/buffer/supply inconsistencies; constants
  drifting from A88/B50; intake bound above the ≤6/day cap
  (refused, never clamped); a `labellers.secured` claim with
  fewer than 2 labellers or no adjudicator.
- Over-intake, non-blind check, self-authorization, sealing
  inversion and role collision: B50/B29 refusals, delegated.

## 6. Tests, limits and undo

`tests/b69-queue66-cohort-readiness.test.js` (synthetic mutation
fixtures only: canonical supplied counts, then mutated):
canonical DS-08 arithmetic at 66 (net 17, protected range
57–63, floors 8/14, expiry ceiling 6, growth bound, owner
options), cohort path (max 57 today, earliest bound 2026-12-29,
today's-batch and exclusion sensitivity, deadline arithmetic),
sealing-trigger pins, separate-ledger partition/buffers, the
eight blockers, every inconsistency above refused, content/
label/claim fields refused at every level without echo,
consistent synthetic progress never awarding a pass, CLI exit
codes and no-write-mode source scan, and this doc's pins.

Limits: the tool trusts the supplied counts' provenance — it
proves the accountings agree with each other, not that any one
was derived correctly from real records; that derivation stays
with the scan/logger/A66/A88/B49/B50 and their own verification.
Protection and inclusion of today's 6 stay UNKNOWN until the
logger runs and counts are re-supplied; nothing here releases,
expires, intakes, labels, resolves, seals, publishes, deploys
or pushes, and the frozen grader and 3.8/5 rating are
untouched. Not merged, not registered (coordinator integrates).
Undo: revert the B69 commit / delete branch
`milestone/b69-queue66`; no other file depends on it.
