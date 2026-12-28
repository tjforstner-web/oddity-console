# B51 — Unified Gate B counts-only cross-check

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification; zero VERIFIED rows until independently
checked). Gate B: **FAIL/BLOCKED**, blockers named in §2. Rating
**3.8/5** frozen; frozen grader/scoring unchanged; **resolved
N=0**; cohort 51/60; queue 60 pending; labellers unsecured
(owner-blocked). Nothing here locks, resolves, labels, scores,
publishes, deploys, pushes, contacts or spends: **nothing is
resolved** and **nothing is labelled** by this milestone, and
**no real content was opened** — every figure below is counts
only, taken from the published B49/B50/A88 docs. Earliest dates
are **bounds, not forecasts**. A consistent count set is not a
gate pass, not accuracy, not learning and not native
intelligence.

## 1. What it cross-checks

`tools/gate-b-crosscheck.js` takes the three published
counts-only accountings as supplied counts/dates and refuses the
whole cross-check on any disagreement, so no fourth accounting
exists to drift:

- **B49 partition** (`docs/resolution-operations-calendar-b49.md`):
  **74 = 64** documented + 5 flagged + 4 refused seeds + 1
  source-ineligible (+ 0 owner-excluded), **eligible 73**,
  **resolved N=0**, **gate20 buffer 8** (supply 28, earliest bound
  **2027-03-13**), **gate50 buffer 14** (supply 64, earliest
  bound **2027-06-03**). Checked: partition sums to the total;
  eligible both as total − source-ineligible − owner-excluded and
  as documented + flagged + refused seeds; resolved N never
  exceeds documented (only documented binary acceptances count);
  buffer = supply − target for both gates; supply never exceeds
  documented (flagged/seed/source-ineligible records earn no gate
  N); gate targets equal B49's exported constants; gate20 supply
  ≤ gate50 supply; earliest bounds ordered and not in the past
  while their gate is unmet.
- **B50 cohort** (`docs/cohort-completion-trigger-b50.md`):
  **51/60** included, 3 excluded, 54 intake, **48-minimum met**
  (surplus 3), 9 to target, earliest bound **2026-12-29**.
  Cohort arithmetic is delegated to B50's own
  `assessCompletionTrigger` (reuse, not re-derivation): supplied
  `toTarget`, `minimumMet` and `earliestBoundDate` must match
  B50's output exactly, and target/minimum must agree across the
  B50 and A88 constants. Intake = included + excluded.
- **A88 queue** (`docs/ds08-owner-packet-a88.md`): **60 pending**,
  **57 protected** / 3 unprotected, **expiry candidates 0**,
  DS-08 threshold 50. Checked: protected + unprotected = pending;
  expiry candidates never exceed unprotected; threshold agrees
  across the A88 and B50 constants; the queue count shared by B50
  and A88 is identical in both; A88's cohort included/excluded
  match B50's; and where the protection derivation is supplied
  (cohort-derived 54 + exempt-derived 6 − both 3 = 57 protected)
  it must reconcile, with cohort-derived equal to B50 intake
  records — all three derivation counts together or none.

The B49 total (74), B50 intake (54) and A88 pending (60) are
separate ledgers and are never summed into one another; the
cross-checks above are the only bridges between them. B49/A88
figures arrive as counts because their tools need record-level
input this milestone must not open, so they are checked for
internal arithmetic consistency and cross-ledger agreement only —
counts alone cannot re-derive them, and this tool never claims
they do.

## 2. Verdict and named blockers

Canonical run (`node tools/gate-b-crosscheck.js canonical`):
counts consistent, Gate B **FAIL/BLOCKED** with seven named
blockers:

1. `resolved-n-below-gate20` — resolved N=0 < 20; supply 28,
   buffer 8, earliest bound 2027-03-13 (bound, not a forecast).
2. `resolved-n-below-gate50` — resolved N=0 < 50; supply 64,
   buffer 14, earliest bound 2027-06-03 (bound, not a forecast).
3. `flagged-records-earn-no-gate-n` — 5 flagged-undocumented
   records earn no gate N until the B37 sidecar decision is
   recorded before each deadline.
4. `refused-seeds-earn-no-gate-n` — 4 refused-undecided seeds
   earn no gate N until the B33/B34 owner decision.
5. `cohort-below-target` — cohort 51/60, 9 to target; earliest
   bound 2026-12-29 at the daily cap (bound, not a forecast);
   48-minimum met (surplus 3), so the minimum is not a blocker.
6. `labellers-unsecured` — independent labellers unsecured
   (owner-blocked); nobody is contacted by this tool.
7. `queue-ds08-escalated` — queue 60 pending ≥ threshold 50; net
   reduction 11 to clear, at least 8 from the protected pool;
   expiry candidates 0 cannot clear it; cohort sealing changes
   the queue by 0.

Even a synthetic input with every blocker cleared earns only
**COUNTS-CONSISTENT-ONLY**, never a pass: counts cannot prove
label correctness, resolution quality or labeller independence.
A `labellers.secured` claim with fewer than 2 labellers or no
adjudicator is refused; adequate counts still prove nothing
about independence.

## 3. Input discipline (fail closed)

Input is a strict allowlist of counts, dates and two booleans,
checked field by field at every nesting level. Any other field —
claim, label, proposition, text, passage, grade, source, id,
hash, anything — is refused whole and its value is never echoed;
arrays (per-record lists) are refused everywhere. Non-integer or
negative counts, missing required counts, invalid or misordered
dates, and every arithmetic inconsistency in §1 fail closed:
refused, never silently repaired, clamped or rounded. Ledger
files are never read and never committed; the CLI has no write
mode.

```
node tools/gate-b-crosscheck.js canonical
node tools/gate-b-crosscheck.js check <counts.json>
```

Exit 0 = counts cross-check consistent (the Gate B verdict in
the output may still be FAIL/BLOCKED — exit 0 is never a gate
pass); 1 = refused/inconsistent; 2 = usage/parse.

## 4. Tests

`tests/b51-gate-b-crosscheck.test.js` (synthetic mutation
fixtures only: canonical published counts, then mutated):
canonical cross-check with the exact seven blockers and every
figure in §1; each B49 partition, gate-supply/buffer/date, B50
cohort (via B50 reuse) and A88 queue figure mutated and refused;
content/label/claim fields refused at every nesting level
without echoing values; arrays and non-count types refused;
labeller-shape refusal; consistent synthetic progress (queue
cleared, gate20 reached, everything cleared) moving blockers
without ever awarding a pass; CLI exit codes and no-write-mode
source scan; this doc's pins.

## 5. Limits and undo

- Counts consistency proves no prediction accurate, no label
  correct, no labeller independent and no gate met. Bounds say
  when something *cannot* happen before; they assign no rate and
  no probability. Resolved N, the 3.8/5 rating and the frozen
  grader are untouched; nothing is resolved, nothing is
  labelled, nobody is contacted.
- The tool trusts the supplied counts' provenance: it proves the
  three accountings agree with each other, not that any one of
  them was derived correctly from real records. That derivation
  stays with B49/B50/A88 and their own verification.
- Not pushed, not deployed, nothing published; production
  untouched. Undo: revert the B51 commit / delete branch
  `milestone/b51-gateb-crosscheck`; `MILESTONE-REGISTER`,
  `MORNING_REVIEW` and deploy-prep docs were not edited
  (coordinator integrates).
