# WP-03 — Browser-local cross-context write serialization

**Findings:** AVX-02, G-01  
**Disposition:** FOUNDATION IMPLEMENTED — no canonical writer has yet been converted; no cross-store concurrency fix is claimed.  
**Named verification owner:** ApexVoidX remediation agent.  
**Baseline:** main 4c48b184315cb4ec7e65391bbd6368bd4ff16e3a.

## Source inventory — direct write surfaces identified

The following current-main modules contain browser-local write paths and are in scope for the cross-context audit. The inventory below is based on a tracked-source scan for `localStorage`, `sessionStorage`, `storage.setItem`, `storage.removeItem`, and direct write calls in the current `main` baseline. It identifies the current canonical writer modules and primary call surfaces. Full call-graph and every-caller conversion verification remain **UNVERIFIED**.

| Store / module | Observed write surface | Key lifecycle concerns |
|---|---|---|
| Native Store — `native-store.js` | `storageAdapter.save`, `merge`, `recover`, `startEmpty`, quarantine, migration | `native-store-ui.js` and `recovery-package.js` callers; append/update, import/restore, quarantine, migration |
| ALK — `learning-kernel.js` | `persist` and quarantine writes | append events, import/export, chain/quarantine recovery |
| Learning Governance — `learning-governance.js` | `persist` and quarantine writes | proposals, validation, approval, retraction, application/correction |
| Vault event store — `vault-event-store.js` | `writeRawVerified`, event/projection writes and snapshot restore | `learning.js`, `console.js`, `recovery-package.js` callers; event append, projection rebuild, rollback/restore |
| CLR / calibration — `learning.js` | generic `write`, raw-key writes, snapshot rollback and restore paths | outcome/calibration updates, corrections, import/restore |
| Experience bridge — `experience-bridge.js` | ALK, CLR projection, pending transaction, retry queue, quarantine | multi-key commit, partial failure, idempotent projection; `console.js` and `intelligence.js` callers |
| ACI — `aci.js` | `persist`, corrupt backup and quarantine writes | `learning.js`, `console.js`, `intelligence.js` callers; investigation/outcome/strategy state, corruption handling |
| Unknowns register — `unknowns-register.js` | adapter `save` | `unknowns-register-ui.js` callers; read/modify/write updates |
| Recovery package — `recovery-package.js` | multi-key managed-store restore/remove/write, Native Browsing state + lease | coordinated restore, lease/quarantine, rollback; Native Store/ALK/CLR/ACI/governance/Vault participants |
| Native Browsing — `native-browsing.js` | `save`, lease claim/heartbeat/release; `sessionStorage` tab ID is non-canonical | lease ownership, shared task state, concurrent run completion |
| Prediction ledger UI — `prediction-ledger-ui.js` | `save` of prediction array | prediction create/update/import flows; `prediction-ledger.js` is pure logic |
| Research store — `site/research/js/store.js` | `store.save` | local research record updates; same site origin and therefore same lock scope |
| Scanner history — `console.js`, `scanner-history-transfer.js` | `saveHistory`, clear, transfer import | scanner history clear/import/export |
| Intelligence signal store — `intelligence.js` | `persistLocal` | signal status/draft updates |
| Specialist candidate stores — `possibility.js`, `superstructure.js`, `beyond-frontier.js`, `multiplication.js` | module-specific `persist` | PEL/ACS/ODI/IME candidate and strategy updates and promotion lifecycle |

Additional source observations: `native-intelligence.js`, `prediction-ledger.js`, and `hode.js` contain no direct storage write in the scanned source; `native-store-ui.js` delegates to Native Store; `native-browsing.js` uses `sessionStorage` only for a per-tab identifier and localStorage for canonical task/lease state. `scripts/browser-smoke.js` and `tests/**` contain fixture writes and are not production canonical stores. The inventory is complete for direct write hits returned by the source search, but caller/call-graph completeness remains **UNVERIFIED**.


## WP-03 design decision record — foundation

**Decision:** use one origin-wide Web Locks name, `avx:store:transaction`, with shared mode for canonical reads and exclusive mode for every canonical write. This is intentionally coarser than per-store locks. The same-origin stores share one write-ahead journal and multi-store operations must exclude every reader/writer while the journal is applied; a single coarse lock avoids lock-order deadlocks and prevents a reader from observing a half-applied cross-store operation. Write throughput is not the optimization target for this single-user local application.

**Timeout and fallback:** every request carries `AbortSignal.timeout(10_000)`. If Web Locks or `AbortSignal.timeout` is unavailable, the coordinator rejects the operation. There is no localStorage lease or unlocked fallback.

**Multi-store atomicity model:** localStorage does not provide physical multi-key atomicity. The selected logical transaction strategy is a write-ahead journal with before/after images. The journal is persisted and read-back verified before any target key is changed. After a crash or a partial write, the next coordinated store open replays after-images idempotently. A key that matches neither its before nor after image is treated as divergence: the journal is retained and canonical access fails closed rather than overwriting unrelated bytes.

**Recovery strategy:** roll-forward WAL replay, not rollback. If a target write fails partway, the journal remains. The next read/write first acquires the exclusive origin lock and replays the journal. If replay cannot complete, the operation remains blocked and the journal is preserved for recovery. This is the explicit recovery contract.

**Foundation implemented:** `site/assets/store-write-coordinator.js` exposes `read(storeName, callback)` and `transact(storeNames, callback)`; the transaction callback stages string writes/removals, and the coordinator writes/replays the WAL. `tests/store-write-coordinator.test.js` contains deterministic same-record and distinct-record interleaving, partial multi-store failure, restart replay, divergence fail-closed, missing-Web-Locks, staged-read and key-ownership tests. `scripts/browser-smoke.js` now exercises the coordinator in two real tabs sharing one disk-backed persistent Chromium profile, injects a partial multi-store failure, verifies WAL replay, closes Chromium, reopens the same profile and verifies the records again.

**Critical qualification:** the coordinator is not yet loaded by the application and no existing canonical writer/caller has been converted. It is a tested foundation candidate, not a deployed or complete WP-03 fix. All store integrations must route reads and writes through it before any cross-context safety claim.

## Per-store implementation status

| Canonical writer | Current status | Required conversion |
|---|---|---|
| Native Store | NOT CONVERTED | Async read/write/recovery/migration APIs and every UI/recovery caller |
| ALK | NOT CONVERTED | Persist, quarantine, import/export, recovery and callers |
| Learning Governance | NOT CONVERTED | Persist/quarantine and governance UI/bridge callers |
| Vault event store | NOT CONVERTED | Event append, projection, snapshot restore and all callers |
| CLR / calibration | NOT CONVERTED | Generic writes, outcome/calibration updates, multi-key restore |
| Experience bridge | NOT CONVERTED | Pending transaction, ALK/CLR commit, retry/quarantine and callers |
| ACI | NOT CONVERTED | Persist/corrupt backup and all scanner/Intelligence callers |
| Unknowns Register | NOT CONVERTED | Save and all UI callers |
| Recovery package | NOT CONVERTED | Managed-key restore/remove and cross-store participant calls |
| Native Browsing | NOT CONVERTED | State and lease writes/heartbeat/release; session tab ID excluded |
| Prediction Ledger | NOT CONVERTED | UI save and every import/update caller |
| Research store | NOT CONVERTED | Save and all same-origin research callers |
| Scanner history | NOT CONVERTED | Save/clear/import and scanner transfer callers |
| Intelligence signals | NOT CONVERTED | persistLocal and signal UI callers |
| ODI / PEL / ACS / IME specialist memories | NOT CONVERTED | All four persist paths and their mutation callers |

## Why a partial lock is unsafe

The affected modules expose synchronous localStorage-style read/modify/write APIs. The Web Locks API is asynchronous; changing a write boundary to wait for a lock therefore changes its API and callers. Wrapping only one or two modules does not serialize the other writers. IndexedDB transactions do not make separate localStorage writes atomic. A read-before-write check, `storage` event, or localStorage lease marker is not a cross-context mutual-exclusion guarantee and can race or become stale.

A separate older hardening candidate (PR #41) contains an origin-wide Web Locks pattern for Native Store official writes, but it is based on an older main and spans many unrelated modules. It is not merged, not a substitute for this complete cross-store inventory, and has not been imported wholesale. Its limited Native Store pattern does not establish safety for ALK, governance, Vault, CLR, ACI, recovery, or other local stores.

## Remaining implementation scope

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

**Exact-head foundation verification:** code head `9745fa687b05982e2b353e8547b37621f6fbb5ef` passed Node 22/24/26, ACI hash manifest, and Chromium browser acceptance. Node 22: 388 total / 382 passed / 0 failed / 6 intentional TODOs. Chromium run `52860287268` passed the two-tab persistent-profile interleaving, partial multi-store failure, WAL replay, close/reopen and persistence assertions. Canonical writer integration is not complete. AVX-02 and G-01 remain OPEN.  
**Verification owner:** ApexVoidX remediation agent.  
**Verification plan:** convert every canonical writer and caller, add writer-specific deterministic red/green coverage, extend Chromium to two tabs sharing one persistent profile, and verify restart recovery after partial writes.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.