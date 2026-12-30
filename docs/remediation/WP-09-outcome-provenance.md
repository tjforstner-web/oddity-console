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

- A baseline test-only branch `verification/wp-09-outcome-provenance-red-before-20261230` at baseline commit `4c48b184315cb4ec7e65391bbd6368bd4ff16e3a` contains the same WP-09 regression tests but not the implementation. Its CI result is pending; it is intended to capture fail-before output.
- The implementation PR's exact-head Node/ACI/Chromium results are pending; do not infer a pass from the test source.
- Local npm test and browser tests were not run; the execution environment cannot resolve GitHub for a local checkout.

## Limits and dependencies

- Supplied source pointers are not dereferenced, fetched, checked for availability, or independently authenticated. All remain owner-supplied-unverified until a distinct verifier and evidence artifact exist.
- Contradictory source stances are preserved as conflicting, not resolved by the code.
- This PR is based on the frozen main baseline; it must be reconciled with WP-02's full-record integrity representation before merge. WP-02 covers evidenceReferences under its full-record integrity scheme. No existing record was rewritten, and no migration was run.
- No network egress, telemetry, API credentials, or provider adapter was added.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.