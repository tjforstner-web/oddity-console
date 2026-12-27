"use strict";
/* Milestone A20: evaluation mechanism panel. Wires the B9
   pre-registered learning-experiment harness (learning-experiment.js)
   and the B10 three-role blind pipeline (three-role.js) into the
   Intelligence page as a read-only status display.

   Mechanism only. This panel:
   - reports how many pre-registrations a persisted store in this
     browser actually holds, deriving every count from the store
     itself (validated whole by the B9 harness on load; a store that
     fails validation is reported as refused, never partially read,
     overwritten or deleted);
   - explains the Discoverer -> Investigator -> Verifier pipeline;
   - claims no learning improvement, no accuracy and no superiority.
     Same-model agreement is not independent corroboration, and the
     human audit error rate is unknown until human labels exist.
     Rating remains 3.8/5.
   It writes nothing to storage, runs no experiment, labels no case
   and publishes nothing. Dynamic text is rendered with textContent
   only, with control characters collapsed so stored text cannot
   spoof extra status lines. */
(function () {
  var STORE_KEY = "apexvoidx-learning-experiment-store-v1";

  function clean(v) {
    return String(v == null ? "" : v)
      .replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ")
      .replace(/\s+/g, " ").trim();
  }

  function storeLines() {
    var le = window.ApexLearningExperiment;
    if (!le || typeof le.createHarness !== "function")
      return ["Pre-registration store: unavailable — " +
        "learning-experiment.js is not loaded, so no count is claimed."];
    var raw = null;
    try { raw = localStorage.getItem(STORE_KEY); }
    catch (e) {
      return ["Pre-registration store: unreadable in this browser (" +
        clean(e && e.message) + "); no count is claimed."];
    }
    if (raw === null || raw === "")
      return ["Pre-registration store: no persisted store in this " +
        "browser yet (key " + STORE_KEY + " absent) — 0 " +
        "pre-registrations recorded here. Nothing has been " +
        "registered, run or decided through this panel."];
    var experiments;
    try {
      experiments = le.createHarness({ serialized: raw }).listExperiments();
    } catch (e) {
      return ["Pre-registration store: a persisted store exists but " +
        "was REFUSED whole on validation (" + clean(e && e.message) +
        "). It is left untouched; no count or status from it is " +
        "trusted or shown."];
    }
    var lines = ["Pre-registration store: " + experiments.length +
      " pre-registration(s) persisted in this browser, each " +
      "re-validated on load (registration hash, seals, effective " +
      "bar and any stored decision recomputed)."];
    experiments.forEach(function (exp) {
      var reg = exp.registration || {};
      var line = "- " + clean(reg.id) + " · status " + clean(exp.status) +
        " · data kind " + clean(reg.dataKind) +
        " · held-out cases " + (reg.heldOut ? reg.heldOut.count : "?");
      if (exp.decision)
        line += " · decision " + clean(exp.decision.decision) +
          " (" + clean(exp.decision.status) + ")";
      if (exp.invalidatedReason)
        line += " · invalidated: " + clean(exp.invalidatedReason);
      lines.push(line);
    });
    lines.push("A stored decision is the harness recomputing its " +
      "pre-registered rule over caller-asserted correctness flags; " +
      "it is not, by itself, evidence of improved learning.");
    return lines;
  }

  function pipelineLines() {
    var tr = window.ApexThreeRole;
    if (!tr || !Array.isArray(tr.ROLES))
      return ["Three-role pipeline: unavailable — three-role.js is " +
        "not loaded, so no pipeline status is claimed."];
    return [
      "Three-role blind pipeline (mechanism only): " +
        tr.ROLES.join(" -> ") + ".",
      "Each stage is hash-sealed before the next sees anything, and " +
        "the packet handed to a stage carries none of the other " +
        "stages' conclusions, confidence or identity. Deterministic " +
        "checks (provenance, passage hash, duplicate roots, stance, " +
        "coverage) run in code; any failure, role conflict or " +
        "disagreement forces ABSTAIN rather than a verdict.",
      "Actor and model identity are caller-asserted; separation of " +
        "declared identities is enforced, who really ran is not proven."
    ];
  }

  function render() {
    var out = document.getElementById("evaluation-output");
    if (!out) return;
    var lines = [
      "Evaluation mechanisms — status only, mechanism only.",
      "No learning improvement is claimed. No accuracy or " +
        "superiority is claimed. Rating remains 3.8/5 until " +
        "evidence supports reassessment."
    ];
    lines = lines.concat(storeLines(), pipelineLines(), [
      "Same-model agreement is not independent corroboration: three " +
        "roles sharing a model family are one correlated opinion, " +
        "capped conditional with independent: false.",
      "Human audit error rate: unknown until human labels exist — " +
        "unknown, never zero. No human audit labels are recorded " +
        "through this panel."
    ]);
    out.textContent = lines.join("\n");
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", render);
  else render();
})();
