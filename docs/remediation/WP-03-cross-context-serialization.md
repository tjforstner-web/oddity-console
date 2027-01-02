# WP-03 — Browser-local cross-context write serialization

**Findings:** AVX-02, G-01  
**Disposition:** HISTORICAL DESIGN/INVENTORY SNAPSHOT — superseded for current implementation status by `WP-03-EVIDENCE-PACKAGE-REVIEW-DRAFT.md`. The newer evidence package records the broader Design A fence, paired writer/reader store workflows, Native Browsing authority checks, Native Store v1→v2 migration and same-profile Recovery Package round trip. WP-03 remains OPEN: not every store-specific import/restore/quota interleaving is covered, the WAL is scoped to Owner Recovery Package restore rather than all ordinary writes, and no application-wide atomicity/safety certification is claimed.  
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

**Design A runtime:** the `avx:writer` election primitive is loaded by the Intelligence route before its store modules and creates one application-owned shared singleton per document. It requests an exclusive lock with `ifAvailable: true` and holds it for the writer tab lifetime. Unsupported Web Locks fail closed. The Native Store adapter, UI and Recovery Package now use this shared instance. This is a first-store conversion only; it does not serialize the other canonical writers.

**Required multi-store atomicity model (PARTIALLY IMPLEMENTED for Owner Recovery Package restore only):** localStorage does not provide physical multi-key atomicity. The recovery restore journal now uses schema v2, containing a checksummed exact before-image snapshot. Managed restore writes do not begin until the prepared journal is read back and verified. After all component imports succeed, the manager captures and stores a checksummed after-image snapshot before setting the committed marker. A committed journal is replayable: the next elected writer first checks every managed key against the recorded before/after values, refuses unknown divergence without changing it, then applies the after-images idempotently and verifies the complete final snapshot before clearing the journal. This is a narrow logical transaction around the Owner Recovery Package restore path, not a general transaction coordinator for ordinary store writes.

**Prepared-transaction recovery qualification:** if a restore is interrupted before its committed marker is durable, the current implementation restores the exact before-image snapshot. The full planned roll-forward of a prepared transaction by re-running the embedded restore bundle is NOT IMPLEMENTED. If that rollback cannot complete, the prepared journal remains and normal canonical writes stay blocked. Thus the current manager has verified-before journaling, committed after-image roll-forward, and prepared rollback; it does not yet satisfy the stronger all-stage roll-forward protocol for every crash point.

**Required application-wide recovery strategy (NOT IMPLEMENTED):** ordinary ALK, Vault, Governance, CLR, ACI, Experience Bridge, Native Browsing, Scanner history, signals, prediction, Research, and specialist-memory writes are not yet participants in a shared after-image transaction protocol. The recovery journal must not be treated as a blanket atomicity guarantee for independent non-recovery writes. The remaining implementation work is to integrate the same contract with every canonical writer and all callers, then extend prepared-transaction resume where required.

**Cleanup outcome (Turn N+5):** deleted `site/assets/store-write-coordinator.js` and `tests/store-write-coordinator.test.js`; removed the coordinator-only persistent-profile routine and invocation from `scripts/browser-smoke.js`. The branch tree contains neither coordinator file, and GitHub code search against the branch commit returned no coordinator file path. No application caller was importing the old coordinator. This removes the competing design rather than retaining a historical module.

**Native Store status (first conversion slice implemented; category not certified complete):** `createWriterAdapter(storage, election)` requires the exact application-owned shared election instance in browser contexts. `load()` is read-only and does not quarantine on inspection. `append`, `save`, `merge`, `recover`, `startEmpty`, and `quarantineStored` execute through the writer boundary. Corrupt-store quarantine is writer-only; reader inspection leaves original bytes unchanged. `native-store-ui.js` awaits mutations, displays persistent writer/reader/unsupported state, and disables canonical write controls outside writer state. `recovery-package.js` uses the same singleton and gates the full owner restore/rollback commit path, including its awaited Native Store merge. No distinct Native Store schema migration API was found; migration remains NOT IDENTIFIED/UNVERIFIED. This slice has exact-head Node and persistent-profile Chromium evidence, but complete writer/caller graph coverage and cross-store atomicity remain open.

## Per-store implementation status

| Canonical writer | Current status | Required conversion |
|---|---|---|
| Native Store | PARTIAL — first writer-gated slice implemented and tested; category not certified closed | Complete writer/caller inventory, migration disposition, and integration with the still-open cross-store recovery/WAL contract |
| ALK | NOT CONVERTED | Persist, quarantine, import/export, recovery and callers |
| Learning Governance | NOT CONVERTED | Persist/quarantine and governance UI/bridge callers |
| Vault event store | NOT CONVERTED | Event append, projection, snapshot restore and all callers |
| CLR / calibration | NOT CONVERTED | Generic writes, outcome/calibration updates, multi-key restore |
| Experience bridge | NOT CONVERTED | Pending transaction, ALK/CLR commit, retry/quarantine and callers |
| ACI | NOT CONVERTED | Persist/corrupt backup and all scanner/Intelligence callers |
| Unknowns Register | NOT CONVERTED | Save and all UI callers |
| Recovery package | PARTIAL — owner restore/rollback commit is writer-gated; other store writers remain unconverted | Complete direct-write and participant inventory; shared transaction contract and journal/recovery proof |
| Native Browsing | NOT CONVERTED | State and lease writes/heartbeat/release; session tab ID excluded |
| Prediction Ledger | NOT CONVERTED | UI save and every import/update caller |
| Research store | PARTIAL — async elected-writer save, synchronous reader refusal before public mutator changes, comparison-selection API fenced, and persistent writer UI | Complete public state encapsulation and full mutation/caller audit |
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

The Native Store first slice has passed exact-head deterministic Node tests and persistent-profile Chromium acceptance, including two-tab writer/reader refusal, writer close/re-election, and close/reopen persistence. This supports the narrow Native Store behaviors tested; it does not certify every Native Store caller or any other canonical writer. Cross-tab safety across the application remains **UNVERIFIED**. A lock protecting Native Store alone must not be generalized to the other browser-local stores.

**Exact-head foundation verification:** code head `9745fa687b05982e2b353e8547b37621f6fbb5ef` passed Node 22/24/26, ACI hash manifest, and Chromium browser acceptance. Node 22: 388 total / 382 passed / 0 failed / 6 intentional TODOs. Chromium run `52860287268` passed the two-tab persistent-profile interleaving, partial multi-store failure, WAL replay, close/reopen and persistence assertions. Canonical writer integration is not complete. AVX-02 and G-01 remain OPEN.  
**Verification owner:** ApexVoidX remediation agent.  
**Verification plan:** finish the direct writer/caller inventory; convert the remaining canonical writer groups; implement the shared multi-store transaction/WAL recovery contract; and add writer-specific red-before/green-after concurrency, failure-injection, restart, and persistent-profile tests before claiming application-wide safety.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.

## TURN N+5 — cleanup and Native Store conversion boundary (historical snapshot; superseded by TURN N+9)

**Exact-head primitive CI:** `bbdc33a39ed3a21073880f795a97ad2d7bee435f` passed `Browser acceptance smoke` (run 691) and `ACI + HODE + ODI + ACS + IME + PEL + UR + CLR hash manifest` (run 2516). These checks validate the primitive commit only, not Native Store conversion or the nine WP-03 acceptance tests.

**Focused tests vs. acceptance tests:** `tests/single-writer-election.test.js` has four isolated primitive tests: exact lock name/options and writer acquisition; typed reader refusal without callback execution; fail-closed unsupported Web Locks; and stop/release state. They do not test real canonical store writes, concurrent records, caller conversion, multi-store failure recovery, writer death/re-election, or persistent-profile browser behavior. The six deterministic and three Chromium tests remain the separate WP-03 acceptance suite; accepted count remains 0/6 and 0/3.

**Native Store conversion:** not started. Per lifecycle surface: persistence/save NOT CONVERTED; restore/recover NOT CONVERTED; quarantine-on-corrupt-load NOT CONVERTED; migration NOT IDENTIFIED as a distinct Native Store API and therefore UNVERIFIED/not converted; recovery/startEmpty NOT CONVERTED. Caller modules: `native-store-ui.js` remains synchronous (load/save/recover/startEmpty); `recovery-package.js` remains synchronous (load/export/recoveryRequired/merge). Both are unconverted. The existing synchronous API cannot be represented as safe merely by loading the election primitive; a guarded async boundary and caller propagation are required before enabling any write.

**Pattern for remaining fourteen categories (proposed, not yet implemented):** (1) one app-owned election instance per origin; (2) await initial writer/reader/unsupported decision before enabling controls; (3) every canonical mutator enters a typed async writer boundary; (4) no direct storage writes outside the guarded store owner; (5) reader UI is explicitly read-only and displays the exact refusal; (6) recovery/quarantine/migration are writer-only and fail closed; (7) caller awaits completion and handles typed refusal; (8) test direct bypass absence plus same-record, distinct-record, writer-close, reader-refusal, and partial-failure behavior. This pattern must be proven on Native Store before starting category two.

**Current PR head after cleanup:** `8a01d09a795164bafa839ea003c0480666a7d34c`. CI for this cleanup head was not yet returned at report time.


## TURN N+9 — Native Store first slice: exact-head acceptance passed (2026-12-31)

**Latest exact implementation head:** `489297e6c2a7aa822e2cf4bdef94dd4e36a0039a`.

**CI evidence on that exact head:**
- Node.js 22 regression suite: PASS.
- Node.js 24 regression suite: PASS.
- Node.js 26 regression suite: PASS.
- ACI + HODE + ODI + ACS + IME + PEL + UR + CLR hash manifest: PASS.
- Browser acceptance smoke: PASS (run `52882772804`).

**Persistent-profile Design A acceptance output:**
```json
{
  "readerRefusals": 200,
  "directAdapterDenied": true,
  "byteForByteUnchanged": true,
  "writerCloseReelection": true,
  "reopenedRecords": 2
}
```

The browser smoke also passed the Native Store preservation-package repair flow, record-count warning, and explicit Start empty flow. The existing reader-recovery test was corrected to close the prior writer tab and explicitly wait for the recovery page to become writer before testing writer-only quarantine. This changes only test sequencing; it does not bypass the lock.

**Offline behavior:** the service-worker shell now includes every local script referenced by `site/intelligence/index.html`, including `single-writer-election.js`, the Native Store/recovery dependencies, the evidence modules and `intelligence-module-loader.js`. A regression test derives the Intelligence route's actual script references and verifies every one is present in the shell list.

**Remaining blockers — WP-03 remains OPEN:**
1. WAL-backed multi-store transaction and crash recovery are not integrated.
2. The other 14 canonical writer categories remain NOT CONVERTED.
3. The complete direct-write/caller graph remains UNVERIFIED.
4. Native Store migration was not identified as a distinct API; it remains UNVERIFIED rather than assumed complete.
5. No application-wide cross-context safety claim is permitted.

**Governance:** PR #48 remains open and draft. No merge, production push, deployment, publication, migration, benchmark change or V1-complete declaration is authorized. WP-01 remains a separate release-gate blocker until its ruleset and Netlify evidence are independently verified.


## TURN N+10 — Central storage fence, Research workspace and recovery journal v2 (2026-12-31)

**Latest implementation scope (still draft / not a release claim):**

- single-writer-election.js installs a browser Storage method fence for setItem, removeItem and clear. It rejects application localStorage writes unless the tab currently owns the Design A writer lock; the reserved coordination key is the only setItem exception, and localStorage.clear() is always prohibited. It also fences the recovery-journal key so only the elected recovery scope can change it. The fence supports prototype interposition and an instance-method fallback; if neither can be installed, the browser tab is unsupported and remains read-only.
- Existing legacy synchronous localStorage call sites are therefore guarded centrally on the application entry pages that load the election before their mutable modules. This is a storage-boundary safeguard, not proof that every store adapter and caller has been converted to an explicit asynchronous writer API. A full caller/call-graph audit remains open.
- A reader that later acquires the lock is held in a non-writable refreshing state and reloads before promotion, so it does not write using a stale in-memory copy. The Native Store status presents this pause.
- The separate Experimental Research workspace now loads the same election before its store module, exposes persistent writer/reader/refreshing/unsupported status, and checks the election before every store mutator changes its in-memory copy. Its save path is async, writer-gated and read-back verified.
- The recovery journal is now schema v2. It records checksummed before-images before the first managed restore mutation and a checksummed after-image snapshot before the committed marker. A committed journal is rolled forward idempotently only when every current managed key matches its recorded before or after image; unknown divergence blocks replay and preserves the journal. Partial roll-forward can be retried.
- Prepared-transaction interruption still uses exact before-image rollback. Full prepared-stage roll-forward by replaying the embedded restore bundle is not implemented. The journal work remains scoped to Owner Recovery Package restores, not a universal WAL for ordinary store mutations.
- Frozen specialist assets were restored byte-for-byte after an earlier hash-manifest failure. The centralized storage fence, rather than edits to those specialist engines, supplies the reader-tab storage boundary.

**New regression coverage:** single-writer-election.test.js covers the Storage fence, direct prototype invocation, fail-closed unsupported storage setup, active-operation stop behavior, stale-reader reload, and entry-page bootstrap; research-store.test.js checks Research write refusal before in-memory mutation and visible writer state; recovery-package.test.js checks before/after journal hashes, divergence refusal, partial committed roll-forward failure and idempotent retry; the Chromium persistent-profile routine now attempts direct set/remove/prototype writes against 23 named canonical/recovery keys from a reader tab and verifies all bytes remain unchanged.

**Remaining gates:** exact latest-head Node 22/24/26, ACI hash-manifest, and Chromium results; prepared-stage roll-forward; full writer/caller coverage including import/restore and any future schema migration; and independent human review. WP-03 stays OPEN, PR #48 stays draft, and no merge/deploy/release action is authorized.


## TURN N+11 — Main and Intelligence writer-state UX; recovery key completeness (2026-12-31)

**Implementation head at the time of this update:** latest branch commits include `290e312`, `8d4155a`, `a357ced`, and `9af7df1`.

- The home page now presents the Design A writer state in a persistent accessible status region. Scanner run, history import, import-file and clear controls are disabled unless the page is the elected writer. History export remains available in reader tabs.
- The Intelligence page now presents writer, reader, refreshing, unsupported and pending status. Its signal, development-operation and native lesson governance forms, plus signal/Vault/GitHub/recovery imports, are disabled outside writer state. Verified exports remain available. Native Store controls continue to use their own explicit writer-state UI and gating.
- The Research workspace remains a partial conversion: saves use the same election asynchronously, public mutation methods assert synchronously before changing the in-memory model, comparison-window selection was moved behind that API, and reader/unsupported/refreshing state is visible. Full public-state encapsulation and every consumer's write graph are still open.
- Owner Recovery Package now has a scoped write observer inside the elected recovery transaction. While a restore is active, any attempted localStorage write outside the exact managed-key set (including the Native Browsing lease) is refused before storage changes. The observer is cleared when the scope exits. A deterministic integration test injects an unrelated-key write from a component importer and verifies rollback, journal cleanup, and subsequent ordinary writer use.
- Raw managed-store preservation and transaction snapshots now include the ACI corruption backup key `apexvoidx.aci.v1.corrupt-backup`; a regression checks its original bytes are preserved.
- The home and Intelligence UI changes do not alter the frozen grader, benchmark, specialist hash-pinned engine files, publication gate, deployment state or production branch.

**Verification:** exact-head CI for latest head `9af7df1b7d970fa5c84b4b17f8602d0c437dc7f2` has been triggered. The ACI/hash-manifest job and Node 22/24/26 plus persistent-profile Chromium jobs had not yet completed when this entry was written. No pass is claimed here.

**Remaining blockers:** prepared-stage roll-forward by re-running a validated restore bundle remains unimplemented; the transaction journal still applies only to Owner Recovery Package restore, not all ordinary multi-store writes. Most canonical writer API/caller groups remain unconverted, though the central localStorage fence blocks cross-tab localStorage mutation bypasses on entry pages that install it. Service-worker, direct storage object aliases and external APIs remain subject to the open complete caller audit. WP-03, AVX-02 and G-01 remain OPEN. PR #48 remains open and draft. No merge, production deploy, publication, schema migration, benchmark change, or V1-complete declaration is authorized.

## TURN N+10 — reusable Transaction WAL primitive and Recovery Package adaptation

**Implementation scope:** reusable journal primitive plus Owner Recovery Package integration only. Ordinary ALK, Vault, Governance, CLR, ACI and Experience Bridge write participation remains a separate next milestone.

### Origin boundary and atomicity qualification

“Origin-wide” means one browser origin tuple (scheme, host and port) in one browser profile/storage partition. The avx:writer Web Lock and localStorage are scoped to that origin. This does not coordinate subdomains, another scheme/port, another browser profile, another device, or another browser's storage partition.

The WAL does **not** make a sequence of independent localStorage key writes physically atomic. Web Locks serialize participating writers; localStorage can still expose intermediate per-key states to readers. This milestone therefore claims durable recovery and writer serialization for the Owner Recovery Package path, not atomic visibility/isolation across stores. The WAL remains the recovery source of truth until the transaction reaches a verified terminal state. Future ordinary-store integration must add explicit read barriers or a shared transactional store strategy before claiming readers cannot observe intermediate state.

### Reusable primitive

site/assets/transaction-wal.js now owns the shared journal envelope and durability contract:
- bounded serialized journal size;
- before-image and after-image hashes plus an envelope checksum;
- read-back verification on every journal write;
- validated participant identifiers and durable per-participant acknowledgements;
- commit refusal until every declared participant has acknowledged;
- validated journal read and verified clear.

The primitive is storage-adapter-neutral at the API boundary, but this first integration uses the existing same-origin localStorage adapter. It does not claim cross-store atomicity or replace the Web Lock election.

### Recovery contract decision — prepared rollback, committed roll-forward

Prepared-stage interruption **continues to roll back to the checksummed before-image**. This preserves the existing credited recovery contract: until every participant has acknowledged and the after-image plus committed marker have been durably written and read-back verified, the before-image remains authoritative. A partially applied prepared transaction is therefore restored to its exact pre-transaction bytes by the next elected writer.

Only after all declared participants acknowledge and the checksummed after-image is durably committed does recovery roll forward. The committed after-image is then authoritative; replay is idempotent and refuses unknown divergence rather than overwriting it. This is an explicit recovery contract, not an incidental refactor.

The Owner Recovery Package declares eight participants: Vault, Experience Index, Experience Bridge, Lesson Governance, Native Browsing, Intelligence Signals, Scanner History, and Native Store. Each acknowledgement is persisted in the prepared WAL. The committed state is unreachable until all eight acknowledgements exist. A Native Store requiring manual owner review acknowledges that the participant was deliberately preserved rather than automatically merged; the original bytes remain under its existing dedicated preservation safeguards.

### Compatibility protections

The existing recovery compatibility suite remains in place. The adaptation retains:
- checksummed before-images and read-back verification;
- prepared-stage exact before-image rollback after interruption;
- committed-stage idempotent after-image roll-forward;
- refusal on unknown divergent bytes;
- journal retention after incomplete rollback/replay or failed cleanup;
- reload-required gate and fail-closed canonical write refusal until page reload.

No prior Native Store validation evidence is being re-run or reclassified as new evidence.

### Verification status

The reusable primitive has focused tests for prepared durability, participant-gated commit, tamper detection, read-back failure, size limits and verified cleanup. Recovery Package tests assert that all eight participants acknowledged before the committed journal is written and retain the earlier rollback/roll-forward compatibility cases.

**No test pass is claimed in this record until CI completes on the exact implementation head.** The initial CI runs associated with 095d7aca6b899164f2cb486590b3e259e8b92896 were later cancelled for Node/browser jobs; its ACI job succeeded. Those runs do not verify this implementation. This milestone's exact-head CI remains pending.

**Current scope remains partial:** this primitive is not yet integrated into ordinary ALK, Vault, Governance, CLR, ACI or Experience Bridge writes. WP-03 and AVX-02/G-01 remain OPEN. PR #48 remains draft and unmerged.
