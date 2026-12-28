"use strict";
/* B61 synthetic fixtures only: cases, labels, arms and numbers
 * are generated in-code by the tool. No real cohort, queue or
 * claim content is read here (counts only: cohort 51/60
 * included, 3 excluded, queue 60, resolved N=0, labellers
 * unsecured, Gate B FAIL/BLOCKED, rating 3.8/5 frozen). */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const b61 = require("../tools/cohort-arm-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/cohort-arm-dry-run-b61.md"), "utf8");
const toolSrc = fs.readFileSync(path.join(__dirname, "..",
  "tools/cohort-arm-dry-run.js"), "utf8");

function mutated(fn, opts) {
  const s = b61.syntheticSections();
  for (const k of Object.keys(s.claimed)) s.claimed[k] = null;
  fn(s);
  b61.refreshDerived(s);
  return b61.sealPacket(s, opts);
}
function refused(fn, pattern) {
  assert.throws(fn, pattern);
}

test("B61 main walk: hand-verified synthetic arithmetic matches", () => {
  const out = b61.runArmDryRun(b61.syntheticPacket());
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.evidenceClass, "synthetic-plumbing-only");
  assert.match(out.notice, /SYNTHETIC/);
  assert.deepStrictEqual(out.stagesCompleted, [
    "case-list-frozen", "labels-sealed", "kappa-computed",
    "adjudication-sealed", "arm-run-learning", "arm-run-fixed",
    "arm-run-sham", "scoring-verdict"]);
  assert.deepStrictEqual(out.counts,
    { declared: 63, included: 60, excluded: 3 });
  /* Kappa by hand: agreement 54/60 = 0.9, marginals 20/20/20
   * for both labellers, pe = 1/3, kappa = (0.9-1/3)/(2/3)
   * = 0.85 exactly; 6 disagreements. */
  assert.strictEqual(out.kappa.agreement, 54);
  assert.strictEqual(out.kappa.disagreements, 6);
  assert.strictEqual(out.kappa.po, 0.9);
  assert.ok(Math.abs(out.kappa.pe - 1 / 3) < 1e-12);
  assert.strictEqual(out.kappa.kappa, 0.85);
  /* Arms by hand (wrong on first k): learning 60-9 = 51,
   * fixed 60-18 = 42, sham 60-21 = 39; margins +9 / +12. */
  assert.strictEqual(out.arms.learning.correct, 51);
  assert.strictEqual(out.arms.learning.accuracy, 0.85);
  assert.strictEqual(out.arms.fixed.correct, 42);
  assert.strictEqual(out.arms.fixed.accuracy, 0.7);
  assert.strictEqual(out.arms.sham.correct, 39);
  assert.strictEqual(out.arms.sham.accuracy, 0.65);
  assert.deepStrictEqual(out.margins, { vsFixed: 9, vsSham: 12 });
  /* Bar by hand: raw 6/6, multiplicity floor(log2 4)+1 = 3,
   * effective 9/9; vs fixed met exactly, vs sham by 3. */
  assert.deepStrictEqual(out.multiplicity,
    { candidatesTested: 4, priorAttempts: 1, adjustment: 3 });
  assert.strictEqual(out.effectiveBar.minMarginVsFixed, 9);
  assert.strictEqual(out.effectiveBar.minMarginVsSham, 9);
  assert.strictEqual(out.barMet, true);
  assert.strictEqual(out.runnerBlind, true);
  assert.deepStrictEqual(out.discrepancies, []);
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
});

test("B61 honesty pins: synthetic never verified/gate/rating", () => {
  const out = b61.runArmDryRun(b61.syntheticPacket());
  assert.strictEqual(out.verified, false);
  assert.strictEqual(out.learningDemonstrated, false);
  assert.strictEqual(out.gatePass, false);
  assert.strictEqual(out.ratingChange, false);
  assert.deepStrictEqual(out.realState, { cohort: "51/60",
    cohortExcluded: 3, queue: 60, resolvedN: 0,
    labellersSecured: false, gateB: "FAIL/BLOCKED",
    rating: "3.8/5 frozen" });
  /* Maximal synthetic margin still pins everything false. */
  const max = b61.runArmDryRun(mutated(s => {
    s.arms.learning = JSON.parse(JSON.stringify(
      s.labels.adjudicated));
    s.arms.fixed = s.arms.fixed.map(r =>
      ({ caseId: r.caseId, code: (r.code + 1) % 3 }));
    s.arms.sham = JSON.parse(JSON.stringify(s.arms.fixed));
  }));
  assert.deepStrictEqual(max.margins, { vsFixed: 60, vsSham: 60 });
  assert.strictEqual(max.barMet, true);
  assert.strictEqual(max.verdict, "SYNTHETIC-ONLY");
  assert.strictEqual(max.verified, false);
  assert.strictEqual(max.learningDemonstrated, false);
  assert.strictEqual(max.gatePass, false);
  assert.strictEqual(max.ratingChange, false);
  for (const claim of ["VERIFIED", "PASS", "GATE-PASS",
      "LEARNING-DEMONSTRATED"])
    refused(() => b61.runArmDryRun(b61.sealPacket(
      b61.syntheticSections(), { claimedVerdict: claim })),
      /claimedVerdict refused/);
});

test("B61 strict hash-bound order: arms only after seals+kappa", () => {
  const swap = (i, j) => () => {
    const p = b61.syntheticPacket();
    const st = p.sections.protocol.stages;
    const t = st[i]; st[i] = st[j]; st[j] = t;
    return b61.runArmDryRun(b61.sealPacket(p.sections));
  };
  refused(swap(3, 4), /out-of-order stage/); /* arm < adjudication */
  refused(swap(1, 2), /out-of-order stage/); /* kappa < labels */
  refused(swap(2, 3), /out-of-order stage/); /* adj < kappa */
  refused(() => {
    const p = b61.syntheticPacket();
    const st = p.sections.protocol.stages;
    st.splice(1, 0, st.splice(4, 1)[0]); /* arm before labels */
    return b61.runArmDryRun(b61.sealPacket(p.sections));
  }, /out-of-order stage/);
  refused(() => {
    const p = b61.syntheticPacket();
    p.sections.protocol.stages[4].seq = 4; /* not increasing */
    return b61.runArmDryRun(b61.sealPacket(p.sections));
  }, /seq must strictly increase/);
  refused(() => {
    const p = b61.syntheticPacket();
    p.sections.protocol.stages[4].prevHash =
      p.sections.protocol.stages[1].stageHash; /* re-bound */
    return b61.runArmDryRun(b61.sealPacket(p.sections));
  }, /hash binding mismatch/);
  refused(() => {
    const p = b61.syntheticPacket();
    p.sections.protocol.stages[2].stageHash =
      "0".repeat(64); /* forged kappa seal */
    return b61.runArmDryRun(b61.sealPacket(p.sections));
  }, /hash binding mismatch/);
});

test("B61 blindness: runner cannot see labels", () => {
  refused(() => b61.runArmDryRun(mutated(s => {
    s.protocol.runnerView.labelsVisible = true;
  })), /blindness refused/);
  refused(() => b61.runArmDryRun(mutated(s => {
    s.protocol.runnerView.labelMaterialIncluded = true;
  })), /blindness refused/);
  refused(() => b61.runArmDryRun(mutated(s => {
    s.protocol.runnerView.labelCodes = [0, 1, 2];
  })), /field refused/);
  refused(() => b61.runArmDryRun(mutated(s => {
    s.protocol.runnerView.dispatchedAfterStage = "labels-sealed";
  })), /dispatched only after adjudication-sealed/);
  for (const role of ["labeller1", "labeller2", "adjudicator",
      "scorer"])
    refused(() => b61.runArmDryRun(mutated(s => {
      s.protocol.actors.armRunner = s.protocol.actors[role];
    })), /arm runner must be distinct/);
  refused(() => b61.runArmDryRun(mutated(s => {
    s.protocol.runnerView.caseCount = 59;
    b61.refreshDerived(s); /* hash restored, count stays wrong */
    s.protocol.runnerView.caseCount = 59;
  })), /runner view does not match/);
});

test("B61 identical case set: selective exclusion refused", () => {
  refused(() => b61.runArmDryRun(mutated(s => {
    s.arms.learning = s.arms.learning.slice(0, 59);
  })), /does not cover exactly/);
  refused(() => b61.runArmDryRun(mutated(s => {
    s.arms.fixed[0] = { caseId: "synthetic-case-99", code: 0 };
  })), /does not cover exactly/);
  refused(() => b61.runArmDryRun(mutated(s => {
    s.arms.sham[0] = { caseId: "synthetic-excluded-01", code: 0 };
  })), /does not cover exactly/);
  refused(() => b61.runArmDryRun(mutated(s => {
    s.arms.learning[1] = { caseId: s.arms.learning[0].caseId,
      code: 0 };
  })), /duplicate caseIds/);
  refused(() => b61.runArmDryRun(mutated(() => {}, { declared: {
    declaredCases: 62, includedCases: 60, excludedCases: 3,
  } })), /does not reconcile/);
  refused(() => b61.runArmDryRun(mutated(s => {
    s.caseSet.excludedCaseIds[0] = s.caseSet.includedCaseIds[0];
  })), /partition must be disjoint/);
});

test("B61 weakened bar refused even resealed", () => {
  const anchor = b61.syntheticPacket().anchorBarHash;
  refused(() => b61.runArmDryRun(mutated(s => {
    s.protocol.bars.minMarginVsFixed = 3;
    s.protocol.bars.minMarginVsSham = 3;
  }, { anchor })), /bar anchor mismatch/);
  refused(() => b61.runArmDryRun(mutated(s => {
    s.protocol.bars.kappaFloor = 0.61;
  }, { anchor })), /bar anchor mismatch/);
  /* Gutted below floors with a fresh anchor: still refused. */
  refused(() => b61.runArmDryRun(mutated(s => {
    s.protocol.bars.minCases = 47;
  })), /below floor 48/);
  refused(() => b61.runArmDryRun(mutated(s => {
    s.protocol.bars.kappaFloor = 0.59;
  })), /below floor 0.6/);
  refused(() => b61.runArmDryRun(mutated(s => {
    s.protocol.bars.minMarginVsSham = 2;
  })), /below floor 3/);
});

test("B61 multiplicity and attempts accounted", () => {
  assert.strictEqual(b61.multiplicityAdjustment(
    { candidatesTested: 1, priorAttempts: 0 }), 0);
  assert.strictEqual(b61.multiplicityAdjustment(
    { candidatesTested: 4, priorAttempts: 1 }), 3);
  assert.strictEqual(b61.multiplicityAdjustment(
    { candidatesTested: 8, priorAttempts: 2 }), 5);
  /* Extra prior attempt flips the bar: effective 10/10 > 9. */
  const flipped = b61.runArmDryRun(mutated(s => {
    s.protocol.multiplicity.priorAttempts = 2;
    s.protocol.attempts.attemptIndex = 3;
    s.protocol.attempts.declaredAttempts = 3;
  }));
  assert.strictEqual(flipped.effectiveBar.minMarginVsFixed, 10);
  assert.strictEqual(flipped.barMet, false);
  assert.strictEqual(flipped.verdict, "SYNTHETIC-ONLY");
  refused(() => b61.runArmDryRun(mutated(s => {
    s.protocol.attempts.attemptIndex = 3;
  })), /attempts not accounted/);
  refused(() => b61.runArmDryRun(mutated(s => {
    s.protocol.attempts.declaredAttempts = 1;
  })), /attempts not accounted/);
  refused(() => {
    const p = b61.syntheticPacket();
    p.sections.protocol.stages.push(
      JSON.parse(JSON.stringify(p.sections.protocol.stages[4])));
    return b61.runArmDryRun(b61.sealPacket(p.sections));
  }, /unaccounted attempt/);
});

test("B61 both margins required, neither alone suffices", () => {
  const noSham = b61.runArmDryRun(mutated(s => {
    s.arms.sham = JSON.parse(JSON.stringify(s.arms.learning));
  }));
  assert.deepStrictEqual(noSham.margins,
    { vsFixed: 9, vsSham: 0 });
  assert.strictEqual(noSham.barMet, false);
  const noFixed = b61.runArmDryRun(mutated(s => {
    s.arms.fixed = JSON.parse(JSON.stringify(s.arms.learning));
  }));
  assert.deepStrictEqual(noFixed.margins,
    { vsFixed: 0, vsSham: 12 });
  assert.strictEqual(noFixed.barMet, false);
  /* Kappa below floor also fails the bar, honestly reported. */
  const lowKappa = b61.runArmDryRun(mutated(s => {
    s.labels.labeller2 = s.labels.labeller2.map((r, i) =>
      i < 30 ? { caseId: r.caseId, code: (r.code + 1) % 3 } : r);
    /* Keep adjudication legal: disagreements may resolve to
     * labeller1's code, which is the adjudicated code. */
  }));
  assert.ok(lowKappa.kappa.kappa < 0.6);
  assert.strictEqual(lowKappa.barMet, false);
  assert.strictEqual(lowKappa.verdict, "SYNTHETIC-ONLY");
});

test("B61 content, tamper, adjudication and discrepancy discipline", () => {
  refused(() => b61.runArmDryRun(mutated(s => {
    s.arms.learning[0].claim = "synthetic placeholder text";
  })), /field refused/);
  refused(() => b61.runArmDryRun(mutated(s => {
    s.protocol.passage = "synthetic placeholder text";
  })), /field refused/);
  /* Content value is never echoed in the refusal. */
  try {
    b61.runArmDryRun(mutated(s => {
      s.arms.learning[0].claim = "SECRET-CONTENT-MARKER";
    }));
    assert.fail("should refuse");
  } catch (e) {
    assert.ok(!e.message.includes("SECRET-CONTENT-MARKER"));
  }
  refused(() => {
    const p = b61.syntheticPacket();
    p.sections.arms.learning[0].code =
      (p.sections.arms.learning[0].code + 1) % 3;
    return b61.runArmDryRun(p);
  }, /seal hash mismatch/);
  refused(() => {
    const p = b61.syntheticPacket(); p.synthetic = false;
    return b61.runArmDryRun(p);
  }, /non-synthetic packet refused/);
  refused(() => b61.runArmDryRun(mutated(s => {
    s.labels.adjudicated[10].code =
      (s.labels.adjudicated[10].code + 1) % 3;
  })), /overrides labeller agreement/);
  refused(() => b61.runArmDryRun(mutated(s => {
    /* Case 1: labeller1 code 0, labeller2 code 1; code 2 is
     * neither — an invented adjudication. */
    s.labels.adjudicated[0].code = 2;
  })), /neither labeller/);
  const disc = b61.runArmDryRun(mutated(s => {
    s.claimed.marginVsFixed = 10;
    s.claimed.learningCorrect = 51;
  }));
  assert.strictEqual(disc.verdict, "FAIL-DISCREPANCY");
  assert.deepStrictEqual(disc.discrepancies,
    [{ metric: "marginVsFixed", claimed: 10, recomputed: 9 }]);
  assert.strictEqual(disc.gatePass, false);
});

test("B61 determinism, non-mutation, simulate and CLI", () => {
  const p = b61.syntheticPacket();
  const before = JSON.stringify(p);
  const a = b61.runArmDryRun(p);
  const b = b61.runArmDryRun(b61.syntheticPacket());
  assert.strictEqual(JSON.stringify(p), before);
  assert.deepStrictEqual(a, b);
  const sim = b61.simulate();
  assert.strictEqual(sim.summary.total, 25);
  assert.strictEqual(sim.summary.allPassed, true);
  assert.strictEqual(sim.mainWalk.verdict, "SYNTHETIC-ONLY");
  const cli = spawnSync(process.execPath,
    [path.join(__dirname, "..", "tools/cohort-arm-dry-run.js"),
     "simulate"], { encoding: "utf8" });
  assert.strictEqual(cli.status, 0);
  assert.strictEqual(JSON.parse(cli.stdout).summary.allPassed,
    true);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b61-"));
  const file = path.join(tmp, "packet.json");
  fs.writeFileSync(file, JSON.stringify(b61.syntheticPacket()));
  const check = spawnSync(process.execPath,
    [path.join(__dirname, "..", "tools/cohort-arm-dry-run.js"),
     "check", file], { encoding: "utf8" });
  assert.strictEqual(check.status, 0);
  assert.strictEqual(JSON.parse(check.stdout).verdict,
    "SYNTHETIC-ONLY");
  const bad = spawnSync(process.execPath,
    [path.join(__dirname, "..", "tools/cohort-arm-dry-run.js")],
    { encoding: "utf8" });
  assert.strictEqual(bad.status, 2);
  /* No write mode in the CLI. */
  assert.ok(!/writeFileSync|createWriteStream/.test(toolSrc));
});

test("B61 doc pins the honest state", () => {
  for (const needle of ["51/60", "3 excluded", "queue 60",
      "resolved N=0", "labellers unsecured", "FAIL/BLOCKED",
      "3.8/5", "SYNTHETIC-ONLY", "kappa = 0.85", "51/60 = 0.85",
      "42/60", "39/60", "effective margins **9/9**",
      "IMPLEMENTED-UNVERIFIED"])
    assert.ok(doc.includes(needle), "doc missing: " + needle);
});
