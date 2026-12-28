"use strict";
/* ApexVoidX B45: calibration scoring dry-run validator.
 *
 * Pure, deterministic, offline. This is a NEW dry-run validator; it
 * does not change the frozen grader, the frozen scoring methodology
 * in site/assets/prediction-ledger.js, or any locked methodology,
 * and it awards no rating. It scores caller-supplied RESOLVED
 * prediction records of the shape
 *   {idHash, p, comparatorP, outcome, disposition, gateCountable,
 *    comparatorDefault050?}
 * inside a declared partition
 *   {totalLocked, unresolvedCount, records}
 * and computes Brier, log-loss, paired comparator Brier/log-loss on
 * the SAME records, B19 fixed calibration buckets and ECE, and the
 * full counts partition. Anything inconsistent is refused with no
 * scores emitted (fail closed, no partial report).
 *
 * Synthetic plumbing only until the owner approves a methodology
 * for real use: real resolved N=0, rating 3.8/5 frozen, and no
 * number produced here is evidence of accuracy or calibration.
 * Completeness is not accuracy: this tool trusts caller-attested
 * disposition / gateCountable / comparatorDefault050 classification
 * and cannot verify that a check was honestly executed (B27), that
 * a comparator was genuinely documented (B36/B37), or that the
 * declared totalLocked is the real locked set. Those provenances
 * must accompany any real gate report. Same-model work is
 * IMPLEMENTED-UNVERIFIED, not independent verification.
 *
 * Definitions (documented here so they cannot be re-cut around
 * results; owner approval still required before real use):
 * - Brier: mean((p - outcome)^2), unclipped.
 * - Log-loss: mean(-(y*ln(q) + (1-y)*ln(1-q))) where q is p (or
 *   comparatorP) clipped to [EPSILON, 1-EPSILON], EPSILON = 0.001,
 *   matching the frozen scorer's clip bound. Gate-countable p is
 *   refused outside [0.02, 0.98] (the locked grading range), so
 *   clipping never binds for gate engine forecasts; it can bind
 *   only for an extreme comparator. The frozen scorer also clips
 *   before its Brier; inside [0.02, 0.98] that never binds either,
 *   so gate numbers agree. Full float precision is returned (the
 *   frozen scorer rounds to 4dp for display).
 * - Calibration buckets: the B19 proposed fixed buckets
 *   [0.02,0.20), [0.20,0.40), [0.40,0.60), [0.60,0.80),
 *   [0.80,0.98] (lower-inclusive; last bucket closed), computed
 *   over gate-countable scored records. Empty buckets are shown
 *   empty. ECE = sum_b (n_b/N) * |meanForecast_b - observed_b|.
 * - Comparator gate: gate-countable scored records with a present,
 *   unflagged comparator. Engine and comparator metrics there are
 *   paired on exactly the same records. Missing or
 *   default-0.50-flagged comparators are excluded from that gate
 *   but accounted in the partition, and their presence blocks any
 *   comparator gate claim (B19: full resolved set, no selective
 *   exclusion). An unflagged comparatorP of exactly 0.50 counts as
 *   a documented comparator; only the explicit flag marks the
 *   undocumented-default case (B36/B37/B40 accounting).
 * - Empty scored set is reported unscored with null metrics and
 *   N=0, never as 0.0 Brier/log-loss/ECE.
 * - Unresolved records are declared by count so the partition
 *   reconciles exactly (totalLocked = scored + void + tie +
 *   unresolved); any unresolved record blocks a gate claim while
 *   descriptive dry-run scores are still shown.
 */
const fs = require("node:fs");

const VERSION = "calibration-scoring-dry-run-v1-2026-12-28";
const EPSILON = 0.001;
const GATE_P_MIN = 0.02;
const GATE_P_MAX = 0.98;
const BUCKETS = [
  { lo: 0.02, hi: 0.20, hiInclusive: false, label: "[0.02,0.20)" },
  { lo: 0.20, hi: 0.40, hiInclusive: false, label: "[0.20,0.40)" },
  { lo: 0.40, hi: 0.60, hiInclusive: false, label: "[0.40,0.60)" },
  { lo: 0.60, hi: 0.80, hiInclusive: false, label: "[0.60,0.80)" },
  { lo: 0.80, hi: 0.98, hiInclusive: true, label: "[0.80,0.98]" },
];
/* B19 proposed bars (DRAFT, owner approval required). Reported
 * descriptively only; meeting them here is not a gate pass. */
const PROPOSED_ECE_BAR = 0.10;
const PROPOSED_BUCKET_MISS_BAR = 0.25;
const PROPOSED_BUCKET_MIN_N = 8;

const INPUT_FIELDS = ["totalLocked", "unresolvedCount", "records"];
const RECORD_FIELDS = ["idHash", "p", "comparatorP", "outcome",
  "disposition", "gateCountable", "comparatorDefault050"];
const DISPOSITIONS = ["scored", "void", "tie"];
const ID_HASH_RE = /^[0-9a-f]{12}$/;

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function isCount(v) { return Number.isInteger(v) && v >= 0; }
function inOpenUnit(v) {
  return typeof v === "number" && Number.isFinite(v) && v > 0 && v < 1;
}
function clip(q) { return Math.min(1 - EPSILON, Math.max(EPSILON, q)); }
function bucketIndex(p) {
  for (let i = 0; i < BUCKETS.length; i++) {
    const b = BUCKETS[i];
    if (p >= b.lo && (p < b.hi || (b.hiInclusive && p <= b.hi))) return i;
  }
  return -1;
}
function byIdHash(a, b) {
  return a.idHash < b.idHash ? -1 : a.idHash > b.idHash ? 1 : 0;
}

/* Internal arithmetic guard (B40 style): refuse to emit a report
 * whose own partition does not reconcile. Exported so tests prove
 * the refusal path directly. */
function assertPartitionArithmetic(c) {
  const bad = [];
  function eq(name, lhs, rhs) {
    if (lhs !== rhs) bad.push(name + ": " + lhs + " !== " + rhs);
  }
  eq("totalLocked = records + unresolved",
    c.totalLocked, c.records + c.unresolved);
  eq("records = scored + void + tie",
    c.records, c.scored + c.void + c.tie);
  eq("totalLocked = scored + void + tie + unresolved",
    c.totalLocked, c.scored + c.void + c.tie + c.unresolved);
  eq("voidTie = void + tie", c.voidTie, c.void + c.tie);
  eq("scored = gateCountableScored + nonGateScored",
    c.scored, c.gateCountableScored + c.nonGateScored);
  eq("calibrationN = gateCountableScored",
    c.calibrationN, c.gateCountableScored);
  eq("gateCountableScored = comparatorGateN + comparatorExcludedFromGate",
    c.gateCountableScored,
    c.comparatorGateN + c.comparatorExcludedFromGate);
  eq("comparatorExcludedFromGate = missing + flagged",
    c.comparatorExcludedFromGate,
    c.comparatorMissingGate + c.comparatorFlaggedGate);
  if (c.comparatorGateN > c.gateCountableScored)
    bad.push("comparatorGateN exceeds gateCountableScored");
  if (c.calibrationN > c.scored)
    bad.push("calibrationN exceeds scored");
  if (bad.length)
    throw new Error("partition arithmetic refused: " + bad.join("; "));
  return true;
}

function metrics(rows, getP) {
  if (!rows.length) return { n: 0, brier: null, logLoss: null };
  let brierSum = 0, logLossSum = 0;
  for (const r of rows) {
    const p = getP(r), q = clip(p);
    brierSum += (p - r.outcome) * (p - r.outcome);
    logLossSum += -(r.outcome * Math.log(q) +
      (1 - r.outcome) * Math.log(1 - q));
  }
  return { n: rows.length, brier: brierSum / rows.length,
    logLoss: logLossSum / rows.length };
}

function emptyBuckets() {
  return BUCKETS.map(b => ({ lo: b.lo, hi: b.hi,
    hiInclusive: b.hiInclusive, label: b.label, n: 0,
    meanForecast: null, observedFrequency: null, absGap: null }));
}

function calibration(rows) {
  const buckets = emptyBuckets();
  const sums = BUCKETS.map(() => ({ p: 0, y: 0 }));
  for (const r of rows) {
    const i = bucketIndex(r.p);
    if (i < 0) /* unreachable: gate p range refused earlier */
      throw new Error("gate forecast outside calibration buckets: " +
        r.idHash);
    buckets[i].n++; sums[i].p += r.p; sums[i].y += r.outcome;
  }
  let ece = null;
  if (rows.length) {
    ece = 0;
    buckets.forEach((b, i) => {
      if (!b.n) return;
      b.meanForecast = sums[i].p / b.n;
      b.observedFrequency = sums[i].y / b.n;
      b.absGap = Math.abs(b.meanForecast - b.observedFrequency);
      ece += (b.n / rows.length) * b.absGap;
    });
  }
  const bucketMisses = buckets
    .filter(b => b.n >= PROPOSED_BUCKET_MIN_N &&
      b.absGap > PROPOSED_BUCKET_MISS_BAR)
    .map(b => b.label);
  return {
    n: rows.length, buckets, ece,
    proposedBars: {
      status: "proposed-unapproved (B19 draft; descriptive only, " +
        "not a gate pass)",
      eceBar: PROPOSED_ECE_BAR,
      eceWithinProposedBar: ece === null ? null : ece <= PROPOSED_ECE_BAR,
      bucketMissBar: PROPOSED_BUCKET_MISS_BAR,
      bucketMinN: PROPOSED_BUCKET_MIN_N,
      bucketsMissingProposedBar: bucketMisses,
    },
  };
}

function refused(errors) {
  return {
    ok: false, version: VERSION, status: "refused",
    errors, warnings: [],
    gateClaimBlocked: true,
    gateBlockReasons: ["refused input: no scores emitted"],
    counts: null, engineAllScored: null, comparatorGate: null,
    calibration: null, thresholds: null,
    methodology: methodology(),
    limits: limits(),
  };
}
function methodology() {
  return {
    epsilon: EPSILON, logLossClip: [EPSILON, 1 - EPSILON],
    brier: "mean((p-outcome)^2), unclipped",
    logLoss: "mean(-(y*ln(q)+(1-y)*ln(1-q))), q clipped to " +
      "[epsilon, 1-epsilon]",
    gateForecastRange: [GATE_P_MIN, GATE_P_MAX],
    buckets: BUCKETS.map(b => b.label),
    calibrationSet: "gate-countable scored records",
    comparatorGateSet: "gate-countable scored records with a " +
      "present, unflagged comparator; engine and comparator " +
      "paired on exactly the same records",
    status: "dry-run definitions; owner methodology approval " +
      "required before any real use (B19 draft unapproved)",
  };
}
function limits() {
  return [
    "Synthetic plumbing only: real resolved N=0, rating 3.8/5 " +
      "frozen; no number here is evidence of accuracy, " +
      "calibration, or a gate pass, and none moves the rating.",
    "Completeness is not accuracy: disposition, gateCountable " +
      "and comparatorDefault050 are caller-attested; executed-" +
      "check truth (B27), comparator provenance (B36/B37) and " +
      "the declared locked set (B40) must be established " +
      "separately before any real gate claim.",
    "Same-model work is IMPLEMENTED-UNVERIFIED; independent " +
      "reproduction from sealed records (B19 G5) has not happened.",
  ];
}

function validateRecord(r, errors) {
  if (!isPlainObject(r)) {
    errors.push("record is not an object");
    return null;
  }
  const tag = typeof r.idHash === "string" && ID_HASH_RE.test(r.idHash)
    ? r.idHash : "(bad idHash)";
  for (const k of Object.keys(r))
    if (!RECORD_FIELDS.includes(k))
      errors.push(tag + ": unknown field " + k);
  if (typeof r.idHash !== "string" || !ID_HASH_RE.test(r.idHash))
    errors.push(tag + ": idHash must be 12 lowercase hex chars");
  if (!DISPOSITIONS.includes(r.disposition))
    errors.push(tag + ": disposition must be scored, void or tie");
  if (typeof r.gateCountable !== "boolean")
    errors.push(tag + ": gateCountable must be an explicit boolean");
  if (r.comparatorDefault050 !== undefined &&
      typeof r.comparatorDefault050 !== "boolean")
    errors.push(tag + ": comparatorDefault050 must be a boolean");
  const flagged = r.comparatorDefault050 === true;
  const hasComparator = r.comparatorP !== undefined &&
    r.comparatorP !== null;
  if (hasComparator && !inOpenUnit(r.comparatorP))
    errors.push(tag + ": comparatorP must be finite and in (0,1) " +
      "exclusive when present");
  if (flagged && hasComparator && r.comparatorP !== 0.5)
    errors.push(tag + ": comparatorDefault050 flag with " +
      "comparatorP !== 0.50 is inconsistent");
  const hasP = r.p !== undefined && r.p !== null;
  if (r.disposition === "scored") {
    if (r.outcome !== 0 && r.outcome !== 1)
      errors.push(tag + ": scored outcome must be exactly 0 or 1");
    if (!hasP || !inOpenUnit(r.p))
      errors.push(tag + ": scored p must be finite and in (0,1) " +
        "exclusive");
    else if (r.gateCountable === true &&
        (r.p < GATE_P_MIN || r.p > GATE_P_MAX))
      errors.push(tag + ": gate-countable p outside locked " +
        "grading range [0.02,0.98] refused (outside B19 buckets)");
  } else if (r.disposition === "void" || r.disposition === "tie") {
    if (r.outcome !== undefined && r.outcome !== null)
      errors.push(tag + ": " + r.disposition + " record carrying " +
        "an outcome refused (void/tie is accounted, never scored)");
    if (r.gateCountable === true)
      errors.push(tag + ": " + r.disposition + " record counted " +
        "in gate N refused (void/tie never counts toward N)");
    if (hasP && !inOpenUnit(r.p))
      errors.push(tag + ": p must be finite and in (0,1) " +
        "exclusive when present");
  }
  return tag;
}

function scoreDryRun(input) {
  const errors = [];
  if (!isPlainObject(input)) return refused(["input is not an object"]);
  for (const k of Object.keys(input))
    if (!INPUT_FIELDS.includes(k)) errors.push("unknown field " + k);
  if (!isCount(input.totalLocked))
    errors.push("totalLocked must be declared as a non-negative " +
      "integer (selective exclusion refused)");
  if (!isCount(input.unresolvedCount))
    errors.push("unresolvedCount must be declared as a " +
      "non-negative integer (selective exclusion refused)");
  if (!Array.isArray(input.records))
    errors.push("records must be an array");
  if (errors.length) return refused(errors);

  const records = input.records;
  if (input.totalLocked !== records.length + input.unresolvedCount)
    errors.push("partition does not reconcile: totalLocked " +
      input.totalLocked + " !== records " + records.length +
      " + unresolved " + input.unresolvedCount +
      " (selective exclusion refused)");
  const seen = new Set();
  for (const r of records) {
    validateRecord(r, errors);
    if (isPlainObject(r) && typeof r.idHash === "string") {
      if (seen.has(r.idHash))
        errors.push(r.idHash + ": duplicate idHash refused");
      seen.add(r.idHash);
    }
  }
  if (errors.length) return refused(errors);

  /* Sorted copies: summation order is idHash order, so the report
   * is invariant under input permutation. Inputs never mutated. */
  const scored = records.filter(r => r.disposition === "scored")
    .slice().sort(byIdHash);
  const gateScored = scored.filter(r => r.gateCountable);
  const comparatorRows = gateScored.filter(r =>
    r.comparatorDefault050 !== true &&
    r.comparatorP !== undefined && r.comparatorP !== null);
  const missingGate = gateScored.filter(r =>
    r.comparatorDefault050 !== true &&
    (r.comparatorP === undefined || r.comparatorP === null)).length;
  const flaggedGate = gateScored.filter(r =>
    r.comparatorDefault050 === true).length;
  const counts = {
    totalLocked: input.totalLocked,
    unresolved: input.unresolvedCount,
    records: records.length,
    scored: scored.length,
    void: records.filter(r => r.disposition === "void").length,
    tie: records.filter(r => r.disposition === "tie").length,
    voidTie: 0,
    gateCountableScored: gateScored.length,
    nonGateScored: scored.length - gateScored.length,
    calibrationN: gateScored.length,
    comparatorGateN: comparatorRows.length,
    comparatorExcludedFromGate: missingGate + flaggedGate,
    comparatorMissingGate: missingGate,
    comparatorFlaggedGate: flaggedGate,
    comparatorExcludedAllScored: scored.filter(r =>
      r.comparatorDefault050 === true ||
      r.comparatorP === undefined || r.comparatorP === null).length,
  };
  counts.voidTie = counts.void + counts.tie;
  try {
    assertPartitionArithmetic(counts);
  } catch (e) {
    return refused([e.message]);
  }

  const engineAllScored = metrics(scored, r => r.p);
  const pairedEngine = metrics(comparatorRows, r => r.p);
  const pairedComparator = metrics(comparatorRows, r => r.comparatorP);
  const beatsOnBrier = comparatorRows.length
    ? pairedEngine.brier < pairedComparator.brier : null;
  const beatsOnLogLoss = comparatorRows.length
    ? pairedEngine.logLoss < pairedComparator.logLoss : null;

  const gateBlockReasons = [];
  if (!scored.length)
    gateBlockReasons.push("no scored records (N=0): unscored, " +
      "never 0.0 Brier/log-loss/ECE");
  if (scored.length && !gateScored.length)
    gateBlockReasons.push("no gate-countable scored records: " +
      "calibration and comparator gate are unscored");
  if (counts.unresolved > 0)
    gateBlockReasons.push(counts.unresolved + " unresolved locked " +
      "record(s) declared: gate claim blocked until every due " +
      "record is accounted (B19 G6/B27)");
  if (counts.comparatorExcludedFromGate > 0)
    gateBlockReasons.push(counts.comparatorExcludedFromGate +
      " gate-countable scored record(s) excluded from the " +
      "comparator gate (" + missingGate + " missing comparator, " +
      flaggedGate + " default-0.50-flagged): paired subset is " +
      "descriptive only, no full-set comparator claim");
  if (gateScored.length && !comparatorRows.length)
    gateBlockReasons.push("comparator gate N=0: no paired " +
      "comparator comparison exists");

  const warnings = [];
  if (counts.nonGateScored > 0)
    warnings.push(counts.nonGateScored + " scored record(s) " +
      "marked non-gate-countable are in engineAllScored only; " +
      "that classification is caller-attested and must match " +
      "B33/B37/B40 accounting before any real claim");
  if (counts.voidTie > 0)
    warnings.push(counts.voidTie + " void/tie record(s) " +
      "accounted, excluded from every N; disposition is " +
      "caller-attested and requires B27 rule-citation validation");

  return {
    ok: true, version: VERSION,
    status: scored.length ? "scored" : "unscored",
    errors: [], warnings,
    gateClaimBlocked: gateBlockReasons.length > 0,
    gateBlockReasons,
    counts,
    engineAllScored,
    comparatorGate: {
      n: comparatorRows.length,
      engine: pairedEngine,
      comparator: pairedComparator,
      beatsOnBrier, beatsOnLogLoss,
      beatsBoth: comparatorRows.length
        ? beatsOnBrier && beatsOnLogLoss : null,
      excluded: { missing: missingGate,
        flaggedDefault050: flaggedGate,
        total: counts.comparatorExcludedFromGate },
      note: "engine and comparator paired on exactly the same " +
        comparatorRows.length + " record(s)",
    },
    calibration: calibration(gateScored),
    thresholds: {
      note: "count arithmetic only; meeting a count is not a " +
        "gate pass (beats-comparator, unresolved, replication, " +
        "labelling and owner approval are separate)",
      gate20: { target: 20, comparatorGateN: comparatorRows.length,
        countMet: comparatorRows.length >= 20 },
      gate50: { target: 50, comparatorGateN: comparatorRows.length,
        countMet: comparatorRows.length >= 50 },
    },
    methodology: methodology(),
    limits: limits(),
  };
}

module.exports = {
  VERSION, EPSILON, GATE_P_MIN, GATE_P_MAX, BUCKETS,
  PROPOSED_ECE_BAR, PROPOSED_BUCKET_MISS_BAR, PROPOSED_BUCKET_MIN_N,
  scoreDryRun, assertPartitionArithmetic,
};

/* CLI (offline; reads only the named file, prints JSON):
 *   node tools/calibration-scoring-dry-run.js score <input.json>
 *   input: {totalLocked, unresolvedCount, records}
 * Exit 0 only for a valid report whose gate claim is not blocked;
 * 1 for refused / blocked / unscored (report still printed);
 * 2 on usage/read/parse errors. Inputs are operator records:
 * synthetic or workspace-only, never committed. */
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== "score") {
    console.error("usage: node " +
      "tools/calibration-scoring-dry-run.js score <input.json>");
    process.exit(2);
  }
  let input;
  try {
    input = JSON.parse(fs.readFileSync(args[1], "utf8"));
  } catch (e) {
    console.error("cannot read/parse input: " + e.message);
    process.exit(2);
  }
  const out = scoreDryRun(input);
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  process.exit(out.ok && !out.gateClaimBlocked ? 0 : 1);
}
