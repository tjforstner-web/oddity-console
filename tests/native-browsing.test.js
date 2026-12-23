const assert = require("assert");
const nb = require("../site/assets/native-browsing.js");
let s = nb.createState();
assert.strictEqual(s.enabled, false); assert.strictEqual(s.dailyMinutes, 60);
assert.strictEqual(nb.canBrowse(s, "native", "2026-12-22").ok, false);
s.enabled = true;
assert.strictEqual(nb.canBrowse(s, "private-offline", "2026-12-22").ok, false);
assert.strictEqual(nb.canBrowse(s, "native", "2026-12-22").ok, true);
let r = nb.capture(s, [
  { title: "A", url: "https://example.com/a", source: "hn", domain: "technology" },
  { title: "A dup", url: "https://example.com/a", source: "hn", domain: "technology" },
  { title: "bad", url: "javascript:alert(1)", source: "x", domain: "x" },
  { title: "B", url: "https://example.com/b", source: "usgs", domain: "earth" }
], "2026-12-22T00:00:00Z");
assert.deepStrictEqual([r.added, r.dupes, r.total], [2, 1, 2]);
assert.strictEqual(nb.chainValid(s.ledger), true);
s.ledger[0].title = "tampered";
assert.strictEqual(nb.chainValid(s.ledger), false);
assert.strictEqual(nb.capture(s, [{ title: "C", url: "https://example.com/c" }], "2026-12-22T01:00:00Z").ok, false);
assert.ok(nb.validateConfig(NaN, 5)); assert.ok(nb.validateConfig(60, Infinity)); assert.strictEqual(nb.validateConfig(60, 5), null);
assert.strictEqual(nb.extract("hn", "technology", { hits: [{ title: "T", url: "https://e.com" }] }).length, 1);
assert.deepStrictEqual(nb.effects, { score: "none", confidence: "none", publication: "none", promotion: "none" });
console.log("native-browsing tests PASS");
