"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const dq = require("../site/assets/resolution-due-queue.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/resolution-due-queue-b24.md"), "utf8");
const NOW = "2026-12-26T22:30:00Z";

function draft(over) {
  const passage = "Primary source states the measured value and reporting date";
  return Object.assign({
    id: "pred-b24-1",
    proposition: "Measured value exceeds 10 by the deadline date",
    resolutionTest: "Official dataset value exceeds 10; tie at exactly 10 counts false",
    sourceOfTruth: "Official dataset first release",
    deadline: "2027-03-01T00:00:00Z", timezone: "UTC",
    tieRule: "a tie is void and unscored",
    voidRule: "void only if dataset discontinued before deadline",
    subject: "science", probability: 0.7, comparatorProbability: 0.5,
    counterSearch: "Searched for contradicting primary measurements; none found",
    independenceRoots: ["official-dataset"], notAlreadyResolved: true,
    duplicateCheck: "passed",
    evidence: [{ passage, source: "Official dataset",
      url: "https://example.test/data", retrievedAt: "2026-12-26T12:00:00Z",
      locator: "table 1", passageSha256: ce.passageHash(passage) }],
  }, over || {});
}
function lockAll(drafts) {
  const recs = []; let prev = "GENESIS";
  for (const d of drafts) {
    const r = pl.lockPrediction(d, prev, { now: NOW });
    recs.push(r); prev = r.hash;
  }
  return recs;
}
function binary(r, outcome, resolvedAt) {
  return { outcome, executedCheck: true, recordHash: r.hash,
    resolvedAt: resolvedAt || "2027-03-02T00:00:00Z",
    checkSource: "Official dataset first release" };
}

test("B24 buckets: due/overdue/dueToday/upcoming/resolved/voided, deterministic, no mutation", () => {
  const recs = lockAll([
    draft({ id: "b24-overdue", proposition: "Alpha value exceeds 10 by deadline",
      deadline: "2027-01-10T00:00:00Z" }),
    draft({ id: "b24-duetoday", proposition: "Beta value exceeds 10 by deadline",
      deadline: "2027-02-01T12:00:00Z" }),
    draft({ id: "b24-upcoming", proposition: "Gamma value exceeds 10 by deadline",
      deadline: "2027-04-01T00:00:00Z" }),
    draft({ id: "b24-resolved", proposition: "Delta value exceeds 10 by deadline",
      deadline: "2027-01-15T00:00:00Z" }),
    draft({ id: "b24-voided", proposition: "Epsilon value exceeds 10 by deadline",
      deadline: "2027-01-20T00:00:00Z" }),
  ]);
  const res = {
    "b24-resolved": binary(recs[3], 1, "2027-01-16T00:00:00Z"),
    "b24-voided": { outcome: "void", executedCheck: true,
      recordHash: recs[4].hash, resolvedAt: "2027-01-21T00:00:00Z",
      checkSource: "Official dataset discontinuation notice",
      ruleCitation: recs[4].voidRule,
      ruleConditionEvidence: "Dataset discontinued on 2027-01-19 per official notice" },
  };
  const before = JSON.stringify({ recs, res });
  const q = dq.resolutionDueQueue(recs, res, { asOf: "2027-02-01" });
  assert.strictEqual(q.ok, true, q.errors.join("; "));
  assert.deepStrictEqual(q.due.map(e => e.id), ["b24-overdue", "b24-duetoday"]);
  assert.deepStrictEqual(q.overdue.map(e => e.id), ["b24-overdue"]);
  assert.deepStrictEqual(q.dueToday.map(e => e.id), ["b24-duetoday"]);
  assert.deepStrictEqual(q.upcoming.map(e => e.id), ["b24-upcoming"]);
  assert.deepStrictEqual(q.resolved.map(e => e.id), ["b24-resolved"]);
  assert.deepStrictEqual(q.voided.map(e => e.id), ["b24-voided"]);
  assert.strictEqual(q.counts.accounted, q.counts.locked);
  assert.strictEqual(q.nextDueDate, "2027-04-01T00:00:00.000Z");
  assert.strictEqual(JSON.stringify({ recs, res }), before, "inputs unmutated");
  const q2 = dq.resolutionDueQueue(recs, res, { asOf: "2027-02-01" });
  assert.deepStrictEqual(q2, q, "same inputs produce the identical queue");
});

test("B24 never resolves itself: passed deadline alone is due, N stays 0", () => {
  const recs = lockAll([draft({})]);
  const q = dq.resolutionDueQueue(recs, {}, { asOf: "2027-06-01" });
  assert.strictEqual(q.counts.resolved, 0);
  assert.deepStrictEqual(q.due.map(e => e.id), ["pred-b24-1"]);
  assert.strictEqual(q.gates.gate20.ready, false);
  assert.strictEqual(q.gates.gate20.blockedByDueUnresolved, true);
});

test("B24 backdated as-of refused and due records still listed at the floor", () => {
  const recs = lockAll([draft({ deadline: "2027-01-10T00:00:00Z" })]);
  const hidden = dq.resolutionDueQueue(recs, {},
    { asOf: "2027-01-01", now: "2027-02-01T00:00:00Z" });
  assert.strictEqual(hidden.ok, false);
  assert.strictEqual(hidden.refusedBackdatedAsOf, true);
  assert.strictEqual(hidden.effectiveAsOf, "2027-02-01T00:00:00.000Z");
  assert.deepStrictEqual(hidden.due.map(e => e.id), ["pred-b24-1"],
    "backdating cannot hide the due record");
  assert.strictEqual(hidden.gates.gate20.ready, false);
  /* Floor from the inputs themselves: a resolution after as-of. */
  const recs2 = lockAll([draft({ id: "b24-late",
    proposition: "Zeta value exceeds 10 by deadline",
    deadline: "2027-01-10T00:00:00Z" })]);
  const q = dq.resolutionDueQueue(recs2,
    { "b24-late": binary(recs2[0], 1, "2027-01-12T00:00:00Z") },
    { asOf: "2027-01-01" });
  assert.strictEqual(q.refusedBackdatedAsOf, true);
  assert.strictEqual(q.counts.resolved, 1);
  /* Missing / impossible as-of refused, no implicit today. */
  assert.strictEqual(dq.resolutionDueQueue(recs, {}, {}).ok, false);
  assert.strictEqual(dq.resolutionDueQueue(recs, {}, { asOf: "2027-02-30" }).ok, false);
});

test("B24 no selective exclusion: one due unresolved blocks gate20; refused attempts stay due", () => {
  const drafts = [];
  for (let i = 0; i < 21; i++) drafts.push(draft({ id: "b24-g" + i,
    proposition: "Gate value exceeds " + (10 + i) + " by deadline" }));
  const recs = lockAll(drafts);
  const res = {};
  recs.slice(0, 20).forEach(r => { res[r.id] = binary(r, 1); });
  let q = dq.resolutionDueQueue(recs, res, { asOf: "2027-03-05" });
  assert.strictEqual(q.counts.resolved, 20);
  assert.deepStrictEqual(q.due.map(e => e.id), ["b24-g20"]);
  assert.strictEqual(q.gates.gate20.arithmeticReady, false);
  assert.strictEqual(q.gates.gate20.ready, false, "due unresolved blocks gate20");
  /* Post-hoc void attempt on the due record: refused, still due. */
  res["b24-g20"] = { outcome: "void", executedCheck: true,
    recordHash: recs[20].hash, resolvedAt: "2027-03-03T00:00:00Z",
    checkSource: "Operator judgement call",
    ruleCitation: "void because the outcome looked bad",
    ruleConditionEvidence: "The outcome was embarrassing for the comparator" };
  q = dq.resolutionDueQueue(recs, res, { asOf: "2027-03-05" });
  assert.strictEqual(q.counts.voided, 0);
  assert.deepStrictEqual(q.due.map(e => e.id), ["b24-g20"]);
  assert.strictEqual(q.invalidResolutions.length, 1);
  assert.match(q.invalidResolutions[0].reason, /cite the locked voidRule exactly/);
  /* Executed binary resolution clears the block. */
  res["b24-g20"] = binary(recs[20], 1, "2027-03-03T00:00:00Z");
  q = dq.resolutionDueQueue(recs, res, { asOf: "2027-03-05" });
  assert.strictEqual(q.counts.due, 0);
  assert.strictEqual(q.gates.gate20.ready, true);
  assert.strictEqual(q.gates.gate20.readyForGateClaim, true,
    "p=0.7 all true beats comparator 0.5");
  assert.strictEqual(q.gates.gate50.ready, false);
  assert.strictEqual(q.gates.gate50.shortfallResolved, 29);
});

test("B24 gate arithmetic: voids never inflate N, locked != resolved, reachability honest", () => {
  const drafts = [];
  for (let i = 0; i < 24; i++) drafts.push(draft({ id: "b24-v" + i,
    proposition: "Void value exceeds " + (10 + i) + " by deadline" }));
  const recs = lockAll(drafts);
  const res = {};
  recs.slice(0, 19).forEach(r => { res[r.id] = binary(r, 1); });
  recs.slice(19).forEach(r => { res[r.id] = { outcome: "void",
    executedCheck: true, recordHash: r.hash,
    resolvedAt: "2027-03-02T00:00:00Z",
    checkSource: "Official dataset discontinuation notice",
    ruleCitation: r.voidRule,
    ruleConditionEvidence: "Dataset discontinued before deadline per notice" }; });
  const q = dq.resolutionDueQueue(recs, res, { asOf: "2027-03-05" });
  assert.strictEqual(q.counts.locked, 24);
  assert.strictEqual(q.counts.resolved, 19, "5 voids do not inflate N");
  assert.strictEqual(q.counts.voidTie, 5);
  assert.strictEqual(q.gates.gate20.ready, false);
  assert.strictEqual(q.gates.gate20.shortfallResolved, 1);
  assert.strictEqual(q.gates.gate20.maxPossibleResolvedFromCurrentLocks, 19);
  assert.strictEqual(q.gates.gate20.reachableFromCurrentLocks, false);
  assert.strictEqual(q.gates.gate20.voidBufferRemaining, 0);
});

test("B24 cluster counts only from fields present; subjects separate; orphans/invalid ledger fail closed", () => {
  const recs = lockAll([
    draft({ id: "b24-c1", proposition: "Cluster one exceeds 10 by deadline",
      correlationCluster: "macro", subject: "money" }),
    draft({ id: "b24-c2", proposition: "Cluster two exceeds 10 by deadline",
      correlationCluster: "macro", subject: "money" }),
    draft({ id: "b24-c3", proposition: "Cluster three exceeds 10 by deadline",
      cluster: "sports", subject: "sports" }),
    draft({ id: "b24-c4", proposition: "Cluster four exceeds 10 by deadline" }),
  ]);
  const q = dq.resolutionDueQueue(recs, {}, { asOf: "2026-12-27" });
  assert.strictEqual(q.clusters.present, true);
  assert.deepStrictEqual(q.clusters.counts, { macro: 2, sports: 1 });
  assert.strictEqual(q.clusters.unclusteredRecords, 1);
  assert.deepStrictEqual(q.clusters.largest,
    { cluster: "macro", count: 2, shareOfLocked: 0.5 });
  assert.deepStrictEqual(q.subjects, { money: 2, science: 1, sports: 1 });
  const orphan = dq.resolutionDueQueue(recs,
    { "no-such-id": binary(recs[0], 1) }, { asOf: "2026-12-27" });
  assert.strictEqual(orphan.ok, false);
  assert.deepStrictEqual(orphan.orphanResolutions, ["no-such-id"]);
  assert.strictEqual(orphan.counts.resolved, 0);
  const tampered = [Object.assign({}, recs[0], { probability: 0.99 })];
  const bad = dq.resolutionDueQueue(tampered,
    { "b24-c1": binary(tampered[0], 1) }, { asOf: "2027-03-05" });
  assert.strictEqual(bad.ok, false);
  assert.strictEqual(bad.ledgerVerified, false);
  assert.strictEqual(bad.counts.resolved, 0);
  assert.strictEqual(bad.gates.gate20.ready, false);
});

test("B24 doc pins real-ledger validation: N=0, 0 due at 2026-12-27, next due dates, rating frozen", () => {
  assert.match(doc, /\*\*58 eligible locked predictions, resolved N=0; cohort\s+45\/60 \(counts only\)\*\*/);
  assert.match(doc, /Rating remains \*\*3\.8\/5\*\*/);
  assert.match(doc, /\*\*54 records, `verifyLedger` ok, no errors\/warnings\*\*/);
  assert.match(doc, /resolved N=0, due 0, overdue 0,\s+upcoming 54/);
  assert.match(doc, /Next due in the validated files: \*\*2027-01-06T12:00:00\.000Z\*\*/);
  assert.match(doc, /next due\s+date overall is 2027-01-05/);
  assert.match(doc, /2027-01: 9,\s+2027-02: 4, 2027-03: 5, 2027-04: 6, 2027-05: 13, 2027-06: 17/);
  assert.match(doc, /gate50 resolved 0\/50, shortfall 50/);
  assert.match(doc, /58 locked is not 58 resolved/);
  assert.match(doc, /Records stay\s+workspace-only and are not committed/);
  assert.match(doc, /Cohort claim content was not inspected/);
  assert.match(doc, /never resolves anything itself/);
  assert.ok(!/gate(20|50) (is )?(met|reached|achieved)/i.test(doc));
});
