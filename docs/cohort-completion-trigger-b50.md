# B50 — Cohort completion + sealing trigger readiness (counts only)

Status: cohort **51/60 included, 3 excluded** (54 intake records;
counts as of **2026-12-27**, run read-only 2026-12-28 — no cohort
or queue content was inspected or is communicated here); queue
**60 draft-awaiting-Tyson**; **9 more included** to target;
**48-minimum met** (surplus 3); resolved **N=0**, nothing
resolved; labellers **unsecured (owner-blocked)**, nobody
contacted; rating **3.8/5** frozen. Nothing here intakes, labels,
seals for real, scores, publishes, deploys or pushes; the frozen
grader is unchanged; prediction-ledger files stay workspace-only.
Same-model work is not independent verification.

Tool: `tools/cohort-completion-trigger.js` — pure, deterministic,
offline, **counts only**. It adds the intake-projection layer
B29 (`docs/cohort-sealing-readiness-b29.md`, sealing state
machine) and B43 (synthetic sealing dry run) do not carry: daily
intake scenarios at the ≤6 records/scan-day cap, exclusion
sensitivity, earliest/latest **bound** dates to 60, and the
2027-02-15 deadline arithmetic. Trigger evaluation, hash-bound
owner authorization, sealing order and role separation are
delegated to B29's own arithmetic, so the pre-registered bars
have exactly one implementation. Input is an allowlist (counts,
dates, role ids, timestamps, sha256 hashes) checked field by
field at every nesting level; claim text, propositions, per-case
labels, label fields, passages, grades and arm outputs are
refused whole. Inconsistent counts fail closed, never repaired.
CLI: `node tools/cohort-completion-trigger.js assess <input.json>`
(exit 0 unless BLOCKED, 1 blocked, 2 usage/parse). Real read-only
run for this packet: `{included:51, excluded:3, intakeRecords:54,
queueCount:60, asOf:"2026-12-27"}` → phase `INTAKE_TO_60`,
state `INTAKE_OPEN_MINIMUM_MET`, exit 0, one warning (roles not
supplied — labellers unsecured stays owner-blocked).

## 1. Bounds to 60 — cap arithmetic, not forecasts

9 included remain; at most 6 records/day can be intaken, so 60
**cannot** be reached on the next scan day (51 → 57 at best).
Assuming consecutive scan days from the next intake day
2026-12-28 (a skipped day slips every date day-for-day):

- **Earliest bound: 2026-12-29** — ceil(9/6) = 2 scan days
  minimum. Finishing in 2 days requires 3–6 included on day one
  (≤2 on day one makes 9 unreachable in two days) and, across a
  full 12-record two days, at most 3 exclusions.
- **Unconditional latest bound: unbounded.** Skipped scan days,
  zero-included days or all-excluded days can delay completion
  indefinitely; the cap bounds only the earliest date. Any
  finite "latest" date without a stated floor would be a
  forecast dressed as arithmetic, so the tool returns
  `date: null, bounded: false` with that reason.
- **Conditional latest bounds** (latest date *only if* at least
  the stated floor is included on every consecutive day):
  ≥1/day → **2027-01-05** (9 days); ≥2/day → 2027-01-01;
  ≥3/day or ≥4/day → 2026-12-30; ≥5/day or ≥6/day → 2026-12-29.
  No inclusion rate is estimated and no probability assigned;
  the observed 51/54 inclusion to date is **not** extrapolated.

Exclusion sensitivity at the full cap (additional exclusions
before the 60th included case; records needed = 9 + e; days =
ceil((9+e)/6)):

| Additional exclusions e | Records needed | Min scan days | Earliest bound |
|---|---|---|---|
| 0–3 | 9–12 | 2 | 2026-12-29 |
| 4–9 | 13–18 | 3 | 2026-12-30 |
| 10–15 | 19–24 | 4 | 2026-12-31 |
| 16–21 | 25–30 | 5 | 2027-01-01 |

The tool emits the full 0..21 table row by row; each block of 6
further exclusions costs exactly one more scan day at the cap.
Per-day scenarios (full-cap day with x exclusions → 6−x
included/day): x=0 → 2 days, 2026-12-29; x=1 → 2 days,
2026-12-29; x=2 or 3 → 3 days, 2026-12-30; x=4 → 5 days,
2027-01-01; x=5 → 9 days, 2027-01-05; x=6 → **unbounded**
(zero included/day never reaches 60). Caller-supplied scenarios
(`{name, recordsPerDay ≤ 6, exclusionsPerDay}`) get the same
treatment; a scenario above the cap is refused, not clamped.

## 2. Trigger state machine (51 → 60 → sealing)

| Phase | Guard to enter | Intake |
|---|---|---|
| `INTAKE_TO_60` (**now: 51**) | included < 60 | consecutive only, 9 to target |
| `STOPPED_AT_60_CHECK_PENDING` | included reaches exactly 60 | **stopped that moment, mid-batch if necessary, unconditionally** |
| `STOPPED_AT_60_NO_EXTENSION_SEALING` | blind check hashed, trigger not met — or owner declines extension in writing | stopped for good |
| `AWAITING_OWNER_AUTHORIZATION` | blind check hashed, trigger met, no authorization record | **stopped — a met trigger authorizes nothing by itself** |
| `EXTENSION_INTAKE_AUTHORIZED` | hash-bound owner authorization, maxIncluded ≤ 84 | consecutive only to maxIncluded |
| `EXTENSION_COMPLETE_SEALING` | included = maxIncluded | stopped for good; no second check |
| `SEALED_READY_FOR_ARMS` | sealing order complete (below) | stopped |
| `BLOCKED` | any refusal in §5 | stopped; written resolution first |

**Stop-at-60 is unconditional:** excluded cases never count
toward 60 and are never swapped post-hoc; the remainder of the
batch that reaches 60 is not intaken to fill the batch or drift
toward 84; extension cases are never pre-collected. Included
>60 without a valid authorization, above an authorized
maxIncluded, or above the hard cap **84** is BLOCKED — never
retro-authorized by the tool, arms must not run.

## 3. Blind extension check + hash-bound authorization

Run once, at exactly 60, by the **evaluator** (not intake,
scorer or tuner), from aggregate counts only, **hashed before
any arm output is seen** (`armsSeenBeforeHash` must be false);
only the trigger verdict is reported outward, counts stay
evaluator-held. **Trigger (pre-registered, strict):** extend
only if **any label class count < 8** OR **any subject share >
60%** — a class of exactly 8 and a share of exactly 60%
(36/60) do not trigger; 7 and 37/60 do. Aggregate sums not
accounting for every included case exactly once are refused,
as is a check at any count other than 60.

**Never self-authorize:** extension additionally requires an
owner authorization record naming the `ownerAuthorizer`,
timestamped at/after the hashed check, binding
`extensionCheckHash` exactly, with `maxIncluded` in (60, 84].
Authorization without a met trigger, by the wrong person
(including intake/scorer/tuner authorizing their own run),
before the hash, unbound, or past 84 is refused whoever asks.
The tool reports `selfAuthorized: false` always; the owner
decides. Declining extension is always permitted.

## 4. Sealing order and role separation

Sealing order (every supplied timestamp pair checked, inversion
refused): intake stopped → case list frozen/hashed → extension
check hashed → **labels sealed → kappa recorded
pre-adjudication → adjudication sealed → only then arm outputs
seen**, strictly after every prior step. Arm outputs seen with
unsealed labels burns the cohort for arm comparison;
adjudication without recorded kappa is refused. B43 already
walked this chain end-to-end on synthetic cases; B50 changes
none of it and seals nothing for real.

Roles: **intake != labeller != scorer != tuner**, pairwise, on
named role ids; labeller1 != labeller2; adjudicator distinct
from both labellers; evaluator distinct from intake/scorer/
tuner; owner authorizer never intake/scorer/tuner. Unnamed
roles are reported unverified — labellers remain **unsecured
(owner-blocked)** until two independent labellers + a distinct
adjudicator are actually secured. Agents, AI and same-model
reviewers are not labellers; nobody is contacted by this tool.

## 5. Deadline arithmetic — 2027-02-15

The pre-registered deadline binds the **48-minimum**, not the
60 target (B2). As of 2026-12-27: minimum met with surplus
51 − 48 = **3**, **50 days** before the deadline, so
minimum-by-deadline is verifiable from these counts. Slack
arithmetic for the target (measurement only — reaching 60
after 2027-02-15 breaks no deadline stated here, reaching it
before passes no gate): 50 intake days from 2026-12-28 to
2027-02-15 inclusive; 9/50 = 0.18 included/day would suffice;
at the full cap the window absorbs up to 50×6 − 9 = 291
additional exclusions; the latest next-intake start that could
still reach 60 by the deadline at full cap with zero exclusions
is 2027-02-14 (2 scan days). Counts dated after the deadline
with the minimum met draw a warning (counts alone cannot prove
it was met *by* the deadline); below 48 after the deadline is
BLOCKED pending owner/protocol review.

## 6. Queue DS-08 interaction — sealing does not clear it

Queue 60 is **10 over** the DS-08 threshold (≥50); clearing
needs a net reduction of **11** (60 → 49). The queue is a
separate ledger from cohort intake: stop-at-60, the blind
check and sealing release, archive and expire **nothing**
(`queueChangeFromCohortSealing: 0`, queue after sealing still
60 if nothing else changes), so **sealing does not clear
DS-08**. Expiry cannot clear it where expiry candidates are 0;
clearing needs owner review/release or a policy change, and
nothing auto-publishes. If scans keep drafting after cohort
intake stops, the queue can keep growing past 60 unless
scan/queue policy changes — an owner decision this packet does
not make. Queue relief must never be assumed from cohort
completion, and queue archiving must never delete or orphan
cohort intake records.

## 7. Failure modes (all fail closed, none silently repaired)

- **Content/label smuggling:** any non-allowlisted field at any
  level (top, scenario, roles, check, authorization, sealing)
  refused field by field.
- **Inconsistent counts:** `intakeRecords ≠ included + excluded`,
  non-integer/negative counts, impossible or misordered dates
  (`nextIntakeDate` before `asOf`) — BLOCKED.
- **Cap breach in a scenario:** `recordsPerDay > 6` refused,
  never clamped to the cap.
- **Over-intake:** >60 unauthorized, >maxIncluded, >84 — BLOCKED.
- **Non-blind/miscounted check, self-authorization, sealing
  inversion, role collision:** as B29 §6, via B29 arithmetic.
- **Forecast laundering:** no rate, probability or unconditional
  latest date is emitted; conditional bounds carry their floor.

## 8. Limits and undo

- Counts/dates/role-ids/timestamps/hashes only; synthetic
  fixtures only in tests. Bounds prove no label correct, no arm
  superior, no gate met; resolved N=0 and rating 3.8/5
  untouched; Gate B stays FAIL/BLOCKED (labellers unsecured).
- Hash format and timestamp order are checked; hash *contents*
  and anchoring receipts remain owner/evaluator verification
  (A7 decision open). Consecutive-scan-day bounds slip
  day-for-day with skipped days; actual scan cadence is an
  operational fact this tool does not observe.
- Not merged, not pushed, not deployed, nothing published,
  nobody contacted, no intake or sealing performed. Undo:
  revert the B50 commit / delete branch
  `milestone/b50-cohort-trigger`; no other file depends on it
  (it depends on B29's tool, which is unchanged).
