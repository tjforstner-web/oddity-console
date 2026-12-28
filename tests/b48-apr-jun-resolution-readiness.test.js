"use strict";
/* B48 synthetic fixtures only: no real ledger or cohort content
 * is read here. The fixture mirrors the real Jan-Jun 2027 shape
 * (Jan 11 = 7 documented + 3 flagged + 1 source-ineligible;
 * Feb 12 = 10 + 1 + 1 seed; Mar 14 = 11 + 1 + 2 seeds;
 * Apr 6 / May 13 / Jun 17, all documented; plus the 2028 seed;
 * 74 supplied) with invented propositions and the real deadline
 * dates, so cumulative gate50 numbers match the doc. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const aj = require("../tools/apr-jun-resolution-readiness.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/apr-jun-resolution-readiness-b48.md"), "utf8");
const NOW = "2026-12-28T06:00:00Z";
const AS_OF = "2026-12-28T12:00:00Z";

function draft(over) {
  const passage = "Primary source states the measured value and reporting date";
  return Object.assign({
    id: "pred-b48-1",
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
  ["b48-doc-jan06", "2027-01-06T12:00:00Z", 0.42],
  ["b48-flag-jan18", "2027-01-18T15:00:00Z", 0.5],
  ["b48-doc-jan20", "2027-01-20T08:00:00Z", 0.72],
  ["b48-doc-jan22", "2027-01-22T06:00:00Z", 0.8],
  ["b48-flag-jan27a", "2027-01-27T15:00:00Z", 0.5],
  ["b48-flag-jan27b", "2027-01-27T20:00:00Z", 0.5],
  ["b48-doc-jan28", "2027-01-28T14:00:00Z", 0.62],
  ["b48-doc-jan30", "2027-01-30T23:59:00Z", 0.46],
  ["b48-doc-jan31a", "2027-01-31T12:00:00Z", 0.6],
  ["b48-doc-jan31b", "2027-01-31T23:59:00Z", 0.19],
  ["b48-doc-feb01a", "2027-02-01T23:59:00Z", 0.42],
  ["b48-doc-feb01b", "2027-02-01T23:59:00Z", 0.55],
  ["b48-doc-feb01c", "2027-02-01T23:59:00Z", 0.38],
  ["b48-doc-feb04", "2027-02-04T13:00:00Z", 0.66],
  ["b48-doc-feb07", "2027-02-07T23:59:00Z", 0.44],
  ["b48-doc-feb08a", "2027-02-08T05:00:00Z", 0.71],
  ["b48-doc-feb08b", "2027-02-08T23:59:00Z", 0.33],
  ["b48-doc-feb09", "2027-02-09T04:30:00Z", 0.58],
  ["b48-doc-feb11", "2027-02-11T23:59:00Z", 0.47],
  ["b48-flag-feb15", "2027-02-15T05:00:00Z", 0.5],
  ["b48-doc-feb15", "2027-02-15T23:59:00Z", 0.64],
  ["b48-doc-mar01a", "2027-03-01T23:59:00Z", 0.41],
  ["b48-doc-mar01b", "2027-03-01T23:59:00Z", 0.69],
  ["b48-doc-mar13", "2027-03-13T23:00:00Z", 0.52],
  ["b48-doc-mar14a", "2027-03-14T23:59:00Z", 0.36],
  ["b48-doc-mar14b", "2027-03-14T23:59:00Z", 0.77],
  ["b48-doc-mar15a", "2027-03-15T04:00:00Z", 0.48],
  ["b48-doc-mar15b", "2027-03-15T23:59:00Z", 0.61],
  ["b48-doc-mar15c", "2027-03-15T23:59:00Z", 0.29],
  ["b48-doc-mar17a", "2027-03-17T23:59:00Z", 0.56],
  ["b48-doc-mar17b", "2027-03-17T23:59:00Z", 0.43],
  ["b48-doc-mar17c", "2027-03-17T23:59:00Z", 0.74],
  ["b48-flag-mar31", "2027-03-31T23:59:00Z", 0.5],
  ["b48-doc-apr12", "2027-04-12T04:00:00Z", 0.19],
  ["b48-doc-apr18", "2027-04-18T23:59:00Z", 0.62],
  ["b48-doc-apr21", "2027-04-21T23:59:00Z", 0.61],
  ["b48-doc-apr25", "2027-04-25T23:59:00Z", 0.52],
  ["b48-doc-apr29a", "2027-04-29T13:00:00Z", 0.62],
  ["b48-doc-apr29b", "2027-04-29T14:00:00Z", 0.64],
  ["b48-doc-may02", "2027-05-02T23:59:00Z", 0.41],
  ["b48-doc-may05", "2027-05-05T23:59:00Z", 0.56],
  ["b48-doc-may07a", "2027-05-07T23:59:00Z", 0.62],
  ["b48-doc-may07b", "2027-05-07T23:59:00Z", 0.56],
  ["b48-doc-may07c", "2027-05-07T23:59:00Z", 0.65],
  ["b48-doc-may08", "2027-05-08T23:59:00Z", 0.66],
  ["b48-doc-may09", "2027-05-09T23:59:00Z", 0.44],
  ["b48-doc-may13a", "2027-05-13T23:59:00Z", 0.62],
  ["b48-doc-may13b", "2027-05-13T23:59:00Z", 0.58],
  ["b48-doc-may16a", "2027-05-16T04:00:00Z", 0.68],
  ["b48-doc-may16b", "2027-05-16T04:00:00Z", 0.31],
  ["b48-doc-may24", "2027-05-24T23:59:00Z", 0.39],
  ["b48-doc-may31", "2027-05-31T23:59:00Z", 0.77],
  ["b48-doc-jun02a", "2027-06-02T15:00:00Z", 0.54],
  ["b48-doc-jun02b", "2027-06-02T23:59:00Z", 0.46],
  ["b48-doc-jun03", "2027-06-03T23:59:00Z", 0.64],
  ["b48-doc-jun06a", "2027-06-06T04:00:00Z", 0.35],
  ["b48-doc-jun06b", "2027-06-06T23:59:00Z", 0.36],
  ["b48-doc-jun07", "2027-06-07T04:00:00Z", 0.55],
  ["b48-doc-jun14", "2027-06-14T23:59:00Z", 0.43],
  ["b48-doc-jun20", "2027-06-20T23:59:00Z", 0.8],
  ["b48-doc-jun22", "2027-06-22T04:00:00Z", 0.46],
  ["b48-doc-jun23", "2027-06-23T23:59:00Z", 0.57],
  ["b48-doc-jun30a", "2027-06-30T04:00:00Z", 0.45],
  ["b48-doc-jun30b", "2027-06-30T23:59:00Z", 0.66],
  ["b48-doc-jun30c", "2027-06-30T23:59:00Z", 0.62],
  ["b48-doc-jun30d", "2027-06-30T23:59:00Z", 0.71],
  ["b48-doc-jun30e", "2027-06-30T23:59:00Z", 0.54],
  ["b48-doc-jun30f", "2027-06-30T23:59:00Z", 0.4],
  ["b48-doc-jun30g", "2027-06-30T23:59:00Z", 0.68],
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
    seed("b48-seed-feb28", "2027-02-28T23:59:59Z",
      "2027-03-01T17:59:20Z"),
    seed("b48-seed-mar17a", "2027-03-17T23:59:59Z",
      "2027-03-18T16:59:20Z"),
    seed("b48-seed-mar17b", "2027-03-17T23:59:59Z",
      "2027-03-18T16:59:20Z"),
    seed("b48-seed-2028", "2028-02-29T23:59:59Z",
      "2028-03-01T17:59:20Z"),
  ];
  const ineligible = { id: "b48-ineligible-jan31",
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
  out.gate50.scenarios.map(s => [s.id, s]));

test("B48 Apr-Jun partition 36 = 36 documented + 0 flagged + 0 seeds + 0 ineligible", () => {
  const f = fixture();
  const before = JSON.stringify(f.all);
  const out = aj.buildAprJunReadiness(f.all, opts(f));
  assert.strictEqual(out.ok, true, out.errors.join("; "));
  assert.strictEqual(out.counts.supplied, 74);
  assert.deepStrictEqual(out.counts.suppliedByCategory, {
    "documented-scorable": 64, "flagged-undocumented-050": 5,
    "refused-undecided-seed": 4, "source-ineligible": 1,
    "owner-excluded": 0 });
  assert.strictEqual(out.counts.eligible, 73);
  const month = (due, by) => {
    assert.strictEqual(due, by["documented-scorable"]);
    assert.strictEqual(by["flagged-undocumented-050"], 0);
    assert.strictEqual(by["refused-undecided-seed"], 0);
    assert.strictEqual(by["source-ineligible"], 0);
  };
  assert.strictEqual(out.counts.aprilDue, 6);
  assert.strictEqual(out.counts.mayDue, 13);
  assert.strictEqual(out.counts.juneDue, 17);
  month(out.counts.aprilDue, out.counts.aprilByCategory);
  month(out.counts.mayDue, out.counts.mayByCategory);
  month(out.counts.juneDue, out.counts.juneByCategory);
  assert.strictEqual(out.counts.aprJunDue, 36);
  assert.strictEqual(out.counts.aprJunGateCountableToday, 36);
  assert.strictEqual(out.counts.aprilGateCountableToday, 6);
  assert.strictEqual(out.counts.mayGateCountableToday, 13);
  assert.strictEqual(out.counts.juneGateCountableToday, 17);
  assert.strictEqual(out.counts.aprJunFlaggedExcludedFromGateN, 0);
  assert.strictEqual(out.counts.aprJunSeedsExcludedFromGateN, 0);
  assert.strictEqual(out.counts.aprJunSourceIneligible, 0);
  assert.strictEqual(out.counts.dueAtAsOf, 0);
  assert.strictEqual(out.counts.resolvedN, 0);
  assert.deepStrictEqual(out.aprilDueByDate, {
    "2027-04-12": 1, "2027-04-18": 1, "2027-04-21": 1,
    "2027-04-25": 1, "2027-04-29": 2 });
  assert.deepStrictEqual(out.mayDueByDate, {
    "2027-05-02": 1, "2027-05-05": 1, "2027-05-07": 3,
    "2027-05-08": 1, "2027-05-09": 1, "2027-05-13": 2,
    "2027-05-16": 2, "2027-05-24": 1, "2027-05-31": 1 });
  assert.deepStrictEqual(out.juneDueByDate, {
    "2027-06-02": 2, "2027-06-03": 1, "2027-06-06": 2,
    "2027-06-07": 1, "2027-06-14": 1, "2027-06-20": 1,
    "2027-06-22": 1, "2027-06-23": 1, "2027-06-30": 7 });
  assert.ok(out.aprJunDue.every(e =>
    e.status === "preview-not-yet-due" && e.resolvable === false),
    "no check executed or resolvable before its deadline");
  assert.ok(out.aprJunDue.every(e => /^[0-9a-f]{12}$/.test(e.idHash)));
  assert.ok(out.aprJunDue.every(e => e.sourceOfTruthPresent));
  const serialized = JSON.stringify(out);
  assert.ok(!serialized.includes("exceeds 10"), "no proposition echo");
  assert.ok(!serialized.includes("Official dataset first release"),
    "no source-of-truth text echo");
  assert.ok(!serialized.includes("b48-doc-apr12"), "no raw id echo");
  assert.strictEqual(JSON.stringify(f.all), before, "inputs unmutated");
  assert.deepStrictEqual(aj.buildAprJunReadiness(f.all, opts(f)), out,
    "deterministic");
});

test("B48 cumulative Jan-Jun gate50 exact; gate20 reconciles with B47/B40", () => {
  const f = fixture();
  const out = aj.buildAprJunReadiness(f.all, opts(f));
  const s = byId(out);
  const a = s["seeds-excluded+flagged-excluded-b37-option-a"];
  assert.deepStrictEqual(a.cumulativeDeadlineDueBy, {
    "2027-01-31": 7, "2027-02-28": 17, "2027-03-17": 28,
    "2027-03-31": 28, "2027-04-30": 34, "2027-05-31": 47,
    "2027-06-30": 64 });
  assert.strictEqual(a.supplyJanJun, 64);
  assert.strictEqual(a.voidBufferJanJun, 14);
  assert.strictEqual(a.earliest50thDeadline, "2027-06-03T23:59:00.000Z");
  assert.strictEqual(a.gate50CrossingMonth, "2027-06");
  assert.strictEqual(a.supplyBy20270317, 28);
  assert.strictEqual(a.voidBufferBy20270317, 8);
  assert.strictEqual(a.earliest20thDeadline, "2027-03-13T23:00:00.000Z");
  assert.strictEqual(a.hypothetical, false);
  assert.strictEqual(out.gate50.optionA.supplyJanJun, 64);
  assert.strictEqual(out.gate50.optionA.voidBufferJanJun, 14);
  assert.strictEqual(out.gate20CrossCheck.reconciledWithB47, true);
  assert.strictEqual(out.gate20CrossCheck.optionA.voidBufferBy20270317, 8);
  const straw = s["seeds-excluded+flagged-strawman-b37-option-c"];
  assert.strictEqual(straw.supplyJanJun, 69);
  assert.strictEqual(straw.voidBufferJanJun, 19);
  assert.strictEqual(straw.earliest50thDeadline,
    "2027-05-16T04:00:00.000Z");
  assert.strictEqual(straw.strawmanOnly, 5);
  assert.strictEqual(straw.gateCountableTotal, 64,
    "strawman supply earns no gate credit for flagged records");
  const contemp = s["seeds-excluded+flagged-contemporaneous-b37-option-b"];
  assert.strictEqual(contemp.supplyJanJun, 69);
  assert.strictEqual(contemp.gateCountableTotal, 69);
  const seeds = s["seeds-countable+flagged-excluded-b37-option-a"];
  assert.deepStrictEqual(seeds.cumulativeDeadlineDueBy, {
    "2027-01-31": 7, "2027-02-28": 18, "2027-03-17": 31,
    "2027-03-31": 31, "2027-04-30": 37, "2027-05-31": 50,
    "2027-06-30": 67 });
  assert.strictEqual(seeds.voidBufferJanJun, 17);
  assert.strictEqual(seeds.earliest50thDeadline,
    "2027-05-31T23:59:00.000Z",
    "50th lands exactly on the May month-end in this row");
  assert.strictEqual(seeds.gateCountableTotal, 68,
    "gate total includes the 2028 seed; Jan-Jun supply does not");
  const both = s["seeds-countable+flagged-contemporaneous"];
  assert.strictEqual(both.supplyJanJun, 72);
  assert.strictEqual(both.voidBufferJanJun, 22);
  assert.strictEqual(both.earliest50thDeadline,
    "2027-05-13T23:59:00.000Z");
  assert.strictEqual(both.gateCountableTotal, 73);
  for (const sc of out.gate50.scenarios) {
    assert.strictEqual(sc.resolvedN, 0, sc.id + ": supply is not resolved");
    assert.strictEqual(sc.voidBufferJanJun, sc.supplyJanJun - 50,
      sc.id + ": signed gate50 buffer arithmetic");
    assert.strictEqual(sc.voidBufferBy20270317,
      sc.supplyBy20270317 - 20, sc.id + ": signed gate20 buffer");
  }
});

test("B48 decision clocks: B37 before 2027-01-18, seeds before deadlines, none in Apr-Jun", () => {
  const f = fixture();
  const out = aj.buildAprJunReadiness(f.all, opts(f));
  assert.strictEqual(out.b37.firstDecisionDeadline, "2027-01-18");
  assert.strictEqual(out.b37.firstFlaggedDeadline,
    "2027-01-18T15:00:00.000Z");
  assert.strictEqual(out.b37.flaggedDueInAprJun, 0);
  assert.deepStrictEqual(out.b37.flaggedDeadlines.map(d => d.deadline),
    ["2027-01-18T15:00:00.000Z", "2027-01-27T15:00:00.000Z",
     "2027-01-27T20:00:00.000Z", "2027-02-15T05:00:00.000Z",
     "2027-03-31T23:59:00.000Z"],
    "every B37 clock expires before the Apr-Jun window opens");
  assert.strictEqual(out.b37.decisionWindowOpenAtAsOf, true);
  assert.strictEqual(out.seedDecision.seedsDueInAprJun, 0);
  assert.deepStrictEqual(
    out.seedDecision.seedDeadlines.map(d => d.deadline),
    ["2027-02-28T23:59:59.000Z", "2027-03-17T23:59:59.000Z",
     "2027-03-17T23:59:59.000Z", "2028-02-29T23:59:59.000Z"]);
  for (const c of aj.CATEGORIES)
    assert.ok(out.sourceOfTruthByCategory[c].length > 20, c);
  assert.ok(out.completenessRules.some(s => /early check refused/.test(s)));
  assert.ok(out.completenessRules.some(s =>
    /selective exclusion refused/.test(s)));
});

test("B48 mutations move the arithmetic or are refused, never silently absorbed", () => {
  const f = fixture();
  const base = aj.buildAprJunReadiness(f.all, opts(f));
  /* Deadline mutation: the 50th documented record slips out of
   * the Jan-Jun window — supply, buffer and crossing all move. */
  const slipped = f.all.map(r => r.id === "b48-doc-jun03"
    ? Object.assign({}, r, { deadline: "2027-07-03T23:59:00Z" }) : r);
  const out1 = aj.buildAprJunReadiness(slipped, opts(f));
  assert.strictEqual(out1.ok, true, out1.errors.join("; "));
  assert.strictEqual(out1.counts.aprJunDue, 35);
  assert.strictEqual(out1.counts.juneDue, 16);
  assert.strictEqual(out1.gate50.optionA.supplyJanJun, 63);
  assert.strictEqual(out1.gate50.optionA.voidBufferJanJun, 13);
  assert.strictEqual(out1.gate50.optionA.earliest50thDeadline,
    "2027-06-06T04:00:00.000Z");
  assert.notDeepStrictEqual(out1.gate50.optionA, base.gate50.optionA);
  /* Category mutation: a flagged deadline moved into April
   * shows up in the April partition, not in gate-countable. */
  const flagMoved = f.all.map(r => r.id === "b48-flag-mar31"
    ? Object.assign({}, r, { deadline: "2027-04-15T23:59:00Z" }) : r);
  const out2 = aj.buildAprJunReadiness(flagMoved, opts(f));
  assert.strictEqual(out2.ok, true, out2.errors.join("; "));
  assert.strictEqual(out2.counts.aprilByCategory["flagged-undocumented-050"], 1);
  assert.strictEqual(out2.counts.aprJunGateCountableToday, 36,
    "flagged April record earns no gate N");
  assert.strictEqual(out2.b37.flaggedDueInAprJun, 1);
  /* Seed mutation into May: seed partition moves, Option A
   * supply is unchanged, seed-countable row moves. */
  const seedMoved = f.all.map(r => r.id === "b48-seed-feb28"
    ? Object.assign({}, r, { deadline: "2027-05-10T23:59:59Z" }) : r);
  const out3 = aj.buildAprJunReadiness(seedMoved, opts(f));
  assert.strictEqual(out3.ok, true, out3.errors.join("; "));
  assert.strictEqual(out3.counts.mayByCategory["refused-undecided-seed"], 1);
  assert.strictEqual(out3.gate50.optionA.supplyJanJun, 64);
  assert.strictEqual(byId(out3)[
    "seeds-countable+flagged-excluded-b37-option-a"]
    .cumulativeDeadlineDueBy["2027-02-28"], 17);
  /* Comparator mutation: an unflagged documented record turned
   * exactly-0.50-undocumented means the flagged set is stale. */
  const compMutated = f.all.map(r => r.id === "b48-doc-apr12"
    ? Object.assign({}, r, { comparatorProbability: 0.5,
        comparatorDocumented: false }) : r);
  const out4 = aj.buildAprJunReadiness(compMutated, opts(f));
  assert.strictEqual(out4.ok, false);
  assert.ok(out4.errors.some(s => /flagged set incomplete/.test(s)));
  /* Flagged-set mutation: swapping in a documented id. */
  const swapped = f.flaggedIds.slice();
  swapped[0] = "b48-doc-apr12";
  const out5 = aj.buildAprJunReadiness(f.all,
    { asOf: AS_OF, flaggedIds: swapped, expectedFlaggedCount: 5 });
  assert.strictEqual(out5.ok, false);
  assert.ok(out5.errors.some(s => /not exactly 0\.50/.test(s)));
});

test("B48 fail-closed: missing asOf/flagged set, wrong pin, resolved claim, duplicate", () => {
  const f = fixture();
  assert.strictEqual(aj.buildAprJunReadiness(f.all,
    { flaggedIds: f.flaggedIds }).ok, false, "explicit asOf required");
  assert.strictEqual(aj.buildAprJunReadiness(f.all,
    { asOf: AS_OF }).ok, false, "flagged set must be explicit");
  assert.strictEqual(aj.buildAprJunReadiness(f.all,
    { asOf: AS_OF, flaggedIds: f.flaggedIds,
      expectedFlaggedCount: 3 }).ok, false, "pin mismatch refused");
  assert.strictEqual(aj.buildAprJunReadiness([], opts(f)).ok, false,
    "empty supplied set refused");
  const claimed = f.all.concat([]);
  claimed[0] = Object.assign({}, claimed[0], { status: "resolved" });
  const out = aj.buildAprJunReadiness(claimed, opts(f));
  assert.strictEqual(out.ok, false);
  assert.ok(out.errors.some(s => /claim resolved/.test(s)));
  assert.strictEqual(aj.buildAprJunReadiness(
    f.all.concat([f.seeds[0]]), opts(f)).ok, false,
    "duplicate refused");
  const backdated = aj.buildAprJunReadiness(f.all,
    { asOf: "2026-12-01T00:00:00Z", flaggedIds: f.flaggedIds });
  assert.strictEqual(backdated.ok, false,
    "snapshot before locks refused");
  assert.ok(!JSON.stringify(backdated).includes("b48-doc-apr12"),
    "errors are idHash-only");
});

test("B48 checks: documented counts, flagged accounted-only, seed/ineligible refused for gate", () => {
  const f = fixture();
  const checks = f.recs.map(r => completeCheck(r));
  const out = aj.validateAprJunChecks(f.all, checks,
    { asOf: "2027-07-01", flaggedIds: f.flaggedIds,
      expectedFlaggedCount: 5 });
  assert.strictEqual(out.ok, true, out.errors.join("; "));
  assert.strictEqual(out.complete, true);
  assert.strictEqual(out.counts.countsTowardGateN, 64,
    "only documented binary checks count (28 Jan-Mar + 36 Apr-Jun)");
  assert.strictEqual(out.counts.flaggedAccountedExcludedFromGateN, 5);
  assert.strictEqual(out.counts.resolvedN, 64);
  const seedCheck = aj.validateAprJunChecks(f.all,
    checks.concat([{ predictionId: f.seeds[1].id, outcome: 1,
      executedCheck: true }]),
    { asOf: "2027-07-01", flaggedIds: f.flaggedIds });
  assert.strictEqual(seedCheck.ok, false);
  assert.strictEqual(seedCheck.counts.seedOrIneligibleChecksRefused, 1);
  assert.strictEqual(seedCheck.counts.countsTowardGateN, 64,
    "seed check never inflates gate N");
  const ineligibleCheck = aj.validateAprJunChecks(f.all,
    [{ predictionId: f.ineligible.id, outcome: 1,
      executedCheck: true }],
    { asOf: "2027-07-01", flaggedIds: f.flaggedIds });
  assert.strictEqual(ineligibleCheck.counts.countsTowardGateN, 0);
  assert.strictEqual(ineligibleCheck.gateClaimBlocked, true);
});

test("B48 B27 refusals inherited: early, incomplete, uncited void, duplicate, future, selective", () => {
  const f = fixture();
  const v = (checks, asOf) => aj.validateAprJunChecks(f.all, checks,
    { asOf: asOf || "2027-07-01", flaggedIds: f.flaggedIds });
  const aprDoc = f.recs.find(r => r.id === "b48-doc-apr12");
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
  assert.match(out.results[0].errors.join("; "),
    /cite the locked voidRule exactly/);
  const citedVoid = Object.assign({}, uncitedVoid,
    { ruleCitation: aprDoc.voidRule });
  out = v([citedVoid].concat(
    f.recs.filter(r => r.id !== aprDoc.id).map(r => completeCheck(r))));
  assert.strictEqual(out.counts.voidTieAccounted, 1);
  assert.strictEqual(out.counts.countsTowardGateN, 63,
    "accepted void accounted, never gate N (void buffer absorbs it)");
  out = v([completeCheck(aprDoc), completeCheck(aprDoc, { outcome: 0 })]);
  assert.strictEqual(out.counts.accepted, 1, "duplicate refused");
  assert.strictEqual(out.counts.countsTowardGateN, 1);
  out = v([completeCheck(aprDoc, {
    resolvedAt: "2027-07-10T09:00:00Z",
    sourceRetrievedAt: "2027-07-10T08:30:00Z" })]);
  assert.strictEqual(out.counts.accepted, 0, "future-dated refused");
  out = v([completeCheck(aprDoc)]);
  assert.strictEqual(out.complete, false, "selective exclusion blocks");
  assert.strictEqual(out.gateClaimBlocked, true);
  assert.strictEqual(out.counts.missingDue, 68,
    "every due locked record (Jan-Mar included) must be accounted");
  assert.ok(out.warnings.some(s => /selective exclusion refused/i.test(s)));
  assert.ok(!JSON.stringify(out).includes("b48-flag-mar31"),
    "missing-due output is idHash-only");
});

test("B48 CLI readiness/validate over synthetic input, exit codes honest", () => {
  const f = fixture();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b48-"));
  const tool = path.join(__dirname, "..", "tools",
    "apr-jun-resolution-readiness.js");
  const inFile = path.join(dir, "in.json");
  fs.writeFileSync(inFile, JSON.stringify({ records: f.all,
    asOf: AS_OF, flaggedIds: f.flaggedIds, expectedFlaggedCount: 5 }));
  let run = spawnSync(process.execPath, [tool, "readiness", inFile],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 0, run.stderr);
  const out = JSON.parse(run.stdout);
  assert.strictEqual(out.counts.aprJunDue, 36);
  assert.strictEqual(out.gate50.optionA.voidBufferJanJun, 14);
  assert.ok(!run.stdout.includes("exceeds 10"));
  fs.writeFileSync(inFile, JSON.stringify({ records: f.all,
    checks: [completeCheck(f.recs[0])], asOf: "2027-07-01",
    flaggedIds: f.flaggedIds }));
  run = spawnSync(process.execPath, [tool, "validate", inFile],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 1, "incomplete accounting exits non-zero");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("B48 doc pins Apr-Jun counts, gate50 supply, decision clocks and frozen rating", () => {
  assert.match(doc, /74 = 64 documented-scorable \+ 5/);
  assert.match(doc, /eligible 73/);
  assert.match(doc, /Apr\+May\+Jun 2027 deadline-due = 36 = 36 documented \+\s+0 flagged \+ 0 refused-undecided seeds \+ 0 source-ineligible/);
  assert.match(doc, /Gate-countable today: \*\*36\*\* \(Apr 6, May 13, Jun 17\)/);
  assert.match(doc, /\*\*64\*\* \| \*\*8 \/ 2027-03-13\*\* \| \*\*14 \/ 2027-06-03\*\* \| \*\*64\*\*/);
  assert.match(doc, /cumulative 7, 17, 28, 34, 47, 64/);
  assert.match(doc, /gate20\s+buffer 8 \/ earliest 2027-03-13/);
  assert.match(doc, /gate50 buffer 14 \/ earliest\s+2027-06-03/);
  assert.match(doc, /first\s+flagged deadline overall is \*\*2027-01-18\*\*/);
  assert.match(doc, /c1a5a1729ba5/);
  assert.match(doc, /resolved N=0/);
  assert.match(doc, /3\.8\/5\*\* frozen/);
  assert.match(doc, /cohort 51\/60, queue 60 \(counts only/);
  assert.match(doc, /nothing\s+is resolved and no check is executed early/i);
  assert.match(doc, /synthetic fixtures only/);
  assert.match(doc, /same-model work is not\s+independent verification/i);
  assert.ok(!/gate(20|50) (is )?(met|reached|achieved)/i.test(doc));
});
