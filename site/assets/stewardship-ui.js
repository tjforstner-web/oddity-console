"use strict";
/* AVX-ASC-01 stewardship panel: backup + tested restore over ALL
   known local stores (coverage reported, missing/corrupt named),
   downloadable backup file, and import-restore from file.
   Honesty rules: creating a backup in this page persists NOTHING —
   it exists outside the browser only once the owner downloads the
   file and keeps it, and this page cannot confirm the save.
   Import only previews; live stores are overwritten solely after
   the owner's explicit confirmation, via atomicWrite, with a
   rollback snapshot offered for download (in memory until then). */
(function () {
  function run() {
    var out = document.getElementById("stewardship-output");
    var btn = document.getElementById("stewardship-check");
    var dlBtn = document.getElementById("stewardship-download");
    var fileInput = document.getElementById("stewardship-import-file");
    var confirmBtn = document.getElementById("stewardship-restore-confirm");
    var rollbackBtn = document.getElementById("stewardship-rollback-download");
    if (!out || !window.ApexStewardship) return;
    var pendingContent = null;   // verified import awaiting owner confirmation
    var pendingSummary = null;
    var rollbackFile = null;     // in memory only until downloaded

    function unavailable() {
      return !window.ApexAtomicStore;
    }
    /* Restore allowlist incl. numbered CE quarantine keys
       (.corrupt.2-.100) that a backup may legitimately contain even
       when absent locally; falls back to the static inventory. */
    function allowedStoreNames() {
      var a = window.ApexAtomicStore;
      return typeof a.backupAllowlist === "function"
        ? a.backupAllowlist() : a.KNOWN_STORES;
    }
    function sayUnavailable() {
      out.textContent = "Stewardship unavailable: atomic-store module " +
        "failed to load — no backup, download, restore or coverage claimed. " +
        "Rating remains 3.8/5.";
    }
    function download(file) {
      var blob = new Blob([file.content], { type: file.mimeType });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = file.filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }

    function render() {
      try {
        if (unavailable()) { sayUnavailable(); return; }
        var collected = window.ApexAtomicStore.collectStores(window.localStorage);
        if (!collected.present.length) {
          out.textContent = "Stewardship check (AVX-ASC-01): no known local stores " +
            "found (" + collected.coverage + ") — nothing backed up, no restore " +
            "test claimed. Rating remains 3.8/5.";
          return;
        }
        var backup = window.ApexStewardship.createBackup(collected.stores);
        var tested = window.ApexStewardship.testRestore(backup);
        out.textContent =
          "Stewardship check (AVX-ASC-01): in-memory backup snapshot created, restore TESTED in sandbox, then discarded (not persisted/downloaded) — " +
          (tested.ok ? "passed" : "FAILED: " + tested.problems.join("; ")) +
          ". Coverage " + collected.coverage + " known stores; present: " +
          collected.present.join(", ") + ". Missing: " +
          (collected.missing.length ? collected.missing.join(", ") : "none") +
          ". Corrupt (backed up raw, named): " +
          (collected.corrupt.length ? collected.corrupt.join(", ") : "none") +
          ". Records: " + tested.totalRecords +
          ". Live state untouched; use \"Download backup file\" to persist a backup — " +
          "until the file is downloaded and kept, nothing is backed up outside this page. " +
          "Protected scopes (deploy/publish/spend/credentials) can never be delegated. " +
          "Hashes are tamper-evidence, not cryptography. Rating remains 3.8/5.";
      } catch (e) {
        out.textContent = "Stewardship check failed: " + e.message;
      }
    }

    function onDownload() {
      try {
        if (unavailable()) { sayUnavailable(); return; }
        var collected = window.ApexAtomicStore.collectStores(window.localStorage);
        if (!collected.present.length) {
          out.textContent = "No backup file created: no known local stores found (" +
            collected.coverage + ") — nothing to back up, nothing persisted.";
          return;
        }
        // Secret-like fields refuse here; no file is produced.
        var file = window.ApexStewardship.exportBackupFile(collected.stores);
        download(file);
        out.textContent = "Backup download started: " + file.filename + " (" +
          file.totalRecords + " records; stores: " + file.storeNames.join(", ") +
          "; coverage " + collected.coverage + "). The backup is persisted ONLY " +
          "once that file is saved on your device and kept — this page cannot " +
          "confirm the save. Rating remains 3.8/5.";
      } catch (e) {
        out.textContent = "Backup file refused, nothing downloaded or persisted: " + e.message;
      }
    }

    function clearPending() {
      pendingContent = null; pendingSummary = null;
      if (confirmBtn) confirmBtn.disabled = true;
    }
    function onFileChosen() {
      clearPending();
      var file = fileInput && fileInput.files && fileInput.files[0];
      if (!file) return;
      if (file.size > window.ApexStewardship.MAX_BACKUP_FILE_CHARS) {
        out.textContent = "Import refused, live stores unchanged: file exceeds " +
          window.ApexStewardship.MAX_BACKUP_FILE_CHARS + " character limit.";
        fileInput.value = "";
        return;
      }
      var done = function (content) {
        try {
          if (unavailable()) { sayUnavailable(); return; }
          var summary = window.ApexStewardship.inspectBackupFile(content,
            { allowedStoreNames: allowedStoreNames() });
          pendingContent = content; pendingSummary = summary;
          if (confirmBtn) confirmBtn.disabled = false;
          out.textContent = "Backup file internally consistent (preview only — live stores NOT changed): " +
            "created " + summary.createdAt + ", " + summary.totalRecords +
            " records in " + summary.stores.map(function (s) {
              return s.name + " (" + s.count + (s.corruptRaw ? ", corrupt raw bytes" : "") + ")"; }).join(", ") +
            ". Authenticity caveat: " + summary.authenticity +
            (summary.warnings && summary.warnings.length
              ? " Warnings: " + summary.warnings.join("; ") + "." : " No shape/date warnings.") +
            " Stores not in this backup would be left as-is, not deleted. " +
            "To overwrite the listed live stores, press the owner-confirm button; " +
            "a rollback snapshot of current live stores will be captured before " +
            "the overwrite and offered for download (in memory only until downloaded).";
        } catch (e) {
          clearPending();
          out.textContent = "Import refused, live stores unchanged: " + e.message;
        } finally {
          if (fileInput) fileInput.value = ""; // allow re-choosing same file
        }
      };
      if (typeof file.text === "function") {
        file.text().then(done, function (e) {
          out.textContent = "Import refused, live stores unchanged: could not read file (" +
            e.message + ")";
          if (fileInput) fileInput.value = "";
        });
      } else {
        var reader = new FileReader();
        reader.onload = function () { done(String(reader.result || "")); };
        reader.onerror = function () {
          out.textContent = "Import refused, live stores unchanged: could not read file.";
          if (fileInput) fileInput.value = "";
        };
        reader.readAsText(file);
      }
    }

    function onConfirmRestore() {
      if (!pendingContent || !pendingSummary) return;
      // Explicit owner confirmation before any overwrite.
      var ok = window.confirm(
        "Owner confirmation: overwrite the listed live stores with the backup " +
        "created " + pendingSummary.createdAt + " (" + pendingSummary.totalRecords +
        " records)? Stores not in the backup stay as-is. Authenticity caveat: " +
        pendingSummary.authenticity +
        (pendingSummary.warnings && pendingSummary.warnings.length
          ? " Warnings: " + pendingSummary.warnings.join("; ") + "." : "") +
        " A rollback snapshot of current live stores will be captured before " +
        "the overwrite and held in memory for download; it is lost on reload " +
        "unless downloaded and kept. If the write fails partway, some stores " +
        "may already be overwritten — the rollback download is your way back.");
      if (!ok) {
        out.textContent = "Restore cancelled by owner; live stores unchanged. " +
          "The backup preview is still loaded if you change your mind.";
        return;
      }
      var result = null, capturedRollback = false;
      try {
        if (unavailable()) { sayUnavailable(); return; }
        var current = window.ApexAtomicStore.collectStores(window.localStorage);
        result = window.ApexStewardship.restoreBackupFile(pendingContent,
          current.stores, { ownerApproved: true,
            allowedStoreNames: allowedStoreNames() });
        /* Capture + enable the rollback download BEFORE the write, so a
           failed or partial overwrite still leaves a way back. */
        rollbackFile = result.rollbackFile;
        capturedRollback = !!rollbackFile;
        if (rollbackBtn) rollbackBtn.disabled = !rollbackFile;
        window.ApexAtomicStore.atomicWrite(window.localStorage, result.writes);
        var restoredNames = result.writes.map(function (w) { return w.key; }).join(", ");
        clearPending();
        out.textContent = "Restore complete: overwrote " + restoredNames +
          " from backup created " + result.backupCreatedAt +
          ". Stores not in the backup were left as-is. " +
          (rollbackFile
            ? "Rollback snapshot (" + rollbackFile.filename + ") is in memory ONLY — " +
              "download it now to keep a way back; it is lost on reload."
            : "No prior live stores existed, so no rollback snapshot.") +
          " Reload the page to see restored data in other panels. Rating remains 3.8/5.";
      } catch (e) {
        /* Even on failure, keep any captured rollback downloadable: the
           overwrite may have partially completed before failing. */
        if (result && result.rollbackFile) {
          rollbackFile = result.rollbackFile;
          capturedRollback = true;
          if (rollbackBtn) rollbackBtn.disabled = false;
        }
        out.textContent = "Restore failed: " + e.message +
          " The overwrite may have partially completed (some stores may " +
          "already hold backup data) and automatic rollback may not have " +
          "restored everything — verify live state before retrying." +
          (capturedRollback
            ? " The rollback snapshot (" + rollbackFile.filename + ") is " +
              "captured in memory: download it now to restore the " +
              "pre-overwrite state; it is lost on reload."
            : rollbackFile
              ? " No rollback snapshot was captured for this attempt; an " +
                "earlier rollback snapshot (" + rollbackFile.filename +
                ") remains downloadable."
              : " No rollback snapshot was captured.");
      }
    }

    function onRollbackDownload() {
      if (!rollbackFile) return;
      try {
        download(rollbackFile);
        out.textContent = "Rollback snapshot download started: " + rollbackFile.filename +
          ". It is persisted only once saved on your device and kept; " +
          "this page cannot confirm the save. Restore it later via the same " +
          "import control. Rating remains 3.8/5.";
      } catch (e) {
        out.textContent = "Rollback download failed: " + e.message +
          " The snapshot remains in memory only.";
      }
    }

    if (btn) btn.addEventListener("click", render);
    if (dlBtn) dlBtn.addEventListener("click", onDownload);
    if (fileInput) fileInput.addEventListener("change", onFileChosen);
    if (confirmBtn) confirmBtn.addEventListener("click", onConfirmRestore);
    if (rollbackBtn) rollbackBtn.addEventListener("click", onRollbackDownload);
    render();
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", run);
  else run();
})();
