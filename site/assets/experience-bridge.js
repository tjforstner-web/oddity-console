/* ApexVoidX experience bridge.
   Projects minimal, redacted operational outcomes into the existing
   CLR ledger. ACI remains the owner of claim/policy learning;
   Native Browsing remains the owner of task evidence and task metrics.
   This bridge does not copy claim text, source passages, URLs or secrets. */
(function (root) {
  "use strict";
  var KEY = "apexvoidx-clr-ledger-v1";
  var PIN = "apexvoidx-clr-pin-v1";
  var QUARANTINE = KEY + "-quarantine";

  function isObject(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function boundedText(v, max) {
    return typeof v === "string" && v.trim().length > 0
      ? v.trim().slice(0, max) : "";
  }
  function boundedCount(v) {
    return Number.isSafeInteger(v) && v >= 0 ? v : 0;
  }

  function createBridge(options) {
    options = isObject(options) ? options : {};
    var storage = options.storage || (root && root.localStorage);
    var target = options.eventTarget || root;
    var resilience = options.resilience || (root && root.ApexResilience);
    var EventCtor = options.CustomEvent || (root && root.CustomEvent);
    var attached = false;

    function quarantine(raw) {
      try {
        if (storage && !storage.getItem(QUARANTINE))
          storage.setItem(QUARANTINE, raw);
      } catch (e) { /* preserve original; never overwrite on failure */ }
    }

    function openLedger() {
      if (!storage || !resilience || typeof resilience.createLedger !== "function")
        return { ok: false, reason: "storage or CLR unavailable" };
      var ledger = resilience.createLedger();
      var raw;
      try { raw = storage.getItem(KEY); }
      catch (e) { return { ok: false, reason: "CLR storage read failed" }; }
      if (raw) {
        try {
          var parsed = JSON.parse(raw);
          var pin = null;
          try { pin = JSON.parse(storage.getItem(PIN) || "null"); }
          catch (e) { pin = null; }
          if (pin && (!Number.isInteger(pin.length) ||
              typeof pin.head !== "string" ||
              typeof pin.lessonsDigest !== "string" ||
              parsed.length < pin.length ||
              (parsed.length === pin.length && parsed.head !== pin.head) ||
              (pin.length > 0 && Array.isArray(parsed.events) &&
                (!parsed.events[pin.length - 1] ||
                 parsed.events[pin.length - 1].hash !== pin.head)) ||
              (pin.lessonsDigest && parsed.lessonsDigest !== pin.lessonsDigest))) {
            quarantine(raw);
            return { ok: false, reason: "pinned CLR state mismatch; preserved in quarantine" };
          }
          var imported = ledger.importState(parsed);
          if (!imported || imported.ok !== true) {
            quarantine(raw);
            return { ok: false, reason: "CLR chain invalid; preserved in quarantine" };
          }
        } catch (e) {
          quarantine(raw);
          return { ok: false, reason: "CLR state unreadable; preserved in quarantine" };
        }
      }
      ledger.seedHistorical();
      return { ok: true, ledger: ledger };
    }

    function persist(ledger) {
      try {
        var verification = ledger.verify();
        if (!verification || verification.ok !== true)
          return { ok: false, reason: "CLR chain verification failed" };
        var exported = ledger.exportState().state;
        storage.setItem(KEY, JSON.stringify(exported));
        storage.setItem(PIN, JSON.stringify({
          length: exported.length, head: exported.head,
          lessonsDigest: exported.lessonsDigest
        }));
        return { ok: true, length: exported.length, head: exported.head };
      } catch (e) {
        return { ok: false, reason: "CLR persistence failed: " +
          String(e && e.message || e).slice(0, 120) };
      }
    }

    function capture(event) {
      var opened = openLedger();
      if (!opened.ok) return opened;
      var result = opened.ledger.capture(event);
      if (!result || result.ok === false)
        return { ok: false, reason: "CLR refused event" };
      var saved = persist(opened.ledger);
      if (!saved.ok) return saved;
      try {
        if (target && typeof target.dispatchEvent === "function" && EventCtor)
          target.dispatchEvent(new EventCtor("apexvoidx-clr-updated"));
      } catch (e) { /* persistence is authoritative; refresh is best-effort */ }
      return { ok: true, saved: saved, event: result.event || null };
    }

    function handleVaultOutcome(event) {
      var d = isObject(event && event.detail) ? event.detail : {};
      var id = boundedText(d.recordId, 120);
      var outcome = ["held", "failed", "reset"].includes(d.outcome) ? d.outcome : "";
      if (!id || !outcome) return { ok: false, reason: "invalid vault outcome event" };
      var score = Number.isInteger(d.score) && d.score >= 0 && d.score <= 100
        ? d.score : null;
      var sync = boundedText(d.aciSync, 60) || "unknown";
      return capture({
        category: "evaluation",
        title: "Vault outcome recorded: " + outcome,
        detail: "Record " + id + "; outcome " + outcome +
          "; original score " + (score === null ? "unknown" : score) +
          "; ACI synchronization " + sync + ". Claim text and evidence passages intentionally omitted.",
        component: "oddity-vault",
        tags: ["vault-outcome", outcome, "aci-sync:" + sync],
        outcome: "neutral"
      });
    }

    function handleNativeBrowsing(event) {
      var d = isObject(event && event.detail) ? event.detail : {};
      var taskId = boundedText(d.taskId, 120);
      if (!taskId) return { ok: false, reason: "native task id missing" };
      var status = boundedText(d.taskStatus, 40) || "unknown";
      var actions = boundedCount(d.actionsRun);
      var evidence = boundedCount(d.newEvidence);
      var ledgerLength = boundedCount(d.ledgerLength);
      var stopReason = boundedText(d.stopReason, 240) || "unrecorded";
      var detail = "Task " + taskId + "; status " + status +
        "; actions " + actions + "; new evidence items " + evidence +
        "; native ledger length " + ledgerLength + "; stop reason " + stopReason +
        ". Task evidence and source URLs remain in the Native Browsing ledger.";
      return capture({
        category: "operation",
        title: "Native Browsing task finalized",
        detail: detail,
        component: "native-browsing",
        tags: ["native-browsing", "task-finalized", "status:" + status],
        outcome: "neutral"
      });
    }

    function attach() {
      if (attached || !target || typeof target.addEventListener !== "function")
        return { attached: attached };
      target.addEventListener("apexvoidx-vault-outcome-recorded", handleVaultOutcome);
      target.addEventListener("apexvoidx-native-browsing-finalized", handleNativeBrowsing);
      attached = true;
      return { attached: true };
    }

    return { attach: attach, capture: capture,
      handleVaultOutcome: handleVaultOutcome,
      handleNativeBrowsing: handleNativeBrowsing,
      keys: { ledger: KEY, pin: PIN, quarantine: QUARANTINE } };
  }

  var api = { createBridge: createBridge };
  root.ApexExperienceBridge = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
