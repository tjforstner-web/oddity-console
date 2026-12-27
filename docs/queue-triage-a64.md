# A64 — DS-08 draft-queue triage (read-only, counts only)

Status: implemented on branch, **not deployed/published**. Rating
**3.8/5 frozen**; frozen grader unchanged; production untouched.
Same-model work is unverified until independently checked.

## The gap

The draft queue reached **60** (DS-08 escalates at ≥50 pending,
10 over; `docs/gate-b-readiness-b28.md`), but the repo had no
tooling to triage it: counts were hand-carried into docs, and the
split that decides owner action — age, undated, cohort-accounted /
exempt, past the 3-day draft-expiry window — had to be re-derived
by eye. Hand counts drift, and expiry archiving 0 while intake
added 6 (B28 §4) is exactly the kind of split that needs computing
from the file, not remembering.

## What it does

`tools/queue-triage.js` — pure, deterministic, offline:

```
node tools/queue-triage.js <workspace-queue.json> [--as-of <ISO>]
```

- Counts: total / pending / other-status / malformed, by-status,
  pending age buckets (0-1d, 2-3d, 4-7d, 8d+, undated,
  invalid-date, future-dated), cohort-accounted and exempt
  pending, expiry candidates, expired-by-date, review-due
  (`reviewBy` at/past as-of; counted, never treated as expiry),
  missing/duplicate ids. Date field is the real queue schema's
  `filedAt` (55/60 records carry it; 5 are genuinely undated and
  land in the undated bucket — verified counts-only against the
  workspace queue file, sha256 unchanged by the run). Totals reconcile or the output says so.
- DS-08 arithmetic: escalated, over-by, and the **net reduction of 11**
  needed at 60/50 to clear (pending must reach 49; stopping new
  drafts alone does not clear an escalated queue).
- Expiry candidate = pending, past the 3-day window (or past an
  explicit `expiresAt`), and not cohort-accounted and not exempt.
  Cohort-accounted records are never candidates — archiving must
  not orphan cohort intake records (B28 §4). Undated / invalid /
  future-dated records are hygiene flags, never expiry evidence.

## Hard limits

- **read-only**: the tool releases, archives and publishes nothing.
  It contains no write/delete calls (pinned by test), and the CLI
  refuses a queue file located inside this repository — queue data
  must never be committed.
- **counts only**: only allowlisted metadata is read (status, a
  queued/created date, an expiry date, boolean
  cohortAccounted/exempt, id solely to count duplicates). Claim
  content and ids are never echoed (pinned by test).
- An unreadable queue is refused (`ok:false`), never reported as
  empty or DS-08-clear.
- The **human-publication gate** is unchanged: clearing DS-08
  still needs owner review/release (net ≥11 at 60) or an owner
  expiry-policy decision. This tool makes that decision countable;
  it does not make it.
- Real-queue run (2026-12-27, counts only, file sha256 unchanged):
  60 pending, age 0-1d 6 / 2-3d 12 / 4-7d 18 / 8d+ 19 / undated 5,
  37 past the 3-day window, review-due 0. **But no real record
  carries `cohortAccounted`/`exempt` flags**, so those 37 are
  unprotected by flag and may include cohort-accounted records
  tracked elsewhere — the tool now warns about exactly this
  (`protectionFlaggedPending: 0`). Archiving from the candidate
  count alone would risk orphaning cohort records; flagging the
  queue records (or an owner-checked list) is the prerequisite.
- Counts prove nothing about claim quality, cohort readiness, or
  any gate. Cohort and queue remain separate ledgers (B28 §4):
  triaging the queue does not advance the cohort.

## Tests

`tests/a64-queue-triage.test.js` (synthetic records only): DS-08
arithmetic at 60/50 and at the 49/50 boundary, age/expiry buckets
with cohort/exempt/undated protection, malformed/other-status
reconciliation, content/id non-echo, refusal instead of fake-empty,
determinism, CLI read-only + in-repo refusal, doc/limit pins.
