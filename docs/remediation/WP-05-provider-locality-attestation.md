# WP-05 — Host-attested provider locality

# WP-05 — Provider locality attestation

**Finding:** AVX-05  
**Status:** DEFERRED — no executable code changed.  
**Named verification owner:** ApexVoidX remediation agent.

## Required remediation

Remove trust in caller-controlled provider.local=true. Locality must be attested only by host-owned code that controls the provider invocation path. An untrusted provider object must not bypass egress authorization by self-declaring locality. Keep real model adapters unimplemented until an adapter contract and output audit trail are accepted.

## Verification plan

Add negative tests for forged local:true, provider mutation after registration, remote provider with false/true locality flags, and host-attested local provider. Assert egress authorization fails closed for untrusted assertions. Run npm test and browser tests on exact PR head.

**Tests in this PR:** none; documentation-only deferral. AVX-05 remains OPEN.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored change; requires substantive human owner review.