"use strict";
/* ApexVoidX B61: synthetic cohort arm-execution dry-run validator.
 *
 * Why: B43 rehearsed cohort sealing up to arm-output release,
 * B53 rehearsed independent reproduction of sealed arithmetic,
 * and B55 rehearsed the learning-experiment retain/reject
 * protocol. None of them validates the cohort ARM-EXECUTION
 * stage itself: the moment the learning/fixed/sham arms actually
 * run over the sealed cohort case set. That stage is where
 * order violations (arms run before labels/kappa/adjudication
 * are sealed), label leakage to the arm runner, selective
 * exclusion per arm, unaccounted re-runs and post-hoc bar
 * weakening would corrupt a real Gate B read. This tool
 * rehearses that stage now, offline and fail-closed, on
 * SYNTHETIC cases generated in-code.
 *
 * Real state, unchanged: cohort 51/60 included, 3 excluded,
 * queue 60 (counts only — no real claim content inspected,
 * labelled, scored or echoed), resolved predictions N=0,
 * independent labellers unsecured (nobody contacted, nothing
 * spent), Gate B FAIL/BLOCKED, rating 3.8/5 frozen, frozen
 * grader/scoring untouched, nothing published or deployed.
 *
 * Protocol validated, in strict hash-bound order (any other
 * order refused, even fully resealed):
 *   1. case-list-frozen      included/excluded partition sealed
 *   2. labels-sealed         both labellers' codes, bound to 1
 *   3. kappa-computed        agreement/kappa from sealed labels,
 *                            bound to 2 (pre-adjudication)
 *   4. adjudication-sealed   adjudicated codes, bound to 3
 *   5. arm-run-learning      bound to 4 + identical case-set hash
 *   6. arm-run-fixed         bound to 4 + identical case-set hash
 *   7. arm-run-sham          bound to 4 + identical case-set hash
 *   8. scoring-verdict       bound to 5+6+7; margins vs fixed
 *                            AND vs sham both required
 * Each stage record carries {stage, seq, prevHash, stageHash};
 * seq must strictly increase in exactly this order and every
 * hash is recomputed from the sections, so an arm run placed
 * before label sealing, kappa or adjudication sealing — or
 * re-bound to a different predecessor — is refused.
 *
 * Blindness: the arm runner's dispatch view is allowlisted to
 * {caseSetHash, caseCount, labelsVisible:false,
 * labelMaterialIncluded:false, dispatchedAfterStage:
 * "adjudication-sealed"}. Any label material in the view, a
 * labelsVisible flag, dispatch before adjudication sealing, or
 * the runner being a labeller/adjudicator/scorer is refused.
 * Scoring is a separate role from running.
 *
 * Identical case set: labels (x3) and every arm must cover
 * exactly the included set — no dropped, extra, substituted,
 * duplicate or excluded case in any arm (selective exclusion
 * refused even resealed). Declared partition must reconcile:
 * declared = included + excluded, disjoint.
 *
 * Multiplicity/attempts: adjustment =
 * floor(log2(candidatesTested)) + priorAttempts (B55 formula),
 * added to both raw margins. Attempts are accounted:
 * attemptIndex must equal priorAttempts + 1 and equal
 * declaredAttempts; exactly one run event per arm (a second
 * run of any arm is an unaccounted attempt, refused).
 *
 * Weakened bar: floors (minCases >= 48, kappaFloor >= 0.60,
 * raw margins >= 3) refuse a gutted bar even resealed with a
 * fresh anchor; the bar anchor hash (bars + multiplicity +
 * case-set hash, recorded before arm execution) refuses a
 * resealed post-hoc weakening while the anchor is held.
 * Honest limit: a consistent rewrite replacing the anchor with
 * an above-floor bar is undetectable inside one packet —
 * external anchoring (A7) remains an owner decision.
 *
 * Input discipline: every field at every level is allowlisted;
 * ids are slugs, codes are integers 0/1/2, counts integers.
 * Content-bearing input (claim/passage/text/...) is refused
 * whole and its value never echoed. Counts/hashes only.
 *
 * Honesty pins: best verdict SYNTHETIC-ONLY; verified,
 * learningDemonstrated, gatePass and ratingChange are pinned
 * false in every output however large the synthetic margin.
 * Claiming VERIFIED/pass/gate-pass is refused; a claimed
 * metric that disagrees with recomputation yields
 * FAIL-DISCREPANCY with both numbers, never hidden. */

const hal = require("../site/assets/human-audit-labelling.js");
const ce = require("../site/assets/competitive-engine.js");

const VERSION = "cohort-arm-dry-run-v1-2026-12-28";
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B61): cases, labels, arms and numbers are " +
  "generated in-code. This validates the cohort arm-execution " +
  "protocol only — it is not VERIFIED, not demonstrated " +
  "learning, not a Gate B pass, and not a rating input " +
  "(rating 3.8/5 frozen). Real state unchanged: cohort 51/60 " +
  "included, 3 excluded, queue 60, resolved N=0, labellers " +
  "unsecured, Gate B FAIL/BLOCKED.";
const STAGES = Object.freeze([
  "case-list-frozen", "labels-sealed", "kappa-computed",
  "adjudication-sealed", "arm-run-learning", "arm-run-fixed",
  "arm-run-sham", "scoring-verdict",
]);
const ARMS = ["learning", "fixed", "sham"];
const SECTION_KINDS = ["caseSet", "labels", "arms", "protocol",
  "claimed"];
const VERDICTS = ["SYNTHETIC-ONLY", "FAIL-DISCREPANCY"];
const CLAIMED_METRICS = ["learningCorrect", "fixedCorrect",
  "shamCorrect", "marginVsFixed", "marginVsSham",
  "effectiveMarginVsFixed", "effectiveMarginVsSham",
  "multiplicityAdjustment", "agreementCount",
  "disagreementCount"];
/* Rehearsal floors (B19-draft-aligned, not owner-approved bars):
 * a packet weaker than these is refused even fully resealed. */
const MIN_CASES_FLOOR = 48;
const KAPPA_FLOOR_FLOOR = 0.6;
const MIN_MARGIN_FLOOR = 3;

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
      fail(where + " field refused (ids/counts/codes/hashes only, " +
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
function codeRows(v, where) {
  if (!Array.isArray(v) || v.length === 0)
    fail(where + " must be a non-empty array of code rows " +
      "(empty set refused, never scored as 0)");
  v.forEach((r, i) => {
    allowlist(r, ["caseId", "code"], where + "[" + i + "]");
    slug(r.caseId, where + "[" + i + "].caseId");
    if (!Number.isInteger(r.code) || r.code < 0 || r.code > 2)
      fail(where + "[" + i + "].code must be an integer code 0/1/2");
  });
  const ids = v.map(r => r.caseId);
  if (new Set(ids).size !== ids.length)
    fail(where + " contains duplicate caseIds (double-counting " +
      "refused)");
  return v;
}

/* ---- Packet shape validation (allowlist at every level) ---- */
function validatePacketShape(p) {
  allowlist(p, ["kind", "version", "synthetic", "manifest",
    "manifestHash", "declared", "anchorBarHash", "sections",
    "claimedVerdict"], "packet");
  if (p.kind !== "apexvoidx-sealed-cohort-arm-packet" ||
      p.version !== VERSION)
    fail("packet kind/version refused");
  if (p.synthetic !== true)
    fail("non-synthetic packet refused: this dry run validates " +
      "synthetic arm execution only");
  if (VERDICTS.indexOf(p.claimedVerdict) < 0)
    fail("claimedVerdict refused: synthetic verdict vocabulary " +
      "only (no VERIFIED/pass/gate-pass value exists)");
  if (typeof p.anchorBarHash !== "string" ||
      !HEX64.test(p.anchorBarHash))
    fail("anchorBarHash must be a hex seal recorded before arm " +
      "execution");
  allowlist(p.declared, ["declaredCases", "includedCases",
    "excludedCases"], "declared");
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

  const cs = p.sections.caseSet;
  allowlist(cs, ["includedCaseIds", "excludedCaseIds"], "caseSet");
  idList(cs.includedCaseIds, "caseSet.includedCaseIds", false);
  idList(cs.excludedCaseIds, "caseSet.excludedCaseIds", true);

  const labels = p.sections.labels;
  allowlist(labels, ["labeller1", "labeller2", "adjudicated"],
    "labels");
  for (const k of ["labeller1", "labeller2", "adjudicated"])
    codeRows(labels[k], "labels." + k);

  const arms = p.sections.arms;
  allowlist(arms, ARMS, "arms");
  for (const arm of ARMS) codeRows(arms[arm], "arms." + arm);

  const proto = p.sections.protocol;
  allowlist(proto, ["actors", "bars", "multiplicity", "attempts",
    "runnerView", "stages"], "protocol");
  allowlist(proto.actors, ["labeller1", "labeller2", "adjudicator",
    "armRunner", "scorer"], "protocol.actors");
  for (const k of Object.keys(proto.actors))
    slug(proto.actors[k], "actors." + k);
  allowlist(proto.bars, ["minCases", "kappaFloor",
    "minMarginVsFixed", "minMarginVsSham"], "protocol.bars");
  count(proto.bars.minCases, "bars.minCases");
  count(proto.bars.minMarginVsFixed, "bars.minMarginVsFixed");
  count(proto.bars.minMarginVsSham, "bars.minMarginVsSham");
  if (typeof proto.bars.kappaFloor !== "number" ||
      !(proto.bars.kappaFloor >= 0 && proto.bars.kappaFloor <= 1))
    fail("bars.kappaFloor must be a number in [0,1]");
  allowlist(proto.multiplicity, ["candidatesTested",
    "priorAttempts"], "protocol.multiplicity");
  count(proto.multiplicity.candidatesTested,
    "multiplicity.candidatesTested");
  count(proto.multiplicity.priorAttempts,
    "multiplicity.priorAttempts");
  if (proto.multiplicity.candidatesTested < 1)
    fail("multiplicity.candidatesTested must be >= 1");
  allowlist(proto.attempts, ["attemptIndex", "declaredAttempts"],
    "protocol.attempts");
  count(proto.attempts.attemptIndex, "attempts.attemptIndex");
  count(proto.attempts.declaredAttempts,
    "attempts.declaredAttempts");
  /* Blind dispatch view: counts/hash/flags only. Any label
   * material field is refused by this exact allowlist. */
  allowlist(proto.runnerView, ["caseSetHash", "caseCount",
    "labelsVisible", "labelMaterialIncluded",
    "dispatchedAfterStage"], "protocol.runnerView");
  if (typeof proto.runnerView.caseSetHash !== "string" ||
      !HEX64.test(proto.runnerView.caseSetHash))
    fail("runnerView.caseSetHash must be a hex seal");
  count(proto.runnerView.caseCount, "runnerView.caseCount");
  if (proto.runnerView.labelsVisible !== false ||
      proto.runnerView.labelMaterialIncluded !== false)
    fail("blindness refused: arm runner view must carry no labels " +
      "(labelsVisible and labelMaterialIncluded must be false)");
  if (proto.runnerView.dispatchedAfterStage !==
      "adjudication-sealed")
    fail("blindness/order refused: arms are dispatched only " +
      "after adjudication-sealed");
  if (!Array.isArray(proto.stages) ||
      proto.stages.length !== STAGES.length)
    fail("protocol.stages must carry exactly the " + STAGES.length +
      " stage records (a missing or extra run is an unaccounted " +
      "attempt, refused)");
  proto.stages.forEach((s, i) => {
    allowlist(s, ["stage", "seq", "prevHash", "stageHash"],
      "protocol.stages[" + i + "]");
    if (typeof s.stage !== "string")
      fail("stages[" + i + "].stage must be a stage name");
    count(s.seq, "stages[" + i + "].seq");
    for (const k of ["prevHash", "stageHash"])
      if (typeof s[k] !== "string" || !HEX64.test(s[k]))
        fail("stages[" + i + "]." + k + " must be a hex seal");
  });

  const claimed = p.sections.claimed;
  allowlist(claimed, CLAIMED_METRICS, "sections.claimed");
  for (const k of CLAIMED_METRICS)
    if (claimed[k] !== null && !Number.isInteger(claimed[k]))
      fail("claimed." + k + " must be null (unclaimed) or an " +
        "integer count/margin");
  return p;
}

/* ---- Seals, partition, coverage ---- */
function sectionCount(kind, section) {
  if (kind === "caseSet")
    return section.includedCaseIds.length +
      section.excludedCaseIds.length;
  if (kind === "labels")
    return section.labeller1.length + section.labeller2.length +
      section.adjudicated.length;
  if (kind === "arms")
    return ARMS.reduce((n, a) => n + section[a].length, 0);
  if (kind === "claimed") return CLAIMED_METRICS.length;
  return section.stages.length; /* protocol */
}
function verifySeals(p) {
  for (const kind of SECTION_KINDS) {
    if (p.manifest[kind].count !==
        sectionCount(kind, p.sections[kind]))
      fail("manifest count mismatch for " + kind +
        " (selective exclusion refused)");
    if (p.manifest[kind].sha256 !== hashOf(kind, p.sections[kind]))
      fail("seal hash mismatch for " + kind + " (tamper refused)");
  }
  if (p.manifestHash !== hashOf("manifest", p.manifest))
    fail("manifestHash mismatch (tamper refused)");
  const cs = p.sections.caseSet;
  if (p.declared.includedCases !== cs.includedCaseIds.length ||
      p.declared.excludedCases !== cs.excludedCaseIds.length)
    fail("declared partition does not match present counts " +
      "(selective exclusion refused)");
  if (p.declared.declaredCases !==
      p.declared.includedCases + p.declared.excludedCases)
    fail("declared partition does not reconcile: declared != " +
      "included + excluded (selective exclusion refused)");
  const included = new Set(cs.includedCaseIds);
  if (cs.excludedCaseIds.some(id => included.has(id)))
    fail("excluded case also included refused (partition must " +
      "be disjoint)");
}
function exactCoverage(rows, includedIds, where) {
  const ids = rows.map(r => r.caseId);
  const included = new Set(includedIds);
  const missing = includedIds.filter(id => ids.indexOf(id) < 0);
  const extra = ids.filter(id => !included.has(id));
  if (missing.length || extra.length)
    fail(where + " does not cover exactly the sealed included " +
      "case set (missing " + missing.length + ", extra/" +
      "substituted/excluded " + extra.length + "; selective " +
      "exclusion refused — identical case set across arms)");
}
function byCase(rows) {
  const m = {};
  for (const r of rows) m[r.caseId] = r.code;
  return m;
}

/* ---- Kappa (pre-adjudication, from sealed labeller codes) ---- */
function kappaOf(l1, l2, includedIds) {
  const a = byCase(l1), b = byCase(l2);
  let agreement = 0;
  const margA = [0, 0, 0], margB = [0, 0, 0];
  for (const id of includedIds) {
    if (a[id] === b[id]) agreement++;
    margA[a[id]]++; margB[b[id]]++;
  }
  const n = includedIds.length;
  const po = agreement / n;
  const pe = [0, 1, 2].reduce((s, c) =>
    s + (margA[c] / n) * (margB[c] / n), 0);
  if (pe >= 1)
    fail("single-category labels refused: kappa undefined (pe=1), " +
      "never reported as 1.0");
  return { n, agreement, disagreements: n - agreement, po, pe,
    /* Rounded to 12dp so hand-verified values (0.85) print
     * exactly; bar comparison is unaffected at this precision. */
    kappa: Number(((po - pe) / (1 - pe)).toFixed(12)),
    margA, margB };
}

/* ---- Hash-bound stage chain, recomputed from sections ---- */
function stageChain(p, kap) {
  const cs = p.sections.caseSet;
  const labels = p.sections.labels;
  const arms = p.sections.arms;
  const caseSetHash = hashOf("case-set", cs);
  const labelsSealHash = hashOf("labels-sealed",
    { prev: caseSetHash, labeller1: labels.labeller1,
      labeller2: labels.labeller2 });
  const kappaHash = hashOf("kappa-computed",
    { prev: labelsSealHash, agreement: kap.agreement,
      disagreements: kap.disagreements, margA: kap.margA,
      margB: kap.margB });
  const adjudicationHash = hashOf("adjudication-sealed",
    { prev: kappaHash, adjudicated: labels.adjudicated });
  const armHash = {};
  for (const arm of ARMS)
    armHash[arm] = hashOf("arm-run-" + arm,
      { prev: adjudicationHash, caseSetHash, outputs: arms[arm] });
  const scoringHash = hashOf("scoring-verdict",
    { prev: adjudicationHash, learning: armHash.learning,
      fixed: armHash.fixed, sham: armHash.sham });
  return [
    { stage: "case-list-frozen", prevHash: caseSetHash,
      stageHash: caseSetHash },
    { stage: "labels-sealed", prevHash: caseSetHash,
      stageHash: labelsSealHash },
    { stage: "kappa-computed", prevHash: labelsSealHash,
      stageHash: kappaHash },
    { stage: "adjudication-sealed", prevHash: kappaHash,
      stageHash: adjudicationHash },
    { stage: "arm-run-learning", prevHash: adjudicationHash,
      stageHash: armHash.learning },
    { stage: "arm-run-fixed", prevHash: adjudicationHash,
      stageHash: armHash.fixed },
    { stage: "arm-run-sham", prevHash: adjudicationHash,
      stageHash: armHash.sham },
    { stage: "scoring-verdict", prevHash: adjudicationHash,
      stageHash: scoringHash },
  ];
}
function verifyStageOrder(p, kap) {
  const stages = p.sections.protocol.stages;
  const expected = stageChain(p, kap);
  for (let i = 0; i < STAGES.length; i++) {
    if (stages[i].stage !== STAGES[i])
      fail("out-of-order stage refused at position " + i +
        ": expected " + STAGES[i] + " (arms run only after " +
        "labels sealed, kappa computed and adjudication sealed)");
    if (i > 0 && !(stages[i].seq > stages[i - 1].seq))
      fail("stage seq must strictly increase: " + stages[i].stage +
        " does not follow " + stages[i - 1].stage +
        " (out-of-order execution refused)");
    if (stages[i].prevHash !== expected[i].prevHash ||
        stages[i].stageHash !== expected[i].stageHash)
      fail("stage hash binding mismatch for " + stages[i].stage +
        " (refused: stage is not bound to its sealed predecessor)");
  }
  return expected;
}

/* ---- Bars, anchor, multiplicity, attempts, actors ---- */
function multiplicityAdjustment(m) {
  return Math.floor(Math.log2(m.candidatesTested)) +
    m.priorAttempts;
}
function anchorForSections(sections) {
  return hashOf("bar-anchor", {
    bars: sections.protocol.bars,
    multiplicity: sections.protocol.multiplicity,
    caseSetHash: hashOf("case-set", sections.caseSet),
  });
}
function checkBarsAndAnchor(p) {
  const bars = p.sections.protocol.bars;
  if (bars.minCases < MIN_CASES_FLOOR)
    fail("bars.minCases " + bars.minCases + " below floor " +
      MIN_CASES_FLOOR + " (weakened bar refused even resealed)");
  if (bars.kappaFloor < KAPPA_FLOOR_FLOOR)
    fail("bars.kappaFloor " + bars.kappaFloor + " below floor " +
      KAPPA_FLOOR_FLOOR + " (weakened bar refused even resealed)");
  for (const k of ["minMarginVsFixed", "minMarginVsSham"])
    if (bars[k] < MIN_MARGIN_FLOOR)
      fail("bars." + k + " " + bars[k] + " below floor " +
        MIN_MARGIN_FLOOR + " (weakened bar refused even resealed)");
  if (anchorForSections(p.sections) !== p.anchorBarHash)
    fail("bar anchor mismatch refused: bars/multiplicity/case " +
      "set recomputed from the packet do not equal the anchor " +
      "recorded before arm execution (post-hoc weakened bar, " +
      "even resealed, refused)");
}
function checkAttemptsAndActors(p) {
  const proto = p.sections.protocol;
  const expectedIndex = proto.multiplicity.priorAttempts + 1;
  if (proto.attempts.attemptIndex !== expectedIndex ||
      proto.attempts.declaredAttempts !== expectedIndex)
    fail("attempts not accounted refused: attemptIndex and " +
      "declaredAttempts must both equal priorAttempts + 1 (" +
      expectedIndex + "); an undeclared prior attempt hides " +
      "multiplicity");
  const a = proto.actors;
  if (a.labeller1 === a.labeller2)
    fail("same actor in both labeller roles refused");
  if (a.adjudicator === a.labeller1 ||
      a.adjudicator === a.labeller2)
    fail("adjudicator must be distinct from both labellers");
  if ([a.labeller1, a.labeller2, a.adjudicator, a.scorer]
      .indexOf(a.armRunner) >= 0)
    fail("blindness refused: arm runner must be distinct from " +
      "labellers, adjudicator and scorer");
  if ([a.labeller1, a.labeller2, a.adjudicator]
      .indexOf(a.scorer) >= 0)
    fail("scorer must be distinct from labellers and adjudicator");
}

/* ---- Main validator ---- */
function runArmDryRun(packet) {
  const p = validatePacketShape(clone(packet));
  verifySeals(p);
  const included = p.sections.caseSet.includedCaseIds;
  const labels = p.sections.labels;
  const arms = p.sections.arms;
  for (const k of ["labeller1", "labeller2", "adjudicated"])
    exactCoverage(labels[k], included, "labels." + k);
  for (const arm of ARMS)
    exactCoverage(arms[arm], included, "arms." + arm);
  /* Adjudication discipline: agreed codes stand; disagreements
   * resolve to one of the two labellers' codes, never invented. */
  const l1 = byCase(labels.labeller1), l2 = byCase(labels.labeller2),
    adj = byCase(labels.adjudicated);
  for (const id of included) {
    if (l1[id] === l2[id] && adj[id] !== l1[id])
      fail("adjudicated code overrides labeller agreement refused");
    if (l1[id] !== l2[id] && adj[id] !== l1[id] &&
        adj[id] !== l2[id])
      fail("adjudicated code is neither labeller's code refused " +
        "(invented label)");
  }
  const kap = kappaOf(labels.labeller1, labels.labeller2, included);
  const chain = verifyStageOrder(p, kap);
  checkBarsAndAnchor(p);
  checkAttemptsAndActors(p);
  const caseSetHash = hashOf("case-set", p.sections.caseSet);
  const view = p.sections.protocol.runnerView;
  if (view.caseSetHash !== caseSetHash ||
      view.caseCount !== included.length)
    fail("runner view does not match the sealed case set " +
      "(refused: runner dispatched on a different case set)");

  const correct = {};
  for (const arm of ARMS) {
    const codes = byCase(arms[arm]);
    correct[arm] = included.filter(id => codes[id] === adj[id])
      .length;
  }
  const n = included.length;
  const proto = p.sections.protocol;
  const adjustment = multiplicityAdjustment(proto.multiplicity);
  const effective = {
    minCases: proto.bars.minCases,
    kappaFloor: proto.bars.kappaFloor,
    minMarginVsFixed: proto.bars.minMarginVsFixed + adjustment,
    minMarginVsSham: proto.bars.minMarginVsSham + adjustment,
    multiplicityAdjustment: adjustment,
  };
  const margins = { vsFixed: correct.learning - correct.fixed,
    vsSham: correct.learning - correct.sham };
  /* Both margins required: beating only one comparator is not
   * a bar pass, however large the other margin. */
  const barMet = n >= effective.minCases &&
    kap.kappa >= effective.kappaFloor &&
    margins.vsFixed >= effective.minMarginVsFixed &&
    margins.vsSham >= effective.minMarginVsSham;

  const recomputed = {
    learningCorrect: correct.learning,
    fixedCorrect: correct.fixed, shamCorrect: correct.sham,
    marginVsFixed: margins.vsFixed, marginVsSham: margins.vsSham,
    effectiveMarginVsFixed: effective.minMarginVsFixed,
    effectiveMarginVsSham: effective.minMarginVsSham,
    multiplicityAdjustment: adjustment,
    agreementCount: kap.agreement,
    disagreementCount: kap.disagreements,
  };
  const discrepancies = [];
  for (const k of CLAIMED_METRICS) {
    const claimed = p.sections.claimed[k];
    if (claimed === null) continue;
    if (claimed !== recomputed[k])
      discrepancies.push({ metric: k, claimed,
        recomputed: recomputed[k] });
  }
  const verdict = discrepancies.length
    ? "FAIL-DISCREPANCY" : "SYNTHETIC-ONLY";
  return {
    version: VERSION, kind: "apexvoidx-cohort-arm-dry-run",
    synthetic: true, evidenceClass: "synthetic-plumbing-only",
    notice: SYNTHETIC_NOTICE,
    stagesCompleted: STAGES.slice(),
    counts: { declared: p.declared.declaredCases, included: n,
      excluded: p.declared.excludedCases },
    kappa: { agreement: kap.agreement,
      disagreements: kap.disagreements, po: kap.po, pe: kap.pe,
      kappa: kap.kappa },
    arms: {
      learning: { correct: correct.learning, n,
        accuracy: correct.learning / n },
      fixed: { correct: correct.fixed, n,
        accuracy: correct.fixed / n },
      sham: { correct: correct.sham, n,
        accuracy: correct.sham / n },
    },
    margins, preRegisteredBar: clone(proto.bars),
    multiplicity: { candidatesTested:
        proto.multiplicity.candidatesTested,
      priorAttempts: proto.multiplicity.priorAttempts,
      adjustment },
    attempts: clone(proto.attempts),
    effectiveBar: effective, barMet,
    caseSetHash,
    stageHashes: chain.map(s => ({ stage: s.stage,
      stageHash: s.stageHash })),
    runnerBlind: true,
    discrepancies, claimedVerdict: p.claimedVerdict, verdict,
    /* Pinned honesty fields: no synthetic outcome moves these. */
    verified: false, learningDemonstrated: false,
    gatePass: false, ratingChange: false,
    realState: { cohort: "51/60", cohortExcluded: 3, queue: 60,
      resolvedN: 0, labellersSecured: false,
      gateB: "FAIL/BLOCKED", rating: "3.8/5 frozen" },
  };
}

/* ---- Synthetic fixture (hand-verified; see doc) ----
 * 60 included cases, adjudicated codes in 20/20/20 blocks;
 * labeller1 = adjudicated; labeller2 flips the first 2 of each
 * block cyclically (marginals stay 20/20/20): agreement 54/60,
 * pe = 1/3, kappa = 0.85 exactly. Arms wrong (cyclic next code)
 * on the first k cases: learning k=9 -> 51/60, fixed k=18 ->
 * 42/60, sham k=21 -> 39/60; margins +9 vs fixed, +12 vs sham.
 * Raw bar margins 6/6, minCases 48, kappaFloor 0.60;
 * multiplicity 4 candidates, 1 prior attempt -> adjustment
 * floor(log2 4)+1 = 3, effective margins 9/9: met exactly vs
 * fixed, by 3 vs sham. Attempt index 2 = priorAttempts + 1. */
function syntheticSections() {
  const ids = Array.from({ length: 60 }, (_, i) =>
    "synthetic-case-" + String(i + 1).padStart(2, "0"));
  const adjCode = i => Math.floor(i / 20);
  const next = c => (c + 1) % 3;
  const rows = fn => ids.map((caseId, i) =>
    ({ caseId, code: fn(i) }));
  const sections = {
    caseSet: { includedCaseIds: ids,
      excludedCaseIds: ["synthetic-excluded-01",
        "synthetic-excluded-02", "synthetic-excluded-03"] },
    labels: {
      labeller1: rows(i => adjCode(i)),
      labeller2: rows(i => (i % 20 < 2) ? next(adjCode(i))
        : adjCode(i)),
      adjudicated: rows(i => adjCode(i)),
    },
    arms: {
      learning: rows(i => i < 9 ? next(adjCode(i)) : adjCode(i)),
      fixed: rows(i => i < 18 ? next(adjCode(i)) : adjCode(i)),
      sham: rows(i => i < 21 ? next(adjCode(i)) : adjCode(i)),
    },
    protocol: {
      actors: { labeller1: "synthetic-labeller-1",
        labeller2: "synthetic-labeller-2",
        adjudicator: "synthetic-adjudicator",
        armRunner: "synthetic-arm-runner",
        scorer: "synthetic-scorer" },
      bars: { minCases: 48, kappaFloor: 0.6,
        minMarginVsFixed: 6, minMarginVsSham: 6 },
      multiplicity: { candidatesTested: 4, priorAttempts: 1 },
      attempts: { attemptIndex: 2, declaredAttempts: 2 },
      runnerView: { caseSetHash: null, caseCount: 60,
        labelsVisible: false, labelMaterialIncluded: false,
        dispatchedAfterStage: "adjudication-sealed" },
      stages: [],
    },
    claimed: {
      learningCorrect: 51, fixedCorrect: 42, shamCorrect: 39,
      marginVsFixed: 9, marginVsSham: 12,
      effectiveMarginVsFixed: 9, effectiveMarginVsSham: 9,
      multiplicityAdjustment: 3, agreementCount: 54,
      disagreementCount: 6,
    },
  };
  refreshDerived(sections);
  return sections;
}
/* Recompute runner-view hash + stage records from sections, so
 * scenario mutations can be fully resealed (the validator must
 * still refuse them for protocol reasons, not seal reasons). */
function refreshDerived(sections) {
  sections.protocol.runnerView.caseSetHash =
    hashOf("case-set", sections.caseSet);
  let kap;
  try {
    kap = kappaOf(sections.labels.labeller1,
      sections.labels.labeller2, sections.caseSet.includedCaseIds);
  } catch (e) {
    kap = { agreement: 0, disagreements: 0, margA: [0, 0, 0],
      margB: [0, 0, 0] };
  }
  const fakePacket = { sections };
  sections.protocol.stages = stageChain(fakePacket, kap)
    .map((s, i) => ({ stage: s.stage, seq: i + 1,
      prevHash: s.prevHash, stageHash: s.stageHash }));
  return sections;
}
function sealPacket(sections, opts) {
  opts = opts || {};
  const s = clone(sections);
  const manifest = {};
  for (const kind of SECTION_KINDS)
    manifest[kind] = { sha256: hashOf(kind, s[kind]),
      count: sectionCount(kind, s[kind]) };
  return {
    kind: "apexvoidx-sealed-cohort-arm-packet",
    version: VERSION, synthetic: true, manifest,
    manifestHash: hashOf("manifest", manifest),
    declared: opts.declared || {
      declaredCases: s.caseSet.includedCaseIds.length +
        s.caseSet.excludedCaseIds.length,
      includedCases: s.caseSet.includedCaseIds.length,
      excludedCases: s.caseSet.excludedCaseIds.length,
    },
    anchorBarHash: opts.anchor || anchorForSections(s),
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
  refreshDerived(s);
  return sealPacket(s, opts);
}
function simulate() {
  const main = runArmDryRun(syntheticPacket());
  const originalAnchor = syntheticPacket().anchorBarHash;
  const scenarios = [];
  const add = (name, expect, fn) =>
    scenarios.push(scenario(name, expect, fn));
  add("main-walk-synthetic-only-bar-met",
    "SYNTHETIC-ONLY barMet=true kappa=0.85",
    () => main.verdict + " barMet=" + main.barMet +
      " kappa=" + main.kappa.kappa);
  add("arm-run-before-adjudication-sealed-refused", "refused",
    () => {
      const p = syntheticPacket();
      const st = p.sections.protocol.stages;
      const t = st[3]; st[3] = st[4]; st[4] = t;
      return runArmDryRun(sealPacket(p.sections)).verdict;
    });
  add("arm-run-before-labels-sealed-refused", "refused",
    () => {
      const p = syntheticPacket();
      const st = p.sections.protocol.stages;
      const arm = st.splice(4, 1)[0];
      st.splice(1, 0, arm);
      return runArmDryRun(sealPacket(p.sections)).verdict;
    });
  add("kappa-before-labels-sealed-refused", "refused",
    () => {
      const p = syntheticPacket();
      const st = p.sections.protocol.stages;
      const t = st[1]; st[1] = st[2]; st[2] = t;
      return runArmDryRun(sealPacket(p.sections)).verdict;
    });
  add("stage-seq-not-increasing-refused", "refused",
    () => {
      const p = syntheticPacket();
      p.sections.protocol.stages[4].seq = 4;
      return runArmDryRun(sealPacket(p.sections)).verdict;
    });
  add("stage-hash-rebound-refused", "refused",
    () => {
      const p = syntheticPacket();
      p.sections.protocol.stages[4].prevHash =
        p.sections.protocol.stages[1].stageHash;
      return runArmDryRun(sealPacket(p.sections)).verdict;
    });
  add("runner-sees-labels-refused", "refused",
    () => runArmDryRun(mutated(s => {
      s.protocol.runnerView.labelsVisible = true;
    })).verdict);
  add("runner-view-carries-label-material-refused", "refused",
    () => runArmDryRun(mutated(s => {
      s.protocol.runnerView.labelCodes = [0, 1, 2];
    })).verdict);
  add("runner-is-labeller-refused", "refused",
    () => runArmDryRun(mutated(s => {
      s.protocol.actors.armRunner = s.protocol.actors.labeller1;
    })).verdict);
  add("selective-exclusion-arm-drops-case-refused", "refused",
    () => runArmDryRun(mutated(s => {
      s.arms.learning = s.arms.learning.slice(0, 59);
    })).verdict);
  add("arm-includes-excluded-case-refused", "refused",
    () => runArmDryRun(mutated(s => {
      s.arms.sham[0] = { caseId: "synthetic-excluded-01", code: 0 };
    })).verdict);
  add("declared-partition-not-reconciling-refused", "refused",
    () => runArmDryRun(mutated(() => {}, { declared: {
      declaredCases: 62, includedCases: 60, excludedCases: 3,
    } })).verdict);
  add("weakened-bar-resealed-anchor-held-refused", "refused",
    () => runArmDryRun(mutated(s => {
      s.protocol.bars.minMarginVsFixed = 3;
      s.protocol.bars.minMarginVsSham = 3;
    }, { anchor: originalAnchor })).verdict);
  add("weakened-bar-gutted-fresh-anchor-refused", "refused",
    () => runArmDryRun(mutated(s => {
      s.protocol.bars.minCases = 20;
      s.protocol.bars.kappaFloor = 0.2;
      s.protocol.bars.minMarginVsFixed = 1;
      s.protocol.bars.minMarginVsSham = 1;
    })).verdict);
  add("unaccounted-attempt-refused", "refused",
    () => runArmDryRun(mutated(s => {
      s.protocol.attempts.attemptIndex = 3;
      s.protocol.attempts.declaredAttempts = 2;
    })).verdict);
  add("extra-arm-run-event-refused", "refused",
    () => {
      const p = syntheticPacket();
      p.sections.protocol.stages.push(
        clone(p.sections.protocol.stages[4]));
      return runArmDryRun(sealPacket(p.sections)).verdict;
    });
  add("multiplicity-extra-prior-attempt-bar-not-met",
    "SYNTHETIC-ONLY barMet=false effective=10/10",
    () => {
      const out = runArmDryRun(mutated(s => {
        s.protocol.multiplicity.priorAttempts = 2;
        s.protocol.attempts.attemptIndex = 3;
        s.protocol.attempts.declaredAttempts = 3;
      }));
      return out.verdict + " barMet=" + out.barMet +
        " effective=" + out.effectiveBar.minMarginVsFixed +
        "/" + out.effectiveBar.minMarginVsSham;
    });
  add("beats-fixed-not-sham-bar-not-met",
    "SYNTHETIC-ONLY barMet=false margins=9/0",
    () => {
      const out = runArmDryRun(mutated(s => {
        s.arms.sham = clone(s.arms.learning);
      }));
      return out.verdict + " barMet=" + out.barMet +
        " margins=" + out.margins.vsFixed + "/" +
        out.margins.vsSham;
    });
  add("beats-sham-not-fixed-bar-not-met",
    "SYNTHETIC-ONLY barMet=false margins=0/12",
    () => {
      const out = runArmDryRun(mutated(s => {
        s.arms.fixed = clone(s.arms.learning);
      }));
      return out.verdict + " barMet=" + out.barMet +
        " margins=" + out.margins.vsFixed + "/" +
        out.margins.vsSham;
    });
  add("content-bearing-input-refused", "refused",
    () => runArmDryRun(mutated(s => {
      s.arms.learning[0].claim = "synthetic placeholder text";
    })).verdict);
  add("adjudication-overrides-agreement-refused", "refused",
    () => runArmDryRun(mutated(s => {
      s.labels.adjudicated[10].code =
        (s.labels.adjudicated[10].code + 1) % 3;
    })).verdict);
  add("claimed-margin-mismatch-discrepancy", "FAIL-DISCREPANCY",
    () => runArmDryRun(mutated(s => {
      s.claimed.marginVsFixed = 10;
    })).verdict);
  add("claimed-gate-pass-refused", "refused",
    () => runArmDryRun(sealPacket(syntheticSections(),
      { claimedVerdict: "GATE-PASS" })).verdict);
  add("non-synthetic-packet-refused", "refused",
    () => {
      const p = syntheticPacket(); p.synthetic = false;
      return runArmDryRun(p).verdict;
    });
  add("tampered-arm-output-unresealed-refused", "refused",
    () => {
      const p = syntheticPacket();
      p.sections.arms.learning[0].code =
        (p.sections.arms.learning[0].code + 1) % 3;
      return runArmDryRun(p).verdict;
    });
  const passed = scenarios.filter(s => s.pass).length;
  return {
    version: VERSION, kind: "apexvoidx-cohort-arm-dry-run",
    synthetic: true, evidenceClass: "synthetic-plumbing-only",
    notice: SYNTHETIC_NOTICE, stages: STAGES,
    realState: { cohort: "51/60", cohortExcluded: 3, queue: 60,
      resolvedN: 0, labellersSecured: false,
      gateB: "FAIL/BLOCKED", rating: "3.8/5 frozen" },
    mainWalk: main, scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: [
      "Synthetic plumbing only: no real case was labelled or " +
        "run through any arm, and same-model work is " +
        "UNVERIFIED, not corroboration.",
      "Blindness here is structural (allowlisted runner view, " +
        "distinct roles), not behavioural: it cannot prove a " +
        "real runner never saw labels outside the packet.",
      "Bar-anchor equality catches resealed post-hoc weakening " +
        "only while the anchor is held from before arm " +
        "execution; external anchoring (A7) is not performed " +
        "and remains an owner decision.",
      "Floors (minCases >= 48, kappaFloor >= 0.60, raw margins " +
        ">= 3) are rehearsal floors, not owner-approved bars; " +
        "B19 remains a draft requiring approval before intake.",
      "Case ids are caller-asserted slugs: renamed copies of a " +
        "real case under fresh ids are outside this rehearsal.",
      "Nothing was contacted, spent, published, pushed or " +
        "deployed; real cohort/queue, the frozen grader and " +
        "the 3.8/5 rating are untouched.",
    ],
  };
}

module.exports = {
  VERSION, STAGES, ARMS, VERDICTS, SYNTHETIC_NOTICE,
  MIN_CASES_FLOOR, KAPPA_FLOOR_FLOOR, MIN_MARGIN_FLOOR,
  validatePacketShape, runArmDryRun, kappaOf,
  multiplicityAdjustment, syntheticSections, refreshDerived,
  sealPacket, syntheticPacket, simulate,
};

/* CLI (offline; synthetic only):
 *   node tools/cohort-arm-dry-run.js simulate
 *   node tools/cohort-arm-dry-run.js check <packet.json>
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
      const out = runArmDryRun(packet);
      process.stdout.write(JSON.stringify(out, null, 2) + "\n");
      process.exit(out.verdict === "FAIL-DISCREPANCY" ? 1 : 0);
    } else {
      console.error("usage: node tools/cohort-arm-dry-run.js " +
        "simulate | check <packet.json>");
      process.exit(2);
    }
  } catch (e) {
    console.error("refused: " + e.message);
    process.exit(2);
  }
}
