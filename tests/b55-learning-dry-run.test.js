"use strict";
/* B55 synthetic fixtures only: cases, arms and numbers are
 * generated in-code by the tool and decided by the real B1/B9
 * harness. No real cohort, ledger, queue or claim content is
 * read here (counts only: cohort 51/60, 3 excluded, resolved
 * N=0, labellers unsecured, Gate B FAIL/BLOCKED). */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const b55 = require("../tools/learning-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/learning-dry-run-b55.md"), "utf8");
const toolSrc = fs.readFileSync(path.join(__dirname, "..",
  "tools/learning-dry-run.js"), "utf8");

function mutated(fn, opts) {
  const s = b55.syntheticSections();
  for (const k of Object.keys(s.claimed)) s.claimed[k] = null;
  fn(s);
  return b55.sealPacket(s, opts);
}

test("B55 main walk: hand-verified synthetic arithmetic matches", () => {
  const out = b55.runLearningDryRun(b55.syntheticPacket());
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.evidenceClass, "synthetic-plumbing-only");
  assert.match(out.notice, /SYNTHETIC/);
  assert.deepStrictEqual(out.stepsCompleted, [
    "verify-preregistration", "check-frozen-baseline",
    "verify-sealed-heldout", "check-leakage-burned",
    "apply-multiplicity", "decide-retain-reject", "verdict"]);
  assert.deepStrictEqual(out.counts, { heldOutCases: 40,
    trainingCases: 12, burnedCases: 6 });
  /* Fixture by hand, (learning, fixed, sham) correctness patterns:
   * 111x18, 110x4, 101x2, 100x8, 011x1, 010x1, 001x1, 000x5 = 40.
   * Learning 18+4+2+8 = 32 (0.80); fixed 18+4+1+1 = 24 (0.60);
   * sham 18+2+1+1 = 22 (0.55). Margins +8 vs fixed, +10 vs sham.
   * Discordant check: learning-only vs fixed = 101+100 = 10,
   * fixed-only = 011+010 = 2, difference 8. Learning-only vs
   * sham = 110+100 = 12, sham-only = 011+001 = 2, difference 10. */
  const rows = b55.syntheticSections().results;
  const disc = (a, b) => [
    rows.filter(r => r[a] && !r[b]).length,
    rows.filter(r => !r[a] && r[b]).length];
  assert.deepStrictEqual(
    disc("candidateCorrect", "fixedCorrect"), [10, 2]);
  assert.deepStrictEqual(
    disc("candidateCorrect", "shamCorrect"), [12, 2]);
  assert.strictEqual(out.arms.learning.correct, 32);
  assert.strictEqual(out.arms.learning.accuracy, 0.8);
  assert.strictEqual(out.arms.fixedFrozenBaseline.correct, 24);
  assert.strictEqual(out.arms.fixedFrozenBaseline.accuracy, 0.6);
  assert.strictEqual(out.arms.sham.correct, 22);
  assert.strictEqual(out.arms.sham.accuracy, 0.55);
  assert.deepStrictEqual(out.margins, { vsFixed: 8, vsSham: 10 });
  /* Bar by hand: raw margins 5/5, minCases 40. Multiplicity:
   * floor(log2 4) + 1 prior attempt = 2 + 1 = 3, so effective
   * margins 8/8. Margin vs fixed 8 meets 8 exactly; vs sham
   * 10 clears 8 by 2. Without the correction the fixed margin
   * would clear by 3 — the correction is what makes it exact. */
  assert.deepStrictEqual(out.preRegisteredBar,
    { metric: "correct-cases", minCases: 40,
      minMarginVsFixed: 5, minMarginVsSham: 5 });
  assert.deepStrictEqual(out.multiplicity,
    { candidatesTested: 4, priorAttempts: 1, adjustmentCases: 3 });
  assert.deepStrictEqual(out.effectiveBar, { minCases: 40,
    minMarginVsFixed: 8, minMarginVsSham: 8,
    multiplicityAdjustmentCases: 3 });
  assert.strictEqual(b55.multiplicityAdjustment(
    { candidatesTested: 4, priorAttempts: 1 }), 3);
  assert.strictEqual(b55.multiplicityAdjustment(
    { candidatesTested: 1, priorAttempts: 0 }), 0);
  assert.strictEqual(b55.multiplicityAdjustment(
    { candidatesTested: 7, priorAttempts: 2 }), 4);
  assert.strictEqual(out.barMet, true);
  /* Synthetic bar-met is still harness reject / not verified. */
  assert.strictEqual(out.harnessDecision, "reject");
  assert.strictEqual(out.harnessStatus,
    "synthetic-bar-met-not-verified");
  assert.strictEqual(out.harnessVerifiedImprovement, false);
  assert.strictEqual(out.registrationHash,
    out.anchorRegistrationHash);
  assert.match(out.resultsHash, /^[0-9a-f]{64}$/);
  assert.deepStrictEqual(out.persistence, {
    restoredDecisionIdentical: true,
    restoredVerifiedImprovement: false,
    secondRecordingRefusedAfterRestore: true });
  assert.deepStrictEqual(out.discrepancies, []);
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
});

test("B55 honesty pins: synthetic can never verify learning", () => {
  const out = b55.runLearningDryRun(b55.syntheticPacket());
  assert.strictEqual(out.verified, false);
  assert.strictEqual(out.learningDemonstrated, false);
  assert.strictEqual(out.ratingChange, false);
  assert.deepStrictEqual(out.realState, { cohort: "51/60",
    cohortExcluded: 3, resolvedN: 0, labellersSecured: false,
    gateB: "FAIL/BLOCKED", rating: "3.8/5 frozen" });
  assert.deepStrictEqual(b55.VERDICTS,
    ["SYNTHETIC-ONLY", "FAIL-DISCREPANCY"]);
  for (const claimed of ["VERIFIED", "retain", "retain-verified",
    "verified-improvement", "PASS"])
    assert.throws(() => b55.runLearningDryRun(
      b55.sealPacket(b55.syntheticSections(),
        { claimedVerdict: claimed })), /claimedVerdict refused/);
  /* Even a maximal synthetic margin cannot verify: learning
   * correct on all 40, fixed/sham on none. */
  const max = b55.runLearningDryRun(mutated(s => {
    for (const r of s.results) {
      r.candidateCorrect = true;
      r.fixedCorrect = false;
      r.shamCorrect = false;
    }
  }));
  assert.strictEqual(max.margins.vsFixed, 40);
  assert.strictEqual(max.barMet, true);
  assert.strictEqual(max.verdict, "SYNTHETIC-ONLY");
  assert.strictEqual(max.verified, false);
  assert.strictEqual(max.learningDemonstrated, false);
  assert.strictEqual(max.ratingChange, false);
  assert.strictEqual(max.harnessDecision, "reject");
});

test("B55 post-hoc bar change refused even resealed", () => {
  const anchor = b55.syntheticPacket().anchorRegistrationHash;
  /* Lowered bar, manifest resealed, anchor held from before
   * results: anchor mismatch. */
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.preregistration.successBar.minMarginVsFixed = 3;
    s.preregistration.successBar.minMarginVsSham = 3;
  }, { anchor })), /anchor mismatch/);
  /* Swapped held-out case, resealed, anchor held: same refusal. */
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.caseSets.heldOutCaseIds[0] = "synthetic-heldout-99";
    s.results[0].caseId = "synthetic-heldout-99";
  }, { anchor })), /anchor mismatch/);
  /* Gutted bar with a fresh anchor: below dry-run floors. */
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.preregistration.successBar.minMarginVsFixed = 1;
    s.preregistration.successBar.minMarginVsSham = 1;
  })), /below dry-run floor/);
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.preregistration.successBar.minCases = 19;
  })), /below dry-run floor/);
  /* Multiplicity quietly dropped (priorAttempts 1 -> 0) with
   * anchor held: anchor mismatch, correction cannot shrink. */
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.preregistration.multiplicity.priorAttempts = 0;
  }, { anchor })), /anchor mismatch/);
});

test("B55 leakage and burned-case reuse refused", () => {
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.caseSets.trainingCaseIds[0] = s.caseSets.heldOutCaseIds[0];
  })), /leakage refused/);
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.caseSets.burnedCaseIds[0] = s.caseSets.heldOutCaseIds[1];
  })), /leakage refused|burned/);
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.caseSets.resultsTrainingCaseIds = [s.caseSets.heldOutCaseIds[3]];
  })), /leakage refused/);
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.caseSets.resultsBurnedCaseIds = [s.caseSets.heldOutCaseIds[2]];
  })), /leakage refused/);
  /* Duplicate ids in any set refused. */
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.caseSets.trainingCaseIds[1] = s.caseSets.trainingCaseIds[0];
  })), /duplicate/);
});

test("B55 selective exclusion refused even resealed", () => {
  /* Dropped result, declared count still 40. */
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.results = s.results.slice(0, 39);
  }, { declared: { heldOutCases: 40, trainingCases: 12,
    burnedCases: 6, resultCases: 40 } })),
  /selective exclusion/);
  /* Dropped result and declared lowered to match: exact-coverage
   * check still refuses (39 of 40 sealed cases decided). */
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.results = s.results.slice(0, 39);
  })), /do not cover exactly/);
  /* Substituted case. */
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.results[39].caseId = "synthetic-heldout-99";
  })), /do not cover exactly/);
  /* Duplicate result row. */
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.results[39].caseId = s.results[0].caseId;
  })), /duplicate result/);
  /* Tampered result without resealing. */
  const p = b55.syntheticPacket();
  p.sections.results[39].candidateCorrect = true;
  assert.throws(() => b55.runLearningDryRun(p), /seal hash mismatch/);
});

test("B55 sham omitted, baseline and comparator discipline", () => {
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    delete s.results[0].shamCorrect;
  })), /missing required field: shamCorrect/);
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.results[0].shamCorrect = null;
  })), /must be boolean/);
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.preregistration.shamComparatorId =
      s.preregistration.fixedComparatorId;
  })), /sham comparator must be distinct/);
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.preregistration.candidateId =
      s.preregistration.frozenBaselineId;
  })), /candidateId must differ|equals frozenBaselineId/);
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.preregistration.fixedComparatorId = "synthetic-other-fixed";
  })), /not the frozen baseline/);
});

test("B55 content, order and synthetic-only refusals", () => {
  const secret = "placeholder-content-value";
  for (const mutate of [
    s => { s.results[0].claim = secret; },
    s => { s.preregistration.hypothesis = secret; },
    s => { s.caseSets.text = secret; },
    s => { s.claimed.rationale = secret; },
  ]) {
    let message = "";
    try { b55.runLearningDryRun(mutated(mutate)); }
    catch (e) { message = e.message; }
    assert.match(message, /field refused/);
    assert.ok(!message.includes(secret),
      "content value must never be echoed");
  }
  const p = b55.syntheticPacket();
  const t = p.steps[0]; p.steps[0] = p.steps[5]; p.steps[5] = t;
  assert.throws(() => b55.runLearningDryRun(p),
    /out-of-order steps/);
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.preregistration.stageSeq.resultsRecorded = 1;
    s.preregistration.stageSeq.preregistered = 3;
  })), /out-of-order stages/);
  const nonSynthetic = b55.syntheticPacket();
  nonSynthetic.synthetic = false;
  assert.throws(() => b55.runLearningDryRun(nonSynthetic),
    /non-synthetic packet refused/);
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.preregistration.dataKind = "real";
  })), /synthetic only/);
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.results[0].synthetic = false;
  })), /synthetic must be true/);
  assert.throws(() => b55.runLearningDryRun(mutated(s => {
    s.results[0].caseId = "Free Text Id";
  })), /slug/);
});

test("B55 multiplicity correction can flip retain to reject", () => {
  /* One extra prior attempt: adjustment 4, effective 9/9,
   * margin vs fixed 8 < 9, bar not met, still SYNTHETIC-ONLY. */
  const out = b55.runLearningDryRun(mutated(s => {
    s.preregistration.multiplicity.priorAttempts = 2;
  }));
  assert.strictEqual(out.multiplicity.adjustmentCases, 4);
  assert.strictEqual(out.effectiveBar.minMarginVsFixed, 9);
  assert.strictEqual(out.effectiveBar.minMarginVsSham, 9);
  assert.strictEqual(out.barMet, false);
  assert.strictEqual(out.harnessDecision, "reject");
  assert.strictEqual(out.harnessStatus, "not-verified");
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  /* More candidates tested also raises the bar: 8 candidates,
   * 1 prior -> floor(log2 8)+1 = 4 -> effective 9/9. */
  const out2 = b55.runLearningDryRun(mutated(s => {
    s.preregistration.multiplicity.candidatesTested = 8;
  }));
  assert.strictEqual(out2.barMet, false);
});

test("B55 claimed mismatch is FAIL-DISCREPANCY, both numbers kept", () => {
  const out = b55.runLearningDryRun(mutated(s => {
    s.claimed.marginVsFixed = 9;
    s.claimed.candidateCorrect = 33;
  }));
  assert.strictEqual(out.verdict, "FAIL-DISCREPANCY");
  assert.deepStrictEqual(out.discrepancies, [
    { metric: "candidateCorrect", claimed: 33, recomputed: 32 },
    { metric: "marginVsFixed", claimed: 9, recomputed: 8 }]);
  assert.strictEqual(out.verified, false);
  assert.strictEqual(out.learningDemonstrated, false);
});

test("B55 determinism and non-mutation", () => {
  const packet = b55.syntheticPacket();
  const before = JSON.stringify(packet);
  const a = b55.runLearningDryRun(packet);
  const b = b55.runLearningDryRun(b55.syntheticPacket());
  assert.strictEqual(JSON.stringify(packet), before);
  assert.deepStrictEqual(a, b);
  assert.strictEqual(JSON.stringify(b55.syntheticPacket()),
    JSON.stringify(b55.syntheticPacket()));
});

test("B55 simulate: all scenarios as expected", () => {
  const out = b55.simulate();
  assert.strictEqual(out.summary.allPassed, true,
    JSON.stringify(out.scenarios.filter(s => !s.pass)));
  assert.strictEqual(out.summary.total, 24);
  assert.strictEqual(out.mainWalk.verdict, "SYNTHETIC-ONLY");
  for (const name of [
    "post-hoc-bar-lowered-resealed-anchor-held-refused",
    "training-heldout-overlap-refused",
    "burned-case-reuse-refused",
    "selective-exclusion-dropped-result-resealed-refused",
    "content-bearing-input-refused",
    "out-of-order-steps-refused",
    "sham-omitted-from-result-row-refused",
    "b9-store-decision-edited-resealed-refused"])
    assert.ok(out.scenarios.some(s => s.name === name && s.pass),
      name);
});

test("B55 CLI exit codes and no write mode", () => {
  const tool = path.join(__dirname, "..",
    "tools/learning-dry-run.js");
  const sim = spawnSync(process.execPath, [tool, "simulate"],
    { encoding: "utf8" });
  assert.strictEqual(sim.status, 0);
  assert.strictEqual(JSON.parse(sim.stdout).summary.allPassed,
    true);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b55-"));
  const packetFile = path.join(dir, "packet.json");
  fs.writeFileSync(packetFile,
    JSON.stringify(b55.syntheticPacket()));
  const check = spawnSync(process.execPath,
    [tool, "check", packetFile], { encoding: "utf8" });
  assert.strictEqual(check.status, 0);
  assert.strictEqual(JSON.parse(check.stdout).verdict,
    "SYNTHETIC-ONLY");
  const bad = b55.syntheticPacket();
  bad.synthetic = false;
  fs.writeFileSync(packetFile, JSON.stringify(bad));
  const refused = spawnSync(process.execPath,
    [tool, "check", packetFile], { encoding: "utf8" });
  assert.strictEqual(refused.status, 2);
  assert.match(refused.stderr, /refused/);
  const usage = spawnSync(process.execPath, [tool],
    { encoding: "utf8" });
  assert.strictEqual(usage.status, 2);
  fs.rmSync(dir, { recursive: true, force: true });
  assert.ok(!/writeFileSync|createWriteStream/.test(toolSrc),
    "CLI must have no write mode");
});

test("B55 doc pins", () => {
  for (const needle of ["IMPLEMENTED-UNVERIFIED", "SYNTHETIC-ONLY",
    "51/60", "resolved N=0", "3.8/5", "Gate B FAIL/BLOCKED",
    "32/40", "24/40", "22/40", "floor(log2 4) + 1 = 3",
    "learningDemonstrated", "anchor", "Undo"])
    assert.ok(doc.includes(needle), "doc missing: " + needle);
});
