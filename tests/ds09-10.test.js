/* DS-09/DS-10 regression tests (2026-12-17 integration).
   Grader NaN holes, learning import poisoning, intelligence import gate. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const store = new Map();
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const grader = require("../site/assets/grader.js");
const learning = require("../site/assets/learning.js");
const base = { claim: "x", subject: "news", source: "reporting", corroboration: 0, flags: [] };

test("DS-10 grader normal score unchanged", () => {
  assert.strictEqual(grader.grade(base).score, 52);
});
test("DS-10 prototype-chain source/subject rejected, no NaN", () => {
  assert.throws(() => grader.grade({ ...base, source: "toString" }));
  assert.throws(() => grader.grade({ ...base, subject: "constructor" }));
  assert.throws(() => grader.grade({ ...base, corroboration: 1.5 }));
  assert.throws(() => grader.grade({ ...base, corroboration: NaN }));
  assert.strictEqual(grader.grade({ ...base, flags: ["toString", "__proto__"] }).score, 52);
});
test("DS-10 poisoned learning adjustment rejected", () => {
  assert.throws(() => grader.grade(base, { points: 999, taught: [], resolved: 1 }));
  assert.throws(() => grader.grade(base, { points: 5, taught: "x", resolved: 1 }));
});
test("DS-09 learning import validation", () => {
  const good = { schemaVersion: 1,
    vault: [{ id: "a", claim: "x", score: 52,
              checks: [{"key": "base:product", "label": "Base rate for product claims", "points": 50, "base": true}, {"key": "source:reporting", "label": "Reputable reporting behind it", "points": 10}, {"key": "corr:0", "label": "No independent corroboration", "points": -8}],
              outcome: null, filedAt: "2026-12-17T00:00:00Z" }],
    learning: { weights: {}, resolved: 0, brierSum: 0, events: 0 } };
  assert.strictEqual(learning.importState(structuredClone(good)).added, 1);
  for (const mut of [
    (v) => { v.vault[0].id = "b1"; v.vault[0].checks = [null]; },
    (v) => { v.vault[0].id = "__proto__"; },
    (v) => { v.vault[0].id = "b2"; v.vault[0].outcome = "yes"; },
  ]) {
    const v = structuredClone(good); mut(v);
    assert.throws(() => learning.importState(v));
  }
  const poison = structuredClone(good);
  poison.vault[0].id = "b3";
  poison.learning = { weights: { "corr:0": 99 }, resolved: -1, brierSum: NaN };
  assert.strictEqual(learning.importState(poison).adoptedLearning, false);
  assert.ok(Number.isFinite(learning.calibration().brier ?? 0));
});
test("DS-09 intelligence import can never arrive published (source gate)", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "site/assets/intelligence.js"), "utf8");
  // OIC 2026-12-22: fail-closed explicit-true-only (was fail-open
  // `published !== false`); import still forces Draft.
  assert.match(src, /var published = !imported && signal\.published === true/);
  assert.doesNotMatch(src, /published !== false/);
  // AVX-M45: stronger merge — published ids skipped+counted, trusted
  // published records never persisted locally, duplicate ids rejected.
  assert.match(src, /mergeImportedSignals\(localSignals, publishedSignals, payload\.signals\)/);
  assert.match(src, /skippedPublished \+= 1/);
  assert.match(src, /duplicate signal id/);
});
test("DS-11 CSP meta on safe pages", () => {
  for (const f of ["404.html", "disclosure.html", "faq.html", "gallery.html",
                   "log.html", "projects.html", "story.html", "updates.html",
                   "research/index.html"]) {
    const html = fs.readFileSync(path.join(__dirname, "..", "site", f), "utf8");
    assert.match(html, /Content-Security-Policy" content="default-src 'self'/, f);
  }
});
test("DS-11 CSP meta site-wide: all 21 HTML pages, inline scripts hash-pinned", () => {
  // A28 added domains/index.html + domains/crypto/index.html (19 -> 21);
  // both carry CSP with script-src 'none' and no inline scripts.
  // Agent E 2026-12-17: the 7 SSR directory pages carry the same CSP pattern
  // adapted for their inline hydration scripts (sha256 hash-pin, never
  // unsafe-inline) and the Google Fonts origins they already load. This test
  // recomputes every inline-script hash so a site rebuild that changes an
  // inline script fails here instead of silently breaking under CSP.
  const crypto = require("node:crypto");
  const siteDir = path.join(__dirname, "..", "site");
  const pages = [];
  (function walk(dir, rel) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) walk(path.join(dir, e.name), rel + e.name + "/");
      else if (e.name.endsWith(".html")) pages.push(rel + e.name);
    }
  })(siteDir, "");
  assert.strictEqual(pages.length, 21, pages.join(","));
  for (const f of pages) {
    const html = fs.readFileSync(path.join(siteDir, f), "utf8");
    const csp = html.match(/Content-Security-Policy" content="([^"]+)"/);
    assert.ok(csp, f + " has CSP meta");
    assert.match(csp[1], /default-src 'self'/, f);
    assert.match(csp[1], /object-src 'none'/, f);
    assert.doesNotMatch(csp[1], /unsafe-inline|unsafe-eval/, f);
    for (const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
      const hash = "'sha256-" + crypto.createHash("sha256").update(m[1], "utf8").digest("base64") + "'";
      assert.ok(csp[1].includes(hash), f + " inline script hash-pinned " + hash);
    }
    if (html.includes("https://fonts.googleapis.com")) {
      assert.match(csp[1], /style-src[^;]*https:\/\/fonts\.googleapis\.com/, f);
      assert.match(csp[1], /font-src[^;]*https:\/\/fonts\.gstatic\.com/, f);
    }
  }
});
test("DS-09 regression: .map(normalizeSignal) must not pass index as imported flag", () => {
  // 2026-12-21: bare .map(normalizeSignal) passed the array index as
  // `imported`, forcing every record after the first to Draft on load,
  // local reload, and export. Only the import path may pass imported=true.
  const src = fs.readFileSync(path.join(__dirname, "..", "site/assets/intelligence.js"), "utf8");
  assert.doesNotMatch(src, /\.map\(normalizeSignal\)/);
  assert.match(src, /normalizeSignal\(raw, true\)/);
});
