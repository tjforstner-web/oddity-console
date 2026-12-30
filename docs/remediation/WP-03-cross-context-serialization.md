# WP-03 — Browser-local cross-context write serialization

**Findings:** AVX-02, G-01  
**Disposition:** SCOPED DEFERRAL — no concurrency fix is claimed.  
**Named verification owner:** ApexVoidX remediation agent.

## Why a partial lock is unsafe

The affected stores currently expose synchronous localStorage-style read/modify/write APIs. The Web Locks API is asynchronous; adding a lock only around selected callers while leaving other write paths unguarded would not serialize the canonical store. IndexedDB transactions do not make localStorage writes atomic. A read-before-write or localStorage lease marker is not an inter-context lock and is vulnerable to races and stale leases.

The store family includes Native Store, ALK, learning governance, Vault, CLR, and additional browser-local stores. Changing only one or two stores would create inconsistent concurrency guarantees and could make callers believe they are protected when they are not.

## Deferred implementation scope

1. Inventory every browser-local store and every write entry point, including import, restore, migration, projection rebuild, and recovery paths.
2. Define one asynchronous transaction/lock contract and propagate it through every caller before claiming serialization.
3. Use Web Locks for cross-tab mutual exclusion where available, with a fail-closed or explicitly scoped fallback; alternatively move canonical writes to IndexedDB transactions. Do not mix localStorage writes with a claim of IndexedDB atomicity.
4. Add deterministic two-context interleaving tests for same-record and distinct-record writes, including concurrent import/restore and partial-write fault injection.
5. Test lock release after exceptions, browser restart, tab closure, unsupported Web Locks, and recovery after a partially committed multi-store operation.
6. Reproduce the critical interleavings in the Chromium harness.

## Verification plan

Run `npm test` and `npm run test:browser` on the exact PR head. The tests must demonstrate lost-update failure on the pre-fix implementation and no lost canonical records after the complete contract is applied. The test harness must control scheduling deterministically; timing-only stress loops are insufficient.

## User-facing qualification

Until this package is implemented and tested, cross-tab and cross-context concurrent writes are **UNVERIFIED**. Single-tab sequential behavior must not be described as multi-tab safety. No store data was changed by this deferral.

**Tests in this PR:** none; this is a scoped engineering deferral, not a fix. AVX-02 and G-01 remain OPEN.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.