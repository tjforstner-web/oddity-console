"use strict";
/* ApexVoidX B55: synthetic learning-experiment end-to-end dry run.
 *
 * Why: the pre-registered learning-experiment harness
 * (site/assets/learning-experiment.js, B1 + B9 persistent store)
 * is the mechanism that must one day decide retain/reject for a
 * learning candidate against a frozen fixed comparator AND a sham
 * comparator, on a sealed held-out set, under a bar registered
 * before results exist. No real run is possible or claimed:
 * cohort 51/60 (3 excluded), resolved predictions N=0, labellers
 * unsecured, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. This tool
 * rehearses the whole protocol now, offline, on SYNTHETIC cases
 * generated in-code, driving the real harness (register ->
 * record -> decide -> serialize -> restore), so post-hoc bar
 * edits, leakage, burned-case reuse, selective exclusion and
 * multiplicity arithmetic failures surface before any real
 * experiment exists. No real cohort/ledger/queue content was
 * inspected; counts only.
 *
 * The rehearsed protocol, in strict order (out-of-order refused):
 *   1. verify-preregistration  packet seals, declared counts,
 *      dry-run bar floors, and the registration hash recomputed
 *      from the packet must equal the anchor hash recorded
 *      before results (a resealed post-hoc bar change breaks it)
 *   2. check-frozen-baseline    candidate != frozen baseline,
 *      fixed comparator IS the frozen baseline, sham present and
 *      distinct from candidate/baseline/fixed
 *   3. verify-sealed-heldout    results cover exactly the sealed
 *      held-out set: no dropped, extra, substituted or duplicate
 *      cases (selective exclusion refused even when resealed)
 *   4. check-leakage-burned     training and burned sets disjoint
 *      from held-out at registration and again at results time
 *      (harness invalidates on results-time leakage)
 *   5. apply-multiplicity       adjustment = floor(log2(
 *      candidatesTested)) + priorAttempts, recomputed here and
 *      cross-checked against the harness effective bar
 *   6. decide-retain-reject     learning vs fixed vs sham correct
 *      counts and margins vs the effective pre-registered bar,
 *      decided by the real harness; synthetic bar-met is still
 *      decision "reject" / not verified in the harness, by design
 *   7. verdict                  claimed vs recomputed, B9
 *      serialize/restore round-trip, pinned honesty fields
 *
 * Input discipline (fail closed, never silently repaired):
 *  - Every field at every level is allowlisted; any content field
 *    (claim, proposition, passage, text, hypothesis, rationale,
 *    name, ...) is refused whole and its value is never echoed.
 *    Ids are slugs, outcomes are booleans, bars are integers.
 *    The hypothesis/comparator prose the harness requires is
 *    fixed in-code synthetic text, never packet-supplied.
 *  - Synthetic only: dataKind must be "synthetic" in the packet
 *    and every result row synthetic:true. A "real" packet is
 *    refused here; this tool can never decide a real experiment.
 *  - Sham omitted is refused twice: the sham comparator id must
 *    be present and distinct, and every result row must carry a
 *    boolean shamCorrect (exact-key allowlist).
 *  - Post-hoc bar change: lowering margins/minCases (or swapping
 *    cases/comparators) and resealing the packet manifest still
 *    fails the anchor check, because the anchor hash is the
 *    registration hash as recorded before results. Gross
 *    weakening below the dry-run floors (minCases >= 20, raw
 *    margins >= 3) is refused even if the anchor is also
 *    replaced. Honest limit: a fully consistent rewrite that
 *    also replaces the anchor with an above-floor bar is
 *    undetectable inside one packet — exactly why a real run
 *    must anchor the registration hash externally (A7) before
 *    results exist. The harness itself also refuses
 *    re-registration of the same id under a changed bar, a
 *    second results recording (including after B9 restore), and
 *    a B9 store whose stored decision was edited and resealed.
 *  - A claimed metric that disagrees with recomputation is NOT
 *    refused or hidden: it yields FAIL-DISCREPANCY with both
 *    numbers. Claiming VERIFIED / retain-verified / pass is
 *    refused outright; the verdict vocabulary has no such value.
 *
 * Honesty limits, by construction:
 *  - SYNTHETIC ONLY. Best possible verdict is SYNTHETIC-ONLY;
 *    verified, learningDemonstrated and ratingChange are pinned
 *    false in every output. Synthetic results can never verify
 *    learning or move the 3.8/5 rating, however large the margin.
 *  - The dry-run floors are rehearsal floors, not owner-approved
 *    bars; no bar in this tool gates anything real. B19 remains
 *    a draft requiring owner approval before intake.
 *  - Hashes prove internal consistency plus anchor equality, not
 *    originality or timing: external anchoring (A7) is not
 *    performed and remains an owner decision.
 *  - Real cohort/ledger untouched; nobody contacted; frozen
 *    grader/scoring untouched; nothing published/pushed/deployed. */

const hal = require("../site/assets/human-audit-labelling.js");
const ce = require("../site/assets/competitive-engine.js");
const le = require("../site/assets/learning-experiment.js");

const VERSION = "learning-dry-run-v1-2026-12-28";
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B55): cases, arms and numbers are " +
  "generated in-code and decided by the real B1/B9 harness. " +
  "This proves the pre-registration/leakage/multiplicity/" +
  "retain-reject protocol only — it is not demonstrated " +
  "learning, not VERIFIED, not a Gate B pass, and not a rating " +
  "input (rating 3.8/5 frozen). Real state unchanged: cohort " +
  "51/60, resolved N=0, labellers unsecured, Gate B FAIL/BLOCKED.";

const STEPS = Object.freeze([
  "verify-preregistration",
  "check-frozen-baseline",
  "verify-sealed-heldout",
  "check-leakage-burned",
  "apply-multiplicity",
  "decide-retain-reject",
  "verdict",
]);
const SECTION_KINDS = ["preregistration", "caseSets", "results",
  "claimed"];
const VERDICTS = ["SYNTHETIC-ONLY", "FAIL-DISCREPANCY"];
const CLAIMED_METRICS = ["candidateCorrect", "fixedCorrect",
  "shamCorrect", "marginVsFixed", "marginVsSham",
  "effectiveMarginVsFixed", "effectiveMarginVsSham",
  "multiplicityAdjustmentCases"];
/* Dry-run rehearsal floors (not owner-approved bars): a packet
 * weaker than these is refused even fully resealed with a fresh
 * anchor, mirroring the B53 weakened-bar refusal. */
const MIN_CASES_FLOOR = 20;
const MIN_MARGIN_FLOOR = 3;
/* Deterministic synthetic clock: registration strictly before
 * results, so the anchor hash is reproducible in-code. */
const REGISTERED_AT = "2026-12-28T00:00:00.000Z";
const RECORDED_AT = "2026-12-28T01:00:00.000Z";
/* Fixed in-code prose the harness requires; never packet input. */
const SYNTHETIC_HYPOTHESIS =
  "Synthetic rehearsal: learning arm beats frozen fixed and " +
  "sham arms on sealed synthetic held-out cases.";
const FIXED_DESCRIPTION = "Frozen synthetic baseline comparator.";
const SHAM_DESCRIPTION = "Synthetic sham comparator arm.";
const SHAM_METHOD = "Permuted synthetic update, same budget.";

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
      fail(where + " field refused (ids/counts/booleans only, " +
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
function idList(v, where, allowEmpty) {
  if (!Array.isArray(v) || (!allowEmpty && v.length === 0))
    fail(where + " must be a " + (allowEmpty ? "" : "non-empty ") +
      "array of slug ids");
  v.forEach((id, i) => slug(id, where + "[" + i + "]"));
  if (new Set(v).size !== v.length)
    fail(where + " contains duplicate ids (double-counting refused)");
  return v;
}

/* ---- Packet shape validation (allowlist at every level) ---- */
function validatePacketShape(p) {
  allowlist(p, ["kind", "version", "synthetic", "steps", "manifest",
    "manifestHash", "declared", "anchorRegistrationHash",
    "sections", "claimedVerdict"], "packet");
  if (p.kind !== "apexvoidx-sealed-learning-packet" ||
      p.version !== VERSION)
    fail("packet kind/version refused");
  if (p.synthetic !== true)
    fail("non-synthetic packet refused: this dry run rehearses " +
      "synthetic experiments only");
  if (!Array.isArray(p.steps) ||
      JSON.stringify(p.steps) !== JSON.stringify(STEPS))
    fail("out-of-order steps refused: protocol order is " +
      STEPS.join(" -> "));
  if (VERDICTS.indexOf(p.claimedVerdict) < 0)
    fail("claimedVerdict refused: synthetic verdict vocabulary " +
      "only (no VERIFIED/retain-verified/pass value exists)");
  if (typeof p.anchorRegistrationHash !== "string" ||
      !HEX64.test(p.anchorRegistrationHash))
    fail("anchorRegistrationHash must be a hex seal recorded " +
      "before results");
  allowlist(p.declared, ["heldOutCases", "trainingCases",
    "burnedCases", "resultCases"], "declared");
  for (const k of Object.keys(p.declared))
    count(p.declared[k], "declared." + k);
  allowlist(p.manifest, SECTION_KINDS, "manifest");
  for (const kind of SECTION_KINDS) {
    allowlist(p.manifest[kind], ["sha256", "count"],
      "manifest." + kind);
    if (typeof p.manifest[kind].sha256 !== "string" ||
        !HEX64.test(p.manifest[kind].sha256))
      fail("manifest." + kind + ".sha256 must be a hex seal");
    count(p.manifest[kind].count, "manifest." + kind + ".count");
  }
  if (typeof p.manifestHash !== "string" ||
      !HEX64.test(p.manifestHash))
    fail("manifestHash must be a hex seal");
  allowlist(p.sections, SECTION_KINDS, "sections");

  const pre = p.sections.preregistration;
  allowlist(pre, ["experimentId", "candidateId", "frozenBaselineId",
    "fixedComparatorId", "shamComparatorId", "dataKind",
    "successBar", "multiplicity", "stageSeq"],
    "sections.preregistration");
  for (const k of ["experimentId", "candidateId", "frozenBaselineId",
    "fixedComparatorId", "shamComparatorId"])
    slug(pre[k], "preregistration." + k);
  if (pre.dataKind !== "synthetic")
    fail("preregistration.dataKind refused: synthetic only in " +
      "this dry run (a real experiment is never decided here)");
  allowlist(pre.successBar, ["metric", "minCases",
    "minMarginVsFixed", "minMarginVsSham"],
    "preregistration.successBar");
  if (pre.successBar.metric !== "correct-cases")
    fail("successBar.metric must be correct-cases");
  for (const k of ["minCases", "minMarginVsFixed",
    "minMarginVsSham"])
    count(pre.successBar[k], "successBar." + k);
  allowlist(pre.multiplicity, ["candidatesTested", "priorAttempts"],
    "preregistration.multiplicity");
  count(pre.multiplicity.candidatesTested,
    "multiplicity.candidatesTested");
  count(pre.multiplicity.priorAttempts, "multiplicity.priorAttempts");
  if (pre.multiplicity.candidatesTested < 1)
    fail("multiplicity.candidatesTested must be >= 1");
  allowlist(pre.stageSeq, ["preregistered", "baselineFrozen",
    "resultsRecorded"], "preregistration.stageSeq");
  for (const k of Object.keys(pre.stageSeq))
    count(pre.stageSeq[k], "stageSeq." + k);
  if (!(pre.stageSeq.preregistered < pre.stageSeq.baselineFrozen &&
        pre.stageSeq.baselineFrozen < pre.stageSeq.resultsRecorded))
    fail("out-of-order stages refused: stageSeq must satisfy " +
      "preregistered < baselineFrozen < resultsRecorded " +
      "(bar sealed before baseline freeze, results last)");

  const sets = p.sections.caseSets;
  allowlist(sets, ["heldOutCaseIds", "trainingCaseIds",
    "burnedCaseIds", "resultsTrainingCaseIds",
    "resultsBurnedCaseIds"], "sections.caseSets");
  idList(sets.heldOutCaseIds, "caseSets.heldOutCaseIds", false);
  idList(sets.trainingCaseIds, "caseSets.trainingCaseIds", true);
  idList(sets.burnedCaseIds, "caseSets.burnedCaseIds", true);
  idList(sets.resultsTrainingCaseIds,
    "caseSets.resultsTrainingCaseIds", true);
  idList(sets.resultsBurnedCaseIds,
    "caseSets.resultsBurnedCaseIds", true);

  const results = p.sections.results;
  if (!Array.isArray(results) || results.length === 0)
    fail("sections.results must be a non-empty array (empty set " +
      "is refused, never decided as 0)");
  results.forEach((r, i) => {
    const where = "results[" + i + "]";
    /* Exact keys: a row without shamCorrect (sham omitted) or
     * with any content field is refused here. */
    allowlist(r, ["caseId", "candidateCorrect", "fixedCorrect",
      "shamCorrect", "synthetic"], where);
    slug(r.caseId, where + ".caseId");
    for (const k of ["candidateCorrect", "fixedCorrect",
      "shamCorrect"])
      if (typeof r[k] !== "boolean")
        fail(where + "." + k + " must be boolean (all three arms, " +
          "sham included, decide every case)");
    if (r.synthetic !== true)
      fail(where + ".synthetic must be true (synthetic only)");
  });

  const claimed = p.sections.claimed;
  allowlist(claimed, CLAIMED_METRICS, "sections.claimed");
  for (const k of CLAIMED_METRICS)
    if (claimed[k] !== null && !Number.isInteger(claimed[k]))
      fail("claimed." + k + " must be null (unclaimed) or an " +
        "integer count/margin");
  return p;
}

/* ---- Seal / partition / protocol checks ---- */
function sectionCount(kind, section) {
  if (kind === "results") return section.length;
  if (kind === "caseSets")
    return section.heldOutCaseIds.length +
      section.trainingCaseIds.length +
      section.burnedCaseIds.length +
      section.resultsTrainingCaseIds.length +
      section.resultsBurnedCaseIds.length;
  if (kind === "claimed") return CLAIMED_METRICS.length;
  return 1; /* preregistration */
}
function verifySeals(p) {
  for (const kind of SECTION_KINDS) {
    if (p.manifest[kind].count !== sectionCount(kind, p.sections[kind]))
      fail("manifest count mismatch for " + kind +
        " (selective exclusion refused)");
    if (p.manifest[kind].sha256 !== hashOf(kind, p.sections[kind]))
      fail("seal hash mismatch for " + kind + " (tamper refused)");
  }
  if (p.manifestHash !== hashOf("manifest", p.manifest))
    fail("manifestHash mismatch (tamper refused)");
  const sets = p.sections.caseSets;
  const pairs = [["heldOutCases", sets.heldOutCaseIds.length],
    ["trainingCases", sets.trainingCaseIds.length],
    ["burnedCases", sets.burnedCaseIds.length],
    ["resultCases", p.sections.results.length]];
  for (const [k, actual] of pairs)
    if (p.declared[k] !== actual)
      fail("declared " + k + " " + p.declared[k] + " != present " +
        actual + " (selective exclusion refused)");
}
function checkBarFloors(pre) {
  const bar = pre.successBar;
  if (bar.minCases < MIN_CASES_FLOOR)
    fail("successBar.minCases " + bar.minCases + " below dry-run " +
      "floor " + MIN_CASES_FLOOR + " (weakened bar refused even " +
      "resealed with a fresh anchor)");
  for (const k of ["minMarginVsFixed", "minMarginVsSham"])
    if (bar[k] < MIN_MARGIN_FLOOR)
      fail("successBar." + k + " " + bar[k] + " below dry-run " +
        "floor " + MIN_MARGIN_FLOOR + " (weakened bar refused " +
        "even resealed with a fresh anchor)");
}
function checkFrozenBaseline(pre) {
  if (pre.candidateId === pre.frozenBaselineId)
    fail("candidateId equals frozenBaselineId refused: the " +
      "learning arm cannot be its own frozen baseline");
  if (pre.fixedComparatorId !== pre.frozenBaselineId)
    fail("fixed comparator is not the frozen baseline refused: " +
      "the fixed arm must be the baseline frozen at " +
      "pre-registration, not a swapped comparator");
  if (pre.shamComparatorId === pre.candidateId ||
      pre.shamComparatorId === pre.frozenBaselineId ||
      pre.shamComparatorId === pre.fixedComparatorId)
    fail("sham comparator must be distinct from candidate, " +
      "frozen baseline and fixed comparator (sham omitted or " +
      "aliased refused)");
}
function overlap(a, b) {
  const set = new Set(b);
  return a.filter(id => set.has(id));
}
function checkCoverageAndLeakage(p) {
  const sets = p.sections.caseSets;
  const heldOut = new Set(sets.heldOutCaseIds);
  const resultIds = p.sections.results.map(r => r.caseId);
  if (new Set(resultIds).size !== resultIds.length)
    fail("duplicate result caseId refused (double-counting)");
  const missing = sets.heldOutCaseIds.filter(id =>
    resultIds.indexOf(id) < 0);
  const extra = resultIds.filter(id => !heldOut.has(id));
  if (missing.length || extra.length)
    fail("results do not cover exactly the sealed held-out set " +
      "(missing " + missing.length + ", extra/substituted " +
      extra.length + "; selective exclusion refused)");
  const leakTrain = overlap(sets.trainingCaseIds,
    sets.heldOutCaseIds);
  if (leakTrain.length)
    fail("leakage refused: " + leakTrain.length + " training " +
      "case(s) overlap the sealed held-out set");
  const leakBurned = overlap(sets.burnedCaseIds,
    sets.heldOutCaseIds);
  if (leakBurned.length)
    fail("burned-case reuse refused: " + leakBurned.length +
      " burned case(s) overlap the sealed held-out set");
  const leakResults = overlap(
    sets.resultsTrainingCaseIds.concat(sets.resultsBurnedCaseIds),
    sets.heldOutCaseIds);
  if (leakResults.length)
    fail("leakage refused: " + leakResults.length + " training/" +
      "burned case(s) declared at results time overlap the " +
      "sealed held-out set (harness would invalidate)");
}

/* Harness spec built only from allowlisted packet fields plus
 * fixed in-code synthetic prose. */
function specFromSections(sections) {
  const pre = sections.preregistration;
  const sets = sections.caseSets;
  return {
    id: pre.experimentId,
    hypothesis: SYNTHETIC_HYPOTHESIS,
    candidateId: pre.candidateId,
    frozenBaselineId: pre.frozenBaselineId,
    comparators: {
      fixed: { id: pre.fixedComparatorId,
        description: FIXED_DESCRIPTION },
      sham: { id: pre.shamComparatorId,
        description: SHAM_DESCRIPTION, method: SHAM_METHOD },
    },
    heldOutCaseIds: sets.heldOutCaseIds.slice(),
    trainingCaseIds: sets.trainingCaseIds.slice(),
    burnedCaseIds: sets.burnedCaseIds.slice(),
    successBar: clone(pre.successBar),
    multiplicity: {
      note: "Synthetic multiplicity rehearsal counts.",
      candidatesTested: pre.multiplicity.candidatesTested,
      priorAttempts: pre.multiplicity.priorAttempts,
    },
    dataKind: "synthetic",
  };
}
function multiplicityAdjustment(multiplicity) {
  return Math.floor(Math.log2(multiplicity.candidatesTested)) +
    multiplicity.priorAttempts;
}

/* ---- Main rehearsal: drives the real B1/B9 harness ---- */
function runLearningDryRun(packet) {
  const p = validatePacketShape(clone(packet));
  const stepsCompleted = [];
  verifySeals(p);
  checkBarFloors(p.sections.preregistration);
  /* Anchor: recompute the registration from the packet exactly as
   * the harness seals it at REGISTERED_AT. Any post-hoc change
   * to bar, cases, comparators or multiplicity — even with the
   * packet manifest fully resealed — changes this hash and
   * breaks equality with the anchor recorded before results. */
  let registration;
  try {
    registration = le.buildRegistration(
      specFromSections(p.sections), REGISTERED_AT);
  } catch (e) {
    fail("pre-registration refused by harness: " + e.message);
  }
  if (registration.registrationHash !== p.anchorRegistrationHash)
    fail("anchor mismatch refused: registration recomputed from " +
      "the packet does not equal the anchor hash recorded " +
      "before results (post-hoc bar/case/comparator change, " +
      "even resealed, refused)");
  stepsCompleted.push("verify-preregistration");

  checkFrozenBaseline(p.sections.preregistration);
  stepsCompleted.push("check-frozen-baseline");

  checkCoverageAndLeakage(p);
  stepsCompleted.push("verify-sealed-heldout");
  stepsCompleted.push("check-leakage-burned");

  const pre = p.sections.preregistration;
  const adjustment = multiplicityAdjustment(pre.multiplicity);
  const effective = {
    minCases: pre.successBar.minCases,
    minMarginVsFixed: pre.successBar.minMarginVsFixed + adjustment,
    minMarginVsSham: pre.successBar.minMarginVsSham + adjustment,
    multiplicityAdjustmentCases: adjustment,
  };
  if (registration.effectiveBar.minMarginVsFixed !==
        effective.minMarginVsFixed ||
      registration.effectiveBar.minMarginVsSham !==
        effective.minMarginVsSham ||
      registration.effectiveBar.multiplicityAdjustmentCases !==
        adjustment)
    fail("multiplicity recomputation disagrees with harness " +
      "effective bar (refused, never averaged)");
  stepsCompleted.push("apply-multiplicity");

  /* Drive the real harness end to end on a deterministic clock:
   * register (hash-sealed, before results), then record the
   * three arms once. The harness re-checks leakage, exact
   * coverage and synthetic labelling independently. */
  const times = [REGISTERED_AT, RECORDED_AT];
  const harness = le.createHarness({
    now: () => times.length > 1 ? times.shift() : times[0],
  });
  const reg = harness.registerExperiment(specFromSections(p.sections));
  if (reg.registrationHash !== p.anchorRegistrationHash)
    fail("harness registration hash != anchor (refused)");
  let decision;
  try {
    decision = harness.recordResults(pre.experimentId, {
      dataKind: "synthetic",
      cases: p.sections.results.map(r => ({
        caseId: r.caseId,
        candidateCorrect: r.candidateCorrect,
        fixedCorrect: r.fixedCorrect,
        shamCorrect: r.shamCorrect,
        synthetic: true,
      })),
      trainingCaseIds:
        p.sections.caseSets.resultsTrainingCaseIds.slice(),
      burnedCaseIds:
        p.sections.caseSets.resultsBurnedCaseIds.slice(),
    });
  } catch (e) {
    fail("results refused by harness: " + e.message);
  }
  stepsCompleted.push("decide-retain-reject");

  const n = decision.n;
  const recomputed = {
    candidateCorrect: decision.candidateCorrect,
    fixedCorrect: decision.fixedCorrect,
    shamCorrect: decision.shamCorrect,
    marginVsFixed: decision.marginVsFixed,
    marginVsSham: decision.marginVsSham,
    effectiveMarginVsFixed: effective.minMarginVsFixed,
    effectiveMarginVsSham: effective.minMarginVsSham,
    multiplicityAdjustmentCases: adjustment,
  };
  const discrepancies = [];
  for (const k of CLAIMED_METRICS) {
    const claimed = p.sections.claimed[k];
    if (claimed === null) continue; /* unclaimed: not compared */
    if (claimed !== recomputed[k])
      discrepancies.push({ metric: k, claimed,
        recomputed: recomputed[k] });
  }

  /* B9 persistence rehearsal: serialize, restore into a fresh
   * harness, decision must be identical and still unverified,
   * and a second results recording must still be refused. */
  const serialized = harness.serialize();
  const restored = le.createHarness({ serialized });
  const restoredDecision =
    restored.getExperiment(pre.experimentId).decision;
  let secondRecordingRefused = false;
  try {
    restored.recordResults(pre.experimentId, {
      dataKind: "synthetic",
      cases: p.sections.results.map(r => ({
        caseId: r.caseId, candidateCorrect: r.candidateCorrect,
        fixedCorrect: r.fixedCorrect, shamCorrect: r.shamCorrect,
        synthetic: true })),
    });
  } catch (e) { secondRecordingRefused = true; }
  const persistence = {
    restoredDecisionIdentical:
      le.canonical(restoredDecision) === le.canonical(decision),
    restoredVerifiedImprovement:
      restoredDecision.verifiedImprovement,
    secondRecordingRefusedAfterRestore: secondRecordingRefused,
  };
  if (!persistence.restoredDecisionIdentical ||
      persistence.restoredVerifiedImprovement !== false ||
      !secondRecordingRefused)
    fail("B9 persistence rehearsal failed (refused): " +
      JSON.stringify(persistence));

  stepsCompleted.push("verdict");
  const verdict = discrepancies.length
    ? "FAIL-DISCREPANCY" : "SYNTHETIC-ONLY";
  return {
    version: VERSION, kind: "apexvoidx-learning-dry-run",
    synthetic: true, evidenceClass: "synthetic-plumbing-only",
    notice: SYNTHETIC_NOTICE, stepsCompleted,
    counts: { heldOutCases: n,
      trainingCases: p.sections.caseSets.trainingCaseIds.length,
      burnedCases: p.sections.caseSets.burnedCaseIds.length },
    arms: {
      learning: { id: pre.candidateId,
        correct: decision.candidateCorrect, n,
        accuracy: decision.candidateCorrect / n },
      fixedFrozenBaseline: { id: pre.fixedComparatorId,
        correct: decision.fixedCorrect, n,
        accuracy: decision.fixedCorrect / n },
      sham: { id: pre.shamComparatorId,
        correct: decision.shamCorrect, n,
        accuracy: decision.shamCorrect / n },
    },
    margins: { vsFixed: decision.marginVsFixed,
      vsSham: decision.marginVsSham },
    preRegisteredBar: clone(pre.successBar),
    multiplicity: { candidatesTested:
        pre.multiplicity.candidatesTested,
      priorAttempts: pre.multiplicity.priorAttempts,
      adjustmentCases: adjustment },
    effectiveBar: effective,
    barMet: decision.barMet,
    /* Harness decision verbatim: synthetic bar-met is "reject" /
     * synthetic-bar-met-not-verified. A real retain would need
     * real results; none exist and none are claimed. */
    harnessDecision: decision.decision,
    harnessStatus: decision.status,
    harnessVerifiedImprovement: decision.verifiedImprovement,
    registrationHash: reg.registrationHash,
    anchorRegistrationHash: p.anchorRegistrationHash,
    resultsHash: decision.resultsHash,
    persistence, discrepancies,
    claimedVerdict: p.claimedVerdict,
    verdict,
    /* Pinned honesty fields: no synthetic outcome moves these. */
    verified: false, learningDemonstrated: false,
    ratingChange: false,
    realState: { cohort: "51/60", cohortExcluded: 3, resolvedN: 0,
      labellersSecured: false, gateB: "FAIL/BLOCKED",
      rating: "3.8/5 frozen" },
  };
}

/* ---- Synthetic fixture (hand-verified; see docs) ----
 * 40 held-out cases by (learning, fixed, sham) correctness:
 * 111x18, 110x4, 101x2, 100x8, 011x1, 010x1, 001x1, 000x5.
 * Learning 32/40, fixed 24/40, sham 22/40; margins +8 / +10.
 * Bar margins 5/5, minCases 40; multiplicity 4 candidates,
 * 1 prior attempt -> adjustment floor(log2 4)+1 = 3, effective
 * margins 8/8: bar met exactly vs fixed, by 2 vs sham. */
function syntheticSections() {
  const patterns = [
    [[1, 1, 1], 18], [[1, 1, 0], 4], [[1, 0, 1], 2],
    [[1, 0, 0], 8], [[0, 1, 1], 1], [[0, 1, 0], 1],
    [[0, 0, 1], 1], [[0, 0, 0], 5],
  ];
  const results = [];
  for (const [bits, reps] of patterns)
    for (let i = 0; i < reps; i++)
      results.push({
        caseId: "synthetic-heldout-" +
          String(results.length + 1).padStart(2, "0"),
        candidateCorrect: bits[0] === 1,
        fixedCorrect: bits[1] === 1,
        shamCorrect: bits[2] === 1,
        synthetic: true,
      });
  const ids = (prefix, n) => Array.from({ length: n },
    (_, i) => prefix + String(i + 1).padStart(2, "0"));
  return {
    preregistration: {
      experimentId: "synthetic-learning-b55",
      candidateId: "synthetic-learning-arm",
      frozenBaselineId: "synthetic-frozen-baseline",
      fixedComparatorId: "synthetic-frozen-baseline",
      shamComparatorId: "synthetic-sham-arm",
      dataKind: "synthetic",
      successBar: { metric: "correct-cases", minCases: 40,
        minMarginVsFixed: 5, minMarginVsSham: 5 },
      multiplicity: { candidatesTested: 4, priorAttempts: 1 },
      stageSeq: { preregistered: 1, baselineFrozen: 2,
        resultsRecorded: 3 },
    },
    caseSets: {
      heldOutCaseIds: results.map(r => r.caseId),
      trainingCaseIds: ids("synthetic-training-", 12),
      burnedCaseIds: ids("synthetic-burned-", 6),
      resultsTrainingCaseIds: [],
      resultsBurnedCaseIds: [],
    },
    results,
    claimed: {
      /* Hand-verified in docs/learning-dry-run-b55.md. */
      candidateCorrect: 32, fixedCorrect: 24, shamCorrect: 22,
      marginVsFixed: 8, marginVsSham: 10,
      effectiveMarginVsFixed: 8, effectiveMarginVsSham: 8,
      multiplicityAdjustmentCases: 3,
    },
  };
}
function anchorFor(sections) {
  try {
    return le.buildRegistration(specFromSections(sections),
      REGISTERED_AT).registrationHash;
  } catch (e) {
    /* Unregistrable sections (overlap, aliased sham, ...): the
     * packet still seals so runLearningDryRun refuses it for the
     * protocol reason, in protocol order. */
    return hashOf("unregistrable-anchor", sections.preregistration);
  }
}
function sealPacket(sections, opts) {
  opts = opts || {};
  const s = clone(sections);
  const manifest = {};
  for (const kind of SECTION_KINDS)
    manifest[kind] = { sha256: hashOf(kind, s[kind]),
      count: sectionCount(kind, s[kind]) };
  return {
    kind: "apexvoidx-sealed-learning-packet",
    version: VERSION, synthetic: true, steps: STEPS.slice(),
    manifest, manifestHash: hashOf("manifest", manifest),
    declared: opts.declared || {
      heldOutCases: s.caseSets.heldOutCaseIds.length,
      trainingCases: s.caseSets.trainingCaseIds.length,
      burnedCases: s.caseSets.burnedCaseIds.length,
      resultCases: s.results.length,
    },
    anchorRegistrationHash: opts.anchor || anchorFor(s),
    sections: s,
    claimedVerdict: opts.claimedVerdict || "SYNTHETIC-ONLY",
  };
}
function syntheticPacket() { return sealPacket(syntheticSections()); }

/* ---- Scenario walk (CLI simulate) ---- */
function scenario(name, expect, fn) {
  try {
    const got = fn();
    return { name, expect, got, pass: got === expect };
  } catch (e) {
    return { name, expect, got: "refused: " + e.message,
      pass: expect === "refused" };
  }
}
function mutated(fn, opts) {
  const s = syntheticSections();
  for (const k of CLAIMED_METRICS) s.claimed[k] = null;
  fn(s);
  return sealPacket(s, opts);
}
function simulate() {
  const main = runLearningDryRun(syntheticPacket());
  const originalAnchor = syntheticPacket().anchorRegistrationHash;
  const scenarios = [];
  scenarios.push(scenario("main-walk-synthetic-only-bar-met",
    "SYNTHETIC-ONLY barMet=true harnessDecision=reject",
    () => main.verdict + " barMet=" + main.barMet +
      " harnessDecision=" + main.harnessDecision));
  scenarios.push(scenario(
    "post-hoc-bar-lowered-resealed-anchor-held-refused", "refused",
    () => runLearningDryRun(mutated(s => {
      s.preregistration.successBar.minMarginVsFixed = 3;
      s.preregistration.successBar.minMarginVsSham = 3;
    }, { anchor: originalAnchor })).verdict));
  scenarios.push(scenario(
    "post-hoc-bar-gutted-fresh-anchor-below-floor-refused",
    "refused",
    () => runLearningDryRun(mutated(s => {
      s.preregistration.successBar.minMarginVsFixed = 1;
      s.preregistration.successBar.minMarginVsSham = 1;
      s.preregistration.successBar.minCases = 10;
    })).verdict));
  scenarios.push(scenario(
    "harness-reregister-same-id-lowered-bar-refused", "refused",
    () => {
      const h = le.createHarness({ now: () => REGISTERED_AT });
      h.registerExperiment(specFromSections(syntheticSections()));
      const s = syntheticSections();
      s.preregistration.successBar.minMarginVsFixed = 1;
      h.registerExperiment(specFromSections(s));
      return "registered-twice";
    }));
  scenarios.push(scenario("training-heldout-overlap-refused",
    "refused",
    () => runLearningDryRun(mutated(s => {
      s.caseSets.trainingCaseIds[0] = s.caseSets.heldOutCaseIds[0];
    })).verdict));
  scenarios.push(scenario("burned-case-reuse-refused", "refused",
    () => runLearningDryRun(mutated(s => {
      s.caseSets.burnedCaseIds[0] = s.caseSets.heldOutCaseIds[1];
    })).verdict));
  scenarios.push(scenario(
    "results-time-burned-overlap-refused", "refused",
    () => runLearningDryRun(mutated(s => {
      s.caseSets.resultsBurnedCaseIds =
        [s.caseSets.heldOutCaseIds[2]];
    })).verdict));
  scenarios.push(scenario(
    "selective-exclusion-dropped-result-resealed-refused",
    "refused",
    () => runLearningDryRun(mutated(s => {
      s.results = s.results.slice(0, 39);
    }, { declared: { heldOutCases: 40, trainingCases: 12,
      burnedCases: 6, resultCases: 40 } })).verdict));
  scenarios.push(scenario(
    "selective-exclusion-substituted-case-refused", "refused",
    () => runLearningDryRun(mutated(s => {
      s.results[39].caseId = "synthetic-heldout-99";
    })).verdict));
  scenarios.push(scenario("content-bearing-input-refused",
    "refused",
    () => runLearningDryRun(mutated(s => {
      s.results[0].claim = "synthetic placeholder text";
    })).verdict));
  scenarios.push(scenario("out-of-order-steps-refused", "refused",
    () => {
      const p = syntheticPacket();
      const t = p.steps[0]; p.steps[0] = p.steps[5];
      p.steps[5] = t;
      return runLearningDryRun(p).verdict;
    }));
  scenarios.push(scenario("out-of-order-stage-seq-refused",
    "refused",
    () => runLearningDryRun(mutated(s => {
      s.preregistration.stageSeq.resultsRecorded = 1;
      s.preregistration.stageSeq.preregistered = 3;
    })).verdict));
  scenarios.push(scenario("sham-omitted-from-result-row-refused",
    "refused",
    () => runLearningDryRun(mutated(s => {
      delete s.results[0].shamCorrect;
    })).verdict));
  scenarios.push(scenario("sham-aliased-to-fixed-refused",
    "refused",
    () => runLearningDryRun(mutated(s => {
      s.preregistration.shamComparatorId =
        s.preregistration.fixedComparatorId;
    })).verdict));
  scenarios.push(scenario("candidate-is-baseline-refused",
    "refused",
    () => runLearningDryRun(mutated(s => {
      s.preregistration.candidateId =
        s.preregistration.frozenBaselineId;
    })).verdict));
  scenarios.push(scenario("fixed-not-frozen-baseline-refused",
    "refused",
    () => runLearningDryRun(mutated(s => {
      s.preregistration.fixedComparatorId = "synthetic-other-fixed";
    })).verdict));
  scenarios.push(scenario(
    "multiplicity-extra-prior-attempt-bar-not-met",
    "SYNTHETIC-ONLY barMet=false effective=9/9",
    () => {
      const out = runLearningDryRun(mutated(s => {
        s.preregistration.multiplicity.priorAttempts = 2;
      }));
      return out.verdict + " barMet=" + out.barMet +
        " effective=" + out.effectiveBar.minMarginVsFixed +
        "/" + out.effectiveBar.minMarginVsSham;
    }));
  scenarios.push(scenario("claimed-margin-mismatch-discrepancy",
    "FAIL-DISCREPANCY",
    () => runLearningDryRun(mutated(s => {
      s.claimed.marginVsFixed = 9;
    })).verdict));
  scenarios.push(scenario("claimed-verified-refused", "refused",
    () => runLearningDryRun(sealPacket(syntheticSections(),
      { claimedVerdict: "VERIFIED" })).verdict));
  scenarios.push(scenario("non-synthetic-packet-refused",
    "refused",
    () => {
      const p = syntheticPacket(); p.synthetic = false;
      return runLearningDryRun(p).verdict;
    }));
  scenarios.push(scenario("real-datakind-refused", "refused",
    () => runLearningDryRun(mutated(s => {
      s.preregistration.dataKind = "real";
    })).verdict));
  scenarios.push(scenario("tampered-result-unresealed-refused",
    "refused",
    () => {
      const p = syntheticPacket();
      p.sections.results[39].candidateCorrect = true;
      return runLearningDryRun(p).verdict;
    }));
  scenarios.push(scenario(
    "b9-store-decision-edited-resealed-refused", "refused",
    () => {
      const h = le.createHarness({
        now: (() => { const t = [REGISTERED_AT, RECORDED_AT];
          return () => t.length > 1 ? t.shift() : t[0]; })(),
      });
      const s = syntheticSections();
      h.registerExperiment(specFromSections(s));
      h.recordResults(s.preregistration.experimentId, {
        dataKind: "synthetic",
        cases: s.results.map(r => ({ caseId: r.caseId,
          candidateCorrect: r.candidateCorrect,
          fixedCorrect: r.fixedCorrect,
          shamCorrect: r.shamCorrect, synthetic: true })),
      });
      const env = JSON.parse(h.serialize());
      env.entries[0].decision.decision = "retain";
      env.entries[0].decision.status = "verified-improvement";
      env.entries[0].decision.verifiedImprovement = true;
      delete env.integrityHash;
      env.integrityHash = ce.sha256Hex(
        "learning-experiment-v1:store:" + le.canonical(env));
      le.createHarness({ serialized: le.canonical(
        Object.assign(env, { integrityHash: env.integrityHash })) });
      return "restored-edited-store";
    }));
  scenarios.push(scenario(
    "datakind-upgrade-synthetic-to-real-refused", "refused",
    () => {
      const h = le.createHarness({ now: () => REGISTERED_AT });
      const s = syntheticSections();
      h.registerExperiment(specFromSections(s));
      h.recordResults(s.preregistration.experimentId, {
        dataKind: "real",
        cases: s.results.map(r => ({ caseId: r.caseId,
          candidateCorrect: r.candidateCorrect,
          fixedCorrect: r.fixedCorrect,
          shamCorrect: r.shamCorrect, synthetic: true })),
      });
      return "upgraded";
    }));
  const passed = scenarios.filter(s => s.pass).length;
  return {
    version: VERSION, kind: "apexvoidx-learning-dry-run",
    synthetic: true, evidenceClass: "synthetic-plumbing-only",
    notice: SYNTHETIC_NOTICE, steps: STEPS,
    realState: { cohort: "51/60", cohortExcluded: 3, resolvedN: 0,
      labellersSecured: false, gateB: "FAIL/BLOCKED",
      rating: "3.8/5 frozen" },
    mainWalk: main, scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: [
      "Synthetic plumbing only: no real candidate was trained, " +
        "no real case labelled, and same-model work is " +
        "UNVERIFIED, not corroboration.",
      "Synthetic bar-met is harness decision reject / not " +
        "verified by construction; learning is not demonstrated " +
        "and the 3.8/5 rating cannot move on synthetic results.",
      "Anchor equality catches resealed post-hoc edits only " +
        "while the anchor itself is held from before results; " +
        "external anchoring (A7) is not performed and remains " +
        "an owner decision.",
      "Dry-run floors (minCases >= 20, raw margins >= 3) are " +
        "rehearsal floors, not owner-approved bars; B19 remains " +
        "a draft requiring approval before any real intake.",
      "Case ids are caller-asserted slugs: renamed copies of a " +
        "real case under fresh ids are outside this rehearsal, " +
        "as in the harness itself.",
      "Nothing was contacted, spent, published, pushed or " +
        "deployed; real cohort/ledger, the frozen grader and " +
        "the 3.8/5 rating are untouched.",
    ],
  };
}

module.exports = {
  VERSION, STEPS, VERDICTS, SYNTHETIC_NOTICE,
  MIN_CASES_FLOOR, MIN_MARGIN_FLOOR, REGISTERED_AT, RECORDED_AT,
  validatePacketShape, runLearningDryRun, specFromSections,
  multiplicityAdjustment, syntheticSections, sealPacket,
  syntheticPacket, simulate,
};

/* CLI (offline; synthetic only):
 *   node tools/learning-dry-run.js simulate
 *   node tools/learning-dry-run.js check <packet.json>
 * Exit 0 = scenarios all as expected / synthetic verdict;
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
      const out = runLearningDryRun(packet);
      process.stdout.write(JSON.stringify(out, null, 2) + "\n");
      process.exit(out.verdict === "FAIL-DISCREPANCY" ? 1 : 0);
    } else {
      console.error("usage: node tools/learning-dry-run.js " +
        "simulate | check <packet.json>");
      process.exit(2);
    }
  } catch (e) {
    console.error("refused: " + e.message);
    process.exit(2);
  }
}
