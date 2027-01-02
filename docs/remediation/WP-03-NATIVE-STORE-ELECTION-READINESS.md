# WP-03 — Native Store election-readiness contract

**Scope:** AVX-02 / G-01, Native Store first conversion target  
**Status:** Contract for implementation and acceptance; not evidence of conversion  
**Selected model:** Design A — one origin-wide writer, all other tabs read-only  
**Branch:** `remediation/wp-03-cross-context-serialization-20261230`

## Purpose

The single-writer election primitive is not sufficient by itself. Native Store must not expose canonical mutation paths until the application has completed an initial election, and every mutation must remain behind the elected-writer boundary. This contract defines the preconditions that must be met before Native Store conversion can be called ready.

## 1. Election lifecycle and readiness

1. The application creates exactly one election instance per document/origin and starts it before initializing any component that can mutate Native Store.
2. Startup must expose an awaitable initial decision. A synchronous `start()` snapshot in the initial `stopped` state is not readiness.
3. The initial decision must settle to exactly one of:
   - `writer`: this tab holds the exclusive `avx:writer` Web Lock for its lifetime;
   - `reader`: another tab holds the lock; this tab is read-only;
   - `unsupported`: safe election is unavailable or the lock request failed; this tab is read-only.
4. No store mutation, recovery, quarantine, migration, or initialization write may run before the initial decision settles.
5. A tab that becomes writer after retry must publish the state transition and may then enable canonical mutations. A reader must never infer ownership from BroadcastChannel or storage events.
6. Stop/close releases the held lock. A reader may retry and become writer only after the browser grants the same exclusive lock.
7. There is no localStorage lease, time-based ownership expiry, last-writer-wins path, or unlocked fallback.

## 2. Native Store API boundary

The adapter must receive the election instance explicitly. It must not create a second independent election or silently use a global mutable singleton.

Read-only operations may inspect and validate the canonical Native Store. Every operation that can change browser storage must be asynchronous and execute inside the elected writer boundary. At minimum this includes:

- save and merge;
- recovery restore and start-empty;
- quarantine and quarantine-lock changes;
- any future migration or repair that writes canonical or recovery keys;
- any helper that writes, removes, or replaces the Native Store key or quarantine keys.

The writer check must enclose the complete read-modify-write operation, including validation, snapshot, write, post-write verification, and any compensating rollback. Checking ownership only at the UI click handler is insufficient.

Mutators must reject with typed errors:
- `ReadOnlyWriterError` when this tab is a reader;
- `WriterUnavailableError` when Web Locks are unavailable or election failed.

A refused operation must not invoke its callback or touch storage. No caller may catch and suppress either error while displaying a success state.

## 3. Corruption and quarantine semantics

The current `load()` path can quarantine corrupt data, which is a storage write. The converted design must separate inspection from mutation:

1. A reader may inspect raw bytes and report a typed recovery-required/corrupt state without changing storage.
2. Only the elected writer may create a quarantine archive or set/clear the quarantine lock.
3. If the writer is not yet elected, quarantine is pending; the UI must not claim it has been completed.
4. Quarantine must preserve the exact original serialized bytes before any replacement or repair attempt.
5. If quarantine cannot be written and verified, preserve the original key and refuse all further canonical writes.
6. A reader must not run recovery, replay, repair, start-empty, or migration.

## 4. Caller conversion and UI

The Native Store UI and Recovery Package are both in scope. They must await the asynchronous adapter contract; no synchronous call to a mutator may remain.

The UI must show the election state in a persistent, accessible status region:
- writer: this tab is the active writer;
- reader: “This tab is read-only. Another tab is the active writer.”;
- unsupported: safe multi-tab ownership is unavailable; canonical writes are disabled;
- pending: election is still resolving; mutations are disabled.

Every disabled/refused action must explain why. Save, merge, restore, start-empty, quarantine, and migration controls must not appear enabled while state is pending, reader, unsupported, or stopped. A writer transition may enable controls only after the election state event is observed.

The Recovery Package must not construct an independent Native Store adapter without the shared election instance. Its export may remain read-only; any recovery commit or Native Store mutation must use the same writer boundary.

## 5. Required deterministic acceptance

All tests must use the production API surface, not a mock-only replica of the intended behavior.

1. Initial election pending: no mutation callback runs before readiness.
2. First tab writer / second tab reader: writer mutation succeeds; reader mutation rejects with `ReadOnlyWriterError` and leaves bytes unchanged.
3. Unsupported Web Locks: all mutators reject with `WriterUnavailableError`; no storage writes occur.
4. Writer close and reader re-election: the reader becomes writer only after lock release, then can mutate.
5. Same-record and different-record attempts from two tabs: no lost writes; the reader never writes.
6. Corrupt-store inspection from a reader: reports recovery-required but does not create quarantine keys; the elected writer performs and verifies quarantine.
7. Recovery/start-empty from a reader: both reject without changing original bytes, quarantine archives, or lock marker.
8. Recovery/start-empty from the writer: require the existing external-export confirmation and preserve the current owner-confirmation safeguards.
9. Multi-step failure: partial storage failure must preserve the recovery package and original bytes or report an explicit incomplete rollback; it must never report success.
10. Every direct storage writer and every caller is covered by an inventory and a test proving it cannot bypass the election boundary.

## 6. Persistent-profile Chromium acceptance

The browser suite must use two same-origin pages in a shared persistent Chromium profile and the production application modules. It must verify:

- first-visit election race and exactly one writer;
- visible writer/read-only status in both pages;
- at least 200 attempted mutations across same-record and different-record cases;
- reader refusal with byte-for-byte storage comparison;
- writer termination and reader re-election;
- corruption/quarantine and recovery behavior under writer/reader roles;
- restart/reopen persistence and record-integrity checks;
- no direct Native Store or Recovery Package storage write bypass.

The exact final implementation head must pass Node 22, 24, and 26, ACI/hash, and persistent-profile Chromium acceptance. Primitive-only tests do not satisfy this gate.

## 7. Completion rule

Native Store conversion is not complete until the adapter, Native Store UI, Recovery Package, all callers, and the complete direct-write inventory satisfy this contract on one exact commit. The election primitive's isolated tests are not application acceptance.

Until then:
- WP-03 remains OPEN;
- AVX-02 / G-01 remain OPEN;
- Native Store conversion remains NOT COMPLETE;
- no cross-context safety claim is permitted;
- no merge, production push, deployment, publication, migration, benchmark change, or V1-complete claim is authorized by this contract.

**Owner acceptance remains required.** This document is a technical contract only; it does not authorize data migration or any destructive recovery action.


## Latest implementation status — 2026-12-31

The election primitive now also interposes the browser Storage boundary for localStorage writes/deletes, prohibits localStorage.clear(), reserves the owner-recovery journal key, and fails closed if interposition is not possible. This protects legacy synchronous storage callsites on pages that load the election before mutable modules. It does not prove complete store API conversion or every caller path.

Reader promotion now uses a refreshing state and reloads the page before write access is enabled, avoiding stale in-memory state after another writer closes. The Native Store UI exposes this state. The standalone Research workspace now shares the same election, shows persistent writer status, and refuses mutations before changing its in-memory records when it is a reader.

Owner Recovery Package journal schema v2 includes checksummed before-images and committed after-images. A committed journal can roll forward idempotently when current bytes match either known image; unknown divergent bytes are not overwritten, and partial replay retains the journal for retry. Prepared-stage interruption currently rolls back to the before-image; bundle-based prepared-stage resume is still not implemented. This is a partial recovery-journal capability, not a universal cross-store WAL.

Latest browser acceptance is being expanded to include 23 named canonical/recovery keys using both ordinary localStorage calls and direct Storage.prototype calls from a non-writer tab, plus byte-for-byte comparison, clear refusal and sessionStorage exclusion. Exact-head CI is required before any pass claim. WP-03 and AVX-02/G-01 remain OPEN; PR #48 remains draft; no merge, deployment, publication, data migration, benchmark change or V1-complete declaration is authorized.
