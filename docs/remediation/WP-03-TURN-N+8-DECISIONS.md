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
