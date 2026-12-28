"use strict";
/* AVX-ASC-01 stewardship panel: backup + tested restore over ALL
   known local stores (coverage reported, missing/corrupt named),
   downloadable backup file, and import-restore from file.
   Honesty rules: creating a backup in this page persists NOTHING —
   it exists outside the browser only once the owner downloads the
   file and keeps it, and this page cannot confirm the save.
   Import only previews; live stores are overwritten solely after
   the owner's explicit confirmation, via CAS-guarded restore
   (stewardship.js restoreBackupToStorage / atomic-store
   compareAndSwapAll against the exact pre-restore snapshot bytes),
   with a rollback snapshot offered for download (in memory until
   then). If another tab changes a restored store after the
   snapshot, the restore is refused with nothing overwritten — never
   a silent clobber — and the owner may re-confirm against the fresh
   state. Partial/concurrent outcomes are reported as such.
   Recorded-absent stores (A15, e.g. in a rollback snapshot) are
   DELETED by a restore; the preview and confirmation name them
   explicitly, never presenting the file as a plain overwrite.
   Stores neither in the backup nor recorded absent stay as-is. */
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
       when absent locally; falls back to the static inventory.
       The predicate additionally covers backup-only
       quarantine/corrupt keys a static list cannot enumerate —
       timestamped learning-quarantine keys created in another
       browser above all, plus dotted native-store/ACI .corrupt
       slots — via atomic-store's anchored isKnownStoreName and
       stewardship's anchored isQuarantineKey. Unknown/traversal
       names match neither and stay refused. */
    function allowedStoreNames() {
      var a = window.ApexAtomicStore;
      return typeof a.backupAllowlist === "function"
        ? a.backupAllowlist() : a.KNOWN_STORES;
    }
    function allowedStoreNamePredicate(name) {
      var a = window.ApexAtomicStore;
      var s = window.ApexStewardship;
      return (a && typeof a.isKnownStoreName === "function" &&
          a.isKnownStoreName(name) === true) ||
        (s && typeof s.isQuarantineKey === "function" &&
          s.isQuarantineKey(name) === true);
    }
    function restoreOpts(extra) {
      var opts = { allowedStoreNames: allowedStoreNames(),
        allowedStoreNamePredicate: allowedStoreNamePredicate };
      Object.keys(extra || {}).forEach(function (k) { opts[k] = extra[k]; });
      return opts;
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

    function absentNote(summary) {
      var absent = (summary && summary.absentStores) || [];
      return absent.length
        ? " Recorded absent — restoring DELETES these live stores if " +
          "present: " + absent.join(", ") +
          ". Stores neither in this backup nor recorded absent would " +
          "be left as-is."
        : " Stores not in this backup would be left as-is, not deleted.";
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
            restoreOpts());
          pendingContent = content; pendingSummary = summary;
          if (confirmBtn) confirmBtn.disabled = false;
          out.textContent = "Backup file internally consistent (preview only — live stores NOT changed): " +
            "created " + summary.createdAt + ", " + summary.totalRecords +
            " records in " + (summary.stores.length
              ? summary.stores.map(function (s) {
                  return s.name + " (" + s.count + (s.corruptRaw ? ", corrupt raw bytes" : "") + ")"; }).join(", ")
              : "no present stores") +
            ". Authenticity caveat: " + summary.authenticity +
            (summary.warnings && summary.warnings.length
              ? " Warnings: " + summary.warnings.join("; ") + "." : " No shape/date warnings.") +
            absentNote(summary) +
            " To apply this backup to the listed live stores, press the owner-confirm button; " +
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
        " records)?" + absentNote(pendingSummary) +
        " Authenticity caveat: " +
        pendingSummary.authenticity +
        (pendingSummary.warnings && pendingSummary.warnings.length
          ? " Warnings: " + pendingSummary.warnings.join("; ") + "." : "") +
        " A rollback snapshot of current live stores will be captured before " +
        "the overwrite and held in memory for download; it is lost on reload " +
        "unless downloaded and kept. The overwrite is CAS-guarded against " +
        "that snapshot: if another tab changes a listed store first, the " +
        "restore is refused with nothing overwritten rather than clobbering " +
        "the other tab. If a concurrent write lands mid-restore, the result " +
        "is reported as partial/uncertain — the rollback download is your way back.");
      if (!ok) {
        out.textContent = "Restore cancelled by owner; live stores unchanged. " +
          "The backup preview is still loaded if you change your mind.";
        return;
      }
      var result = null;
      try {
        if (unavailable()) { sayUnavailable(); return; }
        result = window.ApexStewardship.restoreBackupToStorage(
          window.localStorage, pendingContent,
          restoreOpts({ ownerApproved: true }));
        /* Keep the rollback downloadable in EVERY outcome: partial
           and uncertain restores need the way back most. */
        if (result.rollbackFile) {
          rollbackFile = result.rollbackFile;
          if (rollbackBtn) rollbackBtn.disabled = false;
        }
        var rollbackNote = result.rollbackFile
          ? " Rollback snapshot (" + result.rollbackFile.filename + ") is in memory ONLY — " +
            "download it now to keep a way back; it is lost on reload."
          : " No rollback snapshot was captured for this restore" +
            (rollbackFile
              ? " (an earlier rollback snapshot, " + rollbackFile.filename +
                ", remains downloadable)."
              : ".");
        var overwrittenNames = result.writes
          .filter(function (w) { return w.value !== null; })
          .map(function (w) { return w.key; });
        var deletedNames = result.writes
          .filter(function (w) { return w.value === null; })
          .map(function (w) { return w.key; });
        if (result.status === "restored" || result.status === "own-landed") {
          clearPending();
          out.textContent = "Restore complete:" +
            (overwrittenNames.length
              ? " overwrote " + overwrittenNames.join(", ") : "") +
            (deletedNames.length
              ? (overwrittenNames.length ? "; " : " ") +
                "removed recorded-absent " + deletedNames.join(", ")
              : "") +
            " from backup created " + result.backupCreatedAt +
            ". Stores neither in the backup nor recorded absent were " +
            "left as-is." +
            (result.status === "own-landed"
              ? " Another tab wrote during the restore, but verification " +
                "shows every restored store holds the backup state."
              : "") +
            rollbackNote +
            " Reload the page to see restored data in other panels. Rating remains 3.8/5.";
        } else if (result.status === "conflict-refused") {
          /* Nothing overwritten; keep the preview loaded so the owner
             can re-confirm against the fresh live state (a new
             snapshot + rollback are captured on that attempt). */
          out.textContent = "Restore NOT applied: another tab changed " +
            (result.conflictKeys.length ? result.conflictKeys.join(", ")
              : "a listed store") +
            " after the pre-restore snapshot, so the CAS-guarded restore " +
            "was refused — nothing was overwritten and the other tab's " +
            "data was preserved." + rollbackNote +
            " The backup preview is still loaded: press the owner-confirm " +
            "button again to retry against the current live stores " +
            "(fresh snapshot, fresh rollback, confirmation asked again), " +
            "or re-choose the file to re-preview. Rating remains 3.8/5.";
        } else if (result.status === "partial") {
          clearPending();
          out.textContent = "Restore PARTIALLY applied — do not retry blindly: " +
            (result.landedKeys.length
              ? result.landedKeys.join(", ") + " now hold backup state; "
              : "no store was changed by the restore; ") +
            (result.notLandedKeys.length
              ? result.notLandedKeys.join(", ") +
                " do not (a concurrent write there was preserved, not overwritten); "
              : "") +
            (result.verifyReadErrorKeys.length
              ? result.verifyReadErrorKeys.join(", ") +
                " could not be read back, so whether the backup state landed " +
                "there is unknown; "
              : "") +
            "verify live state before any further restore." +
            rollbackNote + " Rating remains 3.8/5.";
        } else if (result.status === "uncertain") {
          clearPending();
          out.textContent = "Restore outcome UNCERTAIN: verification could " +
            "not read " + result.verifyReadErrorKeys.join(", ") +
            ", so whether the backup data landed there is unknown — " +
            "verify live state before retrying." + rollbackNote +
            " Rating remains 3.8/5.";
        } else { // failed: nothing landed; preview stays for a retry
          out.textContent = "Restore failed (" +
            (result.casReason || "write-failed") +
            "): no restored store holds the backup state and nothing was " +
            "overwritten." + rollbackNote +
            " The backup preview is still loaded if you want to retry. " +
            "Rating remains 3.8/5.";
        }
      } catch (e) {
        /* restoreBackupToStorage throws only on pre-write refusals
           (unapproved, corrupt/tampered/secret backup, unknown store
           incl. recorded-absent, unrestorable rollback, unreadable
           live store, delete-unsupported, CAS unavailable): live
           stores are unchanged by this attempt. */
        out.textContent = "Restore refused before overwrite: " + e.message +
          " Live stores unchanged by this attempt." +
          (rollbackFile
            ? " An earlier rollback snapshot (" + rollbackFile.filename +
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
