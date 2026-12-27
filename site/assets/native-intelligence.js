"use strict";
/* ApexVoidX Pillar F — Native Intelligence & Self-Improvement gate.
   Native reasoning, memory, investigation, learning, autonomy and
   knowledge integrity must work with AI optional, in owner and autonomous
   modes over shared memory. Self-improvement is credited only against
   frozen, pre-registered, held-out benchmarks beating fixed and sham.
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
    var demonstrated = cls === "verified" && refs.length > 0 && raw.demonstrated === true;
    return { capability: name, evidenceClass: cls, evidenceRefs: refs,
      demonstrated: demonstrated,
      limitation: text(raw.limitation) || (demonstrated ? null : "not demonstrated on resolved real records") };
  }
  function assessSelfImprovement(raw) {
    raw = raw && typeof raw === "object" ? raw : {};
    var stages = list(raw.stages);
    var missingStages = LOOP_STAGES.filter(function (s) { return stages.indexOf(s) < 0; });
    var b = raw.benchmark && typeof raw.benchmark === "object" ? raw.benchmark : {};
    var n = Number(b.n), fixed = Number(b.fixed), sham = Number(b.sham),
      candidate = Number(b.candidate), margin = Number(b.requiredMargin);
    if (!isFinite(margin) || margin < 0) margin = 0;
    var benchmarkValid = !!text(b.id) && /^[0-9a-f]{64}$/i.test(text(b.hash)) &&
      b.frozen === true && b.preregistered === true && b.heldOut === true &&
      isFinite(n) && n >= 20 && [fixed, sham, candidate].every(isFinite);
    var beats = benchmarkValid && candidate >= fixed + margin && candidate >= sham + margin &&
      candidate > fixed && candidate > sham;
    return { stages: stages, missingStages: missingStages,
      loopComplete: missingStages.length === 0,
      benchmark: { id: text(b.id) || null, frozen: b.frozen === true,
        preregistered: b.preregistered === true, heldOut: b.heldOut === true,
        n: isFinite(n) ? n : null, fixed: isFinite(fixed) ? fixed : null,
        sham: isFinite(sham) ? sham : null,
        candidate: isFinite(candidate) ? candidate : null, requiredMargin: margin },
      benchmarkValid: benchmarkValid,
      verifiedImprovement: beats,
      verdict: beats ? "verified-improvement" : "not-verified" };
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
    var criteria = [
      { id: "native-without-ai", mandatory: true, pass: nativeWorksWithoutAi,
        detail: "native core demonstrated with AI disabled and evidence refs" },
      { id: "owner-autonomous-shared-memory", mandatory: true, pass: sharedMemory,
        detail: "owner and autonomous modes use identical shared memory ids" },
      { id: "ai-optional", mandatory: true, pass: aiOptional,
        detail: "AI is optional/replaceable in both modes, never required" },
      { id: "capabilities-demonstrated", mandatory: true,
        pass: CAPABILITIES.every(function (n) { return capabilities[n].demonstrated; }),
        detail: "reasoning/memory/investigative/learning/autonomous/knowledge-integrity each verified with refs" },
      { id: "self-improvement-loop", mandatory: true, pass: selfImprovement.loopComplete,
        detail: "experience→capture→remember→retrieve→reason→apply→evaluate→adapt→improve all present" },
      { id: "frozen-benchmark-improvement", mandatory: true,
        pass: selfImprovement.verifiedImprovement,
        detail: "candidate beats fixed and sham on frozen pre-registered held-out benchmark n>=20" },
      { id: "no-agi-claim", mandatory: true, pass: !prohibitedClaim,
        detail: "no AGI/ASI/superiority/perfection claim" }
    ];
    return { version: VERSION, capabilities: capabilities,
      modes: { ownerMemoryIds: ownerMemory, autonomousMemoryIds: autoMemory,
        sharedMemory: sharedMemory, aiOptional: aiOptional,
        nativeWorksWithoutAi: nativeWorksWithoutAi },
      selfImprovement: selfImprovement, acceptanceCriteria: criteria,
      pillarComplete: criteria.every(function (c) { return c.pass; }),
      ratingAwarded: null,
      interpretation: "Pillar F is complete only when every mandatory criterion passes. Mechanism presence, storage, autonomy activity or synthetic wins do not demonstrate native intelligence or learning." };
  }
  var api = { VERSION: VERSION, CAPABILITIES: CAPABILITIES,
    EVIDENCE_CLASSES: EVIDENCE_CLASSES, LOOP_STAGES: LOOP_STAGES,
    assessCapability: assessCapability, assessSelfImprovement: assessSelfImprovement,
    assess: assess };
  root.ApexNativeIntelligence = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
