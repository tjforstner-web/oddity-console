(function () {
  "use strict";
  var out = document.getElementById("native-store-output");
  if (!out || !window.ApexNativeStore) return;
  var adapter = window.ApexNativeStore.storageAdapter(localStorage);
  function recordNativeStoreOperation(operation, status, recordCount, changedCount) {
    try {
      if (!window.dispatchEvent || !window.CustomEvent) return;
      window.dispatchEvent(new window.CustomEvent(
        "apexvoidx-specialist-operation-recorded", { detail: {
          origin: "native-core", specialist: "native-store",
          operation: operation, status: status,
          recordCount: Number.isSafeInteger(recordCount) ? Math.min(50000, Math.max(0, recordCount)) : 0,
          changedCount: Number.isSafeInteger(changedCount) ? Math.min(50000, Math.max(0, changedCount)) : 0
        } }));
    } catch (_) { /* Native Store remains authoritative. */ }
  }
  function render(message) {
    var q = document.getElementById("native-search-input").value;
    var records;
    try { records = window.ApexNativeStore.retrieve(adapter.load(), q); }
    catch (e) {
      out.textContent = (message ? message + "\n" : "") +
        "Native Store unavailable: " + e.message +
        "\nNo stored records were discarded. Writes are blocked until recovery. " +
        "Use Download original bytes + quarantine, save and confirm the package, then restore a reviewed backup or explicitly start empty if none is usable.";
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
            "apexvoidx-native-store-recorded-g07", { detail: {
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
      var exportedRecords = adapter.load();
      var blob = new Blob([adapter.exportJson(exportedRecords)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "apexvoidx-native-store.json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      recordNativeStoreOperation("export", "success", exportedRecords.length, 0);
    } catch (e) {
      recordNativeStoreOperation("export", "failure", 0, 0);
      out.textContent = "Export refused: " + e.message +
        "\nThe underlying store was not changed; recover from the preserved quarantine archive.";
    }
  });

  var recoveryExportId = null;
  var recoveryConfirmationId = null;
  var recoveryCandidateRecords = null;
  var preparedRecoveryRecords = null;
  var recoveryFileKind = null;
  var recoveryFileInput = document.getElementById("native-store-recovery-import");
  var recoveryNote = document.getElementById("native-store-recovery-note");
  var recoveryConfirmButton = document.getElementById("native-store-recovery-confirm");
  var recoveryRunButton = document.getElementById("native-store-recovery-run");
  var recoveryStartEmptyButton = document.getElementById("native-store-recovery-start-empty");
  var recoveryPickButton = document.getElementById("native-store-recovery-pick");
  var recoverySourceFileName = "";
  var recoverySourceExportedAt = null;
  var recoveryReviewPanel = document.getElementById("native-store-recovery-review");
  var recoveryPreview = document.getElementById("native-store-recovery-preview");
  var recoveryRecordsInput = document.getElementById("native-store-recovery-records");
  var recoveryAttestation = document.getElementById("native-store-recovery-attestation");
  var recoveryReviewed = document.getElementById("native-store-recovery-reviewed");
  var recoveryReviewNote = document.getElementById("native-store-recovery-review-note");
  var recoveryPrepareButton = document.getElementById("native-store-recovery-prepare");

  function recoveryStatus(message) {
    if (recoveryNote) recoveryNote.textContent = message;
  }
  function recoveryPreviewStatus(message) {
    if (recoveryPreview) recoveryPreview.textContent = message;
  }
  function updateRecoveryRunAvailability() {
    var prepared = !!(preparedRecoveryRecords && preparedRecoveryRecords.length > 0);
    if (recoveryRunButton)
      recoveryRunButton.disabled = !(recoveryConfirmationId && prepared);
    var selected = !!(recoveryFileInput && recoveryFileInput.files && recoveryFileInput.files[0]);
    var noUsableBackupSelected = !selected || recoveryFileKind === "no-usable-backup" ||
      (recoveryFileKind === "preservation-package" && !prepared);
    var storeNeedsRecovery = false;
    if (recoveryConfirmationId && noUsableBackupSelected && !prepared) {
      try { storeNeedsRecovery = adapter.recoveryRequired(); }
      catch (e) { storeNeedsRecovery = false; }
    }
    if (recoveryStartEmptyButton) {
      recoveryStartEmptyButton.hidden = !storeNeedsRecovery;
      recoveryStartEmptyButton.disabled = !storeNeedsRecovery || !recoveryConfirmationId;
    }
  }
  function invalidatePreparedRecovery() {
    preparedRecoveryRecords = null;
    updateRecoveryRunAvailability();
  }
  function showRecoveryReview(show, requireAttestation) {
    if (recoveryReviewPanel) recoveryReviewPanel.hidden = !show;
    if (recoveryAttestation) recoveryAttestation.hidden = !requireAttestation;
    if (recoveryPrepareButton) recoveryPrepareButton.hidden = !requireAttestation;
  }
  function handleRecoveryFile(text, fileName) {
    var parsed = JSON.parse(text);
    recoveryCandidateRecords = null;
    preparedRecoveryRecords = null;
    recoveryFileKind = null;
    recoverySourceFileName = fileName || "selected file";
    recoverySourceExportedAt = parsed && parsed.exportedAt || null;
    recoveryReviewed.checked = false;
    recoveryReviewNote.value = "";
    if (parsed && parsed.format === "apexvoidx-native-store-recovery-v1") {
      var inspected = adapter.inspectRecoveryPackage(parsed);
      if (inspected.count === 0)
        throw new Error("This preservation package contains 0 records. The original bytes remain in the package; choose Start empty only after confirming your recovery export.");
      recoveryFileKind = "preservation-package";
      recoveryCandidateRecords = inspected.records;
      recoveryRecordsInput.value = JSON.stringify(inspected.records, null, 2);
      recoverySourceExportedAt = inspected.exportedAt || recoverySourceExportedAt;
      if (inspected.invalidRecords.length) {
        showRecoveryReview(true, true);
        recoveryPreviewStatus(
          fileName + ": " + inspected.count + " record(s) preserved; " +
          inspected.verifiedCount + " currently pass the legacy v1 check; " +
          inspected.invalidRecords.length + " require manual review. Review and correct the JSON below, then attest to independent verification before v1 repair. The exported package retains the exact unmodified source bytes."
        );
        recoveryStatus("Preservation package accepted for review. No records were discarded. Prepare reviewed records before recovery.");
      } else {
        showRecoveryReview(true, false);
        preparedRecoveryRecords = adapter.importJson(JSON.stringify(inspected.records));
        recoveryPreviewStatus(
          fileName + ": " + inspected.count + " record(s). All pass the existing v1 check. The original raw value and quarantine archives remain in the package."
        );
        recoveryStatus("Preservation package accepted. Confirm your current recovery export, then restore all " + inspected.count + " preserved records.");
      }
    } else {
      var records = adapter.importJson(text);
      if (!records.length)
        throw new Error("This file contains 0 records. Empty-file restore is blocked; after confirming your current recovery export, use the separate Start empty action if you have no usable backup.");
      recoveryFileKind = "healthy-backup";
      recoveryCandidateRecords = records;
      recoveryRecordsInput.value = JSON.stringify(records, null, 2);
      preparedRecoveryRecords = records;
      showRecoveryReview(true, false);
      recoveryPreviewStatus(
        fileName + ": " + records.length + " record(s) pass the existing v1 validation." +
        (recoverySourceExportedAt ? " Exported: " + recoverySourceExportedAt + "." : "") +
        " This restore replaces the active store; records added after this backup may not be included."
      );
      recoveryStatus("Healthy backup accepted. " + records.length + " record(s) will be restored after you confirm the export and the record-count warning.");
    }
    updateRecoveryRunAvailability();
    recordNativeStoreOperation("package-validation", "success",
      recoveryCandidateRecords && recoveryCandidateRecords.length || 0, 0);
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
      recordNativeStoreOperation("raw-preservation-export", "success", 0, 0);
      recoveryExportId = packageData.id;
      recoveryConfirmationId = null;
      if (recoveryConfirmButton) recoveryConfirmButton.disabled = false;
      updateRecoveryRunAvailability();
      recoveryStatus("Recovery package download requested. Check that the file was saved, then separately confirm below. The download preserves the exact original value and all discovered quarantine archives.");
    } catch (e) {
      recordNativeStoreOperation("raw-preservation-export", "failure", 0, 0);
      recoveryExportId = null;
      recoveryConfirmationId = null;
      if (recoveryConfirmButton) recoveryConfirmButton.disabled = true;
      updateRecoveryRunAvailability();
      recoveryStatus("Recovery export failed: " + e.message + ". The original store was not intentionally changed.");
    }
  });
  if (recoveryConfirmButton) recoveryConfirmButton.addEventListener("click", function () {
    if (!recoveryExportId) {
      recoveryStatus("Download a recovery package before confirming.");
      return;
    }
    if (!window.confirm("Confirm only after you have saved apexvoidx-native-store-recovery.json somewhere outside this browser. It contains the exact original stored value and any quarantine archives. Continue?")) {
      recordNativeStoreOperation("recovery-confirm", "aborted", 0, 0);
      return;
    }
    try {
      var confirmed = adapter.confirmRecoveryExport(recoveryExportId);
      recordNativeStoreOperation("recovery-confirm", "success", 0, 0);
      recoveryConfirmationId = confirmed.id;
      updateRecoveryRunAvailability();
      var emptyAvailable = recoveryStartEmptyButton && !recoveryStartEmptyButton.hidden;
      recoveryStatus(emptyAvailable
        ? "Export confirmed for this exact snapshot. No usable backup is selected. You may choose a recovery file or explicitly Start empty (0 records)."
        : "Export confirmed for this exact snapshot. Review the selected file's record count and replacement warning before recovering. If the stored bytes change, export and confirm again.");
    } catch (e) {
      recordNativeStoreOperation("recovery-confirm", "failure", 0, 0);
      recoveryConfirmationId = null;
      updateRecoveryRunAvailability();
      recoveryStatus("Export confirmation refused: " + e.message);
    }
  });
  if (recoveryPickButton && recoveryFileInput)
    recoveryPickButton.addEventListener("click", function () { recoveryFileInput.click(); });
  if (recoveryFileInput) recoveryFileInput.addEventListener("change", function () {
    var selected = recoveryFileInput.files && recoveryFileInput.files[0];
    if (!selected) {
      recoveryCandidateRecords = null;
      preparedRecoveryRecords = null;
      recoveryFileKind = null;
      recoverySourceFileName = "";
      recoverySourceExportedAt = null;
      showRecoveryReview(false, false);
      updateRecoveryRunAvailability();
      return;
    }
    recoveryFileKind = null;
    invalidatePreparedRecovery();
    selected.text().then(function (json) {
      handleRecoveryFile(json, selected.name);
    }).catch(function (e) {
      recordNativeStoreOperation("package-validation", "failure", 0, 0);
      recoveryCandidateRecords = null;
      preparedRecoveryRecords = null;
      recoveryFileKind = "no-usable-backup";
      showRecoveryReview(false, false);
      updateRecoveryRunAvailability();
      recoveryStatus("Selected file was not accepted: " + e.message +
        ". No active data was changed. You may choose another backup or, only after confirming the recovery export, explicitly start empty.");
    });
  });
  if (recoveryRecordsInput) recoveryRecordsInput.addEventListener("input", invalidatePreparedRecovery);
  if (recoveryReviewed) recoveryReviewed.addEventListener("change", invalidatePreparedRecovery);
  if (recoveryReviewNote) recoveryReviewNote.addEventListener("input", invalidatePreparedRecovery);
  if (recoveryPrepareButton) recoveryPrepareButton.addEventListener("click", function () {
    try {
      if (recoveryFileKind !== "preservation-package")
        throw new Error("Only damaged records extracted from a preservation package need manual repair.");
      var edited = JSON.parse(recoveryRecordsInput.value);
      var prepared = adapter.prepareRecoveryRecords(edited, {
        ownerReviewed: recoveryReviewed.checked,
        reviewNote: recoveryReviewNote.value
      });
      preparedRecoveryRecords = prepared.records;
      recordNativeStoreOperation("restore-prepare", "success",
        prepared.count, prepared.repairedCount);
      recoveryPreviewStatus(
        "Prepared " + prepared.count + " record(s). " + prepared.repairedCount +
        " record(s) had the existing legacy v1 integrity tag recomputed after your explicit review. This is not cryptographic authentication."
      );
      recoveryStatus("Records prepared. Confirm the exported original copy before running recovery.");
      updateRecoveryRunAvailability();
    } catch (e) {
      recordNativeStoreOperation("restore-prepare", "failure", 0, 0);
      invalidatePreparedRecovery();
      recoveryStatus("Recovery preparation refused: " + e.message);
    }
  });
  if (recoveryRunButton) recoveryRunButton.addEventListener("click", function () {
    if (!preparedRecoveryRecords || !preparedRecoveryRecords.length || !recoveryConfirmationId) {
      recoveryStatus("Recovery requires a non-empty, validated record set and explicit confirmation that the original recovery package was saved.");
      return;
    }
    var restoredCount = preparedRecoveryRecords.length;
    var sourceName = recoverySourceFileName || "selected recovery file";
    var dateWarning = recoverySourceExportedAt
      ? " Its export timestamp is " + recoverySourceExportedAt + "."
      : "";
    var confirmMessage =
      "Restore " + restoredCount + " record(s) from " + sourceName + "?" + dateWarning +
      "\n\nThis replaces the entire active Native Store. Records added after this backup was created may not be in the selected file. Keep the recovery package you just exported; it preserves the current damaged bytes and quarantine archives. Continue?";
    if (!window.confirm(confirmMessage)) {
      recordNativeStoreOperation("restore-commit", "aborted", restoredCount, 0);
      return;
    }
    try {
      adapter.recover(preparedRecoveryRecords, { exportConfirmationId: recoveryConfirmationId });
      recordNativeStoreOperation("restore-commit", "success", restoredCount, restoredCount);
      recoveryExportId = null;
      recoveryConfirmationId = null;
      recoveryCandidateRecords = null;
      preparedRecoveryRecords = null;
      recoveryFileKind = null;
      recoverySourceFileName = "";
      recoverySourceExportedAt = null;
      if (recoveryConfirmButton) recoveryConfirmButton.disabled = true;
      recoveryRunButton.disabled = true;
      recoveryFileInput.value = "";
      showRecoveryReview(false, false);
      recoveryPreviewStatus("");
      recoveryStatus("Recovery completed: " + restoredCount + " reviewed record(s) restored. The exported original recovery package remains your external preservation copy.");
      render("Native Store recovered with " + restoredCount + " record(s).");
      updateRecoveryRunAvailability();
    } catch (e) {
      recordNativeStoreOperation("restore-commit", "failure", 0, 0);
      recoveryStatus("Recovery refused: " + e.message + ". The exported recovery package remains unchanged.");
    }
  });
  if (recoveryStartEmptyButton) recoveryStartEmptyButton.addEventListener("click", function () {
    if (!recoveryConfirmationId || preparedRecoveryRecords) {
      recoveryStatus("Start empty is available only after the recovery export is confirmed and no usable backup is selected.");
      return;
    }
    var confirmed = window.confirm(
      "Start the Native Store empty with 0 records?\n\nThis replaces the damaged active store with []. The existing records will not be restored. Continue only because you have downloaded and confirmed the recovery package outside this browser. Keep that file: it is the only complete preservation copy if no usable backup exists."
    );
    if (!confirmed) {
      recordNativeStoreOperation("start-empty", "aborted", 0, 0);
      return;
    }
    try {
      var result = adapter.startEmpty({
        exportConfirmationId: recoveryConfirmationId,
        ownerConfirmedEmpty: true
      });
      recordNativeStoreOperation("start-empty", "success", result.count, 0);
      recoveryExportId = null;
      recoveryConfirmationId = null;
      recoveryCandidateRecords = null;
      preparedRecoveryRecords = null;
      recoveryFileKind = null;
      recoverySourceFileName = "";
      recoverySourceExportedAt = null;
      if (recoveryConfirmButton) recoveryConfirmButton.disabled = true;
      recoveryRunButton.disabled = true;
      recoveryStartEmptyButton.hidden = true;
      recoveryStartEmptyButton.disabled = true;
      if (recoveryFileInput) recoveryFileInput.value = "";
      showRecoveryReview(false, false);
      recoveryPreviewStatus("");
      recoveryStatus("Native Store started empty with " + result.count + " records. Your confirmed recovery package remains the external copy of the damaged records.");
      render("Native Store started empty. Original data remains only in the confirmed recovery package and any quarantine archives.");
    } catch (e) {
      recordNativeStoreOperation("start-empty", "failure", 0, 0);
      recoveryStatus("Start empty refused: " + e.message + ". The exported recovery package remains unchanged.");
      updateRecoveryRunAvailability();
    }
  });
  render();
})();
