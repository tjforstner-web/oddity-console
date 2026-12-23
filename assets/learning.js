/* Oddity Learning Engine — the part that gets smarter with use.
   Every graded claim is filed to the local vault. When an outcome is
   marked, each cited check earns a small weight adjustment toward
   reality (online learning, shared credit, capped). Future verdicts
   include a "Learned adjustment" check citing what the record taught.
   Vault click-outcome calibration is tracked so local marking is
   visible, never asserted as governed claim Brier: governed claim
   Brier (locked test/due/eligibility) is a separate retrospective
   system, and native-browsing task Brier is operational only.
   The three must never be mixed. All data stays in this browser. */
(function () {
  "use strict";
  var VAULT_KEY = "oddity-intelligence-vault-v1";
  var LEARN_KEY = "oddity-learning-v1";
  var LR = 4;          /* learning rate, points per unit error */
  var CAP = 12;        /* max adjustment per check key */
  var TOTAL_CAP = 15;  /* max total learned adjustment per verdict */

  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (error) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (error) { return false; }
  }
  function vault() {
    var v = read(VAULT_KEY, []);
    return Array.isArray(v) ? v : [];
  }
  function state() {
    var s = read(LEARN_KEY, null);
    if (!s || typeof s !== "object") s = { weights: {}, resolved: 0, brierSum: 0, events: 0 };
    if (!s.weights) s.weights = {};
    return s;
  }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  /* Append-only history (ef-v1): original claim/score never rewritten;
     outcomes, regrades and import conflicts are appended events. */
  function appendHistory(entry, event) {
    if (!Array.isArray(entry.history)) entry.history = [];
    entry.history.push(Object.assign({ at: new Date().toISOString() }, event));
    return entry;
  }
  function recomputeClickCalibration(entries) {
    var resolved = 0, brierSum = 0;
    (entries || []).forEach(function (e) {
      if (e && (e.outcome === true || e.outcome === false) &&
          Number.isInteger(e.score)) {
        var err = (e.outcome ? 1 : 0) - e.score / 100;
        brierSum += err * err; resolved += 1;
      }
    });
    return { resolved: resolved, brierSum: brierSum };
  }

  /* Sum of learned adjustments for a set of checks (by stable key). */
  function adjustmentFor(checks) {
    var s = state();
    var total = 0, taught = [];
    (checks || []).forEach(function (check) {
      if (!check.key || check.base) return;
      var w = s.weights[check.key];
      if (typeof w === "number" && Math.abs(w) >= 0.1) {
        total += w;
        taught.push(check.key + " " + (w > 0 ? "+" : "") + w.toFixed(1));
      }
    });
    total = clamp(Math.round(total), -TOTAL_CAP, TOTAL_CAP);
    return { points: total, taught: taught, resolved: s.resolved };
  }

  /* Mark an outcome: true = claim held, false = claim failed.
     Updates Brier calibration and per-check weights. Idempotent per
     entry: re-marking first reverses the previous lesson. */
  function recordOutcome(entryId, outcome) {
    var entries = vault();
    var entry = entries.find(function (e) { return e.id === entryId; });
    if (!entry) return null;
    if (!Number.isInteger(entry.score) || entry.score < 2 || entry.score > 98) return null;
    if (outcome !== true && outcome !== false && outcome !== null) return null;
    var s = state();
    function apply(entry, outcome, direction) {
      var error = (outcome ? 1 : 0) - (entry.originalScore !== undefined ? entry.originalScore : entry.score) / 100;
      s.brierSum += direction * error * error;
      s.resolved += direction;
      (entry.checks || []).forEach(function (check) {
        if (!check.key || check.base) return;
        var w = (s.weights[check.key] || 0) + direction * LR * error;
        s.weights[check.key] = clamp(Math.round(w * 10) / 10, -CAP, CAP);
      });
    }
    if (entry.originalScore === undefined) entry.originalScore = entry.score;
    if (entry.outcome === true || entry.outcome === false) apply(entry, entry.outcome, -1);
    appendHistory(entry, { type: "outcome", from: entry.outcome === undefined ? null : entry.outcome,
      to: outcome, scoreAtMarking: entry.score, system: "retrospective-vault-click" });
    entry.outcome = outcome;
    entry.resolvedAt = new Date().toISOString();
    if (outcome === true || outcome === false) apply(entry, outcome, 1);
    s.events += 1;
    if (!write(VAULT_KEY, entries) || !write(LEARN_KEY, s)) return null;
    return entry;
  }

  function calibration() {
    var s = state();
    var entries = vault();
    return {
      filed: entries.length,
      resolved: s.resolved,
      brier: s.resolved ? Math.round((s.brierSum / s.resolved) * 1000) / 1000 : null,
      kind: "vault-click-outcome-calibration",
      label: "Vault click-outcome calibration (not governed claim Brier)",
      governedClaimBrier: { n: 0, status: "separate-governed-ledger-untouched" },
      operationalTaskBrier: "separate-native-browsing-ledger",
      weights: s.weights,
      events: s.events
    };
  }

  var api = {
    vault: vault,
    adjustmentFor: adjustmentFor,
    recordOutcome: recordOutcome,
    calibration: calibration,
    recomputeClickCalibration: recomputeClickCalibration,
    /* Regrade appends a revision; original score/claim preserved. */
    recordRegrade: function (entryId, revision) {
      var entries = vault();
      var entry = entries.find(function (e) { return e.id === entryId; });
      if (!entry || !revision || !Number.isInteger(revision.score) ||
          revision.score < 2 || revision.score > 98) return null;
      if (entry.originalScore === undefined) entry.originalScore = entry.score;
      appendHistory(entry, { type: "regrade", fromScore: entry.score,
        toScore: revision.score, band: revision.band || null,
        reason: typeof revision.reason === "string" ? revision.reason.slice(0, 500) : null,
        system: "claim" });
      /* Original score stays the scored forecast (no look-ahead);
         revision is current view only. */
      entry.currentScore = revision.score;
      entry.currentBand = revision.band || null;
      if (!write(VAULT_KEY, entries)) return null;
      return entry;
    },
    /* Unified cross-device transfer (OIC 2026-12-22): vault +
       learned weights + ACI state in ONE export. ACI rides in its
       own hash-checked export format; experience state does not
       exist on the production surface (app-v2 only) and signals
       keep their separate export — both named, never silently
       implied. aci:null means no ACI state was present. */
    exportState: function () {
      var aciExport = null;
      try {
        var rawAci = localStorage.getItem("apexvoidx.aci.v1");
        var aciApi = typeof window !== "undefined" ? window.ApexACI
          : (typeof globalThis !== "undefined" ? globalThis.ApexACI : null);
        if (rawAci && aciApi) {
          aciExport = JSON.parse(aciApi.exportState(JSON.parse(rawAci)));
        }
      } catch (error) { aciExport = null; }
      return { schemaVersion: 1, exportedAt: new Date().toISOString(),
               vault: vault(), learning: state(), aci: aciExport,
               unified: { includes: ["vault", "learning", "aci"],
                 experience: "not present on production surface (app-v2 only)",
                 signals: "separate signals export" } };
    },
    /* AVX-003: verified export — re-read, count, checksum. Export is a
       copy; it never overwrites or mutates the original vault. Archival
       or deletion must only follow a verified export. */
    exportVerified: function () {
      var payload = api.exportState();
      var text = JSON.stringify(payload);
      var reread = JSON.parse(text);
      var hash = 0;
      for (var i = 0; i < text.length; i++) {
        hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
      }
      var ok = Array.isArray(reread.vault) && reread.vault.length === payload.vault.length;
      return { payload: payload, text: text, count: payload.vault.length,
               checksum: (hash >>> 0).toString(16), verified: ok,
               capacityWarning: payload.vault.length >= 450 };
    },
    vaultCapacity: function () {
      var n = vault().length;
      return { count: n, warnAt: 450, cap: 500, warning: n >= 450, atCap: n >= 500 };
    },
    importState: function (payload) {
      if (!payload || payload.schemaVersion !== 1 || !Array.isArray(payload.vault)) {
        throw new Error("Expected an Oddity vault export with schemaVersion 1 and a vault list.");
      }
      var valid = payload.vault.every(function (e) {
        return e && typeof e === "object" && typeof e.id === "string" && e.id.length > 0 &&
          !["__proto__","constructor","prototype"].includes(e.id) &&
          typeof e.claim === "string" && e.claim.trim().length > 0 &&
          Number.isInteger(e.score) && e.score >= 2 && e.score <= 98 &&
          Array.isArray(e.checks) && e.checks.every(function (c) {
            return c && typeof c === "object" && typeof c.label === "string" &&
              Number.isFinite(c.points) && (c.key === undefined || typeof c.key === "string"); }) &&
          (e.outcome === undefined || e.outcome === null || typeof e.outcome === "boolean") &&
          (e.filedAt === undefined || (typeof e.filedAt === "string" && !Number.isNaN(Date.parse(e.filedAt))));
      });
      if (!valid) throw new Error("Vault export contains an invalid verdict record.");
      var structurallySound = payload.vault.every(function (e) {
        var sum = (e.checks || []).reduce(function (a, c) { return a + c.points; }, 0);
        var scored = e.originalScore !== undefined ? e.originalScore : e.score;
        var filedOk = !e.filedAt || Date.parse(e.filedAt) <= Date.now() + 86400000;
        var decisionOk = e.decision === undefined || e.decision === null ||
          (typeof e.decision === "object" && Array.isArray(e.decision.evidence) &&
           e.decision.policyVersions && typeof e.decision.policyVersions === "object");
        var hasBase = (e.checks || []).some(function (c) { return c.base; });
        var pointsBounded = (e.checks || []).every(function (c) { return Math.abs(c.points) <= 100; });
        return filedOk && decisionOk && pointsBounded &&
          (!hasBase || sum === scored);
      });
      if (!structurallySound) throw new Error("Vault export failed structural integrity (checks sum, filedAt, or decision shape).");
      /* Integrity floor (ef-v1): duplicate entry ids and duplicate
         check keys are rejected — they double-count lessons/Brier. */
      var seenIds = new Set(), dupId = false, dupKey = false;
      payload.vault.forEach(function (e) {
        if (seenIds.has(e.id)) dupId = true; seenIds.add(e.id);
        var keys = new Set();
        (e.checks || []).forEach(function (c) {
          if (c.key) { if (keys.has(c.key)) dupKey = true; keys.add(c.key); }
        });
        if (e.history !== undefined && !Array.isArray(e.history)) dupKey = true;
      });
      if (dupId) throw new Error("Vault export contains duplicate entry ids; import rejected.");
      if (dupKey) throw new Error("Vault export contains duplicate check keys or invalid history; import rejected.");
      var byId = new Map();
      vault().forEach(function (e) { byId.set(e.id, e); });
      var added = 0, conflicts = [];
      payload.vault.forEach(function (e) {
        if (!byId.has(e.id)) {
          if (!Array.isArray(e.history)) e.history = [];
          appendHistory(e, { type: "import", system: "retrospective-vault-click" });
          byId.set(e.id, e); added += 1;
        } else {
          var prior = byId.get(e.id);
          var differs = prior.claim !== e.claim || prior.score !== e.score ||
            (prior.outcome || null) !== (e.outcome || null);
          if (differs) {
            /* Explicit conflict: existing record kept, incoming
               version preserved in history, never silently dropped. */
            conflicts.push({ id: e.id, keptScore: prior.score,
              incomingScore: e.score, keptOutcome: prior.outcome || null,
              incomingOutcome: e.outcome || null });
            appendHistory(prior, { type: "import-conflict",
              incoming: { claim: e.claim, score: e.score, outcome: e.outcome || null },
              resolution: "kept-existing-pending-owner-review" });
          }
        }
      });
      /* AVX-003: no silent truncation on import either. */
      var merged = Array.from(byId.values())
        .sort(function (a, b) { return String(b.filedAt || "").localeCompare(String(a.filedAt || "")); });
      if (!write(VAULT_KEY, merged)) throw new Error("Import validated but could not be saved.");
      /* Learned weights merge only into an empty record, so an import
         never silently overwrites lessons this device already earned. */
      var adoptedLearning = false;
      /* Imported calibration must recompute from the imported vault
         outcomes themselves — a fabricated resolved/brier history
         (e.g. resolved:100, brierSum:0 with no such records) is
         never adopted. */
      var recomputed = recomputeClickCalibration(payload.vault);
      var learnOk = payload.learning && typeof payload.learning === "object" &&
        Number.isInteger(payload.learning.resolved) && payload.learning.resolved > 0 &&
        payload.learning.resolved === recomputed.resolved &&
        Number.isFinite(payload.learning.brierSum) &&
        Math.abs(payload.learning.brierSum - recomputed.brierSum) < 0.001 &&
        Number.isInteger(payload.learning.events) &&
        payload.learning.events >= payload.learning.resolved &&
        payload.learning.weights && typeof payload.learning.weights === "object" &&
        Object.keys(payload.learning.weights).every(function (k) {
          return !["__proto__", "constructor", "prototype"].includes(k); }) &&
        Object.values(payload.learning.weights).every(function (w) { return Number.isFinite(w) && Math.abs(w) <= 12; });
      if (learnOk && state().resolved === 0) {
        adoptedLearning = write(LEARN_KEY, payload.learning);
      }
      /* ACI from a unified export: adopted only into an empty ACI
         store, and only through ACI's own fail-closed import
         (hash-checked, de-privileged, quarantined) — an import can
         never overwrite earned ACI memory or arrive applied. */
      var adoptedAci = false;
      if (payload.aci && typeof payload.aci === "object") {
        try {
          var aciApi2 = typeof window !== "undefined" ? window.ApexACI
            : (typeof globalThis !== "undefined" ? globalThis.ApexACI : null);
          var existingAci = read("apexvoidx.aci.v1", null);
          var existingEmpty = !existingAci ||
            (!((existingAci.events || []).length) &&
             !((existingAci.strategies || []).length));
          if (aciApi2 && existingEmpty) {
            var importedAci = aciApi2.importState(JSON.stringify(payload.aci));
            adoptedAci = write("apexvoidx.aci.v1", importedAci);
          }
        } catch (error) { adoptedAci = false; }
      }
      return { added: added, total: merged.length, conflicts: conflicts,
               adoptedLearning: adoptedLearning, adoptedAci: adoptedAci };
    }
  };
  if (typeof window !== "undefined") window.OddityLearning = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
