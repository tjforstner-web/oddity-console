"use strict";
/* ApexVoidX B43: synthetic end-to-end cohort sealing dry run.
 *
 * Why: the real cohort may reach 60 included within days (51/60
 * included, 3 excluded, counts only). B29 (sealing readiness state
 * machine), B30 (labeller onboarding) and B13 (human-audit
 * labelling) each exist, but the full chain — intake stops at 60,
 * blind extension check, owner-authorized extension or sealing,
 * two blind labellers, labels sealed, kappa pre-adjudication,
 * adjudication sealed, only then arm outputs — had never been
 * walked end to end as one pipeline. This tool walks it now,
 * offline, on SYNTHETIC cases generated in-code, so mechanical /
 * ordering failures surface BEFORE any real sealing.
 *
 * SYNTHETIC ONLY, by construction:
 *  - Every case id, subject code, label and persona is generated
 *    deterministically in this file and labelled synthetic in
 *    every output. No real cohort or queue claim content is read,
 *    inspected, labelled, scored or echoed anywhere here; the
 *    real cohort is untouched (counts only, as always).
 *  - Input is an allowlist of counts / role ids / thresholds are
 *    NOT input: the pre-registered bars (stop 60, label-class
 *    floor 8, subject share cap 60%, hard cap 84) are frozen
 *    constants inherited from B29. Any config field attempting to
 *    weaken them, and any content-bearing field (claim text,
 *    proposition, passage, per-case labels, arm outputs), is
 *    refused whole — never silently repaired.
 *  - Output is counts, hashes, kappa arithmetic and scenario
 *    verdicts only. Synthetic claim/passage strings exist solely
 *    inside the in-memory B13 packet the mechanism requires; they
 *    are never printed in the report.
 *
 * Honesty limits: this proves PLUMBING ONLY. It proves no human
 * labelling skill, no labeller independence (personas are
 * constructed on the owner side; same-model work is UNVERIFIED),
 * no accuracy and no learning. Labellers remain unsecured
 * (owner-blocked; nobody is contacted, nothing is spent), B6/B3
 * remain blocked, resolved predictions N=0, Gate B stays
 * FAIL/BLOCKED and the rating stays 3.8/5 frozen. The frozen
 * grader/scoring is untouched; nothing is published or deployed.
 */

const b29 = require("./cohort-sealing-readiness.js");
const hal = require("../site/assets/human-audit-labelling.js");
const ce = require("../site/assets/competitive-engine.js");

const VERSION = "cohort-sealing-dry-run-v1-2026-12-28";
const LABELS = ["supported", "contradicted", "uncertain"];
const SUBJECTS = ["synthetic-subject-a", "synthetic-subject-b",
  "synthetic-subject-c"];
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B43): every case, label and persona is " +
  "generated in-code. This is a plumbing proof only — it proves " +
  "no human skill, no independence, no accuracy and no learning. " +
  "The real cohort is untouched (counts only: 51/60 included, " +
  "3 excluded); labellers remain unsecured (owner-blocked), " +
  "B6/B3 remain blocked, resolved N=0, Gate B FAIL/BLOCKED, " +
  "rating 3.8/5 frozen, nothing published or deployed.";

/* Frozen bars, inherited from B29 — never weakened by config. */
const BARS = Object.freeze({
  target: b29.TARGET,            /* intake stops at 60 */
  maxN: b29.MAX_N,               /* hard cap 84 even if extended */
  labelClassFloor: b29.LABEL_CLASS_FLOOR,   /* trigger: class < 8 */
  subjectShareCap: b29.SUBJECT_SHARE_CAP,   /* trigger: share > 60% */
});
const ROLES = Object.freeze({
  intake: "synthetic-intake", labeller1: "synthetic-labeller-1",
  labeller2: "synthetic-labeller-2",
  adjudicator: "synthetic-adjudicator", scorer: "synthetic-scorer",
  tuner: "synthetic-tuner", evaluator: "synthetic-evaluator",
  ownerAuthorizer: "synthetic-owner",
});
/* Deterministic synthetic clock: stage order is explicit, never
 * wall-clock dependent. */
const T = Object.freeze({
  intakeStopped: "2027-01-10T12:00:00Z",
  caseListFrozen: "2027-01-10T12:05:00Z",
  extensionHashed: "2027-01-10T12:10:00Z",
  authorized: "2027-01-10T13:00:00Z",
  labeller1Sealed: "2027-01-11T12:00:00Z",
  labeller2Sealed: "2027-01-11T13:00:00Z",
  labelsSealed: "2027-01-11T13:05:00Z",
  kappaRecorded: "2027-01-11T13:10:00Z",
  adjudicationSealed: "2027-01-11T14:00:00Z",
  armOutputsSeen: "2027-01-11T15:00:00Z",
});

function fail(msg) { throw new Error(msg); }
function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function hashOf(tag, value) {
  return ce.sha256Hex(VERSION + ":" + tag + ":" + hal.canonical(value));
}
function nextLabel(l) { return LABELS[(LABELS.indexOf(l) + 1) % 3]; }

/* ---- Config: allowlist only; bars and content refused ---- */
const CONFIG_ALLOWLIST = ["scenario"];
const BAR_FIELDS = ["target", "maxN", "labelClassFloor",
  "subjectShareCap", "minCorrect", "kappaFloor", "passBar"];
const CONTENT_FIELDS = ["claim", "claims", "proposition", "passage",
  "passages", "text", "labels", "caseLabels", "armOutputs",
  "grades", "queue", "cohortCases"];
function validateConfig(config) {
  if (config === undefined) return {};
  if (!plainObject(config)) fail("config must be an object");
  for (const k of Object.keys(config)) {
    if (BAR_FIELDS.indexOf(k) >= 0)
      fail("refused config field '" + k + "': the pre-registered " +
        "bars (stop " + BARS.target + ", label class < " +
        BARS.labelClassFloor + ", subject share > " +
        (BARS.subjectShareCap * 100) + "%, cap " + BARS.maxN +
        ") are frozen; a dry run never weakens them");
    if (CONTENT_FIELDS.indexOf(k) >= 0)
      fail("refused content-bearing config field '" + k +
        "': synthetic cases are generated in-code; real cohort/" +
        "queue content never enters this tool");
    if (CONFIG_ALLOWLIST.indexOf(k) < 0)
      fail("refused unknown config field '" + k +
        "': allowlist is " + CONFIG_ALLOWLIST.join(", "));
  }
  if (config.scenario !== undefined &&
      ["no-extension", "extension"].indexOf(config.scenario) < 0)
    fail("config.scenario must be no-extension|extension");
  return config;
}

/* ---- Deterministic synthetic case generation (in-code only) ----
 * Balanced main run: labels cycle 20/20/20 over 60, subjects cycle
 * 20/20/20 — no extension trigger. Variants below reshape the
 * aggregate counts only, to exercise the trigger arithmetic. */
function syntheticCases(n, labelFor, subjectFor) {
  const cases = [];
  for (let i = 0; i < n; i++) {
    cases.push({
      id: "synthetic-b43-case-" + String(i).padStart(3, "0"),
      synthetic: true,
      subject: subjectFor ? subjectFor(i) : SUBJECTS[i % 3],
      syntheticLabel: labelFor ? labelFor(i) : LABELS[i % 3],
    });
  }
  return cases;
}
function aggregateCounts(cases, key) {
  const counts = {};
  for (const c of cases) counts[c[key]] = (counts[c[key]] || 0) + 1;
  return counts;
}
/* B13 packet input for synthetic cases. The claim/passage strings
 * are invented fixture text the mechanism requires; they stay in
 * memory and never appear in any report this tool emits. */
function packetInput(cases) {
  return cases.map((c, i) => ({
    id: c.id,
    claim: "SYNTHETIC B43 dry-run claim " + i +
      " (invented in-code; not a cohort case).",
    systemVerdict: c.syntheticLabel,
    evidence: [{
      passage: "Synthetic passage for B43 dry-run case " + i +
        ", written only to exercise the labelling mechanism.",
      source: "B43 synthetic fixture",
      url: "https://example.invalid/b43-synthetic-" + i,
      retrievedAt: T.caseListFrozen,
      locator: "synthetic fixture, no real source",
    }],
  }));
}

/* ---- The pipeline: explicit stages, fail-closed ordering ---- */
const STAGES = ["INTAKE", "STOPPED_AT_60", "EXTENSION_CHECKED",
  "EXTENSION_INTAKE", "CASE_LIST_FROZEN", "LABELLING",
  "LABELS_SEALED", "KAPPA_RECORDED", "ADJUDICATION_SEALED",
  "ARM_OUTPUTS_RELEASED"];

function createPipeline(config) {
  validateConfig(config);
  const state = {
    stage: "INTAKE", cases: [], excluded: 0,
    extensionCheck: null, trigger: null, authorization: null,
    caseListFreezeHash: null, packet: null, coordinator: null,
    submissions: {}, labelsSealedHash: null, kappa: null,
    adjudication: null, armOutputs: null, log: [],
  };
  function requireStage(allowed, action) {
    if (allowed.indexOf(state.stage) < 0)
      fail("out of order: " + action + " refused at stage " +
        state.stage + " (requires " + allowed.join("|") +
        "); stages never skip and are never repaired after the fact");
  }
  function intakeCap() {
    if (state.authorization) return state.authorization.maxIncluded;
    return BARS.target;
  }

  const api = {
    state,
    /* Intake: consecutive synthetic cases only. The 61st case is
     * refused unless a valid extension authorization is already
     * recorded; nothing ever exceeds the hard cap. */
    intake(cases) {
      if (state.stage === "STOPPED_AT_60" ||
          state.stage === "EXTENSION_CHECKED")
        fail("intake refused: stop rule — intake stopped at " +
          BARS.target + "; further cases require a triggered " +
          "blind check plus owner authorization bound to its hash");
      requireStage(["INTAKE", "EXTENSION_INTAKE"], "intake");
      if (!Array.isArray(cases) || !cases.length)
        fail("intake requires a non-empty array of synthetic cases");
      if (state.cases.length + cases.length > intakeCap())
        fail("intake refused whole: batch of " + cases.length +
          " would take included to " +
          (state.cases.length + cases.length) + ", past the stop " +
          "cap " + intakeCap() + "; nothing was added");
      /* Validate the whole batch before adding any of it:
       * a refused batch leaves intake untouched. */
      const batchIds = new Set();
      for (const c of cases) {
        if (!plainObject(c) || c.synthetic !== true ||
            typeof c.id !== "string" ||
            c.id.indexOf("synthetic-b43-case-") !== 0)
          fail("intake refused: only in-code synthetic cases " +
            "(synthetic-b43-case-*) may enter this dry run");
        for (const k of Object.keys(c))
          if (CONTENT_FIELDS.indexOf(k) >= 0)
            fail("intake refused: content-bearing field '" + k +
              "' on " + c.id + "; counts/ids only");
        if (batchIds.has(c.id) ||
            state.cases.some(x => x.id === c.id))
          fail("intake refused: duplicate synthetic case " + c.id);
        batchIds.add(c.id);
      }
      for (const c of cases) state.cases.push(clone(c));
      if (state.stage === "INTAKE" &&
          state.cases.length === BARS.target) {
        state.stage = "STOPPED_AT_60";
        state.log.push("intake stopped at " + BARS.target);
      }
      return { included: state.cases.length, stage: state.stage };
    },
    /* Blind extension check from aggregate synthetic counts only,
     * hashed before any arm output exists, evaluator-held. The
     * verdict comes from B29's own trigger arithmetic. */
    runExtensionCheck() {
      requireStage(["STOPPED_AT_60"], "extension check");
      const record = {
        synthetic: true,
        included: state.cases.length,
        labelClassCounts: aggregateCounts(state.cases, "syntheticLabel"),
        subjectCounts: aggregateCounts(state.cases, "subject"),
        evaluatorHeld: true, armsSeenBeforeHash: false,
      };
      const checkHash = hashOf("extension-check", record);
      state.extensionCheck = {
        labelClassCounts: record.labelClassCounts,
        subjectCounts: record.subjectCounts,
        evaluatorHeld: true, checkHash,
        hashedAt: T.extensionHashed, armsSeenBeforeHash: false,
      };
      state.trigger = b29.extensionTrigger(
        state.extensionCheck, BARS.target);
      if (!state.trigger.evaluated)
        fail("extension check refused by B29 arithmetic: " +
          state.trigger.errors.join("; "));
      state.stage = "EXTENSION_CHECKED";
      state.log.push("blind extension check hashed; triggered=" +
        state.trigger.triggered);
      return { triggered: state.trigger.triggered,
        labelTrigger: state.trigger.labelTrigger,
        subjectTrigger: state.trigger.subjectTrigger,
        smallestLabelClassCount: state.trigger.smallestLabelClassCount,
        largestSubjectShare: state.trigger.largestSubjectShare,
        checkHash };
    },
    /* Extension: trigger alone authorizes nothing. Requires an
     * owner authorization bound to the exact check hash, capped
     * at the hard cap. Validated through B29 assessCohort. */
    authorizeExtension(auth) {
      requireStage(["EXTENSION_CHECKED"], "extension authorization");
      if (!plainObject(auth))
        fail("extension refused: no owner authorization record — " +
          "a met trigger authorizes nothing by itself");
      for (const k of Object.keys(auth))
        if (["authorizedBy", "authorizedAt", "extensionCheckHash",
             "maxIncluded"].indexOf(k) < 0)
          fail("extension authorization refused field '" + k + "'");
      const verdict = b29.assessCohort({
        included: BARS.target, excluded: state.excluded,
        roles: ROLES, extensionCheck: state.extensionCheck,
        extensionAuthorization: auth,
      });
      if (!verdict.ok || verdict.state !== "EXTENSION_AUTHORIZED_INTAKE")
        fail("extension refused: " +
          (verdict.errors.join("; ") || "state " + verdict.state));
      state.authorization = clone(auth);
      state.stage = "EXTENSION_INTAKE";
      state.log.push("extension authorized to maxIncluded=" +
        auth.maxIncluded);
      return { maxIncluded: auth.maxIncluded, stage: state.stage };
    },
    /* Freeze the final case list (60, or authorized extension
     * count) and export the blind B13 packet. Labellers see the
     * packet only: no system verdict, no other labeller. */
    freezeCaseList() {
      requireStage(["EXTENSION_CHECKED", "EXTENSION_INTAKE"],
        "case-list freeze");
      if (state.trigger.triggered && !state.authorization &&
          state.stage === "EXTENSION_CHECKED")
        fail("freeze refused: extension triggered but no owner " +
          "decision recorded; intake stays stopped and sealing " +
          "waits for the owner (never self-authorized)");
      if (state.authorization &&
          state.cases.length !== state.authorization.maxIncluded)
        fail("freeze refused: extension intake incomplete (" +
          state.cases.length + "/" +
          state.authorization.maxIncluded + ")");
      state.caseListFreezeHash = hashOf("case-list",
        state.cases.map(c => c.id));
      const exported = hal.exportAuditPacket(
        packetInput(state.cases),
        { seed: "b43-synthetic-dry-run-seed",
          sampleSize: state.cases.length });
      state.packet = exported.packet;
      state.coordinator = exported.coordinator;
      /* Blindness is structural: the packet carries no verdicts. */
      for (const c of state.packet.cases)
        if ("systemVerdict" in c)
          fail("blindness violated: packet case carries a verdict");
      state.stage = "CASE_LIST_FROZEN";
      state.log.push("case list frozen (" + state.cases.length +
        "); blind packet exported");
      return { included: state.cases.length,
        caseListFreezeHash: state.caseListFreezeHash,
        packetHash: state.packet.packetHash };
    },
    /* One blind labeller submission, sealed on receipt. The same
     * person in both labeller roles (or as adjudicator) is
     * refused here and again by B13/B29. */
    submitLabels(role, labellerId, labelFor, submittedAt) {
      requireStage(["CASE_LIST_FROZEN", "LABELLING"],
        "labeller submission");
      if (["labeller1", "labeller2"].indexOf(role) < 0)
        fail("submission role must be labeller1|labeller2");
      if (state.submissions[role])
        fail(role + " already sealed; resubmission refused");
      const other = role === "labeller1" ? "labeller2" : "labeller1";
      if (state.submissions[other] &&
          state.submissions[other].labellerId === labellerId)
        fail("role separation violated: " + labellerId +
          " cannot be both labellers (independence refused whole)");
      if (labellerId === ROLES.adjudicator ||
          labellerId === ROLES.intake || labellerId === ROLES.scorer ||
          labellerId === ROLES.tuner)
        fail("role separation violated: " + labellerId +
          " already holds a separated role");
      const byId = {};
      for (const c of state.cases) byId[c.id] = c;
      const refToId = {};
      for (const m of state.coordinator.mapping)
        refToId[m.caseRef] = m.caseId;
      const submission = hal.sealSubmission({
        kind: hal.LABELS_KIND, version: hal.VERSION,
        packetId: state.packet.packetId,
        packetHash: state.packet.packetHash,
        role: "labeller", labellerId, submittedAt,
        attestations: { human: true, independent: true, blind: true },
        labels: state.packet.cases.map(c => ({
          caseRef: c.caseRef,
          label: labelFor(byId[refToId[c.caseRef]]),
          rationale: "Synthetic rationale citing the synthetic " +
            "passage shown for this dry-run case.",
        })),
      });
      state.submissions[role] = submission;
      state.stage = "LABELLING";
      state.log.push(role + " sealed (" + labellerId + ")");
      return { role, labellerId,
        submissionHash: submission.submissionHash };
    },
    /* Seal both label sets (combined hash) — the load-bearing
     * seal that must precede any arm output. */
    sealLabels() {
      requireStage(["LABELLING"], "label sealing");
      if (!state.submissions.labeller1 || !state.submissions.labeller2)
        fail("label sealing refused: both labellers must be " +
          "sealed first");
      state.labelsSealedHash = hashOf("labels-sealed", {
        labeller1: state.submissions.labeller1.submissionHash,
        labeller2: state.submissions.labeller2.submissionHash,
        caseListFreezeHash: state.caseListFreezeHash,
      });
      state.stage = "LABELS_SEALED";
      state.log.push("labels sealed");
      return { labelsSealedHash: state.labelsSealedHash };
    },
    /* Kappa pre-adjudication via B13 assess. Tampered submissions
     * fail B13 hash verification here, whole. */
    recordKappa() {
      requireStage(["LABELS_SEALED"], "kappa recording");
      const assessed = hal.assessLabellers(state.packet,
        state.coordinator, state.submissions.labeller1,
        state.submissions.labeller2);
      state.kappa = assessed.preAdjudication;
      state.stage = "KAPPA_RECORDED";
      state.log.push("kappa recorded pre-adjudication: " +
        state.kappa.kappa);
      return clone(state.kappa);
    },
    /* Adjudication only after kappa; adjudicator distinct from
     * both labellers; sealed via B13 import. */
    adjudicate(adjudicatorId, labelFor, submittedAt) {
      requireStage(["KAPPA_RECORDED"], "adjudication");
      if (adjudicatorId === state.submissions.labeller1.labellerId ||
          adjudicatorId === state.submissions.labeller2.labellerId)
        fail("role separation violated: adjudicator cannot be a " +
          "labeller");
      const byId = {};
      for (const c of state.cases) byId[c.id] = c;
      const refToId = {};
      for (const m of state.coordinator.mapping)
        refToId[m.caseRef] = m.caseId;
      const subAdj = hal.sealSubmission({
        kind: hal.LABELS_KIND, version: hal.VERSION,
        packetId: state.packet.packetId,
        packetHash: state.packet.packetHash,
        role: "adjudicator", labellerId: adjudicatorId, submittedAt,
        attestations: { human: true, independent: true, blind: true },
        labels: state.kappa.disagreements.map(r => ({
          caseRef: r, label: labelFor(byId[refToId[r]]),
          rationale: "Synthetic adjudication rationale citing " +
            "the synthetic passage shown.",
        })),
      });
      const imported = hal.importLabels(state.packet,
        state.coordinator, state.submissions.labeller1,
        state.submissions.labeller2, subAdj);
      state.adjudication = {
        adjudicatorId, submissionHash: subAdj.submissionHash,
        resolvedCount: imported.adjudication.resolvedCount,
        audit: imported.audit,
      };
      state.stage = "ADJUDICATION_SEALED";
      state.log.push("adjudication sealed; resolved " +
        imported.adjudication.resolvedCount);
      return clone(state.adjudication);
    },
    /* Arm gate: refused before labels are sealed, refused again
     * between label sealing and adjudication sealing, released
     * (synthetic counts only) only after adjudication is sealed.
     * Cross-checked against B29's sealing-order validation. */
    requestArmOutputs() {
      if (state.stage !== "ADJUDICATION_SEALED")
        fail("arm outputs refused at stage " + state.stage +
          ": labels must be sealed, kappa recorded and " +
          "adjudication sealed before any arm output is seen");
      const verdict = b29.assessCohort({
        included: state.cases.length, excluded: state.excluded,
        roles: ROLES, extensionCheck: state.extensionCheck,
        extensionAuthorization: state.authorization || undefined,
        sealing: {
          intakeStoppedAt: T.intakeStopped,
          caseListFreezeHash: state.caseListFreezeHash,
          caseListFrozenAt: T.caseListFrozen,
          labelsSealedHash: state.labelsSealedHash,
          labelsSealedAt: T.labelsSealed,
          kappaRecordedAt: T.kappaRecorded,
          adjudicationSealedAt: T.adjudicationSealed,
          armOutputsSeenAt: T.armOutputsSeen,
        },
      });
      if (!verdict.ok)
        fail("arm outputs refused by B29 sealing validation: " +
          verdict.errors.join("; "));
      state.armOutputs = {
        synthetic: true,
        note: "Synthetic arm summary (counts only): released " +
          "only after adjudication sealing; proves gating, " +
          "not arm quality.",
        included: state.cases.length,
        decided: state.adjudication.audit.decided,
        errors: state.adjudication.audit.errors,
        abstains: state.adjudication.audit.abstains,
        b29State: verdict.state,
      };
      state.stage = "ARM_OUTPUTS_RELEASED";
      state.log.push("synthetic arm outputs released post-sealing");
      return clone(state.armOutputs);
    },
  };
  return api;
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

/* Main no-extension walk. Labeller 1 = synthetic truth (balanced
 * 20/20/20). Labeller 2 cycle-flips the first 2 cases of each
 * class (6 flips, marginals preserved 20/20/20).
 * Hand arithmetic: agreement 54/60 = 0.9; pe = 3*(1/3*1/3) = 1/3;
 * kappa = (0.9 - 1/3) / (1 - 1/3) = 0.85 exactly. */
function mainWalk() {
  const p = createPipeline({ scenario: "no-extension" });
  const cases = syntheticCases(BARS.target);
  p.intake(cases.slice(0, 51));
  const at51 = b29.assessCohort({ included: 51, excluded: 3,
    roles: ROLES });
  p.intake(cases.slice(51));
  const check = p.runExtensionCheck();
  const frozen = p.freezeCaseList();
  const flipIds = new Set();
  for (const l of LABELS)
    cases.filter(c => c.syntheticLabel === l).slice(0, 2)
      .forEach(c => flipIds.add(c.id));
  p.submitLabels("labeller1", ROLES.labeller1,
    c => c.syntheticLabel, T.labeller1Sealed);
  p.submitLabels("labeller2", ROLES.labeller2,
    c => flipIds.has(c.id) ? nextLabel(c.syntheticLabel)
                           : c.syntheticLabel,
    T.labeller2Sealed);
  const sealed = p.sealLabels();
  const kappa = p.recordKappa();
  const adjudication = p.adjudicate(ROLES.adjudicator,
    c => c.syntheticLabel, T.adjudicationSealed);
  const arms = p.requestArmOutputs();
  return { p, at51, check, frozen, sealed, kappa, adjudication, arms };
}

/* Extension walk: label class of 7 (< 8) triggers; owner auth
 * bound to the check hash extends intake to 72, then stops. */
function extensionWalk() {
  const p = createPipeline({ scenario: "extension" });
  const labelFor = i => i < 30 ? "supported"
    : i < 53 ? "contradicted" : "uncertain"; /* 30/23/7 at 60 */
  p.intake(syntheticCases(BARS.target, labelFor));
  const check = p.runExtensionCheck();
  const auth = { authorizedBy: ROLES.ownerAuthorizer,
    authorizedAt: T.authorized,
    extensionCheckHash: check.checkHash, maxIncluded: 72 };
  p.authorizeExtension(auth);
  const extra = syntheticCases(72, labelFor).slice(60)
    .map((c, i) => Object.assign({}, c,
      { id: "synthetic-b43-case-" + String(60 + i).padStart(3, "0") }));
  p.intake(extra);
  const frozen = p.freezeCaseList();
  return { p, check, frozen };
}

function simulate(config) {
  validateConfig(config);
  const scenarios = [];
  const main = mainWalk();
  scenarios.push(scenario("intake-51-to-60-stops-synthetic",
    "STOPPED_AT_60 check triggered=false", () =>
      "STOPPED_AT_60 check triggered=" + main.check.triggered));
  scenarios.push(scenario("b29-agrees-at-51-synthetic",
    "INTAKE_OPEN_MINIMUM_MET toTarget=9", () =>
      main.at51.state + " toTarget=" + main.at51.counts.toTarget));
  scenarios.push(scenario("kappa-hand-verified-synthetic",
    "kappa 0.85 agreement 0.9 disagreements 6", () =>
      "kappa " + main.kappa.kappa + " agreement " +
      main.kappa.rawAgreement + " disagreements " +
      main.kappa.disagreementCount));
  scenarios.push(scenario("adjudication-and-arm-release-synthetic",
    "resolved 6 arms released included=60", () =>
      "resolved " + main.adjudication.resolvedCount +
      " arms released included=" + main.arms.included));

  scenarios.push(scenario("refuse-61st-case-synthetic", "refused", () => {
    const p = createPipeline();
    p.intake(syntheticCases(BARS.target));
    p.intake(syntheticCases(61).slice(60));
    return "accepted";
  }));
  scenarios.push(scenario("refuse-arm-before-label-sealing",
    "refused", () => {
    const p = createPipeline();
    p.intake(syntheticCases(BARS.target));
    p.runExtensionCheck(); p.freezeCaseList();
    p.requestArmOutputs();
    return "accepted";
  }));
  scenarios.push(scenario("refuse-arm-after-labels-before-adjudication",
    "refused", () => {
    const p = createPipeline();
    p.intake(syntheticCases(BARS.target));
    p.runExtensionCheck(); p.freezeCaseList();
    p.submitLabels("labeller1", ROLES.labeller1,
      c => c.syntheticLabel, T.labeller1Sealed);
    p.submitLabels("labeller2", ROLES.labeller2,
      c => c.syntheticLabel, T.labeller2Sealed);
    p.sealLabels(); p.recordKappa();
    p.requestArmOutputs();
    return "accepted";
  }));
  scenarios.push(scenario("refuse-same-person-both-labellers",
    "refused", () => {
    const p = createPipeline();
    p.intake(syntheticCases(BARS.target));
    p.runExtensionCheck(); p.freezeCaseList();
    p.submitLabels("labeller1", "synthetic-same-person",
      c => c.syntheticLabel, T.labeller1Sealed);
    p.submitLabels("labeller2", "synthetic-same-person",
      c => c.syntheticLabel, T.labeller2Sealed);
    return "accepted";
  }));
  scenarios.push(scenario("refuse-adjudicator-is-labeller",
    "refused", () => {
    const p = createPipeline();
    p.intake(syntheticCases(BARS.target));
    p.runExtensionCheck(); p.freezeCaseList();
    p.submitLabels("labeller1", ROLES.labeller1,
      c => c.syntheticLabel, T.labeller1Sealed);
    p.submitLabels("labeller2", ROLES.labeller2,
      c => nextLabel(c.syntheticLabel), T.labeller2Sealed);
    p.sealLabels(); p.recordKappa();
    p.adjudicate(ROLES.labeller1, c => c.syntheticLabel,
      T.adjudicationSealed);
    return "accepted";
  }));
  scenarios.push(scenario("refuse-kappa-before-label-sealing",
    "refused", () => {
    const p = createPipeline();
    p.intake(syntheticCases(BARS.target));
    p.runExtensionCheck(); p.freezeCaseList();
    p.recordKappa();
    return "accepted";
  }));
  scenarios.push(scenario("refuse-tampered-sealed-labels",
    "refused", () => {
    const p = createPipeline();
    p.intake(syntheticCases(BARS.target));
    p.runExtensionCheck(); p.freezeCaseList();
    p.submitLabels("labeller1", ROLES.labeller1,
      c => c.syntheticLabel, T.labeller1Sealed);
    p.submitLabels("labeller2", ROLES.labeller2,
      c => c.syntheticLabel, T.labeller2Sealed);
    p.sealLabels();
    /* Sealed submissions are frozen objects; tamper via a cloned,
     * mutated copy so hash verification is what refuses it. */
    const sub = clone(p.state.submissions.labeller1);
    sub.labels[0].label = nextLabel(sub.labels[0].label);
    p.state.submissions.labeller1 = sub;
    p.recordKappa();
    return "accepted";
  }));
  scenarios.push(scenario("refuse-weakened-bars-config",
    "refused", () => {
    createPipeline({ labelClassFloor: 4 });
    return "accepted";
  }));
  scenarios.push(scenario("refuse-content-bearing-config",
    "refused", () => {
    createPipeline({ claim: "anything" });
    return "accepted";
  }));
  scenarios.push(scenario("refuse-non-synthetic-intake",
    "refused", () => {
    const p = createPipeline();
    p.intake([{ id: "real-case-1", synthetic: false,
      subject: SUBJECTS[0], syntheticLabel: "supported" }]);
    return "accepted";
  }));

  /* Extension trigger arithmetic, strict inequalities. */
  const triggerOf = (labelFor, subjectFor) => {
    const p = createPipeline();
    p.intake(syntheticCases(BARS.target, labelFor, subjectFor));
    return p.runExtensionCheck();
  };
  scenarios.push(scenario("trigger-label-class-7-synthetic",
    "triggered=true label=true", () => {
    const c = triggerOf(i => i < 30 ? "supported"
      : i < 53 ? "contradicted" : "uncertain");
    return "triggered=" + c.triggered + " label=" + c.labelTrigger;
  }));
  scenarios.push(scenario("no-trigger-label-class-exactly-8",
    "triggered=false", () => {
    const c = triggerOf(i => i < 26 ? "supported"
      : i < 52 ? "contradicted" : "uncertain"); /* 26/26/8 */
    return "triggered=" + c.triggered;
  }));
  scenarios.push(scenario("trigger-subject-37-of-60-synthetic",
    "triggered=true subject=true", () => {
    const c = triggerOf(null,
      i => i < 37 ? SUBJECTS[0] : i < 49 ? SUBJECTS[1] : SUBJECTS[2]);
    return "triggered=" + c.triggered + " subject=" + c.subjectTrigger;
  }));
  scenarios.push(scenario("no-trigger-subject-exactly-60pct",
    "triggered=false", () => {
    const c = triggerOf(null,
      i => i < 36 ? SUBJECTS[0] : i < 48 ? SUBJECTS[1] : SUBJECTS[2]);
    return "triggered=" + c.triggered;
  }));
  scenarios.push(scenario("refuse-extension-without-owner-auth",
    "refused", () => {
    const p = createPipeline();
    p.intake(syntheticCases(BARS.target,
      i => i < 30 ? "supported" : i < 53 ? "contradicted"
        : "uncertain"));
    p.runExtensionCheck();
    p.authorizeExtension(null);
    return "accepted";
  }));
  scenarios.push(scenario("refuse-extension-wrong-check-hash",
    "refused", () => {
    const p = createPipeline();
    p.intake(syntheticCases(BARS.target,
      i => i < 30 ? "supported" : i < 53 ? "contradicted"
        : "uncertain"));
    p.runExtensionCheck();
    p.authorizeExtension({ authorizedBy: ROLES.ownerAuthorizer,
      authorizedAt: T.authorized,
      extensionCheckHash: "0".repeat(64), maxIncluded: 72 });
    return "accepted";
  }));
  scenarios.push(scenario("refuse-extension-beyond-cap-84",
    "refused", () => {
    const p = createPipeline();
    p.intake(syntheticCases(BARS.target,
      i => i < 30 ? "supported" : i < 53 ? "contradicted"
        : "uncertain"));
    const c = p.runExtensionCheck();
    p.authorizeExtension({ authorizedBy: ROLES.ownerAuthorizer,
      authorizedAt: T.authorized,
      extensionCheckHash: c.checkHash, maxIncluded: 85 });
    return "accepted";
  }));
  scenarios.push(scenario("refuse-extension-when-not-triggered",
    "refused", () => {
    const p = createPipeline();
    p.intake(syntheticCases(BARS.target));
    const c = p.runExtensionCheck();
    p.authorizeExtension({ authorizedBy: ROLES.ownerAuthorizer,
      authorizedAt: T.authorized,
      extensionCheckHash: c.checkHash, maxIncluded: 72 });
    return "accepted";
  }));
  scenarios.push(scenario("refuse-freeze-while-extension-undecided",
    "refused", () => {
    const p = createPipeline();
    p.intake(syntheticCases(BARS.target,
      i => i < 30 ? "supported" : i < 53 ? "contradicted"
        : "uncertain"));
    p.runExtensionCheck();
    p.freezeCaseList();
    return "accepted";
  }));
  const ext = extensionWalk();
  scenarios.push(scenario("extension-walk-to-72-then-stops",
    "included=72 frozen", () =>
      "included=" + ext.frozen.included + " frozen"));
  scenarios.push(scenario("refuse-73rd-case-after-extension",
    "refused", () => {
    const p = createPipeline();
    p.intake(syntheticCases(BARS.target,
      i => i < 30 ? "supported" : i < 53 ? "contradicted"
        : "uncertain"));
    const c = p.runExtensionCheck();
    p.authorizeExtension({ authorizedBy: ROLES.ownerAuthorizer,
      authorizedAt: T.authorized,
      extensionCheckHash: c.checkHash, maxIncluded: 72 });
    const extra = syntheticCases(73).slice(60);
    p.intake(extra); /* 13th extra crosses 72: refused whole */
    return "accepted";
  }));

  const passed = scenarios.filter(s => s.pass).length;
  return {
    version: VERSION,
    kind: "apexvoidx-cohort-sealing-dry-run",
    synthetic: true,
    evidenceClass: "synthetic-plumbing-only",
    notice: SYNTHETIC_NOTICE,
    bars: BARS,
    realCohort: "untouched; counts only (51/60 included, " +
      "3 excluded); no real claim content read or labelled",
    labellersSecured: false,
    gateB: "FAIL/BLOCKED unchanged: labellers unsecured " +
      "(owner-blocked), B6/B3 blocked, resolved N=0",
    rating: "3.8/5 frozen; this dry run cannot move it",
    mainWalk: {
      synthetic: true,
      included: main.arms.included,
      extensionCheck: main.check,
      caseListFreezeHash: main.frozen.caseListFreezeHash,
      packetHash: main.frozen.packetHash,
      labelsSealedHash: main.sealed.labelsSealedHash,
      kappa: main.kappa.kappa,
      rawAgreement: main.kappa.rawAgreement,
      disagreementCount: main.kappa.disagreementCount,
      kappaArithmetic: "agreement 54/60=0.9, pe=1/3, " +
        "kappa=(0.9-1/3)/(2/3)=0.85 (hand-verified)",
      adjudicationResolved: main.adjudication.resolvedCount,
      armOutputs: main.arms,
      stageLog: main.p.state.log,
    },
    extensionWalk: {
      synthetic: true,
      triggered: ext.check.triggered,
      smallestLabelClassCount: ext.check.smallestLabelClassCount,
      checkHash: ext.check.checkHash,
      includedAfterExtension: ext.frozen.included,
      stageLog: ext.p.state.log,
    },
    scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: [
      "Synthetic plumbing proof only: no human labelled, so " +
        "skill, independence, accuracy and learning are unproven; " +
        "same-model work is UNVERIFIED, not corroboration.",
      "Personas are constructed on the owner side from the " +
        "synthetic truth pattern; blindness here is structural " +
        "(packet carries no verdicts), not behavioural.",
      "Anchoring of seal hashes to an external receipt (A7) is " +
        "not performed; hashes are computed and order-checked only.",
      "Real sealing still needs: cohort reaching 60 under the " +
        "frozen eligibility rule, the evaluator-held blind check, " +
        "an owner decision if triggered, and two secured " +
        "independent labellers + distinct adjudicator (B6/B3).",
      "Nothing was contacted, spent, published or deployed; the " +
        "frozen grader and 3.8/5 rating are untouched.",
    ],
  };
}

module.exports = {
  VERSION, BARS, ROLES, STAGES, SYNTHETIC_NOTICE,
  validateConfig, syntheticCases, createPipeline, simulate,
};

/* CLI (offline, no file input — synthetic only):
 *   node tools/cohort-sealing-dry-run.js simulate
 * Exit 0 only if every scenario matches its expectation. */
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length !== 1 || args[0] !== "simulate") {
    console.error("usage: node tools/cohort-sealing-dry-run.js simulate");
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
