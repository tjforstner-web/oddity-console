"use strict";
/* B69 synthetic mutation fixtures only: counts as supplied for
 * 2026-12-28, then mutated. No real queue, cohort, claim, label
 * or ledger content is read here. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const b69 = require("../tools/queue66-cohort-readiness.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/queue66-cohort-readiness-b69.md"), "utf8");
const src = fs.readFileSync(path.join(__dirname, "..",
  "tools/queue66-cohort-readiness.js"), "utf8");

const clone = () =>
  JSON.parse(JSON.stringify(b69.CANONICAL_COUNTS));
function mutated(fn) {
  const input = clone();
  fn(input);
  return b69.assessQueue66Readiness(input);
}
function refused(fn, pattern) {
  const r = mutated(fn);
  assert.strictEqual(r.ok, false, JSON.stringify(r));
  assert.strictEqual(r.gateB, "FAIL/BLOCKED");
  assert.ok(r.errors.some(e => pattern.test(e)),
    pattern + " not in: " + r.errors.join("; "));
  return r;
}

test("B69 canonical: DS-08 at 66, net 17, protection UNKNOWN ranges", () => {
  const input = clone();
  const before = JSON.stringify(input);
  const r = b69.assessQueue66Readiness(input);
  assert.strictEqual(JSON.stringify(input), before,
    "input must not be mutated");
  assert.strictEqual(r.ok, true, r.errors.join("; "));
  assert.strictEqual(r.gateB, "FAIL/BLOCKED");
  assert.strictEqual(r.ratingFrozen, "3.8/5");
  assert.strictEqual(r.boundsNotForecasts, true);
  assert.strictEqual(r.countsAloneNeverPass, true);
  const q = r.queue;
  assert.strictEqual(q.previousPending + q.newDraftsToday -
    q.expiryArchivedToday - q.netReleasesToday, 66);
  assert.strictEqual(q.pending, 66);
  assert.strictEqual(q.escalated, true);
  assert.strictEqual(q.overThresholdBy, 16);
  assert.strictEqual(q.netReductionToClear, 17);
  assert.strictEqual(q.clearTargetPending, 49);
  assert.strictEqual(q.knownProtected, 57);
  assert.strictEqual(q.knownUnprotected, 3);
  assert.strictEqual(q.newRecordsProtectionUnknown, 6);
  assert.match(q.protectionOfNewRecords, /UNKNOWN/);
  assert.deepStrictEqual(q.protectedRange, [57, 63]);
  assert.deepStrictEqual(q.unprotectedRange, [3, 9]);
  assert.strictEqual(q.minFromKnownProtected, 8);
  assert.strictEqual(q.minFromProtectedIfAllNewProtected, 14);
  assert.strictEqual(q.expiryCandidatesKnownPool, 0);
  assert.strictEqual(q.expiryCandidatesNewRecords, null);
  assert.strictEqual(q.expiryCeilingIncludingUnknown, 6);
  assert.strictEqual(q.expiryCanClearDs08, false);
  assert.strictEqual(q.feedsOk, 6);
  assert.strictEqual(q.feedsTotal, 6);
  assert.deepStrictEqual(q.growthAtBound.map(g =>
    [g.days, g.pendingAtBound, g.netReductionToClearThen]),
    [[1, 72, 23], [7, 108, 59], [30, 246, 197]]);
  assert.deepStrictEqual(q.ownerOptions.map(o => o.id),
    ["review-release", "raise-threshold", "pause-intake",
     "do-nothing"]);
  assert.strictEqual(q.ownerOptions[0].netReductionNeeded, 17);
  assert.strictEqual(
    q.ownerOptions[1].minimumThresholdToDeescalate, 67);
  assert.strictEqual(q.ownerOptions[2].pendingStays, 66);
  assert.strictEqual(q.queueChangeFromCohortSealing, 0);
  /* Determinism. */
  assert.deepStrictEqual(b69.assessQueue66Readiness(clone()), r);
});

test("B69 cohort path: max 57 today, earliest bound 2026-12-29", () => {
  const r = b69.assessQueue66Readiness(clone());
  const c = r.cohort;
  assert.strictEqual(c.included, 51);
  assert.strictEqual(c.excluded, 3);
  assert.strictEqual(c.intakeRecords, 54);
  assert.strictEqual(c.toTarget, 9);
  assert.strictEqual(c.minimumMet, true);
  assert.strictEqual(c.minimumSurplus, 3);
  assert.strictEqual(c.pendingLoggerRecords, 6);
  assert.strictEqual(c.loggerRunToday, false);
  assert.strictEqual(c.maxIncludedIfLoggerRunsToday, 57);
  assert.strictEqual(c.canReachTargetToday, false);
  assert.strictEqual(c.phase, "INTAKE_TO_60");
  assert.strictEqual(c.projections.earliestBound.earliestDate,
    "2026-12-29");
  assert.strictEqual(c.projections.earliestBound.intakeDaysMinimum, 2);
  assert.deepStrictEqual(
    c.projections.earliestBound.firstDayIncludedRange, [3, 6]);
  assert.strictEqual(c.projections.unconditionalLatestBound.date,
    null);
  assert.strictEqual(c.projections.unconditionalLatestBound.bounded,
    false);
  const sens = c.projections.exclusionSensitivity;
  assert.strictEqual(sens[0].earliestDate, "2026-12-29");
  assert.strictEqual(sens[3].earliestDate, "2026-12-29");
  assert.strictEqual(sens[4].earliestDate, "2026-12-30");
  assert.strictEqual(sens[10].earliestDate, "2026-12-31");
  assert.strictEqual(sens[16].earliestDate, "2027-01-01");
  assert.deepStrictEqual(c.todayBatchSensitivity.map(s =>
    [s.includedFromTodayBatch, s.remainingAfterToday,
     s.minFutureScanDaysAtCap, s.earliestBoundDate]),
    [[0, 9, 2, "2026-12-30"], [1, 8, 2, "2026-12-30"],
     [2, 7, 2, "2026-12-30"], [3, 6, 1, "2026-12-29"],
     [4, 5, 1, "2026-12-29"], [5, 4, 1, "2026-12-29"],
     [6, 3, 1, "2026-12-29"]]);
  assert.strictEqual(c.deadline.minimumDeadline, "2027-02-15");
  assert.strictEqual(c.deadline.daysAsOfToDeadline, 49);
  assert.strictEqual(c.deadline.minimumMetByDeadlineVerifiable, true);
  assert.strictEqual(
    c.deadline.targetByDeadline.requiredIncludedPerIntakeDay, 0.18);
  assert.strictEqual(
    c.deadline.targetByDeadline.maxAdditionalExclusionsAtFullCap,
    291);
  assert.strictEqual(c.deadline.targetByDeadline
    .latestNextIntakeStartAtFullCapNoExclusions, "2027-02-14");
});

test("B69 sealing trigger unchanged; separate ledgers; 8 blockers", () => {
  const r = b69.assessQueue66Readiness(clone());
  assert.match(r.cohort.sealingTriggerUnchanged,
    /stop intake at exactly 60/);
  assert.match(r.cohort.sealingTriggerUnchanged,
    /hash-bound owner authorization/);
  assert.match(r.cohort.sealingTriggerUnchanged, /\(60, 84\]/);
  assert.strictEqual(r.cohort.extension.selfAuthorized, false);
  assert.match(r.separateLedgers, /never summed/);
  const p = r.predictions;
  assert.strictEqual(p.documented + p.flagged + p.refusedSeeds +
    p.sourceIneligible + p.ownerExcluded, 74);
  assert.strictEqual(p.eligible, 73);
  assert.strictEqual(p.resolvedN, 0);
  assert.strictEqual(p.gate20.buffer, 8);
  assert.strictEqual(p.gate50.buffer, 14);
  assert.deepStrictEqual(r.blockers.map(b => b.id), [
    "resolved-n-below-gate20", "resolved-n-below-gate50",
    "flagged-records-earn-no-gate-n",
    "refused-seeds-earn-no-gate-n", "cohort-below-target",
    "new-records-protection-unknown", "labellers-unsecured",
    "queue-ds08-escalated"]);
  assert.match(r.interpretation, /not forecasts/);
});

test("B69 queue inconsistencies fail closed", () => {
  refused(i => { i.queue.pending = 65; }, /!= pending 65/);
  refused(i => { i.queue.newDraftsToday = 5; },
    /protection is unknown|pendingLoggerRecords/);
  refused(i => { i.queue.knownProtected = 56; },
    /known pool is the previous/);
  refused(i => { i.queue.newRecordsProtectionUnknown = 5; },
    /protection is never assumed/);
  refused(i => { i.queue.newRecordsProtectionUnknown = 7; },
    /> newDraftsToday/);
  refused(i => { i.queue.expiryCandidatesKnownPool = 4; },
    /never expiry candidates/);
  refused(i => { i.queue.threshold = 60; }, /DS-08 threshold/);
  refused(i => { i.queue.intakePerDayBound = 7; },
    /never clamped/);
  refused(i => { i.queue.feedsOk = 7; }, /feedsOk 7 > feedsTotal/);
  refused(i => { i.queue.pending = 66.5; },
    /non-negative integer count/);
  refused(i => { i.queue.pending = -1; },
    /non-negative integer count/);
  refused(i => { delete i.queue.pending; },
    /missing required field queue\.pending/);
  /* Logger claimed run while unknown/pending carried. */
  refused(i => { i.cohort.loggerRunToday = true; },
    /loggerRunToday is true/);
});

test("B69 cohort/prediction/labeller inconsistencies fail closed", () => {
  refused(i => { i.cohort.intakeRecords = 55; },
    /intakeRecords 55 !=/);
  refused(i => { i.cohort.pendingLoggerRecords = 5; },
    /pending-logging batch/);
  refused(i => { i.cohort.target = 61; }, /stop-at-60/);
  refused(i => { i.cohort.minimum = 47; }, /48-minimum/);
  refused(i => { i.cohort.maxIncluded = 90; }, /hard cap 84/);
  refused(i => { i.cohort.minimumDeadline = "2027-03-01"; },
    /2027-02-15/);
  refused(i => { i.cohort.included = 61;
    i.cohort.intakeRecords = 64; }, /B50:/);
  refused(i => { i.predictions.documented = 63; },
    /partition 73 != total 74/);
  refused(i => { i.predictions.eligible = 74; }, /eligible 74 !=/);
  refused(i => { i.predictions.gate20.buffer = 9; },
    /gate20 buffer 9 !=/);
  refused(i => { i.predictions.gate50.supply = 65;
    i.predictions.gate50.buffer = 15; }, /earn no gate N/);
  refused(i => { i.predictions.resolvedN = 65; },
    /resolvedN 65 > documented/);
  refused(i => { i.labellers.secured = true; },
    /labellers\.secured claimed/);
  refused(i => { i.asOf = "2026-02-30"; }, /real YYYY-MM-DD/);
});

test("B69 content/label/claim fields refused at every level, no echo", () => {
  const secret = "SYNTHETIC-CLAIM-TEXT-DO-NOT-ECHO";
  const spots = [
    i => { i.claim = secret; },
    i => { i.queue.label = secret; },
    i => { i.cohort.labels = secret; },
    i => { i.predictions.text = secret; },
    i => { i.predictions.gate20.passage = secret; },
    i => { i.labellers.grade = secret; },
    i => { i.queue.records = [secret]; },
    i => { i.cohort.included = [51]; },
  ];
  for (const fn of spots) {
    const r = mutated(fn);
    assert.strictEqual(r.ok, false, JSON.stringify(r));
    assert.ok(!JSON.stringify(r).includes(secret),
      "refused value must never be echoed");
  }
  const r = b69.assessQueue66Readiness(null);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.gateB, "FAIL/BLOCKED");
});

test("B69 consistent synthetic progress never awards a pass", () => {
  const r = mutated(i => {
    i.queue = { previousPending: 49, newDraftsToday: 0,
      expiryArchivedToday: 0, netReleasesToday: 0, pending: 49,
      threshold: 50, knownProtected: 49, knownUnprotected: 0,
      newRecordsProtectionUnknown: 0,
      expiryCandidatesKnownPool: 0, intakePerDayBound: 6,
      feedsOk: 6, feedsTotal: 6 };
    i.cohort = { included: 60, excluded: 3, intakeRecords: 63,
      target: 60, minimum: 48, maxIncluded: 84,
      minimumDeadline: "2027-02-15", pendingLoggerRecords: 0,
      loggerRunToday: true };
    i.predictions = { total: 74, documented: 74, flagged: 0,
      refusedSeeds: 0, sourceIneligible: 0, ownerExcluded: 0,
      eligible: 74, resolvedN: 50,
      gate20: { target: 20, supply: 28, buffer: 8,
        earliestDate: "2027-03-13" },
      gate50: { target: 50, supply: 64, buffer: 14,
        earliestDate: "2027-06-03" } };
    i.labellers = { secured: true, labellerCount: 2,
      adjudicatorCount: 1 };
  });
  assert.strictEqual(r.ok, true, r.errors.join("; "));
  assert.deepStrictEqual(r.blockers, []);
  assert.strictEqual(r.gateB, "COUNTS-CONSISTENT-ONLY");
  assert.ok(!/PASS/.test(r.gateB));
  assert.strictEqual(r.queue.escalated, false);
  assert.strictEqual(r.queue.netReductionToClear, 0);
});

test("B69 CLI: canonical/check exit codes, no write mode", () => {
  const tool = path.join(__dirname, "..", "tools",
    "queue66-cohort-readiness.js");
  const canon = spawnSync(process.execPath, [tool, "canonical"],
    { encoding: "utf8" });
  assert.strictEqual(canon.status, 0, canon.stderr);
  const out = JSON.parse(canon.stdout);
  assert.strictEqual(out.gateB, "FAIL/BLOCKED");
  assert.strictEqual(out.queue.pending, 66);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b69-"));
  try {
    const good = path.join(dir, "counts.json");
    fs.writeFileSync(good, JSON.stringify(clone()));
    assert.strictEqual(spawnSync(process.execPath,
      [tool, "check", good], { encoding: "utf8" }).status, 0);
    const badInput = clone();
    badInput.queue.pending = 60;
    const bad = path.join(dir, "bad.json");
    fs.writeFileSync(bad, JSON.stringify(badInput));
    assert.strictEqual(spawnSync(process.execPath,
      [tool, "check", bad], { encoding: "utf8" }).status, 1);
    assert.strictEqual(spawnSync(process.execPath,
      [tool, "check", path.join(dir, "missing.json")],
      { encoding: "utf8" }).status, 2);
    assert.strictEqual(spawnSync(process.execPath,
      [tool, "--write", good], { encoding: "utf8" }).status, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.ok(!/writeFile|createWriteStream|appendFile/.test(src),
    "tool must have no filesystem write mode");
});

test("B69 doc pins: verdict, arithmetic, limits, undo", () => {
  for (const pin of [
    "FAIL/BLOCKED", "3.8/5", "net reduction of 17",
    "UNKNOWN", "57–63", "expiry ceiling",
    "Earliest bound: 2026-12-29", "at most **57**",
    "hash-bound owner authorization", "never summed",
    "COUNTS-CONSISTENT-ONLY", "bounds, not forecasts",
    "No queue, cohort or",
    "milestone/b69-queue66",
    "nothing deployed, published",
  ]) assert.ok(doc.includes(pin), "doc missing pin: " + pin);
});
