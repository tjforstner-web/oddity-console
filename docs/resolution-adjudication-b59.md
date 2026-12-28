# B59 — Resolution adjudication validator + synthetic dry run

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification; zero VERIFIED rows until independently
checked). Rating **3.8/5** frozen; frozen grader/scoring
unchanged; **resolved N=0**; cohort 51/60 included, 3 excluded
(counts only — no cohort claim content was inspected or is
communicated here); queue 60 pending; labellers unsecured
(owner-blocked); **Gate B FAIL/BLOCKED**.

**Nothing is resolved by this milestone.** No source is fetched,
no check is executed, no outcome is recorded for any real
record, nobody is contacted, and nothing is locked, labelled,
scored for real, published, deployed, pushed or spent. This
milestone defines and proves — on synthetic fixtures only — how
two independent checkers' outcome determinations seal on
agreement, and how a disagreement is adjudicated blind,
extending B56 (operator sequence), B57 (source-capture
provenance) and B58 (checker independence). Real ledger, cohort
and queue files were not read or touched; every figure below is
synthetic or a count/hash already published in earlier
milestones. Whether dual-checking is required for real
resolutions at all is an **owner decision** this milestone does
not make; it rehearses the standard so the decision, if taken,
has a tested packet shape to adopt.

## 1. Why adjudication is a separate binding

B56–B58 bind one checker: sequence, captured source, and
independence attestation. They leave the two-checker case
unmodelled. Without a binding for it, a dual-checked record
could still be:

- "agreed" by the same person twice under respelled
  identities, or by the locker/grader wearing a checker hat;
- quietly re-determined after sealing — the outcome that lost
  replaced by the outcome that won, with no trace;
- adjudicated by one of the checkers, the locker or the
  grader, or by an adjudicator who was shown who said what
  and anchored on it;
- adjudicated before both checks were sealed, so the second
  checker was never actually independent of the decision;
- dropped from the count when the adjudicator abstained, or
  re-routed to a second adjudicator until one answered
  (adjudicator-shopping);
- counted with void/tie inflating gate N, or with
  disagreement records selectively excluded from the batch.

B59 closes that gap as packet-shape rules. It invents no new
check convention: each determination embeds a B57 capture
packet validated unchanged (checker/locker separation always
required), and every envelope hash is plain SHA-256 over
canonical JSON (the B58 convention).

## 2. Sealed determinations and agreement

Each checker submits a determination
(`resolution-determination-v1`): a strict-allowlist envelope
binding `predictionId`, `recordHash`, `checkerId`, `outcome`
(0/1/`"void"`/`"tie"`), the embedded B57 packet,
`packetSha256` (SHA-256 of the canonical packet), `sealedAt`,
and `determinationSha256` over every other field. Every
binding must hold or the determination is refused, never
counted:

| Binding | Rule |
|---|---|
| Shape | strict field allowlists; a content-bearing field (`rationale`, `proposition`, `passage`, …) smuggled into the envelope is refused, even rehashed |
| Record/packet | envelope id/hash/outcome/checker equal the locked record's and the packet's (packet `checkedBy` and capture `checkerId`, case/whitespace-normalized); the B57 packet itself must be accepted — a seal cannot rescue a refused capture |
| Hashes | `packetSha256` binds the exact packet and `determinationSha256` the exact envelope, so an outcome changed after sealing breaks a hash; a rehashed changed outcome from the same checker is a refused duplicate |
| People | exactly two accepted determinations, from two distinct checkers, neither the locker nor the grader (a missing grader identity makes separation unprovable and is refused, never assumed). A third checker is refused; a prior refused attempt does not block a correction but is counted and must stay on record |
| Timing | `sealedAt` is full ISO, at/after the packet resolution (hence after the deadline), never after the as-of |

Identical outcomes **seal** that outcome by agreement; an
adjudication submitted despite agreement is refused. Accepted
exactly once per checker, never replaced.

## 3. Blind adjudication of a disagreement

Differing outcomes route to one adjudicator
(`resolution-adjudication-v1`) who must not be either checker,
the locker or the grader (normalized identities; the
operator-side envelope names locker/grader for this check and
binds them to the locked record and the batch roster).

**Blindness, precisely.** The adjudicator sees the
proposition, the locked resolution/tie/void rules and source
of truth, and both source captures (passage, locator,
canonical URL, retrieval instant) presented as Capture A /
Capture B in capture-hash order. The adjudicator is blind to
checker identities, blind to which checker submitted which
capture, blind to either checker's outcome conclusion, and
blind to the grade/probability/comparator and locker/grader
identities. The validator never receives that content: the
envelope carries only hashes of the blind packet —
`propositionSha256`, `lockedRulesSha256`,
`blindedCaptureSha256s` (hash-sorted, so list order encodes no
checker order) — plus strict-true declarations
(`sawPropositionAndLockedRules`, `sawBothSourceCaptures`,
`blindToCheckerIdentities`, `blindToCheckerConclusions`,
`blindToGradeAndComparator`). A content-bearing or unblinding
field (`proposition`, `passage`, `checkerOutcomes`, `grade`,
`rationale`, …) in the envelope is refused even rehashed, and
its value is never echoed. `determinationSha256s` binds the
adjudication to the two exact seals (hash-sorted), so a
changed/rehashed determination cannot be substituted under it.

The adjudicator makes an **independent determination**
(0/1/`"void"`/`"tie"`, bound to the locked rule citation by
`ruleCitationSha256`): blind to both conclusions, the decision
is not restricted to a checker outcome and **may differ from
both** checkers. `"abstain"` cites no rule, is accepted
exactly once and is final — abstention is unresolved, never
guessed, and a second adjudication after an accepted one
(including an abstention) is refused adjudicator-shopping.
`decidedAt` must be strictly after **both** `sealedAt`
instants: adjudication before both checks are sealed is
refused, as is adjudication with fewer than two valid sealed
determinations. A prior refused adjudication does not block a
corrected one, but is counted.

## 4. Exact partition and rates

Every due record lands in exactly one bucket, re-asserted
before any report:

```
due = agreedBinary + adjudicatedBinary + voidTie
      + unresolved + missingDue
voidTie = agreedVoidTie + adjudicatedVoidTie
agreed = agreedBinary + agreedVoidTie
disagreed = adjudicatedBinary + adjudicatedVoidTie + unresolved
dualChecked = agreed + disagreed
due = dualChecked + missingDue
gateN = agreedBinary + adjudicatedBinary
```

Void/tie are accounted, never gate N. Unresolved = abstained +
disagreement without a valid adjudication. Missing = due
records without two valid sealed determinations. Selective
exclusion (missing > 0), any unresolved record, and orphan
determinations/adjudications refuse completion
(`complete: false`, `gateClaimBlocked: true`). Agreement rate
= agreed/dualChecked and disagreement rate =
disagreed/dualChecked are pre-adjudication rates; both are
`null` when dualChecked = 0 — 0/0 is never guessed.

## 5. Agreement is not truth; adjudication is not proof

Two checkers can agree wrongly; a blind adjudicator can err; an
abstention leaves the record unresolved. A valid packet proves
the determinations and adjudication are internally bound and
untampered since hashing: these checkers, these seals, this
blind packet, this decision, against this locked record hash.
It cannot prove the identities are who they claim to be
(identity strings are self-asserted, not authentication), that
the blindness declarations describe what a human actually saw,
or that the clocks were honest (impossible orderings are
refused; a timestamp cannot be proven). `adjudicationProven`
is therefore pinned `false` in every output, alongside
`verified`, `resolvedReal`, `gatePass` and `ratingChange`.

Whether dual-checking is required for real resolutions, who
the real checkers/adjudicator/grader are, whether checker
separation from the grader (beyond locker) is required, and
whether an abstention may ever be re-routed by owner decision
(the rehearsal standard here makes it final) remain owner
decisions and operator facts to name before any real check.
This validator enforces the rehearsal standard; it invents no
real identities and contacts nobody.

## 6. Synthetic dry run and hand-verified numbers

`tools/resolution-adjudication-dry-run.js` reuses the B57
synthetic locked records with invented checker/adjudicator/
grader identities (real labellers remain unsecured, nobody is
contacted) and walks 39 scenarios: the main batch, rates,
void/tie accounting, abstention, disagreement without
adjudication, same-checker-twice, checker equals locker/grader,
adjudicator equals checker A/B (respelled)/locker/grader,
adjudication before the second seal / with one determination /
despite agreement, outcome changed after seal (unhashed,
packet-level, rehashed-duplicate), adjudication bound to old
seals, blind-packet hash mismatches, blind declaration refused,
content-bearing/unblinding fields, decision tamper, wrong
citation hash, decision differing from both checkers, selective
exclusion, orphan determination/adjudication, duplicate
adjudication (shopping and after abstention), corrected after
refused, null rates, sealed-before-resolution, checker-binding
mismatch, third checker, and exact partition arithmetic. It
reads no files, has no write mode, and outputs **counts and
hashes only** — no raw ids, identities, propositions, passages
or locked text; errors are codes, not values.

```
node tools/resolution-adjudication-dry-run.js simulate
node --test tests/b59-resolution-adjudication.test.js
```

Exit 0 = all scenarios as expected (verdict `SYNTHETIC-ONLY`,
the best possible); 1 = `FAIL-DISCREPANCY`/scenario mismatch;
2 = usage/refused. `verified`, `resolvedReal`, `gatePass`,
`ratingChange` and `adjudicationProven` are pinned `false` in
every output.

Hand-verified fixture arithmetic and hashes (worked with
`sha256sum` / python hashlib over literal strings and plain
arithmetic independently of the tool before assertion; the
literal canonical adjudication string is pinned in the test):

- Plan (checker A / checker B): record 1 `1/1`, record 2
  `0/0`, record 3 `1/0` adjudicated `1`, record 4
  `void/void`, record 5 `tie/1` adjudicated `tie`.
- Main partition: **due 5 = 2 agreed-binary + 1
  adjudicated-binary + 2 void/tie (1 agreed void + 1
  adjudicated tie) + 0 unresolved + 0 missing**;
  determinations 10 = 10 accepted + 0 refused; adjudications
  2 = 2 + 0; **gate N = 3** (void/tie accounted, never gate).
- Rates: dualChecked 5, agreed 3, disagreed 2;
  **agreement 3/5 = 0.6**, **disagreement 2/5 = 0.4**, sum 1.
  Same-checker variant: dualChecked 4, agreement 3/4 = 0.75,
  disagreement 1/4 = 0.25, missing 1, gate N = 2.
- Abstention variant (record 3): unresolved 1, gate N = 2,
  rates unchanged, incomplete, gate claim blocked.
  Decision-differs-from-both variant (record 3 adjudicated
  `void`): void/tie 3, gate N = 2, still complete.
- Determination A record 1 seals to
  `1ded087a75bc18f1b74a349e9a904a35ff8b2da0e17b99f871e4c26ac9528c1a`
  (packet hash12 `2dac81f18784`); adjudication record 3 hashes
  to
  `45dd05ee2adc80799cebd84dfc231ec2642c0a0685e97446e6d37382e1ce7de0`
  (hash12 `45dd05ee2adc`). Proposition record 1 hashes to
  `47438d511015…`, locked rules to `88832965c34f…`, binary
  citation to `44bd29977d7b…`, tie citation to
  `68c205235939…`, void citation to `62c84213b898…`; checker
  A/B identity hash12 `e06b78cd7e3a` / `ee9af6220f64`,
  adjudicator `8259950ac1bf`.
- Timing: seals 2027-02-01T09:05:00Z / 09:10:00Z are 5 / 10
  minutes after the 09:00:00Z resolution; adjudication
  09:30:00Z is 20 minutes after the second seal and 30 minutes
  before the 10:00:00Z as-of.

## 7. Where real adjudications would live

Real determinations and adjudications name real checker/
adjudicator/grader identities and embed real capture packets:
they are **workspace-only (never committed)**, alongside the
ledgers and real executed-check packets under
`~/workspace/oddity-intelligence/`, in the B27/B56/B57/B58
convention. Repo docs and tool output carry counts, categories
and hashes only. This milestone creates no real determination
or adjudication and records no owner decision.

## 8. Limits and undo

- This validator and dry run prove sealing, blindness-packet
  binding, adjudication and refusal behaviour on synthetic
  records. They prove no outcome true, execute no real check,
  fetch no source, secure no labeller, meet no gate and move
  no rating: real **resolved N=0**, cohort 51/60, queue 60,
  labellers unsecured, **Gate B FAIL/BLOCKED**, rating
  **3.8/5** frozen.
- Identity strings are not authentication, blindness
  declarations are self-asserted, and timestamps are
  self-asserted (the validator refuses impossible orderings;
  it cannot prove a clock or what a human saw). Independent
  verification of a real dual check remains a separate
  human/owner step and has not happened for any record.
- Not pushed, not deployed, nothing published; production,
  `site/`, the frozen grader, real ledgers, the milestone
  register and morning review untouched. Undo: revert the B59
  commit / delete branch
  `milestone/b59-resolution-adjudication`; no existing file
  was modified, so removal cannot affect the deployed site or
  the frozen grader.
