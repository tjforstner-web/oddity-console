"use strict";
/* B51 synthetic mutation fixtures only: counts and dates copied
 * from the published B49/B50/A88 docs, then mutated. No real
 * cohort, queue, claim, label or ledger content is read here. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const b51 = require("../tools/gate-b-crosscheck.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/gate-b-crosscheck-b51.md"), "utf8");
const src = fs.readFileSync(path.join(__dirname, "..",
  "tools/gate-b-crosscheck.js"), "utf8");

const clone = () =>
  JSON.parse(JSON.stringify(b51.CANONICAL_COUNTS));
function mutated(fn) {
  const input = clone();
  fn(input);
  return b51.crossCheckGateB(input);
}
function refused(fn, pattern) {
  const r = mutated(fn);
  assert.strictEqual(r.ok, false, JSON.stringify(r));
  assert.strictEqual(r.gateB, "FAIL/BLOCKED");
  assert.ok(r.errors.some(e => pattern.test(e)),
    pattern + " not in: " + r.errors.join("; "));
  return r;
}

test("B51 canonical counts cross-check; Gate B FAIL/BLOCKED, blockers named", () => {
  const input = clone();
  const before = JSON.stringify(input);
  const r = b51.crossCheckGateB(input);
  assert.strictEqual(r.ok, true, r.errors.join("; "));
  assert.strictEqual(r.gateB, "FAIL/BLOCKED");
  assert.strictEqual(r.ratingFrozen, "3.8/5");
  assert.strictEqual(r.boundsNotForecasts, true);
  assert.deepStrictEqual(r.blockers.map(b => b.id), [
    "resolved-n-below-gate20", "resolved-n-below-gate50",
    "flagged-records-earn-no-gate-n",
    "refused-seeds-earn-no-gate-n", "cohort-below-target",
    "labellers-unsecured", "queue-ds08-escalated"]);
  const x = r.crossChecked;
  assert.strictEqual(x.b49.total, 74);
  assert.strictEqual(x.b49.documented + x.b49.flagged +
    x.b49.refusedSeeds + x.b49.sourceIneligible, 74);
  assert.strictEqual(x.b49.eligible, 73);
  assert.strictEqual(x.b49.resolvedN, 0);
  assert.strictEqual(x.b49.gate20.buffer, 8);
  assert.strictEqual(x.b49.gate20.earliestDate, "2027-03-13");
  assert.strictEqual(x.b49.gate50.buffer, 14);
  assert.strictEqual(x.b49.gate50.earliestDate, "2027-06-03");
  assert.strictEqual(x.b50.included, 51);
  assert.strictEqual(x.b50.excluded, 3);
  assert.strictEqual(x.b50.toTarget, 9);
  assert.strictEqual(x.b50.minimumMet, true);
  assert.strictEqual(x.b50.minimumSurplus, 3);
  assert.strictEqual(x.b50.earliestBoundDate, "2026-12-29");
  assert.strictEqual(x.b50.phase, "INTAKE_TO_60");
  assert.strictEqual(x.a88.pending, 60);
  assert.strictEqual(x.a88.protected, 57);
  assert.strictEqual(x.a88.unprotected, 3);
  assert.strictEqual(x.a88.expiryCandidates, 0);
  assert.strictEqual(x.a88.netReductionToClear, 11);
  assert.strictEqual(x.a88.minimumFromProtected, 8);
  for (const b of r.blockers) {
    if (/bound/.test(b.detail)) {
      assert.match(b.detail, /bound, not a forecast/);
    }
  }
  assert.strictEqual(JSON.stringify(input), before,
    "input unmutated");
  assert.deepStrictEqual(b51.crossCheckGateB(clone()), r,
    "deterministic");
});

test("B51 B49 partition mutations fail closed", () => {
  refused(i => { i.b49.documented = 63; }, /b49\.total/);
  refused(i => { i.b49.flagged = 4; }, /b49\.total/);
  refused(i => { i.b49.refusedSeeds = 3; }, /b49\.total/);
  refused(i => { i.b49.sourceIneligible = 0; }, /b49\.total/);
  refused(i => { i.b49.total = 75; }, /b49\.total/);
  refused(i => { i.b49.eligible = 74; }, /b49\.eligible/);
  refused(i => { i.b49.eligible = 64; }, /b49\.eligible/);
  refused(i => { i.b49.ownerExcluded = 1; }, /b49\.total/);
  refused(i => { i.b49.resolvedN = 65; },
    /resolvedN .* exceeds documented/);
  refused(i => { delete i.b49.flagged; }, /missing required/);
});

test("B51 gate supply/buffer/date mutations fail closed", () => {
  refused(i => { i.b49.gate20.buffer = 9; }, /gate20\.buffer/);
  refused(i => { i.b49.gate50.buffer = 13; }, /gate50\.buffer/);
  refused(i => { i.b49.gate20.supply = 27; }, /gate20\.buffer/);
  refused(i => { i.b49.gate50.supply = 65; i.b49.gate50.buffer = 15; },
    /gate50\.supply .* exceeds documented/);
  refused(i => { i.b49.gate20.target = 19; i.b49.gate20.buffer = 9; },
    /gate20\.target \(B49 constant\)/);
  refused(i => { i.b49.gate50.target = 49; i.b49.gate50.buffer = 15; },
    /gate50\.target \(B49 constant\)/);
  refused(i => { i.b49.gate20.earliestDate = "2027-06-03"; },
    /out of order/);
  refused(i => { i.b49.gate20.earliestDate = "2026-12-28"; },
    /bound in the past/);
  refused(i => { i.b49.gate50.earliestDate = "2027-02-30"; },
    /valid YYYY-MM-DD/);
  refused(i => {
    i.b49.gate20.supply = 64; i.b49.gate20.buffer = 44;
    i.b49.gate50.supply = 63; i.b49.gate50.buffer = 13;
  }, /gate20\.supply exceeds/);
});

test("B51 B50 cohort mutations fail closed via B50 reuse", () => {
  refused(i => { i.b50.included = 52; }, /intakeRecords/);
  refused(i => { i.b50.excluded = 4; }, /intakeRecords/);
  refused(i => { i.b50.intakeRecords = 55; }, /intakeRecords/);
  refused(i => { i.b50.toTarget = 8; }, /toTarget \(B50 tool\)/);
  refused(i => { i.b50.minimumMet = false; },
    /minimumMet \(B50 tool\)/);
  refused(i => { i.b50.earliestBoundDate = "2026-12-28"; },
    /earliestBoundDate \(B50 tool bound/);
  refused(i => { i.b50.earliestBoundDate = null; },
    /earliestBoundDate \(B50 tool bound/);
  refused(i => { i.b50.target = 61; }, /b50\.target/);
  refused(i => { i.b50.minimum = 47; }, /b50\.minimum/);
  refused(i => { i.b50.asOf = "2026-13-01"; }, /b50\.asOf/);
  /* A cohort count that moves consistently must also move the
   * A88 cross-ledger figures, or the cross-check refuses. */
  refused(i => {
    i.b50.included = 52; i.b50.intakeRecords = 55;
    i.b50.toTarget = 8;
  }, /cohortIncluded vs b50\.included|cohortDerivedProtected/);
});

test("B51 A88 queue mutations fail closed", () => {
  refused(i => { i.a88.protected = 56; }, /a88\.pending/);
  refused(i => { i.a88.unprotected = 4; }, /a88\.pending/);
  refused(i => { i.a88.pending = 61; }, /a88\.pending/);
  refused(i => { i.a88.expiryCandidates = 4; },
    /expiryCandidates .* exceeds unprotected/);
  refused(i => { i.a88.threshold = 61; }, /a88\.threshold/);
  refused(i => { i.b50.queueCount = 59; },
    /queue pending shared by B50 and A88/);
  refused(i => { i.a88.cohortIncluded = 50; },
    /cohortIncluded vs b50\.included/);
  refused(i => { i.a88.cohortExcluded = 2; },
    /cohortExcluded vs b50\.excluded/);
  refused(i => { i.a88.exemptDerivedProtected = 7; },
    /a88\.protected \(cohortDerived/);
  refused(i => { i.a88.bothDerivedProtected = 7; },
    /a88\.protected|bothDerivedProtected exceeds/);
  refused(i => { delete i.a88.exemptDerivedProtected; },
    /supplied in part/);
});

test("B51 content/label/claim fields refused at every level, never echoed", () => {
  const secret = "SYNTHETIC-CONTENT-MUST-NOT-ECHO";
  for (const [path, key] of [
      [[], "claim"], [[], "label"], [[], "proposition"],
      [["b49"], "claimText"], [["b49", "gate20"], "source"],
      [["b50"], "labels"], [["b50"], "grade"],
      [["a88"], "records"], [["labellers"], "name"],
      [[], "ledgerPath"], [["b49"], "ids"]]) {
    const r = mutated(i => {
      let obj = i;
      for (const p of path) obj = obj[p];
      obj[key] = secret;
    });
    assert.strictEqual(r.ok, false, key);
    assert.ok(r.errors.some(e =>
      e.includes("refused field") && e.includes(key)),
      key + ": " + r.errors.join("; "));
    assert.ok(!JSON.stringify(r).includes(secret),
      "value echoed for " + key);
  }
  /* Arrays (per-record lists) and non-count types refused. */
  refused(i => { i.b50 = [51, 3]; }, /arrays/);
  refused(i => { i.b49.documented = "64"; },
    /non-negative integer/);
  refused(i => { i.b49.flagged = 5.5; }, /non-negative integer/);
  refused(i => { i.a88.pending = -60; }, /non-negative integer/);
  refused(i => { i.labellers.secured = "yes"; }, /boolean/);
  const r = b51.crossCheckGateB(null);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(b51.crossCheckGateB("counts").ok, false);
});

test("B51 labeller shape: secured claim needs counts; counts never prove it", () => {
  refused(i => { i.labellers.secured = true; },
    /labellers\.secured claimed/);
  refused(i => {
    i.labellers.secured = true;
    i.labellers.labellerCount = 2;
  }, /labellers\.secured claimed/);
  const r = mutated(i => {
    i.labellers.secured = true;
    i.labellers.labellerCount = 2;
    i.labellers.adjudicatorCount = 1;
  });
  assert.strictEqual(r.ok, true, r.errors.join("; "));
  assert.ok(!r.blockers.some(b => b.id === "labellers-unsecured"));
  assert.strictEqual(r.gateB, "FAIL/BLOCKED",
    "other blockers still stand");
});

test("B51 consistent synthetic progress moves blockers, never awards a pass", () => {
  /* Queue cleared consistently across B50+A88: DS-08 blocker
   * goes, Gate B still FAIL/BLOCKED on the rest. */
  const q = mutated(i => {
    i.a88.pending = 49; i.a88.protected = 46;
    i.b50.queueCount = 49;
    delete i.a88.cohortDerivedProtected;
    delete i.a88.exemptDerivedProtected;
    delete i.a88.bothDerivedProtected;
  });
  assert.strictEqual(q.ok, true, q.errors.join("; "));
  assert.ok(!q.blockers.some(b => b.id === "queue-ds08-escalated"));
  assert.strictEqual(q.crossChecked.a88.escalated, false);
  assert.strictEqual(q.gateB, "FAIL/BLOCKED");
  /* Gate20 reached on supplied counts: that blocker goes,
   * gate50/labellers/cohort/queue still block. */
  const g = mutated(i => { i.b49.resolvedN = 20; });
  assert.strictEqual(g.ok, true, g.errors.join("; "));
  assert.ok(!g.blockers.some(
    b => b.id === "resolved-n-below-gate20"));
  assert.ok(g.blockers.some(
    b => b.id === "resolved-n-below-gate50"));
  /* Everything counts-consistent: strongest verdict is still
   * COUNTS-CONSISTENT-ONLY, never PASS. */
  const all = mutated(i => {
    i.b49.resolvedN = 50;
    i.b49.flagged = 0; i.b49.documented = 69;
    i.b49.refusedSeeds = 0; i.b49.sourceIneligible = 1;
    i.b49.total = 70; i.b49.eligible = 69;
    i.b49.gate20.supply = 28; i.b49.gate20.buffer = 8;
    i.b49.gate50.supply = 64; i.b49.gate50.buffer = 14;
    i.b50.included = 60; i.b50.intakeRecords = 63;
    i.b50.toTarget = 0; i.b50.earliestBoundDate = null;
    i.b50.queueCount = 49;
    i.a88.pending = 49; i.a88.protected = 46;
    i.a88.cohortIncluded = 60;
    delete i.a88.cohortDerivedProtected;
    delete i.a88.exemptDerivedProtected;
    delete i.a88.bothDerivedProtected;
    i.labellers.secured = true;
    i.labellers.labellerCount = 2;
    i.labellers.adjudicatorCount = 1;
  });
  assert.strictEqual(all.ok, true, all.errors.join("; "));
  assert.deepStrictEqual(all.blockers, []);
  assert.strictEqual(all.gateB, "COUNTS-CONSISTENT-ONLY");
  assert.ok(!/PASS/.test(all.gateB));
});

test("B51 CLI: canonical/check exit codes, no write mode", () => {
  const tool = path.join(__dirname, "..",
    "tools/gate-b-crosscheck.js");
  const canon = spawnSync(process.execPath, [tool, "canonical"],
    { encoding: "utf8" });
  assert.strictEqual(canon.status, 0, canon.stderr);
  const out = JSON.parse(canon.stdout);
  assert.strictEqual(out.ok, true);
  assert.strictEqual(out.gateB, "FAIL/BLOCKED",
    "exit 0 is consistency, never a gate pass");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b51-"));
  try {
    const good = path.join(dir, "counts.json");
    fs.writeFileSync(good, JSON.stringify(clone()));
    assert.strictEqual(spawnSync(process.execPath,
      [tool, "check", good], { encoding: "utf8" }).status, 0);
    const badInput = clone();
    badInput.b49.eligible = 74;
    const bad = path.join(dir, "bad.json");
    fs.writeFileSync(bad, JSON.stringify(badInput));
    const badRun = spawnSync(process.execPath,
      [tool, "check", bad], { encoding: "utf8" });
    assert.strictEqual(badRun.status, 1);
    assert.strictEqual(JSON.parse(badRun.stdout).ok, false);
    assert.strictEqual(spawnSync(process.execPath,
      [tool, "check", path.join(dir, "missing.json")],
      { encoding: "utf8" }).status, 2);
    assert.strictEqual(spawnSync(process.execPath,
      [tool, "--write", good], { encoding: "utf8" }).status, 2);
    assert.strictEqual(spawnSync(process.execPath, [tool],
      { encoding: "utf8" }).status, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.ok(!/writeFileSync|createWriteStream|appendFileSync/
    .test(src), "tool has no write calls");
});

test("B51 doc pins: figures, blockers, bounds, frozen rating, limits", () => {
  for (const pin of [
      "IMPLEMENTED-UNVERIFIED", "FAIL/BLOCKED", "3.8/5",
      "74 = 64", "eligible 73", "resolved N=0",
      "gate20 buffer 8", "2027-03-13", "gate50 buffer 14",
      "2027-06-03", "51/60", "48-minimum met", "2026-12-29",
      "60 pending", "57 protected", "expiry candidates 0",
      "bounds, not forecasts", "counts-only",
      "nothing is resolved", "nothing is labelled",
      "labellers unsecured", "COUNTS-CONSISTENT-ONLY",
      "no real content was opened"]) {
    assert.ok(doc.includes(pin), "doc missing pin: " + pin);
  }
});
