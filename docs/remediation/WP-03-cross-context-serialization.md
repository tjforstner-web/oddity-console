# WP-03 — Browser-local cross-context write serialization

**Findings:** AVX-02, G-01  
**Disposition:** SCOPED DEFERRAL — no complete concurrency fix is claimed.  
**Named verification owner:** ApexVoidX remediation agent.  
**Baseline:** main 4c48b184315cb4ec7e65391bbd6368bd4ff16e3a.

## Source inventory completed so far

The following current-main modules contain browser-local write paths and are in scope for the cross-context audit. This is a source-search inventory, not a claim that every call path has been traced; completeness remains **UNVERIFIED**.

| Store / module | Observed write surface | Key lifecycle concerns |
|---|---|---|
| Native Store — `native-store.js` | storage adapter save/merge/recovery writes | record append/update, import/restore, quarantine, migration |
| ALK — `learning-kernel.js` | primary key + quarantine | append events, import/export, chain/quarantine recovery |
| Learning Governance — `learning-governance.js` | append-only ledger + quarantine | proposals, validation, approval, retraction, application/correction |
| Vault event store — `vault-event-store.js` | event journal + snapshots | event append, projection rebuild, rollback/restore |
| CLR / calibration — `learning.js` | direct localStorage writes, restore paths | outcome/calibration updates, corrections, import/restore |
| Experience bridge — `experience-bridge.js` | ALK, CLR projection, pending transaction, retry queue | multi-key commit, partial failure, idempotent projection |
| ACI — `aci.js` | state key + corrupt backup | investigation/outcome/strategy state, corruption handling |
| Unknowns register — `unknowns-register.js` | register key | read/modify/write updates |
| Recovery package — `recovery-package.js` | multi-key restore/remove/write | coordinated restore, lease/quarantine, rollback |
| Native Browsing — `native-browsing.js` | task store + lease; also sessionStorage tab ID | lease ownership, shared task state, concurrent run completion |
| Prediction ledger UI — `prediction-ledger-ui.js` | prediction array key | concurrent prediction updates |
| Research store — `site/research/js/store.js` | research data key | local research record updates |
| Scanner history — `console.js`, `scanner-history-transfer.js` | history and transfer keys | scanner history clear/import/export |
| Intelligence signal store — `intelligence.js` | signal state key | signal status/draft updates |
| Specialist candidate stores — `possibility.js`, `superstructure.js`, `beyond-frontier.js` | module-specific keys | candidate/strategy updates and promotion lifecycle |

Search results also show tests and browser harness code with storage writes; those are fixtures, not canonical stores, but must be kept separate from production storage paths. Further recursive call-graph and test-harness inspection is still required before this inventory can be called exhaustive.

## Why a partial lock is unsafe

The affected modules expose synchronous localStorage-style read/modify/write APIs. The Web Locks API is asynchronous; changing a write boundary to wait for a lock therefore changes its API and callers. Wrapping only one or two modules does not serialize the other writers. IndexedDB transactions do not make separate localStorage writes atomic. A read-before-write check, `storage` event, or localStorage lease marker is not a cross-context mutual-exclusion guarantee and can race or become stale.

A separate older hardening candidate (PR #41) contains an origin-wide Web Locks pattern for Native Store official writes, but it is based on an older main and spans many unrelated modules. It is not merged, not a substitute for this complete cross-store inventory, and has not been imported wholesale. Its limited Native Store pattern does not establish safety for ALK, governance, Vault, CLR, ACI, recovery, or other local stores.

## Deferred implementation scope

1. Complete the inventory from the source tree, including every direct `localStorage` and injected `storage.setItem/removeItem` path, read-modify-write call chain, and import/restore/migration path.
2. Define a single asynchronous transaction contract for this origin and explicit store ownership/transaction boundaries.
3. Convert every canonical writer and all callers to await the same Web Locks contract where supported, or move the canonical records to IndexedDB transactions. Do not mix localStorage writes with a claim of IndexedDB atomicity.
4. Define fail-closed behavior for browsers without Web Locks, lock release after exceptions, and recoverable multi-key commits. A local lock fallback cannot be represented as cross-tab safe unless its mutual-exclusion semantics are established.
5. Add deterministic two-context interleaving tests for same-record and distinct-record writes, plus concurrent import/restore, multi-store ALK→CLR projection, quota/error injection, partial commit and recovery.
6. Reproduce the critical interleavings in the Chromium harness with two pages sharing one disk-backed profile, then close/reopen and verify all canonical records and histories.

## Verification plan

Run `npm test` and `npm run test:browser` on the exact implementation head. Tests must demonstrate lost-update failure on the pre-fix implementation and no lost canonical records after the complete contract is applied. The harness must control scheduling deterministically; timing-only stress loops are insufficient.

**Minimum closure evidence:** a complete writer inventory; all relevant public APIs/callers converted; deterministic red-before/green-after two-context tests for every canonical writer class; Chromium persistent-profile test; exception/partial-write/restart recovery tests; and exact-head CI logs.

## User-facing qualification and status

Cross-tab and cross-context concurrent writes are **UNVERIFIED**. Sequential single-tab behavior is not evidence of multi-tab safety. No store data was changed by this deferral. A lock protecting Native Store alone must not be generalized to every browser-local store.

**Tests in this PR:** none; this is a scoped engineering deferral, not a fix. AVX-02 and G-01 remain OPEN.  
**Verification owner:** ApexVoidX remediation agent.  
**Verification plan:** complete the inventory, design one consistent awaited transaction contract, migrate all canonical writers/callers, then attach deterministic red/green and persistent-profile Chromium evidence.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.