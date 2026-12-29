# A118 — Browser-storage key inventory audit in the release gate

Status: milestone branch only
(`milestone/a118-storage-audit`, from `f4ff545`).
Not merged, not deployed, not published. Rating stays
3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.
Runtime storage behaviour and physical-device behaviour
remain owner item A8, unproven.

## What was added

- `tools/storage-key-audit.js` — deterministic, offline,
  pure-Node, read-only audit over `site/`: every JS file
  (hand-written and compiled) and every inline script.
  Runnable standalone
  (`node tools/storage-key-audit.js [--root DIR] [--json]`,
  exit 0 clean / 1 findings / 2 usage error). It reuses
  A112's JS lexer and A110's page scanner, and resolves
  key expressions by same-file constant propagation
  (bindings, concatenation, fallback defaults, ternary
  alternatives, template patterns).
- `tools/release-audit.js` — wired in as the
  `storage-key` check with a summary line, following the
  A100/A102/A104/A106/A108/A110/A112/A114/A116 pattern.
  Findings carry path + rule + counts only; key names
  and stored values are never echoed (key names live in
  the tool's pin tables, which are the inventory; no
  storage is ever read).
- `tests/a118-storage-key-audit.test.js` — real-tree
  pins plus seeded mutation tests (temp fixture trees);
  every one of the 13 rules is caught by name with exact
  counts. The real `site/` is never mutated by tests.
- Zero `site/` bytes changed, so no CACHE_VERSION bump
  (A90) and no hash-pin update was required. No compiled
  file was hand-edited; no Barrow reference added;
  public JSON still sig-001–003 only.

## Why

A49 owns dangerous sinks and CSP, A90 pins the
service-worker cache-version lifecycle, A92 marks
referenced assets, A110/A112 own script loading and JS
syntax/module graph, and atomic-store's runtime
`KNOWN_STORES`/`backupAllowlist()` governs
backup/restore at runtime. None of them inventories
which browser-storage keys the shipped code can create,
read, or delete. So a new `localStorage` key, storage
access appearing in a module that never had it, a
direct write bypassing the governed atomic-store/CAS
helpers, a session/IndexedDB/Cache Storage surface
where none was pinned, a computed key with a changed
derivation, or a compiled bundle gaining storage access
would all ship green. A118 owns exactly that surface.

The governed-store boundary, as discovered in the code:
`assets/atomic-store.js` is the governed helper
(`atomicWrite` / `compareAndSwap` / `compareAndSwapAll`
/ `collectStores` / lease APIs over an injected storage
object), and the store modules (`aci`,
`ce-assessment-store`, `unknowns-register`,
`three-role-store`, `native-store`, `platform-flow`,
`beyond-frontier`, `multiplication`, `possibility`,
`superstructure`) take an injected storage object rather
than touching the global. But there is no single
enforced boundary: several UI/page modules call the
global `localStorage` directly, including hand-rolled
CAS fallbacks for when atomic-store is absent.
Inventing a "no direct writes" rule would fail the real
tree without a site change, so A118 pins the current
direct-write sites exactly instead: per module, per
storage type, per operation counts are ceilings in the
gate (growth is a finding) and exact totals are pinned
in the tests, so shrinkage also fails the suite and
forces a deliberate pin update (the A92 shape). The
same ceiling/exact split applies to key references and
dynamic-key signatures, which is what lets earlier
audits' synthetic fixture stubs at pinned paths stay
clean while the real tree is pinned exactly.

Key-shape convention, as discovered in the code: base
keys are namespaced and versioned —
`(apexvoidx|oddity|avx)` segments separated by `-` or
`.` ending in a `vN` version segment. Derived keys
append exactly one governed suffix to a base key:
`.corrupt` / `.corrupt.2`–`.corrupt.100` quarantine
slots, `.corrupt-backup`, `-quarantine`,
`.quarantine.<14-digit timestamp>[.n]`, `-lease`, or
`.lease`. Cache names are
`apexvoidx-(shell|runtime)-<version>-vN`. The one
hand-written exception is the session tab key
`apexvoidx-nb-tab` (no version segment; renaming it
would orphan live tab state), pinned as known-legacy.
Compiled bundles are count/pin only, never hand-edited,
and exempt from the shape convention.

## Measured real tree (f4ff545): clean

- 63 JS files (53 hand-written, 10 compiled), 14 inline
  scripts (none with storage), 27 modules with a storage
  surface (26 hand-written, 1 compiled).
- Local sites 94 (get 44, set 17, remove 4, ref 29);
  session sites 6 (get 2, set 2, ref 2 — half of them
  the compiled router bundle); injected-storage sites
  65 (get 36, set 24, remove 5); Cache Storage sites 10,
  all in `sw.js` (open 4, delete 1, keys 1, match 2,
  put 1, add 1); IndexedDB 0; cookie/OPFS/
  `navigator.storage` 0; enumeration
  (`clear`/`key`/`length`/bracket) 0; obfuscated
  global-by-string 0.
- Distinct keys: 32 local (21 base + 11 derived), 1
  session, 2 cache names plus the `apexvoidx-` deletion
  prefix, 1 compiled literal key plus its dynamic
  router-reload pattern. 227 key references (13
  derivation-pattern), 76 dynamic-key access sites, 23
  direct-write sites, 29 injected-write sites, 27
  governed-helper calls, 12 quarantine regexes (the
  same six in `atomic-store.js` and `stewardship.js`,
  hash-pinned in both modules).
- Direct-write modules (global `localStorage`/
  `sessionStorage` set/remove): `console.js`,
  `evaluation-ui.js`, `intelligence.js`, `learning.js`,
  `native-browsing.js`, `prediction-ledger-ui.js`,
  `research/js/store.js`. Injected-write store modules:
  `aci.js`, `atomic-store.js`, `beyond-frontier.js`,
  `ce-assessment-store.js`, `multiplication.js`,
  `native-store.js`, `platform-flow.js`,
  `possibility.js`, `superstructure.js`,
  `three-role-store.js`, `unknowns-register.js`.
  Read/ref-only modules: `competitive-engine-ui.js`,
  `native-intelligence-ui.js`, `native-store-ui.js`,
  `platform-ui.js`, `resolution-due-queue-ui.js`,
  `stewardship-ui.js`, `stewardship.js`.

### Key inventory (key → referencing modules)

Local base keys (21):

- `apexvoidx-acs-memory-v1` — atomic-store, superstructure
- `apexvoidx-ce-assessments-v1` — atomic-store,
  ce-assessment-store, native-intelligence-ui,
  platform-flow, stewardship
- `apexvoidx-clr-ledger-v1` — atomic-store, intelligence
- `apexvoidx-clr-pin-v1` — atomic-store, intelligence
- `apexvoidx-clr-sentinel-v1` — atomic-store, intelligence, resilience, stewardship
- `apexvoidx-ime-memory-v1` — atomic-store, multiplication
- `apexvoidx-learning-experiment-store-v1` —
  atomic-store, evaluation-ui, stewardship
- `apexvoidx-native-browsing-v2` — atomic-store,
  intelligence, native-browsing, native-intelligence-ui
- `apexvoidx-pel-memory-v1` — atomic-store, possibility
- `apexvoidx-platform-v1` — atomic-store, platform-flow,
  stewardship
- `apexvoidx-prediction-ledger-v1` — atomic-store,
  native-intelligence-ui, platform-flow,
  prediction-ledger-ui, resolution-due-queue-ui
- `apexvoidx-prediction-resolutions-v1` — atomic-store,
  native-intelligence-ui, platform-flow,
  prediction-ledger-ui, resolution-due-queue-ui
- `apexvoidx-three-role-pipeline-v1` — atomic-store,
  evaluation-ui, stewardship, three-role-store
- `apexvoidx-unknowns-register-v1` — atomic-store,
  native-intelligence-ui, stewardship, unknowns-register
- `apexvoidx.aci.v1` — aci, atomic-store, learning,
  stewardship
- `apexvoidx.native-store.v1` — atomic-store,
  native-intelligence-ui, native-store, stewardship
- `apexvoidx.odi.v1` — atomic-store, beyond-frontier
- `avx-workspace-v1` — research/js/store
- `oddity-console-scanner-history-v1` — atomic-store,
  console, stewardship
- `oddity-intelligence-signals-v1` — atomic-store,
  intelligence, native-intelligence-ui, stewardship
- `oddity-intelligence-vault-v1` — atomic-store, console,
  learning, stewardship
- `oddity-learning-v1` — atomic-store, learning

Local derived keys (11 literal, plus dynamic families):
`apexvoidx-ce-assessments-v1.corrupt`,
`apexvoidx-learning-experiment-store-v1.corrupt`,
`apexvoidx-platform-v1.corrupt`,
`apexvoidx-prediction-ledger-v1.corrupt`,
`apexvoidx-prediction-resolutions-v1.corrupt`,
`apexvoidx-three-role-pipeline-v1.corrupt`,
`apexvoidx-unknowns-register-v1.corrupt`,
`apexvoidx.native-store.v1.corrupt`,
`apexvoidx.aci.v1.corrupt-backup`,
`apexvoidx-clr-ledger-v1-quarantine`,
`apexvoidx-native-browsing-v2-lease`. Dynamic families
pinned by signature: numbered `.corrupt.2`–`.corrupt.100`
slots for the six quarantine stores (ce, unknowns,
prediction ledger/resolutions, platform,
learning-experiment, three-role), timestamped
`.quarantine.<ts>[.n]` keys in `learning.js`, generic
`.lease` keys from atomic-store's `leaseKeyFor`, and
caller-supplied keys through the injected-storage APIs.

Session: `apexvoidx-nb-tab` (native-browsing, legacy
shape pin). Cache Storage: `apexvoidx-shell-a90-v1`,
`apexvoidx-runtime-a90-v1`, deletion prefix `apexvoidx-`
(all `sw.js`). Compiled: `tsr-scroll-restoration-v1_3`
plus a dynamic router-reload pattern, both in
`assets/index-sRGY22oi.js` (count/pin only).

Observed classification, not changed here: three
literal keys are absent from atomic-store's runtime
`KNOWN_STORES` inventory — `avx-workspace-v1` (research
workspace), `apexvoidx-nb-tab` (session, not local),
and `apexvoidx.native-store.v1.corrupt` — as are the
timestamped `.quarantine.*` family and generic `.lease`
keys. Whether backup/restore should cover them is an
owner/integrator decision; A118 pins the current state
so any change is deliberate, and makes no site change.

## Limits

Static only — no browser runs and no storage is read,
so runtime storage behaviour (what is actually stored,
quota, eviction, persistence, cross-tab races) and
physical-device behaviour (owner item A8) are unproven.
Key resolution is same-file constant propagation over
A112's lexer tokens: keys assembled across modules,
through function returns other than the pinned fallback
shapes, or by string surgery the resolver cannot follow
surface as dynamic-key sites pinned by signature count,
not by value; a computed key reusing an existing
dynamic signature in the same module is statically
indistinguishable. Injected storage is classified by
receiver shape, not provenance: a non-storage object
with `getItem`/`setItem`/`removeItem` methods counts as
storage (fail-closed), and storage reached through an
alias with renamed methods is invisible. Minified name
reuse in compiled bundles collapses unrelated binding
unions into the dynamic signature. Inline scripts are
audited as their page; JS-injected code stays
A49/CSP's surface. Same-model tooling is not
independent verification; integration is not
intelligence; no rating claim follows.

## Verification

```
node tools/storage-key-audit.js
node --test tests/a118-storage-key-audit.test.js
node tools/release-audit.js
node --test tests/*.test.js
```

Undo: revert the milestone commit; it touches only
`tools/storage-key-audit.js`, `tools/release-audit.js`,
`tests/a118-storage-key-audit.test.js`, and this doc.
No `site/` bytes, no deploy, no publication.

## Re-measure 2026-12-28 (RSI Step 1, not deployed)

Storage hardening (corrupt!=empty, CAS writers, quarantine,
backup closure) re-measured: local sites 101 (get 44, set 17,
remove 4, ref 33), injected 77 (get 45, set 23, remove 5),
distinct local keys 33, key refs 240 (pattern 18), dynamic-key
sites 85, direct-write 23, injected-write 28, governed-helper
calls 34, quarantine regexes 14. Enumeration is no longer zero:
7 sites, pinned per module (atomic-store 4, learning 3 — both
governed quarantine-key discovery; growth beyond the pin or
enumeration in any other module is a finding, exact total
pinned in the A118 tests). The quarantine-regex capture was
widened so the dotted native-store `.corrupt` pattern and the
timestamped learning-quarantine pattern are hash-pinned too
(they previously escaped the pin). Per-module pins for
aci/atomic-store/console/learning/native-store updated to exact
measured values; no rule was removed or loosened. The snapshot
above is kept as history.

## Re-measure 2026-12-28 (Step 1 reconciliation, not deployed)

Recon A/B/C merged plus integrator follow-ups re-measured:
key refs 240 -> 244 (atomic-store 39 -> 41: ACI main key now
referenced twice plus `apexvoidx.aci.v1.corrupt` inventoried;
stewardship 14 -> 16: legacy preservation keys pinned),
governed-helper calls 34 -> 37 (writer-lease wiring),
quarantine regexes 14 -> 18 (atomic-store and stewardship
each carry the same 9 patterns, hash-pinned identically),
cache names `apexvoidx-{shell,runtime}-rsi1-v3`. Distinct
local keys stay 33; enumeration stays 7 (atomic 4, learning 3).
No rule was removed or loosened; pins moved to exact measured
values only.

## Re-measure 2026-12-28 (Step 2 Lesson Loop v1, not deployed)

CLR hardened writer wired through resilience.js (new pinned
module: injected get 10 / set 3, ledger+pin keys 6 refs each,
dynamic `.corrupt` signature 3, key refs 14) and the intelligence
operation hook re-measured: modules with storage 27 -> 28, local
sites 101 -> 98 (get 44 -> 42, set 17 -> 15, ref 33 -> 34),
injected 77 -> 90 (get 45 -> 55, set 23 -> 26), distinct local
keys 33 -> 35 (CLR ledger/pin `.corrupt` static slots), key refs
244 -> 261 (pattern 18 -> 20), dynamic-key sites 85 -> 87,
direct-write 23 -> 21, injected-write 28 -> 31, governed-helper
calls 37 -> 39, quarantine regexes 18 -> 20 (atomic-store and
stewardship each carry the same 10 patterns, hash-pinned
identically), cache names `apexvoidx-{shell,runtime}-step2-v1`.
Enumeration stays 7 (atomic 4, learning 3). No rule was removed
or loosened; pins moved to exact measured values only.

## Re-measure 2026-12-28 (Step 2 review-blocker fixes, not deployed)

Cache names moved to `apexvoidx-{shell,runtime}-step2-v2` with
the shell-byte fixes; every count is unchanged from the Step 2
re-measure above (key refs 261, distinct local keys 35,
enumeration 7). No rule was removed or loosened; pins moved to
exact measured values only.

## Re-measure 2026-12-28 (Step 2 final-verification fixes, not deployed)

The CLR redundant sentinel adds one storage key
(`apexvoidx-clr-sentinel-v1`) plus its `.corrupt` quarantine
slots to the backup inventory (KNOWN_STORES 34 -> 36, allowlist
+99 numbered slots); cache names moved to
`apexvoidx-{shell,runtime}-step2-v3`. Measured: injected sites
90 -> 95 (resilience sentinel get/set), distinct local keys
35 -> 37 (sentinel + sentinel.corrupt), key refs 261 -> 271,
enumeration stays 7. No rule was removed or loosened; pins
moved to exact measured values only.

## Re-measure 2026-12-28 (Step 2 P1/P2/P3 blocking-defect fixes, not deployed)

Cache names moved to `apexvoidx-{shell,runtime}-step2-v4` with
the shell-byte fixes; no storage key was added or removed and
every count is unchanged from the Step 2 final-verification
re-measure above. No rule was removed or loosened; pins moved
to exact measured values only.


## F1 cache-name re-pin (2026-12-29)

The F1 historical-import trust-boundary source refresh changes the current candidate cache names to `apexvoidx-shell-step2-v7` and `apexvoidx-runtime-step2-v7`. The exact cache-name pins in `tools/storage-key-audit.js` and the A118 fixtures are updated to the v7 names; the earlier step2-v4 record above remains historical.
