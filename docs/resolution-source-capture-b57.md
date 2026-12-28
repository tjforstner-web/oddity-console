# B57 — Resolution source-capture provenance validator + synthetic dry run

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification; zero VERIFIED rows until independently
checked). Rating **3.8/5** frozen; frozen grader/scoring
unchanged; **resolved N=0**; cohort 51/60 included, 3 excluded
(counts only — no cohort claim content was inspected or is
communicated here); queue 60 pending; labellers unsecured
(owner-blocked); **Gate B FAIL/BLOCKED**.

**Nothing is resolved by this milestone.** No source is fetched,
no check is executed, no outcome is recorded for any real
record, and nothing is locked, labelled, scored for real,
published, deployed, pushed, contacted or spent. This milestone
defines and proves — on synthetic fixtures only — the
source-capture evidence packet an executed check must carry
before it may count, extending B27 (core check completeness)
and the B56 runbook (operator sequence). Real ledger, cohort
and queue files were not read or touched; every figure below is
synthetic or a count/hash already published in earlier
milestones.

## 1. Why capture provenance is a separate binding

B27 already refuses an executed check that is early, duplicate,
incomplete, hash-unbound, or uncited. It does not bind the
captured source itself. Without capture binding, a
complete-looking check could still:

- cite a tracking-laden, credential-bearing or otherwise
  non-canonical URL variant, so two captures of "the same"
  source cannot be compared and a secret rides along in the
  locator;
- quote a passage that was edited after capture, or give no
  locator at which anyone could find it again;
- claim a retrieval instant before the deadline (backdated
  capture) while dating the resolution after it;
- be executed by the same identity that locked the record,
  where separation between locker and checker is required;
- substitute a more convenient source for the locked
  `sourceOfTruth`, or detach the outcome/citation from the
  capture that supposedly supports it.

B57 closes those gaps as packet-shape rules. It invents no new
canonicalization or hashing convention: URL canonicalization
and passage hashing reuse `canonicalUrl` / `passageHash` from
`site/assets/competitive-engine.js`, the core check reuses B27
`validateCheckRecord` unchanged, and locked records are built
and verified with `prediction-ledger.js`
(`lockPrediction` / `verifyLedger` / `ruleAuthorizes`).

## 2. The evidence packet

An executed-check packet is the B27 check record plus a
`sourceCapture` block. Every binding below must hold or the
packet is refused, never counted, and the record stays
unresolved-due:

| Binding | Rule |
|---|---|
| Record | `predictionId` and `recordHash` in both packet and capture equal the locked record's id and hash exactly |
| Outcome | `outcome` is `0`, `1`, `"void"` or `"tie"`; `sourceCapture.outcome` equals it; `executedCheck: true`; `excluded: true` refused |
| Source URL | `sourceCapture.url` is https, whitespace-free, and canonicalizes (www and default port stripped, tracking parameters dropped, query sorted, fragment dropped, trailing slash trimmed) to exactly `sourceCapture.canonicalUrl`. A URL carrying credentials or sensitive (token/auth/secret/session…) parameters is refused outright — canonicalization must not launder secrets into a clean-looking form |
| Locator | `passageLocator` present and substantive (≥ 3 chars); B27 `sourceLocator` is exactly `canonicalUrl + " " + passageLocator`, so the core check and the capture name the same place |
| Source identity | `checkSource` reproduces the locked `sourceOfTruth` (whitespace-normalized); substituting a secondary summary is refused however plausible |
| Passage | substantive (≥ 20 chars), unpadded (so the hash convention is unambiguous), and `passageSha256` is its exact SHA-256, lowercase hex |
| Retrieval time | `sourceCapture.retrievedAt` and `sourceRetrievedAt` are the same instant, full ISO with timezone, **at/after the locked deadline** and at/after the lock, not after `resolvedAt`, and `resolvedAt` not after the validation as-of. Early, backdated and future-dated captures are all refused |
| Checker/locker | `sourceCapture.checkerId` equals `checkedBy`; `sourceCapture.lockerId` equals the locked record's `lockedBy`; checker ≠ locker wherever separation is required — the locked record's `checkerMustDifferFromLocker` flag, or caller `requireCheckerDistinctFromLocker`. Identity comparison is case/whitespace-normalized, so trivial respelling is not separation. If required separation cannot be proven from named identities, the packet is refused |
| Citation | binary cites the locked `resolutionTest` exactly in `resolutionRuleCitation`; `"void"`/`"tie"` cite the locked `voidRule`/`tieRule` exactly in `ruleCitation`, state the pre-registered condition in `ruleConditionEvidence` (≥ 20 chars), and the locked rule must itself authorize that outcome (B27/`ruleAuthorizes`) |
| Shape | strict field allowlists for packet and capture; unknown fields are refused, not ignored |

Accepted binary packets count toward gate N; accepted cited
void/tie packets are accounted only and never inflate gate N.
A second packet after an accepted packet is a refused
duplicate, whatever outcome it claims — accepted **exactly
once**, never replaced. A prior *refused* attempt does not
block a corrected packet, but it is counted
(`priorRefusedAttempts`) and must stay on record. Unknown-id
packets are refused orphans. In a batch, **selective
exclusion** refuses completion: every record due at the as-of
must have an accepted packet or remain listed `missingDue`
(id hashes only), with `complete: false` and
`gateClaimBlocked: true`. Partition arithmetic is re-asserted
before any report: due = binary + void/tie + missing,
submitted = accepted + refused, gate N = binary.

## 3. Completeness is not truth

A valid packet proves the capture is internally bound and
untampered since hashing: this canonical URL, this locator,
this passage hash, this retrieval instant, these checker/locker
identities, this outcome, this citation, against this locked
record hash. It cannot prove the URL was really fetched, that
the passage really appears at the locator, that the identities
are who they claim to be (identity strings are self-asserted,
not authentication), or that the outcome follows from the
passage. That remains a human/independent verification step,
and checker self-attestation limits apply — the same limit B27
and B56 state for completeness validation generally. Two
genuinely different releases that canonicalize alike (for
example differing only by fragment) still need distinct
locators/passages to be distinguishable; the packet binds both,
so the distinction is preserved where it matters.

## 4. Synthetic dry run and hand-verified numbers

`tools/resolution-source-capture-dry-run.js` generates five
synthetic locked records in-code (invented propositions,
passages and `example.test` URLs; deadlines in January 2027 so
every capture is after its deadline at the 2027-02-01 as-of),
builds complete packets, and walks 29 scenarios: the main
batch, canonical equivalence and mismatch, sensitive-parameter
and http URLs, early retrieval, early resolution, backdated
resolution, future-dated check, retrieval-binding mismatch,
passage-hash mismatch, missing locator, checker-equals-locker
where required / where not required / where the caller requires
it, locker-identity mismatch, source substitution, unbound
source locator, capture-outcome mismatch, record-hash
mismatch, uncited void, miscited binary, duplicate,
selective batch, unknown-id orphan, `excluded: true`, unknown
field, corrected-after-refused, and exact partition arithmetic.
It reads no files, has no write mode, and outputs **counts and
hashes only** — no raw ids, URLs, passages, locators,
identities or locked text; errors are codes, not values.

```
node tools/resolution-source-capture-dry-run.js simulate
node --test tests/b57-resolution-source-capture.test.js
```

Exit 0 = all scenarios as expected (verdict `SYNTHETIC-ONLY`,
the best possible); 1 = `FAIL-DISCREPANCY`/scenario mismatch;
2 = usage/refused. `verified`, `resolvedReal`, `gatePass` and
`ratingChange` are pinned `false` in every output.

Hand-verified fixture arithmetic and hashes (worked with
`node:crypto` independently of the tool's competitive-engine
hash before assertion; full values pinned in the test):

- Canonicalization: `https://www.example.test:443/data/?utm_source=x&b=2&a=1#table-1`
  → `https://example.test/data?a=1&b=2` (www, default port,
  `utm_source` and fragment stripped; query sorted `a` before
  `b`; trailing slash trimmed). SHA-256 of the canonical URL,
  first 12 hex: `185aa8fafa25`.
- Passage SHA-256 values (exact synthetic passages):
  value-12 `b38d1358b7b13288f2aacad6d8c3131b0ef9b1e00c0bdc7bd2fef3296db36b65`;
  value-8 `836ec1155949b1185b3c69495e31ad4a559375958b92f4ef5facb1d7a0fcb5f3`;
  discontinued-notice `25393bf4196148b6c4500f109bfcd1955024dce25e057bee328ae90e98f65d42`;
  value-10 `c019699dfb13ce31b8b3ae77d1fd7c4aa7f1d8efe1138f19bbac3bc2b84b02fc`;
  value-14 `e547fc2971ae6b24d6ca4a36ebbaf0f525365f4bb85f3d03eec5de4c44a08a77`.
- Main batch partition: **due 5 = 3 binary + 2 void/tie
  (1 void + 1 tie) + 0 missing**; submitted 5 = 5 accepted +
  0 refused; **gate N = 3** (void/tie accounted, never gate).
  The fifth record has separation not required and is checked
  by the locker: accepted, proving separation is enforced
  where required and not invented where it is not; the same
  packet under caller-required separation is refused.
- Duplicate walk: submitted 6 = 5 accepted + 1 refused, gate N
  still 3. Selective walk (1 of 5 due submitted): missing 4,
  incomplete, gate claim blocked. Orphan walk: accepted 0,
  gate 0, missing 5.

## 5. Where real packets would live

Real executed-check packets copy locked proposition/rule text
and captured source passages: they are **workspace-only (never
committed)**, alongside the ledgers under
`~/workspace/oddity-intelligence/`, in the B27/B56 convention.
Repo docs and tool output carry counts, categories and hashes
only. This milestone creates no real packet and records no
owner decision; whether checker/locker separation is required
for any real record, and who the locker/checker identities are,
remain owner/operator facts to name at lock and check time —
the validator enforces the requirement, it does not invent it.

## 6. Limits and undo

- This validator and dry run prove packet binding and refusal
  behaviour on synthetic records. They prove no prediction
  accurate, execute no real check, fetch no source, secure no
  labeller, meet no gate and move no rating: real
  **resolved N=0**, cohort 51/60, queue 60,
  **Gate B FAIL/BLOCKED**, rating **3.8/5** frozen.
- Identity strings are not authentication, timestamps are
  self-asserted (the validator refuses impossible orderings,
  it cannot prove a clock), and a passage hash proves
  integrity since hashing, not presence at the locator.
  Independent verification of a real capture remains a
  separate human step and has not happened for any record.
- Not pushed, not deployed, nothing published; production,
  `site/`, the frozen grader, real ledgers, the milestone
  register and morning review untouched. Undo: revert the B57
  commit / delete branch
  `milestone/b57-resolution-source-capture`; no existing file
  was modified, so removal cannot affect the deployed site or
  the frozen grader.
