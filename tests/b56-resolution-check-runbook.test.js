"use strict";
/* B56 synthetic fixtures only: no real ledger, cohort or queue
 * content is read here. The fixture mirrors the real January
 * 2027 shape (11 deadline-due = 7 documented + 3 flagged + 1
 * source-ineligible) with invented propositions/outcomes.
 * Hand-verified arithmetic (worked in the tool header):
 *   documented binary 5: p .80/.70/.60/.40/.30, outcomes
 *     1/1/0/0/1, comparators .55/.55/.55/.45/.45
 *     engine Brier 1.14/5 = 0.228, comparator 1.2125/5 = 0.2425,
 *     ECE 1.60/5 = 0.32
 *   flagged scored 3: squared errors .09+.36+.25 = .70, so
 *     all-scored engine Brier (1.14+.70)/8 = 0.23
 *   partition 11 = 5 gate + 3 flagged + 2 void/tie + 1
 *     source-ineligible; calibration 10 = 8+1+1+0. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const jan = require("../tools/january-resolution-readiness.js");
const reh = require("../tools/january-check-rehearsal.js");
const rb = require("../tools/resolution-check-runbook-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/resolution-check-runbook-b56.md"), "utf8");
const close = (a, b) => Math.abs(a - b) < 1e-12;

test("B56 main walk: runbook sequence end to end, partition exact", () => {
  const out = rb.simulate();
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  assert.strictEqual(out.summary.allPassed, true,
    JSON.stringify(out.scenarios.filter(s => !s.pass)));
  assert.strictEqual(out.summary.total, 20);
  assert.deepStrictEqual(out.steps, rb.STEPS);
  const p = out.mainWalk.partition;
  assert.strictEqual(p.januaryTotal, 11);
  assert.strictEqual(p.gateBinary + p.flaggedAccounted +
    p.voidTieAccounted + p.sourceIneligibleAccounted +
    p.unresolvedDue + p.notYetDue, 11, "11 = 5+3+2+1+0+0");
  assert.strictEqual(p.calibrationTotalLocked, 10);
  assert.strictEqual(rb.assertRunbookPartition(p), true);
  assert.throws(() => rb.assertRunbookPartition(
    Object.assign({}, p, { gateBinary: 6 })),
    /does not reconcile|inflate/,
    "inflated gate N refused by partition arithmetic");
  assert.throws(() => rb.assertRunbookPartition(
    Object.assign({}, p, { sourceIneligibleTotal: 0 })),
    /never enters scoring/);
});

test("B56 preview refuses resolution; nothing resolvable early", () => {
  const s = rb.runMainWalk().steps.preview;
  assert.strictEqual(s.januaryDue, 11);
  assert.deepStrictEqual(s.byCategory, {
    "documented-scorable": 7, "flagged-undocumented-050": 3,
    "refused-undecided-seed": 0, "source-ineligible": 1,
    "owner-excluded": 0 });
  assert.strictEqual(s.dueAtAsOf, 0);
  assert.strictEqual(s.packetPreview, 10);
  assert.strictEqual(s.packetResolvable, 0);
  assert.strictEqual(s.previewResolutionAccepted, 0,
    "preview is not execution");
  assert.strictEqual(s.previewResolutionRefused, 1);
  assert.strictEqual(s.gateN, 0);
});

test("B56 2027-01-05 source-ineligible: accounted, never countable", () => {
  const s = rb.runMainWalk().steps.sourceIneligible;
  assert.strictEqual(s.checkAt, "2027-01-05T17:59:20Z");
  assert.strictEqual(s.accounted, true);
  assert.strictEqual(s.countsTowardGateN, false);
  assert.strictEqual(s.comparatorCountable, false);
  assert.strictEqual(s.duplicateAccepted, false,
    "accounted exactly once");
  assert.strictEqual(s.gatePathRefused, 1);
  assert.strictEqual(s.gatePathGateN, 0);
  /* Early, before checkAt, is refused on the accounted path. */
  const f = rb.syntheticFixture();
  const early = reh.validateNeverCountableCheck(
    { idHash: rb.idHash(f.ineligible.id),
      category: "source-ineligible" }, f.ineligible,
    rb.ineligibleCheck({ resolvedAt: "2027-01-05T17:00:00Z",
      sourceRetrievedAt: "2027-01-05T16:30:00Z" }),
    Date.parse("2027-01-05T19:00:00Z"), false);
  assert.strictEqual(early.accepted, false);
  assert.match(early.errors.join("; "), /early check refused/);
});

test("B56 2027-01-06 first gate deadline: accepted exactly once", () => {
  const s = rb.runMainWalk().steps.firstGate;
  assert.strictEqual(s.deadline, "2027-01-06T12:00:00Z");
  assert.strictEqual(s.packetResolvable, 1);
  assert.strictEqual(s.accepted, 1);
  assert.strictEqual(s.complete, true);
  assert.strictEqual(s.gateN, 1);
  assert.strictEqual(s.duplicateAccepted, 1,
    "second check never replaces or double-counts");
  assert.strictEqual(s.duplicateRefused, 1);
  assert.strictEqual(s.gateNAfterDuplicate, 1);
});

test("B56 missed check surfaces OVERDUE, never auto-resolved", () => {
  const s = rb.runMainWalk().steps.overdue;
  assert.strictEqual(s.state, "OVERDUE");
  assert.strictEqual(s.due, 3, "Jan-06 + Jan-18 + Jan-20 due");
  assert.strictEqual(s.missingDue, 2);
  assert.strictEqual(s.missingDueIdHashes.length, 2);
  assert.ok(s.missingDueIdHashes.every(h => /^[0-9a-f]{12}$/.test(h)));
  assert.strictEqual(s.complete, false);
  assert.strictEqual(s.gateClaimBlocked, true);
  assert.strictEqual(s.gateN, 1, "only the executed check counts");
  assert.strictEqual(s.autoResolved, 0);
  assert.strictEqual(s.representedAsCompleted, false);
  assert.match(s.alert, /never represented as completed/);
});

test("B56 flagged check recorded, not gate/comparator-countable", () => {
  const s = rb.runMainWalk().steps.flagged;
  assert.strictEqual(s.b37DecisionStrictlyBefore,
    "2027-01-18T15:00:00Z");
  assert.strictEqual(s.flaggedAccounted, 1);
  assert.strictEqual(s.gateN, 1, "gate N unchanged by flagged");
  assert.strictEqual(s.comparatorCountable, false);
  assert.strictEqual(s.missingDue, 1);
  assert.strictEqual(s.gateClaimBlocked, true);
});

test("B56 complete January batch: void/tie accounted, never gate N", () => {
  const s = rb.runMainWalk().steps.batch;
  assert.strictEqual(s.submitted, 10);
  assert.strictEqual(s.accepted, 10);
  assert.strictEqual(s.refused, 0);
  assert.strictEqual(s.complete, true);
  assert.strictEqual(s.gateBinary, 5);
  assert.strictEqual(s.flaggedAccounted, 3);
  assert.strictEqual(s.voidTieAccounted, 2, "1 cited void + 1 cited tie");
  assert.strictEqual(s.missingDue, 0);
});

test("B56 B45 handoff: hand-verified Brier/ECE, flagged excluded", () => {
  const h = rb.runMainWalk().steps.handoff;
  assert.strictEqual(h.ok, true);
  assert.strictEqual(h.counts.totalLocked, 10,
    "source-ineligible never enters the calibration universe");
  assert.strictEqual(h.counts.scored, 8);
  assert.strictEqual(h.counts.void, 1);
  assert.strictEqual(h.counts.tie, 1);
  assert.strictEqual(h.counts.unresolved, 0);
  assert.strictEqual(h.comparatorGateN, 5);
  assert.strictEqual(h.comparatorExcludedAllScored, 3,
    "all 3 flagged excluded from comparator accounting");
  assert.ok(close(h.comparatorGateEngineBrier, 0.228),
    "1.14/5 = 0.228, got " + h.comparatorGateEngineBrier);
  assert.ok(close(h.comparatorGateComparatorBrier, 0.2425),
    "1.2125/5 = 0.2425, got " + h.comparatorGateComparatorBrier);
  assert.ok(close(h.engineAllScoredBrier, 0.23),
    "1.84/8 = 0.23, got " + h.engineAllScoredBrier);
  assert.ok(close(h.ece, 0.32), "1.60/5 = 0.32, got " + h.ece);
  assert.strictEqual(h.gate20CountMet, false);
  assert.strictEqual(h.gate50CountMet, false);
});

test("B56 refusals: selective, uncited void, incomplete, future, excluded, orphan", () => {
  const f = rb.syntheticFixture();
  const opts = asOf => ({ asOf, flaggedIds: f.flaggedIds,
    expectedFlaggedCount: 3 });
  const at = "2027-02-01T10:00:00Z";
  const done = "2027-02-01T09:00:00Z", got = "2027-02-01T08:30:00Z";
  let out = jan.validateJanuaryChecks(f.all,
    [rb.completeCheck(f.recs[0], 1, done, got)], opts(at));
  assert.strictEqual(out.complete, false, "selective exclusion");
  assert.strictEqual(out.gateClaimBlocked, true);
  assert.strictEqual(out.counts.missingDue, 9);
  const uncited = rb.completeCheck(f.recs[7], "void", done, got);
  delete uncited.ruleCitation;
  out = jan.validateJanuaryChecks(f.all, [uncited], opts(at));
  assert.strictEqual(out.counts.accepted, 0, "uncited void refused");
  const incomplete = rb.completeCheck(f.recs[0], 1, done, got);
  delete incomplete.sourceLocator;
  out = jan.validateJanuaryChecks(f.all, [incomplete], opts(at));
  assert.strictEqual(out.counts.accepted, 0, "incomplete refused");
  out = jan.validateJanuaryChecks(f.all,
    [rb.completeCheck(f.recs[0], 1, "2027-02-10T09:00:00Z",
      "2027-02-10T08:30:00Z")], opts(at));
  assert.strictEqual(out.counts.accepted, 0, "future-dated refused");
  out = jan.validateJanuaryChecks(f.all,
    [rb.completeCheck(f.recs[0], 1, done, got, { excluded: true })],
    opts(at));
  assert.strictEqual(out.counts.accepted, 0,
    "exclusion is not a check outcome");
  out = jan.validateJanuaryChecks(f.all,
    [rb.completeCheck(f.recs[0], 1, done, got,
      { predictionId: "b56-unknown" })], opts(at));
  assert.strictEqual(out.counts.accepted, 0, "orphan refused");
  assert.strictEqual(out.counts.countsTowardGateN, 0);
  assert.ok(!JSON.stringify(out).includes("b56-doc-jan06"),
    "output is idHash-only, no raw ids");
});

test("B56 honesty pins: synthetic only, real state frozen", () => {
  const out = rb.simulate();
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.verified, false);
  assert.strictEqual(out.resolvedReal, false);
  assert.strictEqual(out.gatePass, false);
  assert.strictEqual(out.ratingChange, false);
  assert.strictEqual(out.realState.resolvedN, 0);
  assert.strictEqual(out.realState.cohort, "51/60");
  assert.strictEqual(out.realState.queuePending, 60);
  assert.strictEqual(out.realState.gateB, "FAIL/BLOCKED");
  assert.strictEqual(out.realState.rating, "3.8/5 frozen");
  const serialized = JSON.stringify(out);
  assert.ok(!serialized.includes("exceeds 10"),
    "no proposition echo");
  assert.ok(!serialized.includes("Official dataset first release"),
    "no source-of-truth text echo");
  assert.ok(!serialized.includes("b56-doc-jan06"), "no raw id echo");
  assert.deepStrictEqual(rb.simulate(), out, "deterministic");
});

test("B56 CLI simulate exit codes honest, no write mode", () => {
  const tool = path.join(__dirname, "..", "tools",
    "resolution-check-runbook-dry-run.js");
  let run = spawnSync(process.execPath, [tool, "simulate"],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 0, run.stderr);
  const out = JSON.parse(run.stdout);
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  assert.strictEqual(out.summary.total, 20);
  assert.ok(!run.stdout.includes("exceeds 10"));
  run = spawnSync(process.execPath, [tool], { encoding: "utf8" });
  assert.strictEqual(run.status, 2, "usage refused");
  run = spawnSync(process.execPath, [tool, "simulate", "extra"],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 2);
  const src = fs.readFileSync(tool, "utf8");
  assert.ok(!/writeFileSync|createWriteStream/.test(src),
    "CLI has no write mode");
  assert.ok(!/oddity-intelligence/.test(src),
    "real ledgers are not read or referenced by the tool");
});

test("B56 doc pins runbook, clocks, overdue path and frozen state", () => {
  assert.match(doc, /Nothing is resolved by this milestone/);
  assert.match(doc, /11 = 7 documented-scorable \+ 3 flagged/);
  assert.match(doc, /2027-01-05T17:59:20Z/);
  assert.match(doc, /2027-01-06T12:00:00Z/);
  assert.match(doc, /strictly\s+before/); assert.match(doc, /2027-01-18T15:00:00Z/);
  assert.match(doc, /preview refuses resolution/i);
  assert.match(doc, /accepted \*\*exactly once\*\*/);
  assert.match(doc, /OVERDUE/);
  assert.match(doc, /never auto-resolved/);
  assert.match(doc, /scheduled date without an\s+executed check must never be represented as completed/);
  assert.match(doc, /selective exclusion/i);
  assert.match(doc, /workspace-only \(never committed\)/i);
  assert.match(doc, /partition 11 = 5 gate binary \+ 3 flagged/);
  assert.match(doc, /0\.228/);
  assert.match(doc, /0\.2425/);
  assert.match(doc, /resolved N=0/);
  assert.match(doc, /Gate B FAIL\/BLOCKED/);
  assert.match(doc, /3\.8\/5\*\* frozen/);
  assert.match(doc, /same-model work is not\s+independent verification/i);
  assert.ok(!/gate(20|50) (is )?(met|reached|achieved)/i.test(doc));
});
