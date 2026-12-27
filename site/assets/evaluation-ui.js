"use strict";
/* Milestone A20 panel + A22 writer + A24 pipeline-store status:
   evaluation mechanisms on the Intelligence page. Wires the B9
   pre-registered learning-experiment harness
   (learning-experiment.js) and the B10 three-role blind pipeline
   (three-role.js) as a status display, (A24) derives the pipeline
   status from the persisted B12 store (three-role-store.js) via its
   non-mutating inspectPipeline probe — empty, corrupt, unreadable
   and unavailable are distinct states, corrupt bytes are refused
   whole and left untouched (loading this page writes nothing, not
   even a quarantine copy), the same-model conditional cap is
   derived from the validated actors, and no verdict is revealed or
   claimed here — and (A22) lets the
   owner pre-register a learning experiment and record its results,
   persisting harness.serialize() to localStorage key
   apexvoidx-learning-experiment-store-v1 — the key this panel reads.
   Before A22 no writer existed, so the panel could only ever show
   the honest empty state in practice.

   Mechanism only. This panel/writer:
   - reports how many pre-registrations a persisted store in this
     browser actually holds, deriving every count from the store
     itself (validated whole by the B9 harness on load; a store that
     fails validation is reported as refused, never partially read,
     overwritten or deleted);
   - on an explicit owner action only (button + confirmation
     checkbox; loading the page writes nothing), registers an
     experiment or records results through the harness and persists
     the whole serialized store with atomic-store CAS against the
     exact bytes that were loaded (bounded retry on a rival tab's
     write, re-validating and re-applying against the rival's state
     so no registration is silently clobbered; a rival merging
     after this tab's write landed is recognised as own-landed
     (A56), never falsely refused as a duplicate), or, when
     atomic-store.js is unavailable, a re-read-compare-write with
     read-back verification. A write is claimed only after the
     stored bytes read back identical and re-validate;
   - refuses to write over a corrupt existing store: the corrupt
     bytes are left untouched in place and copied byte-for-byte to
     a quarantine key (STORE_KEY + ".corrupt", then ".corrupt.2" ..
     ".corrupt.100", CAS-claimed so a rival quarantine is never
     overwritten) and the refusal says where they were quarantined,
     or that quarantine failed. Resolving a corrupt store is an
     owner decision outside this writer; it never deletes or
     repairs it;
   - persists an invalidation the harness records while refusing
     results (dataKind upgrade, results-time leakage), so the
     invalidation survives reload instead of vanishing with the
     refused attempt;
   - explains the Discoverer -> Investigator -> Verifier pipeline;
   - claims no learning improvement, no accuracy and no superiority.
     Synthetic/mixed results can never verify. Same-model agreement
     is not independent corroboration, and the human audit error
     rate is unknown until human labels exist. Rating remains 3.8/5.
   It runs no experiment, labels no case and publishes nothing.
   Correctness flags in recorded results are caller-asserted; the
   harness checks shape/coverage, not truth. Registration here is
   not a trusted timestamp and the store hash is unkeyed: anchoring
   the registration hash somewhere auditable before results exist
   remains the owner's job (see learning-experiment.js header).
   Dynamic text is rendered with textContent only, with control
   characters collapsed so stored text cannot spoof extra status
   lines. */
(function () {
  var STORE_KEY = "apexvoidx-learning-experiment-store-v1";
  var MAX_ATTEMPTS = 3;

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

  /* A24: persisted-pipeline status, derived from the B12 store
     itself through inspectPipeline — the non-mutating probe. This
     status path never calls load/save/clear (A33 save/clear are
     explicit owner writer actions behind confirmation): loading writes
     nothing, corrupt bytes are refused whole and left byte-for-byte
     untouched (not quarantined, overwritten, repaired or deleted
     here), and no verdict is revealed. Empty, corrupt, unreadable
     and unavailable are distinct states and none is disguised as
     another. The same-model cap is derived from the actors of the
     store inspectPipeline validated whole, never from a stored
     flag. */
  function pipelineStoreLines(tr) {
    var store = window.ApexThreeRoleStore;
    if (!store || typeof store.inspectPipeline !== "function")
      return ["Three-role pipeline store: unavailable — " +
        "three-role-store.js is not loaded, so no persisted " +
        "pipeline status is claimed (this is not an empty store)."];
    var key = clean(store.KEY) || "apexvoidx-three-role-pipeline-v1";
    var info;
    try { info = store.inspectPipeline(localStorage); }
    catch (e) {
      return ["Three-role pipeline store: unavailable — the store " +
        "probe refused (" + clean(e && e.message) + "), so no " +
        "persisted pipeline status is claimed."];
    }
    if (!info || typeof info.status !== "string")
      return ["Three-role pipeline store: unavailable — the store " +
        "probe returned no status, so no persisted pipeline " +
        "status is claimed."];
    if (info.status === "empty")
      return ["Three-role pipeline store: empty — no persisted " +
        "pipeline in this browser (" + (info.presentEmpty
          ? "key " + key + " is present but empty"
          : "key " + key + " absent") + "), 0 of 3 stages sealed " +
        "here and no verdict exists. Nothing was loaded or written."];
    if (info.status === "read-failed")
      return ["Three-role pipeline store: unreadable in this " +
        "browser (" + clean(info.error) + "); the stored state is " +
        "unknown — not empty, not corrupt — and no pipeline " +
        "status is claimed. Nothing was written."];
    if (info.status === "corrupt")
      return ["Three-role pipeline store: a persisted pipeline " +
        "exists but was REFUSED whole on validation (" +
        clean(info.error) + "). The corrupt bytes are left " +
        "untouched in place — not quarantined, overwritten, " +
        "repaired or deleted by this panel — and no stage count, " +
        "actor or verdict from them is trusted or shown. " +
        "Resolving a corrupt store is an owner decision outside " +
        "this panel."];
    if (info.status !== "valid" || typeof info.serialized !== "string")
      return ["Three-role pipeline store: unavailable — the store " +
        "probe returned an unrecognised status (" +
        clean(info.status) + "), so no persisted pipeline status " +
        "is claimed."];
    /* Validated whole by inspectPipeline (integrity hash, stage
       seals, prefix and actor/stage agreement re-checked on
       restore). Derive the display from that validated store, and
       cross-check the stage count the probe reported. */
    var env = null;
    try { env = JSON.parse(info.serialized); } catch (e2) { env = null; }
    var actors = env && env.actors, stages = env && env.stages;
    var shapeOk = !!actors && !!stages && tr.ROLES.every(function (r) {
      return actors[r] && typeof actors[r].id === "string" &&
        typeof actors[r].modelFamily === "string";
    });
    var sealed = shapeOk
      ? tr.ROLES.filter(function (r) { return !!stages[r]; }) : [];
    if (!shapeOk || sealed.length !== info.sealedStages)
      return ["Three-role pipeline store: REFUSED — the validated " +
        "store could not be summarised consistently, so no stage " +
        "count or actor status is claimed. Nothing was written."];
    var awaiting = tr.ROLES.filter(function (r) { return !stages[r]; });
    var families = tr.ROLES.map(function (r) {
      return actors[r].modelFamily;
    });
    var distinctFamilies = families.filter(function (f, i) {
      return families.indexOf(f) === i;
    }).length;
    var lines = [
      "Three-role pipeline store: 1 persisted pipeline in this " +
        "browser (key " + key + "), re-validated whole on load; " +
        sealed.length + " of 3 stages sealed" +
        (sealed.length ? " (" + sealed.join(", ") + ")" : "") +
        (awaiting.length
          ? ", awaiting " + awaiting.join(", ")
          : ", all three seals present") + ".",
      "- declared actors (caller-asserted, not proven): " +
        tr.ROLES.map(function (r) {
          return r + " " + clean(actors[r].id) + " (" +
            clean(actors[r].modelFamily) + ")";
        }).join(" · ") + "."
    ];
    if (distinctFamilies < 3)
      lines.push("Same-model cap applies to this persisted " +
        "pipeline: the declared roles share a model family (" +
        distinctFamilies + " distinct of 3), so any agreement is " +
        "one correlated opinion, capped conditional with " +
        "independent: false — derived from the validated actors, " +
        "never read from a stored flag.");
    else
      lines.push("Declared model families are distinct (3 of 3), " +
        "so the same-model cap does not apply on declared " +
        "identity; identity is caller-asserted and separate " +
        "models or humans are not proven, so independence is " +
        "not claimed.");
    lines.push(awaiting.length
      ? "Reveal requires all three seals; this panel reveals " +
        "nothing and claims no verdict."
      : "All three stages are sealed, but this panel performs " +
        "no reveal and claims no verdict; a sealed pipeline is " +
        "mechanism only, not evidence its verdict is correct.");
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
    ].concat(pipelineStoreLines(tr));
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

  /* ---- A22 writer ---- */

  function atomicMod() {
    var a = window.ApexAtomicStore;
    return (a && typeof a.compareAndSwap === "function") ? a : null;
  }

  /* Copy corrupt bytes byte-for-byte to a free quarantine slot,
     CAS-claimed when atomic-store is present, same slot-claim
     discipline by hand otherwise (mirrors ce-assessment-store.js).
     Never touches STORE_KEY itself. Returns the slot key, or null
     with the reason in `error`. */
  function quarantine(raw) {
    var lastError = "no free quarantine key";
    for (var n = 1; n <= 100; n++) {
      var qk = STORE_KEY + ".corrupt" + (n === 1 ? "" : "." + n);
      var existing;
      try { existing = localStorage.getItem(qk); }
      catch (e) { continue; /* unreadable slot: never overwrite unknown bytes */ }
      if (existing === raw) return { key: qk, already: true };
      if (existing !== null && existing !== "") continue;
      var atomic = atomicMod();
      if (atomic) {
        var result = atomic.compareAndSwap(localStorage,
          { key: qk, expected: existing === null ? null : "", value: raw });
        if (result.ok) return { key: qk, already: false };
        if (result.conflict) {
          if (result.actualValue === raw) return { key: qk, already: true };
          continue;
        }
        lastError = "quarantine write failed for " + qk + " (" +
          clean(result.reason) + "): " +
          clean(result.error || "unknown storage error");
        return { key: null, error: lastError };
      }
      var current;
      try { current = localStorage.getItem(qk); } catch (e2) { continue; }
      if (current === raw) return { key: qk, already: true };
      if (current !== null && current !== "") continue;
      try { localStorage.setItem(qk, raw); }
      catch (e3) {
        return { key: null, error: "quarantine write failed for " + qk +
          ": " + clean(e3 && e3.message) };
      }
      var back;
      try { back = localStorage.getItem(qk); } catch (e4) { continue; }
      if (back === raw) return { key: qk, already: false };
      if (back !== null && back !== "") continue;
      return { key: null, error: "quarantine read-back mismatch for " + qk };
    }
    return { key: null, error: lastError };
  }

  /* Persist `serialized` only if the store still holds exactly
     `expectedRaw` (null = absent). Returns {ok} / {conflict} /
     {error, uncertain}. Success is claimed only after read-back
     bytes match and re-validate through the harness. */
  function persist(expectedRaw, serialized) {
    var atomic = atomicMod();
    if (atomic) {
      var result = atomic.compareAndSwap(localStorage,
        { key: STORE_KEY, expected: expectedRaw, value: serialized });
      if (!result.ok) {
        if (result.conflict) return { conflict: true };
        return { error: "CAS write failed (" + clean(result.reason) +
          "): " + clean(result.error || "unknown storage error"),
          uncertain: result.uncertain === true };
      }
    } else {
      var current;
      try { current = localStorage.getItem(STORE_KEY); }
      catch (e) {
        return { error: "store unreadable before write (" +
          clean(e && e.message) + "); nothing written" };
      }
      if (current !== expectedRaw) return { conflict: true };
      try { localStorage.setItem(STORE_KEY, serialized); }
      catch (e2) {
        return { error: "write failed (" + clean(e2 && e2.message) +
          "); the store may be unchanged — re-check the panel above",
          uncertain: true };
      }
    }
    var back;
    try { back = localStorage.getItem(STORE_KEY); }
    catch (e3) {
      return { error: "write reported success but read-back failed (" +
        clean(e3 && e3.message) + "); persistence is UNVERIFIED",
        uncertain: true };
    }
    if (back !== serialized)
      return { conflict: true, readBackMismatch: true };
    try {
      window.ApexLearningExperiment.createHarness({ serialized: back });
    } catch (e4) {
      return { error: "stored bytes failed re-validation (" +
        clean(e4 && e4.message) + "); persistence is NOT claimed",
        uncertain: true };
    }
    return { ok: true, viaCas: !!atomic };
  }

  /* Entry snapshots for own-landed recognition (A56): the exact
     per-experiment state (registration incl. hash, status,
     invalidation, results hash, decision) a mutation changed. */
  function stableStringify(v) {
    if (Array.isArray(v))
      return "[" + v.map(stableStringify).join(",") + "]";
    if (v && typeof v === "object")
      return "{" + Object.keys(v).sort().map(function (k) {
        return JSON.stringify(k) + ":" + stableStringify(v[k]);
      }).join(",") + "}";
    return JSON.stringify(v);
  }
  function entrySnapshots(harness) {
    var map = Object.create(null);
    harness.listExperiments().forEach(function (e) {
      /* Key order differs between a just-built registration/decision
         and the same entry reloaded from canonical persisted bytes,
         so snapshots compare key-sorted, never raw JSON.stringify. */
      map[e.registration.id] = stableStringify(e);
    });
    return map;
  }
  function ownLanded(attempted, harness) {
    if (!attempted || !attempted.changed.length) return false;
    var fresh = entrySnapshots(harness);
    return attempted.changed.every(function (c) {
      return fresh[c.id] === c.snapshot;
    });
  }
  function ownLandedOutcome(attempted, attempt) {
    if (attempted.applyError)
      return { ok: false, invalidatedPersisted: true, ownLanded: true,
        attempts: attempt, message:
          "Refused by the harness: " +
          clean(attempted.applyError && attempted.applyError.message) +
          " The invalidation the harness recorded was persisted " +
          "(another tab merged after this write landed; the " +
          "invalidation was recognised in the stored state, not " +
          "re-applied, and the other tab's entries were preserved), " +
          "so it survives reload; the experiment cannot be re-run " +
          "under the same registration." };
    return { ok: true, result: attempted.result, ownLanded: true,
      viaCas: attempted.viaCas, attempts: attempt };
  }

  /* One owner mutation: load+validate the existing store (refusing
     corrupt bytes untouched, quarantined), apply through the
     harness, persist the whole serialized store. On a CAS conflict
     (a rival tab wrote first) reload and re-apply against the
     rival's state, bounded; the harness itself then refuses a
     duplicate id or a second results recording, so a retry can
     never silently overwrite the rival's registration/decision.
     But a rival merging AFTER our setItem, before the CAS
     read-back, also conflicts although our write landed (A56):
     before re-applying — which would falsely refuse our own
     registration/results/invalidation as a duplicate — and before
     declaring exhaustion, the entries this mutation changed are
     looked for, byte-identical, in the freshly loaded store. A
     rival's different registration/results under the same id does
     not match and is still refused, never overwritten.
     If applying throws but changed harness state (an invalidation),
     that state is persisted before the refusal is reported. */
  function mutate(apply) {
    var le = window.ApexLearningExperiment;
    if (!le || typeof le.createHarness !== "function")
      return { ok: false, message: "Refused: learning-experiment.js " +
        "is not loaded, so nothing was written." };
    var attempted = null;
    for (var attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      var raw;
      try { raw = localStorage.getItem(STORE_KEY); }
      catch (e) {
        return { ok: false, message: "Refused: the existing store is " +
          "unreadable in this browser (" + clean(e && e.message) +
          "); nothing was written." };
      }
      var harness;
      if (raw === null || raw === "") {
        harness = le.createHarness();
      } else {
        try { harness = le.createHarness({ serialized: raw }); }
        catch (e2) {
          var q = quarantine(raw);
          return { ok: false, corrupt: true, message:
            "Refused: the existing persisted store failed validation " +
            "whole (" + clean(e2 && e2.message) + "). It was left " +
            "untouched in place — not overwritten, repaired or " +
            "deleted — and " + (q.key
              ? (q.already ? "its exact bytes were already quarantined at "
                           : "its exact bytes were quarantined at ") + q.key
              : "quarantine FAILED (" + clean(q.error) + ")") +
            ". Nothing was registered or recorded. Resolving a " +
            "corrupt store is an owner decision outside this writer." };
        }
      }
      if (ownLanded(attempted, harness))
        return ownLandedOutcome(attempted, attempt);
      var baseline = harness.serialize();
      var baselineEntries = entrySnapshots(harness);
      var result = null, applyError = null;
      try { result = apply(harness); }
      catch (e3) { applyError = e3; }
      var serialized = harness.serialize();
      if (applyError && serialized === baseline)
        return { ok: false, message: "Refused by the harness: " +
          clean(applyError && applyError.message) +
          " Nothing was written." };
      var afterEntries = entrySnapshots(harness);
      attempted = {
        result: result, applyError: applyError, viaCas: !!atomicMod(),
        changed: Object.keys(afterEntries)
          .filter(function (id) {
            return baselineEntries[id] !== afterEntries[id];
          })
          .map(function (id) {
            return { id: id, snapshot: afterEntries[id] };
          })
      };
      var written = persist(raw, serialized);
      if (written.conflict) {
        if (attempt < MAX_ATTEMPTS) continue;
        /* Final attempt conflicted: our write may still have landed
           under a rival merge after setItem. Verify from a fresh
           read before reporting NOT persisted. A fresh read that
           fails/corrupts proves nothing either way, so the honest
           conflict refusal below stands. */
        try {
          var finalRaw = localStorage.getItem(STORE_KEY);
          if (finalRaw !== null && finalRaw !== "") {
            var finalHarness = le.createHarness({ serialized: finalRaw });
            if (ownLanded(attempted, finalHarness))
              return ownLandedOutcome(attempted, attempt);
          }
        } catch (e5) { /* unverified: fall through to refusal */ }
        return { ok: false, conflict: true, message:
          "Refused: another tab changed the store during this " +
          "attempt" + (written.readBackMismatch
            ? " (read-back bytes differ from what was written)" : "") +
          ", and bounded retry (" + MAX_ATTEMPTS + " attempts) did " +
          "not settle. Nothing from this attempt is claimed " +
          "persisted; re-check the panel above and retry manually." };
      }
      if (!written.ok)
        return { ok: false, message: "Not persisted: " + written.error +
          (written.uncertain
            ? " Whether the write landed is uncertain; re-check the " +
              "panel above before retrying (a duplicate id or second " +
              "results recording will be refused, not overwritten)."
            : "") };
      if (applyError)
        return { ok: false, invalidatedPersisted: true, message:
          "Refused by the harness: " +
          clean(applyError && applyError.message) +
          " The invalidation the harness recorded was persisted " +
          "(verified read-back), so it survives reload; the " +
          "experiment cannot be re-run under the same registration." };
      return { ok: true, result: result, viaCas: written.viaCas,
        attempts: attempt };
    }
    return { ok: false, message: "Refused: retry bound reached." };
  }

  var HONEST_TAIL = "Mechanism only: no learning improvement is " +
    "claimed, synthetic/mixed results can never verify, and the " +
    "rating remains 3.8/5.";

  function registerExperiment(spec) {
    var out = mutate(function (h) { return h.registerExperiment(spec); });
    if (!out.ok) return out;
    var reg = out.result;
    out.message = "Pre-registered '" + clean(reg.id) + "' and " +
      "persisted to " + STORE_KEY + " in this browser (" +
      (out.viaCas ? "atomic-store CAS" : "re-read-compare write, " +
        "atomic-store unavailable") + ", verified read-back" +
      (out.attempts > 1 ? ", after " + out.attempts + " attempts" : "") +
      (out.ownLanded ? "; another tab merged after this write " +
        "landed — recognised as already persisted, not re-applied, " +
        "and the other tab's entries were preserved" : "") +
      "). Data kind " + clean(reg.dataKind) + ", held-out cases " +
      reg.heldOut.count + ", effective bar: beat fixed by >= " +
      reg.effectiveBar.minMarginVsFixed + " and sham by >= " +
      reg.effectiveBar.minMarginVsSham + " correct case(s), n >= " +
      reg.effectiveBar.minCases + ". Registration hash " +
      clean(reg.registrationHash) + " — anchor it somewhere " +
      "auditable before results exist; this browser store alone is " +
      "not a trusted timestamp. " + HONEST_TAIL;
    return out;
  }

  function recordResults(experimentId, results) {
    var out = mutate(function (h) {
      return h.recordResults(experimentId, results);
    });
    if (!out.ok) return out;
    var d = out.result;
    out.message = "Results recorded once for '" + clean(d.experimentId) +
      "' and persisted to " + STORE_KEY + " in this browser (" +
      (out.viaCas ? "atomic-store CAS" : "re-read-compare write, " +
        "atomic-store unavailable") + ", verified read-back" +
      (out.attempts > 1 ? ", after " + out.attempts + " attempts" : "") +
      (out.ownLanded ? "; another tab merged after this write " +
        "landed — recognised as already persisted, not re-applied, " +
        "and the other tab's entries were preserved" : "") +
      "). Decision " + clean(d.decision) + " (" + clean(d.status) +
      "), n=" + d.n + ", candidate " + d.candidateCorrect +
      " vs fixed " + d.fixedCorrect + " vs sham " + d.shamCorrect +
      " correct case(s)." +
      (d.syntheticLabel ? " " + clean(d.syntheticLabel) + "." : "") +
      " Correctness flags are caller-asserted; a stored decision is " +
      "the pre-registered rule recomputed over them, not by itself " +
      "evidence of improved learning. " + HONEST_TAIL;
    return out;
  }

  /* ---- A33 three-role pipeline writer ---- */
  function savePipeline(serialized) {
    var store = window.ApexThreeRoleStore;
    if (!store || typeof store.savePipeline !== "function")
      return { ok: false, message: "Refused: three-role-store.js " +
        "is not loaded, so nothing was written." };
    if (typeof serialized !== "string" || !serialized.trim())
      return { ok: false, message: "Refused: paste a serialized " +
        "pipeline first; nothing was written." };
    try {
      var r = store.savePipeline(localStorage, serialized.trim());
      return { ok: true, result: r, message: "Pipeline saved to " +
        clean(r.key) + " in this browser (" + r.sealedStages +
        " of 3 stages sealed" + (r.noop ? ", already stored " +
        "byte-identical" : "") + (r.replaced ? ", replaced the " +
        "previous valid pipeline" : "") + "). " +
        clean(r.disclosure) + " No verdict is claimed. " +
        HONEST_TAIL };
    } catch (e) {
      return { ok: false, message: "Refused: " +
        clean(e && e.message) + " Nothing from this attempt is " +
        "claimed persisted; corrupt existing bytes, if any, were " +
        "left untouched in place." };
    }
  }
  function clearPipeline() {
    var store = window.ApexThreeRoleStore;
    if (!store || typeof store.clearPipeline !== "function")
      return { ok: false, message: "Refused: three-role-store.js " +
        "is not loaded, so nothing was removed." };
    try {
      var r = store.clearPipeline(localStorage,
        { ownerConfirmed: true });
      return { ok: true, result: r, message: r.cleared
        ? "Persisted pipeline cleared from " + clean(r.key) +
          (r.quarantineKey ? "; corrupt bytes were quarantined at " +
            clean(r.quarantineKey) + " first" : "") +
          ". Quarantine slots, if any, were preserved."
        : "Nothing to clear: no pipeline stored under " +
          clean(r.key) + ". Quarantine slots, if any, were preserved." };
    } catch (e) {
      return { ok: false, message: "Refused: " +
        clean(e && e.message) };
    }
  }

  window.ApexEvaluationWriter = {
    STORE_KEY: STORE_KEY,
    registerExperiment: registerExperiment,
    recordResults: recordResults,
    savePipeline: savePipeline,
    clearPipeline: clearPipeline
  };

  /* ---- owner form wiring (elements optional; absent = panel only) ---- */

  var TEMPLATE = {
    id: "template-exp-1",
    hypothesis: "TEMPLATE — replace every value: candidate improves held-out action choice",
    candidateId: "candidate-v2",
    frozenBaselineId: "fixed-policy-v1",
    comparators: {
      fixed: { id: "fixed-policy-v1",
        description: "Frozen fixed policy, no learned strategies" },
      sham: { id: "sham-deranged-v1",
        description: "Deranged-retrieval sham arm",
        method: "deterministic case-id-hash derangement, sealed seeds" }
    },
    heldOutCaseIds: ["template-held-0", "template-held-1",
      "template-held-2", "template-held-3", "template-held-4",
      "template-held-5", "template-held-6", "template-held-7",
      "template-held-8", "template-held-9"],
    trainingCaseIds: [],
    burnedCaseIds: [],
    successBar: { metric: "correct-cases", minCases: 8,
      minMarginVsFixed: 2, minMarginVsSham: 2 },
    multiplicity: { note: "single candidate, first attempt on this holdout",
      candidatesTested: 1, priorAttempts: 0 },
    dataKind: "synthetic"
  };

  function writerOut(message) {
    var out = document.getElementById("evaluation-writer-output");
    if (out) out.textContent = message;
  }
  function parseJsonField(id, what) {
    var el = document.getElementById(id);
    var text = el ? String(el.value || "").trim() : "";
    if (!text) return { error: "Refused: the " + what + " field is " +
      "empty; nothing was written." };
    try { return { value: JSON.parse(text) }; }
    catch (e) {
      return { error: "Refused: the " + what + " field is not valid " +
        "JSON (" + clean(e && e.message) + "); nothing was written." };
    }
  }
  function confirmed(id) {
    var el = document.getElementById(id);
    return !!(el && el.checked);
  }

  function wireWriter() {
    var templateBtn = document.getElementById("evaluation-register-template");
    if (templateBtn) templateBtn.addEventListener("click", function () {
      var el = document.getElementById("evaluation-register-spec");
      if (el) el.value = JSON.stringify(TEMPLATE, null, 2);
      writerOut("Template loaded into the registration field. It is " +
        "NOT registered: replace every template value (ids, " +
        "hypothesis, held-out case ids, bar, dataKind) with the " +
        "real pre-registration before confirming. Registering the " +
        "template unchanged would record a synthetic mechanism " +
        "exercise, not a real experiment.");
    });
    var registerBtn = document.getElementById("evaluation-register-button");
    if (registerBtn) registerBtn.addEventListener("click", function () {
      if (!confirmed("evaluation-register-confirm"))
        return writerOut("Refused: tick the confirmation first — " +
          "registration is immutable and must be sealed before " +
          "results exist. Nothing was written.");
      var parsed = parseJsonField("evaluation-register-spec",
        "registration spec");
      if (parsed.error) return writerOut(parsed.error);
      var out = registerExperiment(parsed.value);
      writerOut(out.message);
      render();
    });
    var resultsBtn = document.getElementById("evaluation-results-button");
    if (resultsBtn) resultsBtn.addEventListener("click", function () {
      if (!confirmed("evaluation-results-confirm"))
        return writerOut("Refused: tick the confirmation first — " +
          "results are recorded once, cover exactly the sealed " +
          "held-out set, and correctness flags are caller-asserted. " +
          "Nothing was written.");
      var idEl = document.getElementById("evaluation-results-id");
      var experimentId = idEl ? String(idEl.value || "").trim() : "";
      if (!experimentId)
        return writerOut("Refused: enter the experiment id; " +
          "nothing was written.");
      var parsed = parseJsonField("evaluation-results-spec", "results");
      if (parsed.error) return writerOut(parsed.error);
      var out = recordResults(experimentId, parsed.value);
      writerOut(out.message);
      render();
    });
  }

  function wirePipelineWriter() {
    function out(m) {
      var el = document.getElementById("evaluation-pipeline-output");
      if (el) el.textContent = m;
    }
    var saveBtn = document.getElementById("evaluation-pipeline-save");
    if (saveBtn) saveBtn.addEventListener("click", function () {
      if (!confirmed("evaluation-pipeline-confirm"))
        return out("Refused: tick the confirmation first — stages " +
          "must have been sealed blind in order and identities " +
          "declared honestly. Nothing was written.");
      var el = document.getElementById("evaluation-pipeline-spec");
      var r = savePipeline(el ? el.value : "");
      out(r.message); render();
    });
    var clearBtn = document.getElementById("evaluation-pipeline-clear");
    if (clearBtn) clearBtn.addEventListener("click", function () {
      if (!confirmed("evaluation-pipeline-confirm"))
        return out("Refused: tick the confirmation first — clearing " +
          "is an explicit owner action. Nothing was removed.");
      var r = clearPipeline();
      out(r.message); render();
    });
  }

  function init() { render(); wireWriter(); wirePipelineWriter(); }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();
})();
