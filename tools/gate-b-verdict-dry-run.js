"use strict";
/* ApexVoidX B65: synthetic Gate B verdict-computation dry run.
 *
 * Why: B61 rehearsed cohort arm execution, B64 label return /
 * kappa sealing, B53 independent reproduction. None rehearses
 * the final COMBINATION step: five sealed evidence summaries
 * (cohort arm vs fixed+sham with multiplicity, kappa/labeller,
 * prediction Brier/log-loss vs comparator with gate20/gate50 N,
 * independence/reproduction, anchoring) combined into one
 * Gate B verdict. That is where a compensatory average, a
 * missing leg quietly ignored, counts alone treated as a pass,
 * a weakened bar, or a selectively excluded partition would
 * corrupt a real read. This combiner is fail-closed and
 * NON-COMPENSATORY: every leg must independently meet its bar;
 * any leg missing/failed/blocked => overall FAIL/BLOCKED
 * naming the legs. No leg's strength offsets another's failure.
 *
 * Real state, unchanged (counts only — no cohort/queue claim
 * content opened or inspected): cohort 51/60 included, 3
 * excluded, queue 60, predictions partition 74 = 64 documented
 * + 5 flagged + 4 refused-undecided seeds + 1 source-ineligible,
 * resolved N=0, independent labellers unsecured, Gate B
 * FAIL/BLOCKED, rating 3.8/5 frozen, frozen scoring/bars
 * untouched, nothing published/deployed/pushed, nobody
 * contacted, nothing spent. realStateSummary() encodes exactly
 * those counts and must evaluate FAIL/BLOCKED with all five
 * legs named as blockers.
 *
 * Input discipline: sealed counts/hashes-only summaries; every
 * field allowlisted; content-bearing fields refused whole,
 * value never echoed. Counts alone never pass a leg: a leg
 * without its evidence hash and recomputable metrics is
 * BLOCKED. Bars below frozen floors are refused even resealed
 * and re-anchored. Partitions must reconcile exactly
 * (declared = included + excluded; kappa pairs + abstention
 * pairs = cases; prediction partition sums to its total) —
 * selective exclusion fails the leg. Claimed metrics/verdict
 * that disagree with recomputation yield FAIL-DISCREPANCY
 * with both numbers, never hidden.
 *
 * Honesty pins: verdict vocabulary capped SYNTHETIC-ONLY
 * (gateVerdict at best SYNTHETIC-ALL-LEGS-MET); verified,
 * gatePass and ratingChange pinned false in every output,
 * however strong the synthetic legs. Input claiming any of
 * them, or a PASS/VERIFIED verdict, is refused. Synthetic
 * results never move the rating or mark anything VERIFIED.
 * Same-model work is IMPLEMENTED-UNVERIFIED. */

const hal = require("../site/assets/human-audit-labelling.js");
const ce = require("../site/assets/competitive-engine.js");

const VERSION = "gate-b-verdict-dry-run-v1-2026-12-28";
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B65): leg summaries and numbers are " +
  "generated in-code (real-state summary carries counts only). " +
  "This validates Gate B verdict combination only — it is not " +
  "VERIFIED, not a Gate B pass and not a rating input (rating " +
  "3.8/5 frozen). Real state unchanged: cohort 51/60 included, " +
  "3 excluded, queue 60, predictions 74=64+5+4+1, resolved " +
  "N=0, labellers unsecured, Gate B FAIL/BLOCKED.";
const LEGS = ["cohortArm", "kappaLabeller", "prediction",
  "independence", "anchoring"];
const GATE20 = 20;
const GATE50 = 50;
/* Frozen bar floors (B19/B53/B61-aligned rehearsal floors, not
 * owner-approved bars): stricter allowed, weaker refused even
 * resealed and re-anchored. */
const BAR_FLOORS = Object.freeze({
  cohortMin: 48, kappaFloor: 0.60, armMarginMin: 3,
  resolvedMin: GATE50, brierMarginMin: 0, logLossMarginMin: 0,
});
const CONTENT_FIELDS = ["claim", "claims", "proposition",
  "passage", "passages", "text", "rationale", "evidence",
  "url", "queue", "cohortCases", "armOutputs", "grade",
  "grades", "score", "scores", "gold", "outcome", "name"];
const HONESTY_CLAIMS = ["verified", "independenceProven",
  "labellersSecured", "gatePass", "ratingChange"];
const GATE_VERDICTS = ["SYNTHETIC-ALL-LEGS-MET", "FAIL/BLOCKED"];
const REVIEWER_KINDS = ["synthetic-external-human",
  "same-model-agent", "synthetic-persona", "none"];
const ANCHOR_METHODS = ["synthetic-external-anchor", "none"];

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
        ": verdict inputs carry sealed counts/hashes only, " +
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

/* ---- Sealing / anchoring ---- */
function sealLeg(leg) {
  if (leg === null) return null;
  const l = clone(leg);
  delete l.legHash;
  l.legHash = hashOf("leg", l);
  return l;
}
/* Anchor binds bars + the four evidence legs' hashes; the
 * anchoring leg carries it, so post-hoc bar/leg edits that
 * reseal legs but keep the old anchor are caught. A consistent
 * rewrite replacing the anchor too is undetectable inside one
 * record — that is exactly what real external anchoring (A7,
 * owner decision) exists to prevent. */
function anchorFor(bars, legs) {
  return hashOf("anchor", { bars,
    legHashes: LEGS.slice(0, 4).map(k =>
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
const DEFAULT_BARS = Object.freeze({
  cohortMin: 48, kappaFloor: 0.60, armMarginMin: 3,
  resolvedMin: 50, brierMarginMin: 0, logLossMarginMin: 0,
});
function syntheticHash(tag) { return hashOf("synthetic", tag); }
/* Hand-verified full-pass fixture:
 * cohort 63=60+3; learning 48, fixed 39, sham 36 ->
 * margins 9 and 12; multiplicity floor(log2 4)+1 = 3;
 * required margin 3+3 = 6; 9>=6 and 12>=6.
 * kappa 54 pairs + 6 abstention = 60 cases, agree 43,
 * kappa 0.6806 >= 0.60, 2 labellers, distinct adjudicator.
 * predictions 74=64+5+4+1; resolved 52 >= gate50 (gate20 met);
 * Brier 0.1700 vs 0.1780 diff 0.0080 > 0; log-loss 0.5130 vs
 * 0.5363 diff 0.0233 > 0.
 * independence 5/5 steps, 0 discrepancies; anchoring 5/5
 * legs anchored before results. */
function buildRecord(spec) {
  spec = spec || {};
  const bars = Object.assign({}, DEFAULT_BARS, spec.bars || {});
  const caseSetHash = syntheticHash("case-set");
  const legs = {
    cohortArm: {
      declaredCases: 63, includedCases: 60, excludedCases: 3,
      learningCorrect: 48, fixedCorrect: 39, shamCorrect: 36,
      candidatesTested: 4, priorAttempts: 1, attemptIndex: 2,
      declaredAttempts: 2, caseSetHash,
      evidenceHash: syntheticHash("cohort-arm-evidence"),
      claimedMarginVsFixed: 9, claimedMarginVsSham: 12,
    },
    kappaLabeller: {
      cases: 60, kappaPairs: 54, abstentionPairs: 6, agree: 43,
      kappa: 0.6806, labellerCount: 2,
      adjudicatorDistinct: true, rolesDistinct: true,
      caseSetHash, evidenceHash: syntheticHash("kappa-evidence"),
      claimedKappa: 0.6806,
    },
    prediction: {
      partitionTotal: 74, documented: 64, flagged: 5,
      refusedSeeds: 4, sourceIneligible: 1, resolvedN: 52,
      brier: 0.17, comparatorBrier: 0.178,
      logLoss: 0.513, comparatorLogLoss: 0.5363,
      evidenceHash: syntheticHash("prediction-evidence"),
    },
    independence: {
      reviewerKind: "synthetic-external-human",
      stepsCompleted: 5, stepsRequired: 5, discrepancies: 0,
      evidenceHash: syntheticHash("independence-evidence"),
    },
    anchoring: {
      anchorMethod: "synthetic-external-anchor",
      anchoredLegCount: 5, requiredLegCount: 5,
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
  const record = {
    kind: "apexvoidx-gate-b-verdict", version: VERSION,
    synthetic: true, bars, legs,
    claimedGateVerdict: spec.claimedGateVerdict || null,
    asOf: "2027-07-01T12:00:00Z",
  };
  return record;
}
/* Real state, counts only (task-supplied): every leg blocked,
 * named. No content, no invented metrics. */
function realStateRecord() {
  return buildRecord({
    claimedGateVerdict: "FAIL/BLOCKED",
    legs: {
      cohortArm: {
        declaredCases: 54, includedCases: 51, excludedCases: 3,
        learningCorrect: null, fixedCorrect: null,
        shamCorrect: null, candidatesTested: null,
        priorAttempts: null, attemptIndex: null,
        declaredAttempts: null, caseSetHash: null,
        evidenceHash: null, claimedMarginVsFixed: null,
        claimedMarginVsSham: null,
      },
      kappaLabeller: {
        cases: 51, kappaPairs: null, abstentionPairs: null,
        agree: null, kappa: null, labellerCount: 0,
        adjudicatorDistinct: null, rolesDistinct: null,
        caseSetHash: null, evidenceHash: null, claimedKappa: null,
      },
      prediction: {
        partitionTotal: 74, documented: 64, flagged: 5,
        refusedSeeds: 4, sourceIneligible: 1, resolvedN: 0,
        brier: null, comparatorBrier: null, logLoss: null,
        comparatorLogLoss: null, evidenceHash: null,
      },
      independence: {
        reviewerKind: "none", stepsCompleted: 0,
        stepsRequired: 5, discrepancies: null, evidenceHash: null,
      },
      anchoring: {
        anchorMethod: "none", anchoredLegCount: 0,
        requiredLegCount: 5, anchoredBeforeResults: null,
        anchorHash: null, evidenceHash: null,
      },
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
function evalCohortArm(leg, bars) {
  allowlist(leg, ["declaredCases", "includedCases",
    "excludedCases", "learningCorrect", "fixedCorrect",
    "shamCorrect", "candidatesTested", "priorAttempts",
    "attemptIndex", "declaredAttempts", "caseSetHash",
    "evidenceHash", "claimedMarginVsFixed",
    "claimedMarginVsSham", "legHash"], "cohortArm leg");
  for (const f of ["declaredCases", "includedCases",
      "excludedCases", "learningCorrect", "fixedCorrect",
      "shamCorrect", "candidatesTested", "priorAttempts",
      "attemptIndex", "declaredAttempts"])
    countOrNull(leg[f], "cohortArm." + f);
  hashOrNull(leg.caseSetHash, "cohortArm.caseSetHash");
  hashOrNull(leg.evidenceHash, "cohortArm.evidenceHash");
  const reasons = [], metrics = {};
  if (leg.declaredCases !== null && leg.includedCases !== null &&
      leg.excludedCases !== null &&
      leg.declaredCases !== leg.includedCases + leg.excludedCases)
    reasons.push("partition does not reconcile: declared " +
      leg.declaredCases + " != included " + leg.includedCases +
      " + excluded " + leg.excludedCases +
      " (selective exclusion)");
  const need = ["includedCases", "learningCorrect",
    "fixedCorrect", "shamCorrect", "candidatesTested",
    "priorAttempts", "attemptIndex", "declaredAttempts",
    "caseSetHash", "evidenceHash"];
  const missing = missingFields(leg, need);
  if (missing.length)
    return legResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(["counts alone never pass: missing " +
        missing.join(", ") + " (no sealed arm evidence)"]),
      metrics);
  if (leg.candidatesTested < 1)
    fail("cohortArm.candidatesTested must be >= 1");
  for (const f of ["learningCorrect", "fixedCorrect",
      "shamCorrect"])
    if (leg[f] > leg.includedCases)
      reasons.push(f + " " + leg[f] + " exceeds includedCases " +
        leg.includedCases);
  const adj = multiplicityAdjustment(leg.candidatesTested,
    leg.priorAttempts);
  const required = bars.armMarginMin + adj;
  metrics.marginVsFixed = leg.learningCorrect - leg.fixedCorrect;
  metrics.marginVsSham = leg.learningCorrect - leg.shamCorrect;
  metrics.multiplicityAdjustment = adj;
  metrics.requiredMargin = required;
  metrics.includedCases = leg.includedCases;
  const discrepancies = [];
  if (leg.claimedMarginVsFixed !== null &&
      leg.claimedMarginVsFixed !== metrics.marginVsFixed)
    discrepancies.push({ metric: "marginVsFixed",
      claimed: leg.claimedMarginVsFixed,
      recomputed: metrics.marginVsFixed });
  if (leg.claimedMarginVsSham !== null &&
      leg.claimedMarginVsSham !== metrics.marginVsSham)
    discrepancies.push({ metric: "marginVsSham",
      claimed: leg.claimedMarginVsSham,
      recomputed: metrics.marginVsSham });
  metrics.discrepancies = discrepancies;
  if (leg.attemptIndex !== leg.priorAttempts + 1 ||
      leg.declaredAttempts !== leg.priorAttempts + 1)
    reasons.push("attempts not accounted: attemptIndex and " +
      "declaredAttempts must equal priorAttempts + 1 (" +
      (leg.priorAttempts + 1) + ")");
  if (leg.includedCases < bars.cohortMin)
    return legResult("BLOCKED", reasons.concat([
      "includedCases " + leg.includedCases + " below cohortMin " +
      bars.cohortMin]), metrics);
  if (metrics.marginVsFixed < required)
    reasons.push("margin vs fixed " + metrics.marginVsFixed +
      " below required " + required + " (armMarginMin " +
      bars.armMarginMin + " + multiplicity " + adj + ")");
  if (metrics.marginVsSham < required)
    reasons.push("margin vs sham " + metrics.marginVsSham +
      " below required " + required + " (beating only one " +
      "comparator never passes)");
  if (discrepancies.length)
    reasons.push("claimed margins disagree with recomputation");
  return legResult(reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics);
}
function evalKappaLabeller(leg, bars, cohortCaseSetHash) {
  allowlist(leg, ["cases", "kappaPairs", "abstentionPairs",
    "agree", "kappa", "labellerCount", "adjudicatorDistinct",
    "rolesDistinct", "caseSetHash", "evidenceHash",
    "claimedKappa", "legHash"], "kappaLabeller leg");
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
    kappaFloor: bars.kappaFloor, labellerCount: leg.labellerCount };
  if (leg.cases !== null && leg.kappaPairs !== null &&
      leg.abstentionPairs !== null &&
      leg.kappaPairs + leg.abstentionPairs !== leg.cases)
    reasons.push("partition does not reconcile: kappaPairs " +
      leg.kappaPairs + " + abstentionPairs " +
      leg.abstentionPairs + " != cases " + leg.cases +
      " (selective exclusion)");
  if (leg.labellerCount !== null && leg.labellerCount < 2)
    return legResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(["independent labellers unsecured: " +
        "labellerCount " + leg.labellerCount + " of 2 (owner " +
        "route/pay decision pending; nobody contacted)"]),
      metrics);
  const missing = missingFields(leg, ["cases", "kappaPairs",
    "abstentionPairs", "agree", "kappa", "adjudicatorDistinct",
    "rolesDistinct", "caseSetHash", "evidenceHash"]);
  if (missing.length)
    return legResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(["counts alone never pass: missing " +
        missing.join(", ")]), metrics);
  if (cohortCaseSetHash && leg.caseSetHash !== cohortCaseSetHash)
    reasons.push("caseSetHash does not match cohortArm leg " +
      "(kappa computed over a different case set)");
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
  if (leg.cases < bars.cohortMin)
    return legResult("BLOCKED", reasons.concat(["cases " +
      leg.cases + " below cohortMin " + bars.cohortMin]), metrics);
  if (leg.adjudicatorDistinct !== true)
    reasons.push("adjudicator not distinct from labellers");
  if (leg.rolesDistinct !== true)
    reasons.push("labeller/adjudicator/intake/scorer/tuner/" +
      "owner roles not pairwise distinct");
  if (leg.kappa < bars.kappaFloor)
    reasons.push("kappa " + leg.kappa + " below kappaFloor " +
      bars.kappaFloor);
  return legResult(reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics);
}
function evalPrediction(leg, bars) {
  allowlist(leg, ["partitionTotal", "documented", "flagged",
    "refusedSeeds", "sourceIneligible", "resolvedN", "brier",
    "comparatorBrier", "logLoss", "comparatorLogLoss",
    "evidenceHash", "legHash"], "prediction leg");
  for (const f of ["partitionTotal", "documented", "flagged",
      "refusedSeeds", "sourceIneligible", "resolvedN"])
    countOrNull(leg[f], "prediction." + f);
  for (const f of ["brier", "comparatorBrier"])
    numOrNull(leg[f], "prediction." + f, 0, 1);
  for (const f of ["logLoss", "comparatorLogLoss"])
    numOrNull(leg[f], "prediction." + f, 0, 20);
  hashOrNull(leg.evidenceHash, "prediction.evidenceHash");
  const reasons = [], metrics = {
    resolvedN: leg.resolvedN,
    gate20: leg.resolvedN === null ? null
      : leg.resolvedN >= GATE20,
    gate50: leg.resolvedN === null ? null
      : leg.resolvedN >= GATE50,
  };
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
  const missing = missingFields(leg, ["partitionTotal",
    "documented", "flagged", "refusedSeeds", "sourceIneligible",
    "resolvedN", "brier", "comparatorBrier", "logLoss",
    "comparatorLogLoss", "evidenceHash"]);
  if (leg.resolvedN !== null && leg.resolvedN < bars.resolvedMin)
    return legResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(["resolved N=" + leg.resolvedN +
        " below resolvedMin " + bars.resolvedMin + " (gate20 " +
        (metrics.gate20 ? "met" : "unmet") + ", gate50 unmet; " +
        "counts alone never pass)"]), metrics);
  if (missing.length)
    return legResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(["counts alone never pass: missing " +
        missing.join(", ")]), metrics);
  metrics.brierDiff = round4(leg.comparatorBrier - leg.brier);
  metrics.logLossDiff = round4(
    leg.comparatorLogLoss - leg.logLoss);
  if (!(metrics.brierDiff > bars.brierMarginMin))
    reasons.push("Brier diff " + metrics.brierDiff +
      " does not beat comparator by > " + bars.brierMarginMin);
  if (!(metrics.logLossDiff > bars.logLossMarginMin))
    reasons.push("log-loss diff " + metrics.logLossDiff +
      " does not beat comparator by > " + bars.logLossMarginMin);
  return legResult(reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics);
}
function evalIndependence(leg) {
  allowlist(leg, ["reviewerKind", "stepsCompleted",
    "stepsRequired", "discrepancies", "evidenceHash",
    "legHash"], "independence leg");
  if (REVIEWER_KINDS.indexOf(leg.reviewerKind) < 0)
    fail("independence.reviewerKind must be " +
      REVIEWER_KINDS.join("|"));
  for (const f of ["stepsCompleted", "stepsRequired",
      "discrepancies"])
    countOrNull(leg[f], "independence." + f);
  hashOrNull(leg.evidenceHash, "independence.evidenceHash");
  const reasons = [], metrics = {
    reviewerKind: leg.reviewerKind,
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
  const missing = missingFields(leg, ["stepsCompleted",
    "stepsRequired", "discrepancies", "evidenceHash"]);
  if (missing.length)
    return legResult("BLOCKED", ["counts alone never pass: " +
      "missing " + missing.join(", ")], metrics);
  if (leg.stepsRequired < 1 ||
      leg.stepsCompleted < leg.stepsRequired)
    return legResult("BLOCKED", ["reproduction incomplete: " +
      leg.stepsCompleted + "/" + leg.stepsRequired + " steps"],
      metrics);
  if (leg.discrepancies > 0)
    reasons.push(leg.discrepancies + " reproduction " +
      "discrepancies unresolved (reported, never averaged away)");
  return legResult(reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics);
}
function evalAnchoring(leg, bars, legs) {
  allowlist(leg, ["anchorMethod", "anchoredLegCount",
    "requiredLegCount", "anchoredBeforeResults", "anchorHash",
    "evidenceHash", "legHash"], "anchoring leg");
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
  const missing = missingFields(leg, ["anchoredLegCount",
    "requiredLegCount", "anchoredBeforeResults", "anchorHash",
    "evidenceHash"]);
  if (missing.length)
    return legResult("BLOCKED", ["counts alone never pass: " +
      "missing " + missing.join(", ")], metrics);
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
    reasons.push("anchoring recorded after results " +
      "(anchor must predate the read it protects)");
  return legResult(reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics);
}

/* ---- Combiner ---- */
function evaluateVerdict(record) {
  allowlist(record, ["kind", "version", "synthetic", "bars",
    "legs", "claimedGateVerdict", "asOf"], "verdict record");
  if (record.kind !== "apexvoidx-gate-b-verdict" ||
      record.version !== VERSION)
    fail("record kind/version must be the B65 verdict record");
  if (record.synthetic !== true)
    fail("refused non-synthetic record: this combiner rehearses " +
      "verdict computation on synthetic/counts-only summaries; " +
      "it issues no real Gate B verdict");
  if (record.claimedGateVerdict !== null &&
      GATE_VERDICTS.indexOf(record.claimedGateVerdict) < 0)
    fail("claimedGateVerdict refused: vocabulary is capped at " +
      GATE_VERDICTS.join(" | ") +
      " (no PASS/VERIFIED value exists)");
  if (isNaN(Date.parse(record.asOf || "")))
    fail("asOf must be a timestamp");
  const bars = record.bars;
  allowlist(bars, Object.keys(BAR_FLOORS), "bars");
  for (const k of Object.keys(BAR_FLOORS)) {
    if (typeof bars[k] !== "number" || !isFinite(bars[k]))
      fail("bars." + k + " must be a number");
    if (bars[k] < BAR_FLOORS[k])
      fail("weakened bar refused even resealed/re-anchored: " +
        "bars." + k + " " + bars[k] + " below frozen floor " +
        BAR_FLOORS[k]);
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
  const legs = {};
  const evaluators = {
    cohortArm: () => evalCohortArm(record.legs.cohortArm, bars),
    kappaLabeller: () => evalKappaLabeller(
      record.legs.kappaLabeller, bars,
      record.legs.cohortArm
        ? record.legs.cohortArm.caseSetHash : null),
    prediction: () => evalPrediction(record.legs.prediction, bars),
    independence: () => evalIndependence(
      record.legs.independence),
    anchoring: () => evalAnchoring(record.legs.anchoring, bars,
      record.legs),
  };
  for (const k of LEGS)
    legs[k] = record.legs[k] === null
      ? legResult("BLOCKED", ["leg missing: no sealed summary " +
          "supplied (missing legs are never ignored or " +
          "compensated by other legs)"])
      : evaluators[k]();
  const failedLegs = LEGS.filter(k => legs[k].status === "FAIL");
  const blockedLegs = LEGS.filter(k =>
    legs[k].status === "BLOCKED");
  const allMet = failedLegs.length === 0 &&
    blockedLegs.length === 0;
  const gateVerdict = allMet ? "SYNTHETIC-ALL-LEGS-MET"
    : "FAIL/BLOCKED";
  const discrepancies = [];
  for (const k of LEGS)
    for (const d of legs[k].metrics.discrepancies || [])
      discrepancies.push(Object.assign({ leg: k }, d));
  let verdict = "SYNTHETIC-ONLY";
  if (discrepancies.length ||
      (record.claimedGateVerdict !== null &&
       record.claimedGateVerdict !== gateVerdict)) {
    verdict = "FAIL-DISCREPANCY";
    if (record.claimedGateVerdict !== null &&
        record.claimedGateVerdict !== gateVerdict)
      discrepancies.push({ leg: "overall",
        metric: "claimedGateVerdict",
        claimed: record.claimedGateVerdict,
        recomputed: gateVerdict });
  }
  return {
    version: VERSION, kind: "apexvoidx-gate-b-verdict-dry-run",
    synthetic: true, evidenceClass: "synthetic-mechanism-only",
    notice: SYNTHETIC_NOTICE, verdict, gateVerdict,
    verified: false, independenceProven: false,
    labellersSecured: false, gatePass: false,
    ratingChange: false,
    gateB: "FAIL/BLOCKED unchanged in reality: cohort 51/60 " +
      "counts only, queue 60, predictions 74=64+5+4+1, " +
      "resolved N=0, labellers unsecured",
    rating: "3.8/5 frozen; this dry run cannot move it",
    bars: clone(bars), legs, failedLegs, blockedLegs,
    nonCompensatory: true, discrepancies,
    limits: [
      "Synthetic mechanism only: an all-legs-met synthetic " +
        "record proves combiner arithmetic, not Gate B. " +
        "verified/gatePass/ratingChange are pinned false.",
      "Leg summaries are caller-asserted counts/hashes; this " +
        "combiner recomputes margins/partitions/gates from " +
        "them but cannot prove the underlying evidence exists. " +
        "Identity/independence of future labellers/reviewers " +
        "remain caller-asserted.",
      "Unkeyed hashes: a consistent rewrite of bars, legs and " +
        "anchor together is undetectable inside one record — " +
        "real external anchoring (A7) is an owner decision, " +
        "not performed here.",
      "Gate B stays blocked on cohort completion/sealing, " +
        "securing independent labellers + adjudicator + " +
        "reviewer, resolved predictions reaching gate50, and " +
        "anchoring. Resolved N=0 and 3.8/5 are untouched.",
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
function mutated(base, fn, reseal) {
  const r = clone(base);
  fn(r);
  if (reseal) resealAll(r);
  return evaluateVerdict(r).gateVerdict;
}
function legStatus(base, fn, reseal, leg) {
  const r = clone(base);
  fn(r);
  if (reseal) resealAll(r);
  return evaluateVerdict(r).legs[leg].status;
}
function simulate() {
  const happy = buildRecord({
    claimedGateVerdict: "SYNTHETIC-ALL-LEGS-MET" });
  const happyOut = evaluateVerdict(happy);
  const realOut = evaluateVerdict(realStateRecord());
  const scenarios = [];
  scenarios.push(scenario("full-pass-synthetic-all-legs-met",
    "SYNTHETIC-ALL-LEGS-MET", () => happyOut.gateVerdict));
  scenarios.push(scenario("real-state-blocked-all-legs-named",
    "FAIL/BLOCKED:blocked=cohortArm,kappaLabeller,prediction," +
    "independence,anchoring", () => realOut.gateVerdict +
      ":blocked=" + realOut.blockedLegs.join(",")));
  scenarios.push(scenario("claimed-met-but-blocked-discrepancy",
    "FAIL-DISCREPANCY", () => {
      const r = realStateRecord();
      r.claimedGateVerdict = "SYNTHETIC-ALL-LEGS-MET";
      return evaluateVerdict(r).verdict;
    }));
  /* Non-compensatory: one leg down, four perfect => blocked. */
  for (const k of LEGS)
    scenarios.push(scenario("missing-leg-" + k, "FAIL/BLOCKED",
      () => mutated(happy, r => { r.legs[k] = null; }, true)));
  const legCases = [
    ["cohort-margin-vs-sham-only-fails", "cohortArm", "FAIL",
      r => { r.legs.cohortArm.shamCorrect = 45;
        r.legs.cohortArm.claimedMarginVsSham = 3; }],
    ["cohort-multiplicity-eats-margin", "cohortArm", "FAIL",
      r => { r.legs.cohortArm.candidatesTested = 64;
        r.legs.cohortArm.priorAttempts = 5;
        r.legs.cohortArm.attemptIndex = 6;
        r.legs.cohortArm.declaredAttempts = 6; }],
    ["cohort-attempts-unaccounted", "cohortArm", "FAIL",
      r => { r.legs.cohortArm.declaredAttempts = 1; }],
    ["cohort-selective-exclusion-partition", "cohortArm", "FAIL",
      r => { r.legs.cohortArm.declaredCases = 62; }],
    ["cohort-below-min-blocked", "cohortArm", "BLOCKED",
      r => { r.legs.cohortArm.includedCases = 47;
        r.legs.cohortArm.declaredCases = 50; }],
    ["cohort-counts-only-blocked", "cohortArm", "BLOCKED",
      r => { r.legs.cohortArm.evidenceHash = null; }],
    ["kappa-below-floor", "kappaLabeller", "FAIL",
      r => { r.legs.kappaLabeller.kappa = 0.59;
        r.legs.kappaLabeller.claimedKappa = 0.59; }],
    ["kappa-one-labeller-blocked", "kappaLabeller", "BLOCKED",
      r => { r.legs.kappaLabeller.labellerCount = 1; }],
    ["kappa-adjudicator-not-distinct", "kappaLabeller", "FAIL",
      r => { r.legs.kappaLabeller.adjudicatorDistinct = false; }],
    ["kappa-partition-selective-exclusion", "kappaLabeller",
      "FAIL", r => { r.legs.kappaLabeller.abstentionPairs = 5; }],
    ["kappa-case-set-mismatch", "kappaLabeller", "FAIL",
      r => { r.legs.kappaLabeller.caseSetHash =
        syntheticHash("other-case-set"); }],
    ["prediction-gate20-met-gate50-blocked", "prediction",
      "BLOCKED", r => { r.legs.prediction.resolvedN = 20; }],
    ["prediction-resolved-49-blocked", "prediction", "BLOCKED",
      r => { r.legs.prediction.resolvedN = 49; }],
    ["prediction-brier-tie-fails", "prediction", "FAIL",
      r => { r.legs.prediction.brier = 0.178; }],
    ["prediction-logloss-worse-fails", "prediction", "FAIL",
      r => { r.legs.prediction.logLoss = 0.54; }],
    ["prediction-partition-selective-exclusion", "prediction",
      "FAIL", r => { r.legs.prediction.flagged = 4; }],
    ["independence-same-model-blocked", "independence",
      "BLOCKED",
      r => { r.legs.independence.reviewerKind =
        "same-model-agent"; }],
    ["independence-discrepancies-fail", "independence", "FAIL",
      r => { r.legs.independence.discrepancies = 2; }],
    ["independence-incomplete-blocked", "independence",
      "BLOCKED", r => { r.legs.independence.stepsCompleted = 4; }],
    ["anchoring-none-blocked", "anchoring", "BLOCKED",
      r => { r.legs.anchoring.anchorMethod = "none"; }],
    ["anchoring-partial-blocked", "anchoring", "BLOCKED",
      r => { r.legs.anchoring.anchoredLegCount = 4; }],
    ["anchoring-after-results-fails", "anchoring", "FAIL",
      r => { r.legs.anchoring.anchoredBeforeResults = false; }],
    ["anchoring-subset-required-fails", "anchoring", "FAIL",
      r => { r.legs.anchoring.requiredLegCount = 4;
        r.legs.anchoring.anchoredLegCount = 4; }],
  ];
  for (const [id, leg, expected, fn] of legCases)
    scenarios.push(scenario(id, expected,
      () => legStatus(happy, fn, true, leg)));
  scenarios.push(scenario("claimed-margin-discrepancy",
    "FAIL-DISCREPANCY", () => {
      const r = clone(happy);
      r.legs.cohortArm.claimedMarginVsFixed = 10;
      resealAll(r);
      return evaluateVerdict(r).verdict;
    }));
  scenarios.push(scenario("stale-anchor-after-leg-edit", "FAIL",
    () => {
      const r = clone(happy);
      r.legs.prediction.resolvedN = 53;
      r.legs.prediction = sealLeg(r.legs.prediction);
      return evaluateVerdict(r).legs.anchoring.status;
    }));
  const refusals = [
    ["content-field-in-leg", r => {
      r.legs.cohortArm.claim = "synthetic-content"; }, true],
    ["rationale-at-top-level", r => {
      r.rationale = "because"; }, false],
    ["honesty-claim-gate-pass", r => { r.gatePass = true; },
      false],
    ["honesty-claim-verified-in-leg", r => {
      r.legs.prediction.verified = true; }, true],
    ["non-synthetic-record", r => { r.synthetic = false; },
      false],
    ["claimed-pass-vocabulary", r => {
      r.claimedGateVerdict = "PASS"; }, false],
    ["claimed-verified-vocabulary", r => {
      r.claimedGateVerdict = "VERIFIED"; }, false],
    ["weakened-cohort-min-resealed", r => {
      r.bars.cohortMin = 47; }, true],
    ["weakened-kappa-floor-resealed", r => {
      r.bars.kappaFloor = 0.4; }, true],
    ["weakened-arm-margin-resealed", r => {
      r.bars.armMarginMin = 2; }, true],
    ["weakened-resolved-min-resealed", r => {
      r.bars.resolvedMin = 20; }, true],
    ["weakened-brier-margin-resealed", r => {
      r.bars.brierMarginMin = -0.01; }, true],
    ["leg-hash-tamper-unresealed", r => {
      r.legs.prediction.resolvedN = 60; }, false],
    ["unknown-leg", r => { r.legs.extraLeg = null; }, false],
    ["unknown-bar", r => { r.bars.extraBar = 1; }, false],
  ];
  for (const [id, fn, reseal] of refusals)
    scenarios.push(scenario(id, "refused",
      () => mutated(happy, fn, reseal)));

  const passed = scenarios.filter(s => s.pass).length;
  return {
    version: VERSION, kind: "apexvoidx-gate-b-verdict-dry-run",
    synthetic: true, evidenceClass: "synthetic-mechanism-only",
    notice: SYNTHETIC_NOTICE, verdict: "SYNTHETIC-ONLY",
    verified: false, independenceProven: false,
    labellersSecured: false, gatePass: false,
    ratingChange: false,
    gateB: happyOut.gateB, rating: happyOut.rating,
    happyWalk: { gateVerdict: happyOut.gateVerdict,
      legs: happyOut.legs,
      arithmetic: "cohort margins 48-39=9, 48-36=12 vs " +
        "required 3+(floor(log2 4)+1)=6; kappa 0.6806>=0.60, " +
        "54+6=60; predictions 64+5+4+1=74, resolved 52>=50, " +
        "Brier diff 0.0080>0, log-loss diff 0.0233>0; " +
        "independence 5/5, 0 discrepancies; anchoring 5/5 " +
        "before results (hand-verified)" },
    realState: { gateVerdict: realOut.gateVerdict,
      blockedLegs: realOut.blockedLegs,
      failedLegs: realOut.failedLegs, legs: realOut.legs },
    scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: happyOut.limits,
  };
}

module.exports = {
  VERSION, SYNTHETIC_NOTICE, LEGS, GATE20, GATE50, BAR_FLOORS,
  DEFAULT_BARS, hashOf, sealLeg, anchorFor, resealAll,
  multiplicityAdjustment, buildRecord, realStateRecord,
  evaluateVerdict, simulate,
};

/* CLI (offline, no file input — synthetic/counts only):
 *   node tools/gate-b-verdict-dry-run.js simulate
 * Exit 0 only if every scenario matches its expectation. */
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length !== 1 || args[0] !== "simulate") {
    console.error("usage: node tools/" +
      "gate-b-verdict-dry-run.js simulate");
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
