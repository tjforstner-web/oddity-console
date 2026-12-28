"use strict";
/* B46 synthetic fixtures only: no real ledger or cohort content
 * is read here. The fixture mirrors the real January 2027 shape
 * from B44 (11 deadline-due = 7 documented + 3 flagged + 0 seeds
 * + 1 source-ineligible) with invented propositions, and
 * rehearses preview -> executed check -> gate accounting ->
 * partition -> B45 calibration handoff. Hand arithmetic:
 * main run gate set = 6 documented binary, p=0.70, outcome 1:
 * engine Brier (0.30)^2 = 0.09; comparator 0.42, outcome 1:
 * (0.58)^2 = 0.3364. Flagged p=0.70 outcome 1 is scored in
 * engineAllScored only, never in the comparator gate. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const reh = require("../tools/january-check-rehearsal.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/january-check-rehearsal-b46.md"), "utf8");
const NOW = "2026-12-28T06:00:00Z";
const PREVIEW = "2026-12-28T12:00:00Z";
const EXECUTE = "2027-02-01T12:00:00Z";

function draft(over) {
  const passage =
    "Primary source states the measured value and reporting date";
  return Object.assign({
    id: "pred-b46-1",
    proposition: "Measured value exceeds 10 by the deadline date",
    resolutionTest:
      "Official dataset value exceeds 10; tie at exactly 10 counts false",
    sourceOfTruth: "Official dataset first release",
    deadline: "2027-01-06T12:00:00Z", timezone: "UTC",
    tieRule: "a tie is void and unscored",
    voidRule: "void only if dataset discontinued before deadline",
    subject: "science", probability: 0.7, comparatorProbability: 0.42,
    counterSearch:
      "Searched for contradicting primary measurements; none found",
    independenceRoots: ["official-dataset"], notAlreadyResolved: true,
    duplicateCheck: "passed",
    evidence: [{ passage, source: "Official dataset",
      url: "https://example.test/data",
      retrievedAt: "2026-12-26T12:00:00Z", locator: "table 1",
      passageSha256: ce.passageHash(passage) }],
  }, over || {});
}
/* 7 documented + 3 flagged January locked records on the B44
 * January dates, plus the source-ineligible record (Jan 31
 * deadline, Jan 5 checkAt). All p=0.70; documented comparator
 * 0.42, flagged comparator exactly 0.50 (undocumented default). */
function fixture() {
  const specs = [
    ["b46-doc-jan06", "2027-01-06T12:00:00Z", 0.42],
    ["b46-flag-jan18", "2027-01-18T15:00:00Z", 0.5],
    ["b46-doc-jan20", "2027-01-20T08:00:00Z", 0.42],
    ["b46-doc-jan22", "2027-01-22T06:00:00Z", 0.42],
    ["b46-flag-jan27a", "2027-01-27T15:00:00Z", 0.5],
    ["b46-flag-jan27b", "2027-01-27T20:00:00Z", 0.5],
    ["b46-doc-jan28", "2027-01-28T14:00:00Z", 0.42],
    ["b46-doc-jan30", "2027-01-30T23:59:00Z", 0.42],
    ["b46-doc-jan31a", "2027-01-31T12:00:00Z", 0.42],
    ["b46-doc-jan31b", "2027-01-31T23:59:00Z", 0.42],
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
  const ineligible = { id: "b46-ineligible-jan31",
    deadline: "2027-01-31T23:59:59Z",
    checkAt: "2027-01-05T17:59:20Z", brierEligible: false,
    status: "pending" };
  return { recs, flaggedIds, ineligible,
    all: recs.concat([ineligible]) };
}
function completeCheck(r, over) {
  return Object.assign({
    predictionId: r.id, outcome: 1, executedCheck: true,
    recordHash: r.hash, resolvedAt: "2027-02-01T09:00:00Z",
    checkedBy: "operator",
    checkSource: "Official dataset first release",
    sourceLocator: "https://example.test/data release table 1",
    sourceRetrievedAt: "2027-02-01T08:30:00Z",
    outcomeEvidence: "Dataset first release reports value 12 for the period",
    resolutionRuleCitation: r.resolutionTest,
  }, over || {});
}
function ineligibleCheck(f, over) {
  return Object.assign({
    predictionId: f.ineligible.id, outcome: 1, executedCheck: true,
    resolvedAt: "2027-01-05T18:30:00Z", checkedBy: "operator",
    checkSource: "Resolution ledger check source",
    sourceLocator: "https://example.test/release table 1",
    sourceRetrievedAt: "2027-01-05T18:00:00Z",
    outcomeEvidence: "Source release reports the measured value for 2026",
  }, over || {});
}
/* Clean full-January rehearsal checks: 6 documented binary,
 * 1 documented cited void (jan31b), 3 flagged binary,
 * 1 source-ineligible accounted. 11 = 6+3+1+1. */
function cleanChecks(f) {
  const checks = f.recs.map(r => completeCheck(r));
  const voidRec = f.recs[f.recs.length - 1];
  const vc = completeCheck(voidRec, { outcome: "void",
    ruleCitation: voidRec.voidRule,
    ruleConditionEvidence:
      "Dataset discontinued before deadline per publisher notice" });
  delete vc.resolutionRuleCitation;
  checks[checks.length - 1] = vc;
  checks.push(ineligibleCheck(f));
  return checks;
}
const input = (f, checks, over) => Object.assign({
  records: f.all, checks, flaggedIds: f.flaggedIds,
  expectedFlaggedCount: 3, previewAsOf: PREVIEW,
  executeAsOf: EXECUTE }, over || {});

test("B46 preview before due: resolvable:false, metadata only", () => {
  const f = fixture();
  const out = reh.rehearseJanuary(input(f, cleanChecks(f)));
  assert.strictEqual(out.preview.ok, true);
  assert.strictEqual(out.preview.allPreviewNotYetDue, true);
  assert.strictEqual(out.preview.counts.januaryDue, 11);
  assert.deepStrictEqual(out.preview.counts.januaryByCategory, {
    "documented-scorable": 7, "flagged-undocumented-050": 3,
    "refused-undecided-seed": 0, "source-ineligible": 1,
    "owner-excluded": 0 });
  assert.ok(out.preview.januaryDue.every(e =>
    e.status === "preview-not-yet-due" && e.resolvable === false));
  assert.strictEqual(out.preview.b37.firstDecisionDeadline,
    "2027-01-18");
  const s = JSON.stringify(out);
  assert.ok(!s.includes("exceeds 10"), "no proposition echo");
  assert.ok(!s.includes("Official dataset first release"),
    "no source text echo");
  assert.ok(!s.includes("b46-doc-jan06"), "no raw id echo");
  /* A preview at/after a January deadline is refused. */
  const late = reh.rehearseJanuary(input(f, [],
    { previewAsOf: "2027-01-07T00:00:00Z" }));
  assert.strictEqual(late.ok, false);
  assert.ok(late.errors.some(e => /preview stage refused/.test(e)));
});

test("B46 clean rehearsal: partition exact, flagged/source-ineligible/void never gate N, hand Brier", () => {
  const f = fixture();
  const checks = cleanChecks(f);
  const before = JSON.stringify({ r: f.all, c: checks });
  const out = reh.rehearseJanuary(input(f, checks));
  assert.strictEqual(out.ok, true, out.errors.join("; "));
  assert.strictEqual(out.status, "rehearsed-clean");
  assert.strictEqual(out.completeAccounting, true);
  assert.deepStrictEqual(
    [out.counts.januaryTotal, out.counts.gateScored,
     out.counts.flaggedScoredAccounted, out.counts.voidTieAccounted,
     out.counts.neverCountableAccounted, out.counts.unresolvedDue,
     out.counts.notYetDue],
    [11, 6, 3, 1, 1, 0, 0], "11 = 6 gate + 3 flagged + 1 void + 1 ineligible");
  assert.strictEqual(reh.assertRehearsalPartition(out.counts), true);
  assert.strictEqual(out.counts.resolvedNReal, 0,
    "real state unchanged: nothing resolved");
  /* Calibration handoff: locked universe 10 = 10 rows + 0
   * unresolved; source-ineligible never enters it. */
  assert.strictEqual(out.calibrationInput.totalLocked, 10);
  assert.strictEqual(out.calibrationInput.unresolvedCount, 0);
  assert.strictEqual(out.calibrationInput.records.length, 10);
  const flaggedRows = out.calibrationInput.records.filter(
    r => r.comparatorDefault050 === true);
  assert.strictEqual(flaggedRows.length, 3);
  assert.ok(flaggedRows.every(r => r.gateCountable === false &&
    r.comparatorP === 0.5 && r.disposition === "scored"),
    "flagged resolved-but-not-comparator-gate-countable");
  const cal = out.calibration;
  assert.strictEqual(cal.ok, true, cal.errors.join("; "));
  assert.strictEqual(cal.counts.comparatorGateN, 6,
    "flagged excluded from comparator gate");
  assert.strictEqual(cal.counts.gateCountableScored, 6);
  assert.strictEqual(cal.counts.nonGateScored, 3);
  assert.strictEqual(cal.counts.void, 1);
  /* Hand-verified: engine (1-0.70)^2=0.09, comparator
   * (1-0.42)^2=0.3364 on the same 6 gate records. */
  assert.ok(Math.abs(cal.comparatorGate.engine.brier - 0.09) < 1e-12);
  assert.ok(Math.abs(cal.comparatorGate.comparator.brier - 0.3364)
    < 1e-12);
  assert.strictEqual(cal.comparatorGate.beatsBoth, true);
  assert.strictEqual(cal.calibration.n, 6);
  assert.strictEqual(out.gateClaimBlocked, false,
    "synthetic accounting complete; still no real gate claim");
  assert.strictEqual(JSON.stringify({ r: f.all, c: checks }), before,
    "inputs unmutated");
  assert.deepStrictEqual(reh.rehearseJanuary(input(f, checks)), out,
    "deterministic");
});

test("B46 hand-verified varied Brier fixture through the handoff", () => {
  /* Two documented records: p .80 outcome 1, p .60 outcome 0.
   * Engine Brier ((.20)^2+(.60)^2)/2 = (0.04+0.36)/2 = 0.20.
   * Comparator .40/.40: ((.60)^2+(.40)^2)/2 = (0.36+0.16)/2
   * = 0.26. Engine beats comparator on Brier. */
  const specs = [["b46-hand-a", "2027-01-06T12:00:00Z", 0.8],
    ["b46-hand-b", "2027-01-20T08:00:00Z", 0.6]];
  const recs = []; let prev = "GENESIS";
  for (const [id, deadline, p] of specs) {
    const r = pl.lockPrediction(draft({ id, deadline,
      probability: p, comparatorProbability: 0.4,
      proposition: "Value for " + id + " exceeds 10 by deadline" }),
      prev, { now: NOW });
    recs.push(r); prev = r.hash;
  }
  const out = reh.rehearseJanuary({
    records: recs, flaggedIds: [], expectedFlaggedCount: 0,
    previewAsOf: PREVIEW, executeAsOf: EXECUTE,
    checks: [completeCheck(recs[0], { outcome: 1 }),
      completeCheck(recs[1], { outcome: 0 })] });
  assert.strictEqual(out.ok, true, out.errors.join("; "));
  assert.strictEqual(out.counts.gateScored, 2);
  assert.ok(Math.abs(
    out.calibration.comparatorGate.engine.brier - 0.20) < 1e-12);
  assert.ok(Math.abs(
    out.calibration.comparatorGate.comparator.brier - 0.26) < 1e-12);
  assert.strictEqual(out.calibration.comparatorGate.beatsOnBrier,
    true);
});

test("B46 unscored handoff: N=0 and null metrics, never 0.0", () => {
  const f = fixture();
  /* Execute stage still before every deadline/check date:
   * nothing due, nothing scored, partition 11 = 11 not-yet-due. */
  const out = reh.rehearseJanuary(input(f, [],
    { executeAsOf: "2027-01-04T12:00:00Z" }));
  assert.strictEqual(out.ok, true, out.errors.join("; "));
  assert.strictEqual(out.counts.notYetDue, 11);
  assert.strictEqual(out.counts.gateScored, 0);
  assert.strictEqual(out.calibrationInput.totalLocked, 10);
  assert.strictEqual(out.calibrationInput.unresolvedCount, 10);
  assert.strictEqual(out.calibration.status, "unscored");
  assert.strictEqual(out.calibration.counts.scored, 0);
  assert.strictEqual(out.calibration.engineAllScored.n, 0);
  assert.strictEqual(out.calibration.engineAllScored.brier, null);
  assert.strictEqual(out.calibration.engineAllScored.logLoss, null);
  assert.strictEqual(out.calibration.comparatorGate.n, 0);
  assert.strictEqual(out.calibration.comparatorGate.beatsBoth, null);
  assert.strictEqual(out.calibration.calibration.ece, null);
  assert.strictEqual(out.gateClaimBlocked, true);
  assert.strictEqual(out.counts.resolvedNReal, 0);
});

test("B46 refusals: early, incomplete, uncited void, duplicate, future, selective", () => {
  const f = fixture();
  const r0 = f.recs[0];
  const run = checks => reh.rehearseJanuary(input(f, checks));

  let out = run([completeCheck(r0, {
    resolvedAt: "2027-01-06T11:00:00Z",
    sourceRetrievedAt: "2027-01-06T10:30:00Z",
    earlyResolutionEvidence: "Outcome already certain before deadline",
  })]);
  assert.strictEqual(out.ok, false);
  assert.strictEqual(out.counts.gateScored, 0, "early never counts");
  assert.match(out.execution.results[0].errors.join("; "),
    /early resolution refused/i);

  const incomplete = completeCheck(r0); delete incomplete.checkSource;
  out = run([incomplete]);
  assert.strictEqual(out.counts.gateScored, 0);
  assert.strictEqual(out.execution.results[0].accepted, false);

  const uncitedVoid = completeCheck(r0, { outcome: "void",
    ruleConditionEvidence:
      "Dataset discontinued before deadline per notice" });
  delete uncitedVoid.resolutionRuleCitation;
  out = run([uncitedVoid]);
  assert.strictEqual(out.counts.voidTieAccounted, 0,
    "uncited void refused, not accounted");
  assert.match(out.execution.results[0].errors.join("; "),
    /cite the locked voidRule exactly/);

  out = run(cleanChecks(f).concat([completeCheck(r0, { outcome: 0 })]));
  assert.strictEqual(out.ok, false, "duplicate refused");
  assert.strictEqual(out.status, "rehearsed-with-refusals");
  assert.strictEqual(out.completeAccounting, true);
  assert.strictEqual(out.counts.gateScored, 6,
    "duplicate never double-counts");
  assert.strictEqual(out.counts.refusedChecks, 1);

  out = run([completeCheck(r0, {
    resolvedAt: "2027-02-10T09:00:00Z",
    sourceRetrievedAt: "2027-02-10T08:30:00Z" })]);
  assert.strictEqual(out.counts.gateScored, 0, "future refused");
  assert.strictEqual(out.execution.results[0].accepted, false);

  /* Selective exclusion: skip one flagged record (its accounting
   * still matters) and the source-ineligible record. */
  const selective = cleanChecks(f).filter(c =>
    c.predictionId !== f.flaggedIds[0] &&
    c.predictionId !== f.ineligible.id);
  out = run(selective);
  assert.strictEqual(out.ok, false);
  assert.strictEqual(out.completeAccounting, false);
  assert.strictEqual(out.gateClaimBlocked, true);
  assert.strictEqual(out.counts.unresolvedDue, 2);
  assert.strictEqual(out.missingDueIdHashes.length, 2);
  assert.ok(out.missingDueIdHashes.every(h =>
    /^[0-9a-f]{12}$/.test(h)));
  assert.strictEqual(out.calibrationInput.unresolvedCount, 1,
    "skipped flagged record declared unresolved in handoff");
});

test("B46 source-ineligible: accounted at checkAt, never countable; early/incomplete/duplicate refused", () => {
  const f = fixture();
  let out = reh.rehearseJanuary(input(f, cleanChecks(f)));
  const never = out.execution.neverCountableResults;
  assert.strictEqual(never.length, 1);
  assert.strictEqual(never[0].accepted, true);
  assert.strictEqual(never[0].countsTowardGateN, false);
  assert.strictEqual(never[0].neverCountable, true);
  assert.ok(!out.calibrationInput.records.some(
    r => r.idHash === never[0].idHash),
    "never enters calibration universe");

  const early = cleanChecks(f);
  early[early.length - 1] = ineligibleCheck(f, {
    resolvedAt: "2027-01-05T12:00:00Z",
    sourceRetrievedAt: "2027-01-05T11:30:00Z" });
  out = reh.rehearseJanuary(input(f, early));
  assert.strictEqual(out.ok, false);
  assert.strictEqual(out.counts.neverCountableAccounted, 0);
  assert.match(
    out.execution.neverCountableResults[0].errors.join("; "),
    /early check refused/);

  const incomplete = cleanChecks(f);
  const bad = ineligibleCheck(f); delete bad.sourceLocator;
  incomplete[incomplete.length - 1] = bad;
  out = reh.rehearseJanuary(input(f, incomplete));
  assert.strictEqual(out.counts.neverCountableAccounted, 0);
  assert.match(
    out.execution.neverCountableResults[0].errors.join("; "),
    /incomplete check refused: missing sourceLocator/);

  out = reh.rehearseJanuary(input(f,
    cleanChecks(f).concat([ineligibleCheck(f, { outcome: 0 })])));
  assert.strictEqual(out.counts.neverCountableAccounted, 1);
  assert.strictEqual(out.counts.refusedChecks, 1,
    "duplicate never-countable check refused");
});

test("B46 cited tie accounted never gate N; fail-closed inputs", () => {
  const f = fixture();
  const checks = cleanChecks(f);
  const tieRec = f.recs[2];
  const tc = completeCheck(tieRec, { outcome: "tie",
    ruleCitation: tieRec.tieRule,
    ruleConditionEvidence:
      "Reported value equals the threshold exactly as locked" });
  delete tc.resolutionRuleCitation;
  checks[2] = tc;
  const out = reh.rehearseJanuary(input(f, checks));
  assert.strictEqual(out.ok, true, out.errors.join("; "));
  assert.strictEqual(out.counts.gateScored, 5);
  assert.strictEqual(out.counts.voidTieAccounted, 2,
    "void + tie accounted, never gate N");
  assert.strictEqual(out.calibration.counts.tie, 1);
  assert.strictEqual(out.calibration.counts.comparatorGateN, 5);

  assert.strictEqual(reh.rehearseJanuary(null).ok, false);
  assert.strictEqual(reh.rehearseJanuary(
    input(f, [], { previewAsOf: undefined })).ok, false);
  assert.strictEqual(reh.rehearseJanuary(
    input(f, [], { executeAsOf: PREVIEW })).ok, false,
    "preview must precede execute");
  assert.strictEqual(reh.rehearseJanuary(
    Object.assign(input(f, []), { proposition: "x" })).ok, false,
    "unknown field refused");
  assert.strictEqual(reh.rehearseJanuary(
    input(f, [], { flaggedIds: undefined })).ok, false,
    "flagged set must be explicit");
  const nonJan = input(f, []);
  nonJan.records = f.all.concat([{ id: "b46-seed-feb28",
    deadline: "2027-02-28T23:59:59Z",
    checkAt: "2027-03-01T17:59:20Z", brierEligible: true,
    status: "pending" }]);
  const scope = reh.rehearseJanuary(nonJan);
  assert.strictEqual(scope.ok, false);
  assert.ok(scope.errors.some(e => /January 2027/.test(e)));
  assert.throws(() => reh.assertRehearsalPartition({
    januaryTotal: 11, gateScored: 6, flaggedScoredAccounted: 3,
    voidTieAccounted: 1, neverCountableAccounted: 0,
    unresolvedDue: 0, notYetDue: 0, calibrationTotalLocked: 10,
    calibrationRecords: 10, calibrationUnresolved: 0,
    neverCountableTotal: 1 }), /does not reconcile/);
});

test("B46 CLI rehearse over synthetic input, exit codes honest", () => {
  const f = fixture();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b46-"));
  const tool = path.join(__dirname, "..", "tools",
    "january-check-rehearsal.js");
  const inFile = path.join(dir, "in.json");
  fs.writeFileSync(inFile, JSON.stringify(input(f, cleanChecks(f))));
  let run = spawnSync(process.execPath, [tool, "rehearse", inFile],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 0, run.stderr);
  const out = JSON.parse(run.stdout);
  assert.strictEqual(out.counts.gateScored, 6);
  assert.ok(!run.stdout.includes("exceeds 10"));
  fs.writeFileSync(inFile, JSON.stringify(
    input(f, [completeCheck(f.recs[0])])));
  run = spawnSync(process.execPath, [tool, "rehearse", inFile],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 1,
    "selective exclusion exits non-zero");
  run = spawnSync(process.execPath, [tool], { encoding: "utf8" });
  assert.strictEqual(run.status, 2, "usage exits 2");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("B46 doc pins synthetic-only, frozen rating, exclusions, real N=0", () => {
  assert.match(doc, /IMPLEMENTED-UNVERIFIED/);
  assert.match(doc, /synthetic fixtures only/i);
  assert.match(doc, /11 January 2027 deadline-due = 7 documented \+ 3 flagged\s+\+ 0 refused/);
  assert.match(doc, /resolved N=0/);
  assert.match(doc, /3\.8\/5\*\* frozen/);
  assert.match(doc, /cohort 51\/60/);
  assert.match(doc, /resolvable:false/);
  assert.match(doc, /resolved-but-not-comparator-gate-countable/);
  assert.match(doc, /source-ineligible.*never countable/is);
  assert.match(doc, /void\/tie.*never gate N/is);
  assert.match(doc, /0\.09/);
  assert.match(doc, /null metrics/);
  assert.match(doc, /same-model work is not\s+independent verification/i);
  assert.ok(!/gate(20|50) (is )?(met|reached|achieved)/i.test(doc));
});
