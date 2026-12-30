"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

global.ApexEvidenceFoundation = require("../site/assets/evidence-foundation.js");
global.ApexHODE = require("../site/assets/hode.js");
global.ApexVoidXEvidenceGraph = require("../site/assets/evidence-graph.js");
global.ApexVoidXScannerEvidenceCapture = require("../site/assets/scanner-evidence-capture.js");
const bayes = require("../site/assets/bayesian-evidence.js");
const grader = require("../site/assets/grader.js");

const claimInput = {
  claim: "The agency confirmed the measured value exceeded the stated threshold in 2026.",
  sourceUrl: "https://agency.example/report",
  sourceRole: "primary",
  sourceStance: "supporting",
  sourcePassage: "The agency confirmed the measured value exceeded the stated threshold.",
  sourceSearchQuery: "agency threshold report 2026",
  sourceInspected: true,
  counterSearched: false,
  counterQuery: "",
  assertedCorroboration: 0
};

test("Bayesian log-odds update matches known likelihood-ratio calculations", () => {
  assert.equal(bayes.posterior(0.5, [2]), 0.66666667);
  assert.equal(bayes.posterior(0.5, [0.5]), 0.33333333);
  assert.equal(bayes.posterior(0.5, [2, 0.5]), 0.5);
  assert.equal(bayes.posterior(0.2, []), 0.2);
  assert.ok(Math.abs(bayes.posterior(0.25, [4]) - 0.57142857) < 1e-8);
});

test("Bayesian update rejects invalid priors and unbounded likelihood ratios", () => {
  [0, 1, 0.019, 0.981, NaN, Infinity, "0.5"].forEach(value => {
    assert.throws(() => bayes.posterior(value, []), /prior/);
  });
  [0, -1, NaN, Infinity, 0.001, 101, "2", null].forEach(value => {
    assert.throws(() => bayes.posterior(0.5, [value]), /likelihood ratio/);
  });
  assert.throws(() => bayes.posterior(0.5, {}), /must be an array/);
});

test("Production evidence assessment preserves frozen grade while all unauthenticated evidence stays neutral", () => {
  const record = global.ApexVoidXScannerEvidenceCapture.capture(claimInput);
  const before = grader.grade({
    claim: claimInput.claim, subject: "science", source: "primary",
    corroboration: 0, extraordinary: "ordinary", flags: []
  }, null);
  const graphBeforeAssessment = JSON.stringify(record.evidenceGraph);
  const assessment = bayes.assess(record, before.score);
  const after = grader.grade({
    claim: claimInput.claim, subject: "science", source: "primary",
    corroboration: 0, extraordinary: "ordinary", flags: []
  }, null);

  assert.equal(assessment.schema, "avx-bayes-v1");
  assert.equal(assessment.maturity, "Production");
  assert.equal(assessment.policy, "avx-bayes-neutral-v1");
  assert.equal(assessment.frozenGrade, before.score);
  assert.equal(assessment.priorProbability, before.score / 100);
  assert.equal(assessment.posteriorProbability, before.score / 100);
  assert.equal(assessment.updated, false);
  assert.equal(assessment.gradeMutation, "none");
  assert.equal(assessment.nonNeutralLikelihoodRatios, 0);
  assert.equal(assessment.appliedLikelihoodRatios, 1);
  assert.equal(assessment.observations[0].likelihoodRatio, 1);
  assert.equal(assessment.observations[0].sourceAuthenticated, false);
  assert.equal(assessment.observations[0].independenceAuthenticated, false);
  assert.match(assessment.status, /neutral/);
  assert.equal(after.score, before.score,
    "the frozen grading formula and inputs are not changed by Bayesian assessment");
  assert.equal(JSON.stringify(record.evidenceGraph), graphBeforeAssessment,
    "Bayesian assessment does not mutate the persisted evidence graph");
});

test("Bayesian assessment fails closed on a tampered claim or graph", () => {
  const record = global.ApexVoidXScannerEvidenceCapture.capture(claimInput);
  const badGraph = JSON.parse(JSON.stringify(record));
  badGraph.evidenceGraph.edges[0].relation = "supports";
  assert.throws(() => bayes.assess(badGraph, 62), /invalid Evidence Graph/);

  const badRecord = JSON.parse(JSON.stringify(record));
  badRecord.evidence[0].passage += " tampered";
  assert.throws(() => bayes.assess(badRecord, 62), /invalid EF-v1|invalid Evidence Graph/);
});

test("Bayesian assessment refuses invalid frozen grade inputs", () => {
  const record = global.ApexVoidXScannerEvidenceCapture.capture(claimInput);
  [1, 99, 100, -1, 62.5, NaN, Infinity, "62"].forEach(score => {
    assert.throws(() => bayes.assess(record, score), /integer from 2 to 98/);
  });
});
