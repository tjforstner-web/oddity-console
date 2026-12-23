"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const SITE = path.join(__dirname, "..", "site");
function publicJsonFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return publicJsonFiles(p);
    return e.name.endsWith(".json") ? [p] : [];
  });
}

test("fix 1: public signals JSON contains published records only", () => {
  const data = require("../site/data/intelligence-signals.json");
  assert.deepStrictEqual(data.signals.map((s) => s.id),
    ["sig-001", "sig-002", "sig-003"]);
  for (const s of data.signals) assert.strictEqual(s.published, true, s.id);
});

test("fix 2: no public JSON anywhere carries a draft marker", () => {
  const files = publicJsonFiles(SITE);
  assert.ok(files.length >= 3, "expected the known public JSON files");
  for (const f of files) {
    const text = fs.readFileSync(f, "utf8");
    assert.doesNotMatch(text, /"published"\s*:\s*false/, f);
    assert.doesNotMatch(text, /"status"\s*:\s*"Draft"/i, f);
    assert.doesNotMatch(text, /draft-awaiting/i, f);
    JSON.parse(text); // still valid JSON
  }
});

test("fix 3: status log holds public posts only, no draft fields", () => {
  const log = require("../site/data/status-log.json");
  assert.strictEqual(log.entries.length, 14);
  for (const e of log.entries) {
    assert.ok(!("published" in e) && !("draft" in e), e.id);
    assert.match(e.url, /^https:\/\/x\.com\//, e.id);
  }
});

test("fix 5: empty tabs show a clear message", () => {
  const js = fs.readFileSync(path.join(SITE, "assets/intelligence.js"), "utf8");
  assert.ok(js.includes('"No published signals in this category."'));
  assert.ok(js.includes('"No draft signals in this category."'));
});

test("fix 4: removed draft topics do not appear in public signals JSON", () => {
  const text = fs.readFileSync(
    path.join(SITE, "data/intelligence-signals.json"), "utf8");
  for (const topic of ["Urgent Bitcoin accumulation claim",
    "First exomoons spotted claim", "Still compiling",
    "Changes to launch status"]) {
    assert.ok(!text.includes(topic), topic);
  }
});
