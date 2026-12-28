# B27 — January resolution executed-check readiness packet

Status as of **2026-12-27**: **58 eligible locked predictions,
resolved N=0**; cohort 45/60 (counts only — no cohort claim content
was inspected or is communicated here); rating **3.8/5** frozen.
Nothing here resolves anything early, fetches an outcome, downloads
anything, publishes, deploys, or changes the frozen grader/scoring.
This packet prepares the first executed checks — **2027-01-05**
(1 due), **2027-01-06** (1 due), **2027-01-18** (1 due), per
`docs/gate-b-readiness-b26.md` and
`docs/resolution-due-queue-b24.md` — so that when each date arrives
the check is executed against the locked fields, not improvised.
10 records are due across January 2027 in total (B26 counts).
Same-model work is not independent verification.

> **Correction (2026-12-28, A70):** B31
> (`docs/ledger-inventory-b31.md`) found the 2027-01-05 record
> (UK-warmest-2026) is `brierEligible:false` in its source ledger:
> its check still executes and is reported, but the outcome is
> **not gate-countable**. January 2027 eligible due is **9, not
> 10**; Jan–Jun 2027 eligible supply is **57, not 58**; gate50
> buffer **7**, earliest 50th **2027-06-23**; gate20 earliest 20th
> 2027-03-18 allows **0 voids** among the first 20. Historical
> text below is unchanged — rely on the B31 numbers when executing.

## What was built

`tools/resolution-check-packet.js` — a pure, deterministic, offline
module (no network, no implicit today, inputs never mutated) with
three entry points:

- `buildCheckPacket(records, {asOf, dueThrough?, now?,
  existingChecks?})` — per-due-record check instructions derived
  only from locked fields (proposition, resolution test, source of
  truth, tie rule, void rule, deadline, record hash). Records due
  at/before `asOf` are `resolvable`; records due after `asOf` but
  at/before `dueThrough` are preview instructions marked
  `preview-not-yet-due` / `resolvable:false`. As of 2026-12-27
  with `dueThrough: "2027-01-18"` that is 0 resolvable and the
  2027-01-05 / 2027-01-06 / 2027-01-18 checks as preview:
  nothing is resolvable before its deadline. A backdated `asOf`
  is refused and the packet is computed at the floor date (latest
  `lockedAt`, latest existing-check `resolvedAt`, or caller `now`),
  so due records are never hidden — the same rule as B24. Due
  records after `dueThrough` are listed in `dueOutsideWindow` with
  a warning; they remain unresolved-due. A ledger that fails
  `verifyLedger` yields no resolvable instruction.
- `validateCheckRecord(record, check, {asOf, existingChecks?})` —
  completeness validation of one completed check before it may
  count toward gate N (below).
- `validateCheckBatch(records, checks, {asOf})` — the same over a
  batch, in submission order, with due accounting: `complete` only
  when every record due at `asOf` has an accepted check.

CLI (reads only the named file, prints JSON; exit 0 only for an ok
packet or an ok **and complete** batch, 1 when refused/incomplete,
2 on usage/parse errors):

```
node tools/resolution-check-packet.js packet   <input.json>
  # input: {records, asOf, dueThrough?, now?, existingChecks?}
node tools/resolution-check-packet.js validate <input.json>
  # input: {records, checks, asOf}
```

Packet output copies locked proposition/rule text so a checker can
work from it: generated packets and check inputs are workspace-only
operator records and must never be committed (no ledger contents,
drafts or queue data in git).

## What a complete check record must carry

Required for every outcome (`0`, `1`, `"void"`, `"tie"`):
`predictionId`, `outcome`, `executedCheck: true`, `recordHash`
(exact locked-record hash), `resolvedAt` (full ISO timestamp),
`checkedBy`, `checkSource` (the locked source of truth actually
consulted), `sourceLocator` (URL or archive locator of the exact
release/page), `sourceRetrievedAt` (full ISO timestamp), and
`outcomeEvidence` (what the source showed, ≥ 20 chars).

Rule citation is required, matched to the outcome:

- Binary `0`/`1`: `resolutionRuleCitation` must reproduce the
  locked `resolutionTest` exactly (whitespace-normalized).
- `"void"`: `ruleCitation` must reproduce the locked `voidRule`
  exactly, `ruleConditionEvidence` (≥ 20 chars) must state how the
  pre-registered void condition occurred, and the locked rule must
  itself authorize a void (`prediction-ledger.ruleAuthorizes`).
- `"tie"`: the same against the locked `tieRule`.

An accepted binary check is countable toward gate N only. An
accepted void/tie check is accounted only and never counts toward
gate N. The returned `resolution` object is shaped for the existing
`prediction-ledger.scoreResolved`; B27 does not change that scorer.

## Refusals (refused = never counted, record stays unresolved-due)

- **Incomplete**: missing source, locator, retrieval time, outcome
  evidence, checker, record-hash binding, or rule citation.
- **Early resolution refused**: `resolvedAt` or
  `sourceRetrievedAt` before the locked deadline — even with
  `earlyResolutionEvidence`. This packet is deliberately stricter
  than `scoreResolved` here; it does not change the frozen scorer.
  A check dated after `asOf` is likewise refused as future-dated.
- **Duplicate resolution refused**: a second check for a record
  that already has an accepted check, whatever outcome it claims.
  A prior *refused* attempt does not block a corrected check, but
  it must be retained and disclosed (the validator warns and the
  packet lists prior refused attempts).
- **Post-hoc void/tie refused**: a void/tie the locked rule does
  not authorize, or without its exact citation and condition
  evidence. `excluded: true` is refused — exclusion is not a check
  outcome.
- **Selective exclusion refused**: every record due at the as-of
  date must be checked or remain listed unresolved-due. Checking
  only favourable due records, or skipping an unfavourable one,
  leaves the batch incomplete and `gateClaimBlocked: true` until
  every due record is accounted for. Unknown-id checks are refused
  as orphans and never counted.

## January runbook (operator steps, nothing executed yet)

1. On/after each deadline (2027-01-05, then 2027-01-06, then
   2027-01-18), build the packet with that day's `asOf` and
   `dueThrough` covering the check; confirm the record is listed
   `resolvable`, not preview.
2. Execute the check against the locked source of truth only;
   record every required field at retrieval time, citing the
   locked rule that decided the outcome.
3. Validate the batch with the same `asOf`. A refusal means the
   record is still unresolved-due — fix the record-keeping, never
   the outcome, and keep the refused attempt on file.
4. Feed only accepted `resolution` objects to the existing
   due-queue/scorer accounting. A scheduled date without an
   executed, accepted check must never be represented as completed.

## Tests

`tests/b27-resolution-check-packet.test.js` (synthetic fixtures
only — no real ledger or cohort content is read): as-of before due
yields nothing resolvable with the three January dates as preview;
due/outside-window/backdated accounting; each omitted required
field refused; void without locked-rule citation refused and
complete void accounted but not gate N; complete binary accepted
as countable only and accepted by the frozen scorer; early and
future-dated checks refused; duplicate refused while a corrected
check after a refused attempt is accepted with disclosure; batch
selective exclusion blocks the gate claim until full accounting;
tampered ledger fails closed; CLI exit codes; this doc's pins.

## Limits and undo

- Completeness is not truth: validation proves binding, citation,
  evidence fields, timing and non-duplication. It cannot prove the
  named source actually says what the checker claims; that remains
  a human/independent verification step, and operator
  self-attestation limits from the earlier packets still apply.
- A readiness packet proves no prediction accurate, no check
  honestly executed, and no gate met. Resolved N remains 0; the
  58 locked are not 58 resolved and not 58 independent bets.
- Not pushed, not deployed, nothing published; production and the
  frozen grader are untouched. Undo: revert the B27 commit /
  delete branch `avx/b27`; no other file depends on it.
