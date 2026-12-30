"use strict";
const test = require("node:test"), assert = require("node:assert");
const evalApi = require("../site/assets/native-evaluation.js");
const ni = require("../site/assets/native-intelligence.js");
const HASH = "a".repeat(64);
function packet() {
  const make = (successes, cost) => Array.from({ length: 20 }, (_, i) => ({
    caseId: "heldout-case-" + String(i + 1).padStart(3, "0"),
    outcome: i < successes, evidenceRef: "test-resolution:" + i,
    resolvedAt: "2026-12-20T12:00:00Z", resourceUnits: cost,
    durationMs: 10000, probability: 0.7
  }));
  return { protocol: evalApi.PROTOCOL,
    preregistration: { id: "test-prereg-001", hash: HASH, frozen: true,
      registeredAt: "2026-12-01T12:00:00Z", candidateAuthorId: "owner",
      candidateVersion: "candidate-policy-v1", fixedPolicyVersion: "fixed-policy-v1",
      shamPolicyVersion: "sham-policy-v1", taskDomain: "bounded intelligence triage",
      successCriterion: "independent resolution success per case",
      resourceMetric: "measured compute and human review units", resourceUnit: "normalized resource units",
      samplingPlan: "consecutive eligible cases with blinded random arm assignment",
      exclusions: "duplicates and training-overlap cases excluded before unblinding",
      stoppingRule: "fixed minimum N=20 with no optional stopping",
      sourceAdjudication: "independent two-reviewer adjudication with tie-break",
      analysisVersion: "paired-student-t-v1" },
    owner: { id: "owner", organization: "ApexVoidX" },
    evaluator: { id: "test-evaluator", organization: "External Test Lab" },
    dataset: { heldOut: true, sealed: true, sealedHash: "b".repeat(64),
      manifestRef: "test-sealed-manifest",
      collectionStartedAt: "2026-12-10T00:00:00Z",
      sealedAt: "2026-12-21T00:00:00Z", trainingCaseIds: [] },
    objective: { requiredQualityDelta: 0.05, requiredResourceSaving: 0.1 },
    arms: { candidate: make(15, 7), fixed: make(8, 10), sham: make(7, 12) },
    attestation: { keyId: "TEST-ONLY", signature: "x".repeat(64) } };
}
async function testOnlyVerifiedResult() {
  const evaluated = await evalApi.createTestEvaluator({
    verifyAttestation: function () { return true; }
  }).evaluate(packet());
  assert.strictEqual(evaluated.ok, true);
  return evaluated.result;
}
async function testOnlyMeasuredNoImprovement() {
  const input = packet();
  input.arms.candidate = input.arms.candidate.map((item, i) =>
    Object.assign({}, item, { outcome: i < 10, resourceUnits: 11 }));
  const evaluated = await evalApi.createTestEvaluator({
    verifyAttestation: function () { return true; }
  }).evaluate(input);
  assert.strictEqual(evaluated.ok, true);
  assert.strictEqual(evaluated.result.status, "measured-no-improvement");
  return evaluated.result;
}
function completeInput() {
  const cap = {};
  ni.CAPABILITIES.forEach(n => cap[n] = { evidenceClass: "verified",
    evidenceRefs: ["record:" + n], demonstrated: true });
  return { claim: "Native intelligence gate", capabilities: cap,
    modes: { owner: { sharedMemoryIds: ["vault", "unknowns"] },
      autonomous: { sharedMemoryIds: ["unknowns", "vault"] } },
    aiOptional: true, nativeWorksWithoutAi: true,
    nativeEvidenceRefs: ["test:native-offline"],
    selfImprovement: { stages: ni.LOOP_STAGES.slice() } };
}
test("Pillar F complete only when every mandatory criterion passes", async () => {
  const input = completeInput();
  input.selfImprovement.verifiedEvaluation = await testOnlyVerifiedResult();
  const a = ni.assess(input);
  assert.strictEqual(a.pillarComplete, true);
  assert.strictEqual(a.ratingAwarded, null);
  const weak = completeInput();
  weak.selfImprovement.verifiedEvaluation = await testOnlyVerifiedResult();
  weak.capabilities.learning = { evidenceClass: "documented", evidenceRefs: ["doc"], demonstrated: false };
  assert.strictEqual(ni.assess(weak).pillarComplete, false);
});
test("shared memory, AI optional, attested evaluation and no AGI claim are mandatory", async () => {
  const split = completeInput();
  split.modes.autonomous.sharedMemoryIds = ["other"];
  assert.strictEqual(ni.assess(split).pillarComplete, false);
  const rawScalars = completeInput();
  rawScalars.selfImprovement.benchmark = { id: "forged", hash: HASH,
    frozen: true, preregistered: true, heldOut: true, n: 40,
    fixed: 20, sham: 18, candidate: 27, requiredMargin: 2 };
  assert.strictEqual(ni.assess(rawScalars).selfImprovement.verifiedImprovement, false,
    "caller-supplied scalar benchmark fields never count as verification");
  const forgedObject = completeInput();
  forgedObject.selfImprovement.verifiedEvaluation = { verified: true,
    attestationVerified: true, status: "verified-improvement",
    benchmark: { id: "fake", hash: HASH, frozen: true, preregistered: true,
      heldOut: true, n: 40, fixed: 20, sham: 18, candidate: 27, requiredMargin: 2 } };
  assert.strictEqual(ni.assess(forgedObject).selfImprovement.verifiedImprovement, false,
    "a JSON-shaped lookalike is not a verifier-issued result");
  const valid = await testOnlyVerifiedResult();
  assert.strictEqual(evalApi.isVerifiedResult(valid), true);
  const agi = completeInput(); agi.claim = "AGI achieved";
  assert.strictEqual(ni.assess(agi).pillarComplete, false);
});

test("Native Intelligence preserves authenticated negative evaluation as measured-no-improvement", async () => {
  const input = completeInput();
  input.selfImprovement.verifiedEvaluation = await testOnlyMeasuredNoImprovement();
  const result = ni.assess(input);
  assert.strictEqual(result.selfImprovement.benchmarkValid, true);
  assert.strictEqual(result.selfImprovement.verifiedImprovement, false);
  assert.strictEqual(result.selfImprovement.measuredNoImprovement, true);
  assert.strictEqual(result.selfImprovement.verdict, "measured-no-improvement");
  assert.strictEqual(result.acceptanceCriteria.find(c =>
    c.id === "frozen-benchmark-improvement").pass, false,
    "a measured negative result is preserved but never counts as improvement");
});
