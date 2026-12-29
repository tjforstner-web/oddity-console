"use strict";
/* A90 service-worker cache-version bump + content pin.
   A87 changed six site/ files (aria-hidden brand marks on
   intelligence/domains/domains-crypto/research, updates.html
   h3->h2, css/styles.css .update-item h2) with no CACHE_VERSION
   bump. Of those, site/intelligence/index.html IS precached
   ("intelligence/"), so an offline fallback could serve the
   pre-A87 shell indefinitely and activate would never purge the
   a57-v1 caches; the other five are runtime-cached on visit, so
   they too could serve stale bytes offline under the old version.
   Fix: CACHE_VERSION a57-v1 -> rsi1-v1 -> rsi1-v2 -> rsi1-v3 (adversarial-review caps) -> step2-v1 (Step 2 Lesson Loop v1) -> step2-v2 (review-blocker fixes) -> step2-v3 (final-verification fixes) -> step2-v6 (P1/P2/P3 blocking-defect fixes) (activate purges every older
   apexvoidx-* cache; update lifecycle itself is A55-pinned).
   Regression pin: a SHA-256 manifest hash over every precached
   file's bytes, tied to the version string below. Any future edit
   to a precached site/ file (including the two precached data
   JSON files) fails this test until CACHE_VERSION is bumped AND
   this pin is updated in the same change — the two must move
   together, so a shell change can no longer ship under a stale
   cache version. Deterministic, no network. No deploy/publish,
   grader/scoring untouched, rating 3.8/5 frozen. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const root = path.join(__dirname, "..");
const site = path.join(root, "site");
const sw = fs.readFileSync(path.join(site, "sw.js"), "utf8");

/* The pin: version and precached-content hash move together. */
const PINNED_VERSION = "step2-v6";
const PINNED_PRECACHE_SHA256 =
  "c7851bd29b8d7b494de6c764e687ba495b0b766ea0ed9766b78e9b7acc755176";

function precacheEntries() {
  const core = sw.match(/var CORE_PAGES = \[([^\]]+)\];/)[1]
    .match(/"[^"]+"/g).map((s) => s.slice(1, -1));
  const rest = sw.match(/var PRECACHE = CORE_PAGES\.concat\(\[([\s\S]*?)\]\);/)[1]
    .match(/"[^"]+"/g).map((s) => s.slice(1, -1));
  return [...core, ...rest];
}

function precacheHash(entries, readFile) {
  const hash = crypto.createHash("sha256");
  for (const rel of [...entries].sort()) {
    const file = rel === "./" ? "index.html"
      : rel.endsWith("/") ? rel + "index.html" : rel;
    hash.update(rel + "\0");
    hash.update(readFile(file));
    hash.update("\0");
  }
  return hash.digest("hex");
}

test("A90 CACHE_VERSION is bumped to step2-v6 for the Step 2 P1/P2/P3 shell bytes", () => {
  assert.match(sw, /var CACHE_VERSION = "step2-v6";/,
    "A87 changed precached intelligence/ bytes; version must bump " +
    "so activate purges the a57-v1 shell/runtime caches");
  assert.ok(!sw.includes('"a57-v1"'), "no stale a57-v1 version string in sw.js");
  const entries = precacheEntries();
  assert.ok(entries.includes("intelligence/"),
    "the A87-changed intelligence page is precached (the stale-shell risk)");
});

test("A90 precached content hash matches the pinned cache version", () => {
  const entries = precacheEntries();
  assert.ok(entries.length >= 50,
    "anti-vacuity: precache entries parsed, actual " + entries.length);
  assert.equal(new Set(entries).size, entries.length, "no duplicate entries");
  const actual = precacheHash(entries,
    (file) => fs.readFileSync(path.join(site, file)));
  assert.equal(actual, PINNED_PRECACHE_SHA256,
    "precached site/ bytes changed under CACHE_VERSION " + PINNED_VERSION +
    ": bump CACHE_VERSION in site/sw.js and update PINNED_VERSION + " +
    "PINNED_PRECACHE_SHA256 in this test in the same change, so offline " +
    "fallback cannot serve a stale shell under an old cache version");
});

test("A90 content pin is sensitive: one flipped precached byte changes the hash", () => {
  const entries = precacheEntries();
  const mutated = precacheHash(entries, (file) => {
    const bytes = fs.readFileSync(path.join(site, file));
    if (file !== "intelligence/index.html") return bytes;
    const copy = Buffer.from(bytes);
    copy[0] = copy[0] ^ 0xff;
    return copy;
  });
  assert.notEqual(mutated, PINNED_PRECACHE_SHA256,
    "mutation self-check: pin actually covers precached bytes");
});
