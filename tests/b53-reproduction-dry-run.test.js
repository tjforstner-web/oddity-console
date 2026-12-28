"use strict";
/* B53 synthetic fixtures only: the sealed packet, personas and
 * numbers are generated in-code by the tool. No real cohort, queue
 * or prediction content is read here (counts only: cohort 51/60,
 * resolved N=0, labellers unsecured). */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const b53 = require("../tools/reproduction-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/reproduction-dry-run-b53.md"), "utf8");
const toolSrc = fs.readFileSync(path.join(__dirname, "..",
  "tools/reproduction-dry-run.js"), "utf8");

const close = (a, b) => Math.abs(a - b) < 1e-9;
function mutated(fn) {
  const s = b53.syntheticSections(); fn(s); return b53.sealPacket(s);
}

test("B53 main walk: hand-verified synthetic arithmetic matches", () => {
  const out = b53.runReproduction(b53.syntheticPacket());
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.evidenceClass, "synthetic-plumbing-only");
  assert.match(out.notice, /SYNTHETIC/);
  assert.deepStrictEqual(out.stepsCompleted, [
    "verify-seals", "recompute-kappa-pre-adjudication",
    "recompute-arm-metrics-vs-fixed-sham",
    "recompute-brier-logloss-vs-comparator", "verdict"]);
  /* Kappa by hand: agreement 54/60 = 0.9, marginals 20/20/20 for
   * both labellers, pe = 3*(1/3)^2 = 1/3,
   * kappa = (0.9 - 1/3)/(2/3) = 0.85. */
  assert.strictEqual(out.kappa.n, 60);
  assert.strictEqual(out.kappa.agreements, 54);
  assert.strictEqual(out.kappa.disagreements, 6);
  assert.ok(close(out.kappa.rawAgreement, 0.9));
  assert.ok(close(out.kappa.pe, 1 / 3));
  assert.ok(close(out.kappa.kappa, 0.85));
  /* Arms by hand: learning 48/60, fixed 39/60, sham 36/60. */
  assert.ok(close(out.arms.learning.accuracy, 0.8));
  assert.ok(close(out.arms.fixed.accuracy, 0.65));
  assert.ok(close(out.arms.sham.accuracy, 0.6));
  assert.ok(close(out.arms.marginVsFixed, 0.15));
  assert.ok(close(out.arms.marginVsSham, 0.2));
  /* Calibration by hand (five groups of 10, p .1/.3/.5/.7/.9 with
   * 1/3/5/7/9 ones; comparator .2/.4/.5/.6/.8): engine Brier
   * (.09+.21+.25+.21+.09)/5 = 0.17; comparator
   * (.10+.22+.25+.22+.10)/5 = 0.178; ECE 0 exactly. */
  const c = out.calibration;
  assert.strictEqual(c.n, 50);
  assert.ok(close(c.brier, 0.17));
  assert.ok(close(c.comparatorBrier, 0.178));
  assert.ok(close(c.logLoss, 0.513008346290525));
  assert.ok(close(c.comparatorLogLoss, 0.536324693561845));
  assert.ok(close(c.ece, 0));
  assert.deepStrictEqual(c.buckets.map(b => b.n),
    [10, 10, 10, 10, 10]);
  assert.strictEqual(out.discrepancies.length, 0);
  assert.strictEqual(out.barsMet, true);
  assert.strictEqual(out.verdict,
    "ARITHMETIC-MATCH-NOT-INDEPENDENT");
});

test("B53 synthetic can never yield VERIFIED/B7/rating change", () => {
  const out = b53.simulate();
  assert.strictEqual(out.mainWalk.verified, false);
  assert.strictEqual(out.mainWalk.b7Pass, false);
  assert.strictEqual(out.mainWalk.ratingChange, false);
  assert.match(out.mainWalk.b7, /BLOCKED \(evidence\)/);
  assert.match(out.mainWalk.rating, /3\.8\/5 frozen/);
  assert.strictEqual(out.realState.cohort, "51/60");
  assert.strictEqual(out.realState.resolvedN, 0);
  assert.strictEqual(out.realState.labellersSecured, false);
  assert.strictEqual(out.realState.independentReviewerSecured, false);
  /* Even an external-human auditorKind on a synthetic packet earns
   * only the synthetic-match verdict, never VERIFIED/PASS. */
  const ext = b53.runReproduction(mutated(s => {
    s.actors.auditorKind = "external-human";
  }));
  assert.strictEqual(ext.verdict, "SYNTHETIC-ARITHMETIC-MATCH-ONLY");
  assert.strictEqual(ext.verified, false);
  assert.strictEqual(ext.b7Pass, false);
  for (const claimed of ["verified", "pass", "b7-pass",
      "gate-b-pass"])
    assert.throws(() => b53.runReproduction(b53.sealPacket(
      b53.syntheticSections(), undefined, claimed)), /refused/);
});

test("B53 discrepancy is FAIL with both numbers, never hidden", () => {
  const out = b53.runReproduction(mutated(s => {
    s.claimed.kappa = 0.9; s.claimed.brier = 0.1;
  }));
  assert.strictEqual(out.verdict, "FAIL-DISCREPANCY");
  assert.strictEqual(out.discrepancies.length, 2);
  const k = out.discrepancies.find(d => d.metric === "kappa");
  assert.strictEqual(k.claimed, 0.9);
  assert.ok(close(k.recomputed, 0.85));
  const b = out.discrepancies.find(d => d.metric === "brier");
  assert.strictEqual(b.claimed, 0.1);
  assert.ok(close(b.recomputed, 0.17));
});

test("B53 tamper and missing seals refused whole", () => {
  const tampered = b53.syntheticPacket();
  tampered.sections.labels[0][1] = 2;
  assert.throws(() => b53.runReproduction(tampered),
    /seal hash mismatch/);
  const tamperedPred = b53.syntheticPacket();
  tamperedPred.sections.predictions[0].outcome = 0;
  assert.throws(() => b53.runReproduction(tamperedPred),
    /seal hash mismatch/);
  const tamperedManifest = b53.syntheticPacket();
  tamperedManifest.manifest[0].count = 59;
  assert.throws(() => b53.runReproduction(tamperedManifest),
    /refused/);
  const missing = b53.syntheticPacket();
  missing.manifest = missing.manifest.filter(m => m.kind !== "arms");
  assert.throws(() => b53.runReproduction(missing),
    /missing required seal/);
  const noHash = b53.syntheticPacket();
  noHash.manifestHash = "";
  assert.throws(() => b53.runReproduction(noHash), /missing seal/);
  const blankSeal = b53.syntheticPacket();
  blankSeal.manifest[0].sha256 = "not-a-hash";
  assert.throws(() => b53.runReproduction(blankSeal),
    /missing seal refused/);
});

test("B53 weakened bars refused even when resealed", () => {
  assert.strictEqual(b53.BAR_FLOORS.kappaFloorMin, 0.6);
  assert.strictEqual(b53.BAR_FLOORS.cohortMinMin, 48);
  assert.strictEqual(b53.BAR_FLOORS.resolvedMinMin, 50);
  assert.strictEqual(b53.BAR_FLOORS.eceMaxMax, 0.1);
  for (const weaken of [
      s => { s.bars.kappaFloor = 0.4; },
      s => { s.bars.cohortMin = 47; },
      s => { s.bars.resolvedMin = 49; },
      s => { s.bars.eceMax = 0.11; },
      s => { s.bars.armMarginMin = -0.01; },
      s => { s.bars.brierMarginMin = -0.01; },
      s => { s.bars.logLossMarginMin = -0.01; },
      s => { s.bars.tolerance = 0.001; }])
    assert.throws(() => b53.runReproduction(mutated(weaken)),
      /weakened bar refused/);
  /* Stricter bars are accepted (and then honestly not met). */
  const strict = b53.runReproduction(mutated(s => {
    s.bars.kappaFloor = 0.9;
  }));
  assert.strictEqual(strict.barsMet, false);
  assert.strictEqual(strict.barChecks
    .find(x => x.bar === "kappa>=floor").met, false);
});

test("B53 strict step order enforced", () => {
  const s1 = b53.createSession(b53.syntheticPacket());
  assert.throws(() => s1.recomputeKappa(), /out-of-order/);
  const s2 = b53.createSession(b53.syntheticPacket());
  s2.verifySeals();
  assert.throws(() => s2.recomputeArms(), /out-of-order/);
  assert.throws(() => s2.verdict(), /out-of-order/);
  const s3 = b53.createSession(b53.syntheticPacket());
  s3.verifySeals(); s3.recomputeKappa(); s3.recomputeArms();
  assert.throws(() => s3.verdict(), /out-of-order/);
  s3.recomputeCalibration();
  assert.strictEqual(s3.verdict().verdict,
    "ARITHMETIC-MATCH-NOT-INDEPENDENT");
  assert.throws(() => s3.verifySeals(), /out-of-order/);
});

test("B53 same-actor and role collisions refused; same-model capped",
  () => {
    assert.throws(() => b53.runReproduction(mutated(s => {
      s.actors.auditorId = s.actors.implementerId;
    })), /auditor is the implementer/);
    assert.throws(() => b53.runReproduction(mutated(s => {
      s.actors.auditorId = s.actors.labeller2Id;
    })), /not independent/);
    assert.throws(() => b53.runReproduction(mutated(s => {
      s.actors.auditorId = s.actors.adjudicatorId;
    })), /not independent/);
    assert.throws(() => b53.runReproduction(mutated(s => {
      s.actors.labeller2Id = s.actors.labeller1Id;
    })), /role collision/);
    const sameModel = b53.runReproduction(mutated(s => {
      s.actors.auditorKind = "same-model-agent";
    }));
    assert.strictEqual(sameModel.verdict,
      "ARITHMETIC-MATCH-NOT-INDEPENDENT");
    assert.strictEqual(sameModel.independentAuditor, false);
  });

test("B53 selective exclusion refused via partition and counts", () => {
  const s = b53.syntheticSections();
  s.labels = s.labels.slice(0, 50);
  for (const arm of ["learning", "fixed", "sham"])
    s.arms[arm] = s.arms[arm].slice(0, 50);
  s.claimed.cohortN = 50;
  assert.throws(() => b53.runReproduction(b53.sealPacket(s)),
    /partition does not reconcile/);
  const s2 = b53.syntheticSections();
  s2.predictions = s2.predictions.slice(0, 40);
  s2.claimed.resolvedN = 40;
  assert.throws(() => b53.runReproduction(b53.sealPacket(s2)),
    /partition does not reconcile/);
  /* Honest exclusion accounting reconciles: 63 = 60 + 3,
   * 54 = 50 + 3 + 1 in the fixture. */
  const p = b53.syntheticPacket();
  assert.strictEqual(p.declared.cohortDeclared, 63);
  assert.strictEqual(p.declared.predictionsDeclared, 54);
});

test("B53 content fields refused at every level, never echoed", () => {
  const secret = "synthetic-content-must-not-echo";
  const attempts = [
    p => { p.claim = secret; },
    p => { p.sections.claim = secret; },
    p => { p.sections.labels[0] = [0, 1, secret]; },
    p => { p.sections.predictions[0].proposition = secret; },
    p => { p.manifest[0].text = secret; },
    p => { p.declared.cohortExcluded[0].passage = secret; },
    p => { p.sections.actors.auditorId = secret + " with spaces"; },
  ];
  for (const attempt of attempts) {
    const p = b53.syntheticPacket(); attempt(p);
    assert.throws(() => b53.runReproduction(p), e => {
      assert.ok(!e.message.includes(secret),
        "content value echoed in refusal");
      return /refused/.test(e.message);
    });
  }
  const real = b53.syntheticPacket(); real.synthetic = false;
  assert.throws(() => b53.runReproduction(real),
    /synthetic packets only/);
});

test("B53 bars-not-met reported; determinism and non-mutation", () => {
  const s = b53.syntheticSections();
  s.arms.learning = s.labels.map((row, i) =>
    i < 30 ? (row[2] + 1) % 3 : row[2]);
  s.claimed.armAccuracy.learning = 0.5;
  const out = b53.runReproduction(b53.sealPacket(s));
  assert.strictEqual(out.barsMet, false);
  assert.strictEqual(out.discrepancies.length, 0);
  const packet = b53.syntheticPacket();
  const before = JSON.stringify(packet);
  const a = b53.runReproduction(packet);
  const b = b53.runReproduction(b53.syntheticPacket());
  assert.strictEqual(JSON.stringify(packet), before);
  assert.deepStrictEqual(a, b);
  assert.strictEqual(b53.simulate().summary.allPassed, true);
  assert.strictEqual(b53.simulate().summary.total, 21);
  assert.throws(() => b53.simulate({ kappaFloor: 0 }), /refused/);
});

test("B53 CLI exit codes; no write mode in source", () => {
  const tool = path.join(__dirname, "..", "tools",
    "reproduction-dry-run.js");
  const sim = spawnSync(process.execPath, [tool, "simulate"],
    { encoding: "utf8" });
  assert.strictEqual(sim.status, 0);
  assert.strictEqual(JSON.parse(sim.stdout).summary.allPassed, true);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b53-"));
  const good = path.join(dir, "packet.json");
  fs.writeFileSync(good, JSON.stringify(b53.syntheticPacket()));
  const check = spawnSync(process.execPath, [tool, "check", good],
    { encoding: "utf8" });
  assert.strictEqual(check.status, 0);
  const bad = path.join(dir, "bad.json");
  fs.writeFileSync(bad, JSON.stringify(mutated(s => {
    s.claimed.kappa = 0.9;
  })));
  const disc = spawnSync(process.execPath, [tool, "check", bad],
    { encoding: "utf8" });
  assert.strictEqual(disc.status, 1);
  assert.strictEqual(JSON.parse(disc.stdout).verdict,
    "FAIL-DISCREPANCY");
  const usage = spawnSync(process.execPath, [tool],
    { encoding: "utf8" });
  assert.strictEqual(usage.status, 2);
  fs.rmSync(dir, { recursive: true, force: true });
  assert.ok(!/writeFileSync|createWriteStream/.test(toolSrc),
    "tool must have no write mode");
});

test("B53 doc pins: honest real state and hand arithmetic", () => {
  for (const pin of [
      "IMPLEMENTED-UNVERIFIED", "B7", "BLOCKED (evidence)",
      "51/60", "resolved N=0", "labellers unsecured",
      "3.8/5", "FAIL-DISCREPANCY", "kappa = 0.85",
      "0.17", "0.178", "0.513008346290525",
      "0.536324693561845", "never yield VERIFIED",
      "no real records were opened", "not deployed"])
    assert.ok(doc.includes(pin), "doc missing pin: " + pin);
});
