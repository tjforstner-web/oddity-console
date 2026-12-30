"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const storage = new Map();
global.localStorage = {
  getItem: key => storage.has(key) ? storage.get(key) : null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key)
};
global.ApexEvidenceFoundation = require("../site/assets/evidence-foundation.js");
global.ApexHODE = require("../site/assets/hode.js");
global.ApexVoidXEvidenceGraph = require("../site/assets/evidence-graph.js");
global.ApexVoidXScannerEvidenceCapture = require("../site/assets/scanner-evidence-capture.js");
const grader = require("../site/assets/grader.js");
const learning = require("../site/assets/learning.js");

function makeEntry(id, sourceRole, outcome) {
  const claim = "The agency reported a measured value for threshold case " + id + " in 2026.";
  const sourcePassage = "The source states that the measured value for case " + id + " exceeded the threshold.";
  const claimRecord = global.ApexVoidXScannerEvidenceCapture.capture({
    claim,
    sourceUrl: "https://" + id + ".example/report",
    sourceRole,
    sourceStance: "supporting",
    sourcePassage,
    sourceInspected: true,
    sourceSearchQuery: "",
    counterSearched: false,
    counterQuery: "",
    assertedCorroboration: 0
  });
  const graded = grader.grade({
    claim, subject: "science", source: sourceRole,
    corroboration: 0, extraordinary: "ordinary", flags: []
  }, null);
  return {
    id, claim, subject: "science",
    score: graded.score, originalScore: graded.score, band: graded.band,
    checks: graded.checks, filedAt: "2026-12-29T12:00:00.000Z",
    outcome, claimRecord
  };
}

test("claim calibration computes Brier and 10-bin ECE only from graph-validated resolved Vault entries", () => {
  const high = makeEntry("high", "primary", true);
  const low = makeEntry("low", "anonymous", false);
  const unresolved = makeEntry("unresolved", "reporting", null);
  const validReporting = makeEntry("valid-reporting", "reporting", true);
  const validExpert = makeEntry("valid-expert", "expert", false);
  const legacy = makeEntry("legacy", "expert", true);
  delete legacy.claimRecord.evidenceGraph;
  const tampered = makeEntry("tampered", "social", true);
  tampered.claimRecord.evidenceGraph.edges[0].relation = "supports";
  const invalidGrade = makeEntry("invalid-grade", "primary", true);
  invalidGrade.score = Math.max(2, invalidGrade.score - 1);
  const invalidOutcome = makeEntry("invalid-outcome", "primary", "true");
  const duplicate = { ...high };

  /* Confirm legitimate captures remain accepted by both integrity gates
     before testing the calibration projection. */
  for (const valid of [high, low, validReporting, validExpert]) {
    assert.equal(global.ApexVoidXScannerEvidenceCapture.validateRecord(valid.claimRecord).ok, true);
    assert.equal(global.ApexVoidXEvidenceGraph.validateGraph(
      valid.claimRecord.evidenceGraph, valid.claimRecord).ok, true);
  }
  assert.equal(global.ApexVoidXScannerEvidenceCapture.validateRecord(
    tampered.claimRecord).ok, false, "the deliberately tampered graph must fail evidence validation");

  const entries = [high, low, validReporting, validExpert, unresolved, legacy,
    tampered, invalidGrade, invalidOutcome, duplicate];
  const metrics = learning.claimCalibration(entries);
  assert.equal(metrics.maturity, "Production");
  assert.equal(metrics.sampleN, 4,
    "legitimate primary, anonymous, reporting and expert claims remain eligible");
  assert.equal(metrics.labelSource, "owner-reported-vault-outcome");
  assert.equal(metrics.outcomeAuthentication, "not-independent-adjudication");
  assert.equal(metrics.gradeSource, "frozen-original-grade");
  assert.equal(metrics.eceBins, 10);

  const expectedBrier = [
    (1 - high.originalScore / 100) ** 2,
    (0 - low.originalScore / 100) ** 2,
    (1 - validReporting.originalScore / 100) ** 2,
    (0 - validExpert.originalScore / 100) ** 2
  ].reduce((sum, value) => sum + value, 0) / 4;
  assert.ok(Math.abs(metrics.brier - expectedBrier) < 1e-9);

  const occupiedBins = metrics.bins;
  assert.ok(occupiedBins.length >= 1);
  assert.equal(occupiedBins.reduce((sum, bin) => sum + bin.n, 0), 4);
  const expectedEce = occupiedBins.reduce((sum, bin) =>
    sum + bin.n / 4 * Math.abs(bin.meanProbability - bin.observedFrequency), 0);
  assert.ok(Math.abs(metrics.ece - expectedEce) < 1e-9);

  assert.equal(metrics.excluded.unresolved, 1);
  assert.equal(metrics.excluded.legacyWithoutEvidenceGraph, 1);
  assert.equal(metrics.excluded.invalidEvidence, 1,
    "tampered Evidence Graph is classified as invalid evidence");
  assert.equal(metrics.excluded.invalidGradeOrOutcome, 2,
    "invalid frozen score and malformed non-boolean outcome are both classified as grade/outcome failures");
  assert.equal(metrics.excluded.duplicateId, 1);
});

test("claim calibration returns null metrics when no eligible labels exist", () => {
  const empty = learning.claimCalibration([]);
  assert.equal(empty.sampleN, 0);
  assert.equal(empty.brier, null);
  assert.equal(empty.ece, null);
  assert.deepEqual(empty.bins, []);
});

test("claim calibration is recomputed and never mutates frozen grade, graph, or click-learning weights", () => {
  const entry = makeEntry("recompute", "primary", true);
  const frozenScore = entry.originalScore;
  const graphBefore = JSON.stringify(entry.claimRecord.evidenceGraph);
  const clickBefore = learning.calibration();

  const first = learning.claimCalibration([entry]);
  entry.outcome = false;
  const second = learning.claimCalibration([entry]);
  const clickAfter = learning.calibration();

  assert.equal(entry.score, frozenScore);
  assert.equal(entry.originalScore, frozenScore);
  assert.equal(JSON.stringify(entry.claimRecord.evidenceGraph), graphBefore);
  assert.notEqual(first.brier, second.brier);
  assert.equal(clickAfter.brier, clickBefore.brier,
    "the owner-label claim calibration projection is separate from the existing click metric");
});
