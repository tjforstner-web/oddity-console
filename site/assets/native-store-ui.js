(function () {
  "use strict";
  var out = document.getElementById("native-store-output");
  if (!out || !window.ApexNativeStore) return;
  var adapter = window.ApexNativeStore.storageAdapter(localStorage);
  function errText(e) { return String((e && e.message) || e || "unknown error"); }
  /* Render must never throw: on corrupt/unreadable stored bytes
     adapter.load() throws, and the save-error path renders through
     here — an unguarded load() would mask the original save error
     (and break initial render / search) instead of surfacing it.
     Stored bytes are left untouched; this only reports. */
  function render(message) {
    var records;
    try {
      var q = document.getElementById("native-search-input").value;
      records = window.ApexNativeStore.retrieve(adapter.load(), q);
    } catch (e) {
      out.textContent = (message ? message + "\n" : "") +
        "Native Store unavailable: " + errText(e) +
        "\nNo stored records were discarded or overwritten.";
      return;
    }
    out.textContent = (message ? message + "\n" : "") + (records.length ?
      records.map(function (r) {
        return "- " + r.title + " [" + r.investigation.status + "] " + r.claim +
          " (source: " + r.provenance.source + ", origin: " + r.origin +
          ", AI used: " + r.aiUsed + (r.outcome ? ", outcome: " + r.outcome.result : "") + ")";
      }).join("\n") : "No native investigations stored yet.");
  }
  document.getElementById("native-store-save").addEventListener("click", function () {
    try {
      var record = window.ApexNativeStore.createRecord({
        title: document.getElementById("native-title-input").value,
        claim: document.getElementById("native-claim-input").value,
        source: document.getElementById("native-source-input").value
      });
      var records = adapter.load(); records.push(record); adapter.save(records);
      render("Stored offline-native investigation: " + record.id);
    } catch (e) { render("Not stored: " + errText(e)); }
  });
  document.getElementById("native-search-input").addEventListener("input", function () { render(); });
  document.getElementById("native-store-export").addEventListener("click", function () {
    try {
      /* Export what is actually stored (refuses over corrupt bytes)
         when the adapter supports it; fall back to exporting the
         loaded records on older adapters. Either way a refusal is
         surfaced, never an uncaught throw or an empty download. */
      var json = typeof adapter.exportStoredJson === "function"
        ? adapter.exportStoredJson()
        : adapter.exportJson(adapter.load());
      var blob = new Blob([json], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "apexvoidx-native-store.json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    } catch (e) {
      out.textContent = "Export refused: " + errText(e) +
        "\nThe underlying store was not changed.";
    }
  });
  render();
})();
