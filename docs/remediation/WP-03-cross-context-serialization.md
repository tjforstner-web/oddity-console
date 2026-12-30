# WP-03 — Browser-local cross-context write serialization

# WP-03 — Cross-context write serialization

**Findings:** AVX-02, G-01  
**Status:** DEFERRED — no executable code changed.  
**Named verification owner:** ApexVoidX remediation agent.

## Required remediation

Inventory every browser-local store and serialize writes with Web Locks, IndexedDB transactions, or a version/CAS check enforced atomically inside the storage write. A read-before-write check is not a lock. Cover Native Store, ALK, learning governance, Vault, CLR, and all other stores discovered by a source-to-store inventory. Define partial-write recovery and conflict behavior.

## Verification plan

Add deterministic interleaving tests with two independent contexts, including same-record and distinct-record updates, and prove no lost updates. Add partial-write fault injection and recovery assertions. Reproduce in Chromium where feasible. Run npm test and npm run test:browser on exact PR head.

**Tests in this PR:** none; documentation-only deferral. Concurrency safety remains UNVERIFIED; no claim of cross-tab safety is made.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored change; requires substantive human owner review.