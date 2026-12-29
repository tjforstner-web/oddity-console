"use strict";
/* ApexVoidX A118: browser-storage key inventory audit
 * over site/.
 *
 * Deterministic, offline, pure-Node, read-only. Wired
 * into tools/release-audit.js as the `storage-key` check
 * and runnable standalone, the same integration shape as
 * the A100/A102/A104/A106/A108/A110/A112/A114/A116
 * audits. Fail-closed: every rule below produces a named
 * finding with a count; findings carry path + rule name
 * + counts only, never a key name, stored value, or
 * source text (key names live in the pin tables below,
 * which are the inventory; values are never read — no
 * browser runs and no storage is touched).
 *
 * Coverage was checked against the existing gate first.
 * A49 inventories dangerous sinks and CSP, A90 pins the
 * service-worker cache version lifecycle, A92 marks
 * referenced assets, A110/A112 own script loading and
 * JS syntax/module graph, and the atomic-store runtime
 * inventory (KNOWN_STORES / backupAllowlist) governs
 * backup/restore at runtime. None of them inventories
 * which browser-storage keys the shipped code can
 * create, read, or delete: a new localStorage key, a
 * storage call in a module that never had one, a direct
 * write bypassing the governed atomic-store/CAS helpers,
 * a session/IndexedDB/Cache Storage surface appearing
 * where none was pinned, or a compiled bundle gaining
 * storage access would all ship green. A118 owns exactly
 * that surface, reusing A112's JS lexer and A110's page
 * scanner instead of re-deriving either.
 *
 * Governed-store boundary, as discovered in the code:
 * assets/atomic-store.js is the governed helper
 * (atomicWrite / compareAndSwap / compareAndSwapAll /
 * collectStores / lease APIs over an injected storage
 * object, with the KNOWN_STORES runtime inventory), and
 * the store modules (aci, ce-assessment-store,
 * unknowns-register, three-role-store, native-store,
 * platform-flow, beyond-frontier, multiplication,
 * possibility, superstructure) take an injected storage
 * object rather than touching the global. But there is
 * no single enforced boundary: several UI/page modules
 * call the global localStorage directly, including
 * hand-rolled CAS fallbacks for when atomic-store is
 * absent. Inventing a "no direct writes" rule would
 * fail the real tree without a site change, so A118
 * pins the current direct-write sites exactly instead:
 * per module, per storage type, per operation counts
 * are ceilings in the gate (growth is a finding) and
 * exact totals are pinned in the A118 tests, so
 * shrinkage also fails the suite and forces a deliberate
 * pin update (the A92 shape). The same ceiling/exact
 * split applies to key references and dynamic-key
 * access signatures, which is what lets earlier audits'
 * synthetic fixture stubs at pinned paths stay clean
 * while the real tree is pinned exactly.
 *
 * Key-shape convention, as discovered in the code:
 * base keys are namespaced and versioned —
 * (apexvoidx|oddity|avx) segments separated by - or .
 * ending in a vN version segment (apexvoidx-…-v1,
 * apexvoidx.aci.v1, oddity-…-v1, avx-workspace-v1).
 * Derived keys append exactly one governed suffix to a
 * base key: .corrupt / .corrupt.2–.corrupt.100
 * quarantine slots, .corrupt-backup, -quarantine,
 * .quarantine.<14-digit timestamp>[.n], -lease, or
 * .lease. Cache names are apexvoidx-(shell|runtime)-
 * <version>-vN. The one hand-written exception is the
 * session tab key, pinned as known-legacy below.
 * Compiled bundles are count/pin only, never
 * hand-edited, and exempt from the shape convention
 * (their keys are third-party router state); any
 * growth in their pinned surface is a finding.
 *
 * Measured on the f4ff545 tree, re-measured 2026-12-28
 * after RSI Step 1 (storage hardening: corrupt!=empty,
 * CAS writers, quarantine, backup closure): 63 JS files
 * (53 hand-written, 10 compiled), 14 inline scripts, 27
 * modules with a storage surface (26 hand-written, 1
 * compiled). Local sites 101 (get 44, set 17, remove 4,
 * ref 33), session sites 6 (get 2, set 2, ref 2, half
 * of them the compiled router bundle), injected-storage
 * sites 77 (get 45, set 23, remove 5), Cache Storage
 * sites 10 in sw.js only (open 4, delete 1, keys 1,
 * match 2, put 1, add 1), IndexedDB 0, cookie/OPFS 0,
 * enumeration 7 (pinned per module: atomic-store 4 and
 * learning 3, both governed quarantine-key discovery;
 * any other module enumerating is a finding, growth
 * beyond the pin is a finding, exact total pinned in
 * the A118 tests), obfuscated 0. Distinct keys: 33
 * local, 1 session (the legacy tab key), 2 cache names
 * plus the deletion prefix, 1 compiled literal key plus
 * its dynamic router-reload pattern. 240 key references
 * (18 derivation-pattern), 85 dynamic-key access sites,
 * 23 direct-write sites, 28 injected-write sites, 34
 * governed-helper calls, 14 quarantine regexes (eight
 * in atomic-store including the dotted native-store
 * .corrupt pattern and the timestamped learning-
 * quarantine pattern, six mirrored in stewardship for
 * preview warnings; hash-pinned per module). Clean
 * under all rules with the legacy session key as the
 * only known-legacy shape pin.
 *
 * Rules (count = defects of that class in the file):
 *   unpinned-storage-key resolved literal storage key
 *                        referenced in a module whose
 *                        pin does not list it (a new
 *                        key, or another module's key
 *                        appearing here).
 *   key-shape-violation  hand-written key reference
 *                        outside the namespacing
 *                        convention and not the pinned
 *                        legacy exception.
 *   new-storage-surface  storage access of a type
 *                        (local/session/injected/cache)
 *                        in a module with no pinned
 *                        surface of that type; count =
 *                        access sites of that type.
 *   storage-access-growth read/reference access sites
 *                        beyond the module's pinned
 *                        count for that type+operation.
 *   direct-write-unpinned write sites (setItem/
 *                        removeItem/bracket write)
 *                        beyond the module's pinned
 *                        count — a new direct write,
 *                        including one bypassing the
 *                        governed atomic-store/CAS
 *                        helpers where they exist.
 *   dynamic-key-unpinned storage access whose key
 *                        argument does not resolve to
 *                        a literal, beyond the pinned
 *                        per-module dynamic-signature
 *                        counts (a new computed key,
 *                        or a changed derivation).
 *   unpinned-cache-name  Cache Storage name referenced
 *                        in a module whose pin does
 *                        not list it.
 *   indexeddb-surface    any IndexedDB reference
 *                        (none pinned anywhere).
 *   storage-adjacent-surface
 *                        cookie / OPFS / navigator.
 *                        storage reference (none
 *                        pinned anywhere).
 *   storage-enumeration-unpinned
 *                        clear()/key()/length/bracket
 *                        enumeration access beyond the
 *                        module's pinned enumeration
 *                        count (only atomic-store and
 *                        learning pin any: governed
 *                        quarantine-key discovery).
 *   obfuscated-storage-access
 *                        storage global named by a
 *                        string literal (bracket
 *                        access by computed name).
 *   quarantine-pattern-drift
 *                        quarantine-key regex set in a
 *                        module differs from its
 *                        pinned hash, or appears in
 *                        an unpinned module.
 *   key-reference-growth references to an already-
 *                        pinned key beyond the
 *                        module's pinned count.
 *   inventory            no JS files under site/, or an
 *                        unreadable JS/HTML file.
 *
 * Limits: static only — no browser runs, so runtime
 * storage behaviour (what is actually stored, quota,
 * eviction, persistence, cross-tab races, physical-
 * device behaviour, owner item A8) is unproven. Key
 * resolution is a same-file constant propagation over
 * A112's lexer tokens: keys assembled across modules,
 * through function returns other than the pinned
 * fallback shapes, or by string surgery the resolver
 * cannot follow surface as dynamic-key sites and are
 * pinned by signature count, not by value; a computed
 * key that reuses an existing dynamic signature in the
 * same module is indistinguishable statically. Injected
 * storage objects are classified by receiver shape, not
 * by provenance: a non-storage object with getItem/
 * setItem/removeItem methods would be counted as
 * storage (fail-closed), and storage reached through
 * an alias with renamed methods is invisible. Inline
 * scripts are audited as their page; JS-injected code
 * is A49/CSP's surface. Same-model tooling is not
 * independent verification; integration is not
 * intelligence; no rating claim follows.
 *
 * Usage:
 *   node tools/storage-key-audit.js [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditTree } =
 *   require("./tools/storage-key-audit.js");
 */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const jsSyntax = require("./js-syntax-audit.js");
const scriptLoading = require("./script-loading-audit.js");

const RULES = [
  "unpinned-storage-key", "key-shape-violation",
  "new-storage-surface", "storage-access-growth",
  "direct-write-unpinned", "dynamic-key-unpinned",
  "unpinned-cache-name", "indexeddb-surface",
  "storage-adjacent-surface",
  "storage-enumeration-unpinned",
  "obfuscated-storage-access",
  "quarantine-pattern-drift", "key-reference-growth",
];

/* Compiled hashed bundles (the A112 ten): count/pin
 * only, never hand-edited, exempt from key shape. A
 * rebuilt bundle under a new hashed name is treated as
 * hand-written and fails closed until pinned here by
 * reviewed change. */
const COMPILED_BUNDLES = new Set([
  "assets/annexation-B9FQE13O.js",
  "assets/arrow-up-right-Ban7RtBT.js",
  "assets/disclosure-B7ZibRwB.js",
  "assets/faq-BAmowZNu.js",
  "assets/gallery-BByJKBHI.js",
  "assets/index-sRGY22oi.js",
  "assets/log-CVLDAvR9.js",
  "assets/projects-BQXQuhLU.js",
  "assets/routes-hR26UboD.js",
  "assets/story-CEDHvCQ7.js",
]);

/* Known-legacy shape exception: the native-browsing
 * per-tab session key carries no version segment.
 * Renaming it would orphan live tab state, so it is
 * pinned exactly (name + reference count via the
 * module pin) instead of renamed. Any other
 * shape-violating key is a finding. */
const LEGACY_SHAPE_KEYS = new Set(["apexvoidx-nb-tab"]);

const BASE_KEY_RE =
  /^(?:apexvoidx|oddity|avx)(?:[.-][a-z0-9]+)*[.-]v[0-9]+$/;
const DERIVED_KEY_RE =
  /^(?:apexvoidx|oddity|avx)(?:[.-][a-z0-9]+)*[.-]v[0-9]+(?:\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?|\.corrupt-backup|-quarantine|\.quarantine\.[0-9]{14}(?:\.[0-9]+)?|-lease|\.lease)$/;
const CACHE_NAME_RE =
  /^apexvoidx-(?:shell|runtime)-[a-z0-9]+-v[0-9]+$/;
const CACHE_PREFIX = "apexvoidx-";

function keyShapeOk(key) {
  return BASE_KEY_RE.test(key) || DERIVED_KEY_RE.test(key) ||
    CACHE_NAME_RE.test(key) || key === CACHE_PREFIX ||
    LEGACY_SHAPE_KEYS.has(key);
}
function isCandidateKey(key) {
  return BASE_KEY_RE.test(key) || DERIVED_KEY_RE.test(key) ||
    CACHE_NAME_RE.test(key) || LEGACY_SHAPE_KEYS.has(key);
}

/* Per-module pins, measured on the f4ff545 tree;
 * aci/atomic-store/console/learning/native-store
 * re-measured 2026-12-28 after RSI Step 1;
 * atomic-store/stewardship/sw re-measured 2026-12-28
 * after Step 1 reconciliation (ACI .corrupt discovery,
 * stewardship quarantine predicate, cache rsi1-v3);
 * atomic-store/intelligence/resilience/stewardship/sw
 * re-measured 2026-12-28 after Step 2 Lesson Loop v1
 * (CLR hardened writer, cache step2-v2);
 * atomic-store/resilience/stewardship/sw re-measured
 * 2026-12-28 after Step 2 final-verification fixes
 * (CLR redundant sentinel key, cache step2-v6).
 * surface: type -> op -> access-site ceiling.
 * keys: exact key -> reference-count ceiling.
 * dynamic: dynamic access signature -> site ceiling.
 * enumeration: enumeration-site ceiling (default 0).
 * keyRefs: total key-reference ceiling (exact +
 * pattern binding references). Shrinkage is not a gate
 * failure; exact totals are pinned in the A118 tests. */
const PINNED_MODULES = {
  "assets/aci.js": {
    surface: { injected: { getItem: 7, setItem: 2 } },
    keys: {
      "apexvoidx.aci.v1": 6, "apexvoidx.aci.v1.corrupt": 5,
    },
    dynamic: { "apexvoidx.aci.v1.corrupt|apexvoidx.aci.v1.corrupt.*": 4 },
    keyRefs: 12,
  },
  "assets/atomic-store.js": {
    surface: { injected: { getItem: 6, removeItem: 3, setItem: 4, key: 2, length: 2 } },
    keys: {
      "apexvoidx-ce-assessments-v1": 2, "apexvoidx-unknowns-register-v1": 2,
      "apexvoidx-prediction-ledger-v1": 2, "apexvoidx-prediction-resolutions-v1": 2,
      "apexvoidx-platform-v1": 2, "apexvoidx-learning-experiment-store-v1": 2,
      "apexvoidx-three-role-pipeline-v1": 2, "oddity-intelligence-signals-v1": 1,
      "oddity-intelligence-vault-v1": 1, "oddity-learning-v1": 1,
      "apexvoidx.aci.v1": 2, "apexvoidx.native-store.v1": 2,
      "apexvoidx-native-browsing-v2": 1, "apexvoidx.odi.v1": 1,
      "apexvoidx-pel-memory-v1": 1, "apexvoidx-ime-memory-v1": 1,
      "apexvoidx-acs-memory-v1": 1, "apexvoidx-clr-ledger-v1": 2,
      "apexvoidx-clr-pin-v1": 2, "apexvoidx-clr-sentinel-v1": 2,
      "oddity-console-scanner-history-v1": 1,
      "apexvoidx-prediction-ledger-v1.corrupt": 1, "apexvoidx-prediction-resolutions-v1.corrupt": 1,
      "apexvoidx-clr-ledger-v1-quarantine": 1, "apexvoidx.aci.v1.corrupt-backup": 1,
      "apexvoidx-native-browsing-v2-lease": 1, "apexvoidx-ce-assessments-v1.corrupt": 1,
      "apexvoidx-unknowns-register-v1.corrupt": 1, "apexvoidx-platform-v1.corrupt": 1,
      "apexvoidx-learning-experiment-store-v1.corrupt": 1, "apexvoidx-three-role-pipeline-v1.corrupt": 1,
      "apexvoidx.native-store.v1.corrupt": 1,
      "apexvoidx.aci.v1.corrupt": 1, "apexvoidx-clr-ledger-v1.corrupt": 1,
      "apexvoidx-clr-pin-v1.corrupt": 1,
      "apexvoidx-clr-sentinel-v1.corrupt": 1,
    },
    dynamic: { "*": 13 },
    enumeration: 4,
    keyRefs: 48,
  },
  "assets/beyond-frontier.js": {
    surface: { injected: { setItem: 1, getItem: 1 } },
    keys: {
      "apexvoidx.odi.v1": 4,
    },
    dynamic: { "apexvoidx.odi.v1|*": 2 },
    keyRefs: 4,
  },
  "assets/ce-assessment-store.js": {
    surface: { injected: { getItem: 6, setItem: 2 } },
    keys: {
      "apexvoidx-ce-assessments-v1": 5, "apexvoidx-ce-assessments-v1.corrupt": 5,
    },
    dynamic: { "apexvoidx-ce-assessments-v1.corrupt|apexvoidx-ce-assessments-v1.corrupt.*": 4 },
    keyRefs: 11,
  },
  "assets/competitive-engine-ui.js": {
    surface: { local: { ref: 5 } },
    keyRefs: 0,
  },
  "assets/console.js": {
    surface: { local: { getItem: 13, setItem: 3, ref: 6, removeItem: 1, key: 1, length: 2 } },
    keys: {
      "oddity-console-scanner-history-v1": 8, "oddity-intelligence-vault-v1": 6,
    },
    dynamic: {
      "*": 1,
      "oddity-console-scanner-history-v1.quarantine.*|oddity-console-scanner-history-v1.quarantine.*.*|oddity-intelligence-vault-v1.quarantine.*|oddity-intelligence-vault-v1.quarantine.*.*": 4,
    },
    enumeration: 3,
    keyRefs: 24,
  },
  "assets/evaluation-ui.js": {
    surface: { local: { getItem: 8, ref: 5, setItem: 2 } },
    keys: {
      "apexvoidx-learning-experiment-store-v1": 7, "apexvoidx-three-role-pipeline-v1": 2,
      "apexvoidx-learning-experiment-store-v1.corrupt": 5,
    },
    dynamic: { "apexvoidx-learning-experiment-store-v1.corrupt|apexvoidx-learning-experiment-store-v1.corrupt.*": 4 },
    keyRefs: 15,
  },
  "assets/index-sRGY22oi.js": {
    surface: { session: { ref: 2, getItem: 1, setItem: 1 }, injected: { getItem: 1, setItem: 1 } },
    keys: {
      "tsr-scroll-restoration-v1_3": 2,
    },
    dynamic: { "*|tsr-scroll-restoration-v1_3": 1, "*": 2 },
    keyRefs: 2,
  },
  "assets/intelligence.js": {
    surface: { local: { ref: 7, setItem: 1, getItem: 3 } },
    keys: {
      "oddity-intelligence-signals-v1": 4, "apexvoidx-native-browsing-v2": 2,
      "apexvoidx.aci.v1": 2,
    },
    keyRefs: 8,
  },
  "assets/learning.js": {
    surface: { local: { getItem: 5, ref: 3, removeItem: 1, setItem: 3, length: 2, key: 1 } },
    keys: {
      "oddity-intelligence-vault-v1": 1, "oddity-learning-v1": 1,
      "apexvoidx.aci.v1": 4,
    },
    dynamic: { "*": 6, "*.quarantine.*|*.quarantine.*.*": 3 },
    enumeration: 3,
    keyRefs: 9,
  },
  "assets/multiplication.js": {
    surface: { injected: { setItem: 1, getItem: 1 } },
    keys: {
      "apexvoidx-ime-memory-v1": 4,
    },
    dynamic: { "apexvoidx-ime-memory-v1|*": 2 },
    keyRefs: 4,
  },
  "assets/native-browsing.js": {
    surface: { session: { getItem: 1, setItem: 1 }, local: { getItem: 8, setItem: 3, removeItem: 2 } },
    keys: {
      "apexvoidx-native-browsing-v2": 4, "apexvoidx-nb-tab": 2,
      "apexvoidx-native-browsing-v2-lease": 11,
    },
    keyRefs: 17,
  },
  "assets/native-intelligence-ui.js": {
    surface: { local: { ref: 5 }, injected: { getItem: 1 } },
    keys: {
      "oddity-intelligence-signals-v1": 1, "apexvoidx-ce-assessments-v1": 1,
      "apexvoidx-unknowns-register-v1": 1, "apexvoidx-prediction-ledger-v1": 1,
      "apexvoidx-prediction-resolutions-v1": 1, "apexvoidx.native-store.v1": 1,
      "apexvoidx-native-browsing-v2": 1,
    },
    dynamic: { "*": 1 },
    keyRefs: 7,
  },
  "assets/native-store-ui.js": {
    surface: { local: { ref: 1 } },
    keyRefs: 0,
  },
  "assets/native-store.js": {
    surface: { injected: { getItem: 4, setItem: 2 } },
    keys: {
      "apexvoidx.native-store.v1": 3, "apexvoidx.native-store.v1.corrupt": 5,
    },
    dynamic: { "*|apexvoidx.native-store.v1.corrupt|apexvoidx.native-store.v1.corrupt.*": 4 },
    keyRefs: 9,
  },
  "assets/platform-flow.js": {
    surface: { injected: { getItem: 4, setItem: 4, removeItem: 1 } },
    keys: {
      "apexvoidx-platform-v1": 2, "apexvoidx-prediction-ledger-v1": 2,
      "apexvoidx-prediction-resolutions-v1": 2, "apexvoidx-ce-assessments-v1": 3,
      "apexvoidx-platform-v1.corrupt": 6,
    },
    dynamic: { "*": 5, "apexvoidx-platform-v1.corrupt|apexvoidx-platform-v1.corrupt.*": 4 },
    keyRefs: 17,
  },
  "assets/platform-ui.js": {
    surface: { local: { ref: 1 } },
    keyRefs: 0,
  },
  "assets/possibility.js": {
    surface: { injected: { setItem: 1, getItem: 1 } },
    keys: {
      "apexvoidx-pel-memory-v1": 4,
    },
    dynamic: { "*|apexvoidx-pel-memory-v1": 2 },
    keyRefs: 4,
  },
  "assets/prediction-ledger-ui.js": {
    surface: { local: { getItem: 7, ref: 2, setItem: 2 } },
    keys: {
      "apexvoidx-prediction-ledger-v1": 2, "apexvoidx-prediction-resolutions-v1": 2,
    },
    dynamic: { "*|*.corrupt|*.corrupt.*": 4, "*": 3 },
    keyRefs: 6,
  },
  "assets/resolution-due-queue-ui.js": {
    surface: { local: { getItem: 2 } },
    keys: {
      "apexvoidx-prediction-ledger-v1": 2, "apexvoidx-prediction-resolutions-v1": 2,
    },
    keyRefs: 4,
  },
  "assets/resilience.js": {
    surface: { injected: { getItem: 14, setItem: 4 } },
    keys: {
      "apexvoidx-clr-ledger-v1": 6, "apexvoidx-clr-pin-v1": 6,
      "apexvoidx-clr-sentinel-v1": 6,
    },
    dynamic: { "*.corrupt|*.corrupt.*|key:*.corrupt|key:*.corrupt.*": 3 },
    keyRefs: 20,
  },
  "assets/stewardship-ui.js": {
    surface: { local: { ref: 3 } },
    keyRefs: 0,
  },
  "assets/stewardship.js": {
    surface: { injected: { getItem: 2 } },
    keys: {
      "oddity-intelligence-signals-v1": 1, "oddity-intelligence-vault-v1": 1,
      "apexvoidx-unknowns-register-v1": 1, "apexvoidx.native-store.v1": 1,
      "oddity-console-scanner-history-v1": 1, "apexvoidx.aci.v1": 1,
      "apexvoidx-ce-assessments-v1": 2, "apexvoidx-platform-v1": 2,
      "apexvoidx-learning-experiment-store-v1": 2, "apexvoidx-three-role-pipeline-v1": 2,
      "apexvoidx-clr-ledger-v1": 1, "apexvoidx-clr-pin-v1": 1,
      "apexvoidx-clr-sentinel-v1": 1,
      "apexvoidx-clr-ledger-v1-quarantine": 1,
      "apexvoidx.aci.v1.corrupt-backup": 1,
    },
    dynamic: { "*": 2 },
    keyRefs: 19,
  },
  "assets/superstructure.js": {
    surface: { injected: { setItem: 1, getItem: 1 } },
    keys: {
      "apexvoidx-acs-memory-v1": 4,
    },
    dynamic: { "*|apexvoidx-acs-memory-v1": 2 },
    keyRefs: 4,
  },
  "assets/three-role-store.js": {
    surface: { injected: { getItem: 4, setItem: 2, removeItem: 1 } },
    keys: {
      "apexvoidx-three-role-pipeline-v1": 4, "apexvoidx-three-role-pipeline-v1.corrupt": 5,
    },
    dynamic: { "apexvoidx-three-role-pipeline-v1.corrupt|apexvoidx-three-role-pipeline-v1.corrupt.*": 4 },
    keyRefs: 10,
  },
  "assets/unknowns-register.js": {
    surface: { injected: { getItem: 6, setItem: 2 } },
    keys: {
      "apexvoidx-unknowns-register-v1": 6, "apexvoidx-unknowns-register-v1.corrupt": 5,
    },
    dynamic: { "*.corrupt|*.corrupt.*|apexvoidx-unknowns-register-v1.corrupt|apexvoidx-unknowns-register-v1.corrupt.*": 4, "*|apexvoidx-unknowns-register-v1": 4 },
    keyRefs: 14,
  },
  "research/js/store.js": {
    surface: { local: { getItem: 2, setItem: 1 } },
    keys: {
      "avx-workspace-v1": 4,
    },
    keyRefs: 4,
  },
  "sw.js": {
    surface: { cache: { open: 4, add: 1, keys: 1, delete: 1, match: 2, put: 1 } },
    keys: {
      "apexvoidx-shell-step2-v6": 5, "apexvoidx-runtime-step2-v6": 4,
      "apexvoidx-": 1,
    },
    dynamic: { "*": 1 },
    keyRefs: 10,
  },
};

const PINNED_QUARANTINE_REGEX_HASH = {
  "assets/atomic-store.js": "f0d1769b79dd10b7ad26e1a468c2788f9a990ddd169cc7699dea9aefb4e787fe",
  "assets/stewardship.js": "f0d1769b79dd10b7ad26e1a468c2788f9a990ddd169cc7699dea9aefb4e787fe",
};

const KNOWN_LEGACY = {};

function applyKnownLegacy(sitePath, violations) {
  const pins = KNOWN_LEGACY[sitePath] || {};
  const observed = new Map(
    violations.map((v) => [v.rule, v.count]));
  const findings = [];
  let knownLegacy = 0;
  for (const rule of RULES) {
    const count = observed.get(rule) || 0;
    const pinned = pins[rule];
    if (pinned === undefined) {
      if (count > 0) findings.push({ rule, count });
    } else if (count === pinned) {
      knownLegacy += count;
    } else {
      findings.push({ rule, count, pinned });
    }
  }
  return { findings, knownLegacy };
}
function formatDetail(finding) {
  return "storage-key/" + finding.rule + ": " +
    finding.count + " occurrence(s)" +
    (finding.pinned !== undefined
      ? " (known-legacy pin is " + finding.pinned +
        "; pin stale or defect changed — investigate, " +
        "never re-pin to pass)"
      : "");
}
function walkFiles(dir) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  entries.sort((a, b) =>
    (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(p));
    else if (e.isFile()) out.push(p);
  }
  return out;
}
function makeChecker() {
  const defects = new Map();
  return {
    bump(rule, count = 1) {
      if (count > 0)
        defects.set(rule, (defects.get(rule) || 0) + count);
    },
    violations() {
      return RULES.filter((r) => defects.has(r))
        .map((rule) => ({ rule, count: defects.get(rule) }));
    },
  };
}

/* ---------- expression resolution ----------
 * A resolved expression is { exact:Set<string>,
 * patterns:Set<string>, dynamic:boolean }. A pattern
 * signature joins known literal segments with "*"
 * (pure dynamic is "*"). Values stay inside the audit;
 * findings never echo them. */
const dynResult = () =>
  ({ exact: new Set(), patterns: new Set(["*"]), dynamic: true });
const exactResult = (v) =>
  ({ exact: new Set([v]), patterns: new Set(), dynamic: false });

function splitTopLevel(tokens, separators) {
  const parts = [];
  let depth = 0;
  let start = 0;
  let found = false;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.t !== "punct") continue;
    if (["(", "[", "{", "${"].includes(t.v)) depth += 1;
    else if ([")", "]", "}"].includes(t.v)) depth -= 1;
    else if (depth === 0 && separators.includes(t.v)) {
      parts.push(tokens.slice(start, i));
      start = i + 1;
      found = true;
    }
  }
  if (!found) return null;
  parts.push(tokens.slice(start));
  return parts;
}
function unionResults(results) {
  const out = { exact: new Set(), patterns: new Set(),
    dynamic: false };
  for (const r of results) {
    for (const v of r.exact) out.exact.add(v);
    for (const v of r.patterns) out.patterns.add(v);
    if (r.dynamic) out.dynamic = true;
  }
  if (out.exact.size > 16)
    out.exact = new Set([...out.exact].slice(0, 16));
  if (out.patterns.size > 16)
    out.patterns = new Set([...out.patterns].slice(0, 16));
  return out;
}
function concatResults(a, b) {
  const out = { exact: new Set(), patterns: new Set(),
    dynamic: a.dynamic || b.dynamic };
  const aParts = [...a.exact].map((v) => [v])
    .concat([...a.patterns].map((v) => v.split("*")));
  const bParts = [...b.exact].map((v) => [v])
    .concat([...b.patterns].map((v) => v.split("*")));
  if (aParts.length === 0 || bParts.length === 0)
    return dynResult();
  for (const ap of aParts) {
    for (const bp of bParts) {
      const segs = ap.slice();
      segs[segs.length - 1] += bp[0];
      for (let i = 1; i < bp.length; i++) segs.push(bp[i]);
      if (segs.length === 1) out.exact.add(segs[0]);
      else out.patterns.add(segs.join("*"));
    }
  }
  return out;
}

function makeResolver(src, bindings) {
  const cache = new Map();
  let cycleHit = false;
  function resolveName(name, visiting) {
    if (visiting.has(name)) {
      cycleHit = true;
      return dynResult();
    }
    if (!bindings.has(name)) return dynResult();
    if (cache.has(name)) return cache.get(name);
    visiting.add(name);
    const before = cycleHit;
    const results = bindings.get(name).map((expr) =>
      resolveExpr(expr, visiting));
    visiting.delete(name);
    const out = unionResults(results);
    /* A result computed through a cycle depends on the
     * entry point; only cache cycle-free resolutions. */
    if (cycleHit === before) cache.set(name, out);
    return out;
  }
  function resolveExpr(tokens, visiting = new Set()) {
    if (!tokens || tokens.length === 0) return dynResult();
    /* Unwrap parentheses. */
    if (tokens[0].t === "punct" && tokens[0].v === "(" &&
        tokens[tokens.length - 1].t === "punct" &&
        tokens[tokens.length - 1].v === ")") {
      let depth = 0;
      let wraps = true;
      for (let i = 0; i < tokens.length - 1; i++) {
        const t = tokens[i];
        if (t.t !== "punct") continue;
        if (["(", "[", "{", "${"].includes(t.v)) depth += 1;
        else if ([")", "]", "}"].includes(t.v)) depth -= 1;
        if (depth === 0) { wraps = false; break; }
      }
      if (wraps) return resolveExpr(tokens.slice(1, -1), visiting);
    }
    /* Ternary: union of branches. */
    let depth = 0;
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.t !== "punct") continue;
      if (["(", "[", "{", "${"].includes(t.v)) depth += 1;
      else if ([")", "]", "}"].includes(t.v)) depth -= 1;
      else if (depth === 0 && t.v === "?") {
        let d2 = 0;
        for (let j = i + 1; j < tokens.length; j++) {
          const u = tokens[j];
          if (u.t !== "punct") continue;
          if (["(", "[", "{", "${"].includes(u.v)) d2 += 1;
          else if ([")", "]", "}"].includes(u.v)) d2 -= 1;
          else if (d2 === 0 && u.v === ":") {
            return unionResults([
              resolveExpr(tokens.slice(i + 1, j), visiting),
              resolveExpr(tokens.slice(j + 1), visiting),
            ]);
          }
        }
        break;
      }
    }
    const orParts = splitTopLevel(tokens, ["||", "??"]);
    if (orParts)
      return unionResults(orParts.map((p) =>
        resolveExpr(p, visiting)));
    const plusParts = splitTopLevel(tokens, ["+"]);
    if (plusParts) {
      let acc = resolveExpr(plusParts[0], visiting);
      for (let i = 1; i < plusParts.length; i++)
        acc = concatResults(acc,
          resolveExpr(plusParts[i], visiting));
      return acc;
    }
    if (tokens.length === 1) {
      const t = tokens[0];
      if (t.t === "str" || t.t === "tpl")
        return exactResult(t.v);
      if (t.t === "id") return resolveName(t.v, visiting);
      return dynResult();
    }
    /* Template literal with substitutions: pattern from
     * raw tplpart segments (lexer keeps offsets). */
    if (tokens[0].t === "punct" && tokens[0].v === "`") {
      const segs = [];
      let cur = "";
      for (const t of tokens) {
        if (t.t === "tplpart")
          cur += src.slice(t.start, t.end);
        else if (t.t === "punct" && t.v === "${") {
          segs.push(cur);
          cur = "";
        }
      }
      segs.push(cur);
      if (segs.length > 1)
        return { exact: new Set(),
          patterns: new Set([segs.join("*")]), dynamic: true };
      return exactResult(segs[0]);
    }
    return dynResult();
  }
  return { resolveExpr, resolveName: (n) =>
    resolveName(n, new Set()) };
}

/* Collect simple bindings: var/let/const declarators
 * and plain identifier assignments. Expression spans
 * end at a depth-0 comma/semicolon or a closing
 * bracket. */
function collectBindings(tokens) {
  const bindings = new Map();
  const declaratorIdx = new Set();
  const add = (name, expr) => {
    if (!bindings.has(name)) bindings.set(name, []);
    bindings.get(name).push(expr);
  };
  const exprSpan = (start) => {
    let depth = 0;
    let i = start;
    while (i < tokens.length) {
      const t = tokens[i];
      if (t.t === "punct") {
        if (["(", "[", "{", "${"].includes(t.v)) depth += 1;
        else if ([")", "]", "}"].includes(t.v)) {
          if (depth === 0) break;
          depth -= 1;
        } else if (depth === 0 &&
            (t.v === "," || t.v === ";")) break;
      }
      i += 1;
    }
    return { expr: tokens.slice(start, i), end: i };
  };
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.t === "id" && ["var", "let", "const"].includes(t.v) &&
        !(tokens[i - 1] && tokens[i - 1].t === "punct" &&
          tokens[i - 1].v === ".")) {
      let j = i + 1;
      while (j < tokens.length) {
        const nameTok = tokens[j];
        if (!nameTok || nameTok.t !== "id") break;
        declaratorIdx.add(j);
        j += 1;
        if (tokens[j] && tokens[j].t === "punct" &&
            tokens[j].v === "=") {
          const { expr, end } = exprSpan(j + 1);
          add(nameTok.v, expr);
          j = end;
        }
        if (tokens[j] && tokens[j].t === "punct" &&
            tokens[j].v === ",") { j += 1; continue; }
        break;
      }
      continue;
    }
    /* Plain assignment: NAME = expr (not member, not
     * declaration, not comparison). */
    if (t.t === "id" && !declaratorIdx.has(i) &&
        tokens[i + 1] &&
        tokens[i + 1].t === "punct" &&
        tokens[i + 1].v === "=") {
      const prev = tokens[i - 1];
      const prevOk = !prev || (prev.t === "punct" &&
        [";", "{", "}", ",", "(", "=>"].includes(prev.v)) ||
        (prev.t === "id" &&
          ["return", "else", "do"].includes(prev.v));
      if (prevOk) {
        const { expr } = exprSpan(i + 2);
        add(t.v, expr);
      }
    }
  }
  return bindings;
}

const STORAGE_GLOBALS = {
  localStorage: "local",
  sessionStorage: "session",
  indexedDB: "indexeddb",
  caches: "cache",
  cookieStore: "adjacent",
};
const WRITE_OPS = new Set(["setItem", "removeItem",
  "bracket-write", "delete", "put", "add", "addAll",
  "clear"]);
const HELPER_METHODS = new Set([
  "atomicWrite", "compareAndSwap", "compareAndSwapAll",
  "collectStores", "backupAllowlist", "storageAdapter",
  "createStore", "acquireLease", "renewLease",
  "releaseLease", "inspectLease",
]);
const EXCLUDED_BINDING_RE = /SCHEMA|VERSION|KIND/;
/* Quarantine-pattern regex literals: .corrupt slot patterns
 * (hyphenated and dotted base keys, e.g. native-store) plus
 * the timestamped learning-quarantine pattern in
 * atomic-store. Widened 2026-12-28 (RSI Step 1): the dotted
 * native-store pattern previously escaped the hash pin. */
const QUARANTINE_REGEX_RE =
  /\/\^(?:apexvoidx(?:-|\\.)|oddity-)[^/\n]*\.corrupt[^/\n]*\/[a-z]*|\/\^\(\?:oddity-[^/\n]*\.quarantine[^/\n]*\/[a-z]*/g;

/* Audit one JS source unit. Returns the measured
 * inventory for the unit; rule verdicts are derived in
 * auditTree against the module pins. */
function auditUnit(src) {
  const tokens = jsSyntax.lexJs(src);
  const bindings = collectBindings(tokens);
  const resolver = makeResolver(src, bindings);
  const inv = {
    surface: {}, /* type -> op -> count */
    keys: new Map(), /* exact key -> {count, types:Set} */
    dynamic: new Map(), /* signature -> count */
    keyRefs: 0,
    patternRefs: 0,
    helperCalls: 0,
    enumeration: 0,
    obfuscated: 0,
    quarantineRegexes: [],
  };
  const bumpSurface = (type, op) => {
    if (!inv.surface[type]) inv.surface[type] = {};
    inv.surface[type][op] = (inv.surface[type][op] || 0) + 1;
  };
  const addKeyRef = (key, type) => {
    if (!inv.keys.has(key))
      inv.keys.set(key, { count: 0, types: new Set() });
    const entry = inv.keys.get(key);
    entry.count += 1;
    entry.types.add(type);
    inv.keyRefs += 1;
  };
  /* Dynamic signature: keep candidate exacts, derivation
   * patterns, and short literal-prefix patterns; collapse
   * everything else (minified name reuse unions unrelated
   * bindings) to "*". */
  const signatureOf = (resolved, keptExacts) => {
    const parts = [...keptExacts].sort();
    let dropped = resolved.exact.size > keptExacts.size;
    for (const pattern of [...resolved.patterns].sort()) {
      const collapsed = pattern.replace(/\*+/g, "*");
      if (collapsed === "*" ||
          collapsed.includes(".corrupt") ||
          collapsed.includes(".quarantine.") ||
          collapsed.includes("-lease") ||
          collapsed.includes(".lease") ||
          /^(?:apexvoidx|oddity|avx)[.-]/.test(collapsed) ||
          /^[a-z][a-z0-9_-]*[:_-]\*/.test(collapsed))
        parts.push(collapsed);
      else dropped = true;
    }
    const unique = [...new Set(parts)].sort();
    if (dropped && !unique.includes("*")) unique.push("*");
    return unique.length ? unique.join("|") : "*";
  };
  /* Record a key-argument expression for an access of
   * the given type: exact keys are references, anything
   * not fully exact is a dynamic site. */
  const recordKeyArg = (exprTokens, type) => {
    if (!exprTokens || exprTokens.length === 0) return;
    const resolved = resolver.resolveExpr(exprTokens);
    /* Exact alternatives count as key references when
     * candidate-shaped, or when the resolution is clean
     * (few alternatives: a literal or single-binding key,
     * including a shape-violating one). A large union is
     * name-reuse pollution; its non-candidate exacts
     * collapse into the dynamic signature. */
    const keptExacts = new Set([...resolved.exact].filter(
      (key) => isCandidateKey(key) ||
        CACHE_NAME_RE.test(key) || key === CACHE_PREFIX ||
        resolved.exact.size <= 2));
    for (const key of keptExacts) addKeyRef(key, type);
    if (resolved.dynamic || resolved.patterns.size > 0) {
      const sig = signatureOf(resolved, keptExacts);
      inv.dynamic.set(sig, (inv.dynamic.get(sig) || 0) + 1);
    }
  };
  const argSpan = (openIdx) => {
    /* tokens[openIdx] is "("; return first-arg tokens. */
    let depth = 0;
    let i = openIdx;
    const start = openIdx + 1;
    while (i < tokens.length) {
      const t = tokens[i];
      if (t.t === "punct") {
        if (["(", "[", "{", "${"].includes(t.v)) depth += 1;
        else if ([")", "]", "}"].includes(t.v)) {
          depth -= 1;
          if (depth === 0)
            return tokens.slice(start, i);
        } else if (depth === 1 && t.v === ",")
          return tokens.slice(start, i);
      }
      i += 1;
    }
    return tokens.slice(start);
  };
  const isPunct = (idx, v) => tokens[idx] &&
    tokens[idx].t === "punct" && tokens[idx].v === v;
  const isId = (idx, v) => tokens[idx] &&
    tokens[idx].t === "id" &&
    (v === undefined || tokens[idx].v === v);

  const countedLiteralIdx = new Set();
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];

    /* String literal naming a storage global:
     * computed-name access. */
    if ((t.t === "str" || t.t === "tpl") &&
        Object.prototype.hasOwnProperty.call(
          STORAGE_GLOBALS, t.v))
      inv.obfuscated += 1;

    /* Candidate key string literals count as key
     * references wherever they appear (bindings,
     * access args, arrays, key: props, comparisons,
     * helper args), except schema/version/kind
     * contexts, whose values are identifiers for
     * payloads, not storage keys. Access-arg and
     * binding handling below therefore does not
     * re-count exact literals. */
    if ((t.t === "str" || t.t === "tpl") &&
        isCandidateKey(t.v)) {
      let excluded = false;
      /* NAME = "…" with excluded binding name, or
       * prop: "…" with excluded prop name. */
      if (isPunct(i - 1, "=") && isId(i - 2) &&
          EXCLUDED_BINDING_RE.test(tokens[i - 2].v) &&
          tokens[i - 2].v !== "CACHE_VERSION")
        excluded = true;
      if (isPunct(i - 1, ":") && isId(i - 2) &&
          /schema|version|kind/i.test(tokens[i - 2].v))
        excluded = true;
      if (!excluded) {
        addKeyRef(t.v, "local");
        countedLiteralIdx.add(i);
      }
    }
  }
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.t !== "id") continue;
    const prevDot = isPunct(i - 1, ".") || isPunct(i - 1, "?.");
    const prevReceiver = prevDot && isId(i - 2)
      ? tokens[i - 2].v : null;

    /* document.cookie */
    if (t.v === "cookie" && prevReceiver === "document") {
      bumpSurface("adjacent", "cookie");
      continue;
    }
    /* navigator.storage (OPFS / persistence) */
    if (t.v === "storage" && prevReceiver === "navigator") {
      bumpSurface("adjacent", "navigator-storage");
      continue;
    }
    /* OPFS directory handle */
    if (t.v === "getDirectory" && prevDot &&
        isPunct(i + 1, "(")) {
      bumpSurface("adjacent", "getDirectory");
      continue;
    }
    /* Governed-helper call sites (summary only). */
    if (HELPER_METHODS.has(t.v) && prevDot &&
        isPunct(i + 1, "("))
      inv.helperCalls += 1;

    /* Storage globals. */
    if (Object.prototype.hasOwnProperty.call(
        STORAGE_GLOBALS, t.v) &&
        (!prevDot || ["window", "self", "globalThis",
          "document", "navigator"].includes(prevReceiver))) {
      const type = STORAGE_GLOBALS[t.v];
      if ((isPunct(i + 1, ".") || isPunct(i + 1, "?.")) &&
          isId(i + 2)) {
        const method = tokens[i + 2].v;
        if (isPunct(i + 3, "(")) {
          bumpSurface(type, method);
          if (["getItem", "setItem", "removeItem",
              "open", "delete", "match", "has",
              "deleteDatabase", "get", "set"]
              .includes(method)) {
            const arg = argSpan(i + 3);
            /* A bare candidate literal arg was already
             * counted above; record type + dynamic. */
            if (!(arg.length === 1 &&
                countedLiteralIdx.has(i + 4))) {
              recordKeyArg(arg, type);
            } else if (inv.keys.has(arg[0].v)) {
              inv.keys.get(arg[0].v).types.add(type);
            }
          }
          if (["clear", "key"].includes(method))
            inv.enumeration += 1;
        } else if (method === "length") {
          bumpSurface(type, "length");
          inv.enumeration += 1;
        } else {
          bumpSurface(type, "ref");
        }
      } else if (isPunct(i + 1, "[")) {
        /* Bracket access: enumeration-shaped. */
        let depth = 0;
        let j = i + 1;
        while (j < tokens.length) {
          if (isPunct(j, "[")) depth += 1;
          else if (isPunct(j, "]")) {
            depth -= 1;
            if (depth === 0) break;
          }
          j += 1;
        }
        const write = isPunct(j + 1, "=");
        bumpSurface(type, write ? "bracket-write"
          : "bracket-read");
        inv.enumeration += 1;
        recordKeyArg(tokens.slice(i + 2, j), type);
      } else {
        bumpSurface(type, "ref");
      }
      continue;
    }

    /* Injected storage objects: any receiver with the
     * Storage API method names. */
    if (["getItem", "setItem", "removeItem"].includes(t.v) &&
        prevDot && isPunct(i + 1, "(") &&
        !Object.prototype.hasOwnProperty.call(
          STORAGE_GLOBALS, prevReceiver || "")) {
      bumpSurface("injected", t.v);
      const arg = argSpan(i + 1);
      if (!(arg.length === 1 &&
          countedLiteralIdx.has(i + 2)))
        recordKeyArg(arg, "injected");
      continue;
    }
    /* Enumeration on known storage receivers. */
    if (["clear", "key", "length"].includes(t.v) &&
        prevDot &&
        prevReceiver === "storage") {
      bumpSurface("injected", t.v);
      inv.enumeration += 1;
      continue;
    }
    /* Cache-object operations (name already pinned at
     * caches.open). */
    if (["put", "match", "add", "addAll"].includes(t.v) &&
        prevDot &&
        ["cache", "shell", "runtime"]
          .includes(prevReceiver || "") &&
        isPunct(i + 1, "(")) {
      bumpSurface("cache", t.v);
      continue;
    }
  }

  /* Candidate binding names, by fixpoint: a binding is
   * candidate when an expression mentions a candidate
   * literal, a derivation suffix, or another candidate
   * name. Only candidate bindings are resolved below,
   * so large non-storage files stay cheap. */
  const exprMentionsCandidate = (expr, names) =>
    expr.some((tok) =>
      ((tok.t === "str" || tok.t === "tpl") &&
        (isCandidateKey(tok.v) || tok.v === CACHE_PREFIX ||
          /^(?:apexvoidx|oddity|avx)[.-]/.test(tok.v) ||
          tok.v.includes(".corrupt") ||
          tok.v.includes(".quarantine."))) ||
      (tok.t === "id" && names.has(tok.v)));
  const candidateNames = new Set();
  let grew = true;
  while (grew) {
    grew = false;
    for (const [name, exprs] of bindings) {
      if (candidateNames.has(name)) continue;
      if (exprs.some((expr) =>
          exprMentionsCandidate(expr, candidateNames))) {
        candidateNames.add(name);
        grew = true;
      }
    }
  }

  /* Binding references: a binding whose value resolves
   * to candidate exact keys / derivation patterns is a
   * key reference, unless the exact literal itself was
   * already counted above (bare literal binding) or the
   * binding name marks a schema/version/kind payload
   * identifier. */
  for (const [name, exprs] of bindings) {
    if (!candidateNames.has(name)) continue;
    if (EXCLUDED_BINDING_RE.test(name) &&
        name !== "CACHE_VERSION") continue;
    for (const expr of exprs) {
      if (expr.length === 1 &&
          (expr[0].t === "str" || expr[0].t === "tpl")) {
        /* Bare candidate literals were already counted;
         * the cache prefix is not candidate-shaped and
         * is counted here. */
        if (expr[0].v === CACHE_PREFIX)
          addKeyRef(CACHE_PREFIX, "cache");
        continue;
      }
      const resolved = resolver.resolveExpr(expr);
      for (const key of resolved.exact) {
        if (isCandidateKey(key) || key === CACHE_PREFIX)
          addKeyRef(key,
            CACHE_NAME_RE.test(key) || key === CACHE_PREFIX
              ? "cache" : "local");
      }
      for (const pattern of resolved.patterns) {
        if (/^(?:\*|(?:apexvoidx|oddity|avx)[^|]*)\.(?:corrupt|quarantine\.)/.test(pattern)) {
          inv.patternRefs += 1;
          inv.keyRefs += 1;
        }
      }
    }
  }

  /* Array-of-keys references: an array literal where at
   * least half the elements resolve to candidate keys
   * (KNOWN_STORES, EXPECTED_*_STORES, snapshot lists).
   * Bare literal elements were already counted; count
   * identifier/concat elements here. */
  for (let i = 0; i < tokens.length; i++) {
    if (!isPunct(i, "[")) continue;
    const prev = tokens[i - 1];
    if (prev && (prev.t === "id" || prev.t === "str" ||
        prev.t === "tpl" || prev.t === "num" ||
        (prev.t === "punct" &&
          [")", "]", "}"].includes(prev.v))))
      continue; /* member access, not a literal */
    let depth = 0;
    let j = i;
    const elements = [];
    let start = i + 1;
    while (j < tokens.length) {
      const u = tokens[j];
      if (u.t === "punct") {
        if (["(", "[", "{", "${"].includes(u.v)) depth += 1;
        else if ([")", "]", "}"].includes(u.v)) {
          depth -= 1;
          if (depth === 0) {
            if (start < j)
              elements.push(tokens.slice(start, j));
            break;
          }
        } else if (depth === 1 && u.v === ",") {
          elements.push(tokens.slice(start, j));
          start = j + 1;
        }
      }
      j += 1;
    }
    if (elements.length < 2) continue;
    if (elements.filter((el) =>
        exprMentionsCandidate(el, candidateNames)).length < 2)
      continue;
    const resolvedEls = elements.map((el) =>
      resolver.resolveExpr(el));
    const candidateEls = resolvedEls.filter((r) =>
      [...r.exact].some((k) => isCandidateKey(k)));
    if (candidateEls.length < 2 ||
        candidateEls.length * 2 < elements.length)
      continue;
    elements.forEach((el, idx) => {
      if (el.length === 1 &&
          (el[0].t === "str" || el[0].t === "tpl"))
        return; /* literal already counted */
      for (const key of resolvedEls[idx].exact)
        if (isCandidateKey(key)) addKeyRef(key, "local");
    });
  }

  const regexMatches = src.match(QUARANTINE_REGEX_RE);
  inv.quarantineRegexes = regexMatches || [];
  return inv;
}

function auditTree(rootDir) {
  const root = path.resolve(rootDir);
  const siteDir = path.join(root, "site");
  const findings = [];
  const summary = {
    storageJsFiles: 0, storageHandWrittenFiles: 0,
    storageCompiledFiles: 0, storageInlineScripts: 0,
    storageModulesWithStorage: 0,
    storageLocalSites: 0, storageLocalGet: 0,
    storageLocalSet: 0, storageLocalRemove: 0,
    storageLocalRef: 0,
    storageSessionSites: 0, storageSessionGet: 0,
    storageSessionSet: 0, storageSessionRemove: 0,
    storageSessionRef: 0,
    storageInjectedSites: 0, storageInjectedGet: 0,
    storageInjectedSet: 0, storageInjectedRemove: 0,
    storageCacheSites: 0, storageCacheOpen: 0,
    storageCacheDelete: 0, storageCacheKeys: 0,
    storageIndexedDbSites: 0, storageAdjacentSites: 0,
    storageEnumerationSites: 0, storageObfuscatedSites: 0,
    storageDistinctLocalKeys: 0,
    storageDistinctSessionKeys: 0,
    storageDistinctCacheNames: 0,
    storageDistinctCompiledKeys: 0,
    storageKeyRefs: 0, storagePatternRefs: 0,
    storageDynamicSites: 0, storageDirectWriteSites: 0,
    storageInjectedWriteSites: 0,
    storageHelperCalls: 0, storageQuarantineRegexes: 0,
    storageKnownLegacy: 0,
  };
  const inventory = (p) => findings.push({
    check: "storage-key", path: p,
    detail: "storage-key/inventory: 1 occurrence(s)" });

  const allFiles = walkFiles(siteDir);
  const relOf = (file) => path.relative(siteDir, file)
    .split(path.sep).join("/");
  const siteFiles = new Set(allFiles.map(relOf));
  const jsRels = [...siteFiles]
    .filter((rel) => [".js", ".mjs", ".cjs"]
      .includes(path.posix.extname(rel).toLowerCase()))
    .sort();
  const htmlRels = [...siteFiles]
    .filter((rel) => rel.toLowerCase().endsWith(".html"))
    .sort();

  const distinct = { local: new Set(), session: new Set(),
    cache: new Set(), compiled: new Set() };

  const judgeUnit = (rel, src, compiled) => {
    const inv = auditUnit(src);
    const checker = makeChecker();
    const pin = PINNED_MODULES[rel] || {};
    const pinSurface = pin.surface || {};
    const pinKeys = pin.keys || {};
    const pinDynamic = pin.dynamic || {};

    let sites = 0;
    for (const [type, ops] of Object.entries(inv.surface)) {
      const typeSites = Object.values(ops)
        .reduce((a, b) => a + b, 0);
      sites += typeSites;
      if (type === "indexeddb") {
        checker.bump("indexeddb-surface", typeSites);
        summary.storageIndexedDbSites += typeSites;
        continue;
      }
      if (type === "adjacent") {
        checker.bump("storage-adjacent-surface", typeSites);
        summary.storageAdjacentSites += typeSites;
        continue;
      }
      const pinnedOps = pinSurface[type];
      if (!pinnedOps) {
        checker.bump("new-storage-surface", typeSites);
      } else {
        for (const [op, count] of Object.entries(ops)) {
          const excess = count - (pinnedOps[op] || 0);
          if (excess <= 0) continue;
          if (WRITE_OPS.has(op))
            checker.bump("direct-write-unpinned", excess);
          else
            checker.bump("storage-access-growth", excess);
        }
      }
      if (type === "local") {
        summary.storageLocalSites += typeSites;
        summary.storageLocalGet += ops.getItem || 0;
        summary.storageLocalSet += ops.setItem || 0;
        summary.storageLocalRemove += ops.removeItem || 0;
        summary.storageLocalRef += ops.ref || 0;
        summary.storageDirectWriteSites +=
          (ops.setItem || 0) + (ops.removeItem || 0) +
          (ops["bracket-write"] || 0);
      } else if (type === "session") {
        summary.storageSessionSites += typeSites;
        summary.storageSessionGet += ops.getItem || 0;
        summary.storageSessionSet += ops.setItem || 0;
        summary.storageSessionRemove += ops.removeItem || 0;
        summary.storageSessionRef += ops.ref || 0;
        summary.storageDirectWriteSites +=
          (ops.setItem || 0) + (ops.removeItem || 0) +
          (ops["bracket-write"] || 0);
      } else if (type === "injected") {
        summary.storageInjectedSites += typeSites;
        summary.storageInjectedGet += ops.getItem || 0;
        summary.storageInjectedSet += ops.setItem || 0;
        summary.storageInjectedRemove += ops.removeItem || 0;
        summary.storageInjectedWriteSites +=
          (ops.setItem || 0) + (ops.removeItem || 0);
      } else if (type === "cache") {
        summary.storageCacheSites += typeSites;
        summary.storageCacheOpen += ops.open || 0;
        summary.storageCacheDelete += ops.delete || 0;
        summary.storageCacheKeys += ops.keys || 0;
      }
    }
    if (sites > 0) summary.storageModulesWithStorage += 1;
    checker.bump("storage-enumeration-unpinned",
      Math.max(0, inv.enumeration - (pin.enumeration || 0)));
    checker.bump("obfuscated-storage-access",
      inv.obfuscated);
    summary.storageEnumerationSites += inv.enumeration;
    summary.storageObfuscatedSites += inv.obfuscated;
    summary.storageHelperCalls += inv.helperCalls;
    summary.storageKeyRefs += inv.keyRefs;
    summary.storagePatternRefs += inv.patternRefs;
    summary.storageQuarantineRegexes +=
      inv.quarantineRegexes.length;

    for (const [key, entry] of inv.keys) {
      if (compiled) distinct.compiled.add(key);
      else if (LEGACY_SHAPE_KEYS.has(key))
        distinct.session.add(key);
      else if (entry.types.has("cache") ||
          CACHE_NAME_RE.test(key)) {
        if (key !== CACHE_PREFIX) distinct.cache.add(key);
      }
      else if (entry.types.has("session") &&
          !entry.types.has("local") &&
          !entry.types.has("injected"))
        distinct.session.add(key);
      else distinct.local.add(key);
      if (LEGACY_SHAPE_KEYS.has(key))
        summary.storageKnownLegacy += entry.count;
      if (!compiled && !keyShapeOk(key))
        checker.bump("key-shape-violation", entry.count);
      const pinnedCount = pinKeys[key];
      if (pinnedCount === undefined) {
        if (entry.types.has("cache") ||
            CACHE_NAME_RE.test(key))
          checker.bump("unpinned-cache-name", entry.count);
        else
          checker.bump("unpinned-storage-key", entry.count);
      } else if (entry.count > pinnedCount) {
        checker.bump("key-reference-growth",
          entry.count - pinnedCount);
      }
    }
    if (pin.keyRefs !== undefined &&
        inv.keyRefs > pin.keyRefs) {
      /* Pattern-reference growth not already counted as
       * exact-key growth. */
      const exactGrowth = [...inv.keys.entries()]
        .reduce((sum, [key, entry]) =>
          sum + Math.max(0,
            entry.count - (pinKeys[key] || 0)), 0);
      const extra = (inv.keyRefs - pin.keyRefs) - exactGrowth;
      if (extra > 0)
        checker.bump("key-reference-growth", extra);
    }

    for (const [sig, count] of inv.dynamic) {
      summary.storageDynamicSites += count;
      const excess = count - (pinDynamic[sig] || 0);
      if (excess > 0)
        checker.bump("dynamic-key-unpinned", excess);
    }

    if (inv.quarantineRegexes.length > 0) {
      const hash = crypto.createHash("sha256")
        .update(inv.quarantineRegexes.slice().sort()
          .join("\n"), "utf8").digest("hex");
      if (PINNED_QUARANTINE_REGEX_HASH[rel] !== hash)
        checker.bump("quarantine-pattern-drift", 1);
    }

    const applied = applyKnownLegacy(
      "site/" + rel, checker.violations());
    summary.storageKnownLegacy += applied.knownLegacy;
    for (const f of applied.findings)
      findings.push({ check: "storage-key",
        path: "site/" + rel, detail: formatDetail(f) });
    return inv;
  };

  for (const rel of jsRels) {
    let src;
    try {
      src = fs.readFileSync(path.join(siteDir, rel), "utf8");
    } catch { inventory("site/" + rel); continue; }
    summary.storageJsFiles += 1;
    const compiled = COMPILED_BUNDLES.has(rel);
    if (compiled) summary.storageCompiledFiles += 1;
    else summary.storageHandWrittenFiles += 1;
    judgeUnit(rel, src, compiled);
  }
  /* Inline scripts: audited as their page, no pin. */
  for (const pageRel of htmlRels) {
    let html;
    try {
      html = fs.readFileSync(
        path.join(siteDir, pageRel), "utf8");
    } catch { inventory("site/" + pageRel); continue; }
    const { scripts } = scriptLoading.scanPage(html);
    for (const script of scripts) {
      const kind = scriptLoading.classifyScriptType(
        script.attrs);
      const srcAttr = script.attrs.get("src");
      if (srcAttr !== undefined && srcAttr.trim() !== "")
        continue;
      if (kind !== "classic" && kind !== "module")
        continue;
      summary.storageInlineScripts += 1;
      judgeUnit(pageRel, script.body, false);
    }
  }
  if (jsRels.length === 0) inventory("site");

  summary.storageDistinctLocalKeys = distinct.local.size;
  summary.storageDistinctSessionKeys = distinct.session.size;
  summary.storageDistinctCacheNames = distinct.cache.size;
  summary.storageDistinctCompiledKeys =
    distinct.compiled.size;
  findings.sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1
    : a.detail < b.detail ? -1 : a.detail > b.detail ? 1 : 0);
  return { ok: findings.length === 0, summary, findings };
}

function main(argv) {
  let root = path.join(__dirname, "..");
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--json") json = true;
    else if (argv[i] === "--root" && argv[i + 1])
      root = argv[++i];
    else if (argv[i] === "--help" || argv[i] === "-h") {
      console.log(
        "Usage: node tools/storage-key-audit.js [--root DIR] [--json]");
      return 0;
    } else {
      console.error(
        "storage-key-audit: unknown argument: " + argv[i]);
      console.error(
        "Usage: node tools/storage-key-audit.js [--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("storage-key-audit: " +
      (result.ok ? "PASS" : "FAIL") + " (" +
      result.findings.length + " finding(s))");
    console.log("  js files: " + s.storageJsFiles +
      " (" + s.storageHandWrittenFiles + " hand-written, " +
      s.storageCompiledFiles + " compiled), inline scripts " +
      s.storageInlineScripts + "; modules with storage " +
      s.storageModulesWithStorage);
    console.log("  local sites " + s.storageLocalSites +
      " (get " + s.storageLocalGet + ", set " +
      s.storageLocalSet + ", remove " +
      s.storageLocalRemove + ", ref " + s.storageLocalRef +
      "); session sites " + s.storageSessionSites +
      " (get " + s.storageSessionGet + ", set " +
      s.storageSessionSet + ", remove " +
      s.storageSessionRemove + ", ref " +
      s.storageSessionRef + "); injected sites " +
      s.storageInjectedSites + " (get " +
      s.storageInjectedGet + ", set " +
      s.storageInjectedSet + ", remove " +
      s.storageInjectedRemove + ")");
    console.log("  cache sites " + s.storageCacheSites +
      " (open " + s.storageCacheOpen + ", delete " +
      s.storageCacheDelete + ", keys " +
      s.storageCacheKeys + "); indexeddb sites " +
      s.storageIndexedDbSites + "; adjacent sites " +
      s.storageAdjacentSites + "; enumeration " +
      s.storageEnumerationSites + "; obfuscated " +
      s.storageObfuscatedSites);
    console.log("  distinct keys: local " +
      s.storageDistinctLocalKeys + ", session " +
      s.storageDistinctSessionKeys + ", cache " +
      s.storageDistinctCacheNames + ", compiled " +
      s.storageDistinctCompiledKeys + "; key refs " +
      s.storageKeyRefs + " (pattern " +
      s.storagePatternRefs + "); dynamic-key sites " +
      s.storageDynamicSites);
    console.log("  direct-write sites " +
      s.storageDirectWriteSites + "; injected-write sites " +
      s.storageInjectedWriteSites + "; governed-helper calls " +
      s.storageHelperCalls + "; quarantine regexes " +
      s.storageQuarantineRegexes +
      "; known-legacy pinned occurrences: " +
      s.storageKnownLegacy);
    for (const f of result.findings)
      console.log("  [" + f.check + "] " + f.path + ": " +
        f.detail);
  }
  return result.ok ? 0 : 1;
}

if (require.main === module)
  process.exit(main(process.argv.slice(2)));

module.exports = {
  auditTree, auditUnit, applyKnownLegacy, formatDetail,
  keyShapeOk, isCandidateKey,
  RULES, KNOWN_LEGACY, COMPILED_BUNDLES,
  LEGACY_SHAPE_KEYS, PINNED_MODULES,
  PINNED_QUARANTINE_REGEX_HASH,
};
