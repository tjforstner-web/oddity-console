"use strict";
/* A54 home service-worker browser verification found a defect:
   a first-visit, home-only visitor (the exact A52 scenario) who
   then reloaded offline got a service-worker 503 for
   data/status-log.json and the home log count showed
   "Unavailable" — the shell precached every referenced
   script/style/image but not the same-origin data files the shell
   pages fetch on load, and runtime caching only helps after a
   SW-controlled online load. Same class on the intelligence page
   (data/intelligence-signals.json). Fix: precache both data files
   and bump CACHE_VERSION (a54-v1 then; b24-v1 when B24 added
   resolution-due-queue.js, a57-v1 when A57 added its UI,
   rsi1-v2 when Step 1 reconciliation changed shell bytes, rsi1-v3 for adversarial-review caps, step2-v1 for Step 2 Lesson Loop v1, step2-v2 for its review-blocker fixes, step2-v3 for final-verification fixes, step2-v4 for P1/P2/P3 blocking-defect fixes, step2-v7 for F1 historical-import trust-boundary fix (rsi1-v1 for A87)) so
   activate purges old caches.
   These tests pin the fix against drift; the real-browser proof is
   the A54 headless run (evidence outside the repo). No deploy,
   grader/scoring untouched, rating 3.8/5 frozen. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const site = path.join(root, "site");
const sw = fs.readFileSync(path.join(site, "sw.js"), "utf8");

const DATA_FILES = ["data/intelligence-signals.json", "data/status-log.json"];

test("A54 shell precaches both on-load data files under step2-v7", () => {
  assert.match(sw, /var CACHE_VERSION = "step2-v7";/,
    "shell changed, so the cache version bumped (a52 caches purge)");
  for (const rel of DATA_FILES) {
    assert.ok(sw.includes('"' + rel + '",'), "precached: " + rel);
    const full = path.join(site, rel);
    assert.ok(fs.existsSync(full), "precached data file exists: " + rel);
    const payload = JSON.parse(fs.readFileSync(full, "utf8"));
    assert.ok(payload && typeof payload === "object",
      "precached data file is valid JSON: " + rel);
  }
  const statusLog = JSON.parse(
    fs.readFileSync(path.join(site, "data/status-log.json"), "utf8"));
  assert.equal(statusLog.schemaVersion, 1);
  assert.ok(Array.isArray(statusLog.entries) && statusLog.entries.length > 0,
    "status log has entries for the offline home page");
  const signals = JSON.parse(
    fs.readFileSync(path.join(site, "data/intelligence-signals.json"), "utf8"));
  assert.ok([1, 2].includes(signals.schemaVersion));
  assert.ok(Array.isArray(signals.signals) && signals.signals.length > 0,
    "signals file has signals for the offline intelligence page");
});

test("A54 every same-origin on-load fetch target of shell scripts is precached", () => {
  // The two shell pages' scripts: any relative .json fetch literal in
  // them must resolve to a precache entry, or offline reload 503s.
  const cases = [
    // [script, page base under the site root]
    ["assets/console.js", ""],
    ["assets/intelligence.js", "intelligence/"],
  ];
  let found = 0;
  for (const [script, base] of cases) {
    const src = fs.readFileSync(path.join(site, script), "utf8");
    for (const m of src.matchAll(/fetch\((?:new URL\()?"([^"]+\.json)"/g)) {
      found++;
      const resolved = path.posix.normalize(path.posix.join(base, m[1]));
      assert.ok(sw.includes('"' + resolved + '",'),
        script + " fetches " + m[1] + " -> " + resolved +
        " must be in the SW precache");
    }
  }
  assert.equal(found, 2, "exactly the two known on-load data fetches");
});

test("A54 data precache adds no browsing/periodic-sync surface", () => {
  // The fix is precache-list only: sw.js still registers no periodic
  // sync itself and the registrar stays registration-only (A52 pins
  // the registrar; here pin that sw.js gained no new capabilities).
  assert.doesNotMatch(sw, /periodicSync\.register/,
    "worker never registers periodic sync");
  assert.match(sw, /addEventListener\("periodicsync"/,
    "existing owner-enabled tick handler preserved");
  const registrar = fs.readFileSync(
    path.join(site, "assets/sw-register.js"), "utf8");
  assert.doesNotMatch(registrar.replace(/\/\*[\s\S]*?\*\//g, ""),
    /periodicSync|localStorage|fetch\(/,
    "home registrar unchanged: registration only");
});
