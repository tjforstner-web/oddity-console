# WP-05 — Host-attested provider locality

**Finding:** AVX-05  
**Status:** Source and regression changes are on this draft branch; exact-head CI verification is pending.  
**Named verification owner:** ApexVoidX remediation agent.  
**Baseline:** main 4c48b184315cb4ec7e65391bbd6368bd4ff16e3a.

## Implemented on the PR branch

- runtime.js discards caller-provided provider.local and records local: false; no trusted host-attested local provider exists in V1.
- Runtime authorization no longer treats caller-provided localEngine: true or localVoice: true as trusted proof in native/private-offline modes. Speech that could reach a vendor cloud is denied in those modes.
- learning-kernel.js no longer reads descriptor.local as a trust signal. Every provider memory read requires explicit egress authorization, and the returned locality label is false.
- No real model adapter has been connected or added. The default adapter boundary remains no-provider/NullAdapter; provider adapters remain gated on an accepted contract and output audit trail.

## Regression coverage

- tests/provider-locality-attestation.test.js: forged provider local: true is discarded by the registry; caller-supplied local speech booleans do not bypass private-offline restrictions.
- tests/learning-kernel.test.js: a declared local provider without data-egress permission is denied; access works only after explicit egress permission; an untrusted registry object returning local: true is still denied.
- tests/runtime.test.js: offline recognition/synthesis assertions now require caller-declared locality to be denied, including voice-session revocation behavior.
- SOURCE-SHA256SUMS was updated for the modified runtime.js; ACI manifest verification is part of the exact-head CI check.

## Verification status

The pre-fix main implementation contains the positive bypass behavior: a descriptor with local: true skips the ALK egress authorization branch, and the pre-fix test explicitly expects successful memory access without dataEgress. The new negative regression tests are designed to fail against that baseline behavior. A separate exact-head test-only red run was not captured; therefore fail-before execution is **UNVERIFIED**, not claimed.

An earlier CI attempt on this PR failed for two concrete reasons: a stale runtime test still expected localVoice: true to succeed after switching offline, and the runtime asset manifest did not match the modified runtime file. Both conditions were corrected on the current branch. The latest CI run for head 5ccbac791138430b4a1562685ea7c7fb0da9f2d2 has not yet returned check conclusions at the time this record was updated. Node, asset-manifest, and Chromium pass status therefore remain **UNVERIFIED** pending current results.

No local test run is claimed. This environment cannot resolve GitHub to create a local checkout.

## Remaining acceptance and limits

- Exact-head Node 22/24/26, ACI manifest, and Chromium checks must complete successfully.
- Confirm no remaining test or UI path relies on caller-provided locality.
- V1 deliberately has no host-attested local speech/model adapter; offline speech is unavailable until one is implemented and reviewed.
- No network adapter was added; no provider egress is enabled by this change.
- Merge remains blocked until WP-01 passes and substantive human owner review occurs.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.