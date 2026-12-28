(function () {
  "use strict";
  var out = document.getElementById("native-store-output");
  if (!out || !window.ApexNativeStore) return;
  var adapter = window.ApexNativeStore.storageAdapter(localStorage);
  function render(message) {
    var q = document.getElementById("native-search-input").value;
    var records;
    try { records = window.ApexNativeStore.retrieve(adapter.load(), q); }
    catch (e) {
      out.textContent = (message ? message + "\n" : "") +
        "Native Store unavailable: " + e.message +
        "\nNo stored records were discarded. Writes are blocked until recovery. " +
        "Use Download original bytes + quarantine, save the recovery package, confirm the copy, then recover from a trusted backup.";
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
    try {
      var blob = new Blob([adapter.exportJson(adapter.load())], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "apexvoidx-native-store.json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    } catch (e) {
      out.textContent = "Export refused: " + e.message +
        "\nThe underlying store was not changed; recover from the preserved quarantine archive.";
    }
  });

  var recoveryExportId = null;
  var recoveryConfirmationId = null;
  var recoveryFileInput = document.getElementById("native-store-recovery-import");
  var recoveryNote = document.getElementById("native-store-recovery-note");
  var recoveryConfirmButton = document.getElementById("native-store-recovery-confirm");
  var recoveryRunButton = document.getElementById("native-store-recovery-run");
  function recoveryStatus(message) {
    if (recoveryNote) recoveryNote.textContent = message;
  }
  var recoveryExportButton = document.getElementById("native-store-recovery-export");
  if (recoveryExportButton) recoveryExportButton.addEventListener("click", function () {
    try {
      var packageData = adapter.exportRecoveryPackage();
      var blob = new Blob([packageData.json], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = packageData.fileName;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      adapter.noteRecoveryExportStarted(packageData.id);
      recoveryExportId = packageData.id;
      recoveryConfirmationId = null;
      if (recoveryConfirmButton) recoveryConfirmButton.disabled = false;
      if (recoveryRunButton) recoveryRunButton.disabled = true;
      recoveryStatus("Recovery package download requested. Check that the file was saved, then separately confirm below. Do not confirm if the download failed or was blocked.");
    } catch (e) {
      recoveryExportId = null;
      recoveryConfirmationId = null;
      if (recoveryConfirmButton) recoveryConfirmButton.disabled = true;
      if (recoveryRunButton) recoveryRunButton.disabled = true;
      recoveryStatus("Recovery export failed: " + e.message + ". The original store was not intentionally changed.");
    }
  });
  if (recoveryConfirmButton) recoveryConfirmButton.addEventListener("click", function () {
    if (!recoveryExportId) {
      recoveryStatus("Download a recovery package before confirming.");
      return;
    }
    if (!window.confirm("Confirm only after you have saved apexvoidx-native-store-recovery.json somewhere outside this browser. It contains the original stored value and any quarantine archives. Continue?"))
      return;
    try {
      var confirmed = adapter.confirmRecoveryExport(recoveryExportId);
      recoveryConfirmationId = confirmed.id;
      if (recoveryRunButton) recoveryRunButton.disabled = !(recoveryFileInput && recoveryFileInput.files && recoveryFileInput.files[0]);
      recoveryStatus("Export confirmed for this exact stored snapshot. Choose a trusted Native Store backup, then run recovery. If the stored bytes change, export and confirm again.");
    } catch (e) {
      recoveryConfirmationId = null;
      if (recoveryRunButton) recoveryRunButton.disabled = true;
      recoveryStatus("Export confirmation refused: " + e.message);
    }
  });
  if (recoveryFileInput) recoveryFileInput.addEventListener("change", function () {
    var selected = recoveryFileInput.files && recoveryFileInput.files[0];
    if (!selected) {
      if (recoveryRunButton) recoveryRunButton.disabled = true;
      return;
    }
    if (recoveryRunButton) recoveryRunButton.disabled = !recoveryConfirmationId;
    recoveryStatus(recoveryConfirmationId
      ? "Trusted backup selected. Recovery will replace the damaged active value only after validating every record."
      : "Trusted backup selected. Download and confirm the original recovery package before recovery is enabled.");
  });
  if (recoveryRunButton) recoveryRunButton.addEventListener("click", function () {
    var selected = recoveryFileInput && recoveryFileInput.files && recoveryFileInput.files[0];
    if (!selected || !recoveryConfirmationId) {
      recoveryStatus("Recovery requires a selected trusted backup and a confirmed export of the original bytes.");
      return;
    }
    selected.text().then(function (json) {
      var records = adapter.importJson(json);
      adapter.recover(records, { exportConfirmationId: recoveryConfirmationId });
      recoveryExportId = null;
      recoveryConfirmationId = null;
      if (recoveryConfirmButton) recoveryConfirmButton.disabled = true;
      recoveryRunButton.disabled = true;
      recoveryFileInput.value = "";
      recoveryStatus("Recovery completed. The trusted backup passed record validation; the original recovery package remains your external preservation copy.");
      render("Native Store recovered from the selected trusted backup.");
    }).catch(function (e) {
      recoveryStatus("Recovery refused: " + e.message + ". The exported recovery package remains unchanged.");
    });
  });
  render();
})();
