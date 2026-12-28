"use strict";
/* B65 synthetic/counts-only fixtures: no real cohort or queue
 * claim content is read here (counts only: cohort 51/60
 * included, 3 excluded, queue 60, predictions 74=64+5+4+1,
 * resolved N=0, labellers unsecured). */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const b65 = require("../tools/gate-b-verdict-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/gate-b-verdict-b65.md"), "utf8");
const clone = v => JSON.parse(JSON.stringify(v));

test("B65 simulate: all scenarios, honesty pins, determinism", () => {
  const out = b65.simulate();
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  for (const k of ["verified", "independenceProven",
      "labellersSecured", "gatePass", "ratingChange"])
    assert.strictEqual(out[k], false, k + " pinned false");
  assert.match(out.notice, /SYNTHETIC/);
  assert.match(out.gateB, /FAIL\/BLOCKED/);
  assert.match(out.rating, /3\.8\/5 frozen/);
  assert.strictEqual(out.summary.allPassed, true,
    JSON.stringify(out.scenarios.filter(s => !s.pass)));
  assert.strictEqual(out.summary.total, 48);
  assert.deepStrictEqual(b65.simulate(), out);
  assert.ok(!/BARROW/.test(JSON.stringify(out)));
});

test("B65 hand-verified full-pass arithmetic", () => {
  /* Independent hand computation, not via the tool:
   * cohort 63=60+3; margins 48-39=9, 48-36=12;
   * multiplicity floor(log2 4)+1=2+1=3; required 3+3=6.
   * kappa 54+6=60, 0.6806>=0.60. Predictions 64+5+4+1=74;
   * resolved 52>=50; Brier diff 0.178-0.170=0.008;
   * log-loss diff 0.5363-0.5130=0.0233. */
  assert.strictEqual(60 + 3, 63);
  assert.strictEqual(48 - 39, 9);
  assert.strictEqual(48 - 36, 12);
  assert.strictEqual(Math.floor(Math.log2(4)) + 1, 3);
  assert.strictEqual(54 + 6, 60);
  assert.strictEqual(64 + 5 + 4 + 1, 74);
  assert.strictEqual(Number((0.178 - 0.17).toFixed(4)), 0.008);
  assert.strictEqual(Number((0.5363 - 0.513).toFixed(4)), 0.0233);
  const out = b65.evaluateVerdict(b65.buildRecord({
    claimedGateVerdict: "SYNTHETIC-ALL-LEGS-MET" }));
  assert.strictEqual(out.gateVerdict, "SYNTHETIC-ALL-LEGS-MET");
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  assert.deepStrictEqual(out.failedLegs, []);
  assert.deepStrictEqual(out.blockedLegs, []);
  for (const k of b65.LEGS)
    assert.strictEqual(out.legs[k].status, "PASS-SYNTHETIC", k);
  assert.strictEqual(out.legs.cohortArm.metrics.marginVsFixed, 9);
  assert.strictEqual(out.legs.cohortArm.metrics.marginVsSham, 12);
  assert.strictEqual(
    out.legs.cohortArm.metrics.multiplicityAdjustment, 3);
  assert.strictEqual(out.legs.cohortArm.metrics.requiredMargin, 6);
  assert.strictEqual(out.legs.prediction.metrics.gate20, true);
  assert.strictEqual(out.legs.prediction.metrics.gate50, true);
  assert.strictEqual(out.legs.prediction.metrics.brierDiff, 0.008);
  assert.strictEqual(out.legs.prediction.metrics.logLossDiff,
    0.0233);
  for (const k of ["verified", "gatePass", "ratingChange"])
    assert.strictEqual(out[k], false, k + " pinned false even " +
      "when all synthetic legs met");
});

test("B65 real state evaluates BLOCKED with all legs named", () => {
  const out = b65.evaluateVerdict(b65.realStateRecord());
  assert.strictEqual(out.gateVerdict, "FAIL/BLOCKED");
  assert.deepStrictEqual(out.blockedLegs, b65.LEGS);
  assert.deepStrictEqual(out.failedLegs, []);
  assert.match(out.legs.cohortArm.reasons.join(" "),
    /counts alone never pass/);
  assert.match(out.legs.kappaLabeller.reasons.join(" "),
    /labellers unsecured/);
  assert.match(out.legs.prediction.reasons.join(" "),
    /resolved N=0/);
  assert.match(out.legs.prediction.reasons.join(" "), /gate50/);
  assert.match(out.legs.independence.reasons.join(" "),
    /no independent/);
  assert.match(out.legs.anchoring.reasons.join(" "),
    /no external anchoring/);
  assert.strictEqual(out.legs.prediction.metrics.partitionSum, 74);
  assert.strictEqual(out.legs.prediction.metrics.gate20, false);
  assert.strictEqual(out.gatePass, false);
});

test("B65 non-compensatory: any one leg down blocks overall", () => {
  const happy = b65.buildRecord({});
  for (const k of b65.LEGS) {
    const r = clone(happy);
    r.legs[k] = null;
    b65.resealAll(r);
    const out = b65.evaluateVerdict(r);
    assert.strictEqual(out.gateVerdict, "FAIL/BLOCKED", k);
    assert.ok(out.blockedLegs.indexOf(k) >= 0, k + " named");
    assert.strictEqual(out.nonCompensatory, true);
  }
  /* Four perfect legs cannot compensate a failed fifth. */
  const r = clone(happy);
  r.legs.prediction.brier = 0.2;
  b65.resealAll(r);
  const out = b65.evaluateVerdict(r);
  assert.strictEqual(out.gateVerdict, "FAIL/BLOCKED");
  assert.deepStrictEqual(out.failedLegs, ["prediction"]);
});

test("B65 weakened bars / content / honesty refused resealed", () => {
  const happy = b65.buildRecord({});
  const cases = [
    [r => { r.bars.kappaFloor = 0.4; }, /weakened bar refused/],
    [r => { r.bars.resolvedMin = 20; }, /weakened bar refused/],
    [r => { r.bars.cohortMin = 47; }, /weakened bar refused/],
    [r => { r.bars.armMarginMin = 2; }, /weakened bar refused/],
    [r => { r.legs.cohortArm.claim = "x"; },
      /content-bearing field/],
    [r => { r.gatePass = true; }, /honesty claim/],
    [r => { r.claimedGateVerdict = "PASS"; },
      /vocabulary is capped/],
    [r => { r.synthetic = false; }, /non-synthetic/],
  ];
  for (const [fn, re] of cases) {
    const r = clone(happy);
    fn(r);
    b65.resealAll(r);
    assert.throws(() => b65.evaluateVerdict(r), re);
  }
  const tampered = clone(happy);
  tampered.legs.prediction.resolvedN = 60;
  assert.throws(() => b65.evaluateVerdict(tampered),
    /legHash mismatch/);
});

test("B65 selective exclusion and discrepancy fail legs", () => {
  const happy = b65.buildRecord({});
  const cases = [
    [r => { r.legs.cohortArm.declaredCases = 62; }, "cohortArm"],
    [r => { r.legs.kappaLabeller.abstentionPairs = 5; },
      "kappaLabeller"],
    [r => { r.legs.prediction.flagged = 4; }, "prediction"],
  ];
  for (const [fn, leg] of cases) {
    const r = clone(happy);
    fn(r);
    b65.resealAll(r);
    const out = b65.evaluateVerdict(r);
    assert.strictEqual(out.legs[leg].status, "FAIL", leg);
    assert.match(out.legs[leg].reasons.join(" "),
      /selective exclusion/);
    assert.strictEqual(out.gateVerdict, "FAIL/BLOCKED");
  }
  const r = clone(happy);
  r.claimedGateVerdict = "FAIL/BLOCKED";
  const out = b65.evaluateVerdict(r);
  assert.strictEqual(out.verdict, "FAIL-DISCREPANCY");
  assert.ok(out.discrepancies.some(d =>
    d.metric === "claimedGateVerdict"));
});

test("B65 CLI simulate exits 0; doc states real blocked state", () => {
  const res = spawnSync(process.execPath,
    [path.join(__dirname, "..", "tools",
      "gate-b-verdict-dry-run.js"), "simulate"],
    { encoding: "utf8" });
  assert.strictEqual(res.status, 0, res.stderr);
  const out = JSON.parse(res.stdout);
  assert.strictEqual(out.summary.allPassed, true);
  assert.match(doc, /Gate B FAIL\/BLOCKED/);
  assert.match(doc, /51\/60/);
  assert.match(doc, /74 = 64 \+ 5 \+ 4 \+ 1/);
  assert.match(doc, /SYNTHETIC-ONLY/);
  assert.match(doc, /3\.8\/5 frozen/);
  assert.ok(!/BARROW/.test(doc));
});
