"use strict";
/* ApexVoidX B53: synthetic independent-reproduction dry run (B7 prep).
 *
 * Why: B19 G5 / B7 require an external reviewer (not the
 * implementer, not a same-model agent) to recompute, from sealed
 * records only, cohort arm scores vs fixed/sham, Brier/log-loss vs
 * locked comparators, calibration ECE, kappa pre-adjudication and
 * gate arithmetic. No such reproduction has happened: B7 is
 * BLOCKED on evidence (cohort 51/60, resolved N=0, labellers
 * unsecured, no independent reviewer secured). This tool rehearses
 * the auditor's side now, offline, on a SYNTHETIC sealed packet
 * generated in-code, so ordering/tamper/weakened-bar failures
 * surface before any real packet exists.
 *
 * The rehearsed protocol, in strict order (out-of-order refused):
 *   1. verify seals   — manifest hashes/counts vs packet sections
 *   2. recompute kappa pre-adjudication (two blind labellers)
 *   3. recompute arm metrics vs fixed and sham
 *   4. recompute Brier/log-loss vs comparator, ECE, gate counts
 *   5. verdict        — claimed vs recomputed, bars, independence
 *
 * Input discipline (fail closed, never silently repaired):
 *  - The sealed packet manifest carries hashes and counts only.
 *    Every field at every level is allowlisted; any content field
 *    (claim, proposition, passage, text, rationale, name, ...)
 *    is refused whole and its value is never echoed. Records are
 *    numeric codes / probabilities only — no text can enter.
 *  - Bars are checked against frozen floors from the B19 draft
 *    proposals (kappa >= 0.60, cohort min 48, resolved min 50,
 *    ECE <= 0.10, non-negative margins, match tolerance <= 1e-6).
 *    A packet whose bars are weaker is refused even if every hash
 *    was recomputed, so the bar cannot be lowered after results.
 *  - Tampered section, missing seal, count/partition mismatch
 *    (selective exclusion), auditor == implementer/labeller/
 *    adjudicator, and any claimed VERIFIED/PASS verdict are
 *    refused. A claimed number that disagrees with recomputation
 *    is NOT refused or hidden: it yields a FAIL-DISCREPANCY
 *    verdict with both numbers reported (B19 G5: discrepancies
 *    are reported, never averaged away).
 *
 * Honesty limits, by construction:
 *  - SYNTHETIC ONLY. The fixture packet, personas and numbers are
 *    generated in-code. A synthetic arithmetic match can never
 *    yield VERIFIED, a B7 pass, a Gate B pass or a rating change;
 *    the verdict vocabulary has no such value and claiming one is
 *    refused. Same-model reproduction is capped NOT-INDEPENDENT.
 *  - Hashes prove internal consistency of the packet as received,
 *    not that it is the original sealed packet: external anchoring
 *    (A7) is not performed here and remains an owner decision.
 *  - No real records were opened: cohort/queue/prediction content
 *    is untouched (counts only: cohort 51/60, resolved N=0).
 *    Labellers and any reproduction reviewer remain unsecured;
 *    nobody is contacted or claimed. Rating stays 3.8/5 frozen;
 *    the frozen grader/scoring is untouched; nothing is
 *    published, pushed or deployed. */

const hal = require("../site/assets/human-audit-labelling.js");
const ce = require("../site/assets/competitive-engine.js");

const VERSION = "reproduction-dry-run-v1-2026-12-28";
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B53): the sealed packet, personas and " +
  "numbers are generated in-code. An arithmetic match here proves " +
  "the reproduction protocol and arithmetic only — it is not " +
  "independent reproduction, not VERIFIED, not a B7 or Gate B " +
  "pass, and not a rating input (rating 3.8/5 frozen). B7 remains " +
  "BLOCKED on evidence: cohort 51/60, resolved N=0, labellers " +
  "unsecured, no independent reviewer secured.";

const STEPS = Object.freeze([
  "verify-seals",
  "recompute-kappa-pre-adjudication",
  "recompute-arm-metrics-vs-fixed-sham",
  "recompute-brier-logloss-vs-comparator",
  "verdict",
]);

/* Frozen bar floors (B19 draft proposals; owner approval still
 * required before real use). A packet may carry stricter bars,
 * never weaker. */
const BAR_FLOORS = Object.freeze({
  kappaFloorMin: 0.60,      /* B19 G4 proposed kappa >= 0.60 */
  cohortMinMin: 48,         /* cohort minimum 48 (target 60) */
  resolvedMinMin: 50,       /* B19 G3 >= 50 resolved */
  eceMaxMax: 0.10,          /* B19 proposed ECE <= 0.10 */
  marginMinMin: 0,          /* must beat fixed/sham/comparator */
  toleranceMax: 1e-6,       /* claimed-vs-recomputed match tol */
});
const EPSILON = 0.001; /* log-loss clip, as B45 / frozen scorer */
const LABEL_CODES = [0, 1, 2]; /* supported/contradicted/uncertain */
const SECTION_KINDS = ["labels", "arms", "predictions", "bars",
  "actors", "claimed"];
const AUDITOR_KINDS = ["external-human", "same-model-agent",
  "synthetic-persona"];
const EXCLUSION_REASONS = ["void", "tie", "source-ineligible",
  "flagged-no-gate-n", "refused-seed", "unresolved"];

function fail(msg) { throw new Error(msg); }
function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function hashOf(tag, value) {
  return ce.sha256Hex(VERSION + ":" + tag + ":" + hal.canonical(value));
}
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
const HEX64 = /^[0-9a-f]{64}$/;

function allowlist(obj, allowed, where) {
  if (!plainObject(obj)) fail(where + " must be an object (refused)");
  for (const k of Object.keys(obj))
    if (allowed.indexOf(k) < 0)
      fail(where + " field refused (hashes/counts/codes only, " +
        "content never enters): " + k);
  for (const k of allowed)
    if (!(k in obj)) fail(where + " missing required field: " + k);
}
function slug(v, where) {
  if (typeof v !== "string" || !SLUG.test(v))
    fail(where + " must be a slug id (free text refused)");
  return v;
}
function count(v, where) {
  if (!Number.isInteger(v) || v < 0)
    fail(where + " must be a non-negative integer count");
  return v;
}
function finite(v, where) {
  if (typeof v !== "number" || !Number.isFinite(v))
    fail(where + " must be a finite number");
  return v;
}

/* ---- Packet shape validation (allowlist at every level) ---- */
function validatePacketShape(p) {
  allowlist(p, ["kind", "version", "synthetic", "manifest",
    "manifestHash", "declared", "sections", "claimedVerdict"],
    "packet");
  if (p.kind !== "apexvoidx-sealed-reproduction-packet" ||
      p.version !== VERSION)
    fail("packet kind/version refused");
  if (p.synthetic !== true)
    fail("dry run accepts synthetic packets only (real records " +
      "are never opened here; refused)");
  if (typeof p.manifestHash !== "string" || !HEX64.test(p.manifestHash))
    fail("manifestHash must be a 64-hex seal (missing seal refused)");
  if (p.claimedVerdict !== null) {
    if (typeof p.claimedVerdict !== "string" ||
        !SLUG.test(p.claimedVerdict))
      fail("claimedVerdict must be null or a slug (refused)");
    if (/verified|pass|b7/.test(p.claimedVerdict))
      fail("claimed VERIFIED/PASS/B7 verdict refused: synthetic " +
        "reproduction can never yield one");
  }
  allowlist(p.declared, ["cohortDeclared", "predictionsDeclared",
    "cohortExcluded", "predictionsExcluded"], "declared");
  count(p.declared.cohortDeclared, "declared.cohortDeclared");
  count(p.declared.predictionsDeclared, "declared.predictionsDeclared");
  for (const key of ["cohortExcluded", "predictionsExcluded"]) {
    if (!Array.isArray(p.declared[key]))
      fail("declared." + key + " must be an array of count entries");
    const seen = new Set();
    for (const e of p.declared[key]) {
      allowlist(e, ["reason", "count"], "declared." + key + " entry");
      if (EXCLUSION_REASONS.indexOf(e.reason) < 0 || seen.has(e.reason))
        fail("exclusion reason refused or duplicated: " + e.reason);
      seen.add(e.reason);
      count(e.count, "exclusion count");
    }
  }
  if (!Array.isArray(p.manifest))
    fail("manifest must be an array (hashes/counts only)");
  const kinds = new Set();
  for (const m of p.manifest) {
    allowlist(m, ["artifactId", "kind", "sha256", "count"],
      "manifest entry");
    slug(m.artifactId, "manifest artifactId");
    if (SECTION_KINDS.indexOf(m.kind) < 0 || kinds.has(m.kind))
      fail("manifest kind refused or duplicated: " + m.kind);
    kinds.add(m.kind);
    if (typeof m.sha256 !== "string" || !HEX64.test(m.sha256))
      fail("manifest seal missing/malformed for " + m.kind +
        " (missing seal refused)");
    count(m.count, "manifest count for " + m.kind);
  }
  for (const k of SECTION_KINDS)
    if (!kinds.has(k))
      fail("manifest missing required seal: " + k +
        " (missing seal refused)");
  allowlist(p.sections, SECTION_KINDS, "sections");
  validateSections(p.sections);
  return p;
}

function validateSections(s) {
  /* labels: numeric code triples [labeller1, labeller2, adjudicated] */
  if (!Array.isArray(s.labels)) fail("sections.labels must be an array");
  for (const row of s.labels) {
    if (!Array.isArray(row) || row.length !== 3 ||
        row.some(c => LABEL_CODES.indexOf(c) < 0))
      fail("label row refused: [code,code,code] with codes 0/1/2 " +
        "only (label text/content never enters)");
  }
  /* arms: verdict codes per arm, aligned with labels rows */
  allowlist(s.arms, ["learning", "fixed", "sham"], "sections.arms");
  for (const arm of ["learning", "fixed", "sham"]) {
    if (!Array.isArray(s.arms[arm]) ||
        s.arms[arm].some(c => LABEL_CODES.indexOf(c) < 0))
      fail("arm " + arm + " refused: verdict codes 0/1/2 only");
  }
  /* predictions: probabilities + outcome only */
  if (!Array.isArray(s.predictions))
    fail("sections.predictions must be an array");
  for (const r of s.predictions) {
    allowlist(r, ["p", "comparatorP", "outcome"], "prediction record");
    for (const k of ["p", "comparatorP"]) {
      finite(r[k], "prediction " + k);
      if (r[k] <= 0 || r[k] >= 1)
        fail("prediction " + k + " outside (0,1) refused");
    }
    if (r.p < 0.02 || r.p > 0.98)
      fail("gate p outside locked grading range [0.02,0.98] refused");
    if (r.outcome !== 0 && r.outcome !== 1)
      fail("prediction outcome must be exactly 0 or 1 (refused)");
  }
  allowlist(s.bars, ["kappaFloor", "cohortMin", "resolvedMin",
    "eceMax", "armMarginMin", "brierMarginMin", "logLossMarginMin",
    "tolerance"], "sections.bars");
  for (const k of Object.keys(s.bars)) finite(s.bars[k], "bars." + k);
  /* Weakened bars refused even with recomputed hashes. */
  if (s.bars.kappaFloor < BAR_FLOORS.kappaFloorMin)
    fail("weakened bar refused: kappaFloor below frozen floor " +
      BAR_FLOORS.kappaFloorMin);
  if (!Number.isInteger(s.bars.cohortMin) ||
      s.bars.cohortMin < BAR_FLOORS.cohortMinMin)
    fail("weakened bar refused: cohortMin below frozen floor " +
      BAR_FLOORS.cohortMinMin);
  if (!Number.isInteger(s.bars.resolvedMin) ||
      s.bars.resolvedMin < BAR_FLOORS.resolvedMinMin)
    fail("weakened bar refused: resolvedMin below frozen floor " +
      BAR_FLOORS.resolvedMinMin);
  if (s.bars.eceMax > BAR_FLOORS.eceMaxMax || s.bars.eceMax < 0)
    fail("weakened bar refused: eceMax above frozen ceiling " +
      BAR_FLOORS.eceMaxMax);
  for (const k of ["armMarginMin", "brierMarginMin",
      "logLossMarginMin"])
    if (s.bars[k] < BAR_FLOORS.marginMinMin)
      fail("weakened bar refused: " + k + " below 0 (must beat " +
        "fixed/sham/comparator, not merely approach them)");
  if (s.bars.tolerance > BAR_FLOORS.toleranceMax ||
      s.bars.tolerance <= 0)
    fail("weakened bar refused: tolerance above frozen ceiling " +
      BAR_FLOORS.toleranceMax);
  allowlist(s.actors, ["implementerId", "auditorId", "auditorKind",
    "labeller1Id", "labeller2Id", "adjudicatorId"], "sections.actors");
  for (const k of ["implementerId", "auditorId", "labeller1Id",
      "labeller2Id", "adjudicatorId"])
    slug(s.actors[k], "actors." + k);
  if (AUDITOR_KINDS.indexOf(s.actors.auditorKind) < 0)
    fail("auditorKind refused: " + s.actors.auditorKind);
  const a = s.actors;
  if (a.labeller1Id === a.labeller2Id ||
      a.adjudicatorId === a.labeller1Id ||
      a.adjudicatorId === a.labeller2Id)
    fail("labeller/adjudicator role collision refused");
  if (a.auditorId === a.implementerId)
    fail("auditor is the implementer: not independent reproduction " +
      "(refused, B19 G5)");
  if (a.auditorId === a.labeller1Id || a.auditorId === a.labeller2Id ||
      a.auditorId === a.adjudicatorId)
    fail("auditor labelled/adjudicated this packet: not independent " +
      "reproduction (refused)");
  allowlist(s.claimed, ["kappa", "rawAgreement", "armAccuracy",
    "brier", "comparatorBrier", "logLoss", "comparatorLogLoss",
    "ece", "cohortN", "resolvedN"], "sections.claimed");
  for (const k of ["kappa", "rawAgreement", "brier",
      "comparatorBrier", "logLoss", "comparatorLogLoss", "ece"])
    finite(s.claimed[k], "claimed." + k);
  allowlist(s.claimed.armAccuracy, ["learning", "fixed", "sham"],
    "claimed.armAccuracy");
  for (const arm of ["learning", "fixed", "sham"])
    finite(s.claimed.armAccuracy[arm], "claimed.armAccuracy." + arm);
  count(s.claimed.cohortN, "claimed.cohortN");
  count(s.claimed.resolvedN, "claimed.resolvedN");
}

/* ---- Recomputation (pure arithmetic on codes/probabilities) ---- */
function recomputeKappa(labels) {
  const n = labels.length;
  if (n === 0) fail("kappa undefined on empty label set (refused)");
  let agree = 0;
  const m1 = [0, 0, 0], m2 = [0, 0, 0];
  for (const [a, b] of labels) {
    if (a === b) agree++;
    m1[a]++; m2[b]++;
  }
  const po = agree / n;
  const pe = (m1[0] * m2[0] + m1[1] * m2[1] + m1[2] * m2[2]) / (n * n);
  if (pe >= 1)
    fail("kappa undefined: single-category marginals (pe=1, refused " +
      "rather than reported as agreement)");
  return { n, agreements: agree, disagreements: n - agree,
    rawAgreement: po, pe, kappa: (po - pe) / (1 - pe) };
}
function recomputeArms(labels, arms) {
  const n = labels.length;
  const out = {};
  for (const arm of ["learning", "fixed", "sham"]) {
    if (arms[arm].length !== n)
      fail("arm " + arm + " length != cohort N (partition refused)");
    let correct = 0;
    for (let i = 0; i < n; i++)
      if (arms[arm][i] === labels[i][2]) correct++;
    out[arm] = { correct, n, accuracy: correct / n };
  }
  out.marginVsFixed = out.learning.accuracy - out.fixed.accuracy;
  out.marginVsSham = out.learning.accuracy - out.sham.accuracy;
  return out;
}
const BUCKETS = [[0.02, 0.20], [0.20, 0.40], [0.40, 0.60],
  [0.60, 0.80], [0.80, 0.98]]; /* B45/B19 fixed buckets */
function recomputeCalibration(predictions) {
  const n = predictions.length;
  if (n === 0)
    fail("Brier/log-loss undefined on empty resolved set (refused, " +
      "never reported as 0.0)");
  let brier = 0, compBrier = 0, ll = 0, compLl = 0;
  const buckets = BUCKETS.map(([lo, hi]) =>
    ({ lo, hi, n: 0, forecastSum: 0, outcomeSum: 0 }));
  for (const r of predictions) {
    brier += (r.p - r.outcome) ** 2;
    compBrier += (r.comparatorP - r.outcome) ** 2;
    const q = Math.min(1 - EPSILON, Math.max(EPSILON, r.p));
    const c = Math.min(1 - EPSILON, Math.max(EPSILON, r.comparatorP));
    ll += -(r.outcome * Math.log(q) +
      (1 - r.outcome) * Math.log(1 - q));
    compLl += -(r.outcome * Math.log(c) +
      (1 - r.outcome) * Math.log(1 - c));
    const b = buckets.find((bk, i) =>
      r.p >= bk.lo && (r.p < bk.hi || i === BUCKETS.length - 1));
    b.n++; b.forecastSum += r.p; b.outcomeSum += r.outcome;
  }
  let ece = 0;
  for (const b of buckets) {
    b.meanForecast = b.n ? b.forecastSum / b.n : null;
    b.observed = b.n ? b.outcomeSum / b.n : null;
    b.gap = b.n ? Math.abs(b.meanForecast - b.observed) : null;
    if (b.n) ece += (b.n / n) * b.gap;
    delete b.forecastSum; delete b.outcomeSum;
  }
  return { n, brier: brier / n, comparatorBrier: compBrier / n,
    logLoss: ll / n, comparatorLogLoss: compLl / n, ece, buckets };
}

/* ---- Auditor session: strict step order, fail closed ---- */
function createSession(packet) {
  const p = validatePacketShape(clone(packet));
  let step = 0;
  const done = {};
  function requireStep(name) {
    if (STEPS[step] !== name)
      fail("out-of-order reproduction refused: step " + name +
        " attempted at stage " + (STEPS[step] || "complete") +
        " (order: " + STEPS.join(" -> ") + ")");
    step++;
  }
  return {
    packet: p,
    verifySeals() {
      requireStep("verify-seals");
      const byKind = {};
      for (const m of p.manifest) byKind[m.kind] = m;
      for (const kind of SECTION_KINDS) {
        const section = p.sections[kind];
        const actualCount = Array.isArray(section) ? section.length
          : kind === "arms" ? section.learning.length : 1;
        if (byKind[kind].count !== actualCount)
          fail("seal count mismatch for " + kind + ": manifest " +
            byKind[kind].count + " vs actual " + actualCount +
            " (selective exclusion / tamper refused)");
        if (byKind[kind].sha256 !== hashOf(kind, section))
          fail("seal hash mismatch for " + kind + " (section edited " +
            "after sealing; refused whole)");
      }
      if (p.manifestHash !== hashOf("manifest", p.manifest))
        fail("manifestHash mismatch (manifest edited after sealing; " +
          "refused whole)");
      /* Partition: declared = included + excluded, exactly. */
      const sum = list => list.reduce((t, e) => t + e.count, 0);
      if (p.declared.cohortDeclared !==
          p.sections.labels.length + sum(p.declared.cohortExcluded))
        fail("cohort partition does not reconcile: declared " +
          p.declared.cohortDeclared + " != included " +
          p.sections.labels.length + " + excluded " +
          sum(p.declared.cohortExcluded) +
          " (selective exclusion refused)");
      if (p.declared.predictionsDeclared !==
          p.sections.predictions.length +
          sum(p.declared.predictionsExcluded))
        fail("prediction partition does not reconcile: declared " +
          p.declared.predictionsDeclared + " != resolved " +
          p.sections.predictions.length + " + excluded " +
          sum(p.declared.predictionsExcluded) +
          " (selective exclusion refused)");
      done.seals = { manifestHash: p.manifestHash,
        sectionsVerified: SECTION_KINDS.slice(),
        cohortN: p.sections.labels.length,
        resolvedN: p.sections.predictions.length };
      return clone(done.seals);
    },
    recomputeKappa() {
      requireStep("recompute-kappa-pre-adjudication");
      done.kappa = recomputeKappa(p.sections.labels);
      return clone(done.kappa);
    },
    recomputeArms() {
      requireStep("recompute-arm-metrics-vs-fixed-sham");
      done.arms = recomputeArms(p.sections.labels, p.sections.arms);
      return clone(done.arms);
    },
    recomputeCalibration() {
      requireStep("recompute-brier-logloss-vs-comparator");
      done.calibration = recomputeCalibration(p.sections.predictions);
      return clone(done.calibration);
    },
    verdict() {
      requireStep("verdict");
      const tol = p.sections.bars.tolerance;
      const c = p.sections.claimed;
      const checks = [
        ["kappa", c.kappa, done.kappa.kappa],
        ["rawAgreement", c.rawAgreement, done.kappa.rawAgreement],
        ["armAccuracy.learning", c.armAccuracy.learning,
          done.arms.learning.accuracy],
        ["armAccuracy.fixed", c.armAccuracy.fixed,
          done.arms.fixed.accuracy],
        ["armAccuracy.sham", c.armAccuracy.sham,
          done.arms.sham.accuracy],
        ["brier", c.brier, done.calibration.brier],
        ["comparatorBrier", c.comparatorBrier,
          done.calibration.comparatorBrier],
        ["logLoss", c.logLoss, done.calibration.logLoss],
        ["comparatorLogLoss", c.comparatorLogLoss,
          done.calibration.comparatorLogLoss],
        ["ece", c.ece, done.calibration.ece],
        ["cohortN", c.cohortN, done.seals.cohortN],
        ["resolvedN", c.resolvedN, done.seals.resolvedN],
      ].map(([metric, claimed, recomputed]) => ({
        metric, claimed, recomputed,
        difference: Math.abs(claimed - recomputed),
        match: Math.abs(claimed - recomputed) <= tol,
      }));
      const discrepancies = checks.filter(x => !x.match);
      const bars = p.sections.bars;
      const barChecks = [
        ["kappa>=floor", done.kappa.kappa >= bars.kappaFloor],
        ["cohortN>=cohortMin", done.seals.cohortN >= bars.cohortMin],
        ["resolvedN>=resolvedMin",
          done.seals.resolvedN >= bars.resolvedMin],
        ["ece<=eceMax", done.calibration.ece <= bars.eceMax],
        ["marginVsFixed>armMarginMin",
          done.arms.marginVsFixed > bars.armMarginMin],
        ["marginVsSham>armMarginMin",
          done.arms.marginVsSham > bars.armMarginMin],
        ["brierBeatsComparator",
          done.calibration.comparatorBrier - done.calibration.brier >
            bars.brierMarginMin],
        ["logLossBeatsComparator",
          done.calibration.comparatorLogLoss -
            done.calibration.logLoss > bars.logLossMarginMin],
      ].map(([bar, met]) => ({ bar, met }));
      const barsMet = barChecks.every(x => x.met);
      const independent =
        p.sections.actors.auditorKind === "external-human";
      /* Verdict vocabulary deliberately has no VERIFIED/PASS/B7
       * value: synthetic arithmetic can never earn one. */
      let verdict;
      if (discrepancies.length > 0) verdict = "FAIL-DISCREPANCY";
      else if (!independent)
        verdict = "ARITHMETIC-MATCH-NOT-INDEPENDENT";
      else if (!barsMet) verdict = "ARITHMETIC-MATCH-BARS-NOT-MET";
      else verdict = "SYNTHETIC-ARITHMETIC-MATCH-ONLY";
      return {
        verdict, synthetic: true,
        evidenceClass: "synthetic-plumbing-only",
        notice: SYNTHETIC_NOTICE,
        stepsCompleted: STEPS.slice(),
        checks, discrepancies, barChecks, barsMet,
        independentAuditor: independent,
        kappa: done.kappa, arms: done.arms,
        calibration: done.calibration, seals: done.seals,
        b7: "BLOCKED (evidence): no independent reproduction has " +
          "happened; cohort 51/60, resolved N=0, labellers " +
          "unsecured, no independent reviewer secured",
        gateB: "FAIL/BLOCKED unchanged",
        rating: "3.8/5 frozen; this dry run cannot move it",
        verified: false, b7Pass: false, ratingChange: false,
      };
    },
  };
}
function runReproduction(packet) {
  const s = createSession(packet);
  s.verifySeals(); s.recomputeKappa(); s.recomputeArms();
  s.recomputeCalibration();
  return s.verdict();
}

/* ---- Synthetic sealed packet (hand-verified arithmetic) ----
 * Cohort 60: adjudicated = labeller1 = 20/20/20 code blocks.
 * Labeller2 flips 6 (2 per class, cyclically; marginals stay
 * 20/20/20): agreement 54/60 = 0.9, pe = 3*(1/3)^2 = 1/3,
 * kappa = (0.9 - 1/3)/(2/3) = 0.85.
 * Arms (wrong = next code cyclically): learning wrong on first
 * 12 -> 48/60 = 0.80; fixed wrong on first 21 -> 39/60 = 0.65;
 * sham wrong on first 24 -> 36/60 = 0.60. Margins +0.15 / +0.20.
 * Predictions 50: five groups of 10, p = .1/.3/.5/.7/.9 with
 * 1/3/5/7/9 ones; comparator p = .2/.4/.5/.6/.8.
 * Engine Brier: group means .09/.21/.25/.21/.09 -> 0.85/5 = 0.17.
 * Comparator Brier: .10/.22/.25/.22/.10 -> 0.89/5 = 0.178.
 * Engine log-loss 0.513008346290525, comparator 0.536324693561845
 * (worked in docs/reproduction-dry-run-b53.md). ECE = 0 exactly:
 * each bucket mean forecast equals observed frequency. */
function syntheticSections() {
  const labels = [];
  for (let i = 0; i < 60; i++) {
    const truth = Math.floor(i / 20);
    const flip = [0, 1, 20, 21, 40, 41].indexOf(i) >= 0;
    labels.push([truth, flip ? (truth + 1) % 3 : truth, truth]);
  }
  const arm = wrongCount => labels.map((row, i) =>
    i < wrongCount ? (row[2] + 1) % 3 : row[2]);
  const predictions = [];
  const groups = [[0.1, 0.2, 1], [0.3, 0.4, 3], [0.5, 0.5, 5],
    [0.7, 0.6, 7], [0.9, 0.8, 9]];
  for (const [p, comparatorP, ones] of groups)
    for (let i = 0; i < 10; i++)
      predictions.push({ p, comparatorP, outcome: i < ones ? 1 : 0 });
  return {
    labels,
    arms: { learning: arm(12), fixed: arm(21), sham: arm(24) },
    predictions,
    bars: { kappaFloor: 0.60, cohortMin: 48, resolvedMin: 50,
      eceMax: 0.10, armMarginMin: 0, brierMarginMin: 0,
      logLossMarginMin: 0, tolerance: 1e-6 },
    actors: { implementerId: "synthetic-implementer",
      auditorId: "synthetic-auditor",
      auditorKind: "synthetic-persona",
      labeller1Id: "synthetic-labeller-1",
      labeller2Id: "synthetic-labeller-2",
      adjudicatorId: "synthetic-adjudicator" },
    claimed: { kappa: 0.85, rawAgreement: 0.9,
      armAccuracy: { learning: 0.8, fixed: 0.65, sham: 0.6 },
      brier: 0.17, comparatorBrier: 0.178,
      logLoss: 0.513008346290525,
      comparatorLogLoss: 0.536324693561845,
      ece: 0, cohortN: 60, resolvedN: 50 },
  };
}
function sealPacket(sections, declared, claimedVerdict) {
  const manifest = SECTION_KINDS.map(kind => ({
    artifactId: "synthetic-" + kind, kind,
    sha256: hashOf(kind, sections[kind]),
    count: Array.isArray(sections[kind]) ? sections[kind].length
      : kind === "arms" ? sections.arms.learning.length : 1,
  }));
  return {
    kind: "apexvoidx-sealed-reproduction-packet",
    version: VERSION, synthetic: true,
    manifest, manifestHash: hashOf("manifest", manifest),
    declared: declared || {
      cohortDeclared: 63,
      cohortExcluded: [{ reason: "source-ineligible", count: 3 }],
      predictionsDeclared: 54,
      predictionsExcluded: [
        { reason: "flagged-no-gate-n", count: 3 },
        { reason: "unresolved", count: 1 }],
    },
    sections, claimedVerdict:
      claimedVerdict === undefined ? null : claimedVerdict,
  };
}
function syntheticPacket() { return sealPacket(syntheticSections()); }

/* ---- Scenario suite ---- */
function scenario(name, expect, fn) {
  try {
    const detail = fn();
    return { name, expect, pass: detail === expect, detail };
  } catch (e) {
    return { name, expect, pass: expect === "refused",
      detail: "refused: " + e.message };
  }
}
function simulate(config) {
  if (config !== undefined) {
    if (!plainObject(config)) fail("config must be an object");
    for (const k of Object.keys(config))
      fail("config field refused (bars/content are never input): " + k);
  }
  const main = runReproduction(syntheticPacket());
  const mutated = fn => {
    const s = syntheticSections(); fn(s); return sealPacket(s);
  };
  const scenarios = [];
  scenarios.push(scenario("main-synthetic-arithmetic-match",
    "ARITHMETIC-MATCH-NOT-INDEPENDENT kappa=0.85 barsMet=true",
    () => main.verdict + " kappa=" + main.kappa.kappa.toFixed(2) +
      " barsMet=" + main.barsMet));
  scenarios.push(scenario("discrepancy-is-fail-reported-not-hidden",
    "FAIL-DISCREPANCY claimed=0.9 recomputed=0.85",
    () => {
      const out = runReproduction(mutated(s => { s.claimed.kappa = 0.9; }));
      const d = out.discrepancies[0];
      return out.verdict + " claimed=" + d.claimed +
        " recomputed=" + d.recomputed.toFixed(2);
    }));
  scenarios.push(scenario("tampered-section-seal-refused", "refused",
    () => {
      const p = syntheticPacket();
      p.sections.labels[0][1] = 2; /* edit after sealing */
      return runReproduction(p).verdict;
    }));
  scenarios.push(scenario("tampered-manifest-refused", "refused",
    () => {
      const p = syntheticPacket();
      p.manifest[0].count = 59;
      return runReproduction(p).verdict;
    }));
  scenarios.push(scenario("missing-seal-refused", "refused", () => {
    const p = syntheticPacket();
    p.manifest = p.manifest.filter(m => m.kind !== "arms");
    p.manifestHash = hashOf("manifest", p.manifest);
    return runReproduction(p).verdict;
  }));
  for (const [name, weaken] of [
      ["weakened-kappa-floor-refused", s => { s.bars.kappaFloor = 0.4; }],
      ["weakened-cohort-min-refused", s => { s.bars.cohortMin = 20; }],
      ["weakened-resolved-min-refused",
        s => { s.bars.resolvedMin = 20; }],
      ["weakened-ece-ceiling-refused", s => { s.bars.eceMax = 0.25; }],
      ["negative-margin-bar-refused",
        s => { s.bars.armMarginMin = -0.05; }],
      ["widened-tolerance-refused", s => { s.bars.tolerance = 0.01; }]])
    scenarios.push(scenario(name, "refused",
      () => runReproduction(mutated(weaken)).verdict));
  scenarios.push(scenario("out-of-order-step-refused", "refused",
    () => {
      const s = createSession(syntheticPacket());
      s.recomputeKappa(); /* before verify-seals */
      return "accepted";
    }));
  scenarios.push(scenario("verdict-before-recompute-refused",
    "refused", () => {
      const s = createSession(syntheticPacket());
      s.verifySeals();
      return s.verdict().verdict;
    }));
  scenarios.push(scenario("auditor-is-implementer-refused", "refused",
    () => runReproduction(mutated(s => {
      s.actors.auditorId = s.actors.implementerId;
    })).verdict));
  scenarios.push(scenario("auditor-is-labeller-refused", "refused",
    () => runReproduction(mutated(s => {
      s.actors.auditorId = s.actors.labeller1Id;
    })).verdict));
  scenarios.push(scenario("same-model-auditor-capped-not-independent",
    "ARITHMETIC-MATCH-NOT-INDEPENDENT",
    () => runReproduction(mutated(s => {
      s.actors.auditorKind = "same-model-agent";
    })).verdict));
  scenarios.push(scenario("selective-exclusion-partition-refused",
    "refused", () => {
      /* Drop 10 cohort rows, reseal everything, keep declared. */
      const s = syntheticSections();
      s.labels = s.labels.slice(0, 50);
      for (const arm of ["learning", "fixed", "sham"])
        s.arms[arm] = s.arms[arm].slice(0, 50);
      return runReproduction(sealPacket(s)).verdict;
    }));
  scenarios.push(scenario("content-field-refused-not-echoed",
    "refused", () => {
      const p = syntheticPacket();
      p.sections.claim = "synthetic-content-must-not-echo";
      return runReproduction(p).verdict;
    }));
  scenarios.push(scenario("claimed-verified-verdict-refused",
    "refused", () => runReproduction(
      sealPacket(syntheticSections(), undefined, "verified")).verdict));
  scenarios.push(scenario("bars-not-met-reported-not-passed",
    "ARITHMETIC-MATCH-NOT-INDEPENDENT barsMet=false",
    () => {
      /* Honest claimed numbers, but learning arm no longer beats
       * fixed: arithmetic reproduces, bar does not met. */
      const s = syntheticSections();
      s.arms.learning = s.labels.map((row, i) =>
        i < 30 ? (row[2] + 1) % 3 : row[2]);
      s.claimed.armAccuracy.learning = 0.5;
      const out = runReproduction(sealPacket(s));
      return out.verdict + " barsMet=" + out.barsMet;
    }));
  scenarios.push(scenario("non-synthetic-packet-refused", "refused",
    () => {
      const p = syntheticPacket(); p.synthetic = false;
      return runReproduction(p).verdict;
    }));
  const passed = scenarios.filter(s => s.pass).length;
  return {
    version: VERSION, kind: "apexvoidx-reproduction-dry-run",
    synthetic: true, evidenceClass: "synthetic-plumbing-only",
    notice: SYNTHETIC_NOTICE, steps: STEPS, barFloors: BAR_FLOORS,
    realState: {
      b7: "BLOCKED (evidence)", cohort: "51/60", resolvedN: 0,
      labellersSecured: false, independentReviewerSecured: false,
      gateB: "FAIL/BLOCKED", rating: "3.8/5 frozen",
    },
    mainWalk: main, scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: [
      "Synthetic plumbing only: no independent reproduction has " +
        "happened, nobody labelled, and same-model work is " +
        "UNVERIFIED, not corroboration.",
      "Hashes prove internal packet consistency, not originality: " +
        "external anchoring (A7) is not performed and remains an " +
        "owner decision; a fully resealed substitute packet is " +
        "caught only by anchoring, declared partitions and bars.",
      "Real B7 still needs: sealed real records (cohort complete " +
        "and labelled, resolved predictions), an external reviewer " +
        "who is neither implementer nor same-model, and owner-" +
        "approved bars (B19 is still a draft).",
      "Nothing was contacted, spent, published, pushed or " +
        "deployed; the frozen grader and 3.8/5 rating are untouched.",
    ],
  };
}

module.exports = {
  VERSION, STEPS, BAR_FLOORS, SYNTHETIC_NOTICE,
  validatePacketShape, createSession, runReproduction,
  recomputeKappa, recomputeArms, recomputeCalibration,
  syntheticSections, sealPacket, syntheticPacket, simulate,
};

/* CLI (offline; synthetic only):
 *   node tools/reproduction-dry-run.js simulate
 *   node tools/reproduction-dry-run.js check <packet.json>
 * Exit 0 = scenarios all as expected / arithmetic match verdict;
 * 1 = FAIL-DISCREPANCY or scenario mismatch; 2 = usage/refused. */
if (require.main === module) {
  const fs = require("node:fs");
  const args = process.argv.slice(2);
  try {
    if (args.length === 1 && args[0] === "simulate") {
      const out = simulate();
      process.stdout.write(JSON.stringify(out, null, 2) + "\n");
      process.exit(out.summary.allPassed ? 0 : 1);
    } else if (args.length === 2 && args[0] === "check") {
      const packet = JSON.parse(fs.readFileSync(args[1], "utf8"));
      const out = runReproduction(packet);
      process.stdout.write(JSON.stringify(out, null, 2) + "\n");
      process.exit(out.verdict === "FAIL-DISCREPANCY" ? 1 : 0);
    } else {
      console.error("usage: node tools/reproduction-dry-run.js " +
        "simulate | check <packet.json>");
      process.exit(2);
    }
  } catch (e) {
    console.error("refused: " + e.message);
    process.exit(2);
  }
}
