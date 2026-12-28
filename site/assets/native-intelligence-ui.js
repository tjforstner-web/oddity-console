(function () {
  "use strict";
  var out = document.getElementById("native-output");
  if (!out || !window.ApexNativeIntelligence) return;
  var a = window.ApexNativeIntelligence.assess({
    claim: "Native intelligence gate — current honest state",
    capabilities: {
      reasoning: { evidenceClass: "documented", evidenceRefs: ["competitive-engine"], demonstrated: false, limitation: "not demonstrated on resolved real records" },
      memory: { evidenceClass: "documented", evidenceRefs: ["vault", "unknowns-register"], demonstrated: false },
      investigative: { evidenceClass: "documented", evidenceRefs: ["native-browsing"], demonstrated: false },
      learning: { evidenceClass: "unknown", evidenceRefs: [], demonstrated: false, limitation: "real-record improvement unverified" },
      autonomous: { evidenceClass: "documented", evidenceRefs: ["native-browsing"], demonstrated: false },
      knowledgeIntegrity: { evidenceClass: "documented", evidenceRefs: ["prediction-ledger"], demonstrated: false }
    },
    modes: { owner: { sharedMemoryIds: ["vault", "unknowns"] },
      autonomous: { sharedMemoryIds: ["vault", "unknowns"] } },
    aiOptional: true, nativeWorksWithoutAi: false, nativeEvidenceRefs: [],
    selfImprovement: { stages: ["experience", "capture", "remember", "retrieve", "reason", "apply", "evaluate"],
      benchmark: { id: null, hash: "", frozen: false, preregistered: false, heldOut: false, n: 0 } }
  });
  out.textContent = [
    "Pillar F complete: " + (a.pillarComplete ? "YES" : "NO — mandatory criteria remain"),
    a.acceptanceCriteria.map(function (c) {
      return "- " + (c.pass ? "PASS" : "FAIL") + " " + c.id + ": " + c.detail;
    }).join("\n"),
    a.interpretation
  ].join("\n");
})();
