"use strict";
/* RSI Step 1 adversarial regressions (Council report §3, Agent C).
   Path 1: hand-typed correctness rows + caller-asserted
   dataKind:"real" in the learning-experiment harness.
   Path 3: native-intelligence assessSelfImprovement accepting
   caller-asserted booleans/scores.
   Neither may yield verified improvement. (Path 2, operator-labelled
   ACI holdout, is ACI scope — another agent, not covered here.) */
const test = require("node:test");
const assert = require("node:assert");
const le = require("../site/assets/learning-experiment.js");
const ni = require("../site/assets/native-intelligence.js");

function clock() {
  let t = Date.parse("2026-12-28T01:00:00Z");
  return () => { const v = new Date(t).toISOString(); t += 60000; return v; };
}
function spec() {
  return {
    id: "adv-1",
    hypothesis: "Adversarial hand-typed rows must not verify improvement",
    candidateId: "candidate-v2", frozenBaselineId: "fixed-policy-v1",
    comparators: {
      fixed: { id: "fixed-policy-v1",
        description: "Frozen fixed policy, no learned strategies" },
      sham: { id: "sham-deranged-v1",
        description: "Deranged-retrieval sham arm",
        method: "deterministic case-id-hash derangement, sealed seeds" } },
    heldOutCaseIds: Array.from({ length: 20 }, (_, i) => "held-" + i),
    trainingCaseIds: [], burnedCaseIds: [],
    successBar: { metric: "correct-cases", minCases: 8,
      minMarginVsFixed: 2, minMarginVsSham: 2 },
    multiplicity: { note: "single candidate, first attempt on this holdout",
      candidatesTested: 1, priorAttempts: 0 },
    dataKind: "real" };
}

test("C path 1: perfect hand-typed rows + dataKind real are NOT verified", () => {
  const h = le.createHarness({ now: clock() });
  h.registerExperiment(spec());
  // Fabricated from nothing: candidate perfect, comparators zero.
  const cases = spec().heldOutCaseIds.map(caseId => ({
    caseId, candidateCorrect: true, fixedCorrect: false,
    shamCorrect: false }));
  const d = h.recordResults("adv-1", { dataKind: "real", cases });
  assert.strictEqual(d.barMet, true); // arithmetic preserved
  assert.strictEqual(d.marginVsFixed, 20);
  assert.strictEqual(d.verifiedImprovement, false);
  assert.notStrictEqual(d.status, "verified-improvement");
  assert.strictEqual(d.status, "caller-asserted-bar-met-unverified");
  assert.strictEqual(d.decision, "retain-unverified-supplied-labels");
  assert.strictEqual(d.evidenceClass, "caller-asserted");
  assert.strictEqual(d.provenance, "unverified");
  assert.ok(!JSON.stringify(d).includes('"verified-improvement"'));
  // Reloading the persisted store cannot upgrade the verdict.
  const h2 = le.createHarness({ now: clock(), serialized: h.serialize() });
  const reloaded = h2.getExperiment("adv-1").decision;
  assert.strictEqual(reloaded.verifiedImprovement, false);
  assert.strictEqual(reloaded.status, "caller-asserted-bar-met-unverified");
  // Smuggled provenance claims in results are refused, not honoured.
  const h3 = le.createHarness({ now: clock() });
  h3.registerExperiment(spec());
  assert.throws(() => h3.recordResults("adv-1",
    { dataKind: "real", cases, provenance: "independently-verified" }),
    /unrecognised field/);
});

test("C path 3: caller booleans/scores cannot verify self-improvement", () => {
  const learn = ni.assessSelfImprovement({
    stages: ni.LOOP_STAGES.slice(),
    provenance: "verified", evidenceClass: "verified",
    benchmark: { id: "invented-bench", hash: "a".repeat(64),
      frozen: true, preregistered: true, heldOut: true,
      n: 1000, fixed: 0, sham: 0, candidate: 1000, requiredMargin: 2 } });
  assert.strictEqual(learn.suppliedScoresBeatComparators, true);
  assert.strictEqual(learn.suppliedBenchmarkShapeValid, true);
  assert.strictEqual(learn.benchmarkValid, false);
  assert.strictEqual(learn.verifiedImprovement, false);
  assert.notStrictEqual(learn.verdict, "verified-improvement");
  assert.strictEqual(learn.verdict, "caller-asserted-improvement-unverified");
  assert.strictEqual(learn.provenance, "unverified");
  assert.ok(!JSON.stringify(learn).includes('"verified-improvement"'));
});

test("C path 3b: fully caller-asserted assess() cannot complete pillar", () => {
  const cap = {};
  ni.CAPABILITIES.forEach(n => cap[n] = { evidenceClass: "verified",
    evidenceRefs: ["record:" + n], demonstrated: true });
  const a = ni.assess({ claim: "Native intelligence gate",
    capabilities: cap,
    modes: { owner: { sharedMemoryIds: ["vault"] },
      autonomous: { sharedMemoryIds: ["vault"] } },
    aiOptional: true, nativeWorksWithoutAi: true,
    nativeEvidenceRefs: ["test:invented"],
    selfImprovement: { stages: ni.LOOP_STAGES.slice(),
      benchmark: { id: "b", hash: "b".repeat(64), frozen: true,
        preregistered: true, heldOut: true, n: 40, fixed: 20,
        sham: 18, candidate: 27, requiredMargin: 2 } } });
  assert.strictEqual(a.pillarComplete, false);
  assert.strictEqual(a.selfImprovement.verifiedImprovement, false);
  for (const n of ni.CAPABILITIES) {
    assert.strictEqual(a.capabilities[n].demonstrated, false, n);
    assert.strictEqual(a.capabilities[n].callerAssertedDemonstrated, true, n);
  }
  assert.strictEqual(a.ratingAwarded, null);
});
