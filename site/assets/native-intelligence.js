"use strict";
/* ApexVoidX Pillar F — Native Intelligence & Self-Improvement gate.
   Native reasoning, memory, investigation, learning, autonomy and
   knowledge integrity must work with AI optional, in owner and autonomous
   modes over shared memory. Self-improvement would be credited only
   against frozen, pre-registered, held-out benchmarks beating fixed
   and sham WITH independently checkable provenance. This module
   receives only caller-asserted booleans, scores and ref strings and
   cannot check any of them, so it never emits a verified verdict:
   assessSelfImprovement caps at unverified (caller-asserted wording)
   and capability "demonstrated" is likewise capped false, with the
   caller-asserted claim preserved under its own honest field name.
   Arithmetic (margins, n, stage completeness) is preserved.
   This module awards no rating and makes no AGI/ASI claim. */
(function (root) {
  var VERSION = "native-intelligence-v1-2026-12-26";
  var CAPABILITIES = ["reasoning", "memory", "investigative", "learning",
    "autonomous", "knowledgeIntegrity"];
  var EVIDENCE_CLASSES = ["verified", "documented", "inferred", "assumed",
    "unknown", "disproven"];
  var LOOP_STAGES = ["experience", "capture", "remember", "retrieve",
    "reason", "apply", "evaluate", "adapt", "improve"];
  function text(v) { return String(v == null ? "" : v).trim(); }
  function list(v) { return Array.isArray(v) ? v.map(text).filter(Boolean) : []; }
  function assessCapability(name, raw) {
    raw = raw && typeof raw === "object" ? raw : {};
    var cls = EVIDENCE_CLASSES.indexOf(raw.evidenceClass) >= 0 ? raw.evidenceClass : "unknown";
    var refs = list(raw.evidenceRefs);
    var callerAssertedDemonstrated = cls === "verified" &&
      refs.length > 0 && raw.demonstrated === true;
    return { capability: name, evidenceClass: cls,
      suppliedEvidenceClass: cls, evidenceRefs: refs,
      demonstrated: false,
      callerAssertedDemonstrated: callerAssertedDemonstrated,
      provenance: "unverified",
      limitation: text(raw.limitation) ||
        "caller-asserted only: evidence class/refs not independently " +
        "checked here; not demonstrated on resolved real records" };
  }
  function assessSelfImprovement(raw) {
    raw = raw && typeof raw === "object" ? raw : {};
    var stages = list(raw.stages);
    var missingStages = LOOP_STAGES.filter(function (s) { return stages.indexOf(s) < 0; });
    var b = raw.benchmark && typeof raw.benchmark === "object" ? raw.benchmark : {};
    var n = Number(b.n), fixed = Number(b.fixed), sham = Number(b.sham),
      candidate = Number(b.candidate), margin = Number(b.requiredMargin);
    if (!isFinite(margin) || margin < 0) margin = 0;
    /* Shape/arithmetic only: id, hash, frozen/preregistered/heldOut
       booleans and scores are all caller-asserted. A well-formed
       hash string proves nothing about a real benchmark, so this
       can never validate provenance or verify improvement. */
    var suppliedBenchmarkShapeValid = !!text(b.id) &&
      /^[0-9a-f]{64}$/i.test(text(b.hash)) &&
      b.frozen === true && b.preregistered === true && b.heldOut === true &&
      isFinite(n) && n >= 20 && [fixed, sham, candidate].every(isFinite);
    var suppliedScoresBeatComparators = suppliedBenchmarkShapeValid &&
      candidate >= fixed + margin && candidate >= sham + margin &&
      candidate > fixed && candidate > sham;
    return { stages: stages, missingStages: missingStages,
      loopComplete: missingStages.length === 0,
      benchmark: { id: text(b.id) || null, frozen: b.frozen === true,
        preregistered: b.preregistered === true, heldOut: b.heldOut === true,
        n: isFinite(n) ? n : null, fixed: isFinite(fixed) ? fixed : null,
        sham: isFinite(sham) ? sham : null,
        candidate: isFinite(candidate) ? candidate : null, requiredMargin: margin },
      benchmarkValid: false,
      suppliedBenchmarkShapeValid: suppliedBenchmarkShapeValid,
      suppliedScoresBeatComparators: suppliedScoresBeatComparators,
      verifiedImprovement: false,
      evidenceClass: "caller-asserted",
      provenance: "unverified",
      verdict: suppliedScoresBeatComparators
        ? "caller-asserted-improvement-unverified" : "not-verified",
      limitation: "caller-asserted benchmark booleans/scores; no " +
        "independently checkable provenance, so improvement is " +
        "unverified" };
  }
  function assess(input) {
    input = input && typeof input === "object" ? input : {};
    var claim = text(input.claim);
    var prohibitedClaim = /\b(AGI|ASI|superintelligence|surpass(?:es)? all AI|better than perfect)\b/i.test(claim);
    var capabilities = {};
    CAPABILITIES.forEach(function (name) {
      capabilities[name] = assessCapability(name, input.capabilities && input.capabilities[name]);
    });
    var modes = input.modes && typeof input.modes === "object" ? input.modes : {};
    var owner = modes.owner && typeof modes.owner === "object" ? modes.owner : {};
    var autonomous = modes.autonomous && typeof modes.autonomous === "object" ? modes.autonomous : {};
    var ownerMemory = list(owner.sharedMemoryIds), autoMemory = list(autonomous.sharedMemoryIds);
    var sharedMemory = ownerMemory.length > 0 && ownerMemory.length === autoMemory.length &&
      ownerMemory.every(function (id) { return autoMemory.indexOf(id) >= 0; });
    var aiOptional = input.aiOptional === true && owner.aiRequired !== true &&
      autonomous.aiRequired !== true;
    var nativeWorksWithoutAi = input.nativeWorksWithoutAi === true &&
      list(input.nativeEvidenceRefs).length > 0;
    var selfImprovement = assessSelfImprovement(input.selfImprovement);
    /* Acceptance criteria (adversarial review): pass is reserved for
       checks this module itself computes. Criteria resting on
       caller-asserted booleans/ids/stage lists never pass here; the
       caller claim is preserved as callerAsserted with status
       caller-asserted-unverified. Only no-agi-claim is computed from
       the supplied claim text, so only it can pass. pillarComplete
       therefore stays false until independently checkable provenance
       exists. */
    var criteria = [
      { id: "native-without-ai", mandatory: true, pass: false,
        callerAsserted: nativeWorksWithoutAi,
        status: "caller-asserted-unverified",
        detail: "caller-asserted native core with AI disabled and evidence refs (unverified here; does not pass)" },
      { id: "owner-autonomous-shared-memory", mandatory: true, pass: false,
        callerAsserted: sharedMemory, status: "caller-asserted-unverified",
        detail: "caller-supplied owner/autonomous shared memory ids identical (unverified here; does not pass)" },
      { id: "ai-optional", mandatory: true, pass: false,
        callerAsserted: aiOptional, status: "caller-asserted-unverified",
        detail: "caller-asserted AI optional/replaceable in both modes (unverified here; does not pass)" },
      { id: "capabilities-demonstrated", mandatory: true, pass: false,
        callerAsserted: CAPABILITIES.every(function (n) {
          return capabilities[n].callerAssertedDemonstrated; }),
        status: "caller-asserted-unverified",
        detail: "reasoning/memory/investigative/learning/autonomous/knowledge-integrity each demonstrated with independently checkable provenance (caller-asserted refs do not pass)" },
      { id: "self-improvement-loop", mandatory: true, pass: false,
        callerAsserted: selfImprovement.loopComplete,
        status: "caller-asserted-unverified",
        detail: "caller-asserted stages experience→capture→remember→retrieve→reason→apply→evaluate→adapt→improve all listed (unverified here; does not pass)" },
      { id: "frozen-benchmark-improvement", mandatory: true, pass: false,
        callerAsserted: selfImprovement.suppliedScoresBeatComparators,
        status: "caller-asserted-unverified",
        detail: "candidate beats fixed and sham on frozen pre-registered held-out benchmark n>=20 with independently checkable provenance (caller-asserted booleans/scores do not pass)" },
      { id: "no-agi-claim", mandatory: true, pass: !prohibitedClaim,
        callerAsserted: false, status: "computed",
        detail: "no AGI/ASI/superiority/perfection claim (computed from supplied claim text)" }
    ];
    return { version: VERSION, capabilities: capabilities,
      modes: { ownerMemoryIds: ownerMemory, autonomousMemoryIds: autoMemory,
        sharedMemory: sharedMemory, aiOptional: aiOptional,
        nativeWorksWithoutAi: nativeWorksWithoutAi },
      selfImprovement: selfImprovement, acceptanceCriteria: criteria,
      pillarComplete: criteria.every(function (c) { return c.pass; }),
      ratingAwarded: null,
      interpretation: "Pillar F is complete only when every mandatory criterion passes on independently checkable provenance. Caller-asserted booleans, scores, stages and ref strings are capped unverified here and cannot complete the pillar. Mechanism presence, storage, autonomy activity or synthetic wins do not demonstrate native intelligence or learning." };
  }
  var api = { VERSION: VERSION, CAPABILITIES: CAPABILITIES,
    EVIDENCE_CLASSES: EVIDENCE_CLASSES, LOOP_STAGES: LOOP_STAGES,
    assessCapability: assessCapability, assessSelfImprovement: assessSelfImprovement,
    assess: assess };
  root.ApexNativeIntelligence = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
