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

**Superseded and removed:** the earlier shared/exclusive coordinator proposal using `avx:store:transaction` is not Design A and is no longer present in the branch. Its implementation, unit tests, and persistent-profile smoke routine were deleted before Native Store conversion. No production caller imports or invokes it.

**Design A runtime:** the accepted `avx:writer` election primitive is the only proposed WP-03 ownership mechanism. It requests an exclusive lock with `ifAvailable: true` and holds it for the writer tab lifetime. Unsupported Web Locks fail closed. The primitive is committed but not loaded by the app and does not yet guard any canonical store.

**Multi-store atomicity model:** localStorage does not provide physical multi-key atomicity. The selected logical transaction strategy is a write-ahead journal with before/after images. The journal is persisted and read-back verified before any target key is changed. After a crash or a partial write, the next coordinated store open replays after-images idempotently. A key that matches neither its before nor after image is treated as divergence: the journal is retained and canonical access fails closed rather than overwriting unrelated bytes.

**Recovery strategy:** roll-forward WAL replay, not rollback. If a target write fails partway, the journal remains. The next read/write first acquires the exclusive origin lock and replays the journal. If replay cannot complete, the operation remains blocked and the journal is preserved for recovery. This is the explicit recovery contract.

**Cleanup outcome (Turn N+5):** deleted `site/assets/store-write-coordinator.js` and `tests/store-write-coordinator.test.js`; removed the coordinator-only persistent-profile routine and invocation from `scripts/browser-smoke.js`. The branch tree contains neither coordinator file, and GitHub code search against the branch commit returned no coordinator file path. No application caller was importing the old coordinator. This removes the competing design rather than retaining a historical module.

**Native Store status (not converted):** no Native Store write path has yet been guarded by `avx:writer`. Persistence (`save`) is synchronous and unguarded; restore (`recover`) is synchronous and unguarded; quarantine is a write side-effect of `load` on corrupt data and is unguarded; `startEmpty` is an unguarded recovery mutation; no explicit Native Store schema migration API was found in this module, so migration is not claimed converted. Native Store UI directly calls load/save/recover/startEmpty and must become ownership-aware. Recovery Package directly calls load/export/recoveryRequired/merge and assumes synchronous results; that caller also requires conversion. No read-only status is surfaced. The current conversion status is 0/5 lifecycle surfaces guarded and 0/2 caller modules converted.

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

## TURN N+5 — cleanup and Native Store conversion boundary

**Exact-head primitive CI:** `bbdc33a39ed3a21073880f795a97ad2d7bee435f` passed `Browser acceptance smoke` (run 691) and `ACI + HODE + ODI + ACS + IME + PEL + UR + CLR hash manifest` (run 2516). These checks validate the primitive commit only, not Native Store conversion or the nine WP-03 acceptance tests.

**Focused tests vs. acceptance tests:** `tests/single-writer-election.test.js` has four isolated primitive tests: exact lock name/options and writer acquisition; typed reader refusal without callback execution; fail-closed unsupported Web Locks; and stop/release state. They do not test real canonical store writes, concurrent records, caller conversion, multi-store failure recovery, writer death/re-election, or persistent-profile browser behavior. The six deterministic and three Chromium tests remain the separate WP-03 acceptance suite; accepted count remains 0/6 and 0/3.

**Native Store conversion:** not started. Per lifecycle surface: persistence/save NOT CONVERTED; restore/recover NOT CONVERTED; quarantine-on-corrupt-load NOT CONVERTED; migration NOT IDENTIFIED as a distinct Native Store API and therefore UNVERIFIED/not converted; recovery/startEmpty NOT CONVERTED. Caller modules: `native-store-ui.js` remains synchronous (load/save/recover/startEmpty); `recovery-package.js` remains synchronous (load/export/recoveryRequired/merge). Both are unconverted. The existing synchronous API cannot be represented as safe merely by loading the election primitive; a guarded async boundary and caller propagation are required before enabling any write.

**Pattern for remaining fourteen categories (proposed, not yet implemented):** (1) one app-owned election instance per origin; (2) await initial writer/reader/unsupported decision before enabling controls; (3) every canonical mutator enters a typed async writer boundary; (4) no direct storage writes outside the guarded store owner; (5) reader UI is explicitly read-only and displays the exact refusal; (6) recovery/quarantine/migration are writer-only and fail closed; (7) caller awaits completion and handles typed refusal; (8) test direct bypass absence plus same-record, distinct-record, writer-close, reader-refusal, and partial-failure behavior. This pattern must be proven on Native Store before starting category two.

**Current PR head after cleanup:** `8a01d09a795164bafa839ea003c0480666a7d34c`. CI for this cleanup head was not yet returned at report time.
