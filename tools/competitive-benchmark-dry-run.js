"use strict";
/* ApexVoidX B68: synthetic competitive-advancement head-to-head
 * evidence dry-run.
 *
 * Why: competitive-advancement claims ("better than X") are
 * where a cherry-picked task set, a rubric tuned per system,
 * unblinded scoring, selectively dropped tasks/comparators, a
 * weakened margin bar, unaccounted attempts, or a comparator
 * win quietly buried would manufacture superiority. No real
 * head-to-head has ever run. This rehearses the evidence
 * combiner fail-closed BEFORE any real run exists, following
 * the B65/B67 pattern.
 *
 * Comparator labels (Hermes / Letta / Perplexity / Elicit) are
 * LABELS ONLY: no external data was fetched, nobody was
 * contacted, those systems did not run, and the synthetic
 * correct-counts assigned to a label in fixtures are invented
 * arithmetic inputs — never measurements of, or claims about,
 * any real product.
 *
 * Rules rehearsed: one sealed task-set hash + one sealed
 * rubric hash identical across every system; blind scoring by
 * >=2 independent scorers (same-model/persona scoring blocks);
 * partitions reconcile exactly (declared = included +
 * excluded; attempted = completed + missing = included;
 * kappa pairs + abstentions = scored = included) so selective
 * task exclusion fails; multiplicity/attempt accounting
 * (required margin = marginMin + floor(log2(candidates)) +
 * priorAttempts); weakened bars refused even resealed and
 * re-anchored; a comparator ahead is reported honestly as
 * comparator-ahead, never averaged or buried; advancement
 * requires beating EVERY comparator by the required margin
 * (non-compensatory — no averaging across comparators).
 *
 * Real state, unchanged (counts only — no cohort/queue claim
 * content opened): cohort 51/60 included, 3 excluded, queue
 * 60, resolved N=0, independent labellers unsecured, no real
 * head-to-head run, rating 3.8/5 FROZEN. realStateRecord()
 * encodes exactly that and must evaluate BLOCKED with named
 * blockers.
 *
 * Honesty pins: best verdict SYNTHETIC-ONLY; verified,
 * superiorityProven, gatePass and ratingChange pinned false.
 * Synthetic/mixed/operator-coded/counts-only evidence is
 * never countable. Same-model work is
 * IMPLEMENTED-UNVERIFIED. Nothing publishes/deploys/pushes,
 * contacts anyone, fetches external data, or spends. */

const hal = require("../site/assets/human-audit-labelling.js");
const ce = require("../site/assets/competitive-engine.js");

const VERSION = "competitive-benchmark-dry-run-v1-2026-12-28";
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B68): comparator names are labels only " +
  "— no external data fetched, nobody contacted, no real " +
  "system ran, and fixture counts are invented arithmetic, " +
  "not measurements of any real product. This validates " +
  "head-to-head evidence combination only — it is not " +
  "VERIFIED, not superiority proven, not a gate pass and " +
  "not a rating change (rating 3.8/5 frozen). Real state " +
  "unchanged: no real head-to-head, labellers unsecured, " +
  "resolved N=0.";
const APEX_LABEL = "apexvoidx";
const COMPARATOR_LABELS = ["hermes", "letta", "perplexity",
  "elicit"];
const ALL_LABELS = [APEX_LABEL].concat(COMPARATOR_LABELS);
const SECTIONS = ["manifest", "scoring", "accounting",
  "anchoring"];
/* Bar limits: stricter allowed, weaker refused even resealed
 * and re-anchored. min = floor, max = ceiling. */
const BAR_LIMITS = Object.freeze({
  taskMin: { min: 48 }, marginMin: { min: 3 },
  kappaFloor: { min: 0.60 }, scorerMin: { min: 2 },
  missingTaskMax: { max: 0 }, droppedTaskMax: { max: 0 },
});
const DEFAULT_BARS = Object.freeze({
  taskMin: 48, marginMin: 3, kappaFloor: 0.60, scorerMin: 2,
  missingTaskMax: 0, droppedTaskMax: 0,
});
const CONTENT_FIELDS = ["claim", "claims", "proposition",
  "passage", "passages", "text", "rationale", "evidence",
  "url", "queue", "cohortCases", "task", "tasks", "prompt",
  "prompts", "output", "outputs", "answer", "answers",
  "grade", "grades", "score", "scores", "gold", "outcome",
  "name", "transcript"];
const HONESTY_CLAIMS = ["verified", "superiorityProven",
  "independenceProven", "labellersSecured", "gatePass",
  "ratingChange", "externalDataFetched", "comparatorsContacted"];
/* Only sealed-counts summaries are countable, and only inside
 * this synthetic rehearsal. */
const EVIDENCE_KINDS = ["sealed-counts", "synthetic", "mixed",
  "operator-coded", "counts-only"];
const SCORER_KINDS = ["synthetic-external-human",
  "same-model-agent", "synthetic-persona", "none"];
const ANCHOR_METHODS = ["synthetic-external-anchor", "none"];
/* Outcome vocabulary is capped: no plain "superior", no
 * PASS/VERIFIED value exists here. */
const OUTCOMES = ["apexvoidx-ahead-synthetic",
  "comparator-ahead-synthetic", "no-advancement-synthetic",
  "blocked", "fail"];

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
        ": benchmark inputs carry sealed counts/hashes only, " +
        "never task, prompt, output or answer material");
    if (HONESTY_CLAIMS.indexOf(k) >= 0 && obj[k] === true)
      fail("refused honesty claim '" + k + ": true' in " + what +
        ": a synthetic dry run is never verified, superiority " +
        "proven, a gate pass or a rating change, and no " +
        "external data was fetched or comparator contacted");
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
function signedOrNull(v, what) {
  if (v !== null && !Number.isInteger(v))
    fail(what + " must be an integer or null");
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
function kindCheck(sec, what) {
  if (EVIDENCE_KINDS.indexOf(sec.evidenceKind) < 0)
    fail(what + ".evidenceKind must be " + EVIDENCE_KINDS.join("|"));
  return sec.evidenceKind === "sealed-counts" ? null
    : "evidenceKind '" + sec.evidenceKind + "' is never " +
      "countable toward competitive advancement (synthetic/" +
      "mixed/operator-coded/counts-only evidence proves " +
      "mechanism at most, never performance)";
}
function multiplicityAdjustment(candidatesTested, priorAttempts) {
  return Math.floor(Math.log2(candidatesTested)) + priorAttempts;
}

/* ---- Sealing / anchoring ---- */
function sealSection(sec, hashField) {
  if (sec === null) return null;
  const s = clone(sec);
  delete s[hashField];
  s[hashField] = hashOf(hashField, s);
  return s;
}
const sealManifest = s => sealSection(s, "manifestHash");
const sealScoring = s => sealSection(s, "scoringHash");
const sealAccounting = s => sealSection(s, "accountingHash");
const sealAnchoring = s => sealSection(s, "anchoringHash");
const sealSystem = s => sealSection(s, "systemHash");
/* Anchor binds bars + every section/system hash; a consistent
 * rewrite replacing the anchor too is undetectable inside one
 * record — real external anchoring (A7, owner decision)
 * exists to prevent exactly that. */
function anchorFor(bars, record) {
  return hashOf("anchor", { bars,
    manifestHash: record.manifest
      ? record.manifest.manifestHash : null,
    systemHashes: (record.systems || []).map(s =>
      s ? s.systemHash : null),
    scoringHash: record.scoring
      ? record.scoring.scoringHash : null,
    accountingHash: record.accounting
      ? record.accounting.accountingHash : null });
}
function resealAll(record) {
  if (record.manifest) record.manifest =
    sealManifest(record.manifest);
  record.systems = (record.systems || []).map(s =>
    s ? sealSystem(s) : s);
  if (record.scoring) record.scoring = sealScoring(record.scoring);
  if (record.accounting) record.accounting =
    sealAccounting(record.accounting);
  if (record.anchoring &&
      record.anchoring.anchorHash !== null) {
    record.anchoring.anchorHash = anchorFor(record.bars, record);
    record.anchoring = sealAnchoring(record.anchoring);
  } else if (record.anchoring) {
    record.anchoring = sealAnchoring(record.anchoring);
  }
  return record;
}

/* ---- Synthetic builders ---- */
function syntheticHash(tag) { return hashOf("synthetic", tag); }
/* Hand-verified full fixture (invented counts, labels only):
 * manifest declared 66 = included 60 + excluded 6, one
 * task-set hash + one rubric hash for every system.
 * Correct of 60: apexvoidx 48, hermes 39 (margin 9), letta
 * 41 (margin 7), perplexity 40 (margin 8), elicit 38
 * (margin 10); min margin 7. Multiplicity floor(log2 4)+1=3;
 * required margin 3+3=6; 7>=6 against EVERY comparator.
 * Scoring blind, 2 scorers, scored 60 = kappaPairs 54 +
 * abstentions 6, agree 43, kappa 0.6806>=0.60.
 * => apexvoidx-ahead-synthetic; superiority still unproven. */
function buildRecord(spec) {
  spec = spec || {};
  const bars = Object.assign({}, DEFAULT_BARS, spec.bars || {});
  const taskSetHash = syntheticHash("task-set");
  const rubricHash = syntheticHash("rubric");
  const correct = { apexvoidx: 48, hermes: 39, letta: 41,
    perplexity: 40, elicit: 38 };
  const record = {
    kind: "apexvoidx-competitive-benchmark", version: VERSION,
    synthetic: true,
    comparatorLabelsStatus: "labels-only-no-external-data",
    bars,
    manifest: {
      evidenceKind: "sealed-counts", preregistered: true,
      declaredTasks: 66, includedTasks: 60, excludedTasks: 6,
      taskSetHash, rubricHash,
      evidenceHash: syntheticHash("manifest-evidence"),
    },
    systems: ALL_LABELS.map(label => ({
      label, evidenceKind: "sealed-counts",
      taskSetHash, rubricHash,
      attemptedTasks: 60, completedTasks: 60, missingTasks: 0,
      correctTasks: correct[label],
      outputSetHash: syntheticHash("outputs-" + label),
      evidenceHash: syntheticHash("system-evidence-" + label),
    })),
    scoring: {
      evidenceKind: "sealed-counts", blinded: true,
      scorerKind: "synthetic-external-human", scorerCount: 2,
      adjudicatorDistinct: true, rolesDistinct: true,
      scoredTasks: 60, kappaPairs: 54, abstentionPairs: 6,
      agree: 43, kappa: 0.6806, claimedKappa: 0.6806,
      taskSetHash, rubricHash,
      evidenceHash: syntheticHash("scoring-evidence"),
    },
    accounting: {
      evidenceKind: "sealed-counts",
      candidatesTested: 4, priorAttempts: 1, attemptIndex: 2,
      declaredAttempts: 2, comparatorsTested: 4,
      tasksDroppedAfterResults: 0, claimedMinMargin: 7,
      evidenceHash: syntheticHash("accounting-evidence"),
    },
    anchoring: {
      evidenceKind: "sealed-counts",
      anchorMethod: "synthetic-external-anchor",
      anchoredBeforeResults: true, anchorHash: null,
      evidenceHash: syntheticHash("anchoring-evidence"),
    },
    claimedOutcome: spec.claimedOutcome || null,
    asOf: "2027-07-01T12:00:00Z",
  };
  for (const k of SECTIONS) {
    if (spec[k]) Object.assign(record[k], spec[k]);
  }
  if (spec.systems) {
    for (const label of Object.keys(spec.systems)) {
      const sys = record.systems.find(s => s.label === label);
      if (!sys) fail("buildRecord unknown system label: " + label);
      if (spec.systems[label] === null)
        record.systems = record.systems.filter(
          s => s.label !== label);
      else Object.assign(sys, spec.systems[label]);
    }
  }
  record.manifest = sealManifest(record.manifest);
  record.systems = record.systems.map(sealSystem);
  record.scoring = sealScoring(record.scoring);
  record.accounting = sealAccounting(record.accounting);
  if (record.anchoring.anchorHash === null &&
      record.anchoring.anchorMethod !== "none")
    record.anchoring.anchorHash = anchorFor(bars, record);
  record.anchoring = sealAnchoring(record.anchoring);
  return record;
}
/* Real state, counts only: no head-to-head has run, so every
 * section is counts-only/null and the outcome is BLOCKED with
 * named blockers. No content, no invented metrics. */
function realStateRecord() {
  const counts = { evidenceKind: "counts-only" };
  const nullSystem = {};
  for (const label of ALL_LABELS)
    nullSystem[label] = Object.assign({}, counts, {
      taskSetHash: null, rubricHash: null, attemptedTasks: null,
      completedTasks: null, missingTasks: null,
      correctTasks: null, outputSetHash: null,
      evidenceHash: null });
  return buildRecord({
    claimedOutcome: "blocked",
    manifest: Object.assign({}, counts, {
      preregistered: null, declaredTasks: null,
      includedTasks: null, excludedTasks: null,
      taskSetHash: null, rubricHash: null, evidenceHash: null }),
    systems: nullSystem,
    scoring: Object.assign({}, counts, {
      blinded: null, scorerKind: "none", scorerCount: 0,
      adjudicatorDistinct: null, rolesDistinct: null,
      scoredTasks: null, kappaPairs: null, abstentionPairs: null,
      agree: null, kappa: null, claimedKappa: null,
      taskSetHash: null, rubricHash: null, evidenceHash: null }),
    accounting: Object.assign({}, counts, {
      candidatesTested: null, priorAttempts: null,
      attemptIndex: null, declaredAttempts: null,
      comparatorsTested: 0, tasksDroppedAfterResults: null,
      claimedMinMargin: null, evidenceHash: null }),
    anchoring: Object.assign({}, counts, {
      anchorMethod: "none", anchoredBeforeResults: null,
      anchorHash: null, evidenceHash: null }),
  });
}

/* ---- Section evaluators: PASS-SYNTHETIC | FAIL | BLOCKED ---- */
function secResult(status, reasons, metrics) {
  return { status, reasons, metrics: metrics || {} };
}
function missingFields(sec, fields) {
  return fields.filter(f => sec[f] === null);
}
function evalManifest(m, bars) {
  allowlist(m, ["evidenceKind", "preregistered", "declaredTasks",
    "includedTasks", "excludedTasks", "taskSetHash",
    "rubricHash", "evidenceHash", "manifestHash"], "manifest");
  boolOrNull(m.preregistered, "manifest.preregistered");
  for (const f of ["declaredTasks", "includedTasks",
      "excludedTasks"])
    countOrNull(m[f], "manifest." + f);
  for (const f of ["taskSetHash", "rubricHash", "evidenceHash"])
    hashOrNull(m[f], "manifest." + f);
  const reasons = [], metrics = {
    declaredTasks: m.declaredTasks,
    includedTasks: m.includedTasks,
    excludedTasks: m.excludedTasks };
  if (m.declaredTasks !== null && m.includedTasks !== null &&
      m.excludedTasks !== null &&
      m.declaredTasks !== m.includedTasks + m.excludedTasks)
    reasons.push("partition does not reconcile: declared " +
      m.declaredTasks + " != included " + m.includedTasks +
      " + excluded " + m.excludedTasks +
      " (selective task exclusion)");
  const kind = kindCheck(m, "manifest");
  const missing = missingFields(m, ["preregistered",
    "declaredTasks", "includedTasks", "excludedTasks",
    "taskSetHash", "rubricHash", "evidenceHash"]);
  if (kind || missing.length)
    return secResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(kind ? [kind] : [])
        .concat(["no real head-to-head run: counts alone " +
          "never pass" + (missing.length ? "; missing " +
            missing.join(", ") : "")]), metrics);
  if (m.preregistered !== true)
    reasons.push("task set/rubric not pre-registered: bars " +
      "fixed after results cannot support advancement");
  if (m.includedTasks < bars.taskMin)
    return secResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(["includedTasks " + m.includedTasks +
        " below taskMin " + bars.taskMin +
        " (task set too small to read)"]), metrics);
  return secResult(reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics);
}
function evalSystem(sys, bars, manifest) {
  const what = "system " + sys.label;
  allowlist(sys, ["label", "evidenceKind", "taskSetHash",
    "rubricHash", "attemptedTasks", "completedTasks",
    "missingTasks", "correctTasks", "outputSetHash",
    "evidenceHash", "systemHash"], what);
  for (const f of ["attemptedTasks", "completedTasks",
      "missingTasks", "correctTasks"])
    countOrNull(sys[f], what + "." + f);
  for (const f of ["taskSetHash", "rubricHash", "outputSetHash",
      "evidenceHash"])
    hashOrNull(sys[f], what + "." + f);
  const reasons = [], metrics = {
    syntheticCorrectTasks: sys.correctTasks,
    attemptedTasks: sys.attemptedTasks,
    completedTasks: sys.completedTasks,
    missingTasks: sys.missingTasks };
  if (sys.attemptedTasks !== null &&
      sys.completedTasks !== null && sys.missingTasks !== null &&
      sys.completedTasks + sys.missingTasks !== sys.attemptedTasks)
    reasons.push("partition does not reconcile: completed " +
      sys.completedTasks + " + missing " + sys.missingTasks +
      " != attempted " + sys.attemptedTasks +
      " (selective task exclusion)");
  if (manifest.includedTasks !== null &&
      sys.attemptedTasks !== null &&
      sys.attemptedTasks !== manifest.includedTasks)
    reasons.push("attemptedTasks " + sys.attemptedTasks +
      " != manifest includedTasks " + manifest.includedTasks +
      " (identical task set violated; selective task exclusion)");
  const kind = kindCheck(sys, what);
  const missing = missingFields(sys, ["taskSetHash", "rubricHash",
    "attemptedTasks", "completedTasks", "missingTasks",
    "correctTasks", "outputSetHash", "evidenceHash"]);
  if (kind || missing.length)
    return secResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(kind ? [kind] : [])
        .concat(["no real head-to-head run for label '" +
          sys.label + "': counts alone never pass" +
          (missing.length ? "; missing " + missing.join(", ")
            : "")]), metrics);
  if (manifest.taskSetHash !== null &&
      sys.taskSetHash !== manifest.taskSetHash)
    reasons.push("taskSetHash differs from manifest: every " +
      "system must face the identical task set");
  if (manifest.rubricHash !== null &&
      sys.rubricHash !== manifest.rubricHash)
    reasons.push("rubricHash differs from manifest: every " +
      "system must be scored under the identical rubric");
  if (sys.missingTasks > bars.missingTaskMax)
    reasons.push("missingTasks " + sys.missingTasks +
      " above missingTaskMax " + bars.missingTaskMax +
      " (incomplete run on the identical task set)");
  if (sys.correctTasks > sys.completedTasks)
    reasons.push("correctTasks exceeds completedTasks");
  return secResult(reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics);
}
function evalScoring(s, bars, manifest) {
  allowlist(s, ["evidenceKind", "blinded", "scorerKind",
    "scorerCount", "adjudicatorDistinct", "rolesDistinct",
    "scoredTasks", "kappaPairs", "abstentionPairs", "agree",
    "kappa", "claimedKappa", "taskSetHash", "rubricHash",
    "evidenceHash", "scoringHash"], "scoring");
  if (SCORER_KINDS.indexOf(s.scorerKind) < 0)
    fail("scoring.scorerKind must be " + SCORER_KINDS.join("|"));
  boolOrNull(s.blinded, "scoring.blinded");
  boolOrNull(s.adjudicatorDistinct, "scoring.adjudicatorDistinct");
  boolOrNull(s.rolesDistinct, "scoring.rolesDistinct");
  for (const f of ["scorerCount", "scoredTasks", "kappaPairs",
      "abstentionPairs", "agree"])
    countOrNull(s[f], "scoring." + f);
  numOrNull(s.kappa, "scoring.kappa", -1, 1);
  numOrNull(s.claimedKappa, "scoring.claimedKappa", -1, 1);
  for (const f of ["taskSetHash", "rubricHash", "evidenceHash"])
    hashOrNull(s[f], "scoring." + f);
  const reasons = [], metrics = { kappa: s.kappa,
    kappaFloor: bars.kappaFloor, scorerCount: s.scorerCount,
    scorerKind: s.scorerKind, blinded: s.blinded };
  if (s.scoredTasks !== null && s.kappaPairs !== null &&
      s.abstentionPairs !== null &&
      s.kappaPairs + s.abstentionPairs !== s.scoredTasks)
    reasons.push("partition does not reconcile: kappaPairs + " +
      "abstentionPairs != scoredTasks (selective task exclusion)");
  if (manifest.includedTasks !== null && s.scoredTasks !== null &&
      s.scoredTasks !== manifest.includedTasks)
    reasons.push("scoredTasks " + s.scoredTasks +
      " != manifest includedTasks " + manifest.includedTasks +
      " (scoring a subset is selective task exclusion)");
  if (s.scorerKind === "none" ||
      (s.scorerCount !== null && s.scorerCount < bars.scorerMin))
    return secResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(["independent labellers/scorers unsecured: " +
        "scorerCount " + s.scorerCount + " of " + bars.scorerMin +
        " (owner route/pay decision pending; nobody contacted)"]),
      metrics);
  if (s.scorerKind === "same-model-agent" ||
      s.scorerKind === "synthetic-persona")
    return secResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(["scorerKind " + s.scorerKind + " is not " +
        "independent blind scoring: same-model agreement is " +
        "not corroboration"]), metrics);
  const kind = kindCheck(s, "scoring");
  const missing = missingFields(s, ["blinded", "scorerCount",
    "adjudicatorDistinct", "rolesDistinct", "scoredTasks",
    "kappaPairs", "abstentionPairs", "agree", "kappa",
    "taskSetHash", "rubricHash", "evidenceHash"]);
  if (kind || missing.length)
    return secResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(kind ? [kind] : [])
        .concat(missing.length ? ["counts alone never pass: " +
          "missing " + missing.join(", ")] : []), metrics);
  if (s.blinded !== true)
    reasons.push("scoring not blinded: scorers who can see " +
      "which system produced an output cannot support " +
      "advancement");
  if (manifest.taskSetHash !== null &&
      s.taskSetHash !== manifest.taskSetHash)
    reasons.push("scoring taskSetHash differs from manifest");
  if (manifest.rubricHash !== null &&
      s.rubricHash !== manifest.rubricHash)
    reasons.push("scoring rubricHash differs from manifest " +
      "(identical rubric violated)");
  if (s.agree > s.kappaPairs)
    reasons.push("agree exceeds kappaPairs");
  const discrepancies = [];
  if (s.claimedKappa !== null &&
      round4(s.claimedKappa) !== round4(s.kappa))
    discrepancies.push({ metric: "kappa",
      claimed: s.claimedKappa, recomputed: s.kappa });
  metrics.discrepancies = discrepancies;
  if (discrepancies.length)
    reasons.push("claimed kappa disagrees with sealed kappa");
  if (s.adjudicatorDistinct !== true)
    reasons.push("adjudicator not distinct from scorers");
  if (s.rolesDistinct !== true)
    reasons.push("scorer/adjudicator/intake/tuner/owner roles " +
      "not pairwise distinct");
  if (s.kappa < bars.kappaFloor)
    reasons.push("kappa " + s.kappa + " below kappaFloor " +
      bars.kappaFloor + " (blind scorers do not agree enough " +
      "to read a margin)");
  return secResult(reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics);
}
function evalAccounting(a, bars) {
  allowlist(a, ["evidenceKind", "candidatesTested",
    "priorAttempts", "attemptIndex", "declaredAttempts",
    "comparatorsTested", "tasksDroppedAfterResults",
    "claimedMinMargin", "evidenceHash", "accountingHash"],
    "accounting");
  for (const f of ["candidatesTested", "priorAttempts",
      "attemptIndex", "declaredAttempts", "comparatorsTested",
      "tasksDroppedAfterResults"])
    countOrNull(a[f], "accounting." + f);
  signedOrNull(a.claimedMinMargin, "accounting.claimedMinMargin");
  hashOrNull(a.evidenceHash, "accounting.evidenceHash");
  const reasons = [], metrics = {
    candidatesTested: a.candidatesTested,
    priorAttempts: a.priorAttempts,
    comparatorsTested: a.comparatorsTested };
  if (a.comparatorsTested !== null &&
      a.comparatorsTested < COMPARATOR_LABELS.length)
    return secResult("BLOCKED", ["comparator set incomplete: " +
      a.comparatorsTested + " of " + COMPARATOR_LABELS.length +
      " comparator labels tested (dropping a comparator is " +
      "cherry-picking; no real head-to-head run)"], metrics);
  const kind = kindCheck(a, "accounting");
  const missing = missingFields(a, ["candidatesTested",
    "priorAttempts", "attemptIndex", "declaredAttempts",
    "comparatorsTested", "tasksDroppedAfterResults",
    "evidenceHash"]);
  if (kind || missing.length)
    return secResult(reasons.length ? "FAIL" : "BLOCKED",
      reasons.concat(kind ? [kind] : [])
        .concat(missing.length ? ["counts alone never pass: " +
          "missing " + missing.join(", ")] : []), metrics);
  if (a.candidatesTested < 1)
    fail("accounting.candidatesTested must be >= 1");
  if (a.comparatorsTested > COMPARATOR_LABELS.length)
    reasons.push("comparatorsTested " + a.comparatorsTested +
      " exceeds the sealed comparator label set (" +
      COMPARATOR_LABELS.length + ")");
  if (a.attemptIndex !== a.priorAttempts + 1 ||
      a.declaredAttempts !== a.priorAttempts + 1)
    reasons.push("attempts not accounted: attemptIndex and " +
      "declaredAttempts must equal priorAttempts + 1 " +
      "(unreported retries manufacture margins)");
  if (a.tasksDroppedAfterResults > bars.droppedTaskMax)
    reasons.push("tasksDroppedAfterResults " +
      a.tasksDroppedAfterResults + " above droppedTaskMax " +
      bars.droppedTaskMax + " (selective task exclusion " +
      "after seeing results)");
  const adj = multiplicityAdjustment(a.candidatesTested,
    a.priorAttempts);
  metrics.multiplicityAdjustment = adj;
  metrics.requiredMargin = bars.marginMin + adj;
  return secResult(reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics);
}
function evalAnchoring(a, bars, record) {
  allowlist(a, ["evidenceKind", "anchorMethod",
    "anchoredBeforeResults", "anchorHash", "evidenceHash",
    "anchoringHash"], "anchoring");
  if (ANCHOR_METHODS.indexOf(a.anchorMethod) < 0)
    fail("anchoring.anchorMethod must be " +
      ANCHOR_METHODS.join("|"));
  boolOrNull(a.anchoredBeforeResults,
    "anchoring.anchoredBeforeResults");
  hashOrNull(a.anchorHash, "anchoring.anchorHash");
  hashOrNull(a.evidenceHash, "anchoring.evidenceHash");
  const metrics = { anchorMethod: a.anchorMethod };
  if (a.anchorMethod === "none")
    return secResult("BLOCKED", ["no external anchoring " +
      "(A7 owner decision pending; unkeyed hashes alone " +
      "cannot prove the manifest predates results)"], metrics);
  const kind = kindCheck(a, "anchoring");
  const missing = missingFields(a, ["anchoredBeforeResults",
    "anchorHash", "evidenceHash"]);
  if (kind || missing.length)
    return secResult("BLOCKED",
      (kind ? [kind] : []).concat(missing.length ?
        ["counts alone never pass: missing " +
          missing.join(", ")] : []), metrics);
  const reasons = [];
  if (a.anchorHash !== anchorFor(bars, record))
    reasons.push("anchorHash does not bind current bars + " +
      "section/system hashes (post-hoc edit under a stale " +
      "anchor)");
  if (a.anchoredBeforeResults !== true)
    reasons.push("anchoring recorded after results");
  return secResult(reasons.length ? "FAIL" : "PASS-SYNTHETIC",
    reasons, metrics);
}

/* ---- Combiner: non-compensatory, comparator wins honest ---- */
function evaluate(record) {
  allowlist(record, ["kind", "version", "synthetic",
    "comparatorLabelsStatus", "bars", "manifest", "systems",
    "scoring", "accounting", "anchoring", "claimedOutcome",
    "asOf"], "benchmark record");
  if (record.kind !== "apexvoidx-competitive-benchmark" ||
      record.version !== VERSION)
    fail("record kind/version must be the B68 benchmark record");
  if (record.synthetic !== true)
    fail("refused non-synthetic record: this combiner " +
      "rehearses head-to-head evidence on synthetic/" +
      "counts-only summaries; it issues no real comparison");
  if (record.comparatorLabelsStatus !==
      "labels-only-no-external-data")
    fail("refused comparatorLabelsStatus '" +
      record.comparatorLabelsStatus + "': comparator names " +
      "are labels only here — no external data was fetched, " +
      "nobody was contacted, and a synthetic record cannot " +
      "establish otherwise");
  if (record.claimedOutcome !== null &&
      OUTCOMES.indexOf(record.claimedOutcome) < 0)
    fail("claimedOutcome refused: vocabulary is capped at " +
      OUTCOMES.join(" | ") + " (no plain superior/PASS/" +
      "VERIFIED value exists)");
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
  if (!Array.isArray(record.systems))
    fail("systems must be an array");
  const labels = record.systems.map(s =>
    plainObject(s) ? s.label : null);
  for (const label of labels) {
    if (ALL_LABELS.indexOf(label) < 0)
      fail("refused unknown system label '" + label +
        "': sealed label set is " + ALL_LABELS.join(", ") +
        " (labels only; adding a comparator is a new " +
        "pre-registration, not an edit)");
    if (labels.indexOf(label) !== labels.lastIndexOf(label))
      fail("refused duplicate system label '" + label + "'");
  }
  const sealChecks = [
    ["manifest", record.manifest, "manifestHash", sealManifest],
    ["scoring", record.scoring, "scoringHash", sealScoring],
    ["accounting", record.accounting, "accountingHash",
      sealAccounting],
    ["anchoring", record.anchoring, "anchoringHash",
      sealAnchoring],
  ];
  for (const [name, sec, field, seal] of sealChecks)
    if (!plainObject(sec) || !isHash(sec[field]) ||
        seal(sec)[field] !== sec[field])
      fail(name + " " + field + " mismatch (summary edited " +
        "after sealing; refused whole)");
  for (const sys of record.systems)
    if (!isHash(sys.systemHash) ||
        sealSystem(sys).systemHash !== sys.systemHash)
      fail("system " + sys.label + " systemHash mismatch " +
        "(summary edited after sealing; refused whole)");

  const sections = {
    manifest: evalManifest(record.manifest, bars),
    scoring: evalScoring(record.scoring, bars, record.manifest),
    accounting: evalAccounting(record.accounting, bars),
    anchoring: evalAnchoring(record.anchoring, bars, record),
  };
  const systems = {};
  for (const sys of record.systems)
    systems[sys.label] = evalSystem(sys, bars, record.manifest);
  const missingLabels = ALL_LABELS.filter(l =>
    labels.indexOf(l) < 0);
  if (missingLabels.length)
    sections.comparatorSet = secResult("BLOCKED",
      ["comparator set incomplete: missing label(s) " +
        missingLabels.join(", ") + " (dropping a comparator " +
        "is cherry-picking; advancement requires every " +
        "sealed comparator)"], { missingLabels });

  const byLabel = {};
  for (const sys of record.systems) byLabel[sys.label] = sys;
  const margins = {};
  let minMargin = null;
  if (byLabel[APEX_LABEL] &&
      byLabel[APEX_LABEL].correctTasks !== null) {
    for (const label of COMPARATOR_LABELS) {
      if (byLabel[label] &&
          byLabel[label].correctTasks !== null) {
        margins[label] = byLabel[APEX_LABEL].correctTasks -
          byLabel[label].correctTasks;
        if (minMargin === null || margins[label] < minMargin)
          minMargin = margins[label];
      }
    }
  }
  const requiredMargin =
    sections.accounting.metrics.requiredMargin !== undefined
      ? sections.accounting.metrics.requiredMargin : null;
  const comparatorWinners = COMPARATOR_LABELS.filter(l =>
    margins[l] !== undefined && margins[l] < 0);
  const allSections = Object.assign({}, sections, systems);
  const failedSections = Object.keys(allSections).filter(k =>
    allSections[k].status === "FAIL");
  const blockedSections = Object.keys(allSections).filter(k =>
    allSections[k].status === "BLOCKED");
  const discrepancies = [];
  for (const k of Object.keys(allSections))
    for (const d of allSections[k].metrics.discrepancies || [])
      discrepancies.push(Object.assign({ section: k }, d));
  if (record.accounting.claimedMinMargin !== null &&
      minMargin !== null &&
      record.accounting.claimedMinMargin !== minMargin)
    discrepancies.push({ section: "accounting",
      metric: "minMargin",
      claimed: record.accounting.claimedMinMargin,
      recomputed: minMargin });

  /* Non-compensatory outcome: any FAIL => fail; else any
   * BLOCKED => blocked; else a comparator ahead is reported
   * as comparator-ahead; else advancement requires the
   * minimum margin (worst comparator) to clear the required
   * margin — strong margins never average away a weak one. */
  let outcome;
  if (failedSections.length) outcome = "fail";
  else if (blockedSections.length) outcome = "blocked";
  else if (comparatorWinners.length)
    outcome = "comparator-ahead-synthetic";
  else if (minMargin !== null && requiredMargin !== null &&
      minMargin >= requiredMargin)
    outcome = "apexvoidx-ahead-synthetic";
  else outcome = "no-advancement-synthetic";

  let verdict = "SYNTHETIC-ONLY";
  if (discrepancies.length ||
      (record.claimedOutcome !== null &&
       record.claimedOutcome !== outcome)) {
    verdict = "FAIL-DISCREPANCY";
    if (record.claimedOutcome !== null &&
        record.claimedOutcome !== outcome)
      discrepancies.push({ section: "overall",
        metric: "claimedOutcome",
        claimed: record.claimedOutcome, recomputed: outcome });
  }
  const blockers = [];
  for (const k of blockedSections)
    for (const r of allSections[k].reasons)
      blockers.push(k + ": " + r);
  return {
    version: VERSION, kind: "apexvoidx-competitive-benchmark-dry-run",
    synthetic: true, evidenceClass: "synthetic-mechanism-only",
    notice: SYNTHETIC_NOTICE, verdict, outcome,
    outcomeReading: outcome === "apexvoidx-ahead-synthetic"
      ? "synthetic fixture clears the required margin against " +
        "every comparator label; superiority is still " +
        "unproven and no real system was measured"
      : outcome === "comparator-ahead-synthetic"
        ? "comparator label(s) " + comparatorWinners.join(", ") +
          " ahead in the synthetic fixture — reported " +
          "honestly, never averaged or buried"
        : outcome === "no-advancement-synthetic"
          ? "no competitive advancement in the synthetic " +
            "fixture (minimum margin does not clear the " +
            "required margin)"
          : outcome === "blocked"
            ? "BLOCKED: named blockers below; no advancement " +
              "reading is possible"
            : "FAIL: evidence rules violated; no advancement " +
              "reading is possible",
    rating: "3.8/5 frozen; this dry run cannot move it",
    comparatorLabels: COMPARATOR_LABELS.slice(),
    comparatorLabelsStatus: "labels-only-no-external-data",
    verified: false, superiorityProven: false,
    independenceProven: false, labellersSecured: false,
    gatePass: false, ratingChange: false,
    bars: clone(bars), sections, systems, margins, minMargin,
    requiredMargin, comparatorWinners,
    failedSections, blockedSections, blockers,
    nonCompensatory: true, discrepancies,
    realWorldBlockers: [
      "no real head-to-head run has occurred (comparator " +
        "names are labels only; no external data fetched, " +
        "nobody contacted)",
      "independent labellers/scorers unsecured",
      "resolved N=0; cohort 51/60 included, 3 excluded, " +
        "queue 60 (counts only)",
      "anchoring undecided (A7); rating 3.8/5 frozen",
    ],
    limits: [
      "Synthetic mechanism only: an apexvoidx-ahead-synthetic " +
        "outcome proves combiner arithmetic on invented " +
        "counts, not performance and not superiority. " +
        "verified/superiorityProven/gatePass/ratingChange " +
        "pinned false; rating stays 3.8/5.",
      "Comparator labels carry no data about any real " +
        "product: fixture counts assigned to a label must " +
        "never be quoted as that product's performance. A " +
        "real run needs owner-approved pre-registration " +
        "(task set, rubric, bars, comparator set) anchored " +
        "before results, plus a lawful, disclosed way to run " +
        "each comparator — none of which exists yet.",
      "Section summaries are caller-asserted counts/hashes; " +
        "the combiner recomputes margins/partitions/gates but " +
        "cannot prove underlying evidence exists or that " +
        "scorers were truly blind/independent. Unkeyed " +
        "hashes: a consistent rewrite of bars, sections and " +
        "anchor is undetectable in one record — real " +
        "anchoring (A7) is an owner decision.",
      "Real blockers unchanged: no real head-to-head, " +
        "labellers unsecured, resolved N=0. Synthetic " +
        "results never move the rating or mark anything " +
        "VERIFIED.",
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
function outcomeOf(base, fn, reseal) {
  const r = clone(base);
  fn(r);
  if (reseal) resealAll(r);
  return evaluate(r).outcome;
}
function sectionStatus(base, fn, reseal, section) {
  const r = clone(base);
  fn(r);
  if (reseal) resealAll(r);
  const out = evaluate(r);
  return (out.sections[section] || out.systems[section]).status;
}
function simulate() {
  const happy = buildRecord({
    claimedOutcome: "apexvoidx-ahead-synthetic" });
  const happyOut = evaluate(happy);
  const realOut = evaluate(realStateRecord());
  const scenarios = [];
  scenarios.push(scenario("full-ahead-synthetic",
    "apexvoidx-ahead-synthetic", () => happyOut.outcome));
  scenarios.push(scenario("real-state-blocked-named",
    "blocked", () => realOut.outcome));
  scenarios.push(scenario("comparator-wins-reported-honestly",
    "comparator-ahead-synthetic:perplexity", () => {
      const r = clone(happy);
      /* perplexity 49 vs apex 48 => margin -1; claimed
       * outcome updated to the honest reading. */
      r.systems.find(s => s.label === "perplexity")
        .correctTasks = 49;
      r.accounting.claimedMinMargin = -1;
      r.claimedOutcome = "comparator-ahead-synthetic";
      resealAll(r);
      const out = evaluate(r);
      return out.outcome + ":" + out.comparatorWinners.join(",");
    }));
  scenarios.push(scenario("claimed-ahead-but-comparator-wins",
    "FAIL-DISCREPANCY", () => {
      const r = clone(happy);
      r.systems.find(s => s.label === "perplexity")
        .correctTasks = 49;
      r.accounting.claimedMinMargin = -1;
      resealAll(r);
      return evaluate(r).verdict;
    }));
  scenarios.push(scenario("tie-is-no-advancement",
    "no-advancement-synthetic", () => outcomeOf(happy, r => {
      r.systems.find(s => s.label === "elicit").correctTasks = 48;
      r.accounting.claimedMinMargin = 0;
      r.claimedOutcome = "no-advancement-synthetic";
    }, true)));
  scenarios.push(scenario("min-margin-near-miss-5-vs-6",
    "no-advancement-synthetic", () => outcomeOf(happy, r => {
      /* letta 43 => margin 5 < required 6; other margins
       * 9/8/10 never compensate. */
      r.systems.find(s => s.label === "letta").correctTasks = 43;
      r.accounting.claimedMinMargin = 5;
      r.claimedOutcome = "no-advancement-synthetic";
    }, true)));
  scenarios.push(scenario("stricter-margin-bar-still-ahead",
    "apexvoidx-ahead-synthetic", () => outcomeOf(happy, r => {
      /* marginMin 4 => required 4+3=7; min margin 7>=7. */
      r.bars.marginMin = 4;
    }, true)));
  scenarios.push(scenario("multiplicity-eats-margin",
    "no-advancement-synthetic", () => outcomeOf(happy, r => {
      /* floor(log2 64)+5=11; required 3+11=14 > min 7. */
      r.accounting.candidatesTested = 64;
      r.accounting.priorAttempts = 5;
      r.accounting.attemptIndex = 6;
      r.accounting.declaredAttempts = 6;
      r.claimedOutcome = "no-advancement-synthetic";
    }, true)));
  scenarios.push(scenario("dropped-comparator-blocked",
    "blocked", () => outcomeOf(happy, r => {
      r.systems = r.systems.filter(s => s.label !== "elicit");
      r.claimedOutcome = "blocked";
    }, true)));
  scenarios.push(scenario("claimed-ahead-but-blocked-real",
    "FAIL-DISCREPANCY", () => {
      const r = realStateRecord();
      r.claimedOutcome = "apexvoidx-ahead-synthetic";
      return evaluate(r).verdict;
    }));
  const sectionCases = [
    ["manifest-selective-exclusion", "manifest", "FAIL",
      r => { r.manifest.declaredTasks = 65; }],
    ["manifest-not-preregistered", "manifest", "FAIL",
      r => { r.manifest.preregistered = false; }],
    ["manifest-47-tasks-blocked", "manifest", "BLOCKED",
      r => { r.manifest.includedTasks = 47;
        r.manifest.declaredTasks = 53; }],
    ["manifest-counts-only-blocked", "manifest", "BLOCKED",
      r => { r.manifest.evidenceKind = "counts-only"; }],
    ["system-task-set-differs", "letta", "FAIL",
      r => { r.systems.find(s => s.label === "letta")
        .taskSetHash = syntheticHash("other-tasks"); }],
    ["system-rubric-differs", "hermes", "FAIL",
      r => { r.systems.find(s => s.label === "hermes")
        .rubricHash = syntheticHash("other-rubric"); }],
    ["system-attempted-subset-exclusion", "elicit", "FAIL",
      r => { const s = r.systems.find(x => x.label === "elicit");
        s.attemptedTasks = 59; s.completedTasks = 59; }],
    ["system-missing-task-fails", "perplexity", "FAIL",
      r => { const s = r.systems.find(
          x => x.label === "perplexity");
        s.completedTasks = 59; s.missingTasks = 1; }],
    ["system-correct-exceeds-completed", "apexvoidx", "FAIL",
      r => { r.systems.find(s => s.label === "apexvoidx")
        .correctTasks = 61; }],
    ["system-synthetic-evidence-blocked", "hermes", "BLOCKED",
      r => { r.systems.find(s => s.label === "hermes")
        .evidenceKind = "synthetic"; }],
    ["system-operator-coded-blocked", "apexvoidx", "BLOCKED",
      r => { r.systems.find(s => s.label === "apexvoidx")
        .evidenceKind = "operator-coded"; }],
    ["scoring-not-blinded", "scoring", "FAIL",
      r => { r.scoring.blinded = false; }],
    ["scoring-same-model-blocked", "scoring", "BLOCKED",
      r => { r.scoring.scorerKind = "same-model-agent"; }],
    ["scoring-persona-blocked", "scoring", "BLOCKED",
      r => { r.scoring.scorerKind = "synthetic-persona"; }],
    ["scoring-one-scorer-blocked", "scoring", "BLOCKED",
      r => { r.scoring.scorerCount = 1; }],
    ["scoring-kappa-0.59-near-miss", "scoring", "FAIL",
      r => { r.scoring.kappa = 0.59;
        r.scoring.claimedKappa = 0.59; }],
    ["scoring-subset-exclusion", "scoring", "FAIL",
      r => { r.scoring.scoredTasks = 59;
        r.scoring.kappaPairs = 53; }],
    ["scoring-rubric-differs", "scoring", "FAIL",
      r => { r.scoring.rubricHash =
        syntheticHash("other-rubric"); }],
    ["scoring-adjudicator-not-distinct", "scoring", "FAIL",
      r => { r.scoring.adjudicatorDistinct = false; }],
    ["accounting-attempts-unaccounted", "accounting", "FAIL",
      r => { r.accounting.declaredAttempts = 1; }],
    ["accounting-dropped-after-results", "accounting", "FAIL",
      r => { r.accounting.tasksDroppedAfterResults = 1; }],
    ["accounting-comparators-incomplete", "accounting",
      "BLOCKED", r => { r.accounting.comparatorsTested = 3; }],
    ["accounting-mixed-evidence-blocked", "accounting",
      "BLOCKED", r => { r.accounting.evidenceKind = "mixed"; }],
    ["anchoring-none-blocked", "anchoring", "BLOCKED",
      r => { r.anchoring.anchorMethod = "none";
        r.anchoring.anchorHash = null; }],
    ["anchoring-after-results-fails", "anchoring", "FAIL",
      r => { r.anchoring.anchoredBeforeResults = false; }],
  ];
  for (const [id, section, expected, fn] of sectionCases)
    scenarios.push(scenario(id, expected,
      () => sectionStatus(happy, fn, true, section)));
  scenarios.push(scenario("claimed-min-margin-discrepancy",
    "FAIL-DISCREPANCY", () => {
      const r = clone(happy);
      r.accounting.claimedMinMargin = 8;
      resealAll(r);
      return evaluate(r).verdict;
    }));
  scenarios.push(scenario("stale-anchor-after-system-edit",
    "FAIL", () => {
      const r = clone(happy);
      const s = r.systems.find(x => x.label === "letta");
      s.correctTasks = 40;
      Object.assign(s, sealSystem(s));
      return evaluate(r).sections.anchoring.status;
    }));
  const refusals = [
    ["content-field-in-system", r => {
      r.systems[0].output = "synthetic-content"; }, true],
    ["content-field-in-manifest", r => {
      r.manifest.prompt = "synthetic-content"; }, true],
    ["honesty-claim-superiority", r => {
      r.superiorityProven = true; }, false],
    ["honesty-claim-contacted", r => {
      r.comparatorsContacted = true; }, false],
    ["non-synthetic-record", r => { r.synthetic = false; },
      false],
    ["claimed-plain-superior-vocabulary", r => {
      r.claimedOutcome = "superior"; }, false],
    ["labels-claimed-fetched", r => {
      r.comparatorLabelsStatus = "external-data-fetched"; },
      false],
    ["weakened-task-min-resealed", r => {
      r.bars.taskMin = 47; }, true],
    ["weakened-margin-min-resealed", r => {
      r.bars.marginMin = 2; }, true],
    ["weakened-kappa-resealed", r => {
      r.bars.kappaFloor = 0.59; }, true],
    ["weakened-scorer-min-resealed", r => {
      r.bars.scorerMin = 1; }, true],
    ["weakened-missing-ceiling-resealed", r => {
      r.bars.missingTaskMax = 1; }, true],
    ["weakened-dropped-ceiling-resealed", r => {
      r.bars.droppedTaskMax = 1; }, true],
    ["system-hash-tamper-unresealed", r => {
      r.systems[0].correctTasks = 60; }, false],
    ["unknown-comparator-label", r => {
      r.systems[1].label = "unknown-label"; }, true],
    ["duplicate-label", r => {
      r.systems[1].label = "letta"; }, true],
    ["unknown-bar", r => { r.bars.extraBar = 1; }, false],
  ];
  for (const [id, fn, reseal] of refusals)
    scenarios.push(scenario(id, "refused",
      () => outcomeOf(happy, fn, reseal)));

  const passed = scenarios.filter(s => s.pass).length;
  return {
    version: VERSION,
    kind: "apexvoidx-competitive-benchmark-dry-run",
    synthetic: true, evidenceClass: "synthetic-mechanism-only",
    notice: SYNTHETIC_NOTICE, verdict: "SYNTHETIC-ONLY",
    verified: false, superiorityProven: false,
    independenceProven: false, labellersSecured: false,
    gatePass: false, ratingChange: false,
    rating: happyOut.rating,
    comparatorLabels: COMPARATOR_LABELS.slice(),
    comparatorLabelsStatus: "labels-only-no-external-data",
    happyWalk: { outcome: happyOut.outcome,
      margins: happyOut.margins, minMargin: happyOut.minMargin,
      requiredMargin: happyOut.requiredMargin,
      arithmetic: "declared 66=60+6; margins vs labels: " +
        "48-39=9, 48-41=7, 48-40=8, 48-38=10; min 7; " +
        "multiplicity floor(log2 4)+1=3; required 3+3=6; " +
        "7>=6 vs every comparator; blind scoring 54+6=60, " +
        "kappa 0.6806>=0.60 (hand-verified; invented counts, " +
        "labels only)" },
    realState: { outcome: realOut.outcome,
      verdict: realOut.verdict, blockers: realOut.blockers,
      blockedSections: realOut.blockedSections,
      failedSections: realOut.failedSections,
      realWorldBlockers: realOut.realWorldBlockers },
    scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: happyOut.limits,
  };
}

module.exports = {
  VERSION, SYNTHETIC_NOTICE, APEX_LABEL, COMPARATOR_LABELS,
  ALL_LABELS, SECTIONS, BAR_LIMITS, DEFAULT_BARS, OUTCOMES,
  hashOf, sealManifest, sealScoring, sealAccounting,
  sealAnchoring, sealSystem, anchorFor, resealAll,
  multiplicityAdjustment, buildRecord, realStateRecord,
  evaluate, simulate,
};

/* CLI (offline, no file input — synthetic/counts only):
 *   node tools/competitive-benchmark-dry-run.js simulate
 * Exit 0 only if every scenario matches its expectation. */
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length !== 1 || args[0] !== "simulate") {
    console.error("usage: node tools/" +
      "competitive-benchmark-dry-run.js simulate");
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
