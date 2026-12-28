# A88 — DS-08 owner-review packet generator (counts only, read-only)

Status: implemented on branch, **not deployed/published**. Rating
**3.8/5 frozen**; frozen grader unchanged; production untouched.
Same-model work is not independent verification.

## The gap

A64 triage and A66 protection established the DS-08 position:
**60 pending** against the ≥50 escalation threshold, **57/60
protected** (cohort-accounted and/or exempt), **expiry candidates
0** — so expiry cannot clear DS-08 at all. What was missing was a
single decision packet for the owner: the counts, the exact
arithmetic of each way out, and what each option does *not* do,
computed deterministically from the queue and ledger instead of
hand-carried between docs.

## What it does

`tools/ds08-owner-packet.js` — pure, deterministic, offline:

```
node tools/ds08-owner-packet.js <queue.json> <intake-ledger.jsonl> \
  [--exempt-ids <ids.json|ids.txt>] [--as-of <ISO>] \
  [--intake-per-day <n>] [--format json|text|both]
```

- **Counts only**: pending total, protected/unprotected split
  (cohort-derived, exempt-derived, both), age buckets, `reviewBy`
  buckets (past-due / due windows / missing / invalid), expiry
  candidates vs protected-past-window, cohort included/excluded
  against target 60 / minimum 48. Claim text, ids and hashes are
  read solely to derive protection and never echoed (pinned by
  test, including a no-hex64 scan of JSON and text output).
- **Protection exactly as A66**: derived from the intake ledger
  only after full hash-chain verification; a broken or empty
  ledger **refuses the whole packet** (`ok:false`, no counts, no
  options) — never partial protection that looks complete.
- **Subject breakdown** uses category labels only when every
  present subject is in the controlled vocabulary (the
  `queue_store` SUBJECTS enum: crypto, health, history, money,
  news, other, product, science, technology). Any
  out-of-vocabulary (free-text) subject refuses that breakdown
  with counts of present/missing/out-of-vocabulary; the value
  itself is never echoed. No subject field → breakdown reported
  unavailable, not invented.
- **Four owner options**, each with arithmetic, consequence, and
  explicit "does not" list; none is recommended silently:
  - **(a) Review/release oldest-first, net ≥11** at 60/50
    (pending must reach 49; gross releases needed grow by intake
    while review runs). At least 8 of the 11 must come from the
    protected pool, since only 3 pending are unprotected and
    expiry candidates are 0. **Releasing cohort-accounted
    records has cohort-integrity consequences** (intake records
    must not be orphaned) requiring an explicit owner decision —
    the packet selects no records and does not recommend this
    silently. It also does not publish anything by itself: the
    **human-publication gate** still decides each record.
  - **(b) Raise the DS-08 threshold** (warn-only): minimum 61 to
    de-escalate now, but the queue keeps growing at ≤6/day
    (projected 102 in 7 days, 240 in 30 days at that rate with
    zero releases) and re-escalates against any fixed threshold.
    Reduces the backlog by zero.
  - **(c) Pause scanner intake**: pending stays at 60, DS-08
    stays escalated, net ≥11 still required. Cohort stalls at
    51/60 included (3 excluded) — the 48 minimum is already met,
    the 60 target (9 short) is put at risk while paused.
  - **(d) Do nothing**: queue grows ~6/day (66 in 1 day, 102 in
    7 days), DS-08 stays escalated, and the net reduction
    eventually required grows with it (53 in 7 days). Expiry
    does not offset growth while candidates are 0.
- Growth projections are arithmetic at an assumed intake rate
  (default 6/day, `--intake-per-day` to vary), not forecasts.

## Real-queue run (2026-12-28, counts only)

Read-only against the workspace queue + intake ledger (6 exempt
ids supplied from the expiry policy); queue file hash unchanged
before/after; real output not committed:

- 60 pending, 0 other-status/malformed, reconciles. Protected
  **57/60** (cohort-derived 54, exempt-derived 6, both 3),
  unprotected 3, **expiry candidates 0**, protected past the
  3-day window 37.
- Age: 0-1d 6 / 2-3d 12 / 4-7d 18 / 8d+ 19 / undated 5.
  `reviewBy`: past-due 0, due in 4-7d 18, due 8d+ 36, missing 6.
- Subject breakdown available (all 60 in vocabulary):
  crypto 22, money 2, news 27, technology 9.
- Cohort 51/60 included, 3 excluded, 48 minimum met, 9 short of
  target. DS-08 escalated, over by 10, net reduction to clear 11,
  minimum 8 of those from the protected pool.

## Hard limits

- **Read-only, no write mode at all**: the tool releases,
  archives, expires and publishes nothing; the CLI has no
  output-file option and refuses write/output flags (pinned by
  test, including a source scan for filesystem write calls).
- The CLI refuses any input (queue, ledger, exempt list) located
  inside this repository — queue/ledger data must never be
  committed. Real output is never committed either.
- An unreadable queue or broken ledger is refused, never reported
  as empty or DS-08-clear.
- Counts prove nothing about claim quality, cohort readiness, or
  any gate. The packet makes the owner decision countable; it
  does not make it. Clearing DS-08 still needs owner
  review/release (net ≥11) or an owner policy change.

## Tests

`tests/a88-ds08-owner-packet.test.js` (synthetic records only,
temp dirs): 60-pending packet counts mirroring the A66 shape
(57 protected / 3 unprotected / expiry 0), age and `reviewBy`
buckets, subject breakdown from the controlled vocabulary,
free-text subject refusal without echo, broken-ledger whole-packet
refusal, option arithmetic (net 11, minimum-from-protected 8,
growth projection, threshold 61, pause cohort stall),
counts-only pin over JSON and text, determinism, non-escalated
arithmetic, CLI read-only / no-write-mode / in-repo refusal, and
doc/limit pins.
