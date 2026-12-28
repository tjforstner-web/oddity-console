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
test("Pillar F complete only when every mandatory criterion passes", () => {
  const a = ni.assess(completeInput());
  assert.strictEqual(a.pillarComplete, false);
  assert.strictEqual(a.selfImprovement.thresholdMet, true);
  assert.strictEqual(a.selfImprovement.verifiedImprovement, false);
  assert.strictEqual(a.selfImprovement.verdict, "threshold-met-unverified");
  assert.ok(Object.values(a.capabilities).every(c => c.demonstrated === false));
  assert.strictEqual(a.ratingAwarded, null);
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
  assert.strictEqual(ni.assess(unfrozen).selfImprovement.verdict, "unverified");
  const shamWin = completeInput();
  shamWin.selfImprovement.benchmark.sham = 30;
  assert.strictEqual(ni.assess(shamWin).pillarComplete, false);
  const agi = completeInput(); agi.claim = "AGI achieved";
  assert.strictEqual(ni.assess(agi).pillarComplete, false);
});
