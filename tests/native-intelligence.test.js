"use strict";
const test = require("node:test"), assert = require("node:assert");
const ni = require("../site/assets/native-intelligence.js");
const HASH = "a".repeat(64);
function completeInput() {
  const cap = {};
  ni.CAPABILITIES.forEach(n => cap[n] = { evidenceClass: "verified",
    evidenceRefs: ["record:" + n], demonstrated: true });
  return { claim: "Native intelligence gate", capabilities: cap,
    modes: { owner: { sharedMemoryIds: ["vault", "unknowns"] },
      autonomous: { sharedMemoryIds: ["unknowns", "vault"] } },
    aiOptional: true, nativeWorksWithoutAi: true,
    nativeEvidenceRefs: ["test:native-offline"],
    selfImprovement: { stages: ni.LOOP_STAGES.slice(),
      benchmark: { id: "bench-1", hash: HASH, frozen: true, preregistered: true,
        heldOut: true, n: 40, fixed: 20, sham: 18, candidate: 27, requiredMargin: 2 } } };
}
test("caller-asserted complete input cannot complete Pillar F", () => {
  const a = ni.assess(completeInput());
  // Every input is a caller-asserted boolean/score/ref string with no
  // independently checkable provenance: capped unverified (C path 3).
  assert.strictEqual(a.pillarComplete, false);
  assert.strictEqual(a.selfImprovement.verifiedImprovement, false);
  assert.strictEqual(a.selfImprovement.verdict,
    "caller-asserted-improvement-unverified");
  assert.strictEqual(a.selfImprovement.suppliedScoresBeatComparators, true);
  assert.strictEqual(a.capabilities.learning.demonstrated, false);
  assert.strictEqual(a.capabilities.learning.callerAssertedDemonstrated, true);
  assert.strictEqual(a.ratingAwarded, null);
  // Acceptance criteria: caller booleans never pass; the claim is
  // preserved as callerAsserted/unverified. Only the computed
  // no-agi-claim criterion can pass.
  for (const c of a.acceptanceCriteria) {
    if (c.id === "no-agi-claim") {
      assert.strictEqual(c.pass, true);
      assert.strictEqual(c.status, "computed");
    } else {
      assert.strictEqual(c.pass, false, c.id);
      assert.strictEqual(c.callerAsserted, true, c.id);
      assert.strictEqual(c.status, "caller-asserted-unverified", c.id);
    }
  }
  const weak = completeInput();
  weak.capabilities.learning = { evidenceClass: "documented", evidenceRefs: ["doc"], demonstrated: false };
  assert.strictEqual(ni.assess(weak).pillarComplete, false);
});
test("shared memory, AI optional, frozen benchmark and no AGI claim are mandatory", () => {
  const split = completeInput();
  split.modes.autonomous.sharedMemoryIds = ["other"];
  assert.strictEqual(ni.assess(split).pillarComplete, false);
  const unfrozen = completeInput();
  unfrozen.selfImprovement.benchmark.frozen = false;
  assert.strictEqual(ni.assess(unfrozen).selfImprovement.verifiedImprovement, false);
  const shamWin = completeInput();
  shamWin.selfImprovement.benchmark.sham = 30;
  assert.strictEqual(ni.assess(shamWin).pillarComplete, false);
  const agi = completeInput(); agi.claim = "AGI achieved";
  assert.strictEqual(ni.assess(agi).pillarComplete, false);
});
