# B60 — Resolution appeal / correction validator + synthetic dry run

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification; zero VERIFIED rows until independently
checked). Rating **3.8/5** frozen; frozen grader/scoring
unchanged; **resolved N=0**; cohort 51/60 included, 3 excluded
(counts only — no cohort claim content was inspected or is
communicated here); queue 60 pending; labellers unsecured
(owner-blocked); **Gate B FAIL/BLOCKED**.

**Nothing is resolved or corrected by this milestone.** No source
is fetched, no check is executed, no outcome is recorded or
changed for any real record, nobody is contacted, and nothing is
locked, labelled, scored for real, published, deployed, pushed
or spent. This milestone defines and proves — on synthetic
fixtures only — how a sealed B59 outcome (dual-checker agreement
or blind adjudication) may be challenged and, if an independent
reviewer so decides, corrected **append-only**: the original
seals are never edited and a correction supersedes for counting
only, with the original outcome preserved on the record. It
extends B56 (operator sequence), B57 (source-capture provenance),
B58 (checker independence) and B59 (sealing/adjudication), whose
validators are reused unchanged. Real ledger, cohort and queue
files were not read or touched; every figure below is synthetic
or a count/hash already published in earlier milestones. Whether
appeals exist at all for real resolutions, who has standing, the
window length, and whether new evidence may ever qualify are
**owner decisions** this milestone does not make; it rehearses a
standard so the decisions, if taken, have a tested packet shape
to adopt.

## 1. Why appeal/correction is a separate binding

B56–B59 seal an outcome. They leave the post-seal challenge
unmodelled. Without a binding for it, a "correction" could still
be:

- a quiet rewrite — the sealed outcome replaced in place, the
  losing determination or adjudication edited or dropped, with
  no trace of what was originally sealed;
- a gate-N manufacture or erasure — a record moved between
  binary and void/tie (or flipped 1↔0) after the fact, changing
  the count or the score with no accountable transition;
- serial appeal-shopping — appeal after appeal on shifting
  grounds until one lands, or reviewer-shopping after an
  uphold/abstention until one corrects;
- self-dealing — the locker, grader or adjudicator appealing
  their own record, or a prior participant reviewing the appeal;
- an end-run around B59 finality — appealing an abstention, a
  disagreement with no adjudication, or a missing check to get a
  second bite at an outcome that was never sealed;
- a contested outcome counted clean while its appeal is pending
  or its reviewer abstained, or quietly dropped from the batch.

B60 closes that gap as packet-shape rules. It invents no new
check convention: the original outcome is derived by validating
the B59 determinations/adjudication unchanged, and every envelope
hash is plain SHA-256 over canonical JSON (the B58 convention).

## 2. The original outcome is derived, never asserted

An appealable original is exactly one of:

- two accepted B59 determinations from distinct checkers that
  **agree** — final seal is the later `sealedAt`, adjudication
  hash must be `null` (an adjudication present despite agreement
  is refused, as in B59); or
- two accepted determinations that **disagree** under one
  accepted, non-abstaining B59 adjudication — final seal is its
  `decidedAt`.

Abstention (`no-final-outcome-abstention-final`), disagreement
without a valid adjudication (`no-final-outcome-unresolved`) and
missing determinations have **no final outcome to appeal**: an
appeal cannot re-route an abstention or substitute for a missing
check. The appeal/decision envelopes must state the derived
`originalOutcome` exactly and bind the exact sorted
`determinationSha256s` and `adjudicationSha256`, so a changed or
rehashed seal cannot be substituted under an appeal bound to the
old ones.

## 3. The appeal: standing, grounds, window, exactly once

An appeal (`resolution-appeal-v1`) is a strict-allowlist envelope
binding `predictionId`, `recordHash`, `appellantId`, the
operator-side `lockerId`/`graderId` roster (bound to the locked
record and the batch grader), the seal hashes above, `grounds`,
`groundsEvidenceSha256`, `requestedOutcome`, `filedAt`, and
`appealSha256` over every other field. The validator never
receives grounds content — only its hash; a content-bearing field
(`groundsText`, `rationale`, `passage`, `newEvidence`, …)
smuggled into the envelope is refused even rehashed, and its
value is never echoed.

Rehearsal standard (owner decisions flagged in §6):

| Binding | Rule |
|---|---|
| Standing | only one of the two checkers may appeal; locker, grader and adjudicator may not appeal their own record (`appellant-equals-*`), an outsider has no standing (`appellant-no-standing-not-a-checker`); identities case/whitespace-normalized |
| Grounds | `source-capture-error`, `rule-misapplication`, `procedural-error`, `transcription-error` only; mere disagreement and new evidence alone are not recognized (`appeal-grounds-not-recognized`) |
| Request | `requestedOutcome` is 0/1/`"void"`/`"tie"` and must differ from the derived original |
| Window | `filedAt` full ISO, strictly after the final seal, no later than final seal + `appealWindowDays` (inclusive), never after the as-of; the window is a required integer 1–90 — missing/invalid is refused fail-closed (`appeal-window-days-invalid-unprovable`), never assumed |
| Exactly once | one accepted appeal per record; a second is refused `duplicate-appeal-refused` whatever its grounds (serial appeal-shopping). A prior refused attempt does not block a corrected filing but is counted and must stay on record |

Filing an appeal changes nothing by itself: the record becomes
pending review and counts nowhere (§5).

## 4. Independent review: uphold, correct, abstain

One reviewer decides (`resolution-appeal-decision-v1`), bound to
the exact `appealSha256` and original seals; the appeal itself
must validate — a decision cannot ride an invalid appeal. The
reviewer must be distinct from both checkers, the appellant, the
adjudicator, the locker and the grader (normalized identities),
with strict-true declarations (`sawLockedRulesAndCaptures`,
`sawAppealGroundsEvidence`, `blindToCheckerIdentities`,
`blindToGradeAndComparator`, `noPriorRoleInRecord`). Unlike the
B59 adjudicator, the reviewer is not blind to the original
outcome or the requested outcome — uphold/correct is meaningless
without them — but remains blind to checker identities and to
grade/comparator.

- **`uphold`** — the original outcome stands and returns to its
  bucket; `correctedOutcome` must be `null`; the citation hash
  binds the original outcome's locked rule.
- **`correct`** — `correctedOutcome` (0/1/`"void"`/`"tie"`) must
  differ from the original and cite its own locked rule by hash.
  It may also differ from the requested outcome: the reviewer
  decides independently, as the B59 adjudicator may differ from
  both checkers. The original envelopes are untouched; the
  correction supersedes for counting only and the record result
  preserves `originalOutcomeKind` alongside `finalOutcomeKind`.
- **`abstain`** — cites no rule, corrects nothing, is accepted
  exactly once and is final. The record stays counted nowhere
  (§5); re-routing is an owner decision, not a second reviewer.

`decidedAt` must be strictly after `filedAt`, no later than
`filedAt` + the same window length (inclusive), and never after
the as-of. A second accepted decision — including after an
uphold or abstention — is refused
`duplicate-appeal-decision-refused` (reviewer-shopping); a prior
refused attempt is counted and does not block a corrected one.

## 5. Exact partition, gate delta and rates

Every due record lands in exactly one bucket, re-asserted before
any report:

```
due = missingDue + originalUnresolved + finalBinary
      + finalVoidTie + appealPending + appealAbstained
finalBinary  = noAppealBinary  + upheldBinary  + correctedBinary
finalVoidTie = noAppealVoidTie + upheldVoidTie + correctedVoidTie
appealedRecords = upheld + corrected + appealPending
                  + appealAbstained
gateN = finalBinary
gateNDelta = gateN - originalGateN   (pre-appeal B59 gate N)
```

Pending and abstained appeals count toward **neither** gate N
nor void/tie and refuse completion (`complete: false`,
`gateClaimBlocked: true`), as do missing/original-unresolved due
records and orphan appeals/decisions — a contested outcome is
never counted clean and never guessed. A binary↔void/tie
correction changes gate N by exactly that transition, reported
in `correctionTransitions` (binary→binary, binary→void/tie,
void/tie→binary, void/tie→void/tie, summing to `corrected`) and
in `gateNDelta`; a 1↔0 flip changes the outcome with delta 0 and
is still a recorded transition, not an invisible edit.
Correction rate = corrected/(upheld+corrected) and uphold rate
likewise over **decided** appeals only; both are `null` when no
appeal has been decided — 0/0 is never guessed.

## 6. Uphold is not truth; correction is not proof

An upheld outcome can still be wrong; a corrected outcome can
still be wrong; an abstention leaves the record counted nowhere.
A valid packet proves the appeal and decision are internally
bound and untampered since hashing: this appellant, these
grounds category and evidence hash, this reviewer, this
disposition, against these exact original seals. It cannot prove
the identities are who they claim to be (identity strings are
self-asserted, not authentication), that the declarations
describe what a human actually saw, what the grounds evidence
says (the validator holds only its hash), or that the clocks
were honest (impossible orderings are refused; a timestamp
cannot be proven). `correctionProven` is therefore pinned
`false` in every output, alongside `verified`, `resolvedReal`,
`gatePass` and `ratingChange`.

Whether appeals exist for real resolutions at all, who has
standing (checker-only here), the window length (14 days in the
fixture), whether new evidence may ever qualify, who the real
reviewer/grader are, and whether an abstention may ever be
re-routed by owner decision remain owner decisions and operator
facts to name before any real appeal. This validator enforces
the rehearsal standard; it invents no real identities and
contacts nobody.

## 7. Synthetic dry run and hand-verified numbers

`tools/resolution-appeal-correction-dry-run.js` reuses the B59
synthetic records, determinations and adjudications with invented
appellant/reviewer identities (real labellers remain unsecured,
nobody is contacted) and walks 47 scenarios: the main batch,
flip-with-original-preserved, uphold-preserves-void,
void→binary and binary→void corrections (gate delta ±1),
correction differing from the requested outcome, pending and
abstained appeals blocking the gate, null rates with no appeals,
late/at-deadline/before-seal filing, outsider/locker/grader/
adjudicator standing refusals, disagreement-only and new-evidence
grounds, requested-equals-original, original-outcome mismatch,
wrong seal/adjudication binding, content-bearing field, tampered
appeal, duplicate serial appeal, corrected-after-refused,
reviewer equals appellant (respelled adjudicator)/locker/grader,
decision before filing / late / at deadline, wrong appeal
binding, duplicate decision shopping, abstention finality,
uphold-must-not-correct, correct-to-original, wrong citation,
declaration refused, orphan appeal/decision, appeal of an
abstention and of an unresolved record, selective exclusion,
missing window fail-closed, and exact partition arithmetic. It
reads no files, has no write mode, and outputs **counts and
hashes only** — no raw ids, identities, propositions, passages,
grounds text or locked text; errors are codes, not values.

```
node tools/resolution-appeal-correction-dry-run.js simulate
node --test tests/b60-resolution-appeal-correction.test.js
```

Exit 0 = all scenarios as expected (verdict `SYNTHETIC-ONLY`,
the best possible); 1 = `FAIL-DISCREPANCY`/scenario mismatch;
2 = usage/refused. `verified`, `resolvedReal`, `gatePass`,
`ratingChange` and `correctionProven` are pinned `false` in
every output.

Hand-verified fixture arithmetic and hashes (worked with
`sha256sum` / python hashlib over literal strings and calendar
arithmetic independently of the tool before assertion; the
literal canonical appeal and decision strings are pinned in the
test):

- Record 3 was adjudicated `1` (final seal
  2027-02-01T09:30:00Z); checker B appeals
  2027-02-03T09:00:00Z — 1 day 23.5 hours after the seal,
  inside the 14-day window ending 2027-02-15T09:30:00Z — on
  `source-capture-error` requesting `0`; the reviewer corrects
  to `0` on 2027-02-05T09:00:00Z, 2 days after filing, inside
  the decision window ending 2027-02-17T09:00:00Z.
  Binary→binary flip, gate delta 0.
- Record 4 agreed `void` (final seal 2027-02-01T09:10:00Z, the
  later determination seal; window ending
  2027-02-15T09:10:00Z); checker A appeals
  2027-02-03T09:00:00Z on `rule-misapplication` requesting
  `1`; the reviewer upholds `void` on 2027-02-05T09:00:00Z.
  As-of 2027-02-20T10:00:00Z is after both windows close.
- Main partition: **due 5 = 0 missing + 0 original-unresolved +
  3 final-binary (2 no-appeal + 0 upheld + 1 corrected) + 2
  final void/tie (1 no-appeal tie + 1 upheld void + 0
  corrected) + 0 pending + 0 abstained**; appeals 2 = 2 + 0;
  decisions 2 = 2 + 0; **gate N = 3, pre-appeal gate N = 3,
  delta 0**. Rates over 2 decided appeals: **correction
  1/2 = 0.5, uphold 1/2 = 0.5**, sum 1.
- Variants: correcting record 4 void→`1` gives gate 4, delta
  +1; correcting record 1 `1`→void (or record 3 to void
  instead of the requested `0`) gives gate 2, delta −1;
  pending or abstained record 3 gives final-binary 2,
  void/tie 2, gate 2, incomplete, gate claim blocked.
- Appeal record 3 hashes to
  `ba5550694cb6806e03cbeee036082b7fb92f6e7bf0fe326ef3a279e266a0552a`
  (hash12 `ba5550694cb6`); its correction decision to
  `f1a2ec10317f65a5ba0d893a64482dec3f89a710aab1e17853ba713fc9a07533`
  (hash12 `f1a2ec10317f`); appeal record 4 to `e3dba56a349f…`,
  its uphold decision to `9a58f5e56370…`. Grounds-evidence
  hashes: record 3 `fb905febf4e3…`, record 4 `c709f7f1297c…`.
  Checker A/B identity hash12 `e06b78cd7e3a` / `ee9af6220f64`,
  reviewer `1e00ab052f19`.

## 8. Where real appeals would live

Real appeals and review decisions name real appellant/reviewer/
grader identities and bind real grounds evidence: they are
**workspace-only (never committed)**, alongside the ledgers and
real executed-check, determination and adjudication packets
under `~/workspace/oddity-intelligence/`, in the
B27/B56/B57/B58/B59 convention. Repo docs and tool output carry
counts, categories and hashes only. This milestone creates no
real appeal or decision and records no owner decision.

## 9. Limits and undo

- This validator and dry run prove appeal standing/grounds/
  window binding, independent review, append-only correction
  accounting and refusal behaviour on synthetic records. They
  prove no outcome true or corrected, execute no real check,
  fetch no source, secure no labeller, meet no gate and move
  no rating: real **resolved N=0**, cohort 51/60, queue 60,
  labellers unsecured, **Gate B FAIL/BLOCKED**, rating
  **3.8/5** frozen.
- Identity strings are not authentication, declarations are
  self-asserted, grounds content is hash-bound but unseen by
  the validator, and timestamps are self-asserted (the
  validator refuses impossible orderings; it cannot prove a
  clock or what a human saw). Independent verification of a
  real appeal remains a separate human/owner step and has not
  happened for any record.
- Not pushed, not deployed, nothing published; production,
  `site/`, the frozen grader, real ledgers, the milestone
  register and morning review untouched. Undo: revert the B60
  commit / delete branch
  `milestone/b60-resolution-appeal-correction`; no existing
  file was modified, so removal cannot affect the deployed
  site or the frozen grader.
