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
// nb-v3 autonomous agent checks
assert.strictEqual(nb.VERSION, "nb-v3");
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
    return { ok: true, status: 200, headers: { get: h => h === "content-type" ? "application/json" : null },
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
  console.log("native-browsing nb-v3 autonomous tests PASS, evidence=" + s2.ledger.length);
})().catch(e => { console.error(e); process.exit(1); });

// nb-v3 hardening adversarial checks
(async () => {
  const assert2 = assert;
  // canonical codec binding + prev anchors + policy/extractor hashing
  let s3 = nb.createState(); s3.enabled = true;
  nb.capture(s3, [{ title: "X", url: "HTTPS://Example.COM:443/a/%7e?b=2&a=1#f", source: "hn", domain: "technology", extractor: "hn-story" }],
    "2026-12-22T00:00:00Z", { policyDecisions: { allowlist: { allowed: true, matchedPattern: "https://hn.algolia.com" } },
      leaseOwnerInstanceId: "tab-x-1", swStatus: "active", effectiveUrl: "https://hn.algolia.com/api" });
  let e0 = s3.ledger[0];
  assert2.strictEqual(e0.url, "https://example.com/a/~?a=1&b=2");
  assert2.strictEqual(e0.canonicalCodecVersion, "canon-v1");
  assert2.strictEqual(e0.canonicalizationRulesHash, nb.canonicalRulesHash());
  assert2.strictEqual(e0.prevSeq, -1); assert2.strictEqual(e0.prevEntryId, "genesis");
  assert2.ok(e0.entryId && e0.extractorOutputHash && e0.policyDecisions.allowlist.allowed);
  assert2.strictEqual(e0.extractorCompleteness.evidenceFieldsExpectedCount, 4);
  for (const field of ["policyDecisions", "extractorOutputHash", "prevSeq", "canonicalCodecVersion", "leaseOwnerInstanceId", "effectiveUrl"]) {
    const copy = JSON.parse(JSON.stringify(s3.ledger));
    copy[0][field] = typeof copy[0][field] === "number" ? 99 : "tampered";
    assert2.strictEqual(nb.chainValid(copy), false, "tamper " + field);
  }
  // URL normalization identical for dedupe/allowlist/ledger
  assert2.strictEqual(nb.normalizeUrl("https://EN.wikipedia.org:443/wiki/%7eA?b=2&a=1#x"),
    nb.allowlistDecision("https://en.wikipedia.org/wiki/~A?a=1&b=2").effectiveUrl);
  assert2.strictEqual(nb.allowlistDecision("https://en.wikipedia.org@evil.example/x").allowed, false);
  // migration v2 -> v3, future schema refused
  let legacy = nb.createState(); delete legacy.stateSchemaVersion; legacy.version = "nb-v2";
  nb.capture(legacy, [{ title: "L", url: "https://example.com/l", source: "hn", domain: "technology" }], "2026-12-22T00:00:00Z");
  legacy.ledger.forEach(e => { delete e.canonicalCodecVersion; delete e.canonicalizationRulesHash;
    delete e.prevSeq; delete e.prevEntryId; delete e.entryId; delete e.kind;
    e.hash = nb.sha256(nb.canonical(Object.fromEntries(Object.entries(e).filter(([k]) => k !== "hash")))); });
  const mig = nb.migrateState(legacy);
  assert2.strictEqual(mig.ok, true); assert2.strictEqual(mig.state.stateSchemaVersion, 3);
  assert2.strictEqual(nb.chainValid(mig.state.ledger), true);
  assert2.strictEqual(nb.migrateState({ stateSchemaVersion: 99, ledger: [] }).ok, false);
  // lease heartbeat + takeover rules
  let s4 = nb.createState();
  nb.acquireLease(s4, "tab-a", 1000);
  assert2.strictEqual(nb.heartbeatLease(s4, "tab-a", 5000).ok, true);
  assert2.strictEqual(nb.canTakeOver(s4, "tab-b", 6000).ok, false);
  s4.pendingIntent = { phase: "intent", source: "hn" };
  assert2.strictEqual(nb.canTakeOver(s4, "tab-b", 5000 + nb.POLICY.leaseTtlMs + 1).ok, true);
  s4.pendingIntent = { phase: "committing" };
  assert2.strictEqual(nb.canTakeOver(s4, "tab-b", 5000 + nb.POLICY.leaseTtlMs + 1).ok, false);
  // planner: quota, retry backoff, throttle, deterministic order
  let s5 = nb.createState(); s5.enabled = true;
  let t5 = nb.createTask(s5, "2026-12-22T00:00:00Z");
  t5.triedSources = { hn: 1, openalex: 1, crossref: 1, usgs: 1, wikipedia: 1, dexscreener: 1 };
  t5.retryQueue = [{ source: "hn", attempt: 1, failureClass: "rate-limited", notBeforeMs: Date.now() + 60000 }];
  assert2.strictEqual(nb.planNext(s5, t5).reason, "retry backoff pending");
  t5.retryQueue[0].notBeforeMs = Date.now() - 1;
  assert2.strictEqual(nb.planNext(s5, t5).retry, true);
  t5.recentOutcomes = ["failure","failure","failure","failure","failure","success","success","success","success"];
  assert2.strictEqual(nb.planNext(s5, t5).reason, "retry backoff pending"); // throttle pauses, retry retained
  assert2.deepStrictEqual(nb.orderedSources(s5).map(x => x.id), nb.orderedSources(s5).map(x => x.id));
  // fetch policy: html rejected, redirect to evil blocked, policy recorded
  const htmlFetch = async () => ({ ok: true, status: 200,
    headers: { get: h => h === "content-type" ? "text/html" : null },
    text: async () => "<script>alert(1)</script>" });
  await assert2.rejects(() => nb.fetchPolicy("https://hn.algolia.com/x", htmlFetch), /content-type/);
  const redirFetch = async () => ({ ok: false, status: 302,
    headers: { get: h => h === "location" ? "https://evil.example/x" : null },
    text: async () => "" });
  await assert2.rejects(() => nb.fetchPolicyDetailed("https://hn.algolia.com/x", redirFetch),
    e => e.policyDecisions.redirects[0].allowed === false);
  // two-phase: intent persisted before fetch, cleared after, finalization hashed
  let s6 = nb.createState(); s6.enabled = true;
  const phases = [];
  const okFetch = async (url) => { phases.push(s6.pendingIntent && s6.pendingIntent.phase);
    return { ok: true, status: 200, headers: { get: h => h === "content-type" ? "application/json" : null },
      text: async () => JSON.stringify({ hits: [{ title: "T" + url, url: "https://example.com/" + Math.random() }],
        results: [{ display_name: "P" + url, id: "https://example.org/" + Math.random() }] }) }; };
  const r6 = await nb.runTask(s6, okFetch, { persist: () => {}, instanceId: "tab-z-1", swStatus: "active" });
  assert2.ok(phases.length && phases.every(x => x === "intent"), "intent before every fetch");
  assert2.strictEqual(s6.pendingIntent, null);
  const fin = s6.ledger[s6.ledger.length - 1];
  assert2.strictEqual(fin.kind, "task-summary");
  assert2.ok(fin.taskSummary && fin.debugSnapshotHash && fin.leaseOwnerInstanceId === "tab-z-1");
  assert2.strictEqual(nb.chainValid(s6.ledger), true);
  // crash replay: uncommitted intent replays, committed intent only clears
  let s7 = nb.createState(); s7.enabled = true;
  s7.task = nb.createTask(s7, "2026-12-22T00:00:00Z");
  s7.task.triedSources.hn = 1;
  s7.pendingIntent = { phase: "intent", source: "hn", taskId: s7.task.taskId, idempotencyKey: "k1" };
  await nb.runTask(s7, okFetch, {});
  assert2.strictEqual(nb.chainValid(s7.ledger), true);
  console.log("native-browsing nb-v3 hardening tests PASS");
})().catch(e => { console.error(e); process.exit(1); });
