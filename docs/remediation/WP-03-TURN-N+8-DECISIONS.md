# WP-03 — Turn N+8 decision and implementation status

**Owner direction confirmed:** Design A is the sole V1 cross-tab ownership model.

## 1. Old WAL coordinator disposition

**Deleted entirely as an implementation and caller path.**

The earlier shared/exclusive coordinator using `avx:store:transaction` was removed from the WP-03 branch:
- `site/assets/store-write-coordinator.js` deleted;
- `tests/store-write-coordinator.test.js` deleted;
- coordinator-only persistent-profile browser routine and its call removed;
- no production application caller imported the old coordinator.

The WAL *recovery concept* is retained as a Design A multi-store journal discipline, not as a second coordinator. Only the elected Design A writer may stage, persist, verify, apply or replay a journal. Readers never replay or repair it. The old coordinator is not layered beneath Design A and is not available as an alternative path.

**Important implementation distinction:** WAL behavior is a documented requirement, not yet an integrated production journal implementation. Native Store and the other canonical stores remain unconverted until their actual writer paths and callers are guarded and acceptance tests pass.

## 2. Design A confirmed

The decision record at `WP-03-V1-single-writer-decision.md` is confirmed:
- one origin-wide exclusive Web Lock named `avx:writer`;
- one writer tab for the lifetime of the lock;
- all other tabs read-only;
- BroadcastChannel/storage notifications are hints only;
- unsupported Web Locks fail closed;
- no localStorage lease, unlocked fallback, or last-writer-wins behavior;
- typed write refusal and visible status are required.

## 3. Turn N+8 implementation start

The first implementation step is committed on this draft branch:
- the election primitive now exposes `startAndWait()` and `whenReady()`, so callers can await the first writer/reader/unsupported decision;
- state becomes `pending` immediately at startup;
- writes attempted while pending/stopped fail with `WriterUnavailableError`;
- the Intelligence route loads the election before its store modules and creates one shared page-level election instance;
- deterministic tests cover pending refusal and initial writer/reader/unsupported resolution;
- the stale call to the deleted coordinator browser test was removed.

**This is election/bootstrap preparation, not Native Store conversion.** The Native Store adapter, UI mutators, quarantine, recovery operations, and Recovery Package integration are not yet converted. No Native Store safety claim is made.

## 4. Exact-head CI status

The pre-cleanup head `a417d80162f6001eef880328c80d7a1b29e2a998` had:
- Node.js 22/24/26: PASS;
- ACI hash manifest: PASS;
- Chromium browser acceptance: FAIL because `scripts/browser-smoke.js` still invoked the deleted `verifyStoreWriteCoordinatorPersistentProfile` function.

That failure was a stale test-harness reference, not a store-safety result. It has been removed in commit `deaa3dc3abaef89a209ef48490a4e57b5f4cd67f`. Election readiness and tests were added in commits `dbf2a3c0c30cbef84fec16b137715e6fd2737f3c` and `c412ae0fd4dee4a34d2f81609ff1ba8e985fafe9`; Intelligence bootstrap was added in `3b5161c1ce243ef46f420500f2de70170f1e55d0`. A test-fixture ordering correction is committed in `3e78be506c40cad45610c3869412300da119840f`.

**Exact-head rerun is required.** No post-change CI PASS is claimed.

## 5. OA-08 — F1 scope decision

**OA-08 CLOSED as a V1 scope decision:** F1 is deferred to V1.1/V2 as a separate historical-import resilience track. It is not a WP-03 task and is not represented as a V1 defect fixed by this work. The technical candidate and historical red-on-revert evidence remain preserved for later reconciliation. Closing OA-08 means the V1 scope disposition is accepted; it does not mean the underlying F1 engineering issue has been repaired.

## 6. Remaining Native Store conversion gates

Before the Native Store category can close:
1. Adapter must receive the shared election instance explicitly.
2. Initial election must settle before any write control is enabled.
3. Reads must be side-effect-free; corrupt-store inspection must not quarantine from a reader.
4. Save, merge, quarantine, recovery, start-empty and every other storage mutation must execute inside the elected writer boundary.
5. Native Store UI and Recovery Package must await the asynchronous API and surface typed refusals.
6. Direct-write inventory and bypass tests must show no caller can bypass the election.
7. Deterministic red-before/green-after tests and persistent-profile Chromium acceptance must pass on the exact final head.

**WP-03 remains OPEN. AVX-02/G-01 remain OPEN. PR #48 remains draft. No merge, deployment, publication, migration, benchmark change or V1-complete claim is authorized.**


## 7. Native Store conversion — first implementation slice committed

The conversion has now moved beyond the election primitive:

- `native-store.js` adds `createWriterAdapter(storage, election)`. It requires the shared election instance. Its `load()` is inspection-only and does not quarantine corrupt data. `append()` encloses the complete load/append/save read-modify-write sequence inside the writer boundary. Save, merge, recover, start-empty and quarantine are writer-gated.
- Browser use of the legacy synchronous `storageAdapter(storage)` without an election now throws. The legacy synchronous adapter remains available to Node regression fixtures only; browser application callers are directed to the elected adapter.
- `native-store-ui.js` now uses the elected adapter, awaits append/recovery/start-empty operations, and disables canonical mutation controls outside writer state. Corrupt-store inspection is read-only; only the elected writer may create quarantine archives.
- The Intelligence page displays a persistent accessible writer-status region and loads the election before store modules.
- `recovery-package.js` uses the shared election, gates the full restore commit and rollback path before any managed write, awaits the Native Store merge, and disables its commit control outside writer state.
- Added deterministic tests for reader refusal, no storage mutation during corrupt inspection, writer-only quarantine, and Recovery Package refusal before any managed writes.

**Remaining in this first slice:** full Node/Chromium exact-head CI is pending. The Native Store multi-key recovery paths are writer-gated but do not yet have an integrated WAL journal. The Recovery Package still spans other stores whose ordinary writer paths are not converted. The complete direct-write/caller inventory and persistent-profile two-tab acceptance remain open. This is a partial conversion, not a safety certification.



## 8. CI correction and persistent-profile acceptance

The first full test run on head `1b1467c6a959213b38f157d81be5e40059fa96d7` failed before Chromium launch because the Recovery Package test that now awaits the asynchronous commit API had not been marked `async`. The run reported 373 passing tests and one test-file syntax failure. The test declaration was corrected in commit `899dbc627451ebaab4120e175d751d67cbad7305`.

A new persistent-profile Chromium acceptance routine was added in commit `1b1467c6a959213b38f157d81be5e40059fa96d7`. It opens two same-origin pages in one disk-backed Chromium profile, verifies one writer and one reader, attempts 200 reader mutations (100 same-record and 100 distinct-record), checks byte-for-byte unchanged storage and disabled reader controls, closes the writer, verifies reader re-election, writes after election, closes/reopens the profile and verifies both records persisted.

**Current exact-head CI:** rerun on `899dbc627451ebaab4120e175d751d67cbad7305` is pending at report time. Run IDs: Node 22/24/26 + ACI matrix `52881936099`; Chromium browser acceptance `52881936117`. No PASS is claimed until all jobs finish.


## TURN N+9 — latest exact-head results (2026-12-31)

This section supersedes the earlier N+8 "pending/running" status summaries above. The first Native Store implementation slice is now on exact head `489297e6c2a7aa822e2cf4bdef94dd4e36a0039a`.

**Exact-head CI results:**
- Node.js 22 regression suite: PASS.
- Node.js 24 regression suite: PASS.
- Node.js 26 regression suite: PASS.
- ACI + HODE + ODI + ACS + IME + PEL + UR + CLR hash manifest: PASS.
- Browser acceptance smoke: PASS (run `52882772804`).

The persistent-profile Design A result was:
```json
{
  "readerRefusals": 200,
  "directAdapterDenied": true,
  "byteForByteUnchanged": true,
  "writerCloseReelection": true,
  "reopenedRecords": 2
}
```

The browser flow also passed the Native Store corrupt-store preservation and owner-reviewed recovery path. The recovery test closes the prior writer tab and waits for its dedicated page to acquire the shared writer role before expecting a quarantine archive. A second tab remains read-only under the separate 200-attempt persistence test.

**Additional implementation:** the service-worker shell now includes every local script referenced by `site/intelligence/index.html`. A regression test extracts the script references from that HTML and ensures the shell caches each one.

**Scope remains limited:** the Native Store first slice is implemented and tested, but WP-03 is not closed. The multi-store WAL/roll-forward crash-recovery protocol is not integrated; the other 14 canonical writer categories are not converted; and the complete direct-write/caller graph remains unverified. No application-wide cross-context safety claim is permitted.

PR #48 remains open and draft. No merge, production push, deployment, publication, data migration, benchmark change or V1-complete declaration is authorized. WP-01 remains a separate release-gate blocker pending independent ruleset and Netlify verification.
