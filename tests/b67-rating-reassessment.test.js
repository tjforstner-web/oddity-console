"use strict";
/* B67 synthetic/counts-only fixtures: no real cohort or queue
 * claim content is read here (counts only: cohort 51/60
 * included, 3 excluded, queue 60, predictions 74=64+5+4+1,
 * resolved N=0, labellers unsecured, anchoring undecided). */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const b67 = require("../tools/rating-reassessment-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/rating-reassessment-b67.md"), "utf8");
const clone = v => JSON.parse(JSON.stringify(v));

test("B67 simulate: all scenarios, honesty pins, determinism", () => {
  const out = b67.simulate();
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  for (const k of ["verified", "independenceProven",
      "labellersSecured", "gatePass", "ratingChange"])
    assert.strictEqual(out[k], false, k + " pinned false");
  assert.match(out.notice, /SYNTHETIC/);
  assert.match(out.rating, /3\.8\/5 frozen/);
  assert.strictEqual(out.b19CriteriaStatus,
    "proposed-not-owner-approved");
  assert.strictEqual(out.summary.allPassed, true,
    JSON.stringify(out.scenarios.filter(s => !s.pass)));
  assert.strictEqual(out.summary.total, 61);
  assert.deepStrictEqual(b67.simulate(), out);
  assert.ok(!/BARROW/.test(JSON.stringify(out)));
});

test("B67 hand-verified fixture arithmetic", () => {
  /* Independent hand computation, not via the tool:
   * Path A 63=60+3; margins 48-39=9, 48-36=12; multiplicity
   * floor(log2 4)+1=3; required 3+3=6.
   * Path B resolved 24>=20; Brier diff 0.178-0.170=0.008.
   * Replication margins 47-38=9, 47-35=12; multiplicity
   * floor(log2 4)+0=2; required 3+2=5; overlap 0.
   * Prediction50 64+5+4+1=74; resolved 52>=50; log-loss diff
   * 0.5363-0.5130=0.0233; ECE 0.06<=0.10; miss 0.18<=0.25.
   * Kappa 54+6=60, 0.6806>=0.60. */
  assert.strictEqual(48 - 39, 9);
  assert.strictEqual(48 - 36, 12);
  assert.strictEqual(Math.floor(Math.log2(4)) + 1, 3);
  assert.strictEqual(47 - 38, 9);
  assert.strictEqual(47 - 35, 12);
  assert.strictEqual(Math.floor(Math.log2(4)) + 0, 2);
  assert.strictEqual(64 + 5 + 4 + 1, 74);
  assert.strictEqual(Number((0.178 - 0.17).toFixed(4)), 0.008);
  assert.strictEqual(Number((0.5363 - 0.513).toFixed(4)), 0.0233);
  assert.strictEqual(54 + 6, 60);
  const out = b67.evaluate(b67.buildRecord({
    claimedTier: "4.5-proposed-synthetic" }));
  assert.strictEqual(out.supportedTier,
    "4.5-proposed-synthetic");
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  assert.strictEqual(out.ratingChange, false);
  assert.match(out.rating, /3\.8\/5 frozen/);
  assert.strictEqual(out.pathA.met, true);
  assert.strictEqual(out.pathB.met, true);
  assert.strictEqual(out.legs45Met, true);
  for (const k of b67.LEGS)
    assert.strictEqual(out.legs[k].status, "PASS-SYNTHETIC", k);
  assert.strictEqual(out.legs.cohortArm.metrics.marginVsFixed, 9);
  assert.strictEqual(out.legs.cohortArm.metrics.requiredMargin, 6);
  assert.strictEqual(
    out.legs.replicationCohort.metrics.requiredMargin, 5);
  assert.strictEqual(out.legs.prediction20.metrics.brierDiff,
    0.008);
  assert.strictEqual(out.legs.prediction50.metrics.logLossDiff,
    0.0233);
});

test("B67 real state: tier 3.8, every leg blocked and named", () => {
  const out = b67.evaluate(b67.realStateRecord());
  assert.strictEqual(out.supportedTier, "3.8");
  assert.match(out.supportedRating, /only 3\.8/);
  assert.deepStrictEqual(out.blockedLegs, b67.LEGS);
  assert.deepStrictEqual(out.failedLegs, []);
  assert.strictEqual(out.pathA.met, false);
  assert.strictEqual(out.pathB.met, false);
  assert.match(out.legs.cohortArm.reasons.join(" "),
    /counts-only|counts alone/);
  assert.match(out.legs.prediction20.reasons.join(" "),
    /eligible resolved N=0/);
  assert.match(out.legs.kappaLabeller.reasons.join(" "),
    /labellers unsecured/);
  assert.match(out.legs.anchoring.reasons.join(" "),
    /A7 owner decision/);
  assert.match(out.legs.productGate.reasons.join(" "),
    /physical-device UAT not done/);
});

test("B67 4.0 either path; near-misses cap at min(evidence)", () => {
  const happy = b67.buildRecord({});
  const tier = fn => {
    const r = clone(happy);
    fn(r);
    b67.resealAll(r);
    return b67.evaluate(r).supportedTier;
  };
  /* Path B alone (cohort beats fixed, not sham) => 4.0. */
  assert.strictEqual(tier(r => {
    r.legs.cohortArm.shamCorrect = 46;
    r.legs.cohortArm.claimedMarginVsSham = 2;
    for (const k of b67.LEGS_45) r.legs[k] = null;
  }), "4.0-synthetic");
  /* Both paths near-miss (sham margin 2<6; N=19<20) => 3.8. */
  assert.strictEqual(tier(r => {
    r.legs.cohortArm.shamCorrect = 46;
    r.legs.cohortArm.claimedMarginVsSham = 2;
    r.legs.prediction20.resolvedN = 19;
    r.legs.prediction20.eligibleResolvedN = 19;
  }), "3.8");
  /* Comparator wins Path B and cohort blocked => 3.8. */
  assert.strictEqual(tier(r => {
    r.legs.cohortArm = null;
    r.legs.prediction20.brier = 0.19;
  }), "3.8");
  /* Any single 4.5 leg down caps at 4.0, never compensates. */
  for (const k of b67.LEGS_45)
    assert.strictEqual(
      tier(r => { r.legs[k] = null; }), "4.0-synthetic", k);
  /* Kappa near-miss 0.59 caps at 4.0 despite all else met. */
  assert.strictEqual(tier(r => {
    r.legs.kappaLabeller.kappa = 0.59;
    r.legs.kappaLabeller.claimedKappa = 0.59;
  }), "4.0-synthetic");
});

test("B67 synthetic/mixed/operator-coded never countable", () => {
  const happy = b67.buildRecord({});
  for (const kind of ["synthetic", "mixed", "operator-coded",
      "counts-only"]) {
    const r = clone(happy);
    r.legs.cohortArm.evidenceKind = kind;
    r.legs.prediction20.evidenceKind = kind;
    b67.resealAll(r);
    const out = b67.evaluate(r);
    assert.strictEqual(out.supportedTier, "3.8", kind);
    assert.strictEqual(out.legs.cohortArm.status, "BLOCKED");
    assert.match(out.legs.cohortArm.reasons.join(" "),
      /never countable/);
  }
});

test("B67 weakened bars / vocabulary / honesty refused resealed",
  () => {
    const happy = b67.buildRecord({});
    const cases = [
      [r => { r.bars.cohortMin = 47; }, /weakened bar refused/],
      [r => { r.bars.resolved20Min = 19; },
        /weakened bar refused/],
      [r => { r.bars.resolved50Min = 49; },
        /weakened bar refused/],
      [r => { r.bars.kappaFloor = 0.59; },
        /weakened bar refused/],
      [r => { r.bars.eceMax = 0.11; }, /weakened bar refused/],
      [r => { r.bars.bucketMissMax = 0.26; },
        /weakened bar refused/],
      [r => { r.bars.brierMarginMin = -0.01; },
        /weakened bar refused/],
      [r => { r.legs.cohortArm.claim = "x"; },
        /content-bearing field/],
      [r => { r.ratingChange = true; }, /honesty claim/],
      [r => { r.claimedTier = "4.5"; }, /vocabulary is capped/],
      [r => { r.claimedTier = "4.2"; }, /vocabulary is capped/],
      [r => { r.b19CriteriaStatus = "owner-approved"; },
        /proposed, not owner-approved/],
      [r => { r.synthetic = false; }, /non-synthetic/],
    ];
    for (const [fn, re] of cases) {
      const r = clone(happy);
      fn(r);
      b67.resealAll(r);
      assert.throws(() => b67.evaluate(r), re);
    }
    const tampered = clone(happy);
    tampered.legs.prediction50.resolvedN = 60;
    assert.throws(() => b67.evaluate(tampered),
      /legHash mismatch/);
  });

test("B67 selective exclusion and claimed-tier discrepancy", () => {
  const happy = b67.buildRecord({});
  const cases = [
    [r => { r.legs.cohortArm.declaredCases = 62; },
      "cohortArm"],
    [r => { r.legs.prediction20.flagged = 4; },
      "prediction20"],
    [r => { r.legs.prediction50.flagged = 4; },
      "prediction50"],
    [r => { r.legs.kappaLabeller.abstentionPairs = 5; },
      "kappaLabeller"],
  ];
  for (const [fn, leg] of cases) {
    const r = clone(happy);
    fn(r);
    b67.resealAll(r);
    const out = b67.evaluate(r);
    assert.strictEqual(out.legs[leg].status, "FAIL", leg);
    assert.match(out.legs[leg].reasons.join(" "),
      /selective exclusion/);
  }
  const r = b67.realStateRecord();
  r.claimedTier = "4.0-synthetic";
  const out = b67.evaluate(r);
  assert.strictEqual(out.verdict, "FAIL-DISCREPANCY");
  assert.strictEqual(out.supportedTier, "3.8");
  assert.ok(out.discrepancies.some(d =>
    d.metric === "claimedTier" && d.recomputed === "3.8"));
});

test("B67 CLI simulate exits 0; doc states real blocked state",
  () => {
    const res = spawnSync(process.execPath,
      [path.join(__dirname, "..", "tools",
        "rating-reassessment-dry-run.js"), "simulate"],
      { encoding: "utf8" });
    assert.strictEqual(res.status, 0, res.stderr);
    const out = JSON.parse(res.stdout);
    assert.strictEqual(out.summary.allPassed, true);
    assert.strictEqual(out.summary.total, 61);
    assert.match(doc, /51\/60/);
    assert.match(doc, /resolved\s+N=0/);
    assert.match(doc, /SYNTHETIC-ONLY/);
    assert.match(doc, /3\.8\/5 frozen/);
    assert.match(doc, /proposed, not owner-approved/);
    assert.ok(!/BARROW/.test(doc));
  });
