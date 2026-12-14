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
      if (typeof w === "number" && Math.abs(w) >= 0.5) {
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

  window.OddityLearning = {
    vault: vault,
    adjustmentFor: adjustmentFor,
    recordOutcome: recordOutcome,
    calibration: calibration
  };
})();
