# WP-03 — V1 concurrency decision record

**Finding:** AVX-02 / G-01  
**Decision:** **Design A — single-writer election**  
**Decision status:** Selected for V1; implementation and acceptance remain open.  
**Scope:** One origin-wide canonical application state, across all same-origin tabs and windows.  
**Non-goal:** Supporting concurrent canonical writes from multiple tabs.

## Decision and rationale

ApexVoidX is a single-user local application. Multiple simultaneous writers are not a required workflow; they are an accidental concurrency condition. V1 therefore elects exactly one origin-wide writer and treats all other same-origin tabs as readers.

Each tab requests the exclusive Web Lock named `avx:writer` with `ifAvailable: true`. The successful tab retains the lock for its lifetime. A tab that does not acquire it enters read-only mode. Canonical write APIs must reject with a typed `ReadOnlyWriterError`; they must not silently ignore the operation or attempt a last-writer-wins fallback. The UI must show: “This tab is read-only. Another tab is the active writer.”

The writer retains the lock through a held promise for the life of the tab. Reader tabs retry election on a bounded periodic cadence and after visibility/focus changes; when the prior writer closes or crashes, a reader may acquire the lock on its next attempt. The retry is an election attempt, not a lease renewal or an expiry of another tab's ownership.

Cross-tab state-change notifications use BroadcastChannel where available, with the `storage` event as a fallback. Notifications are hints only. They never establish ownership, authorize a write, or supply canonical state; readers must re-read the current store through the application's normal read path.

## Tradeoffs

- Removes multi-tab concurrent writes as a supported V1 use case. This is a deliberate product simplification, not an unimplemented feature.
- Provides a simpler ownership invariant: one writer, many readers, one canonical origin.
- Requires all canonical writer entry points and callers to adopt an asynchronous writer contract. Synchronous callers cannot be left as bypasses.
- Requires explicit read-only UI and typed errors so refusal is visible and actionable.
- Does not make localStorage reads coherent across renderer processes by itself. The guarantee comes from the fact that only the elected writer may perform canonical writes; readers do not perform read-modify-write operations.
- Does not make multi-key localStorage writes physically atomic. The writer must use a documented journal/commit/recovery discipline for multi-store operations.

## Multi-store write strategy

All multi-store canonical writes execute only in the elected writer tab and under that tab's exclusive writer lifetime. The operation stages its complete write set before applying changes. The elected writer implementation must retain a write-ahead journal discipline where applicable: persist and verify the journal before target writes; record deterministic before/after images; and recover by idempotent roll-forward on the next writer startup. No reader may apply, replay, or repair a canonical journal while it is not the elected writer.

A multi-store commit is successful only after every target write and the final verification complete. A partial application leaves the journal durable and the affected canonical write path unavailable until the next elected writer completes recovery. A key that matches neither the recorded before-image nor after-image is divergence: preserve the journal, refuse overwrite, and surface a recovery-required state.

## Partial-failure recovery

1. The elected writer stages all store mutations and writes the journal.
2. The writer verifies the journal bytes before applying target mutations.
3. If any target write fails, the journal remains; the operation reports a typed commit/recovery error and does not report success.
4. On writer restart/election, the new writer validates and replays the journal idempotently.
5. If a target key is neither the recorded before nor after image, recovery fails closed and retains the journal for owner-directed recovery. It must not overwrite divergent data.
6. Reader tabs remain read-only throughout recovery and are notified only that state may have changed; they re-read after the writer completes recovery.

## Browser matrix and fallback

| Browser/runtime | Web Locks | V1 behavior |
|---|---|---|
| Chromium desktop (supported Playwright target) | Expected available in secure contexts | Writer election enabled; persistent-profile tests required |
| Chrome / Edge desktop | Expected available in secure contexts | Writer election enabled; verify in release matrix |
| Firefox desktop | Availability depends on supported version/context | Enable only when `navigator.locks.request` is present; otherwise read-only |
| Safari / iOS WebKit | Availability depends on supported version/context | Enable only when present; otherwise read-only |
| HTTP, insecure context, embedded/unsupported browser | May be unavailable | Fail closed; canonical writes refused |

No browser is permitted to fall back to a localStorage lease, an unlocked write, or last-writer-wins behavior. If `navigator.locks` is unavailable, canonical writes fail closed and the UI surfaces read-only mode. The supported browser matrix must be based on actual test results, not assumptions in this table.

## Residual risk

“This design was chosen as the V1 concurrency model. It does not claim full safety under every browser configuration. Where navigator.locks is unavailable, writes fail closed and the UI surfaces read-only mode. This is recorded as a residual risk, not a solved problem. Any future claim of concurrency safety must cite the design and the tested browser matrix.”

## Acceptance requirements

- Complete direct-write and caller inventory, including all imports, restores, migrations, recovery, quarantine and specialist-store paths.
- Every canonical writer and every caller uses the single-writer contract; no synchronous bypass remains.
- Typed errors for reader-tab and unsupported-browser write attempts.
- Visible read-only UI state and writer election recovery.
- BroadcastChannel notifications with storage-event fallback; notifications are never treated as truth.
- Deterministic tests for same-field, different-field, different-record, reader refusal, writer close/re-election and multi-store partial failure.
- Persistent-profile Chromium tests with `--site-per-process`, separate same-origin pages, approximately 200 write attempts, first-visit race, writer termination/restart and state-integrity assertions.
- Exact-head Node and Chromium results; no safety claim before all tests pass.

## Supersession

This decision supersedes the earlier WP-03 foundation proposal that used shared locks for reads and exclusive locks for each transaction. The existing coordinator/WAL code is not evidence of Design A: it is an unintegrated foundation and must not be described as the selected runtime implementation. It was removed from the WP-03 branch and must not be reintroduced or used as an alternative caller path. No production code or records are changed by this decision record.
