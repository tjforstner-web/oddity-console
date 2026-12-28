"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const ni = require("../site/assets/native-intelligence.js");
const ce = require("../site/assets/competitive-engine.js");
const ur = require("../site/assets/unknowns-register.js");
const rt = require("../site/assets/runtime.js");
const HASH = "b".repeat(64);
function ev(id, passage, source) { return { id, passage, exactPassage: true,
  stance: "supporting", quality: "primary", source, url: "https://" + source + ".test/x",
  retrievedAt: "2026-12-26T12:00:00Z", locator: "p1", passageSha256: ce.passageHash(passage) }; }
test("AVX-NIC-01 A-L actual functionality", () => {
  // A native reasoning abstains on irrelevant evidence
  const a = ce.assess({ claim: "Revenue rose 5% in 2026", evidence: [
    ev("a", "Ocean temperature anomaly measured by buoy network", "weather"),
    ev("b", "Mountain snowfall totals exceeded seasonal averages", "alpine")] });
  assert.strictEqual(a.abstain, true);
  // B memory lifecycle
  let reg = [ur.openUnknown({ unknown: "Whether the agency gauge was calibrated in March 2026 is unknown", owner: "owner",
    resolutionTest: "Agency calibration certificate covering March 2026" }, [], { now: "2026-12-26T00:00:00Z" })];
  assert.throws(() => ur.transition(reg, reg[0].id, "resolved", {}));
  reg = ur.transition(reg, reg[0].id, "resolved", { evidence: "Agency certificate C-1 covering March 2026" });
  assert.strictEqual(reg[0].status, "resolved");
  // C investigation plan + copy collapse
  const plan = ce.assess({ claim: "Reservoir rose 12 percent in March 2026", evidence: [
    ev("a", "Agency gauge: reservoir rose 12 percent in March 2026", "agency"),
    ev("b", "Agency gauge: reservoir rose 12 percent in March 2026", "agency")] });
  assert.ok(plan.nextChecks.some(x => /counter/i.test(x.role || x.check || x)));
  assert.strictEqual(plan.independentRoots, 1);
  // D/I learning only frozen held-out beating fixed+sham, all stages
  const learn = ni.assessSelfImprovement({ stages: ni.LOOP_STAGES,
    benchmark: { id: "b", hash: HASH, frozen: true, preregistered: true, heldOut: true,
      n: 30, fixed: 15, sham: 14, candidate: 20, requiredMargin: 2 } });
  // Caller-asserted booleans/scores cannot verify improvement (C path 3);
  // arithmetic is preserved under honest supplied-* fields.
  assert.strictEqual(learn.verifiedImprovement, false);
  assert.strictEqual(learn.verdict, "caller-asserted-improvement-unverified");
  assert.strictEqual(learn.suppliedScoresBeatComparators, true);
  assert.strictEqual(learn.benchmarkValid, false);
  assert.strictEqual(ni.assessSelfImprovement({ stages: ["experience"] }).loopComplete, false);
  // E autonomy requires grant; native denies AI
  const p = rt.defaultPermissions();
  assert.strictEqual(rt.setMode(p, "autonomous").ok, false);
  assert.strictEqual(rt.authorize(p, { action: "native-op" }).allowed, true);
  assert.strictEqual(rt.authorize(p, { action: "ai-call", provider: "x" }).allowed, false);
  // F/G/H/K/L gate failures
  const base = { claim: "gate", capabilities: {}, aiOptional: true,
    modes: { owner: { sharedMemoryIds: ["vault"] }, autonomous: { sharedMemoryIds: ["vault"] } },
    nativeWorksWithoutAi: true, nativeEvidenceRefs: ["t"],
    selfImprovement: { stages: ni.LOOP_STAGES, benchmark: { id: "b", hash: HASH,
      frozen: true, preregistered: true, heldOut: true, n: 30, fixed: 1, sham: 1, candidate: 9 } } };
  assert.strictEqual(ni.assess(base).pillarComplete, false); // capabilities not demonstrated
  const split = JSON.parse(JSON.stringify(base));
  split.modes.autonomous.sharedMemoryIds = ["other"];
  assert.strictEqual(ni.assess(split).modes.sharedMemory, false);
  const agi = JSON.parse(JSON.stringify(base)); agi.claim = "ASI achieved";
  assert.strictEqual(ni.assess(agi).ratingAwarded, null);
  assert.strictEqual(ni.assess(agi).acceptanceCriteria.find(c => c.id === "no-agi-claim").pass, false);
  // J empty benchmark nulls
  const empty = ce.benchmark([]);
  assert.strictEqual(empty.engine.accuracy, null);
  // Charter register present, no downgrade language
  const doc = fs.readFileSync(path.join(__dirname, "../docs/native-intelligence-charter.md"), "utf8");
  assert.match(doc, /No downgrade/); assert.match(doc, /NIC-12/);
  assert.match(doc, /Acceptance tests A–L/);
});
