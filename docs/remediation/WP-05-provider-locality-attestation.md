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
- **Fresh fail-before baseline branch:** `verification/wp-05-provider-locality-red-before-20261230`, test-only head `21a04771710e05430dc9ddd22d7c765c125ffa12`, based on frozen main. Node 22/24/26 all FAILED, while ACI hash passed. Node 22 reported 383 tests, 372 pass, 5 fail, 6 TODO. The failures show `provider.local: true`, untrusted registry locality, and localEngine/localVoice booleans being accepted where the new contract expects denial.
- The runtime source SHA-256 manifest was updated for the intentional `site/assets/runtime.js` change; the ACI manifest check must pass on the PR head.
- **Pass-after evidence:** draft implementation head `4f0eb7ef96269e47924ee572df987d05db57e6a6` passed Node 22/24/26, ACI hash, and Chromium browser acceptance. No local test run is claimed.
- An earlier test-only failure on another candidate branch is retained in workflow history; the fresh frozen-main red branch above is the finding-specific evidence used here.

## Limits and remaining acceptance

This closes only the caller-controlled locality bypass in the V1 runtime path if all regression checks pass. It does not implement a trusted local adapter, model adapter, remote adapter audit trail, or provider contract. Those remain explicitly unimplemented. Do not claim a connected local model or local speech engine.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.