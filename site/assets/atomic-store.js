"use strict";
/* Atomic-ish multi-key localStorage writes + full store inventory.
   localStorage has no transactions: snapshot every key, write with
   read-back verification, roll the whole snapshot back on any
   failure. Rollback failure is reported, never hidden. */
(function (root) {
  var KNOWN_STORES = [
    "oddity-intelligence-signals-v1", "oddity-intelligence-vault-v1",
    "oddity-learning-v1", "apexvoidx.aci.v1",
    "apexvoidx-prediction-ledger-v1", "apexvoidx-prediction-resolutions-v1",
    "apexvoidx-unknowns-register-v1", "apexvoidx.native-store.v1",
    "apexvoidx-native-browsing-v2", "apexvoidx.odi.v1",
    "apexvoidx-pel-memory-v1", "apexvoidx-ime-memory-v1",
    "apexvoidx-acs-memory-v1", "apexvoidx-clr-ledger-v1",
    "apexvoidx-clr-pin-v1", "oddity-console-scanner-history-v1",
    "apexvoidx-prediction-ledger-v1.corrupt",
    "apexvoidx-prediction-resolutions-v1.corrupt",
    "apexvoidx-clr-ledger-v1-quarantine", "apexvoidx.aci.v1.corrupt-backup",
    "apexvoidx-native-browsing-v2-lease"
  ];
  function atomicWrite(storage, writes) {
    if (!storage || typeof storage.getItem !== "function" ||
        typeof storage.setItem !== "function")
      throw new Error("storage with getItem/setItem required");
    if (!Array.isArray(writes) || !writes.length)
      throw new Error("at least one write required");
    var seen = Object.create(null);
    writes.forEach(function (w) {
      if (!w || typeof w.key !== "string" || !w.key)
        throw new Error("every write needs a key");
      if (seen[w.key]) throw new Error("duplicate key in atomic write: " + w.key);
      seen[w.key] = 1;
      if (w.value !== null && typeof w.value !== "string")
        throw new Error("write value must be string or null (delete): " + w.key);
    });
    var snapshot = writes.map(function (w) {
      var raw;
      try { raw = storage.getItem(w.key); }
      catch (e) { throw new Error("atomic write aborted before any write: " +
        "snapshot read failed for " + w.key + " (" + e.message + ")"); }
      return { key: w.key, raw: raw == null ? null : String(raw) };
    });
    try {
      writes.forEach(function (w) {
        if (w.value === null) {
          if (typeof storage.removeItem === "function") storage.removeItem(w.key);
          else storage.setItem(w.key, "");
        } else storage.setItem(w.key, w.value);
        var back = storage.getItem(w.key);
        var expect = w.value === null ? null : w.value;
        if ((back == null ? null : String(back)) !== expect)
          throw new Error("read-back mismatch for " + w.key);
      });
    } catch (err) {
      var rollbackFailed = [];
      snapshot.forEach(function (s, i) {
        try {
          var cur = storage.getItem(s.key);
          var written = writes[i].value;
          if ((cur == null ? null : String(cur)) !== written &&
              (cur == null ? null : String(cur)) !== s.raw) {
            rollbackFailed.push(s.key + " (concurrent change preserved)"); return;
          }
          if (s.raw === null) {
            if (typeof storage.removeItem === "function") storage.removeItem(s.key);
          } else storage.setItem(s.key, s.raw);
          var back = storage.getItem(s.key);
          if ((back == null ? null : String(back)) !== s.raw)
            rollbackFailed.push(s.key);
        } catch (e) { rollbackFailed.push(s.key); }
      });
      throw new Error("atomic write failed (" + err.message + "); rolled back" +
        (rollbackFailed.length ? " EXCEPT rollback failed for " + rollbackFailed.join(", ")
          : " cleanly"));
    }
    return { ok: true, keys: writes.map(function (w) { return w.key; }) };
  }
  function collectStores(storage, keys) {
    keys = keys || KNOWN_STORES;
    var stores = {}, present = [], missing = [], corrupt = [];
    keys.forEach(function (k) {
      var raw = null;
      try { raw = storage.getItem(k); }
      catch (e) { present.push(k); corrupt.push(k + " (read error: " + e.message + ")");
        stores[k] = { __readError: e.message }; return; }
      if (raw == null || raw === "") { missing.push(k); return; }
      present.push(k);
      try { stores[k] = JSON.parse(raw); }
      catch (e) { corrupt.push(k); stores[k] = { __corruptRaw: String(raw) }; }
    });
    return { stores: stores, present: present, missing: missing, corrupt: corrupt,
      coverage: present.length + "/" + keys.length };
  }
  var api = { VERSION: "atomic-store-v1-2026-12-27", KNOWN_STORES: KNOWN_STORES.slice(),
    atomicWrite: atomicWrite, collectStores: collectStores };
  root.ApexAtomicStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
