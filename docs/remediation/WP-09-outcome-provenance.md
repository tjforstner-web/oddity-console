# WP-09 — Outcome provenance

**Findings:** AVX-09, G-06  
**Status:** Additive outcome metadata and regression tests are on this isolated draft branch; exact-head CI is pending.  
**Named verification owner:** ApexVoidX remediation agent.  
**Baseline:** main 4c48b184315cb4ec7e65391bbd6368bd4ff16e3a.

## Implemented

- Existing outcome fields `result`, `evidence`, `recordedAt`, and `executedCheck` remain for compatibility.
- Every newly recorded outcome includes `attribution: "owner-reported"`; references do not transform a user's assertion into an independently verified fact.
- `executedCheck: true` maps to `executionStatus: "owner-asserted-execution"` and `independentlyExecuted: false`. It is not evidence that an independent process ran.
- Evidence metadata is stored separately in `evidenceReferences`: reference URI/ID, source label, capture timestamp, stance, freshness, and verification status.
- Caller-supplied references are always labelled `owner-supplied-unverified`; the outcome remains `not-independently-verified`. The implementation does not fetch or authenticate sources and never trusts a caller-supplied verificationStatus.
- Up to 20 references are accepted. References must use HTTP(S) URLs or local `evidence:`/`vault:` IDs, have a source label, valid ISO 8601 capture time not later than outcome time, and a stance of supports/contradicts/unclear. Invalid/future/duplicate references are refused.
- References older than the default 365-day freshness window are preserved and labelled stale. The window can be explicitly overridden through `opts.maxEvidenceAgeDays`; it is a product heuristic, not an external standard.
- Supporting and contradicting references are both retained. Mixed stances are surfaced as `conflicting` or `conflicting-and-stale`; the owner-entered outcome result is not silently changed.

## Regression tests

Added tests for:
- no references: owner-reported, empty reference set, no independent execution even when executedCheck is true;
- valid references: separate source/capture/stance fields and owner-supplied-unverified status;
- malformed scheme, missing source, invalid timestamp, future timestamp, and duplicate reference rejection;
- stale references retained and labelled;
- conflicting supporting/contradicting references retained together without changing the owner assertion.

## Verification

- **Fail-before branch:** `verification/wp-09-outcome-provenance-red-before-20261230`, commit `5edfe899b7b86d9b77ba753de6552519611fc0e0`, based directly on baseline `4c48b184315cb4ec7e65391bbd6368bd4ff16e3a`. Node 22, 24 and 26 all **FAILED**, as expected. Node 22 reported **384 tests / 374 passed / 4 failed / 6 TODO**. The four new regressions failed because attribution/reference metadata was absent and malformed/conflicting references were not modelled by the baseline implementation.
- **Pass-after PR head:** `64500dc1f96a070744df738a99d715ddae87a3df`. Node 22, 24 and 26 regression suites **PASS**; ACI hash manifest **PASS**; Chromium browser acceptance **PASS**. Node 22 reports **384 tests / 378 passed / 0 failed / 6 TODO**. The browser run is GitHub Actions evidence; no local run is claimed.
- Local `npm test` and `npm run test:browser` were not run; the execution environment cannot resolve GitHub for a local checkout.

## Limits and dependencies

- Supplied source pointers are not dereferenced, fetched, checked for availability, or independently authenticated. All remain owner-supplied-unverified until a distinct verifier and evidence artifact exist.
- Contradictory source stances are preserved as conflicting, not resolved by the code.
- This PR is based on the frozen main baseline; it must be reconciled with WP-02's full-record integrity representation before merge. WP-02 covers evidenceReferences under its full-record integrity scheme. No existing record was rewritten, and no migration was run.
- No network egress, telemetry, API credentials, or provider adapter was added.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.