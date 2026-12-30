# WP-05 — Host-attested provider locality

**Finding:** AVX-05  
**Status:** Fail-closed implementation and regression tests pass on draft PR #50 head `da83253bc06cbfc3243ef7f82387c7cd7437f5f6`.  
**Named verification owner:** ApexVoidX remediation agent.

## Chosen V1 path

No real model or local speech adapter is connected in V1. Therefore V1 does not accept caller-supplied locality assertions. The runtime now discards `provider.local` during registration and stores `local: false`; provider selection cannot use that field to bypass private-offline restrictions. Direct `localEngine: true` and `localVoice: true` request flags are treated as untrusted assertions and do not authorize native/private-offline speech. The Intelligence UI explains that browser-reported local voice metadata is not a host-owned attestation.

This is deliberately fail-closed and means local speech recognition/synthesis is unavailable in native/private-offline modes until a host-owned adapter contract and audited invocation path exist. Assisted/Hybrid speech remains subject to its existing egress and mode permissions.

## Regression evidence

- Added `tests/provider-locality-attestation.test.js` for forged `provider.local: true`, direct `localEngine/localVoice` booleans, and the disclosed V1 limitation.
- Updated `tests/runtime.test.js` so private-offline voice/provider expectations match the fail-closed policy.
- Fail-before evidence: the test-only commit `69263aec4bc9cc5bce980d16230f6e88e2223d45` failed Node 22/24/26 and Chromium browser acceptance. The Node 22 log shows both AVX-05 tests failed because the forged local assertions were accepted (`actual: true`, `expected: false`).
- The runtime source SHA-256 manifest was updated for the intentional `site/assets/runtime.js` change. The source manifest check must pass on the current PR head; a manifest mismatch is not to be waived.
- GitHub Actions on the latest PR head passed Node 22, Node 24, Node 26, source asset-hash verification, and Chromium browser acceptance. No local test run is claimed.

## Limits and remaining acceptance

This closes only the caller-controlled locality bypass in the V1 runtime path if all regression checks pass. It does not implement a trusted local adapter, model adapter, remote adapter audit trail, or provider contract. Those remain explicitly unimplemented. Do not claim a connected local model or local speech engine.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.