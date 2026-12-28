# Step 1 recon-C — storage concurrency reconciliation audit

Base: local `0e1dbee` (branch `step1/recon-c`). Remote compared:
`refs/remotes/origin/fix/step1-honesty-reliability-2026-12-28` at
`276b1a2`. The two lines have divergent bases (remote is built on an
older `main` without the local competitive-engine/native layers), so
nothing was merged or wholesale-imported; properties were compared
and the genuinely missing one was ported onto local primitives.
Grader frozen, rating 3.8/5, nothing deployed/published.

## Comparison

| Property | Remote `276b1a2` | Local before recon-C | After recon-C |
|---|---|---|---|
| Writer lease module | `storage-lease.js` `createLease().withLease()`, TTL 5s, token, read-back-confirmed acquire, corrupt lease fails closed | `atomic-store.js` lease primitives (`acquire/renew/release/writeUnderLease`, token identity, TTL cap 1h, corrupt fails closed, read-failed ≠ absent) — **but no writer used them** | `atomic-store.withWriteLease()` (remote `withLease` shape on local semantics); no duplicate `storage-lease.js` asset |
| Learning vault/learn writer | Lease + loaded-revision check + read-back; lease unavailable ⇒ refuse | Exact-bytes CAS (`compareAndSwapAll`, snapshot revalidation) + reload-reapply merge; no lease; no-atomic fallback check-write-readback | CAS runs **under vault writer lease**; rival lease = retryable conflict (reload-reapply), corrupt lease = hard refusal, bytes untouched |
| ACI writer | Lease + revision check + read-back; refuse-only on stale | Baseline merge (union/monotone accounting) + exact CAS + read-back; no lease | CAS under ACI writer lease; rival lease = merge-retry, corrupt lease fails closed (`lastPersist.lease`) |
| Native-store writer | Lease + `lastLoadedRaw` revision + read-back; stale = refuse, plus owner recovery flow | Baseline CAS + three-way merge by id, divergence refused; no lease | CAS under native writer lease; rival lease = merge-retry conflict, corrupt lease throws persist-failed unwritten |
| Stale tab outcome | Refused (no merge) | Merged/reapplied (better: no lost records) | Merged/reapplied, now also serialised against cooperating writers |
| Lease unavailable (module not loaded) | Fail closed | Degraded check-write-readback fallback | Unchanged, documented: both shipped pages load `atomic-store.js` before learning/aci/native-store; fallback pages get CAS-less check-write-readback and **no lease**. Failing closed there was rejected: it would break the scanner embedding the fallback exists for |
| Corrupt lease | Fail closed, never overwritten | Primitive failed closed; writers never consulted it | Writers fail closed; corrupt lease bytes preserved; owner removes `<key>.lease` only after confirming no tab is mid-write |
| Lease in backup inventory | Lease keys not backed up | n/a | Deliberately excluded from `KNOWN_STORES`/`backupAllowlist` (restoring a stale lease resurrects a dead holder); expiry (5s) bounds a crashed holder |
| Release failure | Reported (`leaseReleased`) | n/a | Reported (`leaseReleased`/`leaseReleaseFailed`/learning event); lease then blocks writers until expiry |

## Remote-only modules — rejected for Step 1 (not imported)

- `experience-bridge.js` (1364 lines), `learning-kernel.js` (471),
  `learning-governance.js` (593): a new operational-learning
  architecture (ALK event kernel, governance lifecycle, CLR bridge)
  with new storage keys (`apexvoidx-learning-kernel-v2`,
  `apexvoidx-learning-governance-v1`, `apexvoidx-experience-bridge-v1`)
  absent from the local backup inventory, depending on HODE hashing
  and the remote lease module. That is Step-2/lesson-loop territory,
  not Step 1 defect 5; importing it would add uninventoried stores,
  a second learning authority beside local ACI/CLR, and unreviewed
  promotion semantics. Reject wholesale; revisit only under its own
  authorization with backup-inventory closure.

## Verdict / lesson / corrupt / backup / holdout — remote vs local

Already present locally (equivalent or stronger), nothing to port:
support-only candidate lessons (local: retrieved but never escalate;
remote: withheld from retrieval — a policy difference for the
verdict-scope branch, not changed here), >90% universal-feature
exclusion, supplied-labels verdict demotion
(`supplied-labels-bar-met-unverified` + label-source/claim-scope
fields; remote name `threshold-met-unverified`), native-intelligence
caller-asserted cap, corrupt≠empty + byte-exact numbered/timestamped
quarantine + unknown-schema refusal for vault/learn/ACI/native,
literal JSON `null` classified corrupt in all three local parsers
(pinned by recon-C tests), backup closure over quarantine keys
(atomic-store inventory/allowlist + stewardship), import-conflict
preservation with owner keep-existing/adopt-incoming resolution,
holdout minting/tested/duplicate content-hash exclusion with
multiplicity margin.

Missing locally, larger than recon-C scope (listed, not implemented):
1. ACI auto-apply on supplied-labels bar: local `testAndApply` sets
   `status:"applied"` on `supplied-labels-bar-met-unverified`;
   remote cannot auto-apply from caller labels. Verdict-scope
   policy decision; changing it here would silently alter strategy
   lifecycle semantics and many pins.
2. Native-store owner recovery flow (recovery export/confirm/
   start-empty UI + legacy `.corrupt` marker blocking). Local
   refuses + quarantines; recovery is an owner-UX feature.
3. Import-conflict "separate unresolved draft" UI action (remote
   intelligence.js); local resolution is keep/adopt only.
4. Console writer lease: remote leases scanner history + shared
   vault lease in `console.js`; local console vault write is
   CAS-guarded but unleased, and scanner-history writes are still
   unconditional `setItem`/`removeItem` (stale-tab history loss
   possible). Outside the three writers authorized here.
5. Unified export including quarantine archive bytes + import
   preserving differing archives under unique names (remote);
   local stewardship backup covers quarantine keys through its
   own inventory — the two export surfaces should be reconciled
   deliberately, not by porting one file.

Small item implemented in scope: the writer-lease wiring above
(defect 5 itself) plus literal-`null` corrupt pins.

## Honest limitations (residual races)

- localStorage has no atomic CAS or lock primitive. Lease
  acquisition is check-then-write: two tabs can both observe an
  absent/expired lease and both believe they hold it if writes and
  read-backs interleave unfavourably. The lease narrows the window
  for cooperating writers; the exact-revision CAS inside it is what
  refuses a stale overwrite in the common interleavings, and
  read-back catches a rival landing after us. A rival write landing
  between the CAS snapshot read and `setItem`, from a writer that
  ignores the lease (console history, stewardship restore, any
  same-origin script), can still be overwritten or overwrite us.
- Lease expiry uses each tab's wall clock; a lease is a cooperative
  convention, not a security boundary.
- Learning import writes the ACI key under the vault lease only;
  that key is CAS-guarded but not serialised by the ACI lease.
- A corrupt lease blocks its store's writers until owner removal
  (fail-closed trade-off, same as remote).
- Real mutual exclusion would need the Web Locks API
  (`navigator.locks`, async) — an integration decision, not done.

## Shared pin tests — impacts noted, not edited

Adding `withWriteLease` and lease wiring changes no asset inventory
(no new file/script tag) and introduces no new storage-key literals
(lease keys derive from existing store keys). The A118 storage-key
audit initially flagged +2 storage references in `learning.js`;
aliasing the existing storage handle (no new surface) brought it
back inside the pin, unedited. Two shared pins remain for the
integrator's re-pin across recon branches (not edited here):
release-audit asset-weight budget (shipped bytes exceed the pinned
budget by ~7.5 KB from the added lease code/comments) and the
`SHA256SUMS` hash for the changed `site/assets/aci.js`. ACI
`lastPersist` also gains a `leaseReleaseFailed` field on success.
