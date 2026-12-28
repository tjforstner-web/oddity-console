"use strict";
/* B47 synthetic fixtures only: no real ledger or cohort content is
 * read here. The fixture mirrors the real Jan/Feb/Mar 2027 shape
 * (Jan 11 = 7 documented + 3 flagged + 1 source-ineligible;
 * Feb 12 = 10 + 1 + 1 seed; Mar 14 = 11 + 1 + 2 seeds; plus the
 * 2028 seed) with invented propositions and the real deadline
 * dates, so cumulative gate20 numbers match the doc. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const fm = require("../tools/feb-mar-resolution-readiness.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/feb-mar-resolution-readiness-b47.md"), "utf8");
const NOW = "2026-12-28T06:00:00Z";
const AS_OF = "2026-12-28T12:00:00Z";

function draft(over) {
  const passage = "Primary source states the measured value and reporting date";
  return Object.assign({
    id: "pred-b47-1",
    proposition: "Measured value exceeds 10 by the deadline date",
    resolutionTest: "Official dataset value exceeds 10; tie at exactly 10 counts false",
    sourceOfTruth: "Official dataset first release",
    deadline: "2027-02-01T23:59:00Z", timezone: "UTC",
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
 * real Jan/Feb/Mar deadline shape. */
const SPECS = [
  ["b47-doc-jan06", "2027-01-06T12:00:00Z", 0.42],
  ["b47-flag-jan18", "2027-01-18T15:00:00Z", 0.5],
  ["b47-doc-jan20", "2027-01-20T08:00:00Z", 0.72],
  ["b47-doc-jan22", "2027-01-22T06:00:00Z", 0.8],
  ["b47-flag-jan27a", "2027-01-27T15:00:00Z", 0.5],
  ["b47-flag-jan27b", "2027-01-27T20:00:00Z", 0.5],
  ["b47-doc-jan28", "2027-01-28T14:00:00Z", 0.62],
  ["b47-doc-jan30", "2027-01-30T23:59:00Z", 0.46],
  ["b47-doc-jan31a", "2027-01-31T12:00:00Z", 0.6],
  ["b47-doc-jan31b", "2027-01-31T23:59:00Z", 0.19],
  ["b47-doc-feb01a", "2027-02-01T23:59:00Z", 0.42],
  ["b47-doc-feb01b", "2027-02-01T23:59:00Z", 0.55],
  ["b47-doc-feb01c", "2027-02-01T23:59:00Z", 0.38],
  ["b47-doc-feb04", "2027-02-04T13:00:00Z", 0.66],
  ["b47-doc-feb07", "2027-02-07T23:59:00Z", 0.44],
  ["b47-doc-feb08a", "2027-02-08T05:00:00Z", 0.71],
  ["b47-doc-feb08b", "2027-02-08T23:59:00Z", 0.33],
  ["b47-doc-feb09", "2027-02-09T04:30:00Z", 0.58],
  ["b47-doc-feb11", "2027-02-11T23:59:00Z", 0.47],
  ["b47-flag-feb15", "2027-02-15T05:00:00Z", 0.5],
  ["b47-doc-feb15", "2027-02-15T23:59:00Z", 0.64],
  ["b47-doc-mar01a", "2027-03-01T23:59:00Z", 0.41],
  ["b47-doc-mar01b", "2027-03-01T23:59:00Z", 0.69],
  ["b47-doc-mar13", "2027-03-13T23:00:00Z", 0.52],
  ["b47-doc-mar14a", "2027-03-14T23:59:00Z", 0.36],
  ["b47-doc-mar14b", "2027-03-14T23:59:00Z", 0.77],
  ["b47-doc-mar15a", "2027-03-15T04:00:00Z", 0.48],
  ["b47-doc-mar15b", "2027-03-15T23:59:00Z", 0.61],
  ["b47-doc-mar15c", "2027-03-15T23:59:00Z", 0.29],
  ["b47-doc-mar17a", "2027-03-17T23:59:00Z", 0.56],
  ["b47-doc-mar17b", "2027-03-17T23:59:00Z", 0.43],
  ["b47-doc-mar17c", "2027-03-17T23:59:00Z", 0.74],
  ["b47-flag-mar31", "2027-03-31T23:59:00Z", 0.5],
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
    seed("b47-seed-feb28", "2027-02-28T23:59:59Z",
      "2027-03-01T17:59:20Z"),
    seed("b47-seed-mar17a", "2027-03-17T23:59:59Z",
      "2027-03-18T16:59:20Z"),
    seed("b47-seed-mar17b", "2027-03-17T23:59:59Z",
      "2027-03-18T16:59:20Z"),
    seed("b47-seed-2028", "2028-02-29T23:59:59Z",
      "2028-03-01T17:59:20Z"),
  ];
  const ineligible = { id: "b47-ineligible-jan31",
    deadline: "2027-01-31T23:59:59Z",
    checkAt: "2027-01-05T17:59:20Z", brierEligible: false,
    status: "pending" };
  return { recs, flaggedIds, seeds, ineligible,
    all: recs.concat(seeds, [ineligible]) };
}
function completeCheck(r, over) {
  return Object.assign({
    predictionId: r.id, outcome: 1, executedCheck: true,
    recordHash: r.hash, resolvedAt: "2027-04-01T09:00:00Z",
    checkedBy: "operator", checkSource: "Official dataset first release",
    sourceLocator: "https://example.test/data release table 1",
    sourceRetrievedAt: "2027-04-01T08:30:00Z",
    outcomeEvidence: "Dataset first release reports value 12 for the period",
    resolutionRuleCitation: r.resolutionTest,
  }, over || {});
}
const opts = f => ({ asOf: AS_OF, flaggedIds: f.flaggedIds,
  expectedFlaggedCount: 5 });

test("B47 Feb+Mar partition 26 = 21 documented + 2 flagged + 3 seeds + 0 ineligible", () => {
  const f = fixture();
  const before = JSON.stringify(f.all);
  const out = fm.buildFebMarReadiness(f.all, opts(f));
  assert.strictEqual(out.ok, true, out.errors.join("; "));
  assert.strictEqual(out.counts.supplied, 38);
  assert.deepStrictEqual(out.counts.suppliedByCategory, {
    "documented-scorable": 28, "flagged-undocumented-050": 5,
    "refused-undecided-seed": 4, "source-ineligible": 1,
    "owner-excluded": 0 });
  assert.strictEqual(out.counts.februaryDue, 12);
  assert.deepStrictEqual(out.counts.februaryByCategory, {
    "documented-scorable": 10, "flagged-undocumented-050": 1,
    "refused-undecided-seed": 1, "source-ineligible": 0,
    "owner-excluded": 0 });
  assert.strictEqual(out.counts.marchDue, 14);
  assert.deepStrictEqual(out.counts.marchByCategory, {
    "documented-scorable": 11, "flagged-undocumented-050": 1,
    "refused-undecided-seed": 2, "source-ineligible": 0,
    "owner-excluded": 0 });
  assert.strictEqual(out.counts.febMarDue, 26);
  assert.strictEqual(out.counts.febMarGateCountableToday, 21);
  assert.strictEqual(out.counts.februaryGateCountableToday, 10);
  assert.strictEqual(out.counts.marchGateCountableToday, 11);
  assert.strictEqual(out.counts.febMarSourceIneligible, 0);
  assert.strictEqual(out.counts.dueAtAsOf, 0);
  assert.strictEqual(out.counts.resolvedN, 0);
  assert.deepStrictEqual(out.februaryDueByDate, {
    "2027-02-01": 3, "2027-02-04": 1, "2027-02-07": 1,
    "2027-02-08": 2, "2027-02-09": 1, "2027-02-11": 1,
    "2027-02-15": 2, "2027-02-28": 1 });
  assert.deepStrictEqual(out.marchDueByDate, {
    "2027-03-01": 2, "2027-03-13": 1, "2027-03-14": 2,
    "2027-03-15": 3, "2027-03-17": 5, "2027-03-31": 1 });
  assert.ok(out.febMarDue.every(e =>
    e.status === "preview-not-yet-due" && e.resolvable === false),
    "no check executed or resolvable before its deadline");
  assert.ok(out.febMarDue.every(e => /^[0-9a-f]{12}$/.test(e.idHash)));
  const serialized = JSON.stringify(out);
  assert.ok(!serialized.includes("exceeds 10"), "no proposition echo");
  assert.ok(!serialized.includes("Official dataset first release"),
    "no source-of-truth text echo");
  assert.ok(!serialized.includes("b47-doc-feb01a"), "no raw id echo");
  assert.strictEqual(JSON.stringify(f.all), before, "inputs unmutated");
  assert.deepStrictEqual(fm.buildFebMarReadiness(f.all, opts(f)), out,
    "deterministic");
});

test("B47 cumulative gate20 supply by Mar 17/18 exact under Option A and seeds scenarios", () => {
  const f = fixture();
  const out = fm.buildFebMarReadiness(f.all, opts(f));
  const byId = Object.fromEntries(
    out.gate20.scenarios.map(s => [s.id, s]));
  const a = byId["seeds-excluded+flagged-excluded-b37-option-a"];
  assert.deepStrictEqual(a.cumulativeDeadlineDueBy, {
    "2027-01-31": 7, "2027-02-28": 17, "2027-03-17": 28,
    "2027-03-18": 28, "2027-03-31": 28 });
  assert.strictEqual(a.voidBufferBy20270317, 8);
  assert.strictEqual(a.voidBufferBy20270318, 8);
  assert.strictEqual(a.earliest20thDeadline, "2027-03-13T23:00:00.000Z");
  assert.strictEqual(a.hypothetical, false);
  assert.strictEqual(out.gate20.optionA.supplyBy20270317, 28);
  const seeds = byId["seeds-countable+flagged-excluded-b37-option-a"];
  assert.strictEqual(seeds.supplyBy20270317, 31);
  assert.strictEqual(seeds.supplyBy20270318, 31,
    "Mar 18 is a checkAt date, not a deadline; supply identical");
  assert.strictEqual(seeds.voidBufferBy20270317, 11);
  assert.strictEqual(seeds.earliest20thDeadline,
    "2027-03-01T23:59:00.000Z");
  assert.strictEqual(seeds.hypothetical, true);
  const straw = byId["seeds-excluded+flagged-strawman-b37-option-c"];
  assert.strictEqual(straw.supplyBy20270317, 32);
  assert.strictEqual(straw.voidBufferBy20270317, 12);
  assert.strictEqual(straw.earliest20thDeadline,
    "2027-02-15T05:00:00.000Z");
  assert.strictEqual(straw.strawmanOnly, 5);
  assert.strictEqual(straw.gateCountableTotal, a.gateCountableTotal,
    "strawman supply earns no gate credit for flagged records");
  const both = byId["seeds-countable+flagged-contemporaneous"];
  assert.strictEqual(both.supplyBy20270317, 35);
  assert.strictEqual(both.voidBufferBy20270317, 15);
  for (const s of out.gate20.scenarios) {
    assert.strictEqual(s.resolvedN, 0, s.id + ": supply is not resolved");
    assert.strictEqual(s.voidBufferBy20270317,
      s.supplyBy20270317 - 20, s.id + ": signed buffer arithmetic");
  }
});

test("B47 B37 clock 2027-01-18 before Feb/Mar flagged; seed decision deadlines", () => {
  const f = fixture();
  const out = fm.buildFebMarReadiness(f.all, opts(f));
  assert.strictEqual(out.b37.firstDecisionDeadline, "2027-01-18");
  assert.strictEqual(out.b37.firstFlaggedDeadline,
    "2027-01-18T15:00:00.000Z");
  assert.strictEqual(out.b37.flaggedDueInFebMar, 2);
  assert.deepStrictEqual(out.b37.flaggedFebMarDeadlines.map(d => d.deadline),
    ["2027-02-15T05:00:00.000Z", "2027-03-31T23:59:00.000Z"]);
  assert.strictEqual(out.b37.decisionWindowOpenAtAsOf, true);
  assert.strictEqual(out.seedDecision.seedsDueInFebMar, 3);
  assert.deepStrictEqual(
    out.seedDecision.seedFebMarDeadlines.map(d => d.deadline),
    ["2027-02-28T23:59:59.000Z", "2027-03-17T23:59:59.000Z",
      "2027-03-17T23:59:59.000Z"]);
  assert.deepStrictEqual(
    out.seedDecision.seedFebMarDeadlines.map(d => d.checkAt),
    ["2027-03-01T17:59:20.000Z", "2027-03-18T16:59:20.000Z",
      "2027-03-18T16:59:20.000Z"]);
  for (const c of fm.CATEGORIES)
    assert.ok(out.sourceOfTruthByCategory[c].length > 20, c);
  assert.match(out.sourceOfTruthByCategory["flagged-undocumented-050"],
    /no gate N until a B37 owner decision/);
  assert.match(out.sourceOfTruthByCategory["refused-undecided-seed"],
    /B33\/B34 owner decision/);
  assert.ok(out.completenessRules.some(s => /early check refused/.test(s)));
  assert.ok(out.completenessRules.some(s =>
    /selective exclusion refused/.test(s)));
});

test("B47 fail-closed: missing asOf/flagged set, wrong pin, resolved claim, duplicate", () => {
  const f = fixture();
  assert.strictEqual(fm.buildFebMarReadiness(f.all,
    { flaggedIds: f.flaggedIds }).ok, false, "explicit asOf required");
  assert.strictEqual(fm.buildFebMarReadiness(f.all,
    { asOf: AS_OF }).ok, false, "flagged set must be explicit");
  assert.strictEqual(fm.buildFebMarReadiness(f.all,
    { asOf: AS_OF, flaggedIds: f.flaggedIds,
      expectedFlaggedCount: 3 }).ok, false, "pin mismatch refused");
  const claimed = f.all.concat([]);
  claimed[0] = Object.assign({}, claimed[0], { status: "resolved" });
  const out = fm.buildFebMarReadiness(claimed, opts(f));
  assert.strictEqual(out.ok, false);
  assert.ok(out.errors.some(s => /claim resolved/.test(s)));
  assert.strictEqual(fm.buildFebMarReadiness(
    f.all.concat([f.seeds[0]]), opts(f)).ok, false,
    "duplicate refused");
  const backdated = fm.buildFebMarReadiness(f.all,
    { asOf: "2026-12-01T00:00:00Z", flaggedIds: f.flaggedIds });
  assert.strictEqual(backdated.ok, false,
    "snapshot before locks refused");
  assert.ok(!JSON.stringify(backdated).includes("b47-doc-feb01a"),
    "errors are idHash-only");
  const undocumented = f.all.map(r => r.id === "b47-doc-feb01a"
    ? Object.assign({}, r, { comparatorProbability: 0.5,
        comparatorDocumented: false }) : r);
  const incompleteFlagged = fm.buildFebMarReadiness(undocumented,
    opts(f));
  assert.strictEqual(incompleteFlagged.ok, false,
    "unflagged exactly-0.50 undocumented record refused: " +
    "flagged set incomplete");
});

test("B47 checks: documented counts, flagged accounted-only, seed/ineligible refused for gate", () => {
  const f = fixture();
  const checks = f.recs.map(r => completeCheck(r));
  const out = fm.validateFebMarChecks(f.all, checks,
    { asOf: "2027-04-01", flaggedIds: f.flaggedIds,
      expectedFlaggedCount: 5 });
  assert.strictEqual(out.ok, true, out.errors.join("; "));
  assert.strictEqual(out.complete, true);
  assert.strictEqual(out.counts.countsTowardGateN, 28,
    "only documented binary checks count (7 Jan + 10 Feb + 11 Mar)");
  assert.strictEqual(out.counts.flaggedAccountedExcludedFromGateN, 5);
  assert.strictEqual(out.counts.resolvedN, 28);
  const seedCheck = fm.validateFebMarChecks(f.all,
    checks.concat([{ predictionId: f.seeds[1].id, outcome: 1,
      executedCheck: true }]),
    { asOf: "2027-04-01", flaggedIds: f.flaggedIds });
  assert.strictEqual(seedCheck.ok, false);
  assert.strictEqual(seedCheck.counts.seedOrIneligibleChecksRefused, 1);
  assert.strictEqual(seedCheck.counts.countsTowardGateN, 28,
    "seed check never inflates gate N");
  const ineligibleCheck = fm.validateFebMarChecks(f.all,
    [{ predictionId: f.ineligible.id, outcome: 1,
      executedCheck: true }],
    { asOf: "2027-04-01", flaggedIds: f.flaggedIds });
  assert.strictEqual(ineligibleCheck.counts.countsTowardGateN, 0);
  assert.strictEqual(ineligibleCheck.gateClaimBlocked, true);
});

test("B47 B27 refusals inherited: early, incomplete, uncited void, duplicate, future, selective", () => {
  const f = fixture();
  const v = (checks, asOf) => fm.validateFebMarChecks(f.all, checks,
    { asOf: asOf || "2027-04-01", flaggedIds: f.flaggedIds });
  const febDoc = f.recs.find(r => r.id === "b47-doc-feb01a");
  let out = v([completeCheck(febDoc, {
    resolvedAt: "2027-02-01T12:00:00Z",
    sourceRetrievedAt: "2027-02-01T11:30:00Z",
    earlyResolutionEvidence: "Outcome already certain before deadline",
  })]);
  assert.strictEqual(out.counts.accepted, 0, "early refused");
  assert.match(out.results[0].errors.join("; "),
    /early resolution refused/i);
  const incomplete = completeCheck(febDoc); delete incomplete.checkSource;
  out = v([incomplete]);
  assert.strictEqual(out.counts.accepted, 0, "incomplete refused");
  const uncitedVoid = completeCheck(febDoc, { outcome: "void",
    ruleConditionEvidence: "Dataset discontinued before deadline per notice" });
  delete uncitedVoid.resolutionRuleCitation;
  out = v([uncitedVoid]);
  assert.strictEqual(out.counts.accepted, 0, "uncited void refused");
  assert.match(out.results[0].errors.join("; "),
    /cite the locked voidRule exactly/);
  const citedVoid = Object.assign({}, uncitedVoid,
    { ruleCitation: febDoc.voidRule });
  out = v([citedVoid].concat(
    f.recs.filter(r => r.id !== febDoc.id).map(r => completeCheck(r))));
  assert.strictEqual(out.counts.voidTieAccounted, 1);
  assert.strictEqual(out.counts.countsTowardGateN, 27,
    "accepted void accounted, never gate N (void buffer absorbs it)");
  out = v([completeCheck(febDoc), completeCheck(febDoc, { outcome: 0 })]);
  assert.strictEqual(out.counts.accepted, 1, "duplicate refused");
  assert.strictEqual(out.counts.countsTowardGateN, 1);
  out = v([completeCheck(febDoc, {
    resolvedAt: "2027-04-10T09:00:00Z",
    sourceRetrievedAt: "2027-04-10T08:30:00Z" })]);
  assert.strictEqual(out.counts.accepted, 0, "future-dated refused");
  out = v([completeCheck(febDoc)]);
  assert.strictEqual(out.complete, false, "selective exclusion blocks");
  assert.strictEqual(out.gateClaimBlocked, true);
  assert.strictEqual(out.counts.missingDue, 32,
    "every due locked record (Jan included) must be accounted");
  assert.ok(out.warnings.some(s => /selective exclusion refused/i.test(s)));
  assert.ok(!JSON.stringify(out).includes("b47-flag-feb15"),
    "missing-due output is idHash-only");
});

test("B47 CLI readiness/validate over synthetic input, exit codes honest", () => {
  const f = fixture();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b47-"));
  const tool = path.join(__dirname, "..", "tools",
    "feb-mar-resolution-readiness.js");
  const inFile = path.join(dir, "in.json");
  fs.writeFileSync(inFile, JSON.stringify({ records: f.all,
    asOf: AS_OF, flaggedIds: f.flaggedIds, expectedFlaggedCount: 5 }));
  let run = spawnSync(process.execPath, [tool, "readiness", inFile],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 0, run.stderr);
  const out = JSON.parse(run.stdout);
  assert.strictEqual(out.counts.febMarDue, 26);
  assert.strictEqual(out.gate20.optionA.voidBufferBy20270317, 8);
  assert.ok(!run.stdout.includes("exceeds 10"));
  fs.writeFileSync(inFile, JSON.stringify({ records: f.all,
    checks: [completeCheck(f.recs[0])], asOf: "2027-04-01",
    flaggedIds: f.flaggedIds }));
  run = spawnSync(process.execPath, [tool, "validate", inFile],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 1, "incomplete accounting exits non-zero");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("B47 doc pins Feb+Mar counts, gate20 supply, B37 clock and frozen rating", () => {
  assert.match(doc, /74 = 64 documented-scorable \+ 5/);
  assert.match(doc, /Feb\+Mar 2027 deadline-due = 26 = 21 documented \+\s+2 flagged \+ 3 refused-undecided seeds \+ 0 source-ineligible/);
  assert.match(doc, /Gate-countable today: \*\*21\*\* \(Feb 10, Mar 11\)/);
  assert.match(doc, /\*\*28\*\* \| \*\*28\*\* \| \*\*8\*\* \| \*\*2027-03-13\*\*/);
  assert.match(doc, /Seeds countable \(hyp\.\) \+ flagged excl\. \(A\) \| 7 \| 18 \| 31 \| 31 \| 11 \| 2027-03-01/);
  assert.match(doc, /Void buffer 8/);
  assert.match(doc, /first\s+flagged deadline overall is \*\*2027-01-18\*\*/);
  assert.match(doc, /cffff27b5cf9/);
  assert.match(doc, /b131bbb65d5b/);
  assert.match(doc, /resolved N=0/);
  assert.match(doc, /3\.8\/5\*\* frozen/);
  assert.match(doc, /cohort 51\/60, queue 60 \(counts only/);
  assert.match(doc, /nothing\s+is resolved and no check is executed early/i);
  assert.match(doc, /synthetic fixtures only/);
  assert.match(doc, /same-model work is not\s+independent verification/i);
  assert.ok(!/gate(20|50) (is )?(met|reached|achieved)/i.test(doc));
});
