"use strict";
/* ApexVoidX B46: January 2027 executed-check rehearsal (synthetic
 * dry-run).
 *
 * Pure, deterministic, offline. This rehearses the full January
 * flow end to end on synthetic fixtures ONLY, reusing the B44
 * readiness/validation tool (which reuses the B27 check packet)
 * and the B45 calibration dry-run unchanged:
 *
 *   preview (before every January deadline, resolvable:false)
 *     -> executed checks at/after each deadline, citation-bound
 *     -> gate-N accounting (documented binary only; flagged B37
 *        records resolved-but-not-comparator-gate-countable;
 *        source-ineligible/seed/owner-excluded accounted but
 *        never countable; void/tie accounted, never gate N)
 *     -> exact partition arithmetic
 *     -> calibration handoff in the B45 input shape.
 *
 * It resolves nothing real: real resolved N=0, rating 3.8/5
 * frozen, frozen grader/scoring untouched, cohort 51/60 counts
 * only (no cohort claim content is read or communicated), queue
 * 60. No deploy/publish/push/contact/spend, no labeller contact,
 * no owner decision made or recorded. Early, incomplete, uncited
 * void/tie, duplicate, future-dated and selectively-excluded
 * checks are refused (B27 via B44) and stay refused here; a
 * refused check never counts and its record stays unresolved-due.
 * Output carries counts, dates, categories and 12-char id hashes
 * only: proposition/source/evidence text and raw ids are never
 * echoed. Inputs are never mutated. Same-model work is
 * IMPLEMENTED-UNVERIFIED, not independent verification. */
const jan = require("./january-resolution-readiness.js");
const cal = require("./calibration-scoring-dry-run.js");
const { parseIsoStrict } = require("./gate-b-calendar.js");

const VERSION = "january-check-rehearsal-v1-2026-12-28";
const INPUT_FIELDS = ["records", "checks", "flaggedIds",
  "expectedFlaggedCount", "previewAsOf", "executeAsOf"];
const NEVER_COUNTABLE = ["source-ineligible",
  "refused-undecided-seed", "owner-excluded"];
const LIMITS = [
  "Synthetic rehearsal only: real resolved N=0, rating 3.8/5 " +
    "frozen, Gate B FAIL/BLOCKED; no number here is evidence " +
    "of accuracy, calibration or a gate pass.",
  "Completeness is not truth: rehearsal validation proves " +
    "binding, citation, timing, non-duplication and partition " +
    "arithmetic on synthetic records; it cannot prove a real " +
    "source says what a checker claims.",
  "Flagged (B37) records are resolved-but-not-comparator-gate-" +
    "countable in this rehearsal: accounted in the partition, " +
    "excluded from gate N and from the B45 comparator gate " +
    "until an owner decision recorded before each deadline.",
  "Source-ineligible records are executed and accounted but " +
    "never countable, and never enter the calibration universe.",
  "Owner methodology approval (B19 draft) is still required " +
    "before any real record is scored; criteria are never " +
    "edited after corresponding results are visible.",
  "Same-model work is IMPLEMENTED-UNVERIFIED; independent " +
    "verification has not happened.",
];

function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function iso(ms) { return ms === null ? null : new Date(ms).toISOString(); }
function substantive(v, min) {
  return typeof v === "string" && v.trim().length >= min;
}

/* Exact partition arithmetic, re-asserted before any report is
 * emitted (B40/B45 style). Throws on any mismatch: fail closed. */
function assertRehearsalPartition(c) {
  const parts = c.gateScored + c.flaggedScoredAccounted +
    c.voidTieAccounted + c.neverCountableAccounted +
    c.unresolvedDue + c.notYetDue;
  if (parts !== c.januaryTotal)
    throw new Error("rehearsal partition does not reconcile: " +
      c.januaryTotal + " !== " + parts);
  if (c.calibrationTotalLocked !==
      c.calibrationRecords + c.calibrationUnresolved)
    throw new Error("calibration handoff partition does not " +
      "reconcile: " + c.calibrationTotalLocked + " !== " +
      c.calibrationRecords + " + " + c.calibrationUnresolved);
  if (c.calibrationTotalLocked + c.neverCountableTotal !==
      c.januaryTotal)
    throw new Error("calibration universe + never-countable " +
      "does not reconcile to the January total");
  return true;
}

/* Accounted-but-never-countable check validation for
 * source-ineligible / refused-seed / owner-excluded records.
 * B44 refuses these on the gate path outright; the rehearsal
 * still has to execute and account them (B44: the source-
 * ineligible check executes and is reported, never counted),
 * so completeness/timing are validated here and the outcome is
 * accounted only. Earliest execution is the record's checkAt
 * when present (2027-01-05 for the January source-ineligible
 * record), else its deadline. */
function validateNeverCountableCheck(entry, record, check,
    executeMs, alreadyAccounted) {
  const errors = [];
  if (alreadyAccounted)
    errors.push("duplicate check refused: record already has an " +
      "accepted accounted check; a second check never replaces " +
      "or double-counts it");
  if (!plainObject(check)) {
    errors.push("check is not an object");
    return { accepted: false, errors };
  }
  if (check.executedCheck !== true)
    errors.push("incomplete check refused: executedCheck must " +
      "be true");
  if (![0, 1, "void", "tie"].includes(check.outcome))
    errors.push("incomplete check refused: outcome must be 0, 1, " +
      "\"void\" or \"tie\"");
  for (const f of ["checkedBy", "checkSource", "sourceLocator"])
    if (!substantive(check[f], 1))
      errors.push("incomplete check refused: missing " + f);
  if (!substantive(check.outcomeEvidence, 20))
    errors.push("incomplete check refused: outcomeEvidence " +
      "(>= 20 chars) is required");
  if ((check.outcome === "void" || check.outcome === "tie") &&
      (!substantive(check.ruleCitation, 1) ||
       !substantive(check.ruleConditionEvidence, 20)))
    errors.push("uncited void/tie refused: ruleCitation plus " +
      "ruleConditionEvidence (>= 20 chars) are required");
  const resolvedMs = parseIsoStrict(check.resolvedAt);
  const retrievedMs = parseIsoStrict(check.sourceRetrievedAt);
  if (resolvedMs === null)
    errors.push("incomplete check refused: resolvedAt (strict " +
      "ISO instant) is required");
  if (retrievedMs === null)
    errors.push("incomplete check refused: sourceRetrievedAt " +
      "(strict ISO instant) is required");
  const earliestMs = record.checkAt
    ? parseIsoStrict(record.checkAt)
    : parseIsoStrict(record.deadline !== undefined
        ? record.deadline : record.dueAt);
  if (resolvedMs !== null && earliestMs !== null &&
      resolvedMs < earliestMs)
    errors.push("early check refused: resolvedAt before the " +
      "record's check date; nothing is executed early");
  if (retrievedMs !== null && earliestMs !== null &&
      retrievedMs < earliestMs)
    errors.push("early check refused: sourceRetrievedAt before " +
      "the record's check date; nothing is executed early");
  if (resolvedMs !== null && executeMs !== null &&
      resolvedMs > executeMs)
    errors.push("future-dated check refused: resolvedAt after " +
      "the execute as-of date");
  return {
    accepted: errors.length === 0,
    errors,
    idHash: entry.idHash,
    category: entry.category,
    outcomeKind: check.outcome === "void" ? "void"
      : check.outcome === "tie" ? "tie" : "binary",
    accounted: errors.length === 0,
    countsTowardGateN: false,
    neverCountable: true,
  };
}

function rehearseJanuary(input) {
  const errors = [];
  if (!plainObject(input))
    return refusedReport(["input is not an object"]);
  for (const k of Object.keys(input))
    if (!INPUT_FIELDS.includes(k))
      errors.push("unknown field " + k + " refused");
  const previewMs = parseIsoStrict(input.previewAsOf);
  const executeMs = parseIsoStrict(input.executeAsOf);
  if (previewMs === null)
    errors.push("explicit previewAsOf (strict ISO instant) is " +
      "required; no implicit today");
  if (executeMs === null)
    errors.push("explicit executeAsOf (strict ISO instant) is " +
      "required; no implicit today");
  if (previewMs !== null && executeMs !== null &&
      previewMs >= executeMs)
    errors.push("previewAsOf must precede executeAsOf; the " +
      "preview stage is before due, execution at/after due");
  if (!Array.isArray(input.records))
    errors.push("records must be an array");
  if (!Array.isArray(input.checks))
    errors.push("checks must be an array");
  if (errors.length) return refusedReport(errors);

  const janOpts = { flaggedIds: input.flaggedIds,
    expectedFlaggedCount: input.expectedFlaggedCount };

  /* Stage 1: preview before due. Every January record must be
   * preview-not-yet-due with resolvable:false; a preview at or
   * after any January deadline is not a preview. */
  const preview = jan.buildJanuaryReadiness(input.records,
    Object.assign({ asOf: input.previewAsOf }, janOpts));
  if (!preview.ok) errors.push.apply(errors,
    preview.errors.map(e => "preview: " + e));
  if (preview.counts.supplied !== preview.counts.januaryDue)
    errors.push("rehearsal scope is January 2027 deadline-due " +
      "records only: supplied " + preview.counts.supplied +
      " !== January due " + preview.counts.januaryDue +
      " (partition would not be exact)");
  const previewDue = preview.januaryDue.filter(e => e.resolvable);
  if (previewDue.length)
    errors.push("preview stage refused: " + previewDue.length +
      " record(s) already due at previewAsOf; preview must " +
      "precede every January deadline (resolvable:false)");

  const entryById = new Map();
  const recordById = new Map();
  for (const r of input.records)
    if (plainObject(r) && typeof r.id === "string")
      recordById.set(r.id, r);
  for (const e of preview.januaryDue)
    for (const [id, r] of recordById)
      if (jan.idHash(id) === e.idHash) entryById.set(id, e);

  /* Split checks: documented/flagged (and unknown ids, so B27
   * orphan refusal still fires) go through B44/B27 unchanged;
   * never-countable categories are accounted here, never gate. */
  const lockedChecks = [], neverChecks = [];
  for (const c of input.checks) {
    const id = plainObject(c)
      ? (c.predictionId !== undefined ? c.predictionId : c.id)
      : null;
    const entry = id != null ? entryById.get(String(id)) : null;
    if (entry && NEVER_COUNTABLE.includes(entry.category))
      neverChecks.push({ entry, record: recordById.get(String(id)),
        check: c });
    else lockedChecks.push(c);
  }

  /* Stage 2: executed checks at/after due (B44/B27 unchanged:
   * early/incomplete/uncited-void/duplicate/future/selective
   * refusals inherited). */
  const execution = jan.validateJanuaryChecks(input.records,
    lockedChecks, Object.assign({ asOf: input.executeAsOf },
      janOpts));
  if (execution.errors.length)
    errors.push.apply(errors,
      execution.errors.map(e => "execution: " + e));

  const neverResults = [];
  const neverAccountedIds = new Set();
  for (const n of neverChecks) {
    const r = validateNeverCountableCheck(n.entry, n.record,
      n.check, executeMs, neverAccountedIds.has(n.entry.idHash));
    if (r.accepted) neverAccountedIds.add(n.entry.idHash);
    neverResults.push(r);
  }

  /* Stage 3: partition + calibration handoff. Accepted locked
   * checks are matched back to their record/check by idHash in
   * submission order (B44 preserves it; verified per row). */
  const acceptedLocked = [];
  const lockedCheckByHash = new Map();
  for (const c of lockedChecks) {
    const id = plainObject(c)
      ? (c.predictionId !== undefined ? c.predictionId : c.id)
      : null;
    if (id != null) {
      const h = jan.idHash(String(id));
      if (!lockedCheckByHash.has(h)) lockedCheckByHash.set(h, []);
      lockedCheckByHash.get(h).push(c);
    }
  }
  for (const r of execution.results) {
    if (!r.accepted) continue;
    const queue = lockedCheckByHash.get(r.idHash) || [];
    const check = queue.shift();
    const id = check && (check.predictionId !== undefined
      ? check.predictionId : check.id);
    const record = id != null ? recordById.get(String(id)) : null;
    if (!check || !record || jan.idHash(String(id)) !== r.idHash) {
      errors.push("accepted check could not be bound back to " +
        "its locked record (idHash " + r.idHash + "); refused");
      continue;
    }
    acceptedLocked.push({ result: r, check, record });
  }

  let gateScored = 0, flaggedScored = 0, voidTie = 0;
  const handoffRecords = [];
  for (const a of acceptedLocked) {
    const flagged = a.result.category ===
      "flagged-undocumented-050";
    const row = {
      idHash: a.result.idHash,
      p: a.record.probability,
      comparatorP: flagged ? 0.5 : a.record.comparatorProbability,
      disposition: a.result.outcomeKind === "binary"
        ? "scored" : a.result.outcomeKind,
      gateCountable: false,
    };
    if (flagged) row.comparatorDefault050 = true;
    if (a.result.outcomeKind === "binary") {
      row.outcome = a.check.outcome;
      if (a.result.countsTowardGateN) {
        row.gateCountable = true;
        gateScored++;
      } else if (flagged) flaggedScored++;
      else errors.push("accepted binary check neither gate-" +
        "countable nor flagged (idHash " + a.result.idHash +
        "); accounting refused");
    } else voidTie++;
    handoffRecords.push(row);
  }
  if (gateScored !== execution.counts.countsTowardGateN)
    errors.push("gate N cross-check failed: rehearsal " +
      gateScored + " !== B44 " +
      execution.counts.countsTowardGateN);

  const januaryTotal = preview.counts.januaryDue;
  const neverTotal = preview.januaryDue.filter(
    e => NEVER_COUNTABLE.includes(e.category)).length;
  const neverAccounted = neverAccountedIds.size;
  const dueLocked = preview.januaryDue.filter(e =>
    !NEVER_COUNTABLE.includes(e.category) &&
    parseIsoStrict(e.deadline) <= executeMs).length;
  const dueNever = preview.januaryDue.filter(e =>
    NEVER_COUNTABLE.includes(e.category) &&
    (parseIsoStrict(e.checkAt || e.deadline) <= executeMs)).length;
  const acceptedLockedCount = acceptedLocked.length;
  const unresolvedDue = (dueLocked - acceptedLockedCount) +
    (dueNever - neverAccounted);
  const notYetDue = januaryTotal - dueLocked - dueNever;
  const calibrationTotalLocked = januaryTotal - neverTotal;
  const calibrationUnresolved =
    calibrationTotalLocked - handoffRecords.length;
  const counts = {
    januaryTotal,
    januaryByCategory: preview.counts.januaryByCategory,
    gateScored,
    flaggedScoredAccounted: flaggedScored,
    voidTieAccounted: voidTie,
    neverCountableAccounted: neverAccounted,
    neverCountableTotal: neverTotal,
    unresolvedDue,
    notYetDue,
    calibrationTotalLocked,
    calibrationRecords: handoffRecords.length,
    calibrationUnresolved,
    submittedChecks: input.checks.length,
    acceptedChecks: acceptedLockedCount + neverAccounted,
    refusedChecks: execution.counts.refused +
      neverResults.filter(r => !r.accepted).length,
    resolvedNReal: 0,
  };
  try { assertRehearsalPartition(counts); }
  catch (e) { errors.push(e.message); }
  if (unresolvedDue < 0 || notYetDue < 0 ||
      calibrationUnresolved < 0)
    errors.push("partition arithmetic negative; refused");

  /* Selective exclusion: every due record (locked or never-
   * countable) must be accounted or remain listed unresolved-
   * due, and any unresolved-due blocks the gate claim. */
  const completeAccounting = unresolvedDue === 0 &&
    execution.complete;
  const missingDueIdHashes = execution.missingDueIdHashes.slice();
  for (const e of preview.januaryDue)
    if (NEVER_COUNTABLE.includes(e.category) &&
        parseIsoStrict(e.checkAt || e.deadline) <= executeMs &&
        !neverAccountedIds.has(e.idHash))
      missingDueIdHashes.push(e.idHash);

  /* Stage 4: calibration handoff in the B45 shape. The
   * calibration universe is the locked January set (documented
   * + flagged); source-ineligible/seed/owner-excluded records
   * never enter it. Unscored sets report N=0 and null metrics,
   * never 0.0 (B45). */
  const calibrationInput = {
    totalLocked: calibrationTotalLocked,
    unresolvedCount: calibrationUnresolved,
    records: handoffRecords,
  };
  const calibration = cal.scoreDryRun(calibrationInput);
  if (!calibration.ok)
    errors.push.apply(errors, calibration.errors.map(
      e => "calibration handoff refused: " + e));

  const ok = errors.length === 0 && completeAccounting &&
    counts.refusedChecks === 0 && calibration.ok;
  return {
    version: VERSION,
    ok,
    status: ok ? "rehearsed-clean"
      : completeAccounting ? "rehearsed-with-refusals"
      : "incomplete-accounting",
    errors,
    previewAsOf: iso(previewMs),
    executeAsOf: iso(executeMs),
    preview: {
      ok: preview.ok,
      counts: preview.counts,
      januaryDueByDate: preview.januaryDueByDate,
      januaryDue: preview.januaryDue,
      b37: preview.b37,
      allPreviewNotYetDue: previewDue.length === 0,
    },
    execution: {
      ok: execution.ok,
      complete: execution.complete,
      counts: execution.counts,
      results: execution.results,
      warnings: execution.warnings,
      neverCountableResults: neverResults,
    },
    counts,
    completeAccounting,
    gateClaimBlocked: !completeAccounting ||
      calibration.gateClaimBlocked,
    missingDueIdHashes,
    calibrationInput,
    calibration,
    selectiveExclusionWarning: execution.selectiveExclusionWarning,
    limits: LIMITS.slice(),
    interpretation: "Synthetic rehearsal of the January flow " +
      "only: preview records were resolvable:false, executed " +
      "checks were citation-bound at/after due, only documented " +
      "binary acceptances count toward gate N, flagged records " +
      "are resolved-but-not-comparator-gate-countable, source-" +
      "ineligible is accounted but never countable, void/tie " +
      "is accounted and never gate N, and the partition " +
      "reconciles exactly. Real resolved N remains 0 and no " +
      "rating is awarded (3.8/5 frozen).",
  };
}

function refusedReport(errors) {
  return {
    version: VERSION, ok: false, status: "refused", errors,
    preview: null, execution: null, counts: null,
    completeAccounting: false, gateClaimBlocked: true,
    missingDueIdHashes: [], calibrationInput: null,
    calibration: null, limits: LIMITS.slice(),
    interpretation: "Refused rehearsal input: nothing counted, " +
      "real resolved N remains 0 (3.8/5 frozen).",
  };
}

module.exports = { VERSION, NEVER_COUNTABLE, LIMITS,
  rehearseJanuary, assertRehearsalPartition,
  validateNeverCountableCheck };

/* CLI (offline, reads only the named file, prints metadata-only
 * JSON; proposition/source text is never printed):
 *   node tools/january-check-rehearsal.js rehearse <input.json>
 *     input: {records, checks, flaggedIds,
 *             expectedFlaggedCount?, previewAsOf, executeAsOf}
 * Exit 0 only for a clean, completely-accounted rehearsal;
 * 1 refused/incomplete/with refusals; 2 usage/parse errors.
 * Inputs are synthetic operator records, never committed. */
if (require.main === module) {
  const fs = require("node:fs");
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== "rehearse") {
    console.error("usage: node tools/january-check-" +
      "rehearsal.js rehearse <input.json>");
    process.exit(2);
  }
  let input;
  try { input = JSON.parse(fs.readFileSync(args[1], "utf8")); }
  catch (e) {
    console.error("cannot read/parse " + args[1] + ": " + e.message);
    process.exit(2);
  }
  const out = rehearseJanuary(input);
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  process.exit(out.ok ? 0 : 1);
}
