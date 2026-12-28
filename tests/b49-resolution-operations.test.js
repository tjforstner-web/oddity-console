"use strict";
/* B49 synthetic fixtures only: no real ledger or cohort content
 * is read here. The fixture mirrors the real Jan-Jun 2027 shape
 * (Jan 11 = 7 documented + 3 flagged + 1 source-ineligible;
 * Feb 12 = 10 + 1 + 1 seed; Mar 14 = 11 + 1 + 2 seeds;
 * Apr 6 / May 13 / Jun 17, all documented; plus the 2028 seed;
 * 74 supplied) with invented propositions and the real deadline
 * dates, so the unified calendar numbers match the doc. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const cal = require("../tools/resolution-operations-calendar.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/resolution-operations-calendar-b49.md"), "utf8");
const NOW = "2026-12-28T06:00:00Z";
const AS_OF = "2026-12-28T12:00:00Z";

function draft(over) {
  const passage = "Primary source states the measured value and reporting date";
  return Object.assign({
    id: "pred-b49-1",
    proposition: "Measured value exceeds 10 by the deadline date",
    resolutionTest: "Official dataset value exceeds 10; tie at exactly 10 counts false",
    sourceOfTruth: "Official dataset first release",
    deadline: "2027-04-12T04:00:00Z", timezone: "UTC",
    tieRule: "a tie is void and unscored",
    voidRule: "void only if dataset discontinued before deadline",
    subject: "science", probability: 0.7, comparatorProbability: 0.42,
    counterSearch: "Searched for contradicting primary measurements; none found",
    independenceRoots: ["official-dataset"], notAlreadyResolved: true,
    duplicateCheck: "passed",
    evidence: [{ passage, source: "Official dataset",
      url: "https://example.test/data", retrievedAt: "2026-12-26T12:00:00Z",
      locator: "table 1", passageSha256: ce.passageHash(passage) }],
  }, over || {});
}
/* [id, deadline, comparator] — 0.5 = flagged. Dates mirror the
 * real Jan-Jun deadline shape. */
const SPECS = [
  ["b49-doc-jan06", "2027-01-06T12:00:00Z", 0.42],
  ["b49-flag-jan18", "2027-01-18T15:00:00Z", 0.5],
  ["b49-doc-jan20", "2027-01-20T08:00:00Z", 0.72],
  ["b49-doc-jan22", "2027-01-22T06:00:00Z", 0.8],
  ["b49-flag-jan27a", "2027-01-27T15:00:00Z", 0.5],
  ["b49-flag-jan27b", "2027-01-27T20:00:00Z", 0.5],
  ["b49-doc-jan28", "2027-01-28T14:00:00Z", 0.62],
  ["b49-doc-jan30", "2027-01-30T23:59:00Z", 0.46],
  ["b49-doc-jan31a", "2027-01-31T12:00:00Z", 0.6],
  ["b49-doc-jan31b", "2027-01-31T23:59:00Z", 0.19],
  ["b49-doc-feb01a", "2027-02-01T23:59:00Z", 0.42],
  ["b49-doc-feb01b", "2027-02-01T23:59:00Z", 0.55],
  ["b49-doc-feb01c", "2027-02-01T23:59:00Z", 0.38],
  ["b49-doc-feb04", "2027-02-04T13:00:00Z", 0.66],
  ["b49-doc-feb07", "2027-02-07T23:59:00Z", 0.44],
  ["b49-doc-feb08a", "2027-02-08T05:00:00Z", 0.71],
  ["b49-doc-feb08b", "2027-02-08T23:59:00Z", 0.33],
  ["b49-doc-feb09", "2027-02-09T04:30:00Z", 0.58],
  ["b49-doc-feb11", "2027-02-11T23:59:00Z", 0.47],
  ["b49-flag-feb15", "2027-02-15T05:00:00Z", 0.5],
  ["b49-doc-feb15", "2027-02-15T23:59:00Z", 0.64],
  ["b49-doc-mar01a", "2027-03-01T23:59:00Z", 0.41],
  ["b49-doc-mar01b", "2027-03-01T23:59:00Z", 0.69],
  ["b49-doc-mar13", "2027-03-13T23:00:00Z", 0.52],
  ["b49-doc-mar14a", "2027-03-14T23:59:00Z", 0.36],
  ["b49-doc-mar14b", "2027-03-14T23:59:00Z", 0.77],
  ["b49-doc-mar15a", "2027-03-15T04:00:00Z", 0.48],
  ["b49-doc-mar15b", "2027-03-15T23:59:00Z", 0.61],
  ["b49-doc-mar15c", "2027-03-15T23:59:00Z", 0.29],
  ["b49-doc-mar17a", "2027-03-17T23:59:00Z", 0.56],
  ["b49-doc-mar17b", "2027-03-17T23:59:00Z", 0.43],
  ["b49-doc-mar17c", "2027-03-17T23:59:00Z", 0.74],
  ["b49-flag-mar31", "2027-03-31T23:59:00Z", 0.5],
  ["b49-doc-apr12", "2027-04-12T04:00:00Z", 0.19],
  ["b49-doc-apr18", "2027-04-18T23:59:00Z", 0.62],
  ["b49-doc-apr21", "2027-04-21T23:59:00Z", 0.61],
  ["b49-doc-apr25", "2027-04-25T23:59:00Z", 0.52],
  ["b49-doc-apr29a", "2027-04-29T13:00:00Z", 0.62],
  ["b49-doc-apr29b", "2027-04-29T14:00:00Z", 0.64],
  ["b49-doc-may02", "2027-05-02T23:59:00Z", 0.41],
  ["b49-doc-may05", "2027-05-05T23:59:00Z", 0.56],
  ["b49-doc-may07a", "2027-05-07T23:59:00Z", 0.62],
  ["b49-doc-may07b", "2027-05-07T23:59:00Z", 0.56],
  ["b49-doc-may07c", "2027-05-07T23:59:00Z", 0.65],
  ["b49-doc-may08", "2027-05-08T23:59:00Z", 0.66],
  ["b49-doc-may09", "2027-05-09T23:59:00Z", 0.44],
  ["b49-doc-may13a", "2027-05-13T23:59:00Z", 0.62],
  ["b49-doc-may13b", "2027-05-13T23:59:00Z", 0.58],
  ["b49-doc-may16a", "2027-05-16T04:00:00Z", 0.68],
  ["b49-doc-may16b", "2027-05-16T04:00:00Z", 0.31],
  ["b49-doc-may24", "2027-05-24T23:59:00Z", 0.39],
  ["b49-doc-may31", "2027-05-31T23:59:00Z", 0.77],
  ["b49-doc-jun02a", "2027-06-02T15:00:00Z", 0.54],
  ["b49-doc-jun02b", "2027-06-02T23:59:00Z", 0.46],
  ["b49-doc-jun03", "2027-06-03T23:59:00Z", 0.64],
  ["b49-doc-jun06a", "2027-06-06T04:00:00Z", 0.35],
  ["b49-doc-jun06b", "2027-06-06T23:59:00Z", 0.36],
  ["b49-doc-jun07", "2027-06-07T04:00:00Z", 0.55],
  ["b49-doc-jun14", "2027-06-14T23:59:00Z", 0.43],
  ["b49-doc-jun20", "2027-06-20T23:59:00Z", 0.8],
  ["b49-doc-jun22", "2027-06-22T04:00:00Z", 0.46],
  ["b49-doc-jun23", "2027-06-23T23:59:00Z", 0.57],
  ["b49-doc-jun30a", "2027-06-30T04:00:00Z", 0.45],
  ["b49-doc-jun30b", "2027-06-30T23:59:00Z", 0.66],
  ["b49-doc-jun30c", "2027-06-30T23:59:00Z", 0.62],
  ["b49-doc-jun30d", "2027-06-30T23:59:00Z", 0.71],
  ["b49-doc-jun30e", "2027-06-30T23:59:00Z", 0.54],
  ["b49-doc-jun30f", "2027-06-30T23:59:00Z", 0.4],
  ["b49-doc-jun30g", "2027-06-30T23:59:00Z", 0.68],
];
function fixture() {
  const recs = []; let prev = "GENESIS";
  for (const [id, deadline, comp] of SPECS) {
    const r = pl.lockPrediction(draft({
      id, deadline, comparatorProbability: comp,
      proposition: "Value for " + id + " exceeds 10 by deadline",
    }), prev, { now: NOW });
    recs.push(r); prev = r.hash;
  }
  const flaggedIds = SPECS.filter(s => s[2] === 0.5).map(s => s[0]);
  const seed = (id, dueAt, checkAt) => ({ id, deadline: dueAt,
    checkAt, brierEligible: true, status: "pending" });
  const seeds = [
    seed("b49-seed-feb28", "2027-02-28T23:59:59Z",
      "2027-03-01T17:59:20Z"),
    seed("b49-seed-mar17a", "2027-03-17T23:59:59Z",
      "2027-03-18T16:59:20Z"),
    seed("b49-seed-mar17b", "2027-03-17T23:59:59Z",
      "2027-03-18T16:59:20Z"),
    seed("b49-seed-2028", "2028-02-29T23:59:59Z",
      "2028-03-01T17:59:20Z"),
  ];
  const ineligible = { id: "b49-ineligible-jan31",
    deadline: "2027-01-31T23:59:59Z",
    checkAt: "2027-01-05T17:59:20Z", brierEligible: false,
    status: "pending" };
  return { recs, flaggedIds, seeds, ineligible,
    all: recs.concat(seeds, [ineligible]) };
}
function completeCheck(r, over) {
  return Object.assign({
    predictionId: r.id, outcome: 1, executedCheck: true,
    recordHash: r.hash, resolvedAt: "2027-07-01T09:00:00Z",
    checkedBy: "operator", checkSource: "Official dataset first release",
    sourceLocator: "https://example.test/data release table 1",
    sourceRetrievedAt: "2027-07-01T08:30:00Z",
    outcomeEvidence: "Dataset first release reports value 12 for the period",
    resolutionRuleCitation: r.resolutionTest,
  }, over || {});
}
const opts = f => ({ asOf: AS_OF, flaggedIds: f.flaggedIds,
  expectedFlaggedCount: 5 });
const byId = out => Object.fromEntries(
  out.gates.scenarios.map(s => [s.id, s]));

const PIN = { "documented-scorable": 64,
  "flagged-undocumented-050": 5, "refused-undecided-seed": 4,
  "source-ineligible": 1, "owner-excluded": 0 };

test("B49 unified partition 74 = 64 + 5 + 4 + 1, eligible 73, resolved N=0", () => {
  const f = fixture();
  const before = JSON.stringify(f.all);
  const out = cal.buildOperationsCalendar(f.all,
    Object.assign(opts(f), { expectedPartition: PIN }));
  assert.strictEqual(out.ok, true, out.errors.join("; "));
  assert.strictEqual(out.counts.supplied, 74);
  assert.deepStrictEqual(out.counts.suppliedByCategory, PIN);
  assert.strictEqual(out.counts.eligible, 73);
  assert.strictEqual(out.counts.janJunDue, 73,
    "74 supplied minus the 2028 seed outside Jan-Jun");
  assert.deepStrictEqual(out.counts.janJunByCategory, {
    "documented-scorable": 64, "flagged-undocumented-050": 5,
    "refused-undecided-seed": 3, "source-ineligible": 1,
    "owner-excluded": 0 });
  assert.strictEqual(out.counts.outsideJanJunDue, 1);
  assert.strictEqual(out.counts.outsideJanJunByCategory[
    "refused-undecided-seed"], 1);
  assert.strictEqual(out.counts.janJunGateCountableToday, 64);
  assert.strictEqual(out.counts.dueAtAsOf, 0);
  assert.strictEqual(out.counts.resolvedN, 0);
  assert.strictEqual(out.gates.reconciledAcrossB44B47B48, true);
  assert.strictEqual(JSON.stringify(f.all), before, "inputs unmutated");
  assert.deepStrictEqual(cal.buildOperationsCalendar(f.all, opts(f)),
    cal.buildOperationsCalendar(f.all, opts(f)), "deterministic");
});

test("B49 monthly documented 7/10/11/6/13/17, cumulative 7/17/28/34/47/64", () => {
  const f = fixture();
  const out = cal.buildOperationsCalendar(f.all, opts(f));
  assert.strictEqual(out.ok, true, out.errors.join("; "));
  assert.deepStrictEqual(out.counts.monthlyDocumentedDeadlineDue,
    [7, 10, 11, 6, 13, 17]);
  assert.deepStrictEqual(out.counts.cumulativeOptionA,
    [7, 17, 28, 34, 47, 64]);
  assert.deepStrictEqual(out.months.map(m => m.due),
    [11, 12, 14, 6, 13, 17]);
  assert.deepStrictEqual(out.months.map(m =>
    m.flaggedExcludedFromGateN), [3, 1, 1, 0, 0, 0]);
  assert.deepStrictEqual(out.months.map(m =>
    m.seedsExcludedFromGateN), [0, 1, 2, 0, 0, 0]);
  assert.deepStrictEqual(out.months.map(m =>
    m.sourceIneligibleNeverCountable), [1, 0, 0, 0, 0, 0]);
  assert.strictEqual(out.dueList.length, 73);
  assert.ok(out.dueList.every(e =>
    e.status === "preview-not-yet-due" && e.resolvable === false),
    "nothing resolvable before its deadline");
  assert.ok(out.dueList.every(e => /^[0-9a-f]{12}$/.test(e.idHash)));
  const serialized = JSON.stringify(out);
  assert.ok(!serialized.includes("exceeds 10"), "no proposition echo");
  assert.ok(!serialized.includes("Official dataset first release"),
    "no source-of-truth text echo");
  assert.ok(!serialized.includes("b49-doc-jun03"), "no raw id echo");
  assert.ok(!serialized.includes("tie at exactly 10"),
    "no resolution-test echo");
});

test("B49 gate20 buffer 8 earliest 2027-03-13; gate50 buffer 14 earliest 2027-06-03", () => {
  const f = fixture();
  const out = cal.buildOperationsCalendar(f.all, opts(f));
  const a = out.gates.optionA;
  assert.strictEqual(a.gate20.supplyBy20270317, 28);
  assert.strictEqual(a.gate20.voidBuffer, 8);
  assert.strictEqual(a.gate20.earliest20thDeadline,
    "2027-03-13T23:00:00.000Z");
  assert.strictEqual(a.gate50.supplyJanJun, 64);
  assert.strictEqual(a.gate50.voidBuffer, 14);
  assert.strictEqual(a.gate50.earliest50thDeadline,
    "2027-06-03T23:59:00.000Z");
  assert.strictEqual(a.gate50.gate50CrossingMonth, "2027-06");
  assert.strictEqual(a.resolvedN, 0);
  const s = byId(out);
  assert.strictEqual(s["seeds-excluded+flagged-strawman-b37-option-c"]
    .gateCountableTotal, 64,
    "strawman supply earns no gate credit for flagged records");
  assert.strictEqual(s["seeds-countable+flagged-contemporaneous"]
    .gateCountableTotal, 73);
  for (const sc of out.gates.scenarios) {
    assert.strictEqual(sc.resolvedN, 0, sc.id);
    assert.strictEqual(sc.voidBufferJanJun, sc.supplyJanJun - 50, sc.id);
    assert.strictEqual(sc.voidBufferBy20270317,
      sc.supplyBy20270317 - 20, sc.id);
  }
});

test("B49 decision clocks: B37 strictly before 2027-01-18T15:00Z, seeds, ineligible", () => {
  const f = fixture();
  const out = cal.buildOperationsCalendar(f.all, opts(f));
  const dc = out.decisionClocks;
  assert.strictEqual(dc.b37.firstDecisionDeadline, "2027-01-18");
  assert.strictEqual(dc.b37.firstFlaggedDeadline,
    "2027-01-18T15:00:00.000Z");
  assert.match(dc.b37.rule,
    /strictly before 2027-01-18T15:00:00\.000Z/);
  assert.strictEqual(dc.b37.decisionWindowOpenAtAsOf, true);
  assert.deepStrictEqual(dc.b37.flaggedClocks.map(c => c.deadline),
    ["2027-01-18T15:00:00.000Z", "2027-01-27T15:00:00.000Z",
     "2027-01-27T20:00:00.000Z", "2027-02-15T05:00:00.000Z",
     "2027-03-31T23:59:00.000Z"]);
  assert.deepStrictEqual(dc.seeds.seedClocks.map(c => c.deadline),
    ["2027-02-28T23:59:59.000Z", "2027-03-17T23:59:59.000Z",
     "2027-03-17T23:59:59.000Z", "2028-02-29T23:59:59.000Z"]);
  assert.ok(dc.seeds.seedClocks.every(c =>
    c.decisionDeadline.startsWith("strictly before")));
  assert.strictEqual(dc.sourceIneligible.records.length, 1);
  assert.strictEqual(dc.sourceIneligible.records[0].deadline,
    "2027-01-31T23:59:59.000Z");
  assert.strictEqual(dc.sourceIneligible.records[0].checkAt,
    "2027-01-05T17:59:20.000Z");
  assert.match(dc.sourceIneligible.rule, /never gate-countable/);
});

test("B49 deadline vs checkAt: locked at/after deadline, seeds/ineligible at checkAt", () => {
  const f = fixture();
  const out = cal.buildOperationsCalendar(f.all, opts(f));
  const sched = out.deadlineVsCheckAt.checkSchedule;
  assert.strictEqual(sched.length, 73);
  for (const e of sched.filter(x =>
      x.category === "documented-scorable" ||
      x.category === "flagged-undocumented-050"))
    assert.ok(e.earliestExecution.startsWith("at/after deadline"),
      e.category + " never executes early");
  const seedRows = sched.filter(
    x => x.category === "refused-undecided-seed");
  assert.strictEqual(seedRows.length, 3, "2028 seed outside Jan-Jun");
  assert.ok(seedRows.every(e =>
    e.earliestExecution.startsWith("at checkAt") &&
    e.checkAt > e.deadline), "seed checks execute after deadline");
  const inel = sched.find(x => x.category === "source-ineligible");
  assert.ok(inel.earliestExecution.startsWith("at checkAt"));
  assert.strictEqual(inel.gateCountableToday, false);
  assert.match(out.deadlineVsCheckAt.rule, /nothing executes early/);
});

test("B49 operator workload by month and date clusters", () => {
  const f = fixture();
  const out = cal.buildOperationsCalendar(f.all, opts(f));
  assert.deepStrictEqual(out.workload.map(w => w.checksDue),
    [11, 12, 14, 6, 13, 17]);
  assert.deepStrictEqual(out.workload.map(w =>
    w.gateCountableChecksDue), [7, 10, 11, 6, 13, 17]);
  assert.deepStrictEqual(out.workload.map(w =>
    w.accountedOnlyChecksDue), [4, 2, 3, 0, 0, 0],
    "flagged/seed/ineligible checks still execute and are accounted");
  const jun = out.workload[5];
  assert.deepStrictEqual(jun.busiestDate,
    { date: "2027-06-30", checksDue: 7 });
  assert.ok(jun.clusters.some(c =>
    c.date === "2027-06-30" && c.checksDue === 7));
  const mar = out.workload[2];
  assert.deepStrictEqual(mar.busiestDate,
    { date: "2027-03-17", checksDue: 5 });
  const jan = out.workload[0];
  assert.deepStrictEqual(jan.busiestDate,
    { date: "2027-01-31", checksDue: 3 });
  for (const w of out.workload)
    assert.strictEqual(Object.values(w.byDate)
      .reduce((s, n) => s + n, 0), w.checksDue, w.month);
});

test("B49 fail-closed: asOf, flagged set, pin, duplicate, backdated, resolved claim", () => {
  const f = fixture();
  assert.strictEqual(cal.buildOperationsCalendar(f.all,
    { flaggedIds: f.flaggedIds }).ok, false, "explicit asOf required");
  assert.strictEqual(cal.buildOperationsCalendar(f.all,
    { asOf: AS_OF }).ok, false, "flagged set must be explicit");
  assert.strictEqual(cal.buildOperationsCalendar(f.all,
    { asOf: AS_OF, flaggedIds: f.flaggedIds,
      expectedFlaggedCount: 3 }).ok, false, "flagged pin refused");
  assert.strictEqual(cal.buildOperationsCalendar(f.all,
    Object.assign(opts(f), { expectedPartition:
      Object.assign({}, PIN, { "documented-scorable": 63 }) })).ok,
    false, "partition pin mismatch refused");
  assert.strictEqual(cal.buildOperationsCalendar([], opts(f)).ok,
    false, "empty supplied set refused");
  assert.strictEqual(cal.buildOperationsCalendar(
    f.all.concat([f.seeds[0]]), opts(f)).ok, false,
    "duplicate refused");
  const claimed = f.all.concat([]);
  claimed[0] = Object.assign({}, claimed[0], { status: "resolved" });
  const out = cal.buildOperationsCalendar(claimed, opts(f));
  assert.strictEqual(out.ok, false);
  assert.ok(out.errors.some(s => /claim resolved/.test(s)),
    "resolved-without-validated-check refused");
  const backdated = cal.buildOperationsCalendar(f.all,
    { asOf: "2026-12-01T00:00:00Z", flaggedIds: f.flaggedIds });
  assert.strictEqual(backdated.ok, false, "backdated snapshot refused");
  assert.ok(!JSON.stringify(backdated).includes("b49-doc-jun03"),
    "errors are idHash-only");
  const indeterminate = f.all.concat([{ id: "b49-mystery",
    deadline: "2027-05-01T00:00:00Z", status: "pending" }]);
  assert.strictEqual(cal.buildOperationsCalendar(
    indeterminate, opts(f)).ok, false,
    "indeterminate classification refused");
});

test("B49 mutations move the calendar or are refused, never silently absorbed", () => {
  const f = fixture();
  const slipped = f.all.map(r => r.id === "b49-doc-jun03"
    ? Object.assign({}, r, { deadline: "2027-07-03T23:59:00Z" }) : r);
  const out1 = cal.buildOperationsCalendar(slipped, opts(f));
  assert.strictEqual(out1.ok, true, out1.errors.join("; "));
  assert.deepStrictEqual(out1.counts.monthlyDocumentedDeadlineDue,
    [7, 10, 11, 6, 13, 16]);
  assert.strictEqual(out1.gates.optionA.gate50.supplyJanJun, 63);
  assert.strictEqual(out1.gates.optionA.gate50.voidBuffer, 13);
  assert.strictEqual(out1.gates.optionA.gate50.earliest50thDeadline,
    "2027-06-06T04:00:00.000Z");
  const flagMoved = f.all.map(r => r.id === "b49-flag-mar31"
    ? Object.assign({}, r, { deadline: "2027-04-15T23:59:00Z" }) : r);
  const out2 = cal.buildOperationsCalendar(flagMoved, opts(f));
  assert.strictEqual(out2.ok, true, out2.errors.join("; "));
  assert.strictEqual(out2.months[3].flaggedExcludedFromGateN, 1);
  assert.strictEqual(out2.months[3].gateCountableToday, 6,
    "flagged April record earns no gate N");
  const compMutated = f.all.map(r => r.id === "b49-doc-apr12"
    ? Object.assign({}, r, { comparatorProbability: 0.5,
        comparatorDocumented: false }) : r);
  assert.strictEqual(cal.buildOperationsCalendar(
    compMutated, opts(f)).ok, false, "stale flagged set refused");
});

test("B49 checks: documented counts, flagged/void accounted-only, seed/ineligible refused", () => {
  const f = fixture();
  const checks = f.recs.map(r => completeCheck(r));
  const out = cal.validateOperationsChecks(f.all, checks,
    { asOf: "2027-07-01", flaggedIds: f.flaggedIds,
      expectedFlaggedCount: 5 });
  assert.strictEqual(out.ok, true, out.errors.join("; "));
  assert.strictEqual(out.complete, true);
  assert.strictEqual(out.validatorsReconciled, true);
  assert.strictEqual(out.counts.countsTowardGateN, 64);
  assert.strictEqual(out.counts.flaggedAccountedExcludedFromGateN, 5);
  assert.strictEqual(out.counts.resolvedN, 64);
  const seedCheck = cal.validateOperationsChecks(f.all,
    checks.concat([{ predictionId: f.seeds[1].id, outcome: 1,
      executedCheck: true }]),
    { asOf: "2027-07-01", flaggedIds: f.flaggedIds });
  assert.strictEqual(seedCheck.ok, false);
  assert.strictEqual(seedCheck.counts.seedOrIneligibleChecksRefused, 1);
  assert.strictEqual(seedCheck.counts.countsTowardGateN, 64,
    "seed check never inflates gate N");
  const ineligibleCheck = cal.validateOperationsChecks(f.all,
    [{ predictionId: f.ineligible.id, outcome: 1,
      executedCheck: true }],
    { asOf: "2027-07-01", flaggedIds: f.flaggedIds });
  assert.strictEqual(ineligibleCheck.counts.countsTowardGateN, 0);
  assert.strictEqual(ineligibleCheck.gateClaimBlocked, true);
});

test("B49 B27 refusals inherited: early, incomplete, uncited void, duplicate, future, selective", () => {
  const f = fixture();
  const v = (checks, asOf) => cal.validateOperationsChecks(
    f.all, checks, { asOf: asOf || "2027-07-01",
      flaggedIds: f.flaggedIds });
  const aprDoc = f.recs.find(r => r.id === "b49-doc-apr12");
  let out = v([completeCheck(aprDoc, {
    resolvedAt: "2027-04-12T02:00:00Z",
    sourceRetrievedAt: "2027-04-12T01:30:00Z",
    earlyResolutionEvidence: "Outcome already certain before deadline",
  })]);
  assert.strictEqual(out.counts.accepted, 0, "early refused");
  assert.match(out.results[0].errors.join("; "),
    /early resolution refused/i);
  const incomplete = completeCheck(aprDoc); delete incomplete.checkSource;
  out = v([incomplete]);
  assert.strictEqual(out.counts.accepted, 0, "incomplete refused");
  const uncitedVoid = completeCheck(aprDoc, { outcome: "void",
    ruleConditionEvidence: "Dataset discontinued before deadline per notice" });
  delete uncitedVoid.resolutionRuleCitation;
  out = v([uncitedVoid]);
  assert.strictEqual(out.counts.accepted, 0, "uncited void refused");
  const citedVoid = Object.assign({}, uncitedVoid,
    { ruleCitation: aprDoc.voidRule });
  out = v([citedVoid].concat(
    f.recs.filter(r => r.id !== aprDoc.id).map(r => completeCheck(r))));
  assert.strictEqual(out.counts.voidTieAccounted, 1);
  assert.strictEqual(out.counts.countsTowardGateN, 63,
    "accepted void accounted, never gate N");
  out = v([completeCheck(aprDoc), completeCheck(aprDoc, { outcome: 0 })]);
  assert.strictEqual(out.counts.accepted, 1, "duplicate refused");
  out = v([completeCheck(aprDoc, {
    resolvedAt: "2027-07-10T09:00:00Z",
    sourceRetrievedAt: "2027-07-10T08:30:00Z" })]);
  assert.strictEqual(out.counts.accepted, 0, "future-dated refused");
  out = v([completeCheck(aprDoc)]);
  assert.strictEqual(out.complete, false, "selective exclusion blocks");
  assert.strictEqual(out.gateClaimBlocked, true);
  assert.strictEqual(out.counts.missingDue, 68,
    "every due locked record Jan-Jun must be accounted");
  assert.ok(!JSON.stringify(out).includes("b49-flag-mar31"),
    "missing-due output is idHash-only");
});

test("B49 CLI calendar/validate over synthetic input, exit codes honest", () => {
  const f = fixture();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b49-"));
  const tool = path.join(__dirname, "..", "tools",
    "resolution-operations-calendar.js");
  const inFile = path.join(dir, "in.json");
  fs.writeFileSync(inFile, JSON.stringify({ records: f.all,
    asOf: AS_OF, flaggedIds: f.flaggedIds, expectedFlaggedCount: 5,
    expectedPartition: PIN }));
  let run = spawnSync(process.execPath, [tool, "calendar", inFile],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 0, run.stderr);
  const out = JSON.parse(run.stdout);
  assert.strictEqual(out.counts.supplied, 74);
  assert.deepStrictEqual(out.counts.cumulativeOptionA,
    [7, 17, 28, 34, 47, 64]);
  assert.ok(!run.stdout.includes("exceeds 10"));
  fs.writeFileSync(inFile, JSON.stringify({ records: f.all,
    checks: [completeCheck(f.recs[0])], asOf: "2027-07-01",
    flaggedIds: f.flaggedIds }));
  run = spawnSync(process.execPath, [tool, "validate", inFile],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 1, "incomplete accounting exits non-zero");
  run = spawnSync(process.execPath, [tool], { encoding: "utf8" });
  assert.strictEqual(run.status, 2, "usage error exits 2");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("B49 doc pins unified counts, clocks, workload and frozen rating", () => {
  assert.match(doc, /74 = 64 documented-scorable \+ 5/);
  assert.match(doc, /eligible 73/);
  assert.match(doc, /7 \/ 10 \/ 11 \/ 6 \/ 13 \/ 17 = 64/);
  assert.match(doc, /cumulative 7, 17, 28, 34, 47, 64/);
  assert.match(doc, /gate20 buffer 8/);
  assert.match(doc, /earliest 20th 2027-03-13/);
  assert.match(doc, /gate50 buffer 14/);
  assert.match(doc, /earliest 50th 2027-06-03/);
  assert.match(doc, /strictly before 2027-01-18T15:00:00Z/);
  assert.match(doc, /2027-02-28, 2027-03-17 ×2, 2028-02-29/);
  assert.match(doc, /resolved N=0/);
  assert.match(doc, /3\.8\/5\*\* frozen/);
  assert.match(doc, /cohort 51\/60, queue 60 \(counts only/);
  assert.match(doc, /nothing\s+is resolved and no check is executed early/i);
  assert.match(doc, /synthetic\s+fixtures only/);
  assert.match(doc, /same-model work is not\s+independent verification/i);
  assert.ok(!/gate(20|50) (is )?(met|reached|achieved)/i.test(doc));
});
