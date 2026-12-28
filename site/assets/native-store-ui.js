(function () {
  "use strict";
  var out = document.getElementById("native-store-output");
  if (!out || !window.ApexNativeStore) return;
  var adapter = window.ApexNativeStore.storageAdapter(localStorage);
  function render(message) {
    var q = document.getElementById("native-search-input").value;
    var records = window.ApexNativeStore.retrieve(adapter.load(), q);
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
      if (window.dispatchEvent && window.CustomEvent) {
        try {
          window.dispatchEvent(new window.CustomEvent(
            "apexvoidx-native-store-recorded", { detail: {
              recordId: record.id, source: record.provenance.source,
              createdAt: record.createdAt, origin: record.origin,
              aiUsed: record.aiUsed
            } }));
        } catch (eventError) { /* Native Store save remains authoritative */ }
      }
      render("Stored offline-native investigation: " + record.id);
    } catch (e) {
      var failureClass = /storage|quota|setItem|write/i.test(String(e && e.message || ""))
        ? "storage-write" : "input-validation";
      try {
        if (window.dispatchEvent && window.CustomEvent)
          window.dispatchEvent(new window.CustomEvent(
            "apexvoidx-component-failure", { detail: {
              component: "native-store", phase: "record-create",
              failureClass: failureClass
            } }));
      } catch (eventError) { /* Store error display remains authoritative */ }
      render("Not stored: " + e.message);
    }
  });
  document.getElementById("native-search-input").addEventListener("input", function () { render(); });
  document.getElementById("native-store-export").addEventListener("click", function () {
    var blob = new Blob([adapter.exportJson(adapter.load())], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "apexvoidx-native-store.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
  render();
})();
