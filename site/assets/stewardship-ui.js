"use strict";
/* AVX-ASC-01 stewardship panel: backup + tested restore over ALL
   known local stores (coverage reported, missing/corrupt named).
   Read-only toward live state; actual restore requires owner
   approval and is not done here. */
(function () {
  function run() {
    var out = document.getElementById("stewardship-output");
    var btn = document.getElementById("stewardship-check");
    if (!out || !window.ApexStewardship) return;
    function render() {
      try {
        if (!window.ApexAtomicStore) {
          out.textContent = "Stewardship check unavailable: atomic-store module " +
            "failed to load — no backup or coverage claimed. Rating remains 3.8/5.";
          return;
        }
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
          ". Live state untouched; actual restore requires owner approval. " +
          "Protected scopes (deploy/publish/spend/credentials) can never be delegated. " +
          "Hashes are tamper-evidence, not cryptography. Rating remains 3.8/5.";
      } catch (e) {
        out.textContent = "Stewardship check failed: " + e.message;
      }
    }
    if (btn) btn.addEventListener("click", render);
    render();
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", run);
  else run();
})();
