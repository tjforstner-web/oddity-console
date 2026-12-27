"use strict";
/* ApexVoidX resolution due-queue panel (A57, wiring B24).
   Read-only view over this browser's local prediction ledger store
   (the same keys prediction-ledger-ui.js writes). This panel NEVER
   writes storage — not on load, not on refresh, not to quarantine
   corrupt bytes — performs no resolution, scores nothing itself,
   publishes nothing, and awards no rating. A deadline passing only
   moves a record into the due listing; locked is not resolved.
   Ledger/resolutions are self-attested by the operator and the hash
   chain is unanchored until its head is anchored externally, so the
   counts are local accounting, not independent verification. An
   empty local store means N=0 here only; it says nothing about
   records kept elsewhere. All rendering is textContent only. */
(function () {
  var out = document.getElementById("resolution-due-queue-output");
  if (!out) return;
  var LEDGER_KEY = "apexvoidx-prediction-ledger-v1";
  var RESOLUTIONS_KEY = "apexvoidx-prediction-resolutions-v1";
  var CAVEAT =
    "Read-only panel: no resolution is performed here and nothing " +
    "is written to storage. Locked is not resolved; a passed " +
    "deadline only lists a record as due. Ledger and resolutions " +
    "are self-attested and unanchored until the ledger head hash " +
    "is anchored externally — local accounting, not independent " +
    "verification. Rating remains 3.8/5; nothing is published.";

  function readStore() {
    var ledgerRaw, resolutionsRaw;
    try {
      ledgerRaw = localStorage.getItem(LEDGER_KEY);
      resolutionsRaw = localStorage.getItem(RESOLUTIONS_KEY);
    } catch (e) {
      return { error: "local storage could not be read (" +
        e.message + "); due counts unavailable, nothing was changed." };
    }
    var records = [], resolutions = {};
    if (ledgerRaw) {
      try { records = JSON.parse(ledgerRaw); }
      catch (e) {
        return { error: "local prediction ledger is corrupt (not " +
          "valid JSON); due counts unavailable. This panel changed " +
          "nothing — it never overwrites or quarantines stored bytes." };
      }
      if (!Array.isArray(records)) {
        return { error: "local prediction ledger is corrupt (not an " +
          "array of locked records); due counts unavailable. This " +
          "panel changed nothing." };
      }
    }
    if (resolutionsRaw) {
      try { resolutions = JSON.parse(resolutionsRaw); }
      catch (e) {
        return { error: "local resolutions store is corrupt (not " +
          "valid JSON); due counts unavailable. This panel changed " +
          "nothing — it never overwrites or quarantines stored bytes." };
      }
      if (!resolutions || typeof resolutions !== "object" ||
          Array.isArray(resolutions)) {
        return { error: "local resolutions store is corrupt (not an " +
          "object keyed by prediction id); due counts unavailable. " +
          "This panel changed nothing." };
      }
    }
    return { records: records, resolutions: resolutions };
  }

  function render() {
    if (!window.ApexResolutionDueQueue ||
        typeof window.ApexResolutionDueQueue.resolutionDueQueue !==
          "function") {
      out.textContent = "Resolution due queue unavailable: the B24 " +
        "due-queue module did not load. No counts are shown rather " +
        "than guessed.\n" + CAVEAT;
      return;
    }
    var store = readStore();
    if (store.error) {
      out.textContent = store.error + "\n" + CAVEAT;
      return;
    }
    var now = new Date().toISOString();
    var q = window.ApexResolutionDueQueue.resolutionDueQueue(
      store.records, store.resolutions, { asOf: now, now: now });
    var c = q.counts;
    var lines = [];
    if (c.locked === 0) {
      lines.push("No locked predictions in this browser's local " +
        "prediction ledger.");
      lines.push("Locked: 0 · Due: 0 · Overdue: 0 · Due today: 0 · " +
        "Upcoming: 0 · Resolved N=0 (disclosed, never filled in).");
      lines.push("An empty local store is N=0 here only; records " +
        "kept in another browser or outside this page are not read.");
    } else {
      lines.push("As of " + q.effectiveAsOf + " (this browser's " +
        "local ledger only).");
      lines.push("Locked: " + c.locked + " · Due: " + c.due +
        " · Overdue: " + c.overdue + " · Due today: " + c.dueToday +
        " · Upcoming: " + c.upcoming + " · Unresolved: " +
        c.unresolved + " · Resolved N=" + c.resolved +
        " · Void/tie (unscored): " + c.voidTie +
        " · Excluded: " + c.excluded + ".");
      lines.push("Ledger verification: " +
        (q.ledgerVerified ? "PASS (hash chain internally consistent)"
          : "FAIL — counts below are not scored from an unverified ledger") +
        ".");
      if (q.due.length) {
        lines.push("Due now (deadline reached, still unresolved — " +
          "each blocks gate readiness until an executed resolution " +
          "check is recorded in the ledger above):");
        q.due.slice(0, 20).forEach(function (e) {
          lines.push("  " + e.id + " — deadline " + e.deadline);
        });
        if (q.due.length > 20)
          lines.push("  …and " + (q.due.length - 20) + " more due.");
      } else {
        lines.push("Nothing due: no unresolved record has reached " +
          "its deadline.");
      }
      lines.push(q.nextDue
        ? "Next upcoming deadline: " + q.nextDue.id + " — " +
          q.nextDue.deadline + "."
        : "No upcoming deadlines.");
    }
    if (!q.ok && q.errors.length)
      lines.push("Accounting warnings (fail-closed, due records are " +
        "never hidden): " + q.errors.join("; "));
    lines.push(CAVEAT);
    out.textContent = lines.join("\n");
  }

  var refresh = document.getElementById("resolution-due-queue-refresh");
  if (refresh) refresh.addEventListener("click", render);
  if (typeof window.addEventListener === "function") {
    window.addEventListener("storage", function (e) {
      if (!e || e.key === LEDGER_KEY || e.key === RESOLUTIONS_KEY ||
          e.key === null) render();
    });
  }
  render();
})();
