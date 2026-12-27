"use strict";
/* ApexVoidX B30: labeller onboarding dry-run (Gate B readiness).
 *
 * What was missing: B13 (human-audit-labelling mechanism), B14/B17
 * (recruitment packet, async runbook, burned 12-case practice set)
 * and B29 (cohort sealing) all exist, but the owner workflow that
 * connects them had never been exercised end to end. The first real
 * candidate would have been the first test of practice scoring, the
 * pass-bar arithmetic, the kappa assess step, adjudication ordering
 * and the final import. This tool runs that whole path now, offline,
 * on SYNTHETIC personas, so mechanical failures surface before any
 * human is recruited.
 *
 * Two modes:
 *  - simulate: deterministic synthetic personas through (1) burned
 *    practice-set scoring against the sealed B17 key and its
 *    pre-registered pass bar, (2) an onboarding gate that only
 *    practice-PASS personas may cross, (3) a fully synthetic 24-case
 *    audit packet through B13 assess (raw agreement + Cohen's kappa
 *    pre-adjudication) and import (adjudication + error rate/Wilson),
 *    and (4) the refusal modes that must fail closed (tampered
 *    submission, weakened pass bar, role collisions, adjudicator
 *    predating labellers, out-of-order stages, low/single-category
 *    kappa caps).
 *  - score-practice <submission.json>: owner-only scoring of one
 *    sealed practice submission against the sealed key. Output is
 *    aggregates only (correct count, per-class counts, rationale
 *    presence) — never expected labels or per-case correctness, so
 *    the output cannot leak the key if it is ever shared. Rationale
 *    *quality* (cites the passages, not outside knowledge) is the
 *    owner's read, recorded via --rationale-check; this tool only
 *    checks that a rationale is present.
 *
 * Honesty limits, by construction:
 *  - Synthetic personas are derived from the answer key / coordinator
 *    record on the owner side. A perfect synthetic score proves the
 *    scoring arithmetic and plumbing, NOT that any human can label,
 *    and NOT independence. Personas are labelled synthetic in every
 *    output; no persona is a labeller.
 *  - Practice cases are burned for evaluation (B17): screening only,
 *    never audit evidence, never a rating input. The synthetic audit
 *    cases are invented for this dry run and are not cohort cases;
 *    no cohort/queue claim content is read anywhere here (cohort
 *    51/60, resolved N=0, counts only, untouched).
 *  - Labellers remain UNSecured (owner-blocked): nobody is contacted,
 *    recruited or paid by this tool; anchoring (A7) is recorded as a
 *    hash in the stage list, not performed. Gate B stays blocked and
 *    the rating stays 3.8/5 frozen; the frozen grader is untouched.
 *  - The pre-registered pass bar has a floor (10/12, >=3 per class,
 *    B17): a sealed key whose bar is weaker is refused even if its
 *    hash was recomputed, so the bar cannot be lowered after seeing
 *    a score by editing the key file. */

const hal = require("../site/assets/human-audit-labelling.js");
const ce = require("../site/assets/competitive-engine.js");

const VERSION = "labeller-onboarding-dry-run-v1-2026-12-27";
const PRACTICE_VERSION = "b17-practice-v1";
const LABELS = ["supported", "contradicted", "uncertain"];
const PASS_BAR_FLOOR = { minCorrect: 10, minPerLabelClass: 3 };
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run: personas are constructed on the owner side " +
  "from the sealed practice key / synthetic coordinator record. " +
  "This proves mechanism and arithmetic only — no human labelled, " +
  "no labellers are secured, and nothing here is audit evidence, " +
  "a Gate B pass, or a rating input (rating 3.8/5 frozen).";

function fail(msg) { throw new Error(msg); }
function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function clone(v) { return JSON.parse(JSON.stringify(v)); }

/* ---- Practice bundle verification (packet + sealed key) ---- */
function verifyPracticeBundle(wrapper, sealed) {
  if (!plainObject(wrapper) ||
      wrapper.kind !== "apexvoidx-labelling-practice-packet" ||
      wrapper.version !== PRACTICE_VERSION ||
      wrapper.burnedForEvaluation !== true)
    fail("practice wrapper must be the burned " + PRACTICE_VERSION +
      " packet (practice cases are never audit evidence)");
  const packet = hal.verifyPacket(wrapper.packet);
  if (!plainObject(sealed) ||
      sealed.kind !== "apexvoidx-labelling-practice-answers-sealed" ||
      sealed.version !== PRACTICE_VERSION ||
      sealed.burnedForEvaluation !== true ||
      !/OWNER ONLY/.test(sealed.status || ""))
    fail("sealed answers must be the owner-only burned " +
      PRACTICE_VERSION + " key");
  if (sealed.packetId !== packet.packetId ||
      sealed.packetHash !== packet.packetHash)
    fail("sealed answers do not belong to this practice packet " +
      "(packetId/packetHash mismatch refused)");
  const unsigned = clone(sealed);
  delete unsigned.answersHash;
  if (sealed.answersHash !==
      ce.sha256Hex("b17-practice-answers:" + hal.canonical(unsigned)))
    fail("answersHash mismatch (sealed key edited after sealing; " +
      "refused whole)");
  if (!Array.isArray(sealed.answers) ||
      sealed.answers.length !== packet.cases.length)
    fail("sealed answers must cover exactly the practice cases");
  const refs = new Set(packet.cases.map(c => c.caseRef));
  const seen = new Set();
  const classTotals = { supported: 0, contradicted: 0, uncertain: 0 };
  for (const a of sealed.answers) {
    if (!refs.has(a.caseRef) || seen.has(a.caseRef))
      fail("sealed answer caseRef outside packet or duplicated: " +
        a.caseRef);
    seen.add(a.caseRef);
    if (LABELS.indexOf(a.expectedLabel) < 0)
      fail("sealed answer label not in vocabulary: " + a.caseRef);
    classTotals[a.expectedLabel]++;
  }
  const bar = sealed.passBar;
  if (!plainObject(bar) || bar.total !== packet.cases.length ||
      !Number.isInteger(bar.minCorrect) ||
      !Number.isInteger(bar.minPerLabelClass))
    fail("passBar must name integer minCorrect/minPerLabelClass " +
      "over the practice total");
  /* Floor, not just the file's word: recomputing answersHash over a
   * weakened bar must not make a weaker bar acceptable. */
  if (bar.minCorrect < PASS_BAR_FLOOR.minCorrect ||
      bar.minPerLabelClass < PASS_BAR_FLOOR.minPerLabelClass)
    fail("pass bar below the pre-registered B17 floor (" +
      PASS_BAR_FLOOR.minCorrect + "/" + bar.total + ", >=" +
      PASS_BAR_FLOOR.minPerLabelClass + " per class) refused: the " +
      "bar is never lowered after seeing a score");
  for (const l of LABELS)
    if (classTotals[l] < bar.minPerLabelClass)
      fail("practice class " + l + " has fewer cases than the " +
        "per-class bar (unpassable set refused)");
  return { packet, classTotals, passBar: bar };
}

/* ---- Sealed practice submission scoring (aggregates only) ---- */
function validateSealedSubmission(submission, packet, role) {
  if (!plainObject(submission))
    fail(role + " submission must be an object");
  if (submission.submissionHash === undefined)
    fail(role + " submission is unsealed (no submissionHash; seal " +
      "on receipt before scoring)");
  const unsigned = clone(submission);
  delete unsigned.submissionHash;
  if (ce.sha256Hex(hal.VERSION + ":labels:" +
        hal.canonical(unsigned)) !== submission.submissionHash)
    fail(role + " submission hash mismatch (labels edited after " +
      "sealing; refused whole)");
  if (submission.kind !== hal.LABELS_KIND ||
      submission.version !== hal.VERSION ||
      submission.role !== role)
    fail(role + " submission has wrong kind/version/role");
  if (submission.packetId !== packet.packetId ||
      submission.packetHash !== packet.packetHash)
    fail(role + " submission was made against a different packet");
  if (typeof submission.labellerId !== "string" ||
      !submission.labellerId.trim())
    fail(role + " submission requires a labellerId");
  if (isNaN(Date.parse(submission.submittedAt || "")))
    fail(role + " submission submittedAt must be a timestamp");
  const att = submission.attestations || {};
  for (const k of ["human", "independent", "blind"])
    if (att[k] !== true)
      fail(role + " attestation '" + k + "' must be true " +
        "(caller-asserted; this tool cannot prove it)");
  if (!Array.isArray(submission.labels))
    fail(role + " submission labels must be an array");
  const byRef = {};
  for (const l of submission.labels) {
    if (!plainObject(l) ||
        Object.keys(l).sort().join(",") !== "caseRef,label,rationale")
      fail(role + " label entries must be exactly " +
        "{caseRef,label,rationale}");
    if (byRef[l.caseRef]) fail(role + " labels " + l.caseRef + " twice");
    if (LABELS.indexOf(l.label) < 0)
      fail(role + " label for " + l.caseRef +
        " must be supported|contradicted|uncertain");
    if (typeof l.rationale !== "string")
      fail(role + " rationale for " + l.caseRef + " must be a string");
    byRef[l.caseRef] = l;
  }
  const refs = packet.cases.map(c => c.caseRef);
  const missing = refs.filter(r => !byRef[r]);
  const extra = Object.keys(byRef).filter(r => refs.indexOf(r) < 0);
  if (missing.length || extra.length)
    fail(role + " submission coverage mismatch: missing [" +
      missing.join(",") + "] extra [" + extra.join(",") + "]");
  return byRef;
}

/* Score one sealed practice submission. opts.ownerRationaleCheck:
 * "pass" | "fail" | "pending" (default pending) — the owner's read
 * that every rationale cites the passages shown. Mechanical counts
 * alone never produce PASS. Output carries no expected labels and
 * no per-case correctness. */
function scorePractice(wrapper, sealed, submission, opts) {
  const { packet, classTotals, passBar } =
    verifyPracticeBundle(wrapper, sealed);
  const byRef = validateSealedSubmission(submission, packet, "labeller");
  const rationaleCheck = (opts && opts.ownerRationaleCheck) || "pending";
  if (["pass", "fail", "pending"].indexOf(rationaleCheck) < 0)
    fail("ownerRationaleCheck must be pass|fail|pending");
  const perClass = {};
  for (const l of LABELS)
    perClass[l] = { correct: 0, total: classTotals[l] };
  let correct = 0, rationalePresent = 0;
  for (const a of sealed.answers) {
    const got = byRef[a.caseRef];
    if (got.label === a.expectedLabel) {
      correct++;
      perClass[a.expectedLabel].correct++;
    }
    if (got.rationale.trim().length >= 8) rationalePresent++;
  }
  const total = packet.cases.length;
  const countsPass = correct >= passBar.minCorrect &&
    LABELS.every(l => perClass[l].correct >= passBar.minPerLabelClass);
  const rationalesComplete = rationalePresent === total;
  const mechanicalPass = countsPass && rationalesComplete;
  const verdict = !mechanicalPass || rationaleCheck === "fail"
    ? "FAIL"
    : rationaleCheck === "pass" ? "PASS"
    : "PENDING_OWNER_RATIONALE_REVIEW";
  return {
    version: VERSION,
    kind: "apexvoidx-labelling-practice-score",
    ownerOnly: true,
    burnedForEvaluation: true,
    candidateId: submission.labellerId,
    packetId: packet.packetId,
    correct, total,
    perClass,
    passBar: { minCorrect: passBar.minCorrect, total: passBar.total,
      minPerLabelClass: passBar.minPerLabelClass },
    countsPass,
    rationalePresent, rationaleTotal: total, rationalesComplete,
    ownerRationaleCheck: rationaleCheck,
    mechanicalPass,
    verdict,
    eligibleForAuditPacket: verdict === "PASS",
    disclosure: "Practice screening only (burned set): aggregates " +
      "only, no expected labels or per-case correctness in this " +
      "output. PASS requires the owner's rationale read as well " +
      "as the counts; a practice pass proves definition skill on " +
      "resolved claims, not independence, and is never audit " +
      "evidence or a rating input.",
  };
}

/* Onboarding gate: only a practice PASS may proceed to an audit
 * packet. Anything else (FAIL, pending rationale review, missing
 * score) is blocked here, not waved through. */
function onboardingGate(score) {
  if (!plainObject(score) ||
      score.kind !== "apexvoidx-labelling-practice-score")
    return { eligible: false,
      reason: "no practice score on record: candidate has not " +
        "crossed the practice gate" };
  if (score.verdict === "PASS" && score.eligibleForAuditPacket)
    return { eligible: true,
      reason: "practice PASS (counts + owner rationale read); " +
        "eligible for an audit packet, selection still owner's" };
  return { eligible: false,
    reason: "practice verdict " + score.verdict +
      " is not PASS: candidate is thanked and not used; the bar " +
      "is not lowered and definitions are not loosened to fit" };
}

/* ---- Stage-order validation (B17 runbook §6-§7, mechanical) ---- */
const STAGE_ORDER = [
  "screeningConsented", "practiceSent", "practiceScored",
  "auditPacketExported", "packetAnchored", "labeller1Sealed",
  "labeller2Sealed", "kappaRecorded", "adjudicatorEngaged",
  "adjudicatorSealed", "imported",
];
function validateStageOrder(stages) {
  if (!plainObject(stages)) fail("stages must be an object");
  for (const k of Object.keys(stages))
    if (STAGE_ORDER.indexOf(k) < 0)
      fail("unknown stage '" + k + "' refused");
  let prev = null, prevKey = null;
  for (const k of STAGE_ORDER) {
    if (stages[k] === undefined) continue;
    const t = Date.parse(stages[k]);
    if (isNaN(t)) fail("stage " + k + " must be a timestamp");
    if (prev !== null && t < prev)
      fail("stage order violated: " + k + " (" + stages[k] +
        ") predates " + prevKey + " — kappa is recorded before " +
        "the adjudicator is engaged, labels are sealed before " +
        "assess, and anchoring precedes sending");
    prev = t; prevKey = k;
  }
  return { ok: true, stagesPresent:
    STAGE_ORDER.filter(k => stages[k] !== undefined) };
}

/* ---- Synthetic personas + synthetic audit packet ---- */
function nextLabel(l) { return LABELS[(LABELS.indexOf(l) + 1) % 3]; }

function practiceSubmission(packet, id, labelFor, rationaleFor) {
  return hal.sealSubmission({
    kind: hal.LABELS_KIND, version: hal.VERSION,
    packetId: packet.packetId, packetHash: packet.packetHash,
    role: "labeller", labellerId: id,
    submittedAt: "2026-12-27T18:00:00Z",
    attestations: { human: true, independent: true, blind: true },
    labels: packet.cases.map(c => ({
      caseRef: c.caseRef,
      label: labelFor(c.caseRef),
      rationale: rationaleFor(c.caseRef),
    })),
  });
}

function syntheticAuditCases(n) {
  const cases = [];
  for (let i = 0; i < n; i++) {
    const verdict = LABELS[i % 3];
    cases.push({
      id: "synthetic-b30-case-" + i,
      claim: "SYNTHETIC B30 dry-run claim " + i +
        " (invented; not a cohort case).",
      systemVerdict: verdict,
      evidence: [{
        passage: "Synthetic passage for dry-run case " + i +
          ", written only to exercise the labelling mechanism.",
        source: "B30 synthetic fixture",
        url: "https://example.invalid/b30-synthetic-" + i,
        retrievedAt: "2026-12-27T18:00:00Z",
        locator: "synthetic fixture, no real source",
      }],
    });
  }
  return cases;
}

function auditSubmission(packet, role, id, submittedAt, labelFor, refs) {
  const useRefs = refs || packet.cases.map(c => c.caseRef);
  return hal.sealSubmission({
    kind: hal.LABELS_KIND, version: hal.VERSION,
    packetId: packet.packetId, packetHash: packet.packetHash,
    role, labellerId: id, submittedAt,
    attestations: { human: true, independent: true, blind: true },
    labels: useRefs.map(r => ({
      caseRef: r, label: labelFor(r),
      rationale: "Synthetic rationale citing the synthetic " +
        "passage shown for this dry-run case.",
    })),
  });
}

function scenario(id, expected, run) {
  try {
    const observed = run();
    return { id, expected, observed, pass: observed === expected };
  } catch (e) {
    const observed = "refused: " + e.message;
    return { id, expected, observed,
      pass: expected === "refused" ||
        observed.indexOf(expected) >= 0 };
  }
}

/* Full deterministic dry run. wrapper/sealed are the B17 practice
 * files (burned). Every scenario states its expected outcome up
 * front; the report passes only if every observed outcome matches. */
function simulate(wrapper, sealed) {
  const { packet } = verifyPracticeBundle(wrapper, sealed);
  const expectedByRef = {};
  for (const a of sealed.answers) expectedByRef[a.caseRef] = a.expectedLabel;
  const refsByClass = { supported: [], contradicted: [], uncertain: [] };
  for (const c of packet.cases)
    refsByClass[expectedByRef[c.caseRef]].push(c.caseRef);
  const cite = () =>
    "Synthetic rationale citing the passages shown for this case.";
  const persona = (id, mutate, rationaleFor) => {
    const labels = Object.assign({}, expectedByRef);
    mutate(labels);
    return practiceSubmission(packet, id, r => labels[r],
      rationaleFor || cite);
  };
  const scenarios = [];
  const scores = {};

  const practiceScenarios = [
    ["practice-perfect-synthetic", "PASS 12/12", () =>
      persona("synthetic-persona-perfect", () => {})],
    ["practice-near-miss-pass-synthetic", "PASS 10/12", () =>
      persona("synthetic-persona-near-miss", labels => {
        /* One flip in each of two classes: 10/12, classes 3/3/4. */
        for (const l of ["supported", "contradicted"]) {
          const r = refsByClass[l][0];
          labels[r] = nextLabel(labels[r]);
        }
      })],
    ["practice-per-class-fail-synthetic", "FAIL 10/12", () =>
      persona("synthetic-persona-per-class", labels => {
        /* Two flips in one class: 10/12 but that class is 2/4 —
         * proves the per-class gate is not redundant. */
        for (const r of refsByClass.uncertain.slice(0, 2))
          labels[r] = nextLabel(labels[r]);
      })],
    ["practice-single-label-fail-synthetic", "FAIL 4/12", () =>
      persona("synthetic-persona-single-label", labels => {
        for (const r of Object.keys(labels)) labels[r] = "supported";
      })],
    ["practice-missing-rationales-synthetic", "FAIL 12/12", () =>
      persona("synthetic-persona-no-rationale", () => {}, () => "")],
  ];
  for (const [id, expected, make] of practiceScenarios) {
    scenarios.push(scenario(id, expected, () => {
      const s = scorePractice(wrapper, sealed, make(),
        { ownerRationaleCheck: "pass" });
      scores[id] = s;
      return s.verdict + " " + s.correct + "/" + s.total;
    }));
  }
  scenarios.push(scenario("practice-pending-rationale-review",
    "PENDING_OWNER_RATIONALE_REVIEW", () => {
      const s = scorePractice(wrapper, sealed,
        persona("synthetic-persona-pending", () => {}), {});
      return s.verdict;
    }));
  scenarios.push(scenario("onboarding-gate-blocks-fail",
    "blocked", () =>
      onboardingGate(scores["practice-single-label-fail-synthetic"])
        .eligible ? "eligible" : "blocked"));
  scenarios.push(scenario("onboarding-gate-admits-pass",
    "eligible", () =>
      onboardingGate(scores["practice-perfect-synthetic"])
        .eligible ? "eligible" : "blocked"));
  scenarios.push(scenario("onboarding-gate-blocks-unscored",
    "blocked", () =>
      onboardingGate(null).eligible ? "eligible" : "blocked"));

  /* Synthetic audit stage: 24 invented cases, system verdicts
   * balanced 8/8/8. Labeller A swaps one supported/contradicted
   * pair against the system (2 final errors, marginals preserved);
   * labeller B cycle-flips one case of each class away from A
   * (3 disagreements, marginals preserved). Hand arithmetic:
   * agreement 21/24 = 0.875, pe = 1/3, kappa = 0.8125. */
  const { packet: auditPacket, coordinator } = hal.exportAuditPacket(
    syntheticAuditCases(24),
    { seed: "b30-synthetic-dry-run-seed", sampleSize: 24 });
  const systemByRef = {};
  for (const m of coordinator.mapping)
    systemByRef[m.caseRef] = m.systemVerdict;
  const auditRefs = auditPacket.cases.map(c => c.caseRef);
  const firstOf = (label, exclude) => auditRefs.find(r =>
    systemByRef[r] === label && !(exclude || []).includes(r));
  const swapS = firstOf("supported"), swapC = firstOf("contradicted");
  const aLabels = Object.assign({}, systemByRef);
  aLabels[swapS] = "contradicted";
  aLabels[swapC] = "supported";
  const bLabels = Object.assign({}, aLabels);
  const flipRefs = ["supported", "contradicted", "uncertain"].map(l =>
    auditRefs.find(r => aLabels[r] === l &&
      r !== swapS && r !== swapC));
  for (const r of flipRefs) bLabels[r] = nextLabel(bLabels[r]);
  const subA = auditSubmission(auditPacket, "labeller",
    "synthetic-labeller-a", "2026-12-27T19:00:00Z", r => aLabels[r]);
  const subB = auditSubmission(auditPacket, "labeller",
    "synthetic-labeller-b", "2026-12-27T19:30:00Z", r => bLabels[r]);
  let assessed = null, imported = null;
  scenarios.push(scenario("audit-assess-kappa-synthetic",
    "kappa 0.8125 agreement 0.875 disagreements 3 cap false", () => {
      assessed = hal.assessLabellers(
        auditPacket, coordinator, subA, subB);
      const p = assessed.preAdjudication;
      return "kappa " + p.kappa + " agreement " + p.rawAgreement +
        " disagreements " + p.disagreementCount +
        " cap " + p.conditionalCap;
    }));
  scenarios.push(scenario("audit-import-synthetic",
    "errors 2/24 adjudicated 3", () => {
      const subAdj = auditSubmission(auditPacket, "adjudicator",
        "synthetic-adjudicator", "2026-12-27T20:00:00Z",
        r => aLabels[r], assessed.preAdjudication.disagreements);
      imported = hal.importLabels(
        auditPacket, coordinator, subA, subB, subAdj);
      return "errors " + imported.audit.errors + "/" +
        imported.audit.decided + " adjudicated " +
        imported.adjudication.resolvedCount;
    }));
  scenarios.push(scenario("audit-low-kappa-cap-synthetic",
    "kappa 0 cap true", () => {
      const subLow = auditSubmission(auditPacket, "labeller",
        "synthetic-labeller-low", "2026-12-27T19:30:00Z",
        () => "uncertain");
      const p = hal.assessLabellers(
        auditPacket, coordinator, subA, subLow).preAdjudication;
      return "kappa " + p.kappa + " cap " + p.conditionalCap;
    }));
  scenarios.push(scenario("audit-single-category-kappa-synthetic",
    "kappa null cap true", () => {
      const mk = id => auditSubmission(auditPacket, "labeller", id,
        "2026-12-27T19:30:00Z", () => "uncertain");
      const p = hal.assessLabellers(auditPacket, coordinator,
        mk("synthetic-labeller-x"), mk("synthetic-labeller-y"))
        .preAdjudication;
      return "kappa " + p.kappa + " cap " + p.conditionalCap;
    }));

  /* Refusal modes: each must fail closed, never silently repair. */
  scenarios.push(scenario("refuse-tampered-practice-submission",
    "refused", () => {
      const sub = clone(persona("synthetic-persona-tamper", () => {}));
      sub.labels[0].label = nextLabel(sub.labels[0].label);
      scorePractice(wrapper, sealed, sub,
        { ownerRationaleCheck: "pass" });
      return "accepted";
    }));
  scenarios.push(scenario("refuse-weakened-pass-bar",
    "refused", () => {
      const weak = clone(sealed);
      weak.passBar.minCorrect = 6;
      weak.passBar.minPerLabelClass = 1;
      const unsigned = clone(weak);
      delete unsigned.answersHash;
      weak.answersHash = ce.sha256Hex(
        "b17-practice-answers:" + hal.canonical(unsigned));
      verifyPracticeBundle(wrapper, weak);
      return "accepted";
    }));
  scenarios.push(scenario("refuse-edited-answer-key",
    "refused", () => {
      const edited = clone(sealed);
      edited.answers[0].expectedLabel =
        nextLabel(edited.answers[0].expectedLabel);
      verifyPracticeBundle(wrapper, edited);
      return "accepted";
    }));
  scenarios.push(scenario("refuse-same-labeller-twice",
    "refused", () => {
      hal.assessLabellers(auditPacket, coordinator, subA, subA);
      return "accepted";
    }));
  scenarios.push(scenario("refuse-adjudicator-is-labeller",
    "refused", () => {
      const subAdj = auditSubmission(auditPacket, "adjudicator",
        "synthetic-labeller-a", "2026-12-27T20:00:00Z",
        r => aLabels[r], assessed.preAdjudication.disagreements);
      hal.importLabels(auditPacket, coordinator, subA, subB, subAdj);
      return "accepted";
    }));
  scenarios.push(scenario("refuse-adjudicator-predates-labellers",
    "refused", () => {
      const subAdj = auditSubmission(auditPacket, "adjudicator",
        "synthetic-adjudicator-early", "2026-12-27T18:30:00Z",
        r => aLabels[r], assessed.preAdjudication.disagreements);
      hal.importLabels(auditPacket, coordinator, subA, subB, subAdj);
      return "accepted";
    }));
  scenarios.push(scenario("refuse-out-of-order-stages",
    "refused", () => {
      validateStageOrder({
        kappaRecorded: "2026-12-27T20:00:00Z",
        adjudicatorEngaged: "2026-12-27T19:00:00Z",
      });
      return "accepted";
    }));
  const stageCheck = validateStageOrder({
    screeningConsented: "2026-12-27T17:00:00Z",
    practiceSent: "2026-12-27T17:05:00Z",
    practiceScored: "2026-12-27T18:00:00Z",
    auditPacketExported: "2026-12-27T18:10:00Z",
    packetAnchored: "2026-12-27T18:15:00Z",
    labeller1Sealed: "2026-12-27T19:00:00Z",
    labeller2Sealed: "2026-12-27T19:30:00Z",
    kappaRecorded: "2026-12-27T19:35:00Z",
    adjudicatorEngaged: "2026-12-27T19:40:00Z",
    adjudicatorSealed: "2026-12-27T20:00:00Z",
    imported: "2026-12-27T20:05:00Z",
  });

  const passed = scenarios.filter(s => s.pass).length;
  return {
    version: VERSION,
    kind: "apexvoidx-labeller-onboarding-dry-run",
    synthetic: true,
    evidenceClass: "synthetic-mechanism-only",
    notice: SYNTHETIC_NOTICE,
    labellersSecured: false,
    gateB: "unchanged BLOCKED (owner): two independent labellers " +
      "+ distinct adjudicator unsecured; cohort 51/60 counts " +
      "only, 58 locked resolved N=0, rating 3.8/5 frozen",
    practice: {
      packetId: packet.packetId,
      burnedForEvaluation: true,
      scores: Object.keys(scores).map(k => ({
        scenario: k, verdict: scores[k].verdict,
        correct: scores[k].correct, total: scores[k].total,
        perClass: scores[k].perClass,
      })),
    },
    audit: {
      syntheticCases: auditPacket.cases.length,
      packetHash: auditPacket.packetHash,
      preAdjudication: assessed ? assessed.preAdjudication : null,
      importAudit: imported ? imported.audit : null,
    },
    stageOrder: stageCheck,
    scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: [
      "Synthetic personas derive from the sealed key / synthetic " +
        "coordinator record: scoring and kappa arithmetic are " +
        "proven, human labelling skill and independence are not.",
      "Rationale quality is an owner read; the tool checks " +
        "presence only and never auto-passes it.",
      "Anchoring (A7) is stage-order checked, not performed; " +
        "identity/humanity/independence remain caller-asserted.",
      "Practice set is burned and single-cohort (B17): a future " +
        "recruitment round needs a fresh practice set.",
      "No cohort/queue content was read; nothing was contacted, " +
        "sent, spent, published or deployed.",
    ],
  };
}

module.exports = {
  VERSION, PRACTICE_VERSION, PASS_BAR_FLOOR, STAGE_ORDER,
  SYNTHETIC_NOTICE, verifyPracticeBundle, scorePractice,
  onboardingGate, validateStageOrder, simulate,
};

/* CLI (offline; reads only the named files, prints JSON):
 *   node tools/labeller-onboarding-dry-run.js simulate
 *   node tools/labeller-onboarding-dry-run.js score-practice \
 *     <submission.json> [--rationale-check pass|fail|pending]
 * simulate exits 0 only if every scenario matches its expectation.
 * score-practice exits 0 on PASS, 1 on FAIL/pending, 2 on
 * usage/parse/refusal. Practice files are the burned B17 pair in
 * docs/; the sealed key is owner-only and never printed. */
if (require.main === module) {
  const fs = require("node:fs");
  const path = require("node:path");
  const root = path.join(__dirname, "..");
  const load = p => JSON.parse(fs.readFileSync(p, "utf8"));
  const wrapper = () => load(path.join(root,
    "docs/independent-labelling-practice-packet.json"));
  const sealed = () => load(path.join(root,
    "docs/independent-labelling-practice-answers.sealed.json"));
  const args = process.argv.slice(2);
  try {
    if (args.length === 1 && args[0] === "simulate") {
      const out = simulate(wrapper(), sealed());
      process.stdout.write(JSON.stringify(out, null, 2) + "\n");
      process.exit(out.summary.allPassed ? 0 : 1);
    } else if (args[0] === "score-practice" && args[1]) {
      let rationaleCheck = "pending";
      const i = args.indexOf("--rationale-check");
      if (i >= 0) rationaleCheck = args[i + 1];
      const out = scorePractice(wrapper(), sealed(), load(args[1]),
        { ownerRationaleCheck: rationaleCheck });
      process.stdout.write(JSON.stringify(out, null, 2) + "\n");
      process.exit(out.verdict === "PASS" ? 0 : 1);
    } else {
      console.error("usage: node tools/labeller-onboarding-dry-run.js " +
        "simulate | score-practice <submission.json> " +
        "[--rationale-check pass|fail|pending]");
      process.exit(2);
    }
  } catch (e) {
    console.error("refused: " + e.message);
    process.exit(2);
  }
}
