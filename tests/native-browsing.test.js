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
// nb-v2 autonomous agent checks
assert.strictEqual(nb.VERSION, "nb-v2");
assert.strictEqual(nb.sha256("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
assert.strictEqual(nb.originAllowed("https://en.wikipedia.org/wiki/X"), true);
assert.strictEqual(nb.originAllowed("https://evil.example/x"), false);
let s2 = nb.createState(); s2.enabled = true;
let lease = nb.acquireLease(s2, "tab-a", 1000); assert.strictEqual(lease.ok, true);
assert.strictEqual(nb.acquireLease(s2, "tab-b", 2000).ok, false);
assert.strictEqual(nb.acquireLease(s2, "tab-b", 1000 + nb.POLICY.leaseTtlMs + 1).ok, true);
let task = nb.createTask(s2, "2026-12-22T00:00:00Z");
assert.ok(task.successCriteria.minNewEvidence > 0 && task.stopRules.maxActions > 0);
assert.strictEqual(nb.planNext(s2, task).action, "Search");
(async () => {
  let calls = 0;
  const fakeFetch = async (url) => { calls++;
    return { ok: true, status: 200, headers: { get: () => null },
      text: async () => JSON.stringify({ hits: [{ title: "Live " + calls, url: "https://example.com/" + calls }],
        results: [{ display_name: "Paper " + calls, id: "https://example.org/" + calls }],
        message: { items: [{ title: ["Work " + calls], URL: "https://example.net/" + calls }] },
        features: [{ properties: { title: "Quake " + calls, url: "https://example.gov/" + calls } }],
        query: { recentchanges: [{ title: "Page " + calls }] } }) }; };
  // dexscreener shape differs; array payload handled separately below
  const res = await nb.runTask(s2, fakeFetch, { nowIso: "2026-12-22T00:00:00Z" });
  assert.ok(res.added > 0, "autonomous task captured evidence");
  assert.strictEqual(nb.chainValid(s2.ledger), true);
  const before = s2.ledger.length;
  s2.task = null;
  await nb.runTask(s2, fakeFetch, { nowIso: "2026-12-22T01:00:00Z" });
  assert.ok(s2.ledger.length >= before, "resume/idempotent capture never corrupts chain");
  assert.strictEqual(nb.chainValid(s2.ledger), true);
  await assert.rejects(() => nb.fetchPolicy("https://evil.example/x", fakeFetch), /not allowlisted/);
  console.log("native-browsing nb-v2 autonomous tests PASS, evidence=" + s2.ledger.length);
})().catch(e => { console.error(e); process.exit(1); });
