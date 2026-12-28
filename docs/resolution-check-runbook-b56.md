# B56 — Resolution executed-check operations runbook + dry-run validator

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification; zero VERIFIED rows until independently
checked). Rating **3.8/5** frozen; frozen grader/scoring
unchanged; **resolved N=0**; cohort 51/60 included, 3 excluded
(counts only — no cohort claim content was inspected or is
communicated here); queue 60 pending; labellers unsecured
(owner-blocked); **Gate B FAIL/BLOCKED**. Partition (B49/B52):
**74 = 64 documented + 5 flagged + 4 refused-undecided seeds +
1 source-ineligible**; Option A gate20 buffer 8 (earliest 20th
2027-03-13), gate50 buffer 14 (earliest 50th 2027-06-03) —
bounds, not forecasts, and not gate passes.

**Nothing is resolved by this milestone.** No check is executed
early, no outcome is fetched, no owner decision is made or
recorded, and nothing is locked, labelled, scored for real,
published, deployed, pushed, contacted or spent. This is the
operator procedure for the first real resolution checks, plus a
synthetic dry-run validator proving the sequence end to end
before any real date arrives. Real ledger files were not read
or touched for this milestone; every figure below is
counts/dates/id-hashes already published in B44/B49/B52, and
the dry run uses synthetic fixtures only.

## 1. The first checks this runbook governs

January 2027 deadline-due (B44, deadline basis UTC):
**11 = 7 documented-scorable + 3 flagged-undocumented-0.50 +
0 refused-undecided seeds + 1 source-ineligible**.
Gate-countable today: **7**, and only if each check is executed
and accepted. Due at the B44 validation as-of
(2026-12-28T12:00:00Z): **0** — every January record is
`preview-not-yet-due`, none resolvable before its deadline.

| When (UTC) | idHash | Category | What executes | Earns |
|---|---|---|---|---|
| 2027-01-05T17:59:20Z (checkAt; deadline 2027-01-31) | `c3b3cd2b4d55` | source-ineligible | first executed check of the year | reported/accounted only, **never** gate or comparator credit |
| 2027-01-06T12:00:00Z | `dd362b916d51` | documented | first gate-countable deadline | gate N if binary check accepted |
| 2027-01-18T15:00:00Z | `8ee8ea3a0025` | flagged | check executes at/after deadline | accounted only pending B37 (decision strictly before this instant) |
| 2027-01-20 / 01-22 / 01-28 / 01-30 / 01-31 ×2 | per B44 table | documented ×6 | checks at/after each deadline | gate N if binary accepted; cited void/tie accounted only |
| 2027-01-27T15:00:00Z, 2027-01-27T20:00:00Z | `90a0f1f0daa1`, `1ae48f65a092` | flagged ×2 | checks at/after each deadline | accounted only pending B37 (strictly before each deadline) |

The same loop then repeats for every later deadline in the B49
unified calendar (Feb 12, Mar 14, Apr 6, May 13, Jun 17
deadline-due; seeds 2027-02-28, 2027-03-17 ×2, 2028-02-29
execute at their scheduled `checkAt` after the seed deadline).
A check date never moves a deadline, and deadline supply is
never an executed resolution.

## 2. Roles — who checks, who decides, who verifies

- **Checker/operator** executes the lookup against the locked
  source of truth and records every required field at retrieval
  time, named in `checkedBy`. An agent may build the packet,
  run the validators and keep the counts; an agent's
  completeness validation is **not** proof the source says
  what the checker claims.
- **Owner (Tyson)** alone records the B37 flagged-comparator
  decision (strictly before each flagged deadline, first
  **2027-01-18T15:00:00Z**), the B33/B34 seed decisions
  (strictly before each seed deadline), methodology approval
  (B19 draft) before any real scoring, and any publication.
  Silence is never consent; no decision is implied by running
  this runbook.
- **Independent verification** of an executed check (source
  actually says what `outcomeEvidence` claims) is a separate
  human/independent step and has not happened for any record:
  every check remains IMPLEMENTED-UNVERIFIED until then.
  Labellers remain unsecured; nobody is contacted by this
  runbook.

## 3. Source-of-truth and citation requirements (B27, reused)

The locked record's own `sourceOfTruth` governs the lookup for
documented and flagged records; seed and source-ineligible
records use the resolution-ledger record's own check source
(B44 §2). Substituting a more convenient source is a refused
check, however plausible the substitute. Every executed check
record must carry, recorded at retrieval time:

- `predictionId`, `outcome` (`0`, `1`, `"void"` or `"tie"`),
  `executedCheck: true`, and `recordHash` exactly equal to the
  locked record's hash (hash binding — a check against a
  different or edited record is refused);
- `checkedBy`, `checkSource` (the locked source actually
  consulted), `sourceLocator` (URL or archive locator of the
  exact release/page), `sourceRetrievedAt` and `resolvedAt`
  (full ISO timestamps, at/after the deadline — or at/after
  `checkAt` for the source-ineligible/seed checks);
- `outcomeEvidence` (≥ 20 chars: what the source showed);
- rule citation matched to the outcome: binary `0`/`1` requires
  `resolutionRuleCitation` reproducing the locked
  `resolutionTest` exactly (whitespace-normalized); `"void"` /
  `"tie"` requires `ruleCitation` reproducing the locked
  `voidRule` / `tieRule` exactly plus `ruleConditionEvidence`
  (≥ 20 chars) stating how the pre-registered condition
  occurred, and the locked rule must itself authorize that
  outcome.

## 4. Step-by-step executed-check procedure

For each check date, in order. Steps 1–2 may be prepared in
advance; step 3 never executes before the deadline/`checkAt`.

1. **Preview (before the date).** Build the B27 packet
   (`tools/resolution-check-packet.js packet`) with an explicit
   `asOf` and `dueThrough` covering the check, and the B44
   readiness view. Confirm the record is `preview-not-yet-due`
   / `resolvable: false`. Preview prepares the source lookup
   only: **preview refuses resolution** — an outcome recorded
   in preview is an early check and is refused, even with
   `earlyResolutionEvidence`. A backdated `asOf` is refused and
   the packet is computed at the floor date so due records are
   never hidden.
2. **Decision-clock check.** Before a flagged deadline, confirm
   whether a B37 owner decision has been recorded strictly
   before it; before a seed deadline, likewise B33/B34. If
   not, the check still executes and is accounted, but earns
   no gate/comparator credit (§6). Never delay a check to wait
   for a decision, and never backdate a decision.
3. **Execute (on/after the date).** Rebuild the packet with
   that day's `asOf`; confirm the record is listed
   `resolvable` (locked records) or that `checkAt` has passed
   (source-ineligible/seed). Consult only the locked source of
   truth / resolution-ledger check source; capture every field
   in §3 at retrieval time. If the named release is not yet
   published or is unavailable, the record stays
   unresolved-due (§7) — do not substitute a source, do not
   infer the outcome, do not mark it completed.
4. **Validate.** Run the batch validator over **every** due
   documented/flagged record (B44 `validate`, B27 underneath;
   B49 validate for the whole Jan–Jun set), not just the new
   check. Source-ineligible/seed checks are validated for
   completeness/accounting on the never-countable path (B46)
   and refused on the gate path. A refusal means the record is
   still unresolved-due: fix the record-keeping, never the
   outcome, and retain and disclose the refused attempt — a
   prior refused attempt does not block a corrected check, but
   it stays on file.
5. **Account.** Only accepted checks enter accounting, exactly
   once: documented binary = gate N; flagged binary =
   accounted, no gate/comparator credit pending B37; cited
   void/tie = accounted, never gate N; source-ineligible/seed
   = accounted/reported, never countable. Re-assert the
   partition arithmetic before reporting any number (§8).
6. **Hand off to scoring (B45) only when due accounting is
   complete** for the set being scored, and only under
   owner-approved methodology (B19 draft approval recorded
   before results exist). Shape accepted locked records into
   the B45 input (`{totalLocked, unresolvedCount, records}`,
   idHash-keyed, flagged records `gateCountable: false` with
   `comparatorDefault050: true`); the source-ineligible record
   never enters that universe. Declared unresolved records
   keep descriptive scores visible but block any gate claim.
   Meeting a count (gate20/gate50) is arithmetic, not a pass.
7. **Report counts only.** Dates, categories, counts and
   12-char id hashes may be reported in repo docs; proposition,
   source and evidence text never leave the workspace record
   (§5). Report resolved N as accepted documented binary
   checks only — locked is not resolved, accounted is not
   gate N, and a scheduled date without an executed, accepted
   check is never represented as completed.

## 5. What gets recorded where

- **Workspace-only (never committed):** prediction/resolution
  ledgers, generated B27 packets (they copy locked proposition
  and rule text), check inputs/records including refused
  attempts, and B45 scoring inputs. These live under
  `~/workspace/oddity-intelligence/` alongside the existing
  ledgers, read-only except for the operator's own append of
  executed-check records; ledger hashes are verified unchanged
  by any read-only validation run. Never commit secrets, `.env`
  files, private drafts, queue data, backups or ledger record
  content to git.
- **Repo (counts/dates/id-hashes only):** readiness/calendar/
  runbook docs and validator tools/tests, in the B44/B49/B52
  convention. No proposition, source-of-truth or evidence text,
  and no raw record ids, in any committed file or tool output.
- **Owner-decision records** (B37/B33/B34/methodology) are the
  owner's own records, referenced by hash where a validator
  needs one (B52 convention); this runbook creates none.

## 6. Refusals and special categories

Refused = never counted; the record stays unresolved-due and
blocks any gate claim until accounted (B27/B44/B49):

- **Early** — `resolvedAt`/`sourceRetrievedAt` before the
  locked deadline (or before `checkAt` for
  source-ineligible/seed checks), even with
  `earlyResolutionEvidence`. Preview is not execution.
- **Incomplete** — missing source, locator, retrieval time,
  outcome evidence, checker, record-hash binding or rule
  citation.
- **Duplicate** — a second check after an accepted check,
  whatever outcome it claims. An on-date complete check is
  accepted **exactly once**; it never double-counts and is
  never replaced by a later, more favourable check.
- **Future-dated** — `resolvedAt` after the validation `asOf`.
- **Uncited/unauthorized void/tie** — void/tie without the
  locked rule cited exactly plus condition evidence, or where
  the locked rule does not authorize it (post-hoc void/tie).
  `excluded: true` is refused: exclusion is not a check
  outcome. An accepted cited void/tie is accounted only and
  never inflates gate N or supply; signed void buffers
  (gate20 8, gate50 14) absorb voids arithmetically, they do
  not convert them into resolutions.
- **Selective exclusion** — every due documented/flagged record
  in the set must be checked or remain listed unresolved-due;
  checking only favourable records, or skipping a flagged
  record whose accounting still matters, leaves the batch
  incomplete with `gateClaimBlocked: true`. The batch is the
  whole due set, never a cherry-picked month or subset.
  Unknown-id checks are refused as orphans and never counted.
- **Flagged (B37 pending):** the check executes on schedule
  and is recorded/accounted, but the undocumented 0.50
  comparator earns no gate N and no comparator credit until a
  B37 sidecar decision is recorded strictly before that
  record's deadline (first 2027-01-18T15:00:00Z, then
  2027-01-27 ×2, 2027-02-15, 2027-03-31). After a deadline
  passes with no decision, only exclusion accounting remains
  for that record; a late decision cannot retroactively make
  it comparator-countable. In the B45 handoff a flagged record
  marked gate-countable blocks the comparator claim rather
  than silently entering it (dry-run scenario).
- **Source-ineligible:** executes at `checkAt`
  2027-01-05T17:59:20Z and is reported, but **never counts**
  — not gate N, not comparator, not calibration — in any
  scenario, however complete its check. It has no decision
  clock. Submitting it to the gate path is refused; inflating
  the B45 `totalLocked` to smuggle it into scoring is refused
  by partition arithmetic.
- **Seeds (B33/B34 pending):** none due in January; seed checks
  execute at their `checkAt` (2027-03-01, 2027-03-18 ×2,
  2028-03-01) and earn no gate/comparator credit until an
  owner decision recorded strictly before each seed deadline.

## 7. Missed check — failure/alert path

A due record with no executed, accepted check is **OVERDUE /
unresolved-due**, full stop:

- It surfaces in every validation run as `missingDue` (idHash
  list) with `complete: false` and `gateClaimBlocked: true`;
  the dry-run validator models exactly this state. It is
  **never auto-resolved** by the deadline passing, by a
  preview packet, by a scheduled date arriving, or by the
  outcome becoming obvious. A scheduled date without an
  executed check must never be represented as completed — in
  counts, docs, or conversation.
- **Alert:** the operator reports the overdue count and
  idHashes to the owner the same day the check is missed (and
  in every subsequent status report until cleared), naming
  the reason if known (source unpublished, checker
  unavailable, validator refusal). Silence about a missed
  check is a runbook violation, not a neutral state.
- **Recovery:** execute late against the same locked source of
  truth, recording the actual `sourceRetrievedAt`/`resolvedAt`
  — never backdated to the deadline. A late complete check is
  accepted and accounted normally; the overdue interval and
  any refused attempts remain disclosed in the workspace
  record. If the locked source's first release has been
  superseded, cite the archive locator of the release the
  locked rule names; if it cannot be retrieved, the check
  stays incomplete/unresolved-due and keeps blocking the gate
  claim — the remedy is retrieval or an owner decision, never
  source substitution or outcome inference.
- Resolved N does not move, and no gate, calibration or
  rating claim may be made over a set containing an overdue
  record, until every due record in that set is accounted.

## 8. Dry-run validator and hand-verified numbers

`tools/resolution-check-runbook-dry-run.js` rehearses §§4–7
end to end on synthetic fixtures generated in-code (January
shape: 11 = 7 documented + 3 flagged + 1 source-ineligible),
reusing B27 packet/batch, B44 readiness/gate overlay, B46
never-countable validation and B45 scoring unchanged. It reads
no files, has no write mode, and outputs counts/dates/
categories/id-hashes only.

```
node tools/resolution-check-runbook-dry-run.js simulate
node --test tests/b56-resolution-check-runbook.test.js
```

Exit 0 = all scenarios as expected (verdict `SYNTHETIC-ONLY`,
the best possible); 1 = `FAIL-DISCREPANCY`/scenario mismatch;
2 = usage/refused. `verified`, `resolvedReal`, `gatePass` and
`ratingChange` are pinned `false` in every output.

Hand-verified synthetic arithmetic (worked in the tool header
before assertion; outcomes invented):

- Preview: 11 January due, 0 due at as-of, packet preview 10 /
  resolvable 0; preview resolution attempt accepted 0,
  refused 1 (early), gate N 0.
- Source-ineligible (2027-01-05): accounted, gate/comparator
  countable false, duplicate refused, gate-path submission
  refused 1 with gate N 0. Early (before `checkAt`) refused.
- First gate deadline (2027-01-06): packet resolvable 1,
  complete check accepted 1, batch complete, gate N 1;
  duplicate submission accepted still 1 / refused 1, gate N
  still 1 — exactly once.
- Missed check at 2027-01-21: due 3 (Jan-06/18/20), missing 2,
  state OVERDUE, gate claim blocked, gate N 1, auto-resolved
  0, represented-as-completed false.
- Flagged Jan-18 check recorded 2027-01-21: accounted 1,
  gate N unchanged at 1, comparator-countable false, still
  blocked on the missing Jan-20 record.
- Complete January batch: submitted 10, accepted 10, refused
  0, complete; **partition 11 = 5 gate binary + 3 flagged
  accounted + 2 void/tie accounted (1 void + 1 tie) + 1
  source-ineligible accounted**, 0 unresolved, 0 not-yet-due.
- B45 handoff: calibration partition **10 locked = 8 scored +
  1 void + 1 tie + 0 unresolved**; comparator gate N=5
  (flagged 3 excluded from comparator accounting, none in the
  gate). Documented binary p .80/.70/.60/.40/.30, outcomes
  1/1/0/0/1, comparators .55/.55/.55/.45/.45: engine Brier
  1.14/5 = **0.228**, comparator Brier 1.2125/5 = **0.2425**,
  ECE **0.32** ((.20 + 2×.15 + .40 + .70)/5 = 1.60/5).
  Flagged scored p .70/.60/.50 outcomes 1/0/1 add squared
  errors .70, so all-scored engine Brier = 1.84/8 = **0.23**.
  Gate20/gate50 counts not met (5 < 20 < 50) — synthetic
  arithmetic only, no accuracy or gate implication.
- Refusal scenarios: selective exclusion (missing 9, blocked),
  uncited void, incomplete (missing locator), future-dated,
  `excluded: true`, unknown-id orphan, backdated packet
  `asOf`, source-ineligible smuggled into B45 via inflated
  `totalLocked`, and flagged records marked gate-countable in
  B45 (comparator claim blocked, 3 excluded) — all refused or
  blocked exactly as §§6–7 require. 20 scenarios in
  `simulate`, all matching expectation.

## 9. Limits and undo

- This runbook and dry run prove the procedure and its
  arithmetic on synthetic records. They prove no prediction
  accurate, execute no real check, secure no labeller, meet
  no gate and move no rating: real **resolved N=0**, cohort
  51/60, queue 60, **Gate B FAIL/BLOCKED**, rating **3.8/5**
  frozen. Completeness validation cannot prove the named
  source says what the checker claims; that remains a
  human/independent verification step, and checker
  self-attestation limits apply.
- B45 definitions remain dry-run proposals under the B19
  draft; owner methodology approval is required before any
  real record is scored, and criteria are never edited after
  corresponding results are visible. B37/B33/B34 decisions
  remain the owner's, on their clocks (§6); this milestone
  records none.
- The validators trust the supplied B36 flagged set and
  metadata classification; run B36/B37 provenance alongside
  them for any real gate report. Synthetic outcomes were
  chosen to exercise every accounting branch (binary/void/
  tie/flagged/source-ineligible/overdue), not to resemble
  expected real outcomes.
- Not pushed, not deployed, nothing published; production,
  `site/`, the frozen grader, real ledgers, the milestone
  register and morning review untouched. Undo: revert the B56
  commit / delete branch
  `milestone/b56-resolution-check-runbook`; no existing file
  was modified, so removal cannot affect the deployed site or
  the frozen grader.
