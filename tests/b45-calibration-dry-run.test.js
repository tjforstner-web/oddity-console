"use strict";
/* B45 synthetic fixtures only: no real ledger, cohort or queue
 * content is read here. Every expected number below is computed
 * by hand in the comments (fractions / named logarithms) before
 * being asserted, so the test does not merely echo the tool. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const dry = require("../tools/calibration-scoring-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/calibration-scoring-dry-run-b45.md"), "utf8");

let seq = 0;
function id() { return (++seq).toString(16).padStart(12, "0"); }
function rec(over) {
  return Object.assign({ idHash: id(), p: 0.5, comparatorP: 0.4,
    outcome: 1, disposition: "scored", gateCountable: true },
    over || {});
}
function input(records, over) {
  return Object.assign({ totalLocked: records.length,
    unresolvedCount: 0, records }, over || {});
}
function close(actual, expected, label) {
  assert.ok(typeof actual === "number" &&
    Math.abs(actual - expected) < 1e-12,
    label + ": " + actual + " !== " + expected);
}
function refusedWith(inp, re) {
  const out = dry.scoreDryRun(inp);
  assert.strictEqual(out.ok, false, JSON.stringify(out.errors));
  assert.strictEqual(out.status, "refused");
  assert.strictEqual(out.engineAllScored, null);
  assert.strictEqual(out.comparatorGate, null);
  assert.strictEqual(out.calibration, null);
  assert.strictEqual(out.gateClaimBlocked, true);
  assert.ok(out.errors.some(e => re.test(e)),
    "errors " + JSON.stringify(out.errors) + " !~ " + re);
  return out;
}

/* Hand fixture 1, one gate record per B19 bucket:
 *   p .10 c .20 y1 | p .30 c .40 y0 | p .50 c .50 y1 (documented
 *   0.50, unflagged) | p .70 c .60 y1 | p .90 c .80 y0
 * Engine Brier: (.81+.09+.25+.09+.81)/5 = 2.05/5 = 0.41.
 * Comparator Brier: (.64+.16+.25+.16+.64)/5 = 1.85/5 = 0.37
 *   (comparator beats engine here; the tool must say so).
 * Engine log-loss: (-ln.1 -ln.7 -ln.5 -ln.7 -ln.1)/5 with
 *   -ln.1=2.302585092994046, -ln.7=0.356674943938732,
 *   -ln.5=0.693147180559945 -> 6.011667254425501/5
 *   = 1.202333450885100.
 * Comparator log-loss: (-ln.2 -ln.6 -ln.5 -ln.6 -ln.2)/5 with
 *   -ln.2=1.609437912434100, -ln.6=0.510825623765991
 *   -> 4.933674252960127/5 = 0.986734850592025.
 * Buckets n=1 each, gaps |.1-1|=.9, |.3-0|=.3, |.5-1|=.5,
 *   |.7-1|=.3, |.9-0|=.9; ECE = 2.9/5 = 0.58. */
test("hand fixture 1: Brier/log-loss/buckets/ECE, comparator wins", () => {
  const rows = [
    rec({ p: 0.10, comparatorP: 0.20, outcome: 1 }),
    rec({ p: 0.30, comparatorP: 0.40, outcome: 0 }),
    rec({ p: 0.50, comparatorP: 0.50, outcome: 1 }),
    rec({ p: 0.70, comparatorP: 0.60, outcome: 1 }),
    rec({ p: 0.90, comparatorP: 0.80, outcome: 0 }),
  ];
  const out = dry.scoreDryRun(input(rows));
  assert.strictEqual(out.ok, true, JSON.stringify(out.errors));
  assert.strictEqual(out.status, "scored");
  assert.strictEqual(out.gateClaimBlocked, false);
  assert.deepStrictEqual(out.counts, {
    totalLocked: 5, unresolved: 0, records: 5, scored: 5,
    void: 0, tie: 0, voidTie: 0, gateCountableScored: 5,
    nonGateScored: 0, calibrationN: 5, comparatorGateN: 5,
    comparatorExcludedFromGate: 0, comparatorMissingGate: 0,
    comparatorFlaggedGate: 0, comparatorExcludedAllScored: 0,
  });
  close(out.engineAllScored.brier, 0.41, "engine brier");
  close(out.engineAllScored.logLoss, 1.202333450885100, "engine ll");
  close(out.comparatorGate.engine.brier, 0.41, "paired engine brier");
  close(out.comparatorGate.comparator.brier, 0.37, "comp brier");
  close(out.comparatorGate.comparator.logLoss,
    0.986734850592025, "comp ll");
  assert.strictEqual(out.comparatorGate.beatsOnBrier, false);
  assert.strictEqual(out.comparatorGate.beatsOnLogLoss, false);
  assert.strictEqual(out.comparatorGate.beatsBoth, false);
  assert.deepStrictEqual(out.calibration.buckets.map(b =>
    [b.label, b.n, b.meanForecast, b.observedFrequency]),
    [["[0.02,0.20)", 1, 0.1, 1], ["[0.20,0.40)", 1, 0.3, 0],
     ["[0.40,0.60)", 1, 0.5, 1], ["[0.60,0.80)", 1, 0.7, 1],
     ["[0.80,0.98]", 1, 0.9, 0]]);
  close(out.calibration.ece, 0.58, "ECE");
  assert.strictEqual(
    out.calibration.proposedBars.eceWithinProposedBar, false);
  assert.strictEqual(out.thresholds.gate20.countMet, false);
  assert.strictEqual(out.thresholds.gate50.countMet, false);
});

/* Hand fixture 2, bucket aggregation + lower-inclusive boundaries:
 *   p .80 c .60 y1 | p .90 c .60 y1 | p .10 c .40 y0 |
 *   p .20 c .40 y0  (p=.20 lands in [0.20,0.40), p=.80 in
 *   [0.80,0.98]; [0.40,0.60) and [0.60,0.80) stay empty)
 * Engine Brier: (.04+.01+.01+.04)/4 = 0.10/4 = 0.025.
 * Comparator Brier: (.16*4)/4 = 0.16.
 * Engine log-loss: (-ln.8 -ln.9 -ln.9 -ln.8)/4,
 *   -ln.8=0.223143551314210, -ln.9=0.105360515657826
 *   -> 0.657008133944072/4 = 0.164252033486018.
 * Comparator log-loss: every term is -ln.6 = 0.510825623765991.
 * ECE: bucket gaps .1 (n1), .2 (n1), top bucket mean .85 vs
 *   observed 1 gap .15 (n2): (0.1+0.2+2*0.15)/4 = 0.6/4 = 0.15. */
test("hand fixture 2: engine beats comparator, empty buckets shown", () => {
  const rows = [
    rec({ p: 0.80, comparatorP: 0.60, outcome: 1 }),
    rec({ p: 0.90, comparatorP: 0.60, outcome: 1 }),
    rec({ p: 0.10, comparatorP: 0.40, outcome: 0 }),
    rec({ p: 0.20, comparatorP: 0.40, outcome: 0 }),
  ];
  const out = dry.scoreDryRun(input(rows));
  assert.strictEqual(out.ok, true, JSON.stringify(out.errors));
  close(out.comparatorGate.engine.brier, 0.025, "engine brier");
  close(out.comparatorGate.comparator.brier, 0.16, "comp brier");
  close(out.comparatorGate.engine.logLoss, 0.164252033486018,
    "engine ll");
  close(out.comparatorGate.comparator.logLoss, 0.510825623765991,
    "comp ll");
  assert.strictEqual(out.comparatorGate.beatsBoth, true);
  const b = out.calibration.buckets;
  assert.deepStrictEqual(b.map(x => x.n), [1, 1, 0, 0, 2]);
  assert.strictEqual(b[2].meanForecast, null);
  assert.strictEqual(b[2].observedFrequency, null);
  assert.strictEqual(b[2].absGap, null);
  close(b[4].meanForecast, 0.85, "top bucket mean");
  close(b[4].observedFrequency, 1, "top bucket observed");
  close(out.calibration.ece, 0.15, "ECE");
});

/* Partition fixture: 2 paired gate records (p .8 c .6 y1 twice),
 * 1 gate flagged-default-0.50 (p .5 c .5 flagged y0), 1 gate
 * missing comparator (p .5 c null y1), 1 non-gate scored
 * (p .1 c .9 y0), 1 void, 1 tie, 2 declared unresolved.
 * totalLocked 9 = 5 scored + 1 void + 1 tie + 2 unresolved.
 * Paired gate (same 2 records): engine Brier .04, comparator
 * .16, engine ll -ln.8, comparator ll -ln.6; beats both but the
 * gate claim is blocked (unresolved + comparator exclusions).
 * All-scored engine Brier: (.04+.04+.25+.25+.01)/5 = .59/5 = .118.
 * Calibration over 4 gate records: [0.40,0.60) n2 mean .5 obs .5
 * gap 0; [0.80,0.98] n2 mean .8 obs 1 gap .2;
 * ECE = (2*0 + 2*0.2)/4 = 0.10, exactly the proposed bar. */
test("partition: flagged/missing/non-gate/void/tie/unresolved", () => {
  const rows = [
    rec({ p: 0.8, comparatorP: 0.6, outcome: 1 }),
    rec({ p: 0.8, comparatorP: 0.6, outcome: 1 }),
    rec({ p: 0.5, comparatorP: 0.5, comparatorDefault050: true,
      outcome: 0 }),
    rec({ p: 0.5, comparatorP: null, outcome: 1 }),
    rec({ p: 0.1, comparatorP: 0.9, outcome: 0,
      gateCountable: false }),
    rec({ p: 0.7, comparatorP: 0.6, outcome: null,
      disposition: "void", gateCountable: false }),
    rec({ outcome: undefined, disposition: "tie",
      gateCountable: false }),
  ];
  const out = dry.scoreDryRun(
    { totalLocked: 9, unresolvedCount: 2, records: rows });
  assert.strictEqual(out.ok, true, JSON.stringify(out.errors));
  assert.deepStrictEqual(out.counts, {
    totalLocked: 9, unresolved: 2, records: 7, scored: 5,
    void: 1, tie: 1, voidTie: 2, gateCountableScored: 4,
    nonGateScored: 1, calibrationN: 4, comparatorGateN: 2,
    comparatorExcludedFromGate: 2, comparatorMissingGate: 1,
    comparatorFlaggedGate: 1, comparatorExcludedAllScored: 2,
  });
  close(out.engineAllScored.brier, 0.118, "all-scored brier");
  assert.strictEqual(out.comparatorGate.n, 2);
  close(out.comparatorGate.engine.brier, 0.04, "paired engine");
  close(out.comparatorGate.comparator.brier, 0.16, "paired comp");
  close(out.comparatorGate.engine.logLoss, 0.223143551314210,
    "paired engine ll");
  close(out.comparatorGate.comparator.logLoss, 0.510825623765991,
    "paired comp ll");
  assert.strictEqual(out.comparatorGate.beatsBoth, true);
  assert.strictEqual(out.gateClaimBlocked, true);
  assert.ok(out.gateBlockReasons.some(r => /unresolved/.test(r)));
  assert.ok(out.gateBlockReasons.some(r =>
    /excluded from the comparator gate/.test(r)));
  close(out.calibration.ece, 0.10, "ECE at proposed bar");
  assert.strictEqual(
    out.calibration.proposedBars.eceWithinProposedBar, true);
  assert.strictEqual(out.warnings.length, 2);
});

test("empty scored set is unscored N=0, never 0.0", () => {
  const rows = [
    rec({ outcome: null, disposition: "void", gateCountable: false }),
    rec({ outcome: null, disposition: "tie", gateCountable: false }),
  ];
  const out = dry.scoreDryRun(
    { totalLocked: 3, unresolvedCount: 1, records: rows });
  assert.strictEqual(out.ok, true);
  assert.strictEqual(out.status, "unscored");
  assert.strictEqual(out.counts.scored, 0);
  assert.deepStrictEqual(out.engineAllScored,
    { n: 0, brier: null, logLoss: null });
  assert.strictEqual(out.comparatorGate.n, 0);
  assert.strictEqual(out.comparatorGate.beatsBoth, null);
  assert.strictEqual(out.calibration.ece, null);
  assert.ok(out.calibration.buckets.every(b => b.n === 0 &&
    b.meanForecast === null));
  assert.strictEqual(out.gateClaimBlocked, true);
  const zero = dry.scoreDryRun(
    { totalLocked: 0, unresolvedCount: 0, records: [] });
  assert.strictEqual(zero.status, "unscored");
  assert.strictEqual(zero.engineAllScored.brier, null);
});

/* Epsilon clip, hand values: comparatorP 0.0005 with outcome 1
 * clips q to 0.001, so log-loss = -ln(0.001) = 6.907755278982137,
 * while Brier stays unclipped: (0.0005-1)^2 = 0.99900025. */
test("log-loss epsilon clip documented and exact; Brier unclipped", () => {
  assert.strictEqual(dry.EPSILON, 0.001);
  const out = dry.scoreDryRun(input([
    rec({ p: 0.5, comparatorP: 0.0005, outcome: 1 })]));
  assert.strictEqual(out.ok, true, JSON.stringify(out.errors));
  close(out.comparatorGate.comparator.logLoss, 6.907755278982137,
    "clipped ll");
  close(out.comparatorGate.comparator.brier, 0.99900025,
    "unclipped brier");
  const mirror = dry.scoreDryRun(input([
    rec({ p: 0.5, comparatorP: 0.9995, outcome: 0 })]));
  close(mirror.comparatorGate.comparator.logLoss, 6.907755278982137,
    "clipped ll mirror");
});

test("refuses out-of-range / non-finite p and comparatorP", () => {
  for (const p of [0, 1, -0.1, 1.1, NaN, Infinity, -Infinity,
      "0.5", null, undefined, true])
    refusedWith(input([rec({ p })]), /scored p must be finite/);
  for (const comparatorP of [0, 1, NaN, Infinity, "0.4", true])
    refusedWith(input([rec({ comparatorP })]),
      /comparatorP must be finite/);
  /* Gate p outside the locked grading range / B19 buckets. */
  refusedWith(input([rec({ p: 0.01 })]), /grading range/);
  refusedWith(input([rec({ p: 0.99 })]), /grading range/);
  /* Boundaries 0.02 and 0.98 are inside; non-gate p may exceed. */
  assert.strictEqual(dry.scoreDryRun(input([
    rec({ p: 0.02, outcome: 0 }), rec({ p: 0.98, outcome: 1 }),
  ])).ok, true);
  assert.strictEqual(dry.scoreDryRun(input([
    rec({ p: 0.99, gateCountable: false })])).ok, true);
});

test("refuses bad outcomes, void/tie outcome or gate counting", () => {
  for (const outcome of [2, -1, 0.5, "1", true, null, undefined])
    refusedWith(input([rec({ outcome })]),
      /scored outcome must be exactly 0 or 1/);
  refusedWith(input([rec({ disposition: "void", outcome: 0,
    gateCountable: false })]), /carrying an outcome/);
  refusedWith(input([rec({ disposition: "tie", outcome: 1,
    gateCountable: false })]), /carrying an outcome/);
  refusedWith(input([rec({ disposition: "void", outcome: null,
    gateCountable: true })]), /counted in gate N/);
  refusedWith(input([rec({ disposition: "excluded" })]),
    /disposition must be/);
});

test("refuses selective exclusion and undeclared partition", () => {
  const rows = [rec({}), rec({ outcome: 0 })];
  refusedWith({ totalLocked: 3, unresolvedCount: 0, records: rows },
    /partition does not reconcile/);
  refusedWith({ totalLocked: 1, unresolvedCount: 0, records: rows },
    /partition does not reconcile/);
  refusedWith({ unresolvedCount: 0, records: rows },
    /totalLocked must be declared/);
  refusedWith({ totalLocked: 2, records: rows },
    /unresolvedCount must be declared/);
  refusedWith({ totalLocked: 2.5, unresolvedCount: 0, records: rows },
    /totalLocked must be declared/);
  refusedWith({ totalLocked: 2, unresolvedCount: -1, records: rows },
    /unresolvedCount must be declared/);
  refusedWith(null, /input is not an object/);
  refusedWith({ totalLocked: 0, unresolvedCount: 0, records: {},
    }, /records must be an array/);
  refusedWith(Object.assign(input(rows), { note: "x" }),
    /unknown field note/);
});

test("refuses duplicate/bad idHash, unknown fields, bad flags", () => {
  const a = rec({}); const b = rec({ idHash: a.idHash, outcome: 0 });
  refusedWith(input([a, b]), /duplicate idHash/);
  for (const idHash of ["xyz", "ABCDEF012345", "0123456789ab0",
      "", 42, undefined])
    refusedWith(input([rec({ idHash })]), /idHash must be/);
  refusedWith(input([rec({ proposition: "secret text" })]),
    /unknown field proposition/);
  refusedWith(input([rec({ gateCountable: undefined })]),
    /gateCountable must be an explicit boolean/);
  refusedWith(input([rec({ gateCountable: "yes" })]),
    /gateCountable must be an explicit boolean/);
  refusedWith(input([rec({ comparatorDefault050: "yes" })]),
    /comparatorDefault050 must be a boolean/);
  refusedWith(input([rec({ comparatorP: 0.6,
    comparatorDefault050: true })]), /inconsistent/);
  /* Flagged with comparator absent is accounted, not refused. */
  const flagged = dry.scoreDryRun(input([
    rec({ comparatorP: undefined, comparatorDefault050: true })]));
  assert.strictEqual(flagged.ok, true);
  assert.strictEqual(flagged.counts.comparatorFlaggedGate, 1);
  assert.strictEqual(flagged.comparatorGate.n, 0);
  assert.strictEqual(flagged.gateClaimBlocked, true);
});

test("partition arithmetic guard refuses inconsistent counts", () => {
  const good = dry.scoreDryRun(input([rec({})])).counts;
  assert.strictEqual(dry.assertPartitionArithmetic(good), true);
  assert.throws(() => dry.assertPartitionArithmetic(
    Object.assign({}, good, { scored: good.scored + 1 })),
    /partition arithmetic refused/);
  assert.throws(() => dry.assertPartitionArithmetic(
    Object.assign({}, good, { comparatorGateN: 99 })),
    /partition arithmetic refused/);
});

test("deterministic, permutation-invariant, non-mutating", () => {
  const rows = [
    rec({ p: 0.13, comparatorP: 0.31, outcome: 1 }),
    rec({ p: 0.87, comparatorP: 0.62, outcome: 0 }),
    rec({ p: 0.44, comparatorP: null, outcome: 1 }),
    rec({ disposition: "void", outcome: null, gateCountable: false }),
  ];
  const inp = { totalLocked: 5, unresolvedCount: 1, records: rows };
  const frozen = JSON.parse(JSON.stringify(inp));
  const first = dry.scoreDryRun(inp);
  const permuted = dry.scoreDryRun({ totalLocked: 5,
    unresolvedCount: 1, records: rows.slice().reverse() });
  assert.deepStrictEqual(permuted, first);
  assert.deepStrictEqual(dry.scoreDryRun(inp), first);
  assert.deepStrictEqual(inp, frozen);
});

test("CLI exit codes: 0 unblocked, 1 blocked/refused, 2 usage", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b45-"));
  const tool = path.join(__dirname, "..", "tools",
    "calibration-scoring-dry-run.js");
  function run(name, payload) {
    const file = path.join(dir, name);
    fs.writeFileSync(file, typeof payload === "string"
      ? payload : JSON.stringify(payload));
    return spawnSync(process.execPath, [tool, "score", file],
      { encoding: "utf8" });
  }
  const okRun = run("ok.json", input([rec({})]));
  assert.strictEqual(okRun.status, 0, okRun.stderr);
  assert.strictEqual(JSON.parse(okRun.stdout).ok, true);
  const blocked = run("blocked.json",
    { totalLocked: 2, unresolvedCount: 1, records: [rec({})] });
  assert.strictEqual(blocked.status, 1);
  assert.strictEqual(JSON.parse(blocked.stdout).gateClaimBlocked, true);
  const bad = run("bad.json", input([rec({ p: 1 })]));
  assert.strictEqual(bad.status, 1);
  assert.strictEqual(JSON.parse(bad.stdout).status, "refused");
  assert.strictEqual(run("junk.json", "{nope").status, 2);
  assert.strictEqual(spawnSync(process.execPath, [tool],
    { encoding: "utf8" }).status, 2);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("doc pins: synthetic only, real N=0, no rating implication", () => {
  for (const pin of [
    "IMPLEMENTED-UNVERIFIED",
    "3.8/5",
    "resolved N=0",
    "synthetic",
    "Completeness is not accuracy",
    "owner methodology approval",
    "never 0.0",
    "no rating implication",
    "[0.02,0.20)",
    "[0.80,0.98]",
    "epsilon = 0.001",
    "same records",
    "selective exclusion",
    "Gate B remains FAIL/BLOCKED",
  ]) assert.ok(doc.includes(pin), "doc missing pin: " + pin);
});
