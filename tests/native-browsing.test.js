const test = require("node:test");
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
// nb-v4 autonomous agent checks
assert.strictEqual(nb.VERSION, "nb-v4");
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
  console.log("native-browsing nb-v4 autonomous tests PASS, evidence=" + s2.ledger.length);
})().catch(e => { console.error(e); process.exit(1); });

// nb-v4 hardening adversarial checks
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
  assert2.ok(e0.entryId && e0.extractorOutputHash);
  assert2.strictEqual(e0.policyDecisions.recorded, "adhoc-capture", "exported capture forced adhoc");
  assert2.strictEqual(e0.taskId, "adhoc");
  assert2.strictEqual(e0.extractorCompleteness.evidenceFieldsExpectedCount, 4);
  for (const field of ["policyDecisions", "extractorOutputHash", "prevSeq", "canonicalCodecVersion", "effectiveUrl"]) {
    const copy = JSON.parse(JSON.stringify(s3.ledger));
    copy[0][field] = typeof copy[0][field] === "number" ? 99 : "tampered";
    assert2.strictEqual(nb.chainValid(copy), false, "tamper " + field);
  }
  // URL normalization identical for dedupe/allowlist/ledger
  assert2.strictEqual(nb.normalizeUrl("https://EN.wikipedia.org:443/wiki/%7eA?b=2&a=1#x"),
    nb.allowlistDecision("https://en.wikipedia.org/wiki/~A?a=1&b=2").effectiveUrl);
  assert2.strictEqual(nb.allowlistDecision("https://en.wikipedia.org@evil.example/x").allowed, false);
  // migration v2 -> v4, future schema refused
  let legacy = nb.createState(); delete legacy.stateSchemaVersion; legacy.version = "nb-v2";
  nb.capture(legacy, [{ title: "L", url: "https://example.com/l", source: "hn", domain: "technology" }], "2026-12-22T00:00:00Z");
  legacy.ledger.forEach(e => { delete e.canonicalCodecVersion; delete e.canonicalizationRulesHash;
    delete e.prevSeq; delete e.prevEntryId; delete e.entryId; delete e.kind;
    e.hash = nb.sha256(nb.canonical(Object.fromEntries(Object.entries(e).filter(([k]) => k !== "hash")))); });
  const mig = nb.migrateState(legacy);
  assert2.strictEqual(mig.ok, true); assert2.strictEqual(mig.state.stateSchemaVersion, 4);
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
  console.log("native-browsing nb-v4 hardening tests PASS");
})().catch(e => { console.error(e); process.exit(1); });

// nb-v4 probabilistic outcomes: prediction before attempt, resolution, Brier
(async () => {
  const assert3 = assert;
  const okFetch3 = async (url) => ({ ok: true, status: 200,
    headers: { get: h => h === "content-type" ? "application/json" : null },
    text: async () => JSON.stringify({
      hits: [{ title: "H" + url, url: "https://example.com/h" + Math.random() }],
      results: [{ display_name: "P" + url, id: "https://example.org/p" + Math.random() }],
      message: { items: [{ title: ["W" + url], URL: "https://example.net/w" + Math.random() }] },
      features: [{ properties: { title: "Q" + url, url: "https://example.gov/q" + Math.random() } }],
      query: { recentchanges: [{ title: "Page" + Math.random() }] } }) });
  // priors: fresh state predicts 0.5 success, 0.5 hit probs, wide CI
  let sp = nb.createState(); sp.enabled = true;
  let tp = nb.createTask(sp, "2026-12-22T02:00:00Z");
  const pred0 = nb.predictOutcomes(sp, tp);
  assert3.strictEqual(pred0.successProb, 0.5);
  assert3.strictEqual(pred0.priorResolvedTasks, 0);
  assert3.ok(pred0.successPosterior.ci90[1] - pred0.successPosterior.ci90[0] > 0.5, "prior uncertainty wide");
  assert3.strictEqual(Object.keys(pred0.sourceHitProbs).length, 6);
  assert3.ok(Object.keys(pred0.domainHitProbs).length >= 5);
  assert3.strictEqual(pred0.cohortBrier, "separate-untouched");
  // deterministic: same inputs, same prediction incl inputsHash
  assert3.deepStrictEqual(nb.predictOutcomes(sp, tp), pred0);
  // runTask records prediction BEFORE first fetch, resolves at finalization
  const order = [];
  const fetchSpy = async (url) => {
    order.push(sp.ledger.some(e => e.kind === "task-prediction") ? "pred-before-fetch" : "FETCH-FIRST");
    return okFetch3(url); };
  const rp = await nb.runTask(sp, fetchSpy, { nowIso: "2026-12-22T02:00:00Z", persist: () => {} });
  assert3.ok(order.length && order.every(x => x === "pred-before-fetch"), "prediction hashed before attempt");
  const predEntry = sp.ledger.find(e => e.kind === "task-prediction");
  const summ = sp.ledger[sp.ledger.length - 1];
  assert3.strictEqual(summ.kind, "task-summary");
  assert3.ok(predEntry.seq < summ.seq);
  const po = summ.probabilisticOutcome;
  assert3.ok(po, "outcome resolved at finalization");
  assert3.strictEqual(po.predictionHash, predEntry.hash);
  assert3.strictEqual(po.successProb, predEntry.probabilisticPrediction.successProb);
  assert3.ok(po.successOutcome === 0 || po.successOutcome === 1);
  assert3.strictEqual(po.successBrier, Math.round(Math.pow(po.successProb - po.successOutcome, 2) * 1e6) / 1e6);
  assert3.ok(po.successLogLoss > 0);
  assert3.ok(po.sourceResolutions.length >= 1 && po.domainResolutions.length >= 1);
  assert3.ok(po.sourceResolutions.every(r => r.prob > 0 && r.prob < 1 && (r.outcome === 0 || r.outcome === 1)));
  assert3.strictEqual(po.calibration.resolvedTasks, 1);
  assert3.strictEqual(po.calibration.success.n, 1);
  assert3.strictEqual(po.calibration.success.buckets.reduce((a, b) => a + b.n, 0), 1);
  assert3.strictEqual(nb.chainValid(sp.ledger), true);
  // second task: posterior updated from resolved history, not prior-only
  sp.task = null;
  await nb.runTask(sp, okFetch3, { nowIso: "2026-12-22T03:00:00Z", persist: () => {} });
  const pred2 = sp.ledger.filter(e => e.kind === "task-prediction").slice(-1)[0];
  assert3.strictEqual(pred2.probabilisticPrediction.priorResolvedTasks, 1);
  assert3.strictEqual(nb.chainValid(sp.ledger), true);
  const cal = nb.calibrationSummary(sp.ledger);
  assert3.strictEqual(cal.resolvedTasks, 2);
  assert3.ok(cal.success.brier >= 0 && cal.success.brier <= 1);
  assert3.ok(cal.overall.n > cal.success.n);
  // tamper: prediction prob, outcome, brier, calibration all break chain
  for (const mutate of [
    l => { l.find(e => e.kind === "task-prediction").probabilisticPrediction.successProb = 0.99; },
    l => { l.find(e => e.kind === "task-prediction").probabilisticPrediction.sourceHitProbs.hn.prob = 0.01; },
    l => { const s2 = l.filter(e => e.kind === "task-summary").slice(-1)[0]; s2.probabilisticOutcome.successOutcome = 1 - s2.probabilisticOutcome.successOutcome; },
    l => { const s2 = l.filter(e => e.kind === "task-summary").slice(-1)[0]; s2.probabilisticOutcome.successBrier = 0; },
    l => { const s2 = l.filter(e => e.kind === "task-summary").slice(-1)[0]; s2.probabilisticOutcome.calibration.success.brier = 0; },
    l => { const s2 = l.filter(e => e.kind === "task-summary").slice(-1)[0]; s2.probabilisticOutcome = null; }
  ]) {
    const copy = JSON.parse(JSON.stringify(sp.ledger)); mutate(copy);
    assert3.strictEqual(nb.chainValid(copy), false, "probabilistic tamper detected");
  }
  // failing task resolves outcome 0 with honest Brier
  let sf = nb.createState(); sf.enabled = true;
  const failFetch = async () => ({ ok: false, status: 400,
    headers: { get: () => null }, text: async () => "" }); // client-error: non-retryable
  await nb.runTask(sf, failFetch, { nowIso: "2026-12-22T04:00:00Z", persist: () => {} });
  const sfSumm = sf.ledger[sf.ledger.length - 1];
  assert3.strictEqual(sfSumm.kind, "task-summary");
  assert3.strictEqual(sfSumm.probabilisticOutcome.successOutcome, 0);
  assert3.strictEqual(sfSumm.probabilisticOutcome.successProb, 0.5);
  assert3.strictEqual(sfSumm.probabilisticOutcome.successBrier, 0.25);
  assert3.strictEqual(nb.chainValid(sf.ledger), true);
  // legacy resumed task already attempted: no backdated prediction
  let sl = nb.createState(); sl.enabled = true;
  sl.task = nb.createTask(sl, "2026-12-22T05:00:00Z");
  sl.task.actionsRun = 3; sl.task.triedSources.hn = 1; sl.task.sourceAttempts.hn = 1;
  await nb.runTask(sl, okFetch3, { persist: () => {} });
  assert3.strictEqual(sl.ledger.some(e => e.kind === "task-prediction" && e.taskId === sl.task.taskId), false);
  const slSumm = sl.ledger.filter(e => e.kind === "task-summary").slice(-1)[0];
  assert3.strictEqual(slSumm.probabilisticOutcome, null);
  assert3.ok(/not fabricated/.test(slSumm.probabilisticOutcomeReason));
  assert3.strictEqual(nb.chainValid(sl.ledger), true);
  // prediction persistence failure refuses browsing, no fetch
  let sPersist = nb.createState(); sPersist.enabled = true;
  let fetched = false;
  const rPersist = await nb.runTask(sPersist, async () => { fetched = true; return okFetch3("x"); },
    { persist: () => false });
  assert3.strictEqual(rPersist.ok, false);
  assert3.strictEqual(fetched, false);
  assert3.strictEqual(sPersist.ledger.length, 0);
  // recordPrediction idempotent
  let si = nb.createState(); si.enabled = true;
  let ti = nb.createTask(si, "2026-12-22T06:00:00Z");
  assert3.strictEqual(nb.recordPrediction(si, ti, {}).added, 1);
  assert3.strictEqual(nb.recordPrediction(si, ti, {}).added, 0);
  assert3.strictEqual(si.ledger.length, 1);
  assert3.strictEqual(nb.chainValid(si.ledger), true);
  console.log("native-browsing nb-v4 probabilistic tests PASS");
})().catch(e => { console.error(e); process.exit(1); });

// nb-v4 probabilistic adversarial regressions (verifier round 1)
(async () => {
  const assert4 = assert;
  const fetch4 = async (url) => ({ ok: true, status: 200,
    headers: { get: h => h === "content-type" ? "application/json" : null },
    text: async () => JSON.stringify({
      hits: [{ title: "H" + url, url: "https://example.com/h" + Math.random() }],
      results: [{ display_name: "P" + url, id: "https://example.org/p" + Math.random() }],
      message: { items: [{ title: ["W" + url], URL: "https://example.net/w" + Math.random() }] },
      features: [{ properties: { title: "Q" + url, url: "https://example.gov/q" + Math.random() } }],
      query: { recentchanges: [{ title: "Page" + Math.random() }] } }) });
  const rehash = (l) => { let prev = "genesis", prevId = "genesis";
    l.forEach((e, i) => { e.seq = i; e.prev = prev; e.prevSeq = i - 1; e.prevEntryId = prevId;
      e.hash = nb.sha256(nb.canonical(Object.fromEntries(Object.entries(e).filter(([k]) => k !== "hash"))));
      prev = e.hash; prevId = e.entryId; }); return l; };
  let s = nb.createState(); s.enabled = true;
  await nb.runTask(s, fetch4, { nowIso: "2026-12-22T07:00:00Z", persist: () => {} });
  assert4.strictEqual(nb.chainValid(s.ledger), true);
  assert4.ok(s.ledger.some(e => e.kind === "task-attempt"), "attempt entries hashed");
  // outcome flip with full rehash: derived truth rejects
  let copy = rehash(JSON.parse(JSON.stringify(s.ledger)));
  let summ = copy[copy.length - 1];
  summ.taskSummary.newEvidence = 0; summ.taskSummary.domainsHit = [];
  rehash(copy);
  assert4.strictEqual(nb.chainValid(copy), false, "summary flip + rehash rejected");
  // provenance evasion: po=null with prediction present rejected
  copy = JSON.parse(JSON.stringify(s.ledger));
  summ = copy[copy.length - 1];
  summ.probabilisticOutcome = null; summ.provenance = "native-browsing:nb-v3";
  summ.probabilisticOutcomeReason = "legacy";
  rehash(copy);
  assert4.strictEqual(nb.chainValid(copy), false, "provenance evasion rejected");
  // duplicate summary double-count rejected
  copy = JSON.parse(JSON.stringify(s.ledger));
  const dup = JSON.parse(JSON.stringify(copy[copy.length - 1]));
  dup.idempotencyKey = nb.sha256("dup-summary"); dup.entryId = "e-" + dup.idempotencyKey.slice(0, 16);
  copy.push(dup); rehash(copy);
  assert4.strictEqual(nb.chainValid(copy), false, "duplicate resolution rejected");
  // backdated prediction refused by recordPrediction and chainValid
  let sb = nb.createState(); sb.enabled = true;
  let tb = nb.createTask(sb, "2026-12-22T08:00:00Z");
  nb.capture(sb, [{ title: "pre", url: "https://example.com/pre", source: "hn", domain: "technology" }],
    "2026-12-22T08:00:00Z", { taskId: tb.taskId });
  tb.actionsRun = 3;
  assert4.strictEqual(nb.recordPrediction(sb, tb, {}).ok, false, "backdated prediction refused");
  // adhoc capture / sourceHits cannot spoof a hit
  let ss = nb.createState(); ss.enabled = true;
  let ts = nb.createTask(ss, "2026-12-22T09:00:00Z"); ss.task = ts;
  nb.recordPrediction(ss, ts, {});
  nb.capture(ss, [{ title: "spoof", url: "https://example.com/spoof", source: "hn", domain: "technology" }],
    "2026-12-22T09:01:00Z", { taskId: ts.taskId });
  ts.sourceHits = { hn: 1 }; ts.newEvidence = 99; ts.domainsHit = { technology: 1, earth: 1 };
  ts.status = "succeeded";
  nb.finalizeTask(ss, ts, {});
  const ssSumm = ss.ledger[ss.ledger.length - 1];
  assert4.strictEqual(ssSumm.probabilisticOutcome.successOutcome, 0, "spoofed counters ignored");
  assert4.strictEqual(ssSumm.probabilisticOutcome.attemptedSources.length, 0);
  assert4.strictEqual(ssSumm.taskSummary.newEvidence, 0);
  assert4.strictEqual(nb.chainValid(ss.ledger), true);
  // inherited retry attempts do not enter new task resolution
  let si2 = nb.createState(); si2.enabled = true;
  si2.task = nb.createTask(si2, "2026-12-22T10:00:00Z");
  si2.task.status = "stopped"; si2.task.finalized = true;
  si2.task.retryQueue = [{ source: "usgs", attempt: 1, failureClass: "network", notBeforeMs: Date.now() - 1 }];
  si2.task.sourceAttempts = { hn: 1, usgs: 1 }; si2.task.triedSources = { hn: 1, usgs: 1 };
  const ri = await nb.runTask(si2, fetch4, { nowIso: "2026-12-22T10:05:00Z", persist: () => {} });
  const iSumm = si2.ledger.filter(e => e.kind === "task-summary").slice(-1)[0];
  assert4.ok(iSumm.probabilisticOutcome, "new task resolved");
  assert4.deepStrictEqual(iSumm.probabilisticOutcome.attemptedSources,
    nb.deriveTaskLedger(si2, iSumm.taskId).attemptedSources);
  assert4.strictEqual(nb.chainValid(si2.ledger), true);
  console.log("native-browsing nb-v4 probabilistic adversarial tests PASS");
})().catch(e => { console.error(e); process.exit(1); });
// System status wiring: Last autonomous run from native ledger finalization
(() => {
  const fs = require("fs"), path = require("path");
  const intel = fs.readFileSync(path.join(__dirname, "../site/assets/intelligence.js"), "utf8");
  assert.ok(intel.includes("nativeBrowsingStatus"), "native status helper present");
  assert.ok(intel.includes('e.kind === "task-summary"'), "last run from finalization entry");
  assert.ok(intel.includes("chainValid(nbState.ledger)"), "chain verified before trusting last run");
  assert.ok(intel.includes("lastAutonomousRunAt: lastAutonomous"), "status uses max(ACI, native)");
  assert.ok(intel.includes("apexvoidx-native-browsing-finalized"), "live refresh on finalization");
  const nbSrc = fs.readFileSync(path.join(__dirname, "../site/assets/native-browsing.js"), "utf8");
  assert.ok(nbSrc.includes("apexvoidx-native-browsing-finalized"), "native browsing dispatches finalization event");
  console.log("native-browsing system-status wiring tests PASS");
})();
// Owner instruction button + ApexVoidX auto-initiate setting
(() => {
  const fs = require("fs"), path = require("path");
  const html = fs.readFileSync(path.join(__dirname, "../site/intelligence/index.html"), "utf8");
  assert.ok(html.includes('id="nb-session-toggle"'), "single session toggle button");
  assert.ok(html.includes("Establish Browsing Session"));
  assert.ok(!html.includes('id="nb-establish"') && !html.includes('id="nb-end"'), "no separate establish/end buttons");
  assert.strictEqual((html.match(/class="nb-session-toggle"/g) || []).length, 1, "exactly one toggle");
  assert.ok(html.includes('id="nb-auto-initiate"'), "auto-initiate owner setting");
  assert.ok(html.includes("AgentTJ does not initiate"));
  const src = fs.readFileSync(path.join(__dirname, "../site/assets/native-browsing.js"), "utf8");
  assert.ok(src.includes('start("ApexVoidX (auto-initiate owner setting)")'), "ApexVoidX initiates itself on load");
  assert.ok(src.includes("state.autoInitiate && !state.refused"));
  assert.strictEqual(nb.createState().autoInitiate, false, "auto-initiate off by default");
  const migAuto = nb.migrateState(Object.assign(nb.createState(),
    { stateSchemaVersion: 3, enabled: true, autoInitiate: true }));
  assert.strictEqual(migAuto.ok, true);
  assert.strictEqual(migAuto.state.autoInitiate, false, "schema upgrade requires fresh owner setting");
  assert.strictEqual(migAuto.state.enabled, false);
  console.log("native-browsing auto-initiate tests PASS");
})();
// Verifier round 2 regressions: fetch-bound qualifying evidence, fixed criteria
(async () => {
  const assert5 = assert;
  let s = nb.createState(); s.enabled = true;
  const emptyFetch = async (url) => ({ ok: true, status: 200,
    headers: { get: h => h === "content-type" ? "application/json" : null },
    text: async () => {
      nb.capture(s, [{ title: "spoof", url: "https://example.com/spoof" + Math.random(),
        source: "hn", domain: "technology", extractor: "unknown" }],
        new Date().toISOString(), { taskId: s.task.taskId });
      return JSON.stringify({ hits: [], results: [], message: { items: [] },
        features: [], query: { recentchanges: [] } }); } });
  await nb.runTask(s, emptyFetch, { nowIso: "2026-12-22T11:00:00Z", persist: () => {} });
  const summ = s.ledger.filter(e => e.kind === "task-summary").slice(-1)[0];
  assert5.ok(summ, "task finalized");
  assert5.strictEqual(summ.probabilisticOutcome.successOutcome, 0, "adhoc spoof does not flip success");
  assert5.strictEqual(summ.taskSummary.newEvidence, 0);
  assert5.strictEqual(nb.chainValid(s.ledger), true);
  // forged fetch-policy record (wrong origin/extractor) invalidates chain
  let sf5 = nb.createState(); sf5.enabled = true;
  let tf5 = nb.createTask(sf5, "2026-12-22T11:30:00Z"); sf5.task = tf5;
  nb.recordPrediction(sf5, tf5, {});
  nb.capture(sf5, [{ title: "spoof", url: "https://example.com/spoof2",
    source: "hn", domain: "technology", extractor: "unknown" }],
    "2026-12-22T11:31:00Z", { taskId: tf5.taskId,
      effectiveUrl: "https://example.com/spoof2",
      policyDecisions: { allowlist: { allowed: true, matchedPattern: "https://en.wikipedia.org" } } });
  assert5.strictEqual(sf5.ledger[sf5.ledger.length - 1].taskId, "adhoc", "exported capture cannot claim a task");
  assert5.strictEqual(nb.chainValid(sf5.ledger), true, "adhoc-forced capture never poisons chain");
  const src5 = require("fs").readFileSync(require("path").join(__dirname, "../site/assets/native-browsing.js"), "utf8");
  assert5.ok(src5.includes("pp.successCriteria.minNewEvidence !== 5"), "chainValid enforces fixed criteria");
  assert5.ok(src5.includes("var autoElStop"), "stop clears auto-initiate");
  console.log("native-browsing verifier-round2 regression tests PASS");
})().catch(e => { console.error(e); process.exit(1); });
// Redirect-follow to another allowlisted origin must not poison chain
(async () => {
  const assert6 = assert;
  let s = nb.createState(); s.enabled = true;
  const redirFetch = async (url) => ({ ok: true, status: 200,
    url: url.includes("hn.algolia") ? "https://en.wikipedia.org/wiki/X" : url,
    headers: { get: h => h === "content-type" ? "application/json" : null },
    text: async () => JSON.stringify({
      hits: [{ title: "H", url: "https://example.com/h" + Math.random() }],
      results: [{ display_name: "P", id: "https://example.org/p" + Math.random() }],
      message: { items: [{ title: ["W"], URL: "https://example.net/w" + Math.random() }] },
      features: [{ properties: { title: "Q", url: "https://example.gov/q" + Math.random() } }],
      query: { recentchanges: [{ title: "Page" + Math.random() }] } }) });
  await nb.runTask(s, redirFetch, { nowIso: "2026-12-22T12:00:00Z", persist: () => {} });
  assert6.strictEqual(nb.chainValid(s.ledger), true, "redirect-follow does not poison chain");
  const html6 = require("fs").readFileSync(require("path").join(__dirname, "../site/intelligence/index.html"), "utf8");
  assert6.ok(!html6.includes('id="nb-start"') && !html6.includes('id="nb-stop"') && !html6.includes('id="nb-establish"') && !html6.includes('id="nb-end"'), "no duplicate session buttons");
  const src6 = require("fs").readFileSync(require("path").join(__dirname, "../site/assets/native-browsing.js"), "utf8");
  assert6.ok(src6.includes('active ? "End Session" : "Establish Browsing Session"'), "toggle label flips with session state");
  assert6.ok(!src6.includes('setAttribute("aria-pressed", active'), "changing action label has no pressed state");
  assert6.ok(src6.includes("pendingEstablish"), "rapid re-establish queues until settle");
  assert6.ok(src6.includes("queued establish cancelled by owner"), "queued establish cancellable");
  const css6 = require("fs").readFileSync(require("path").join(__dirname, "../site/assets/intelligence.css"), "utf8");
  assert6.ok(css6.includes("--nb-midnight: #05070d") && css6.includes("--nb-gold: #d4b06a") && css6.includes("--nb-pearl: #f7f2e7"), "midnight black gold pearl white palette");
  assert6.ok(css6.includes("preserve-3d") && css6.includes("0 7px 0"), "3D button depth");
  console.log("native-browsing redirect-follow regression tests PASS");
})().catch(e => { console.error(e); process.exit(1); });
// Auto-initiate toggle persists (override survives start reload)
(() => {
  const src7 = require("fs").readFileSync(require("path").join(__dirname, "../site/assets/native-browsing.js"), "utf8");
  assert.ok(src7.includes("autoInitiateOverride"), "explicit override into start");
  assert.ok(src7.includes('start("Owner button — ApexVoidX established session", true)'), "toggle passes override");
  assert.ok(src7.includes("persist owner setting before start reloads state"));
  console.log("native-browsing auto-initiate toggle tests PASS");
})();


test("Native Browsing pinned raw writes are covered by the centralized elected-writer fence", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const source = fs.readFileSync(path.join(__dirname,"../site/assets/native-browsing.js"),"utf8");
  const election = fs.readFileSync(path.join(__dirname,"../site/assets/single-writer-election.js"),"utf8");
  const html = fs.readFileSync(path.join(__dirname,"../site/intelligence/index.html"),"utf8");
  assert.match(source,/function save\(\)[\s\S]*?persistVerifiedState\(localStorage, KEY, state\)\.ok/,
    "Native Browsing state writes require exact read-back verification");
  assert.match(source,/function heartbeatTick\(\)[\s\S]*?persistVerifiedLeaseHeartbeat\(localStorage, LEASE_KEY/,
    "Native Browsing lease renewal requires exact read-back verification");
  assert.match(source,/paused fail-closed: lease heartbeat was not verified/,
    "heartbeat failure must stop the session visibly");
  assert.match(source,/function claimLease\(\)[\s\S]*?localStorage\.setItem\(LEASE_KEY/);
  assert.match(source,/function startHeartbeat\(\)[\s\S]*?heartbeatTick\(\)/,
    "the timer delegates to the verified heartbeat and surfaces failure");
  assert.match(election,/function installLocalStorageFence\(storage, StorageCtor, checker\)/);
  assert.match(election,/var methods = \["setItem", "removeItem", "clear"\]/);
  assert.match(election,/function assertCanMutate\(\)[\s\S]*?assertNoInterruptedRecoveryTransaction\(\)/);
  assert.ok(html.indexOf('src="../assets/single-writer-election.js"') <
    html.indexOf('src="../assets/intelligence-module-loader.js"'),
    "the fence is installed before lazy Experimental Native Browsing loads");
});


test("Native Browsing state writes require exact read-back", () => {
  const state = nb.createState();
  state.enabled = true;
  const data = new Map();
  const storage = {
    setItem(key, value) { data.set(key, String(value)); },
    getItem(key) { return data.has(key) ? data.get(key) : null; }
  };
  const saved = nb.persistVerifiedState(storage, "state", state);
  assert.strictEqual(saved.ok, true);
  assert.strictEqual(storage.getItem("state"), JSON.stringify(state));

  const silent = { setItem() {}, getItem() { return null; } };
  assert.strictEqual(nb.persistVerifiedState(silent, "state", state).ok, false);

  const throwing = {
    setItem() { throw new Error("quota"); },
    getItem() { return null; }
  };
  const refused = nb.persistVerifiedState(throwing, "state", state);
  assert.strictEqual(refused.ok, false);
  assert.match(refused.reason, /quota/);
});

test("Native Browsing lease heartbeat requires ownership, freshness, and exact read-back", () => {
  const key = "lease";
  const initial = {
    tabId:"tab-a", leaseOwnerInstanceId:"instance-a",
    heartbeatAt:100, expiresAt:2000, marker:"preserved"
  };
  const data = new Map([[key, JSON.stringify(initial)]]);
  let writes = 0;
  const storage = {
    getItem(name) { return data.has(name) ? data.get(name) : null; },
    setItem(name, value) { writes += 1; data.set(name, String(value)); }
  };
  const advanced = nb.persistVerifiedLeaseHeartbeat(
    storage, key, "instance-a", 1000, 5000);
  assert.strictEqual(advanced.ok, true);
  assert.strictEqual(advanced.lease.heartbeatAt, 1000);
  assert.strictEqual(advanced.lease.expiresAt, 6000);
  assert.strictEqual(advanced.lease.marker, "preserved");
  assert.strictEqual(writes, 1);

  writes = 0;
  const wrongOwner = nb.persistVerifiedLeaseHeartbeat(
    storage, key, "other-instance", 1100, 5000);
  assert.strictEqual(wrongOwner.ok, false);
  assert.match(wrongOwner.reason, /ownership lost/);
  assert.strictEqual(writes, 0);

  data.set(key, JSON.stringify({
    tabId:"tab-a", leaseOwnerInstanceId:"instance-a",
    heartbeatAt:100, expiresAt:1000
  }));
  const expired = nb.persistVerifiedLeaseHeartbeat(
    storage, key, "instance-a", 1000, 5000);
  assert.strictEqual(expired.ok, false);
  assert.match(expired.reason, /expired/);
  assert.strictEqual(writes, 0);

  const silent = {
    getItem() { return JSON.stringify(initial); },
    setItem() {}
  };
  const mismatch = nb.persistVerifiedLeaseHeartbeat(
    silent, key, "instance-a", 1000, 5000);
  assert.strictEqual(mismatch.ok, false);
  assert.match(mismatch.reason, /read-back mismatch/);

  const quota = {
    getItem() { return JSON.stringify(initial); },
    setItem() { throw new Error("quota"); }
  };
  const failed = nb.persistVerifiedLeaseHeartbeat(
    quota, key, "instance-a", 1000, 5000);
  assert.strictEqual(failed.ok, false);
  assert.match(failed.reason, /quota/);
});
