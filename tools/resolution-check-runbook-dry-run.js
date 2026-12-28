"use strict";
/* ApexVoidX B56: resolution executed-check operations runbook
 * dry-run validator (synthetic fixtures only).
 *
 * Why: the first real executed checks are imminent on the
 * calendar (2027-01-05 source-ineligible checkAt, 2027-01-06
 * first gate-countable deadline, January's 11 deadline-due =
 * 7 documented + 3 flagged + 1 source-ineligible; B44/B49), and
 * the operator procedure in
 * docs/resolution-check-runbook-b56.md must be proven as a
 * sequence before any real date arrives — not improvised around
 * a real outcome. This tool rehearses that exact sequence
 * offline on synthetic records generated in-code, reusing the
 * real validators unchanged:
 *   B27 tools/resolution-check-packet.js   (packet + batch)
 *   B44 tools/january-resolution-readiness.js (readiness + gate
 *        overlay, itself B27 underneath)
 *   B46 tools/january-check-rehearsal.js   (never-countable
 *        accounted-check validation for the source-ineligible
 *        record, which B44 refuses on the gate path)
 *   B45 tools/calibration-scoring-dry-run.js (scoring handoff)
 *
 * Runbook sequence rehearsed, in strict order:
 *   1. preview-before-deadline  preview instructions only;
 *      an attempted resolution in preview is refused (early)
 *   2. source-ineligible-check  2027-01-05 checkAt executed and
 *      accounted, never gate/comparator-countable, exactly once
 *   3. first-gate-deadline      2027-01-06 complete check
 *      accepted exactly once; a duplicate never double-counts
 *   4. missed-check-overdue     a due record with no executed
 *      check surfaces OVERDUE / unresolved-due and blocks any
 *      gate claim; it is never auto-resolved — a scheduled date
 *      without an executed check is never represented as
 *      completed
 *   5. flagged-check-pending-b37  flagged check recorded and
 *      accounted, but not gate- or comparator-countable while
 *      the B37 decision is pending/expired for that record
 *   6. complete-january-batch   every January locked record
 *      accounted (binary / cited void / cited tie / flagged);
 *      selective exclusion blocks completion
 *   7. scoring-handoff          accepted records shaped into the
 *      B45 input; source-ineligible never enters that universe;
 *      partition arithmetic asserted exact before any report
 *
 * Honesty limits, by construction: SYNTHETIC ONLY. Best possible
 * verdict is SYNTHETIC-ONLY; verified, resolvedReal,
 * gatePass and ratingChange are pinned false in every output.
 * Real state is unchanged by this tool: resolved N=0, cohort
 * 51/60 (3 excluded, counts only — no cohort claim content was
 * inspected), queue 60 pending, labellers unsecured, Gate B
 * FAIL/BLOCKED, rating 3.8/5 frozen, frozen grader/scoring
 * untouched. Real ledger/cohort/queue files are not read at
 * all. Nothing is resolved by this milestone, nothing is
 * published, pushed, deployed, contacted or spent, and no owner
 * decision (B37/B33/B34) is made or recorded. Output carries
 * counts, dates, categories and 12-char id hashes only:
 * proposition/source/evidence text and raw ids are never
 * echoed (the B27 packet's locked text stays inside the
 * process; only its counts leave). Inputs are never mutated.
 * Same-model work is IMPLEMENTED-UNVERIFIED, not independent
 * verification. */
const crypto = require("node:crypto");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const pkt = require("./resolution-check-packet.js");
const jan = require("./january-resolution-readiness.js");
const reh = require("./january-check-rehearsal.js");
const cal = require("./calibration-scoring-dry-run.js");

const VERSION = "resolution-check-runbook-dry-run-v1-2026-12-28";
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B56): records, checks and numbers are " +
  "generated in-code and validated by the real B27/B44/B46/B45 " +
  "tools. This proves the runbook sequence only — it resolves " +
  "nothing real, is not VERIFIED, not a Gate B pass, and not " +
  "a rating input (rating 3.8/5 frozen). Real state unchanged: " +
  "resolved N=0, cohort 51/60, queue 60, labellers unsecured, " +
  "Gate B FAIL/BLOCKED.";
const STEPS = Object.freeze([
  "preview-before-deadline",
  "source-ineligible-check",
  "first-gate-deadline",
  "missed-check-overdue",
  "flagged-check-pending-b37",
  "complete-january-batch",
  "scoring-handoff",
]);
const VERDICTS = ["SYNTHETIC-ONLY", "FAIL-DISCREPANCY"];
/* Real January shape pinned from B44/B49 (counts/dates only):
 * 11 deadline-due = 7 documented + 3 flagged + 1
 * source-ineligible; first checkAt 2027-01-05, first gate
 * deadline 2027-01-06, first B37 decision strictly before
 * 2027-01-18T15:00:00Z. The synthetic fixture mirrors it. */
const JANUARY_SHAPE = Object.freeze({
  total: 11, documented: 7, flagged: 3, seeds: 0,
  sourceIneligible: 1, locked: 10,
  firstCheckAt: "2027-01-05T17:59:20Z",
  firstGateDeadline: "2027-01-06T12:00:00Z",
  b37FirstDecisionStrictlyBefore: "2027-01-18T15:00:00Z",
});
const REAL_STATE = Object.freeze({
  resolvedN: 0, cohort: "51/60", cohortExcluded: 3,
  queuePending: 60, labellersSecured: false,
  gateB: "FAIL/BLOCKED", rating: "3.8/5 frozen",
  partition: "74 = 64 documented + 5 flagged + 4 refused " +
    "seeds + 1 source-ineligible",
});

function idHash(id) {
  return crypto.createHash("sha256").update(String(id))
    .digest("hex").slice(0, 12);
}

/* Exact partition arithmetic, re-asserted before any report is
 * emitted (B40/B45/B46 style). Throws on mismatch: fail closed,
 * voids/ties/flagged/source-ineligible never inflate gate N. */
function assertRunbookPartition(c) {
  const january = c.gateBinary + c.flaggedAccounted +
    c.voidTieAccounted + c.sourceIneligibleAccounted +
    c.unresolvedDue + c.notYetDue;
  if (january !== c.januaryTotal)
    throw new Error("runbook January partition does not " +
      "reconcile: " + c.januaryTotal + " !== " + january);
  if (c.calibrationTotalLocked !==
      c.calibrationRecords + c.calibrationUnresolved)
    throw new Error("calibration handoff partition does not " +
      "reconcile: " + c.calibrationTotalLocked + " !== " +
      c.calibrationRecords + " + " + c.calibrationUnresolved);
  if (c.calibrationTotalLocked + c.sourceIneligibleTotal !==
      c.januaryTotal)
    throw new Error("calibration universe + source-ineligible " +
      "does not reconcile to the January total; the " +
      "source-ineligible record never enters scoring");
  if (c.gateBinary > JANUARY_SHAPE.documented)
    throw new Error("gate binary count exceeds documented " +
      "supply; flagged/void/tie/source-ineligible must never " +
      "inflate gate N");
  return true;
}

/* ---- Synthetic fixture (invented propositions, January shape)
 * Hand-verified outcomes, worked here before any assertion:
 *   documented binary 5: p .80/.70/.60/.40/.30, outcomes
 *     1/1/0/0/1, comparators .55/.55/.55/.45/.45
 *     engine Brier (.04+.09+.36+.16+.49)/5 = 1.14/5 = 0.228
 *     comparator Brier (.2025+.2025+.3025+.2025+.3025)/5
 *       = 1.2125/5 = 0.2425
 *     ECE buckets: [.80,.98] n1 gap .20; [.60,.80) n2
 *       (p .70/.60, obs 1/0) mean .65 obs .50 gap .15;
 *       [.40,.60) n1 gap .40; [.20,.40) n1 gap .70;
 *       [.02,.20) empty. ECE = (.20+2*.15+.40+.70)/5
 *       = 1.60/5 = 0.32
 *   flagged scored 3: p .70/.60/.50, outcomes 1/0/1,
 *     comparator 0.50 flagged undocumented
 *     engine sq errors .09+.36+.25 = .70
 *   all-scored engine Brier = (1.14+.70)/8 = 1.84/8 = 0.23
 *   documented void 1 + tie 1 (cited, accounted only)
 *   source-ineligible 1 (accounted only, never scored)
 *   January partition: 11 = 5 gate + 3 flagged + 2 void/tie
 *     + 1 source-ineligible (+ 0 unresolved + 0 not-yet-due)
 *   calibration partition: 10 locked = 8 scored + 1 void
 *     + 1 tie + 0 unresolved; comparator gate N=5. */
const NOW = "2026-12-28T06:00:00Z";
function draft(over) {
  const passage =
    "Primary source states the measured value and reporting date";
  return Object.assign({
    id: "pred-b56-1",
    proposition: "Measured value exceeds 10 by the deadline date",
    resolutionTest:
      "Official dataset value exceeds 10; tie at exactly 10 counts false",
    sourceOfTruth: "Official dataset first release",
    deadline: "2027-01-06T12:00:00Z", timezone: "UTC",
    tieRule: "a tie is void and unscored",
    voidRule: "void only if dataset discontinued before deadline",
    subject: "science", probability: 0.7,
    comparatorProbability: 0.42,
    counterSearch:
      "Searched for contradicting primary measurements; none found",
    independenceRoots: ["official-dataset"],
    notAlreadyResolved: true, duplicateCheck: "passed",
    evidence: [{ passage, source: "Official dataset",
      url: "https://example.test/data",
      retrievedAt: "2026-12-26T12:00:00Z", locator: "table 1",
      passageSha256: ce.passageHash(passage) }],
  }, over || {});
}
/* [id, deadline, p, comparatorP, outcome] — deadlines mirror
 * the real January dates (B44); outcomes are synthetic. */
const SPECS = [
  ["b56-doc-jan06", "2027-01-06T12:00:00Z", 0.80, 0.55, 1],
  ["b56-flag-jan18", "2027-01-18T15:00:00Z", 0.70, 0.50, 1],
  ["b56-doc-jan20", "2027-01-20T08:00:00Z", 0.70, 0.55, 1],
  ["b56-doc-jan22", "2027-01-22T06:00:00Z", 0.60, 0.55, 0],
  ["b56-flag-jan27a", "2027-01-27T15:00:00Z", 0.60, 0.50, 0],
  ["b56-flag-jan27b", "2027-01-27T20:00:00Z", 0.50, 0.50, 1],
  ["b56-doc-jan28", "2027-01-28T14:00:00Z", 0.40, 0.45, 0],
  ["b56-doc-jan30", "2027-01-30T23:59:00Z", 0.65, 0.60, "void"],
  ["b56-doc-jan31a", "2027-01-31T12:00:00Z", 0.30, 0.45, 1],
  ["b56-doc-jan31b", "2027-01-31T23:59:00Z", 0.55, 0.52, "tie"],
];
function syntheticFixture() {
  const recs = []; let prev = "GENESIS";
  for (const [id, deadline, p, comp] of SPECS) {
    const r = pl.lockPrediction(draft({
      id, deadline, probability: p, comparatorProbability: comp,
      proposition: "Value for " + id + " exceeds 10 by deadline",
    }), prev, { now: NOW });
    recs.push(r); prev = r.hash;
  }
  const flaggedIds = SPECS.filter(s => s[3] === 0.50 &&
    s[0].includes("flag")).map(s => s[0]);
  const ineligible = { id: "b56-ineligible-jan31",
    deadline: "2027-01-31T23:59:59Z",
    checkAt: JANUARY_SHAPE.firstCheckAt,
    brierEligible: false, status: "pending" };
  const outcomes = {};
  for (const s of SPECS) outcomes[s[0]] = s[4];
  return { recs, flaggedIds, ineligible, outcomes,
    all: recs.concat([ineligible]) };
}
function completeCheck(r, outcome, resolvedAt, retrievedAt, over) {
  const base = {
    predictionId: r.id, outcome, executedCheck: true,
    recordHash: r.hash, resolvedAt,
    checkedBy: "operator-synthetic",
    checkSource: "Official dataset first release",
    sourceLocator: "https://example.test/data release table 1",
    sourceRetrievedAt: retrievedAt,
    outcomeEvidence:
      "Dataset first release reports the measured value for the period",
  };
  if (outcome === "void") {
    base.ruleCitation = r.voidRule;
    base.ruleConditionEvidence =
      "Dataset discontinued before deadline per official notice";
  } else if (outcome === "tie") {
    base.ruleCitation = r.tieRule;
    base.ruleConditionEvidence =
      "Dataset reports exactly the threshold value for the period";
  } else {
    base.resolutionRuleCitation = r.resolutionTest;
  }
  return Object.assign(base, over || {});
}
function ineligibleCheck(over) {
  return Object.assign({
    predictionId: "b56-ineligible-jan31", outcome: 1,
    executedCheck: true, checkedBy: "operator-synthetic",
    checkSource: "Resolution-ledger check source (synthetic)",
    sourceLocator: "https://example.test/check release page",
    sourceRetrievedAt: "2027-01-05T18:15:00Z",
    resolvedAt: "2027-01-05T18:30:00Z",
    outcomeEvidence:
      "Check source reports the measured value for the period",
  }, over || {});
}
const janOpts = (f, asOf) => ({ asOf, flaggedIds: f.flaggedIds,
  expectedFlaggedCount: 3 });
function allLockedChecks(f) {
  return f.recs.map(r => completeCheck(r, f.outcomes[r.id],
    "2027-02-01T09:00:00Z", "2027-02-01T08:30:00Z"));
}

/* ---- The runbook sequence, end to end on the fixture ---- */
function runMainWalk() {
  const f = syntheticFixture();
  const steps = {};

  /* 1. Preview: readiness + packet before any deadline; an
   * attempted resolution in preview is refused as early. */
  const readiness = jan.buildJanuaryReadiness(f.all,
    janOpts(f, "2026-12-28T12:00:00Z"));
  const packet = pkt.buildCheckPacket(f.recs,
    { asOf: "2026-12-28T12:00:00Z",
      dueThrough: "2027-01-31T23:59:59Z" });
  const previewAttempt = jan.validateJanuaryChecks(f.all,
    [completeCheck(f.recs[0], 1, "2026-12-28T13:00:00Z",
      "2026-12-28T12:30:00Z")],
    janOpts(f, "2026-12-28T14:00:00Z"));
  steps.preview = {
    januaryDue: readiness.counts.januaryDue,
    byCategory: readiness.counts.januaryByCategory,
    dueAtAsOf: readiness.counts.dueAtAsOf,
    packetResolvable: packet.counts.resolvable,
    packetPreview: packet.counts.preview,
    previewResolutionAccepted: previewAttempt.counts.accepted,
    previewResolutionRefused: previewAttempt.counts.refused,
    gateN: previewAttempt.counts.countsTowardGateN,
  };

  /* 2. 2027-01-05 source-ineligible check: executed/accounted
   * via B46, refused on the B44 gate path, duplicate refused. */
  const entry = { idHash: idHash(f.ineligible.id),
    category: "source-ineligible" };
  const siMs = Date.parse("2027-01-05T19:00:00Z");
  const si = reh.validateNeverCountableCheck(entry, f.ineligible,
    ineligibleCheck(), siMs, false);
  const siDup = reh.validateNeverCountableCheck(entry,
    f.ineligible, ineligibleCheck(), siMs, true);
  const siGate = jan.validateJanuaryChecks(f.all,
    [ineligibleCheck()], janOpts(f, "2027-01-05T19:00:00Z"));
  steps.sourceIneligible = {
    checkAt: JANUARY_SHAPE.firstCheckAt,
    accounted: si.accounted, accepted: si.accepted,
    countsTowardGateN: si.countsTowardGateN,
    comparatorCountable: false,
    duplicateAccepted: siDup.accepted,
    gatePathRefused: siGate.counts.seedOrIneligibleChecksRefused,
    gatePathGateN: siGate.counts.countsTowardGateN,
  };

  /* 3. 2027-01-06 first gate deadline: packet resolvable for
   * exactly that record; complete check accepted exactly once. */
  const packet6 = pkt.buildCheckPacket(f.recs,
    { asOf: "2027-01-06T13:00:00Z",
      dueThrough: "2027-01-06T23:59:59Z" });
  const check6 = completeCheck(f.recs[0], 1,
    "2027-01-06T14:00:00Z", "2027-01-06T13:30:00Z");
  const jan6 = jan.validateJanuaryChecks(f.all, [check6],
    janOpts(f, "2027-01-06T15:00:00Z"));
  const jan6Dup = jan.validateJanuaryChecks(f.all,
    [check6, completeCheck(f.recs[0], 0,
      "2027-01-06T16:00:00Z", "2027-01-06T15:30:00Z")],
    janOpts(f, "2027-01-06T17:00:00Z"));
  steps.firstGate = {
    deadline: JANUARY_SHAPE.firstGateDeadline,
    packetResolvable: packet6.counts.resolvable,
    accepted: jan6.counts.accepted,
    complete: jan6.complete, gateN: jan6.counts.countsTowardGateN,
    duplicateAccepted: jan6Dup.counts.accepted,
    duplicateRefused: jan6Dup.counts.refused,
    gateNAfterDuplicate: jan6Dup.counts.countsTowardGateN,
  };

  /* 4. Missed check: at 2027-01-21 the Jan-18 flagged and
   * Jan-20 documented records are due with no executed check.
   * They surface OVERDUE/unresolved-due, block the gate claim,
   * and are never auto-resolved. */
  const overdue = jan.validateJanuaryChecks(f.all, [check6],
    janOpts(f, "2027-01-21T09:00:00Z"));
  steps.overdue = {
    asOf: "2027-01-21T09:00:00Z",
    state: overdue.complete ? "complete" : "OVERDUE",
    due: overdue.counts.due,
    missingDue: overdue.counts.missingDue,
    missingDueIdHashes: overdue.missingDueIdHashes,
    complete: overdue.complete,
    gateClaimBlocked: overdue.gateClaimBlocked,
    gateN: overdue.counts.countsTowardGateN,
    autoResolved: 0,
    representedAsCompleted: false,
    alert: "OVERDUE: " + overdue.counts.missingDue +
      " due record(s) have no executed check; a scheduled " +
      "date without an executed check is never represented " +
      "as completed — execute, validate, and record, or keep " +
      "reporting unresolved-due",
  };

  /* 5. Flagged check recorded after its deadline (B37 window
   * for it closed strictly before 2027-01-18T15:00:00Z):
   * accounted, gate N unchanged, not comparator-countable. */
  const flagRec = f.recs[1];
  const flagCheck = completeCheck(flagRec, 1,
    "2027-01-21T10:00:00Z", "2027-01-21T09:30:00Z");
  const flagged = jan.validateJanuaryChecks(f.all,
    [check6, flagCheck], janOpts(f, "2027-01-21T12:00:00Z"));
  steps.flagged = {
    b37DecisionStrictlyBefore:
      JANUARY_SHAPE.b37FirstDecisionStrictlyBefore,
    accepted: flagged.counts.accepted,
    flaggedAccounted:
      flagged.counts.flaggedAccountedExcludedFromGateN,
    gateN: flagged.counts.countsTowardGateN,
    comparatorCountable: false,
    missingDue: flagged.counts.missingDue,
    gateClaimBlocked: flagged.gateClaimBlocked,
  };

  /* 6. Complete January batch at 2027-02-01. */
  const checks = allLockedChecks(f);
  const batch = jan.validateJanuaryChecks(f.all, checks,
    janOpts(f, "2027-02-01T10:00:00Z"));
  steps.batch = {
    submitted: batch.counts.submitted,
    accepted: batch.counts.accepted,
    refused: batch.counts.refused,
    complete: batch.complete,
    gateClaimBlocked: batch.gateClaimBlocked,
    gateBinary: batch.counts.countsTowardGateN,
    flaggedAccounted:
      batch.counts.flaggedAccountedExcludedFromGateN,
    voidTieAccounted: batch.counts.voidTieAccounted,
    missingDue: batch.counts.missingDue,
  };

  /* 7. B45 scoring handoff. Source-ineligible excluded from
   * the calibration universe entirely; flagged scored but
   * non-gate with the default-0.50 flag; void/tie accounted. */
  const flaggedSet = new Set(f.flaggedIds);
  const calRecords = f.recs.map(r => {
    const outcome = f.outcomes[r.id];
    const isFlagged = flaggedSet.has(r.id);
    const rec = { idHash: idHash(r.id), p: r.probability,
      comparatorP: r.comparatorProbability,
      disposition: outcome === "void" ? "void"
        : outcome === "tie" ? "tie" : "scored",
      gateCountable: !isFlagged &&
        (outcome === 0 || outcome === 1) };
    if (outcome === 0 || outcome === 1) rec.outcome = outcome;
    if (isFlagged) rec.comparatorDefault050 = true;
    return rec;
  });
  const scored = cal.scoreDryRun({ totalLocked: 10,
    unresolvedCount: 0, records: calRecords });
  steps.handoff = {
    ok: scored.ok, status: scored.status,
    counts: scored.counts,
    engineAllScoredBrier: scored.engineAllScored.brier,
    comparatorGateN: scored.comparatorGate.n,
    comparatorGateEngineBrier: scored.comparatorGate.engine.brier,
    comparatorGateComparatorBrier:
      scored.comparatorGate.comparator.brier,
    comparatorExcludedAllScored:
      scored.counts.comparatorExcludedAllScored,
    ece: scored.calibration.ece,
    gate20CountMet: scored.thresholds.gate20.countMet,
    gate50CountMet: scored.thresholds.gate50.countMet,
  };

  const partition = {
    januaryTotal: JANUARY_SHAPE.total,
    gateBinary: steps.batch.gateBinary,
    flaggedAccounted: steps.batch.flaggedAccounted,
    voidTieAccounted: steps.batch.voidTieAccounted,
    sourceIneligibleAccounted: si.accounted ? 1 : 0,
    sourceIneligibleTotal: JANUARY_SHAPE.sourceIneligible,
    unresolvedDue: steps.batch.missingDue,
    notYetDue: 0,
    calibrationTotalLocked: 10,
    calibrationRecords: calRecords.length,
    calibrationUnresolved: 0,
  };
  assertRunbookPartition(partition);
  return { steps, partition };
}

/* ---- Scenario walk (CLI simulate) ---- */
function scenario(name, expected, fn) {
  let actual;
  try { actual = fn(); }
  catch (e) { actual = "refused: " + e.message; }
  return { name, expected, actual, pass: actual === expected };
}
function simulate() {
  const main = runMainWalk();
  const s = main.steps;
  const scenarios = [];
  scenarios.push(scenario("main-walk-synthetic-only",
    "gate5 flagged3 voidTie2 ineligible1 partition11 " +
    "comparatorGate5 ece0.32",
    () => "gate" + s.batch.gateBinary + " flagged" +
      s.batch.flaggedAccounted + " voidTie" +
      s.batch.voidTieAccounted + " ineligible" +
      main.partition.sourceIneligibleAccounted + " partition" +
      main.partition.januaryTotal + " comparatorGate" +
      s.handoff.comparatorGateN + " ece" +
      Number(s.handoff.ece.toFixed(2))));
  scenarios.push(scenario("preview-refuses-resolution",
    "preview10 resolvable0 accepted0 refused1 gate0",
    () => "preview" + s.preview.packetPreview + " resolvable" +
      s.preview.packetResolvable + " accepted" +
      s.preview.previewResolutionAccepted + " refused" +
      s.preview.previewResolutionRefused + " gate" +
      s.preview.gateN));
  scenarios.push(scenario("source-ineligible-never-countable",
    "accountedtrue gatefalse comparatorfalse gatePathRefused1",
    () => "accounted" + s.sourceIneligible.accounted + " gate" +
      s.sourceIneligible.countsTowardGateN + " comparator" +
      s.sourceIneligible.comparatorCountable +
      " gatePathRefused" + s.sourceIneligible.gatePathRefused));
  scenarios.push(scenario("source-ineligible-early-refused",
    "acceptedfalse",
    () => {
      const f = syntheticFixture();
      const out = reh.validateNeverCountableCheck(
        { idHash: idHash(f.ineligible.id),
          category: "source-ineligible" }, f.ineligible,
        ineligibleCheck({ resolvedAt: "2027-01-05T17:00:00Z",
          sourceRetrievedAt: "2027-01-05T16:30:00Z" }),
        Date.parse("2027-01-05T19:00:00Z"), false);
      return "accepted" + out.accepted;
    }));
  scenarios.push(scenario("source-ineligible-duplicate-refused",
    "acceptedfalse",
    () => "accepted" + s.sourceIneligible.duplicateAccepted));
  scenarios.push(scenario("first-gate-accepted-exactly-once",
    "resolvable1 accepted1 gate1 dupAccepted1 dupRefused1 gate1",
    () => "resolvable" + s.firstGate.packetResolvable +
      " accepted" + s.firstGate.accepted + " gate" +
      s.firstGate.gateN + " dupAccepted" +
      s.firstGate.duplicateAccepted + " dupRefused" +
      s.firstGate.duplicateRefused + " gate" +
      s.firstGate.gateNAfterDuplicate));
  scenarios.push(scenario("missed-check-overdue-never-auto-resolved",
    "OVERDUE due3 missing2 blockedtrue gate1 auto0 completedfalse",
    () => s.overdue.state + " due" + s.overdue.due + " missing" +
      s.overdue.missingDue + " blocked" +
      s.overdue.gateClaimBlocked + " gate" + s.overdue.gateN +
      " auto" + s.overdue.autoResolved + " completed" +
      s.overdue.representedAsCompleted));
  scenarios.push(scenario("flagged-recorded-not-comparator-countable",
    "flaggedAccounted1 gate1 comparatorfalse excludedAllScored3",
    () => "flaggedAccounted" + s.flagged.flaggedAccounted +
      " gate" + s.flagged.gateN + " comparator" +
      s.flagged.comparatorCountable + " excludedAllScored" +
      s.handoff.comparatorExcludedAllScored));
  scenarios.push(scenario("selective-exclusion-blocks-completion",
    "completefalse blockedtrue missing9",
    () => {
      const f = syntheticFixture();
      const out = jan.validateJanuaryChecks(f.all,
        [completeCheck(f.recs[0], 1, "2027-02-01T09:00:00Z",
          "2027-02-01T08:30:00Z")],
        janOpts(f, "2027-02-01T10:00:00Z"));
      return "complete" + out.complete + " blocked" +
        out.gateClaimBlocked + " missing" + out.counts.missingDue;
    }));
  scenarios.push(scenario("uncited-void-refused",
    "accepted0",
    () => {
      const f = syntheticFixture();
      const voidRec = f.recs[7];
      const check = completeCheck(voidRec, "void",
        "2027-02-01T09:00:00Z", "2027-02-01T08:30:00Z");
      delete check.ruleCitation;
      const out = jan.validateJanuaryChecks(f.all, [check],
        janOpts(f, "2027-02-01T10:00:00Z"));
      return "accepted" + out.counts.accepted;
    }));
  scenarios.push(scenario("cited-void-tie-accounted-never-gate",
    "voidTie2 gate5",
    () => "voidTie" + s.batch.voidTieAccounted + " gate" +
      s.batch.gateBinary));
  scenarios.push(scenario("incomplete-check-refused",
    "accepted0",
    () => {
      const f = syntheticFixture();
      const check = completeCheck(f.recs[0], 1,
        "2027-01-06T14:00:00Z", "2027-01-06T13:30:00Z");
      delete check.sourceLocator;
      const out = jan.validateJanuaryChecks(f.all, [check],
        janOpts(f, "2027-01-06T15:00:00Z"));
      return "accepted" + out.counts.accepted;
    }));
  scenarios.push(scenario("future-dated-check-refused",
    "accepted0",
    () => {
      const f = syntheticFixture();
      const out = jan.validateJanuaryChecks(f.all,
        [completeCheck(f.recs[0], 1, "2027-01-10T09:00:00Z",
          "2027-01-10T08:30:00Z")],
        janOpts(f, "2027-01-06T15:00:00Z"));
      return "accepted" + out.counts.accepted;
    }));
  scenarios.push(scenario("excluded-is-not-a-check-outcome",
    "accepted0",
    () => {
      const f = syntheticFixture();
      const out = jan.validateJanuaryChecks(f.all,
        [completeCheck(f.recs[0], 1, "2027-01-06T14:00:00Z",
          "2027-01-06T13:30:00Z", { excluded: true })],
        janOpts(f, "2027-01-06T15:00:00Z"));
      return "accepted" + out.counts.accepted;
    }));
  scenarios.push(scenario("unknown-id-orphan-refused",
    "accepted0 gate0",
    () => {
      const f = syntheticFixture();
      const check = completeCheck(f.recs[0], 1,
        "2027-01-06T14:00:00Z", "2027-01-06T13:30:00Z",
        { predictionId: "b56-unknown" });
      const out = jan.validateJanuaryChecks(f.all, [check],
        janOpts(f, "2027-01-06T15:00:00Z"));
      return "accepted" + out.counts.accepted + " gate" +
        out.counts.countsTowardGateN;
    }));
  scenarios.push(scenario("backdated-packet-asof-refused",
    "okfalse backdatedtrue",
    () => {
      const f = syntheticFixture();
      const out = pkt.buildCheckPacket(f.recs,
        { asOf: "2026-12-01T00:00:00Z",
          dueThrough: "2027-01-31T23:59:59Z" });
      return "ok" + out.ok + " backdated" +
        out.refusedBackdatedAsOf;
    }));
  scenarios.push(scenario(
    "source-ineligible-smuggled-into-scoring-refused",
    "okfalse",
    () => {
      /* totalLocked 11 against 10 calibration records: the
       * source-ineligible record cannot enter the B45 universe
       * by inflating the declared total. */
      const f = syntheticFixture();
      const out = cal.scoreDryRun({ totalLocked: 11,
        unresolvedCount: 0,
        records: f.recs.map(r => ({ idHash: idHash(r.id),
          p: r.probability, comparatorP: r.comparatorProbability,
          outcome: 1, disposition: "scored",
          gateCountable: true })) });
      return "ok" + out.ok;
    }));
  scenarios.push(scenario(
    "flagged-marked-gate-countable-blocks-comparator-claim",
    "blockedtrue excludedFromGate3",
    () => {
      const f = syntheticFixture();
      const flaggedSet = new Set(f.flaggedIds);
      const out = cal.scoreDryRun({ totalLocked: 10,
        unresolvedCount: 0,
        records: f.recs.map(r => {
          const outcome = f.outcomes[r.id];
          const rec = { idHash: idHash(r.id), p: r.probability,
            comparatorP: r.comparatorProbability,
            disposition: outcome === "void" ? "void"
              : outcome === "tie" ? "tie" : "scored",
            gateCountable: outcome === 0 || outcome === 1 };
          if (outcome === 0 || outcome === 1) rec.outcome = outcome;
          if (flaggedSet.has(r.id)) rec.comparatorDefault050 = true;
          return rec;
        }) });
      return "blocked" + out.gateClaimBlocked +
        " excludedFromGate" +
        out.comparatorGate.excluded.total;
    }));
  scenarios.push(scenario("partition-arithmetic-exact",
    "11=5+3+2+1 10=8+1+1+0",
    () => {
      const p = main.partition;
      return p.januaryTotal + "=" + p.gateBinary + "+" +
        p.flaggedAccounted + "+" + p.voidTieAccounted + "+" +
        p.sourceIneligibleAccounted + " " +
        p.calibrationTotalLocked + "=" +
        s.handoff.counts.scored + "+" + s.handoff.counts.void +
        "+" + s.handoff.counts.tie + "+" +
        s.handoff.counts.unresolved;
    }));
  scenarios.push(scenario("hand-verified-brier-arithmetic",
    "gateEngine0.228 gateComparator0.2425 allScored0.23",
    () => "gateEngine" +
      Number(s.handoff.comparatorGateEngineBrier.toFixed(4)) +
      " gateComparator" +
      Number(s.handoff.comparatorGateComparatorBrier.toFixed(4)) +
      " allScored" +
      Number(s.handoff.engineAllScoredBrier.toFixed(4))));

  const passed = scenarios.filter(x => x.pass).length;
  return {
    version: VERSION, kind: "apexvoidx-resolution-check-" +
      "runbook-dry-run",
    synthetic: true, evidenceClass: "synthetic-plumbing-only",
    verdict: passed === scenarios.length
      ? "SYNTHETIC-ONLY" : "FAIL-DISCREPANCY",
    notice: SYNTHETIC_NOTICE, steps: STEPS,
    januaryShape: JANUARY_SHAPE, realState: REAL_STATE,
    verified: false, resolvedReal: false, gatePass: false,
    ratingChange: false,
    mainWalk: main, scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: [
      "Synthetic plumbing only: no real check was executed, " +
        "real resolved N=0, Gate B FAIL/BLOCKED, and the " +
        "3.8/5 rating cannot move on synthetic results.",
      "Completeness is not truth: validation proves binding, " +
        "citation, timing, non-duplication and partition " +
        "arithmetic; it cannot prove a real source says what " +
        "a checker claims — that remains a human/independent " +
        "verification step, and checker self-attestation " +
        "limits apply.",
      "Flagged records earn no gate or comparator credit " +
        "pending the B37 owner decision (first strictly " +
        "before 2027-01-18T15:00:00Z); seeds earn none " +
        "pending B33/B34; the source-ineligible record never " +
        "counts in any scenario.",
      "A missed check stays OVERDUE/unresolved-due and blocks " +
        "any gate claim until an executed check is validated; " +
        "nothing here auto-resolves or backdates completion.",
      "Owner methodology approval (B19 draft) is still " +
        "required before any real record is scored under B45 " +
        "definitions; criteria are never edited after " +
        "corresponding results are visible.",
      "Same-model work is IMPLEMENTED-UNVERIFIED; independent " +
        "verification has not happened. Nothing was contacted, " +
        "spent, published, pushed or deployed; real ledgers " +
        "were not read.",
    ],
  };
}

module.exports = {
  VERSION, STEPS, VERDICTS, SYNTHETIC_NOTICE, JANUARY_SHAPE,
  REAL_STATE, assertRunbookPartition, syntheticFixture,
  completeCheck, ineligibleCheck, allLockedChecks,
  runMainWalk, simulate, idHash,
};

/* CLI (offline; synthetic only, no write mode, reads no files):
 *   node tools/resolution-check-runbook-dry-run.js simulate
 * Exit 0 = scenarios all as expected (SYNTHETIC-ONLY);
 * 1 = FAIL-DISCREPANCY / scenario mismatch; 2 = usage/refused. */
if (require.main === module) {
  const args = process.argv.slice(2);
  try {
    if (args.length === 1 && args[0] === "simulate") {
      const out = simulate();
      process.stdout.write(JSON.stringify(out, null, 2) + "\n");
      process.exit(out.summary.allPassed ? 0 : 1);
    } else {
      console.error("usage: node tools/" +
        "resolution-check-runbook-dry-run.js simulate");
      process.exit(2);
    }
  } catch (e) {
    console.error("refused: " + e.message);
    process.exit(2);
  }
}
