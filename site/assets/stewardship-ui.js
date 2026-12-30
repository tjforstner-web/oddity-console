"use strict";
/* AVX-ASC-01 stewardship panel: runs a real backup + tested-restore
   over local native-store/unknowns records. Read-only toward live
   state; restore itself requires a local owner assertion (not authenticated) and is not done here. */
(function () {
  function run() {
    var out = document.getElementById("stewardship-output");
    var btn = document.getElementById("stewardship-check");
    if (!out || !window.ApexStewardship) return;
    function render() {
      try {
        var stores = {};
        ["apexvoidx.native-store.v1", "apexvoidx-unknowns-register-v1"].forEach(function (k) {
          var raw = null;
          try { raw = window.localStorage.getItem(k); } catch (e) { raw = null; }
          if (raw) { try { stores[k] = JSON.parse(raw); } catch (e) { stores[k] = raw; } }
        });
        if (!Object.keys(stores).length) {
          out.textContent = "Stewardship check (AVX-ASC-01): no local native-store or " +
            "unknowns records found — nothing backed up, no restore test claimed. " +
            "Store an investigation first. Rating remains 3.8/5.";
          return;
        }
        var backup = window.ApexStewardship.createBackup(stores);
        var tested = window.ApexStewardship.testRestore(backup);
        out.textContent =
          "Stewardship check (AVX-ASC-01): backup created and restore TESTED in sandbox — " +
          (tested.ok ? "passed" : "FAILED: " + tested.problems.join("; ")) +
          ". Stores: " + tested.restoredStores + ", records: " + tested.totalRecords +
          ". Live state untouched; actual restore requires a local owner assertion (not authenticated). " +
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
