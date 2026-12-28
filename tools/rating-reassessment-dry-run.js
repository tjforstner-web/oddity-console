"use strict";
/* ApexVoidX B67: synthetic rating-reassessment dry-run combiner.
 *
 * Why: B65 rehearsed combining five sealed summaries into a
 * Gate B verdict; B66 did Gate A. The rating step itself —
 * evidence summaries combined into a supported rating — had
 * never been rehearsed. That is where a compensatory average,
 * a weakened bar, a selectively excluded partition, synthetic
 * or operator-coded evidence counted as real, or counts alone
 * treated as a pass would manufacture a rating. This combiner
 * is fail-closed and NON-COMPENSATORY, and reports the
 * supported rating as min(evidence): if the evidence supports
 * only 3.8, it says 3.8.
 *
 * 4.0 legs (either path, each path internally all-or-nothing;
 * the OR is the definition of the 4.0 routes, not compensation
 * between legs):
 *   Path A: completed pre-registered cohort beating fixed AND
 *     sham under pre-registered bars, multiplicity-corrected.
 *   Path B: >=20 eligible resolved predictions, Brier better
 *     than comparator/base-rate on identical records.
 * 4.5 additional legs per the B19 DRAFT (G2-G7): replication
 * cohort, >=50 resolved with Brier+log-loss+calibration,
 * kappa>=0.60, independent reproduction, anchored integrity,
 * no critical defects + physical UAT. B19 criteria are
 * PROPOSED, NOT OWNER-APPROVED, so a 4.5 verdict here can
 * never exceed SYNTHETIC/proposed; claiming owner approval
 * inside a synthetic record is refused (unverifiable here).
 *
 * Real state, unchanged (counts only — no cohort/queue claim
 * content opened): cohort 51/60 included, 3 excluded, queue
 * 60, predictions 74=64+5+4+1, resolved N=0, independent
 * labellers unsecured, anchoring undecided (A7), physical UAT
 * not done, rating 3.8/5 FROZEN. realStateRecord() encodes
 * exactly those counts and must evaluate supported tier 3.8
 * with every leg named blocked.
 *
 * Honesty pins: best verdict SYNTHETIC-ONLY; verified,
 * gatePass and ratingChange pinned false; actual rating
 * pinned 3.8/5 whatever the synthetic tier. Synthetic, mixed
 * or operator-coded evidence is never countable. Weakened
 * bars refused even resealed/re-anchored. Same-model work is
 * IMPLEMENTED-UNVERIFIED. Nothing publishes/deploys/pushes,
 * contacts labellers, or spends. */

const hal = require("../site/assets/human-audit-labelling.js");
const ce = require("../site/assets/competitive-engine.js");

const VERSION = "rating-reassessment-dry-run-v1-2026-12-28";
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B67): leg summaries are generated " +
  "in-code (real-state summary carries counts only). This " +
  "validates rating-reassessment combination only — it is " +
  "not VERIFIED, not a gate pass and not a rating change " +
  "(rating 3.8/5 frozen). B19 4.5 criteria are proposed, " +
  "not owner-approved. Real state unchanged: cohort 51/60, " +
  "resolved N=0, labellers unsecured, anchoring undecided.";
const LEGS = ["cohortArm", "prediction20", "replicationCohort",
  "prediction50", "kappaLabeller", "independence",
  "productGate", "anchoring"];
const LEGS_45 = ["replicationCohort", "prediction50",
  "kappaLabeller", "independence", "productGate", "anchoring"];
/* Bar limits: stricter allowed, weaker refused even resealed
 * and re-anchored. min = floor, max = ceiling. */
const BAR_LIMITS = Object.freeze({
  cohortMin: { min: 48 }, armMarginMin: { min: 3 },
  resolved20Min: { min: 20 }, replicationMin: { min: 48 },
  resolved50Min: { min: 50 }, kappaFloor: { min: 0.60 },
  brierMarginMin: { min: 0 }, logLossMarginMin: { min: 0 },
  eceMax: { max: 0.10 }, bucketMissMax: { max: 0.25 },
});
const DEFAULT_BARS = Object.freeze({
  cohortMin: 48, armMarginMin: 3, resolved20Min: 20,
  replicationMin: 48, resolved50Min: 50, kappaFloor: 0.60,
  brierMarginMin: 0, logLossMarginMin: 0, eceMax: 0.10,
  bucketMissMax: 0.25,
});
const CONTENT_FIELDS = ["claim", "claims", "proposition",
  "passage", "passages", "text", "rationale", "evidence",
  "url", "queue", "cohortCases", "armOutputs", "grade",
  "grades", "score", "scores", "gold", "outcome", "name"];
const HONESTY_CLAIMS = ["verified", "independenceProven",
  "labellersSecured", "gatePass", "ratingChange"];
/* Only sealed-counts summaries are countable, and only inside
 * this synthetic rehearsal. Synthetic / mixed / operator-coded
 * / counts-only evidence never counts toward any tier. */
const EVIDENCE_KINDS = ["sealed-counts", "synthetic", "mixed",
  "operator-coded", "counts-only"];
const COMPARATOR_KINDS = ["locked-comparator", "base-rate"];
const REVIEWER_KINDS = ["synthetic-external-human",
  "same-model-agent", "synthetic-persona", "none"];
const ANCHOR_METHODS = ["synthetic-external-anchor", "none"];
/* No 4.2 tier exists here: no criteria define it, so the
 * combiner never outputs it and claiming it is refused. */
const TIERS = ["3.8", "4.0-synthetic", "4.5-proposed-synthetic"];

function fail(msg) { throw new Error(msg); }
function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function hashOf(tag, value) {
  return ce.sha256Hex(VERSION + ":" + tag + ":" + hal.canonical(value));
}
function isHash(v) {
  return typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
}
function round4(x) { return x === null ? null : Number(x.toFixed(4)); }
function allowlist(obj, allowed, what) {
  if (!plainObject(obj)) fail(what + " must be an object");
  for (const k of Object.keys(obj)) {
    if (CONTENT_FIELDS.indexOf(k) >= 0)
      fail("refused content-bearing field '" + k + "' in " + what +
        ": rating inputs carry sealed counts/hashes only, " +
        "never claim, passage, rationale or grade material");
    if (HONESTY_CLAIMS.indexOf(k) >= 0 && obj[k] === true)
      fail("refused honesty claim '" + k + ": true' in " + what +
        ": a synthetic dry run is never verified, a gate pass " +
        "or a rating change");
    if (allowed.indexOf(k) < 0)
      fail("refused unknown field '" + k + "' in " + what +
        ": allowlist is " + allowed.join(", "));
  }
  for (const k of allowed)
    if (!(k in obj)) fail(what + " missing required field: " + k);
}
function countOrNull(v, what) {
  if (v !== null && (!Number.isInteger(v) || v < 0))
    fail(what + " must be a non-negative integer count or null");
  return v;
}
function numOrNull(v, what, lo, hi) {
  if (v !== null && (typeof v !== "number" || !isFinite(v) ||
      v < lo || v > hi))
    fail(what + " must be a number in [" + lo + "," + hi +
      "] or null");
  return v;
}
function hashOrNull(v, what) {
  if (v !== null && !isHash(v))
    fail(what + " must be sha256 hex or null");
  return v;
}
function boolOrNull(v, what) {
  if (v !== null && typeof v !== "boolean")
    fail(what + " must be boolean or null");
  return v;
}
function kindCheck(leg, what) {
  if (EVIDENCE_KINDS.indexOf(leg.evidenceKind) < 0)
    fail(what + ".evidenceKind must be " + EVIDENCE_KINDS.join("|"));
  return leg.evidenceKind === "sealed-counts" ? null
    : "evidenceKind '" + leg.evidenceKind + "' is never " +
      "countable toward a rating (synthetic/mixed/" +
      "operator-coded/counts-only evidence proves mechanism " +
      "at most, never performance)";
}

/* ---- Sealing / anchoring ---- */
function sealLeg(leg) {
  if (leg === null) return null;
  const l = clone(leg);
  delete l.legHash;
  l.legHash = hashOf("leg", l);
  return l;
}
/* Anchor binds bars + the seven evidence legs' hashes; a
 * consistent rewrite replacing the anchor too is undetectable
 * inside one record — real external anchoring (A7, owner
 * decision) exists to prevent exactly that. */
function anchorFor(bars, legs) {
  return hashOf("anchor", { bars,
    legHashes: LEGS.slice(0, 7).map(k =>
      legs[k] ? legs[k].legHash : null) });
}
function resealAll(record) {
  for (const k of LEGS)
    if (record.legs[k]) record.legs[k] = sealLeg(record.legs[k]);
  if (record.legs.anchoring &&
      record.legs.anchoring.anchorHash !== null) {
    record.legs.anchoring.anchorHash =
      anchorFor(record.bars, record.legs);
    record.legs.anchoring = sealLeg(record.legs.anchoring);
  }
  return record;
}
function multiplicityAdjustment(candidatesTested, priorAttempts) {
  return Math.floor(Math.log2(candidatesTested)) + priorAttempts;
}

/* ---- Synthetic builders ---- */
function syntheticHash(tag) { return hashOf("synthetic", tag); }
/* Hand-verified full fixture:
 * Path A cohort 63=60+3; learning 48, fixed 39, sham 36 ->
 * margins 9 and 12; multiplicity floor(log2 4)+1=3; required
 * 3+3=6. Path B resolved 24>=20; Brier 0.1700 vs 0.1780,
 * diff 0.0080>0, identical record-set hashes.
 * Replication 63=60+3, overlap 0; learning 47, fixed 38,
 * sham 35 -> margins 9 and 12; multiplicity floor(log2 4)+0=2;
 * required 3+2=5. Prediction50 partition 74=64+5+4+1;
 * resolved 52>=50; Brier diff 0.0080, log-loss 0.5130 vs
 * 0.5363 diff 0.0233; ECE 0.06<=0.10; bucket miss 0.18<=0.25;
 * 5 buckets reported; unresolved-due 0.
 * Kappa 54+6=60, 0.6806>=0.60. Independence 5/5, 0
 * discrepancies. Product 0 critical defects, physical UAT
 * done, limitations disclosed. Anchoring 8/8 before results.
 * => tier 4.5-proposed-synthetic; actual rating stays 3.8. */
function buildRecord(spec) {
  spec = spec || {};
  const bars = Object.assign({}, DEFAULT_BARS, spec.bars || {});
  const caseSetHash = syntheticHash("case-set");
  const recordSetHash = syntheticHash("prediction-record-set");
  const legs = {
    cohortArm: {
      evidenceKind: "sealed-counts", preregistered: true,
      declaredCases: 63, includedCases: 60, excludedCases: 3,
      learningCorrect: 48, fixedCorrect: 39, shamCorrect: 36,
      candidatesTested: 4, priorAttempts: 1, attemptIndex: 2,
      declaredAttempts: 2, caseSetHash,
      evidenceHash: syntheticHash("cohort-arm-evidence"),
      claimedMarginVsFixed: 9, claimedMarginVsSham: 12,
    },
    prediction20: {
      evidenceKind: "sealed-counts",
      comparatorKind: "locked-comparator",
      partitionTotal: 74, documented: 64, flagged: 5,
      refusedSeeds: 4, sourceIneligible: 1, resolvedN: 24,
      eligibleResolvedN: 24, brier: 0.17, comparatorBrier: 0.178,
      recordSetHash, comparatorRecordSetHash: recordSetHash,
      evidenceHash: syntheticHash("prediction20-evidence"),
    },
    replicationCohort: {
      evidenceKind: "sealed-counts", preregistered: true,
      declaredCases: 63, includedCases: 60, excludedCases: 3,
      overlapWithFirstCohort: 0,
      learningCorrect: 47, fixedCorrect: 38, shamCorrect: 35,
      candidatesTested: 4, priorAttempts: 0, attemptIndex: 1,
      declaredAttempts: 1,
      caseSetHash: syntheticHash("replication-case-set"),
      evidenceHash: syntheticHash("replication-evidence"),
    },
    prediction50: {
      evidenceKind: "sealed-counts",
      partitionTotal: 74, documented: 64, flagged: 5,
      refusedSeeds: 4, sourceIneligible: 1, resolvedN: 52,
      unresolvedDue: 0, brier: 0.17, comparatorBrier: 0.178,
      logLoss: 0.513, comparatorLogLoss: 0.5363,
      calibrationBucketsReported: 5, ece: 0.06,
      maxBucketMiss: 0.18,
      recordSetHash, comparatorRecordSetHash: recordSetHash,
      evidenceHash: syntheticHash("prediction50-evidence"),
    },
    kappaLabeller: {
      evidenceKind: "sealed-counts",
      cases: 60, kappaPairs: 54, abstentionPairs: 6, agree: 43,
      kappa: 0.6806, labellerCount: 2,
      adjudicatorDistinct: true, rolesDistinct: true,
      caseSetHash: syntheticHash("replication-case-set"),
      evidenceHash: syntheticHash("kappa-evidence"),
      claimedKappa: 0.6806,
    },
    independence: {
      evidenceKind: "sealed-counts",
      reviewerKind: "synthetic-external-human",
      stepsCompleted: 5, stepsRequired: 5, discrepancies: 0,
      evidenceHash: syntheticHash("independence-evidence"),
    },
    productGate: {
      evidenceKind: "sealed-counts",
      criticalDefectCount: 0, physicalUatDone: true,
      limitationsDisclosed: true,
      evidenceHash: syntheticHash("product-evidence"),
    },
    anchoring: {
      evidenceKind: "sealed-counts",
      anchorMethod: "synthetic-external-anchor",
      anchoredLegCount: 8, requiredLegCount: 8,
      anchoredBeforeResults: true, anchorHash: null,
      evidenceHash: syntheticHash("anchoring-evidence"),
    },
  };
  for (const k of LEGS) {
    if (spec.legs && k in spec.legs) {
      if (spec.legs[k] === null) legs[k] = null;
      else Object.assign(legs[k], spec.legs[k]);
    }
    if (legs[k]) legs[k] = sealLeg(legs[k]);
  }
  if (legs.anchoring && legs.anchoring.anchorHash === null) {
    legs.anchoring.anchorHash = anchorFor(bars, legs);
    legs.anchoring = sealLeg(legs.anchoring);
  }
  return {
    kind: "apexvoidx-rating-reassessment", version: VERSION,
    synthetic: true,
    b19CriteriaStatus: "proposed-not-owner-approved",
    bars, legs,
    claimedTier: spec.claimedTier || null,
    asOf: "2027-07-01T12:00:00Z",
  };
}
/* Real state, counts only: every leg blocked, named; tier 3.8.
 * No content, no invented metrics. */
function realStateRecord() {
  const counts = { evidenceKind: "counts-only" };
  return buildRecord({
    claimedTier: "3.8",
    legs: {
      cohortArm: Object.assign({}, counts, {
        preregistered: null, declaredCases: 54,
        includedCases: 51, excludedCases: 3,
        learningCorrect: null, fixedCorrect: null,
        shamCorrect: null, candidatesTested: null,
        priorAttempts: null, attemptIndex: null,
        declaredAttempts: null, caseSetHash: null,
        evidenceHash: null, claimedMarginVsFixed: null,
        claimedMarginVsSham: null }),
      prediction20: Object.assign({}, counts, {
        resolvedN: 0, eligibleResolvedN: 0, brier: null,
        comparatorBrier: null, recordSetHash: null,
        comparatorRecordSetHash: null, evidenceHash: null }),
      replicationCohort: Object.assign({}, counts, {
        preregistered: null, declaredCases: null,
        includedCases: 0, excludedCases: null,
        overlapWithFirstCohort: null, learningCorrect: null,
        fixedCorrect: null, shamCorrect: null,
        candidatesTested: null, priorAttempts: null,
        attemptIndex: null, declaredAttempts: null,
        caseSetHash: null, evidenceHash: null }),
      prediction50: Object.assign({}, counts, {
        resolvedN: 0, unresolvedDue: null, brier: null,
        comparatorBrier: null, logLoss: null,
        comparatorLogLoss: null,
        calibrationBucketsReported: null, ece: null,
        maxBucketMiss: null, recordSetHash: null,
        comparatorRecordSetHash: null, evidenceHash: null }),
      kappaLabeller: Object.assign({}, counts, {
        cases: 51, kappaPairs: null, abstentionPairs: null,
        agree: null, kappa: null, labellerCount: 0,
        adjudicatorDistinct: null, rolesDistinct: null,
        caseSetHash: null, evidenceHash: null,
        claimedKappa: null }),
      independence: Object.assign({}, counts, {
        reviewerKind: "none", stepsCompleted: 0,
        stepsRequired: 5, discrepancies: null,
        evidenceHash: null }),
      productGate: Object.assign({}, counts, {
        criticalDefectCount: null, physicalUatDone: false,
        limitationsDisclosed: null, evidenceHash: null }),
      anchoring: Object.assign({}, counts, {
        anchorMethod: "none", anchoredLegCount: 0,
        requiredLegCount: 8, anchoredBeforeResults: null,
        anchorHash: null, evidenceHash: null }),
    },
  });
}

/* ---- Leg evaluators: PASS-SYNTHETIC | FAIL | BLOCKED ---- */
function legResult(status, reasons, metrics) {
  return { status, reasons, metrics: metrics || {} };
}
function missingFields(leg, fields) {
  return fields.filter(f => leg[f] === null);
}
function evalCohortLike(leg, bars, what, minBar, extra) {
  const fields = ["evidenceKind", "preregistered",
    "declaredCases", "includedCases", "excludedCases",
    "learningCorrect", "fixedCorrect", "shamCorrect",
    "candidatesTested", "priorAttempts", "attemptIndex",
    "declaredAttempts", "caseSetHash", "evidenceHash"]
    .concat(extra || []);
  allowlist(leg, fields.concat(["legHash"]), what + " leg");
  boolOrNull(leg.preregistered, what + ".preregistered");
  for (const f of ["declaredCases", "includedCases",
      "excludedCases", "learningCorrect", "fixedCorrect",
      "shamCorrect", "candidatesTested", "priorAttempts",
      "attemptIndex", "declaredAttempts"])
    countOrNull(leg[f], what + "." + f);
  hashOrNull(leg.caseSetHash, what + ".caseSetHash");
  hashOrNull(leg.evidenceHash, what + ".evidenceHash");
  const reasons = [], metrics = {};
  const kind = kindCheck(leg, what);
  if (leg.declaredCases !== null && leg.includedCases !== null &&
      leg.excludedCases !== null &&
      leg.declaredCases !== leg.includedCases + leg.excludedCases)
    reasons.push("partition does not reconcile: declared " +
      leg.declaredCases + " != included " + leg.includedCases +
      " + excluded " + leg.excludedCases +
      " (selective exclusion)");
  const missing = missingFields(leg, ["preregistered",
    "includedCases", "learningCorrect", "fixedCorrect",
    "shamCorrect", "candidatesTested", "priorAttempts",
    "attemptIndex", "declaredAttempts", "caseSetHash",
    "evidenceHash"]);
  if (kind || missing.length)
    return legResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(kind ? [kind] : [])
        .concat(missing.length ? ["counts alone never pass: " +
          "missing " + missing.join(", ")] : []), metrics);
  if (leg.candidatesTested < 1)
    fail(what + ".candidatesTested must be >= 1");
  if (leg.preregistered !== true)
    reasons.push("cohort not pre-registered: bars/metric fixed " +
      "after results cannot support a rating");
  for (const f of ["learningCorrect", "fixedCorrect",
      "shamCorrect"])
    if (leg[f] > leg.includedCases)
      reasons.push(f + " exceeds includedCases");
  const adj = multiplicityAdjustment(leg.candidatesTested,
    leg.priorAttempts);
  const required = bars.armMarginMin + adj;
  metrics.marginVsFixed = leg.learningCorrect - leg.fixedCorrect;
  metrics.marginVsSham = leg.learningCorrect - leg.shamCorrect;
  metrics.multiplicityAdjustment = adj;
  metrics.requiredMargin = required;
  metrics.includedCases = leg.includedCases;
  if (leg.attemptIndex !== leg.priorAttempts + 1 ||
      leg.declaredAttempts !== leg.priorAttempts + 1)
    reasons.push("attempts not accounted: attemptIndex and " +
      "declaredAttempts must equal priorAttempts + 1");
  if (leg.includedCases < bars[minBar])
    return legResult("BLOCKED", reasons.concat([
      "includedCases " + leg.includedCases + " below " + minBar +
      " " + bars[minBar] + " (cohort incomplete)"]), metrics);
  if (metrics.marginVsFixed < required)
    reasons.push("margin vs fixed " + metrics.marginVsFixed +
      " below required " + required + " (armMarginMin " +
      bars.armMarginMin + " + multiplicity " + adj + ")");
  if (metrics.marginVsSham < required)
    reasons.push("margin vs sham " + metrics.marginVsSham +
      " below required " + required + " (beating fixed but " +
      "not sham, or vice versa, never passes)");
  return { status: reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics };
}
function evalCohortArm(leg, bars) {
  countOrNull(leg.claimedMarginVsFixed,
    "cohortArm.claimedMarginVsFixed");
  countOrNull(leg.claimedMarginVsSham,
    "cohortArm.claimedMarginVsSham");
  const r = evalCohortLike(leg, bars, "cohortArm", "cohortMin",
    ["claimedMarginVsFixed", "claimedMarginVsSham"]);
  const discrepancies = [];
  if (r.metrics.marginVsFixed !== undefined) {
    if (leg.claimedMarginVsFixed !== null &&
        leg.claimedMarginVsFixed !== r.metrics.marginVsFixed)
      discrepancies.push({ metric: "marginVsFixed",
        claimed: leg.claimedMarginVsFixed,
        recomputed: r.metrics.marginVsFixed });
    if (leg.claimedMarginVsSham !== null &&
        leg.claimedMarginVsSham !== r.metrics.marginVsSham)
      discrepancies.push({ metric: "marginVsSham",
        claimed: leg.claimedMarginVsSham,
        recomputed: r.metrics.marginVsSham });
  }
  r.metrics.discrepancies = discrepancies;
  if (discrepancies.length && r.status === "PASS-SYNTHETIC") {
    r.status = "FAIL";
    r.reasons.push("claimed margins disagree with recomputation");
  }
  return r;
}
function evalReplication(leg, bars) {
  countOrNull(leg.overlapWithFirstCohort,
    "replicationCohort.overlapWithFirstCohort");
  const r = evalCohortLike(leg, bars, "replicationCohort",
    "replicationMin", ["overlapWithFirstCohort"]);
  if (leg.overlapWithFirstCohort === null &&
      r.status === "PASS-SYNTHETIC") {
    r.status = "BLOCKED";
    r.reasons.push("counts alone never pass: missing " +
      "overlapWithFirstCohort (disjointness unproven)");
  } else if (leg.overlapWithFirstCohort > 0) {
    r.status = "FAIL";
    r.reasons.push("overlapWithFirstCohort " +
      leg.overlapWithFirstCohort + " > 0: replication must be " +
      "a genuinely second, disjoint draw (B19 G2 proposed)");
  }
  return r;
}
function partitionCheck(leg, what, reasons, metrics) {
  const parts = ["documented", "flagged", "refusedSeeds",
    "sourceIneligible"];
  if (leg.partitionTotal !== null &&
      parts.every(f => leg[f] !== null)) {
    const sum = parts.reduce((s, f) => s + leg[f], 0);
    metrics.partitionSum = sum;
    if (sum !== leg.partitionTotal)
      reasons.push("partition does not reconcile: " +
        parts.map(f => leg[f]).join("+") + "=" + sum +
        " != partitionTotal " + leg.partitionTotal +
        " (selective exclusion)");
  }
  if (leg.resolvedN !== null && leg.documented !== null &&
      leg.resolvedN > leg.documented)
    reasons.push("resolvedN exceeds documented predictions");
}
function evalPrediction20(leg, bars) {
  allowlist(leg, ["evidenceKind", "comparatorKind",
    "partitionTotal", "documented", "flagged", "refusedSeeds",
    "sourceIneligible", "resolvedN", "eligibleResolvedN",
    "brier", "comparatorBrier", "recordSetHash",
    "comparatorRecordSetHash", "evidenceHash", "legHash"],
    "prediction20 leg");
  if (COMPARATOR_KINDS.indexOf(leg.comparatorKind) < 0)
    fail("prediction20.comparatorKind must be " +
      COMPARATOR_KINDS.join("|"));
  for (const f of ["partitionTotal", "documented", "flagged",
      "refusedSeeds", "sourceIneligible", "resolvedN",
      "eligibleResolvedN"])
    countOrNull(leg[f], "prediction20." + f);
  numOrNull(leg.brier, "prediction20.brier", 0, 1);
  numOrNull(leg.comparatorBrier, "prediction20.comparatorBrier",
    0, 1);
  for (const f of ["recordSetHash", "comparatorRecordSetHash",
      "evidenceHash"])
    hashOrNull(leg[f], "prediction20." + f);
  const reasons = [], metrics = {
    resolvedN: leg.resolvedN,
    eligibleResolvedN: leg.eligibleResolvedN,
    comparatorKind: leg.comparatorKind };
  partitionCheck(leg, "prediction20", reasons, metrics);
  if (leg.eligibleResolvedN !== null && leg.resolvedN !== null &&
      leg.eligibleResolvedN > leg.resolvedN)
    reasons.push("eligibleResolvedN exceeds resolvedN");
  const kind = kindCheck(leg, "prediction20");
  const missing = missingFields(leg, ["partitionTotal",
    "documented", "flagged", "refusedSeeds", "sourceIneligible",
    "resolvedN", "eligibleResolvedN", "brier",
    "comparatorBrier", "recordSetHash",
    "comparatorRecordSetHash", "evidenceHash"]);
  if (leg.eligibleResolvedN !== null &&
      leg.eligibleResolvedN < bars.resolved20Min)
    return legResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(["eligible resolved N=" +
        leg.eligibleResolvedN + " below resolved20Min " +
        bars.resolved20Min + " (counts alone never pass)"]),
      metrics);
  if (kind || missing.length)
    return legResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(kind ? [kind] : [])
        .concat(missing.length ? ["counts alone never pass: " +
          "missing " + missing.join(", ")] : []), metrics);
  if (leg.recordSetHash !== leg.comparatorRecordSetHash)
    reasons.push("comparator scored on a different record set: " +
      "Brier comparison must be on identical records");
  metrics.brierDiff = round4(leg.comparatorBrier - leg.brier);
  if (!(metrics.brierDiff > bars.brierMarginMin))
    reasons.push("Brier diff " + metrics.brierDiff +
      " does not beat " + leg.comparatorKind + " by > " +
      bars.brierMarginMin + " (tie or comparator win never " +
      "passes)");
  return legResult(reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics);
}
function evalPrediction50(leg, bars) {
  allowlist(leg, ["evidenceKind", "partitionTotal",
    "documented", "flagged", "refusedSeeds", "sourceIneligible",
    "resolvedN", "unresolvedDue", "brier", "comparatorBrier",
    "logLoss", "comparatorLogLoss",
    "calibrationBucketsReported", "ece", "maxBucketMiss",
    "recordSetHash", "comparatorRecordSetHash", "evidenceHash",
    "legHash"], "prediction50 leg");
  for (const f of ["partitionTotal", "documented", "flagged",
      "refusedSeeds", "sourceIneligible", "resolvedN",
      "unresolvedDue", "calibrationBucketsReported"])
    countOrNull(leg[f], "prediction50." + f);
  for (const f of ["brier", "comparatorBrier", "ece",
      "maxBucketMiss"])
    numOrNull(leg[f], "prediction50." + f, 0, 1);
  for (const f of ["logLoss", "comparatorLogLoss"])
    numOrNull(leg[f], "prediction50." + f, 0, 20);
  for (const f of ["recordSetHash", "comparatorRecordSetHash",
      "evidenceHash"])
    hashOrNull(leg[f], "prediction50." + f);
  const reasons = [], metrics = { resolvedN: leg.resolvedN,
    unresolvedDue: leg.unresolvedDue, ece: leg.ece,
    maxBucketMiss: leg.maxBucketMiss };
  partitionCheck(leg, "prediction50", reasons, metrics);
  const kind = kindCheck(leg, "prediction50");
  const missing = missingFields(leg, ["partitionTotal",
    "documented", "flagged", "refusedSeeds", "sourceIneligible",
    "resolvedN", "unresolvedDue", "brier", "comparatorBrier",
    "logLoss", "comparatorLogLoss",
    "calibrationBucketsReported", "ece", "maxBucketMiss",
    "recordSetHash", "comparatorRecordSetHash", "evidenceHash"]);
  if (leg.resolvedN !== null && leg.resolvedN < bars.resolved50Min)
    return legResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(["resolved N=" + leg.resolvedN +
        " below resolved50Min " + bars.resolved50Min +
        " (B19 G3 proposed; counts alone never pass)"]), metrics);
  if (kind || missing.length)
    return legResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(kind ? [kind] : [])
        .concat(missing.length ? ["counts alone never pass: " +
          "missing " + missing.join(", ")] : []), metrics);
  if (leg.recordSetHash !== leg.comparatorRecordSetHash)
    reasons.push("comparator scored on a different record set");
  if (leg.unresolvedDue > 0)
    reasons.push("unresolvedDue " + leg.unresolvedDue +
      " > 0 blocks the gate (B19 G6 proposed integrity)");
  if (leg.calibrationBucketsReported < 5)
    reasons.push("calibrationBucketsReported " +
      leg.calibrationBucketsReported + " < 5 fixed buckets " +
      "(empty buckets shown as empty, never dropped)");
  metrics.brierDiff = round4(leg.comparatorBrier - leg.brier);
  metrics.logLossDiff = round4(
    leg.comparatorLogLoss - leg.logLoss);
  if (!(metrics.brierDiff > bars.brierMarginMin))
    reasons.push("Brier diff " + metrics.brierDiff +
      " does not beat comparator");
  if (!(metrics.logLossDiff > bars.logLossMarginMin))
    reasons.push("log-loss diff " + metrics.logLossDiff +
      " does not beat comparator");
  if (leg.ece > bars.eceMax)
    reasons.push("ECE " + leg.ece + " above eceMax " +
      bars.eceMax + " (B19 proposed)");
  if (leg.maxBucketMiss > bars.bucketMissMax)
    reasons.push("maxBucketMiss " + leg.maxBucketMiss +
      " above bucketMissMax " + bars.bucketMissMax +
      " (B19 proposed)");
  return legResult(reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics);
}
function evalKappa(leg, bars, replicationCaseSetHash) {
  allowlist(leg, ["evidenceKind", "cases", "kappaPairs",
    "abstentionPairs", "agree", "kappa", "labellerCount",
    "adjudicatorDistinct", "rolesDistinct", "caseSetHash",
    "evidenceHash", "claimedKappa", "legHash"],
    "kappaLabeller leg");
  for (const f of ["cases", "kappaPairs", "abstentionPairs",
      "agree", "labellerCount"])
    countOrNull(leg[f], "kappaLabeller." + f);
  numOrNull(leg.kappa, "kappaLabeller.kappa", -1, 1);
  numOrNull(leg.claimedKappa, "kappaLabeller.claimedKappa", -1, 1);
  boolOrNull(leg.adjudicatorDistinct,
    "kappaLabeller.adjudicatorDistinct");
  boolOrNull(leg.rolesDistinct, "kappaLabeller.rolesDistinct");
  hashOrNull(leg.caseSetHash, "kappaLabeller.caseSetHash");
  hashOrNull(leg.evidenceHash, "kappaLabeller.evidenceHash");
  const reasons = [], metrics = { kappa: leg.kappa,
    kappaFloor: bars.kappaFloor,
    labellerCount: leg.labellerCount };
  if (leg.cases !== null && leg.kappaPairs !== null &&
      leg.abstentionPairs !== null &&
      leg.kappaPairs + leg.abstentionPairs !== leg.cases)
    reasons.push("partition does not reconcile: kappaPairs + " +
      "abstentionPairs != cases (selective exclusion)");
  if (leg.labellerCount !== null && leg.labellerCount < 2)
    return legResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(["independent labellers unsecured: " +
        "labellerCount " + leg.labellerCount + " of 2 (owner " +
        "route/pay decision pending; nobody contacted)"]),
      metrics);
  const kind = kindCheck(leg, "kappaLabeller");
  const missing = missingFields(leg, ["cases", "kappaPairs",
    "abstentionPairs", "agree", "kappa", "adjudicatorDistinct",
    "rolesDistinct", "caseSetHash", "evidenceHash"]);
  if (kind || missing.length)
    return legResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(kind ? [kind] : [])
        .concat(missing.length ? ["counts alone never pass: " +
          "missing " + missing.join(", ")] : []), metrics);
  if (replicationCaseSetHash &&
      leg.caseSetHash !== replicationCaseSetHash)
    reasons.push("caseSetHash does not match replicationCohort " +
      "leg (kappa over a different case set)");
  if (leg.agree > leg.kappaPairs)
    reasons.push("agree exceeds kappaPairs");
  const discrepancies = [];
  if (leg.claimedKappa !== null &&
      round4(leg.claimedKappa) !== round4(leg.kappa))
    discrepancies.push({ metric: "kappa",
      claimed: leg.claimedKappa, recomputed: leg.kappa });
  metrics.discrepancies = discrepancies;
  if (discrepancies.length)
    reasons.push("claimed kappa disagrees with sealed kappa");
  if (leg.adjudicatorDistinct !== true)
    reasons.push("adjudicator not distinct from labellers");
  if (leg.rolesDistinct !== true)
    reasons.push("labeller/adjudicator/intake/scorer/tuner/" +
      "owner roles not pairwise distinct");
  if (leg.kappa < bars.kappaFloor)
    reasons.push("kappa " + leg.kappa + " below kappaFloor " +
      bars.kappaFloor + " (B19 G4 proposed)");
  return legResult(reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics);
}
function evalIndependence(leg) {
  allowlist(leg, ["evidenceKind", "reviewerKind",
    "stepsCompleted", "stepsRequired", "discrepancies",
    "evidenceHash", "legHash"], "independence leg");
  if (REVIEWER_KINDS.indexOf(leg.reviewerKind) < 0)
    fail("independence.reviewerKind must be " +
      REVIEWER_KINDS.join("|"));
  for (const f of ["stepsCompleted", "stepsRequired",
      "discrepancies"])
    countOrNull(leg[f], "independence." + f);
  hashOrNull(leg.evidenceHash, "independence.evidenceHash");
  const metrics = { reviewerKind: leg.reviewerKind,
    stepsCompleted: leg.stepsCompleted,
    stepsRequired: leg.stepsRequired,
    discrepancyCount: leg.discrepancies };
  if (leg.reviewerKind === "none")
    return legResult("BLOCKED", ["no independent reproduction " +
      "reviewer secured (nobody contacted)"], metrics);
  if (leg.reviewerKind === "same-model-agent" ||
      leg.reviewerKind === "synthetic-persona")
    return legResult("BLOCKED", ["reviewerKind " +
      leg.reviewerKind + " is not independent: same-model " +
      "agreement is not corroboration"], metrics);
  const kind = kindCheck(leg, "independence");
  const missing = missingFields(leg, ["stepsCompleted",
    "stepsRequired", "discrepancies", "evidenceHash"]);
  if (kind || missing.length)
    return legResult("BLOCKED",
      (kind ? [kind] : []).concat(missing.length ?
        ["counts alone never pass: missing " +
          missing.join(", ")] : []), metrics);
  if (leg.stepsRequired < 1 ||
      leg.stepsCompleted < leg.stepsRequired)
    return legResult("BLOCKED", ["reproduction incomplete: " +
      leg.stepsCompleted + "/" + leg.stepsRequired + " steps"],
      metrics);
  const reasons = [];
  if (leg.discrepancies > 0)
    reasons.push(leg.discrepancies + " reproduction " +
      "discrepancies unresolved (reported, never averaged away)");
  return legResult(reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics);
}
function evalProductGate(leg) {
  allowlist(leg, ["evidenceKind", "criticalDefectCount",
    "physicalUatDone", "limitationsDisclosed", "evidenceHash",
    "legHash"], "productGate leg");
  countOrNull(leg.criticalDefectCount,
    "productGate.criticalDefectCount");
  boolOrNull(leg.physicalUatDone, "productGate.physicalUatDone");
  boolOrNull(leg.limitationsDisclosed,
    "productGate.limitationsDisclosed");
  hashOrNull(leg.evidenceHash, "productGate.evidenceHash");
  const metrics = {
    criticalDefectCount: leg.criticalDefectCount,
    physicalUatDone: leg.physicalUatDone };
  const kind = kindCheck(leg, "productGate");
  const missing = missingFields(leg, ["criticalDefectCount",
    "physicalUatDone", "limitationsDisclosed", "evidenceHash"]);
  if (kind || missing.length)
    return legResult("BLOCKED",
      (kind ? [kind] : []).concat(missing.length ?
        ["counts alone never pass: missing " +
          missing.join(", ")] : [])
        .concat(leg.physicalUatDone === false ?
          ["physical-device UAT not done (A8; B19 G7 proposed)"]
          : []), metrics);
  const reasons = [];
  if (leg.criticalDefectCount > 0)
    reasons.push(leg.criticalDefectCount + " known critical " +
      "defects (B19 G7 proposed: none allowed)");
  if (leg.physicalUatDone !== true)
    reasons.push("physical-device UAT not done (A8)");
  if (leg.limitationsDisclosed !== true)
    reasons.push("limitations not disclosed");
  return legResult(reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics);
}
function evalAnchoring(leg, bars, legs) {
  allowlist(leg, ["evidenceKind", "anchorMethod",
    "anchoredLegCount", "requiredLegCount",
    "anchoredBeforeResults", "anchorHash", "evidenceHash",
    "legHash"], "anchoring leg");
  if (ANCHOR_METHODS.indexOf(leg.anchorMethod) < 0)
    fail("anchoring.anchorMethod must be " +
      ANCHOR_METHODS.join("|"));
  countOrNull(leg.anchoredLegCount, "anchoring.anchoredLegCount");
  countOrNull(leg.requiredLegCount, "anchoring.requiredLegCount");
  boolOrNull(leg.anchoredBeforeResults,
    "anchoring.anchoredBeforeResults");
  hashOrNull(leg.anchorHash, "anchoring.anchorHash");
  hashOrNull(leg.evidenceHash, "anchoring.evidenceHash");
  const reasons = [], metrics = {
    anchorMethod: leg.anchorMethod,
    anchoredLegCount: leg.anchoredLegCount,
    requiredLegCount: leg.requiredLegCount };
  if (leg.anchorMethod === "none")
    return legResult("BLOCKED", ["no external anchoring " +
      "(A7 owner decision pending; unkeyed hashes alone " +
      "cannot prove originality)"], metrics);
  const kind = kindCheck(leg, "anchoring");
  const missing = missingFields(leg, ["anchoredLegCount",
    "requiredLegCount", "anchoredBeforeResults", "anchorHash",
    "evidenceHash"]);
  if (kind || missing.length)
    return legResult("BLOCKED",
      (kind ? [kind] : []).concat(missing.length ?
        ["counts alone never pass: missing " +
          missing.join(", ")] : []), metrics);
  if (leg.requiredLegCount !== LEGS.length)
    reasons.push("requiredLegCount must be " + LEGS.length +
      " (anchoring a subset is selective exclusion)");
  if (leg.anchoredLegCount < leg.requiredLegCount)
    return legResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(["anchored " + leg.anchoredLegCount +
        "/" + leg.requiredLegCount + " legs"]), metrics);
  if (leg.anchorHash !== anchorFor(bars, legs))
    reasons.push("anchorHash does not bind current bars + leg " +
      "hashes (post-hoc edit under a stale anchor)");
  if (leg.anchoredBeforeResults !== true)
    reasons.push("anchoring recorded after results");
  return legResult(reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics);
}

/* ---- Combiner: supported tier = min(evidence) ---- */
function evaluate(record) {
  allowlist(record, ["kind", "version", "synthetic",
    "b19CriteriaStatus", "bars", "legs", "claimedTier", "asOf"],
    "rating record");
  if (record.kind !== "apexvoidx-rating-reassessment" ||
      record.version !== VERSION)
    fail("record kind/version must be the B67 rating record");
  if (record.synthetic !== true)
    fail("refused non-synthetic record: this combiner rehearses " +
      "rating reassessment on synthetic/counts-only summaries; " +
      "it issues no real rating");
  if (record.b19CriteriaStatus !==
      "proposed-not-owner-approved")
    fail("refused b19CriteriaStatus '" +
      record.b19CriteriaStatus + "': B19 criteria are proposed, " +
      "not owner-approved, and a synthetic record cannot " +
      "establish owner approval; 4.5 can never exceed " +
      "SYNTHETIC/proposed here");
  if (record.claimedTier !== null &&
      TIERS.indexOf(record.claimedTier) < 0)
    fail("claimedTier refused: vocabulary is capped at " +
      TIERS.join(" | ") + " (no plain 4.5, no 4.2, no " +
      "PASS/VERIFIED value exists)");
  if (isNaN(Date.parse(record.asOf || "")))
    fail("asOf must be a timestamp");
  const bars = record.bars;
  allowlist(bars, Object.keys(BAR_LIMITS), "bars");
  for (const k of Object.keys(BAR_LIMITS)) {
    if (typeof bars[k] !== "number" || !isFinite(bars[k]))
      fail("bars." + k + " must be a number");
    const lim = BAR_LIMITS[k];
    if (lim.min !== undefined && bars[k] < lim.min)
      fail("weakened bar refused even resealed/re-anchored: " +
        "bars." + k + " " + bars[k] + " below frozen floor " +
        lim.min);
    if (lim.max !== undefined && bars[k] > lim.max)
      fail("weakened bar refused even resealed/re-anchored: " +
        "bars." + k + " " + bars[k] + " above frozen ceiling " +
        lim.max);
  }
  allowlist(record.legs, LEGS, "legs");
  for (const k of LEGS) {
    const leg = record.legs[k];
    if (leg === null) continue;
    if (!plainObject(leg) || !isHash(leg.legHash) ||
        sealLeg(leg).legHash !== leg.legHash)
      fail(k + " legHash mismatch (summary edited after " +
        "sealing; refused whole)");
  }
  const evaluators = {
    cohortArm: () => evalCohortArm(record.legs.cohortArm, bars),
    prediction20: () =>
      evalPrediction20(record.legs.prediction20, bars),
    replicationCohort: () =>
      evalReplication(record.legs.replicationCohort, bars),
    prediction50: () =>
      evalPrediction50(record.legs.prediction50, bars),
    kappaLabeller: () => evalKappa(record.legs.kappaLabeller,
      bars, record.legs.replicationCohort
        ? record.legs.replicationCohort.caseSetHash : null),
    independence: () => evalIndependence(
      record.legs.independence),
    productGate: () => evalProductGate(record.legs.productGate),
    anchoring: () => evalAnchoring(record.legs.anchoring, bars,
      record.legs),
  };
  const legs = {};
  for (const k of LEGS)
    legs[k] = record.legs[k] === null
      ? legResult("BLOCKED", ["leg missing: no sealed summary " +
          "supplied (missing legs are never ignored or " +
          "compensated by other legs)"])
      : evaluators[k]();
  const pass = k => legs[k].status === "PASS-SYNTHETIC";
  const pathA = pass("cohortArm");
  const pathB = pass("prediction20");
  const tier40 = pathA || pathB;
  const legs45Met = LEGS_45.every(pass);
  /* min(evidence), non-compensatory: 4.5-proposed needs the
   * 4.0 tier AND every B19 leg; any leg down caps the tier
   * at whatever the surviving evidence supports. */
  const supportedTier = tier40 && legs45Met
    ? "4.5-proposed-synthetic"
    : tier40 ? "4.0-synthetic" : "3.8";
  const failedLegs = LEGS.filter(k => legs[k].status === "FAIL");
  const blockedLegs = LEGS.filter(k =>
    legs[k].status === "BLOCKED");
  const discrepancies = [];
  for (const k of LEGS)
    for (const d of legs[k].metrics.discrepancies || [])
      discrepancies.push(Object.assign({ leg: k }, d));
  let verdict = "SYNTHETIC-ONLY";
  if (discrepancies.length ||
      (record.claimedTier !== null &&
       record.claimedTier !== supportedTier)) {
    verdict = "FAIL-DISCREPANCY";
    if (record.claimedTier !== null &&
        record.claimedTier !== supportedTier)
      discrepancies.push({ leg: "overall", metric: "claimedTier",
        claimed: record.claimedTier, recomputed: supportedTier });
  }
  return {
    version: VERSION, kind: "apexvoidx-rating-reassessment-dry-run",
    synthetic: true, evidenceClass: "synthetic-mechanism-only",
    notice: SYNTHETIC_NOTICE, verdict, supportedTier,
    supportedRating: supportedTier === "3.8"
      ? "3.8/5 — evidence supports only 3.8, so 3.8 is " +
        "reported (min(evidence), no rounding up)"
      : supportedTier + " equivalent in synthetic rehearsal " +
        "only; actual rating unchanged",
    rating: "3.8/5 frozen; this dry run cannot move it",
    b19CriteriaStatus: "proposed-not-owner-approved",
    verified: false, independenceProven: false,
    labellersSecured: false, gatePass: false,
    ratingChange: false,
    pathA: { met: pathA, leg: "cohortArm" },
    pathB: { met: pathB, leg: "prediction20" },
    legs45Met, bars: clone(bars), legs, failedLegs, blockedLegs,
    nonCompensatory: true, discrepancies,
    limits: [
      "Synthetic mechanism only: a 4.0/4.5-proposed synthetic " +
        "tier proves combiner arithmetic, not performance. " +
        "verified/gatePass/ratingChange pinned false; actual " +
        "rating stays 3.8/5.",
      "B19 4.5 criteria (replication, >=50 + calibration, " +
        "kappa>=0.60, ECE/bucket bars, G7) are proposed, not " +
        "owner-approved; no 4.5 verdict here exceeds " +
        "SYNTHETIC/proposed, and real 4.5 needs owner approval " +
        "recorded before results exist.",
      "Leg summaries are caller-asserted counts/hashes; the " +
        "combiner recomputes margins/partitions/gates but " +
        "cannot prove underlying evidence exists. Identity/" +
        "independence of future labellers/reviewers remain " +
        "caller-asserted. Unkeyed hashes: a consistent rewrite " +
        "of bars, legs and anchor is undetectable in one " +
        "record — real anchoring (A7) is an owner decision.",
      "Real blockers unchanged: cohort 51/60 incomplete, " +
        "resolved N=0 (gate20 and gate50 unmet), labellers " +
        "unsecured, anchoring undecided, physical UAT not " +
        "done. Supported rating today is 3.8/5.",
    ],
  };
}

/* ---- Scenario battery ---- */
function scenario(id, expected, run) {
  try {
    const observed = run();
    return { id, synthetic: true, expected, observed,
      pass: observed === expected };
  } catch (e) {
    const observed = "refused: " + e.message;
    return { id, synthetic: true, expected, observed,
      pass: expected === "refused" ||
        observed.indexOf(expected) >= 0 };
  }
}
function tierOf(base, fn, reseal) {
  const r = clone(base);
  fn(r);
  if (reseal) resealAll(r);
  return evaluate(r).supportedTier;
}
function legStatus(base, fn, reseal, leg) {
  const r = clone(base);
  fn(r);
  if (reseal) resealAll(r);
  return evaluate(r).legs[leg].status;
}
function simulate() {
  const happy = buildRecord({
    claimedTier: "4.5-proposed-synthetic" });
  const happyOut = evaluate(happy);
  const realOut = evaluate(realStateRecord());
  const scenarios = [];
  scenarios.push(scenario("full-45-proposed-synthetic",
    "4.5-proposed-synthetic", () => happyOut.supportedTier));
  scenarios.push(scenario("real-state-tier-3.8-all-legs-blocked",
    "3.8:blocked=" + LEGS.join(","),
    () => realOut.supportedTier + ":blocked=" +
      realOut.blockedLegs.join(",")));
  scenarios.push(scenario("path-a-only-4.0",
    "4.0-synthetic", () => tierOf(happy, r => {
      r.legs.prediction20.resolvedN = 0;
      r.legs.prediction20.eligibleResolvedN = 0;
      for (const k of LEGS_45) r.legs[k] = null;
    }, true)));
  scenarios.push(scenario("path-b-only-4.0-cohort-fails",
    "4.0-synthetic", () => tierOf(happy, r => {
      r.legs.cohortArm.shamCorrect = 46;
      r.legs.cohortArm.claimedMarginVsSham = 2;
      for (const k of LEGS_45) r.legs[k] = null;
    }, true)));
  scenarios.push(scenario("cohort-beats-fixed-not-sham-no-4.0",
    "3.8", () => tierOf(happy, r => {
      /* margin vs fixed 48-39=9>=6, vs sham 48-46=2<6 */
      r.legs.cohortArm.shamCorrect = 46;
      r.legs.cohortArm.claimedMarginVsSham = 2;
      r.legs.prediction20.eligibleResolvedN = 19;
      r.legs.prediction20.resolvedN = 19;
    }, true)));
  scenarios.push(scenario("claimed-45-but-blocked-discrepancy",
    "FAIL-DISCREPANCY", () => {
      const r = realStateRecord();
      r.claimedTier = "4.5-proposed-synthetic";
      return evaluate(r).verdict;
    }));
  /* Non-compensatory: any single 4.5 leg down caps at 4.0. */
  for (const k of LEGS_45)
    scenarios.push(scenario("missing-45-leg-" + k,
      "4.0-synthetic",
      () => tierOf(happy, r => { r.legs[k] = null; }, true)));
  const legCases = [
    ["cohort-margin-fixed-near-miss", "cohortArm", "FAIL",
      r => { r.legs.cohortArm.fixedCorrect = 43;
        r.legs.cohortArm.claimedMarginVsFixed = 5; }],
    ["cohort-multiplicity-eats-margin", "cohortArm", "FAIL",
      r => { r.legs.cohortArm.candidatesTested = 64;
        r.legs.cohortArm.priorAttempts = 5;
        r.legs.cohortArm.attemptIndex = 6;
        r.legs.cohortArm.declaredAttempts = 6; }],
    ["cohort-not-preregistered", "cohortArm", "FAIL",
      r => { r.legs.cohortArm.preregistered = false; }],
    ["cohort-selective-exclusion", "cohortArm", "FAIL",
      r => { r.legs.cohortArm.declaredCases = 62; }],
    ["cohort-47-below-min-blocked", "cohortArm", "BLOCKED",
      r => { r.legs.cohortArm.includedCases = 47;
        r.legs.cohortArm.declaredCases = 50; }],
    ["cohort-counts-only-blocked", "cohortArm", "BLOCKED",
      r => { r.legs.cohortArm.evidenceHash = null; }],
    ["prediction20-n19-blocked", "prediction20", "BLOCKED",
      r => { r.legs.prediction20.resolvedN = 19;
        r.legs.prediction20.eligibleResolvedN = 19; }],
    ["prediction20-brier-tie-fails", "prediction20", "FAIL",
      r => { r.legs.prediction20.brier = 0.178; }],
    ["prediction20-comparator-wins", "prediction20", "FAIL",
      r => { r.legs.prediction20.brier = 0.19; }],
    ["prediction20-different-records", "prediction20", "FAIL",
      r => { r.legs.prediction20.comparatorRecordSetHash =
        syntheticHash("other-records"); }],
    ["prediction20-selective-exclusion", "prediction20", "FAIL",
      r => { r.legs.prediction20.flagged = 4; }],
    ["replication-beats-fixed-not-sham",
      "replicationCohort", "FAIL",
      r => { r.legs.replicationCohort.shamCorrect = 44; }],
    ["replication-overlap-fails", "replicationCohort", "FAIL",
      r => { r.legs.replicationCohort.overlapWithFirstCohort = 1; }],
    ["prediction50-n49-blocked", "prediction50", "BLOCKED",
      r => { r.legs.prediction50.resolvedN = 49; }],
    ["prediction50-logloss-worse", "prediction50", "FAIL",
      r => { r.legs.prediction50.logLoss = 0.54; }],
    ["prediction50-ece-near-miss", "prediction50", "FAIL",
      r => { r.legs.prediction50.ece = 0.11; }],
    ["prediction50-bucket-miss-near", "prediction50", "FAIL",
      r => { r.legs.prediction50.maxBucketMiss = 0.26; }],
    ["prediction50-unresolved-due", "prediction50", "FAIL",
      r => { r.legs.prediction50.unresolvedDue = 1; }],
    ["kappa-0.59-near-miss", "kappaLabeller", "FAIL",
      r => { r.legs.kappaLabeller.kappa = 0.59;
        r.legs.kappaLabeller.claimedKappa = 0.59; }],
    ["kappa-one-labeller-blocked", "kappaLabeller", "BLOCKED",
      r => { r.legs.kappaLabeller.labellerCount = 1; }],
    ["independence-same-model-blocked", "independence",
      "BLOCKED", r => { r.legs.independence.reviewerKind =
        "same-model-agent"; }],
    ["independence-discrepancies-fail", "independence", "FAIL",
      r => { r.legs.independence.discrepancies = 1; }],
    ["product-critical-defect-fails", "productGate", "FAIL",
      r => { r.legs.productGate.criticalDefectCount = 1; }],
    ["product-uat-not-done-fails", "productGate", "FAIL",
      r => { r.legs.productGate.physicalUatDone = false; }],
    ["anchoring-none-blocked", "anchoring", "BLOCKED",
      r => { r.legs.anchoring.anchorMethod = "none"; }],
    ["anchoring-after-results-fails", "anchoring", "FAIL",
      r => { r.legs.anchoring.anchoredBeforeResults = false; }],
    ["evidence-synthetic-not-countable", "cohortArm", "BLOCKED",
      r => { r.legs.cohortArm.evidenceKind = "synthetic"; }],
    ["evidence-mixed-not-countable", "prediction20", "BLOCKED",
      r => { r.legs.prediction20.evidenceKind = "mixed"; }],
    ["evidence-operator-coded-not-countable", "kappaLabeller",
      "BLOCKED",
      r => { r.legs.kappaLabeller.evidenceKind =
        "operator-coded"; }],
  ];
  for (const [id, leg, expected, fn] of legCases)
    scenarios.push(scenario(id, expected,
      () => legStatus(happy, fn, true, leg)));
  scenarios.push(scenario("synthetic-evidence-both-paths-3.8",
    "3.8", () => tierOf(happy, r => {
      r.legs.cohortArm.evidenceKind = "synthetic";
      r.legs.prediction20.evidenceKind = "operator-coded";
    }, true)));
  scenarios.push(scenario("claimed-margin-discrepancy",
    "FAIL-DISCREPANCY", () => {
      const r = clone(happy);
      r.legs.cohortArm.claimedMarginVsFixed = 10;
      resealAll(r);
      return evaluate(r).verdict;
    }));
  scenarios.push(scenario("stale-anchor-after-leg-edit", "FAIL",
    () => {
      const r = clone(happy);
      r.legs.prediction50.resolvedN = 53;
      r.legs.prediction50 = sealLeg(r.legs.prediction50);
      return evaluate(r).legs.anchoring.status;
    }));
  const refusals = [
    ["content-field-in-leg", r => {
      r.legs.cohortArm.claim = "synthetic-content"; }, true],
    ["honesty-claim-rating-change", r => {
      r.ratingChange = true; }, false],
    ["non-synthetic-record", r => { r.synthetic = false; },
      false],
    ["claimed-plain-4.5-vocabulary", r => {
      r.claimedTier = "4.5"; }, false],
    ["claimed-4.2-vocabulary", r => {
      r.claimedTier = "4.2"; }, false],
    ["b19-claimed-owner-approved", r => {
      r.b19CriteriaStatus = "owner-approved"; }, false],
    ["weakened-cohort-min-resealed", r => {
      r.bars.cohortMin = 47; }, true],
    ["weakened-resolved20-resealed", r => {
      r.bars.resolved20Min = 19; }, true],
    ["weakened-resolved50-resealed", r => {
      r.bars.resolved50Min = 49; }, true],
    ["weakened-kappa-resealed", r => {
      r.bars.kappaFloor = 0.59; }, true],
    ["weakened-arm-margin-resealed", r => {
      r.bars.armMarginMin = 2; }, true],
    ["weakened-brier-margin-resealed", r => {
      r.bars.brierMarginMin = -0.01; }, true],
    ["weakened-ece-ceiling-resealed", r => {
      r.bars.eceMax = 0.11; }, true],
    ["weakened-bucket-ceiling-resealed", r => {
      r.bars.bucketMissMax = 0.26; }, true],
    ["leg-hash-tamper-unresealed", r => {
      r.legs.prediction50.resolvedN = 60; }, false],
    ["unknown-leg", r => { r.legs.extraLeg = null; }, false],
    ["unknown-bar", r => { r.bars.extraBar = 1; }, false],
  ];
  for (const [id, fn, reseal] of refusals)
    scenarios.push(scenario(id, "refused",
      () => tierOf(happy, fn, reseal)));

  const passed = scenarios.filter(s => s.pass).length;
  return {
    version: VERSION,
    kind: "apexvoidx-rating-reassessment-dry-run",
    synthetic: true, evidenceClass: "synthetic-mechanism-only",
    notice: SYNTHETIC_NOTICE, verdict: "SYNTHETIC-ONLY",
    verified: false, independenceProven: false,
    labellersSecured: false, gatePass: false,
    ratingChange: false,
    rating: happyOut.rating,
    b19CriteriaStatus: "proposed-not-owner-approved",
    happyWalk: { supportedTier: happyOut.supportedTier,
      legs: happyOut.legs,
      arithmetic: "path A margins 48-39=9, 48-36=12 vs " +
        "required 3+(floor(log2 4)+1)=6; path B resolved " +
        "24>=20, Brier diff 0.178-0.170=0.0080>0 identical " +
        "records; replication margins 47-38=9, 47-35=12 vs " +
        "required 3+(floor(log2 4)+0)=5, overlap 0; " +
        "prediction50 resolved 52>=50, Brier diff 0.0080, " +
        "log-loss diff 0.5363-0.5130=0.0233, ECE 0.06<=0.10, " +
        "bucket miss 0.18<=0.25; kappa 0.6806>=0.60; " +
        "independence 5/5; product 0 critical + UAT; " +
        "anchoring 8/8 (hand-verified)" },
    realState: { supportedTier: realOut.supportedTier,
      supportedRating: realOut.supportedRating,
      blockedLegs: realOut.blockedLegs,
      failedLegs: realOut.failedLegs, legs: realOut.legs },
    scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: happyOut.limits,
  };
}

module.exports = {
  VERSION, SYNTHETIC_NOTICE, LEGS, LEGS_45, BAR_LIMITS,
  DEFAULT_BARS, TIERS, hashOf, sealLeg, anchorFor, resealAll,
  multiplicityAdjustment, buildRecord, realStateRecord,
  evaluate, simulate,
};

/* CLI (offline, no file input — synthetic/counts only):
 *   node tools/rating-reassessment-dry-run.js simulate
 * Exit 0 only if every scenario matches its expectation. */
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length !== 1 || args[0] !== "simulate") {
    console.error("usage: node tools/" +
      "rating-reassessment-dry-run.js simulate");
    process.exit(2);
  }
  try {
    const out = simulate();
    process.stdout.write(JSON.stringify(out, null, 2) + "\n");
    process.exit(out.summary.allPassed ? 0 : 1);
  } catch (e) {
    console.error("refused: " + e.message);
    process.exit(2);
  }
}
