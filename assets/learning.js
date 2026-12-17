/* Oddity Learning Engine — the part that gets smarter with use.
   Every graded claim is filed to the local vault. When an outcome is
   marked, each cited check earns a small weight adjustment toward
   reality (online learning, shared credit, capped). Future verdicts
   include a "Learned adjustment" check citing what the record taught.
   Calibration (Brier score) is tracked so accuracy is measured,
   never asserted. All data stays in this browser. */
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
    var s = state();
    function apply(entry, outcome, direction) {
      var error = (outcome ? 1 : 0) - entry.score / 100;
      s.brierSum += direction * error * error;
      s.resolved += direction;
      (entry.checks || []).forEach(function (check) {
        if (!check.key || check.base) return;
        var w = (s.weights[check.key] || 0) + direction * LR * error;
        s.weights[check.key] = clamp(Math.round(w * 10) / 10, -CAP, CAP);
      });
    }
    if (entry.outcome === true || entry.outcome === false) apply(entry, entry.outcome, -1);
    entry.outcome = outcome;
    entry.resolvedAt = new Date().toISOString();
    if (outcome === true || outcome === false) apply(entry, outcome, 1);
    s.events += 1;
    write(VAULT_KEY, entries);
    write(LEARN_KEY, s);
    return entry;
  }

  function calibration() {
    var s = state();
    var entries = vault();
    return {
      filed: entries.length,
      resolved: s.resolved,
      brier: s.resolved ? Math.round((s.brierSum / s.resolved) * 1000) / 1000 : null,
      weights: s.weights,
      events: s.events
    };
  }

  var api = {
    vault: vault,
    adjustmentFor: adjustmentFor,
    recordOutcome: recordOutcome,
    calibration: calibration,
    /* Cross-device transfer: export/import the vault + learned state. */
    exportState: function () {
      return { schemaVersion: 1, exportedAt: new Date().toISOString(),
               vault: vault(), learning: state() };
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
        return e && typeof e.id === "string" && typeof e.claim === "string" &&
          Number.isInteger(e.score) && e.score >= 2 && e.score <= 98 &&
          Array.isArray(e.checks);
      });
      if (!valid) throw new Error("Vault export contains an invalid verdict record.");
      var byId = {};
      vault().forEach(function (e) { byId[e.id] = e; });
      var added = 0;
      payload.vault.forEach(function (e) {
        if (!byId[e.id]) { byId[e.id] = e; added += 1; }
      });
      /* AVX-003: no silent truncation on import either. */
      var merged = Object.keys(byId).map(function (k) { return byId[k]; })
        .sort(function (a, b) { return String(b.filedAt || "").localeCompare(String(a.filedAt || "")); });
      if (!write(VAULT_KEY, merged)) throw new Error("Import validated but could not be saved.");
      /* Learned weights merge only into an empty record, so an import
         never silently overwrites lessons this device already earned. */
      var adoptedLearning = false;
      if (payload.learning && typeof payload.learning === "object" &&
          state().resolved === 0 && payload.learning.resolved > 0) {
        adoptedLearning = write(LEARN_KEY, payload.learning);
      }
      return { added: added, total: merged.length, adoptedLearning: adoptedLearning };
    }
  };
  if (typeof window !== "undefined") window.OddityLearning = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
