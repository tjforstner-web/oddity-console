"use strict";
/* A118 browser-storage key inventory audit — pins +
 * mutation tests for the release-gate check in
 * tools/release-audit.js (storage-key, rules in
 * tools/storage-key-audit.js).
 *
 * Coverage checked first, not duplicated blindly: A49
 * owns sinks/CSP, A90 the service-worker cache
 * lifecycle, A92 referenced assets, A110/A112 script
 * loading and JS syntax, and atomic-store's runtime
 * KNOWN_STORES governs backup/restore. None inventoried
 * which storage keys shipped code can create/read/
 * delete, pinned direct-write sites against the
 * governed atomic-store/CAS helpers, or failed closed
 * on a new storage surface/key in a module. A118 owns
 * that.
 *
 * Real tree (f4ff545; re-measured 2026-12-28 after
 * Step 2 final-verification fixes, CLR redundant
 * sentinel): 63 JS files (53 hand-written, 10 compiled),
 * 14 inline scripts, 28 modules with storage, local
 * sites 98, session 6, injected 95, cache 10,
 * IndexedDB/adjacent 0, enumeration 7 (atomic-store 4 +
 * learning 3, governed quarantine-key discovery, pinned
 * per module), distinct keys 37 local / 1 session / 2
 * cache / 1 compiled, 271 key references, 87 dynamic-key sites,
 * 21 direct-write sites; clean, legacy session key the
 * only known-legacy shape pin.
 *
 * Mutations run on temp fixture trees only; the real
 * site/ is never mutated. Findings must carry path +
 * rule + counts only — key names and stored values
 * never echoed.
 *
 * Limits: static only; no browser runs and no storage
 * is read, runtime storage behaviour is unproven.
 * Same-model tests are not independent verification.
 * Rating stays 3.8/5. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const { audit } = require(path.join(ROOT, "tools/release-audit.js"));
const storage = require(
  path.join(ROOT, "tools/storage-key-audit.js"));

const CONSOLE_EXACT =
  "\"use strict\";\n" +
  "var HISTORY_KEY = \"oddity-console-scanner-history-v1\";\n" +
  "var VAULT_KEY = \"oddity-intelligence-vault-v1\";\n" +
  "localStorage.getItem(HISTORY_KEY);\n" +
  "localStorage.setItem(HISTORY_KEY, \"x\");\n" +
  "localStorage.removeItem(HISTORY_KEY);\n" +
  "localStorage.getItem(VAULT_KEY);\n" +
  "localStorage.setItem(VAULT_KEY, \"y\");\n" +
  "window.ApexACI.createStore(localStorage);\n";

function fixtureTree(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a118-"));
  const all = {
    "site/app.js": "\"use strict\";\nvar x = 1;\n",
    ...files,
  };
  for (const [rel, content] of Object.entries(all)) {
    if (content === null) continue;
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return dir;
}
function auditFixture(files) {
  const dir = fixtureTree(files);
  try { return storage.auditTree(dir); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const details = (result) =>
  result.findings.map((f) => f.path + " " + f.detail);
function expectRule(result, rule, count = 1, atPath) {
  assert.equal(result.ok, false,
    "expected failure for " + rule);
  assert.ok(details(result).some((d) =>
    d.includes("storage-key/" + rule + ": " + count +
      " occurrence(s)") &&
    (atPath === undefined || d.startsWith(atPath + " "))),
    rule + ":" + count + " in " +
    JSON.stringify(details(result)));
}
function expectNoRule(result, rule) {
  assert.ok(!details(result).some((d) =>
    d.includes("storage-key/" + rule + ":")),
    "unexpected " + rule + " in " +
    JSON.stringify(details(result)));
}
function expectClean(result) {
  assert.deepEqual(result.findings, [],
    "expected clean: " + JSON.stringify(details(result)));
  assert.equal(result.ok, true);
}

test("A118 real tree: storage surface pinned, clean", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.storageJsFiles, 63);
  assert.equal(s.storageHandWrittenFiles, 53);
  assert.equal(s.storageCompiledFiles, 10);
  assert.equal(s.storageInlineScripts, 14);
  assert.equal(s.storageModulesWithStorage, 28);
  assert.equal(s.storageLocalSites, 112);
  assert.equal(s.storageLocalGet, 49);
  assert.equal(s.storageLocalSet, 15);
  assert.equal(s.storageLocalRemove, 4);
  assert.equal(s.storageLocalRef, 38);
  assert.equal(s.storageSessionSites, 6);
  assert.equal(s.storageSessionGet, 2);
  assert.equal(s.storageSessionSet, 2);
  assert.equal(s.storageSessionRemove, 0);
  assert.equal(s.storageSessionRef, 2);
  assert.equal(s.storageInjectedSites, 95);
  assert.equal(s.storageInjectedGet, 59);
  assert.equal(s.storageInjectedSet, 27);
  assert.equal(s.storageInjectedRemove, 5);
  assert.equal(s.storageCacheSites, 10);
  assert.equal(s.storageCacheOpen, 4);
  assert.equal(s.storageCacheDelete, 1);
  assert.equal(s.storageCacheKeys, 1);
  assert.equal(s.storageIndexedDbSites, 0);
  assert.equal(s.storageAdjacentSites, 0);
  assert.equal(s.storageEnumerationSites, 10); // atomic-store 4 + learning 3 + scanner-history quarantine 3
  assert.equal(s.storageObfuscatedSites, 0);
  assert.equal(s.storageDistinctLocalKeys, 37);
  assert.equal(s.storageDistinctSessionKeys, 1);
  assert.equal(s.storageDistinctCacheNames, 2);
  assert.equal(s.storageDistinctCompiledKeys, 1);
  assert.equal(s.storageKeyRefs, 281);
  assert.equal(s.storagePatternRefs, 26);
  assert.equal(s.storageDynamicSites, 90);
  assert.equal(s.storageDirectWriteSites, 21);
  assert.equal(s.storageInjectedWriteSites, 32);
  assert.equal(s.storageHelperCalls, 42);
  assert.equal(s.storageQuarantineRegexes, 20);
  assert.equal(s.storageKnownLegacy, 2);
  assert.equal(Object.keys(storage.PINNED_MODULES).length, 28);
  assert.equal(storage.COMPILED_BUNDLES.size, 10);
  assert.deepEqual([...storage.LEGACY_SHAPE_KEYS],
    ["apexvoidx-nb-tab"]);
  assert.deepEqual(storage.KNOWN_LEGACY, {});
  assert.equal(storage.RULES.length, 13);
  assert.equal(new Set(storage.RULES).size, 13);
  /* Pin totals reconcile with the measured summary:
   * shrinkage in the real tree fails here even though
   * the gate ceilings alone would pass it. */
  const pins = Object.values(storage.PINNED_MODULES);
  assert.equal(pins.reduce((a, p) => a + p.keyRefs, 0),
    s.storageKeyRefs);
});

test("A118 clean fixtures: pinned shapes stay clean", () => {
  expectClean(auditFixture({}));
  /* Exact pinned console surface/keys. */
  expectClean(auditFixture({
    "site/assets/console.js": CONSOLE_EXACT,
  }));
  /* Fixture stub below the ceilings at a pinned path
   * (earlier audits' synthetic trees rely on this). */
  expectClean(auditFixture({
    "site/assets/console.js": "\"use strict\";\n",
    "site/assets/aci.js": "\"use strict\";\n",
    "site/sw.js": "\"use strict\";\n",
  }));
  /* Injected store module with derivation pattern. */
  expectClean(auditFixture({
    "site/assets/ce-assessment-store.js":
      "var KEY = \"apexvoidx-ce-assessments-v1\";\n" +
      "function q(storage, raw) {\n" +
      "  var qk = KEY + \".corrupt\" +\n" +
      "    (n === 1 ? \"\" : \".\" + n);\n" +
      "  storage.getItem(qk);\n" +
      "  storage.setItem(qk, raw);\n" +
      "}\n",
  }));
  /* Pinned cache name + prefix in the service worker. */
  expectClean(auditFixture({
    "site/sw.js":
      "var CACHE_VERSION = \"step2-v6\";\n" +
      "var SHELL_CACHE = \"apexvoidx-shell-\" + CACHE_VERSION;\n" +
      "var CACHE_PREFIX = \"apexvoidx-\";\n" +
      "caches.open(SHELL_CACHE);\n" +
      "caches.keys();\n",
  }));
  /* Schema/kind/download literals are payload
   * identifiers, not storage keys. */
  expectClean(auditFixture({
    "site/app.js":
      "var SCHEMA = \"apexvoidx.core.v1\";\n" +
      "var STORE_KIND = \"apexvoidx-learning-experiment-store\";\n" +
      "var name = \"apexvoidx-unknowns-register.json\";\n",
  }));
  /* Legacy session key in its pinned module. */
  expectClean(auditFixture({
    "site/assets/native-browsing.js":
      "sessionStorage.getItem(\"apexvoidx-nb-tab\");\n" +
      "sessionStorage.setItem(\"apexvoidx-nb-tab\", \"t\");\n",
  }));
});

test("A118 key shape convention", () => {
  for (const ok of [
    "apexvoidx-ce-assessments-v1", "apexvoidx.aci.v1",
    "oddity-learning-v1", "avx-workspace-v1",
    "apexvoidx-native-browsing-v2",
    "apexvoidx-ce-assessments-v1.corrupt",
    "apexvoidx-ce-assessments-v1.corrupt.2",
    "apexvoidx-ce-assessments-v1.corrupt.100",
    "apexvoidx.aci.v1.corrupt-backup",
    "apexvoidx-clr-ledger-v1-quarantine",
    "oddity-learning-v1.quarantine.20261228034224",
    "oddity-learning-v1.quarantine.20261228034224.2",
    "apexvoidx-native-browsing-v2-lease",
    "apexvoidx-platform-v1.lease",
    "apexvoidx-shell-step2-v6", "apexvoidx-nb-tab",
  ]) assert.equal(storage.keyShapeOk(ok), true, ok);
  for (const bad of [
    "foo", "apexvoidx-new", "apexvoidx-new-v",
    "apexvoidx-new-v1.corrupt.1",
    "apexvoidx-new-v1.corrupt.101",
    "apexvoidx-new-v1.evil", "ApexVoidX-new-v1",
    "apexvoidx_new_v1", "-v1", "",
  ]) assert.equal(storage.keyShapeOk(bad), false, bad);
});

test("A118 unpinned key and shape violations", () => {
  const fresh = auditFixture({
    "site/assets/console.js": CONSOLE_EXACT +
      "localStorage.getItem(\"apexvoidx-new-store-v1\");\n",
  });
  expectRule(fresh, "unpinned-storage-key", 1,
    "site/assets/console.js");
  expectNoRule(fresh, "key-shape-violation");
  /* Another module's pinned key is unpinned here. */
  expectRule(auditFixture({
    "site/assets/console.js": CONSOLE_EXACT +
      "localStorage.getItem(\"apexvoidx.aci.v1\");\n",
  }), "unpinned-storage-key", 1, "site/assets/console.js");
  /* Shape-violating key: both rules, counts exact. */
  const shaped = auditFixture({
    "site/assets/console.js": CONSOLE_EXACT +
      "localStorage.getItem(\"scratch\");\n",
  });
  expectRule(shaped, "key-shape-violation", 1);
  expectRule(shaped, "unpinned-storage-key", 1);
  /* New key via binding + access. */
  expectRule(auditFixture({
    "site/app.js":
      "var NEW_KEY = \"apexvoidx-new-store-v1\";\n" +
      "localStorage.getItem(NEW_KEY);\n",
  }), "unpinned-storage-key", 2, "site/app.js");
  /* Findings never echo the key name or stored value. */
  const secret = auditFixture({
    "site/app.js":
      "localStorage.setItem(\"apexvoidx-secret-v1\", " +
      "\"stored-value-marker\");\n",
  });
  const text = JSON.stringify(secret.findings);
  assert.ok(!text.includes("apexvoidx-secret-v1"), text);
  assert.ok(!text.includes("stored-value-marker"), text);
});

test("A118 new surface, access growth, direct writes", () => {
  /* Storage in a module with no pinned surface. */
  expectRule(auditFixture({
    "site/app.js":
      "localStorage.getItem(\"apexvoidx.aci.v1\");\n",
  }), "new-storage-surface", 1, "site/app.js");
  /* New storage type in a pinned module. */
  expectRule(auditFixture({
    "site/assets/console.js": CONSOLE_EXACT +
      "sessionStorage.getItem(\"apexvoidx-nb-tab\");\n",
  }), "new-storage-surface", 1, "site/assets/console.js");
  expectRule(auditFixture({
    "site/assets/console.js": CONSOLE_EXACT +
      "caches.open(\"apexvoidx-shell-step2-v6\");\n",
  }), "new-storage-surface", 1, "site/assets/console.js");
  /* Read/reference growth beyond the pinned count,
   * isolated: key references stay at the pin. Console
   * pins local ref 2 (RSI Step 1); three bare refs of
   * the global exceed it by one. */
  const growth = auditFixture({
    "site/assets/console.js":
      "window.ApexACI.createStore(localStorage);\n" +
      "window.ApexACI.createStore(localStorage);\n" +
      "window.ApexACI.createStore(localStorage);\n",
  });
  expectRule(growth, "storage-access-growth", 1,
    "site/assets/console.js");
  expectNoRule(growth, "direct-write-unpinned");
  expectNoRule(growth, "key-reference-growth");
  /* Direct write beyond the pinned count (the
   * governed-helper bypass shape). */
  const write = auditFixture({
    "site/assets/console.js":
      "var HISTORY_KEY = " +
      "\"oddity-console-scanner-history-v1\";\n" +
      "localStorage.setItem(HISTORY_KEY, \"a\");\n" +
      "localStorage.setItem(HISTORY_KEY, \"b\");\n" +
      "localStorage.setItem(HISTORY_KEY, \"c\");\n" +
      "localStorage.setItem(HISTORY_KEY, \"d\");\n",
  });
  expectRule(write, "direct-write-unpinned", 1,
    "site/assets/console.js");
  /* Injected write growth in a store module. */
  expectRule(auditFixture({
    "site/assets/aci.js":
      "function f(storage, k, v) {\n" +
      "  storage.setItem(k, v);\n" +
      "  storage.setItem(k, v);\n" +
      "  storage.setItem(k, v);\n" +
      "}\n",
  }), "direct-write-unpinned", 1, "site/assets/aci.js");
  /* Inline script storage is a new surface on its page. */
  expectRule(auditFixture({
    "site/index.html":
      "<!DOCTYPE html><html><body><script>" +
      "localStorage.getItem(\"apexvoidx-new-store-v1\");" +
      "</script></body></html>\n",
  }), "new-storage-surface", 1, "site/index.html");
});

test("A118 dynamic keys and cache names", () => {
  /* Computed key in a module with no dynamic pin. */
  expectRule(auditFixture({
    "site/assets/console.js": CONSOLE_EXACT +
      "localStorage.getItem(computedKey);\n",
  }), "dynamic-key-unpinned", 1, "site/assets/console.js");
  /* Changed derivation suffix. */
  expectRule(auditFixture({
    "site/assets/ce-assessment-store.js":
      "var KEY = \"apexvoidx-ce-assessments-v1\";\n" +
      "var qk = KEY + \".evil\" + n;\n" +
      "storage.getItem(qk);\n",
  }), "dynamic-key-unpinned", 1,
    "site/assets/ce-assessment-store.js");
  /* Template-computed key. */
  expectRule(auditFixture({
    "site/app.js":
      "localStorage.getItem(`apexvoidx-x-${id}`);\n",
  }), "dynamic-key-unpinned", 1, "site/app.js");
  /* Unpinned cache name (version bump without pin). */
  const cache = auditFixture({
    "site/sw.js": "caches.open(\"apexvoidx-shell-a91-v1\");\n",
  });
  expectRule(cache, "unpinned-cache-name", 1, "site/sw.js");
  expectNoRule(cache, "key-shape-violation");
  expectRule(auditFixture({
    "site/sw.js": "caches.open(\"other-cache\");\n",
  }), "unpinned-cache-name", 1, "site/sw.js");
  /* Dynamic cache name beyond the pinned signature. */
  expectRule(auditFixture({
    "site/sw.js":
      "caches.open(name);\ncaches.delete(name);\n",
  }), "dynamic-key-unpinned", 1, "site/sw.js");
});

test("A118 indexeddb, adjacent, enumeration, obfuscated", () => {
  expectRule(auditFixture({
    "site/app.js":
      "indexedDB.open(\"apexvoidx-db-v1\", 1);\n",
  }), "indexeddb-surface", 1, "site/app.js");
  expectRule(auditFixture({
    "site/app.js":
      "window.indexedDB.deleteDatabase(\"apexvoidx-db-v1\");\n",
  }), "indexeddb-surface", 1, "site/app.js");
  const adjacent = auditFixture({
    "site/app.js":
      "document.cookie = \"x=1\";\n" +
      "navigator.storage.estimate();\n" +
      "cookieStore.get();\n",
  });
  expectRule(adjacent, "storage-adjacent-surface", 3,
    "site/app.js");
  expectRule(auditFixture({
    "site/assets/console.js": CONSOLE_EXACT +
      "localStorage.clear();\n",
  }), "storage-enumeration-unpinned", 1,
    "site/assets/console.js");
  expectRule(auditFixture({
    "site/assets/console.js": CONSOLE_EXACT +
      "var n = localStorage.length;\n" +
      "var k = localStorage.key(0);\n",
  }), "storage-enumeration-unpinned", 2,
    "site/assets/console.js");
  expectRule(auditFixture({
    "site/assets/console.js": CONSOLE_EXACT +
      "var v = localStorage[\"oddity-learning-v1\"];\n",
  }), "storage-enumeration-unpinned", 1,
    "site/assets/console.js");
  /* Pinned enumeration (RSI Step 1 governed discovery):
   * atomic-store pins 4, learning pins 3; one site beyond
   * either pin is a finding with count = excess only. */
  expectRule(auditFixture({
    "site/assets/atomic-store.js":
      "var a = localStorage.length;\n".repeat(5),
  }), "storage-enumeration-unpinned", 1,
    "site/assets/atomic-store.js");
  expectRule(auditFixture({
    "site/assets/learning.js":
      "var a = localStorage.length;\n".repeat(4),
  }), "storage-enumeration-unpinned", 1,
    "site/assets/learning.js");
  expectRule(auditFixture({
    "site/app.js":
      "window[\"localStorage\"].getItem(\"apexvoidx.aci.v1\");\n",
  }), "obfuscated-storage-access", 1, "site/app.js");
  expectRule(auditFixture({
    "site/app.js": "var g = \"sessionStorage\";\n",
  }), "obfuscated-storage-access", 1, "site/app.js");
});

test("A118 quarantine pattern drift and key-ref growth", () => {
  const real = fs.readFileSync(path.join(
    ROOT, "site/assets/atomic-store.js"), "utf8");
  const regexLines = real.split("\n")
    .filter((line) => line.includes(".corrupt(?:") ||
      line.includes("\\.quarantine\\.[0-9]"));
  assert.equal(regexLines.length, 10); // 9 .corrupt slot patterns (incl. dotted native-store, ACI, CLR ledger/pin) + learning timestamped quarantine
  const fixture = (lines) =>
    lines.map((line, i) =>
      "var RE" + i + " =\n" + line + "\n").join("");
  expectClean(auditFixture({
    "site/assets/atomic-store.js": fixture(regexLines),
  }));
  const widened = regexLines.slice();
  widened[0] = widened[0].replace("|100", "|101");
  expectRule(auditFixture({
    "site/assets/atomic-store.js": fixture(widened),
  }), "quarantine-pattern-drift", 1,
    "site/assets/atomic-store.js");
  /* Same regex appearing in an unpinned module. */
  expectRule(auditFixture({
    "site/app.js": fixture([regexLines[0]]),
  }), "quarantine-pattern-drift", 1, "site/app.js");

  /* Reference growth to an already-pinned key with
   * the surface unchanged. */
  const growth = auditFixture({
    "site/assets/console.js": CONSOLE_EXACT +
      "var extra = [\"oddity-console-scanner-history-v1\", " +
      "\"oddity-console-scanner-history-v1\"];\n",
  });
  expectRule(growth, "key-reference-growth", 2,
    "site/assets/console.js");
  expectNoRule(growth, "unpinned-storage-key");
});

test("A118 compiled bundles: count/pin only", () => {
  const bundle = "site/assets/index-sRGY22oi.js";
  /* Pinned compiled surface below ceiling stays clean,
   * shape convention does not apply. */
  expectClean(auditFixture({
    [bundle]:
      "sessionStorage.getItem(\"tsr-scroll-restoration-v1_3\");\n",
  }));
  const growth = auditFixture({
    [bundle]:
      "sessionStorage.getItem(\"tsr-scroll-restoration-v1_3\");\n" +
      "sessionStorage.getItem(\"tsr-scroll-restoration-v1_3\");\n",
  });
  expectRule(growth, "storage-access-growth", 1, bundle);
  const fresh = auditFixture({
    [bundle]: "sessionStorage.setItem(\"new-key\", \"1\");\n",
  });
  expectRule(fresh, "unpinned-storage-key", 1, bundle);
  expectNoRule(fresh, "key-shape-violation");
  /* A rebuilt bundle under a new hashed name is
   * hand-written until pinned: fail closed. */
  expectRule(auditFixture({
    "site/assets/index-AAAAAAAA.js":
      "sessionStorage.getItem(\"tsr-scroll-restoration-v1_3\");\n",
  }), "new-storage-surface", 1,
    "site/assets/index-AAAAAAAA.js");
});

test("A118 inventory and known-legacy contract", () => {
  const empty = auditFixture({ "site/app.js": null });
  assert.equal(empty.ok, false);
  assert.ok(details(empty).some((d) =>
    d.includes("storage-key/inventory:")), details(empty));

  storage.KNOWN_LEGACY["site/pinned.js"] =
    { "unpinned-storage-key": 2 };
  try {
    const exact = storage.applyKnownLegacy("site/pinned.js",
      [{ rule: "unpinned-storage-key", count: 2 }]);
    assert.deepEqual(exact.findings, []);
    assert.equal(exact.knownLegacy, 2);
    const shrunk = storage.applyKnownLegacy("site/pinned.js",
      [{ rule: "unpinned-storage-key", count: 1 }]);
    assert.equal(shrunk.findings.length, 1);
    assert.equal(shrunk.findings[0].pinned, 2);
    const fixed = storage.applyKnownLegacy("site/pinned.js", []);
    assert.equal(fixed.findings.length, 1);
    assert.equal(fixed.findings[0].count, 0);
  } finally {
    delete storage.KNOWN_LEGACY["site/pinned.js"];
  }
});

test("A118 standalone CLI", () => {
  const tool = path.join(ROOT, "tools/storage-key-audit.js");
  const ok = spawnSync(process.execPath, [tool],
    { encoding: "utf8" });
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /storage-key-audit: PASS/);
  assert.match(ok.stdout, /distinct keys: local 37/);
  const json = spawnSync(process.execPath, [tool, "--json"],
    { encoding: "utf8" });
  assert.equal(json.status, 0, json.stdout + json.stderr);
  assert.equal(JSON.parse(json.stdout).ok, true);
  const bad = spawnSync(process.execPath, [tool, "--nope"],
    { encoding: "utf8" });
  assert.equal(bad.status, 2);
  const dir = fixtureTree({
    "site/app.js":
      "localStorage.getItem(\"apexvoidx-new-store-v1\");\n",
  });
  try {
    const fail = spawnSync(process.execPath,
      [tool, "--root", dir], { encoding: "utf8" });
    assert.equal(fail.status, 1, fail.stdout + fail.stderr);
    assert.match(fail.stdout, /storage-key-audit: FAIL/);
    assert.ok(!fail.stdout.includes("apexvoidx-new-store-v1"),
      fail.stdout);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
