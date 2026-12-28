"use strict";
/* B44 synthetic fixtures only: no real ledger or cohort content is
 * read here. The fixture mirrors the real January 2027 shape
 * (11 deadline-due = 7 documented + 3 flagged + 1 source-
 * ineligible, 0 seeds) with invented propositions. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const jan = require("../tools/january-resolution-readiness.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/january-resolution-readiness-b44.md"), "utf8");
const NOW = "2026-12-28T06:00:00Z";
const AS_OF = "2026-12-28T12:00:00Z";

function draft(over) {
  const passage = "Primary source states the measured value and reporting date";
  return Object.assign({
    id: "pred-b44-1",
    proposition: "Measured value exceeds 10 by the deadline date",
    resolutionTest: "Official dataset value exceeds 10; tie at exactly 10 counts false",
    sourceOfTruth: "Official dataset first release",
    deadline: "2027-01-06T12:00:00Z", timezone: "UTC",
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
/* 7 documented + 3 flagged January locked records, deadlines
 * mirroring the real January dates; plus metadata-only seed
 * (Feb) and source-ineligible (Jan 31 deadline, Jan 5 checkAt). */
function fixture() {
  const specs = [
    ["b44-doc-jan06", "2027-01-06T12:00:00Z", 0.42],
    ["b44-flag-jan18", "2027-01-18T15:00:00Z", 0.5],
    ["b44-doc-jan20", "2027-01-20T08:00:00Z", 0.72],
    ["b44-doc-jan22", "2027-01-22T06:00:00Z", 0.8],
    ["b44-flag-jan27a", "2027-01-27T15:00:00Z", 0.5],
    ["b44-flag-jan27b", "2027-01-27T20:00:00Z", 0.5],
    ["b44-doc-jan28", "2027-01-28T14:00:00Z", 0.62],
    ["b44-doc-jan30", "2027-01-30T23:59:00Z", 0.46],
    ["b44-doc-jan31a", "2027-01-31T12:00:00Z", 0.6],
    ["b44-doc-jan31b", "2027-01-31T23:59:00Z", 0.19],
  ];
  const recs = []; let prev = "GENESIS";
  for (const [id, deadline, comp] of specs) {
    const r = pl.lockPrediction(draft({
      id, deadline, comparatorProbability: comp,
      proposition: "Value for " + id + " exceeds 10 by deadline",
    }), prev, { now: NOW });
    recs.push(r); prev = r.hash;
  }
  const flaggedIds = specs.filter(s => s[2] === 0.5).map(s => s[0]);
  const seed = { id: "b44-seed-feb28", deadline: "2027-02-28T23:59:59Z",
    checkAt: "2027-03-01T17:59:20Z", brierEligible: true,
    status: "pending" };
  const ineligible = { id: "b44-ineligible-jan31",
    deadline: "2027-01-31T23:59:59Z",
    checkAt: "2027-01-05T17:59:20Z", brierEligible: false,
    status: "pending" };
  return { recs, flaggedIds, seed, ineligible,
    all: recs.concat([seed, ineligible]) };
}
function completeCheck(r, over) {
  return Object.assign({
    predictionId: r.id, outcome: 1, executedCheck: true,
    recordHash: r.hash, resolvedAt: "2027-02-01T09:00:00Z",
    checkedBy: "operator", checkSource: "Official dataset first release",
    sourceLocator: "https://example.test/data release table 1",
    sourceRetrievedAt: "2027-02-01T08:30:00Z",
    outcomeEvidence: "Dataset first release reports value 12 for the period",
    resolutionRuleCitation: r.resolutionTest,
  }, over || {});
}
const opts = f => ({ asOf: AS_OF, flaggedIds: f.flaggedIds,
  expectedFlaggedCount: 3 });

test("B44 January due list by date/category, metadata only, nothing resolvable early", () => {
  const f = fixture();
  const before = JSON.stringify(f.all);
  const out = jan.buildJanuaryReadiness(f.all, opts(f));
  assert.strictEqual(out.ok, true, out.errors.join("; "));
  assert.strictEqual(out.counts.januaryDue, 11);
  assert.deepStrictEqual(out.counts.januaryByCategory, {
    "documented-scorable": 7, "flagged-undocumented-050": 3,
    "refused-undecided-seed": 0, "source-ineligible": 1,
    "owner-excluded": 0 });
  assert.deepStrictEqual(out.januaryDueByDate, {
    "2027-01-06": 1, "2027-01-18": 1, "2027-01-20": 1,
    "2027-01-22": 1, "2027-01-27": 2, "2027-01-28": 1,
    "2027-01-30": 1, "2027-01-31": 3 });
  assert.strictEqual(out.counts.januaryGateCountableToday, 7);
  assert.strictEqual(out.counts.januaryFlaggedExcludedFromGateN, 3);
  assert.strictEqual(out.counts.dueAtAsOf, 0);
  assert.strictEqual(out.counts.resolvedN, 0);
  assert.ok(out.januaryDue.every(e =>
    e.status === "preview-not-yet-due" && e.resolvable === false),
    "no check executed or resolvable before its deadline");
  assert.ok(out.januaryDue.every(e => /^[0-9a-f]{12}$/.test(e.idHash)));
  const flagged = out.januaryDue.filter(
    e => e.category === "flagged-undocumented-050");
  assert.ok(flagged.every(e => e.gateCountableToday === false &&
    /strictly before/.test(e.b37DecisionDeadline)));
  const ineligible = out.januaryDue.find(
    e => e.category === "source-ineligible");
  assert.strictEqual(ineligible.checkAt, "2027-01-05T17:59:20.000Z");
  assert.strictEqual(ineligible.gateCountableToday, false);
  /* No proposition/source text or raw id anywhere in output. */
  const serialized = JSON.stringify(out);
  assert.ok(!serialized.includes("exceeds 10"), "no proposition echo");
  assert.ok(!serialized.includes("Official dataset first release"),
    "no source-of-truth text echo");
  assert.ok(!serialized.includes("b44-doc-jan06"), "no raw id echo");
  assert.strictEqual(JSON.stringify(f.all), before, "inputs unmutated");
  assert.deepStrictEqual(jan.buildJanuaryReadiness(f.all, opts(f)), out,
    "deterministic");
});

test("B44 B37 decision deadline 2027-01-18 flagged; source named per category", () => {
  const f = fixture();
  const out = jan.buildJanuaryReadiness(f.all, opts(f));
  assert.strictEqual(out.b37.firstDecisionDeadline, "2027-01-18");
  assert.strictEqual(out.b37.firstFlaggedDeadline,
    "2027-01-18T15:00:00.000Z");
  assert.strictEqual(out.b37.flaggedDueInJanuary, 3);
  assert.strictEqual(out.b37.decisionWindowOpenAtAsOf, true);
  for (const c of jan.CATEGORIES)
    assert.ok(out.sourceOfTruthByCategory[c].length > 20, c);
  assert.match(out.sourceOfTruthByCategory["flagged-undocumented-050"],
    /no gate N until a B37 owner decision/);
  assert.match(out.sourceOfTruthByCategory["refused-undecided-seed"],
    /B33\/B34 owner decision/);
  assert.match(out.sourceOfTruthByCategory["source-ineligible"],
    /never gate-countable/);
  assert.ok(out.completenessRules.some(s => /early check refused/.test(s)));
  assert.ok(out.completenessRules.some(s =>
    /selective exclusion refused/.test(s)));
});

test("B44 fail-closed: missing asOf/flagged set, wrong pin, resolved claim, duplicate", () => {
  const f = fixture();
  assert.strictEqual(jan.buildJanuaryReadiness(f.all,
    { flaggedIds: f.flaggedIds }).ok, false, "explicit asOf required");
  assert.strictEqual(jan.buildJanuaryReadiness(f.all,
    { asOf: AS_OF }).ok, false, "flagged set must be explicit");
  assert.strictEqual(jan.buildJanuaryReadiness(f.all,
    { asOf: AS_OF, flaggedIds: f.flaggedIds,
      expectedFlaggedCount: 5 }).ok, false, "pin mismatch refused");
  const claimed = f.all.concat([]);
  claimed[0] = Object.assign({}, claimed[0], { status: "resolved" });
  const out = jan.buildJanuaryReadiness(claimed, opts(f));
  assert.strictEqual(out.ok, false);
  assert.ok(out.errors.some(s => /claim resolved/.test(s)));
  assert.strictEqual(jan.buildJanuaryReadiness(
    f.all.concat([f.seed]), opts(f)).ok, false, "duplicate refused");
  const backdated = jan.buildJanuaryReadiness(f.all,
    { asOf: "2026-12-01T00:00:00Z", flaggedIds: f.flaggedIds });
  assert.strictEqual(backdated.ok, false,
    "snapshot before locks refused");
  assert.ok(!JSON.stringify(backdated).includes("b44-doc-jan06"),
    "errors are idHash-only");
});

test("B44 checks: documented counts, flagged accounted-only, seed/ineligible refused for gate", () => {
  const f = fixture();
  const checks = f.recs.map(r => completeCheck(r));
  const out = jan.validateJanuaryChecks(f.all, checks,
    { asOf: "2027-02-01", flaggedIds: f.flaggedIds,
      expectedFlaggedCount: 3 });
  assert.strictEqual(out.ok, true, out.errors.join("; "));
  assert.strictEqual(out.complete, true);
  assert.strictEqual(out.counts.countsTowardGateN, 7,
    "only documented binary checks count");
  assert.strictEqual(out.counts.flaggedAccountedExcludedFromGateN, 3);
  assert.strictEqual(out.counts.resolvedN, 7);
  const seedCheck = jan.validateJanuaryChecks(f.all,
    checks.concat([{ predictionId: f.seed.id, outcome: 1,
      executedCheck: true }]),
    { asOf: "2027-02-01", flaggedIds: f.flaggedIds });
  assert.strictEqual(seedCheck.ok, false);
  assert.strictEqual(seedCheck.counts.seedOrIneligibleChecksRefused, 1);
  assert.strictEqual(seedCheck.counts.countsTowardGateN, 7,
    "seed check never inflates gate N");
  const ineligibleCheck = jan.validateJanuaryChecks(f.all,
    [{ predictionId: f.ineligible.id, outcome: 1,
      executedCheck: true }],
    { asOf: "2027-02-01", flaggedIds: f.flaggedIds });
  assert.strictEqual(ineligibleCheck.counts.countsTowardGateN, 0);
  assert.strictEqual(ineligibleCheck.gateClaimBlocked, true);
});

test("B44 B27 refusals inherited: early, incomplete, uncited void, duplicate, future, selective", () => {
  const f = fixture();
  const v = (checks, asOf) => jan.validateJanuaryChecks(f.all, checks,
    { asOf: asOf || "2027-02-01", flaggedIds: f.flaggedIds });
  const r0 = f.recs[0];
  let out = v([completeCheck(r0, {
    resolvedAt: "2027-01-06T11:00:00Z",
    sourceRetrievedAt: "2027-01-06T10:30:00Z",
    earlyResolutionEvidence: "Outcome already certain before deadline",
  })]);
  assert.strictEqual(out.counts.accepted, 0, "early refused");
  assert.match(out.results[0].errors.join("; "), /early resolution refused/i);
  const incomplete = completeCheck(r0); delete incomplete.checkSource;
  out = v([incomplete]);
  assert.strictEqual(out.counts.accepted, 0, "incomplete refused");
  const uncitedVoid = completeCheck(r0, { outcome: "void",
    ruleConditionEvidence: "Dataset discontinued before deadline per notice" });
  delete uncitedVoid.resolutionRuleCitation;
  out = v([uncitedVoid]);
  assert.strictEqual(out.counts.accepted, 0, "uncited void refused");
  assert.match(out.results[0].errors.join("; "),
    /cite the locked voidRule exactly/);
  const citedVoid = Object.assign({}, uncitedVoid,
    { ruleCitation: r0.voidRule });
  out = v([citedVoid].concat(f.recs.slice(1).map(r => completeCheck(r))));
  assert.strictEqual(out.counts.voidTieAccounted, 1);
  assert.strictEqual(out.counts.countsTowardGateN, 6,
    "accepted void accounted, never gate N");
  out = v([completeCheck(r0), completeCheck(r0, { outcome: 0 })]);
  assert.strictEqual(out.counts.accepted, 1, "duplicate refused");
  assert.strictEqual(out.counts.countsTowardGateN, 1);
  out = v([completeCheck(r0, {
    resolvedAt: "2027-02-10T09:00:00Z",
    sourceRetrievedAt: "2027-02-10T08:30:00Z" })]);
  assert.strictEqual(out.counts.accepted, 0, "future-dated refused");
  out = v([completeCheck(r0)]);
  assert.strictEqual(out.complete, false, "selective exclusion blocks");
  assert.strictEqual(out.gateClaimBlocked, true);
  assert.strictEqual(out.counts.missingDue, 9);
  assert.ok(out.warnings.some(s => /selective exclusion refused/i.test(s)));
  assert.ok(!JSON.stringify(out).includes("b44-flag-jan18"),
    "missing-due output is idHash-only");
});

test("B44 CLI readiness/validate over synthetic input, exit codes honest", () => {
  const f = fixture();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b44-"));
  const tool = path.join(__dirname, "..", "tools",
    "january-resolution-readiness.js");
  const inFile = path.join(dir, "in.json");
  fs.writeFileSync(inFile, JSON.stringify({ records: f.all,
    asOf: AS_OF, flaggedIds: f.flaggedIds, expectedFlaggedCount: 3 }));
  let run = spawnSync(process.execPath, [tool, "readiness", inFile],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 0, run.stderr);
  const out = JSON.parse(run.stdout);
  assert.strictEqual(out.counts.januaryDue, 11);
  assert.ok(!run.stdout.includes("exceeds 10"));
  fs.writeFileSync(inFile, JSON.stringify({ records: f.all,
    checks: [completeCheck(f.recs[0])], asOf: "2027-02-01",
    flaggedIds: f.flaggedIds }));
  run = spawnSync(process.execPath, [tool, "validate", inFile],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 1, "incomplete accounting exits non-zero");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("B44 doc pins January counts, B37 clock, exclusions and frozen rating", () => {
  assert.match(doc, /11 January 2027 deadline-due/);
  assert.match(doc, /7 documented-scorable \+ 3 flagged/);
  assert.match(doc, /2027-01-18/);
  assert.match(doc, /resolved N=0/);
  assert.match(doc, /3\.8\/5\*\* frozen/);
  assert.match(doc, /cohort 51\/60 \(counts only/);
  assert.match(doc, /flagged-5.*excluded from gate N/is);
  assert.match(doc, /seeds excluded from gate N/is);
  assert.match(doc, /nothing is resolved and no check is\s+executed early/i);
  assert.match(doc, /synthetic fixtures\s+only/);
  assert.match(doc, /same-model work is not\s+independent verification/i);
  assert.ok(!/gate(20|50) (is )?(met|reached|achieved)/i.test(doc));
});
