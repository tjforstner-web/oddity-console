# B58 — Resolution checker independence/attestation validator + synthetic dry run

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
milestone defines and proves — on synthetic fixtures only — the
checker independence attestation an executed check must carry
before it may count as independently checked, extending B27
(core check completeness), the B56 runbook (operator sequence)
and B57 (source-capture provenance). Real ledger, cohort and
queue files were not read or touched; every figure below is
synthetic or a count/hash already published in earlier
milestones.

## 1. Why checker independence is a separate binding

B49–B57 leave one named gap. B49 calendars the Jan–Jun 2027
checks, B50 rehearses the cohort sealing trigger, B51
cross-checks Gate B counts, B52 ledgers owner decisions, B53
rehearses independent reproduction, B54 measures three-role
decorrelation, B55 rehearses the learning experiment, B56
sequences the executed check, and B57 binds the captured
source — including checker ≠ locker *where separation is
required*. None of them binds who the checker is relative to
everyone else, or when the checker committed to checking.
Without that binding, a complete-looking B57 packet could
still be:

- checked by the grader, the claim author, the owner, or a
  cohort labeller — roles whose separation from the checker is
  the point of an independent check;
- attested only after the deadline, when the outcome is
  already knowable, so the "commitment" was made with the
  answer in reach;
- executed by a checker who had seen the grade or comparator,
  discussed the outcome with the locker, or carried an
  undisclosed financial or social interest;
- paired with an attestation quietly edited after the fact —
  a widened validity window, a swapped roster identity, a
  softened declaration.

Labeller conflict screening exists (B17/B30) and comparator
attestation exists (B37); no resolution-checker independence
attestation existed. B58 closes that gap as packet-shape
rules. It invents no new check convention: the paired packet
is validated by the B57 validator unchanged (with
checker/locker separation always required for an independence
claim — stricter than B57's where-required rule), and the
attestation hash is plain SHA-256 over canonical JSON.

## 2. The attestation packet

An independence attestation
(`resolution-checker-independence-attestation-v1`) accompanies
the B57 executed-check packet. Every binding below must hold
or the pair is refused, never counted, and the record stays
unresolved-due:

| Binding | Rule |
|---|---|
| Shape | strict field allowlists at every level; an `outcome`, passage or URL field smuggled into the attestation is refused, so the attestation is outcome-blind by shape |
| Record | `predictionId` and `recordHash` equal the locked record's id and hash exactly |
| Checker | `checkerId` equals the packet's `checkedBy` and the capture's `checkerId` (case/whitespace-normalized, so trivial respelling is not separation) |
| Role roster | locker, grader, claim author, owner and labeller ids are all named — a missing role identity makes independence unprovable and is refused, never assumed; roster locker equals the locked record's `lockedBy`; the checker differs from every roster identity. An empty labeller list is accepted against the four named roles only (real labellers are unsecured; the prohibited-identity count in the output says exactly what was proven distinct) |
| Declarations | strict booleans, all `true`: no financial interest, no outcome knowledge at attestation, blind to grade and comparator, no locker discussion of the outcome, will use the locked rule only. `conflictDisclosure` is exactly `"none"` — a disclosed conflict is refused here for owner adjudication, never waved through by this validator |
| Timing | `attestedAt` is full ISO with timezone, at/after the lock and **strictly before the locked deadline** (attesting at/after the deadline, when the outcome is knowable, is refused however honest), and before retrieval. `validUntil` covers `resolvedAt` and is at most 180 days after `attestedAt` — no expired, and no stale open-ended, attestations |
| Hash | `attestationSha256` is the exact SHA-256, lowercase hex, of the canonical JSON (keys sorted recursively) of every other field, so any post-hoc edit breaks the binding |
| Paired packet | the B57 capture packet must itself be accepted; an attestation cannot rescue a refused check |

Accepted binary pairs count toward gate N; accepted cited
void/tie pairs are accounted only and never inflate gate N.
A second attestation after an accepted one is a refused
duplicate, whatever it claims — accepted **exactly once**,
never replaced. A prior *refused* attempt does not block a
corrected attestation, but it is counted
(`priorRefusedAttempts`) and must stay on record. Unknown-id
attestations are refused orphans; a packet with no attestation
is counted (`packetsWithoutAttestation`). In a batch,
**selective exclusion** refuses completion: every record due
at the as-of must have an accepted pair or remain listed
`missingDue` (id hashes only), with `complete: false` and
`gateClaimBlocked: true`. Partition arithmetic is re-asserted
before any report: due = binary + void/tie + missing,
submitted = accepted + refused, gate N = binary.

## 3. An accepted attestation is not proven independence

A valid attestation proves the declaration is internally bound
and untampered since hashing: this checker, this roster, these
declarations, this pre-deadline instant, against this locked
record hash, paired with an accepted capture packet. It cannot
prove the identities are who they claim to be (identity
strings are self-asserted, not authentication), that the
declarations are true, or that the clock was honest (the
validator refuses impossible orderings; it cannot prove a
timestamp). `independenceProven` is therefore pinned `false`
in every output, alongside `verified`, `resolvedReal`,
`gatePass` and `ratingChange`. Independence in fact remains a
human/owner verification step, and checker self-attestation
limits apply — the same limit B27, B56 and B57 state for
completeness validation generally.

Whether this attestation standard is required for real checks
at all, whether checker separation from owner/grader/author/
labellers is required or only checker ≠ locker, the 180-day
validity bound, and who the real identities are, remain an
owner decision and operator facts to name before any real
check — this validator enforces the rehearsal standard, it
does not invent real identities and contacts nobody.

## 4. Synthetic dry run and hand-verified numbers

`tools/resolution-checker-independence-dry-run.js` reuses the
B57 synthetic locked records and capture packets (checker made
distinct on every record; invented roster identities including
two synthetic labellers — real labellers remain unsecured and
nobody is contacted), builds complete attestations, and walks
31 scenarios: the main batch, prohibited-identity counting,
checker equals locker / grader / claim author / owner /
labeller, missing roster role, roster-locker mismatch,
checker-binding and record-hash mismatch, attested after /
exactly at the deadline, attested before the lock, expired
and over-long validity, naive timestamp, financial-interest /
outcome-knowledge / grade-blindness declarations refused,
disclosed conflict, smuggled outcome field, hash tamper and
malformed hash, refused capture not rescued, duplicate,
selective batch, packet without attestation, unknown-id
orphan, corrected-after-refused, and exact partition
arithmetic. It reads no files, has no write mode, and outputs
**counts and hashes only** — no raw ids, identities,
disclosures or locked text; errors are codes, not values.

```
node tools/resolution-checker-independence-dry-run.js simulate
node --test tests/b58-checker-independence.test.js
```

Exit 0 = all scenarios as expected (verdict `SYNTHETIC-ONLY`,
the best possible); 1 = `FAIL-DISCREPANCY`/scenario mismatch;
2 = usage/refused. `verified`, `resolvedReal`, `gatePass`,
`ratingChange` and `independenceProven` are pinned `false` in
every output.

Hand-verified fixture arithmetic and hashes (worked with
`sha256sum` and calendar arithmetic independently of the tool
before assertion; the literal canonical string is pinned in
the test):

- Record 1 attestation canonical JSON hashes to
  `13bcce0645861be3eadf65313e4be7ef5a7d63920ee37b4dcf2b423b6f39c079`
  (hash12 `13bcce064586`); checker identity hash12
  `4e1fb25307fd`.
- Timing: attested 2027-01-05T12:00:00Z is exactly 1 day
  before the 2027-01-06T12:00:00Z deadline; `validUntil`
  2027-02-15T09:00:00Z is 40.875 days after attestation and
  14 days after the 2027-02-01T09:00:00Z resolution — inside
  the 180-day bound (2027-01-05 + 180 days = 2027-07-04).
- Prohibited identities per attestation: **6** = locker +
  grader + claim author + owner + 2 labellers; declarations
  **6** (5 booleans + conflict disclosure).
- Main batch partition: **due 5 = 3 binary + 2 void/tie
  (1 void + 1 tie) + 0 missing**; submitted 5 = 5 accepted +
  0 refused; **gate N = 3** (void/tie accounted, never gate).
  The third record, accepted by B57 alone when checked by its
  locker, is refused here under an independence claim —
  proving the stricter standard is enforced, not assumed.
- Duplicate walk: submitted 6 = 5 accepted + 1 refused, gate N
  still 3. Selective walk (1 of 5 due attested): missing 4,
  incomplete, gate claim blocked. Packet-without-attestation
  walk (4 of 5 attested): missing 1, counted 1, blocked.
  Orphan walk: accepted 0, gate 0, missing 5, orphan 1.

## 5. Where real attestations would live

Real independence attestations name real checker/roster
identities and disclosures: they are **workspace-only (never
committed)**, alongside the ledgers and real executed-check
packets under `~/workspace/oddity-intelligence/`, in the
B27/B56/B57 convention. Repo docs and tool output carry
counts, categories and hashes only. This milestone creates no
real attestation and records no owner decision.

## 6. Limits and undo

- This validator and dry run prove attestation binding and
  refusal behaviour on synthetic records. They prove no
  checker independent in fact, execute no real check, fetch
  no source, secure no labeller, meet no gate and move no
  rating: real **resolved N=0**, cohort 51/60, queue 60,
  labellers unsecured, **Gate B FAIL/BLOCKED**, rating
  **3.8/5** frozen.
- Identity strings are not authentication, declarations are
  self-asserted, and timestamps are self-asserted (the
  validator refuses impossible orderings, it cannot prove a
  clock). Independent verification of a real checker remains
  a separate human/owner step and has not happened for any
  record.
- Not pushed, not deployed, nothing published; production,
  `site/`, the frozen grader, real ledgers, the milestone
  register and morning review untouched. Undo: revert the B58
  commit / delete branch
  `milestone/b58-checker-independence`; no existing file was
  modified, so removal cannot affect the deployed site or the
  frozen grader.
