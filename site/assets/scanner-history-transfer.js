/* ApexVoidX Scanner history transfer.
   Shared by the homepage Scanner and Intelligence recovery workspace.
   Only the known Scanner history key is read. Imports are merge-only:
   divergent copies of an existing ID are refused, never silently replaced. */
(function (root) {
  "use strict";
  var KEY = "oddity-console-scanner-history-v1";
  var LIMIT = 100;
  var MAX_IMPORT = 1000;
  var MAX_BYTES = 5 * 1024 * 1024;

  function isObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }
  function validEntry(entry) {
    return isObject(entry) &&
      typeof entry.id === "string" && entry.id.length > 0 && entry.id.length <= 100 &&
      typeof entry.scannedAt === "string" && !Number.isNaN(Date.parse(entry.scannedAt)) &&
      ["x_high_profile", "x_trending_phrase", "copycat_check", "log_lookup", "claim_check"].indexOf(entry.mode) >= 0 &&
      typeof entry.query === "string" && entry.query.length <= 240 &&
      typeof entry.summary === "string" && entry.summary.length <= 500 &&
      Number.isInteger(entry.resultCount) && entry.resultCount >= 0 && entry.resultCount <= 1000;
  }
  function normalizeEntry(entry) {
    if (!validEntry(entry)) throw new Error("Scanner history contains an invalid record.");
    return {
      id: entry.id,
      scannedAt: new Date(entry.scannedAt).toISOString(),
      mode: entry.mode,
      query: entry.query.slice(0, 240),
      summary: entry.summary.slice(0, 500),
      resultCount: entry.resultCount
    };
  }
  function validateState(payload) {
    if (!isObject(payload) || payload.schemaVersion !== 1 ||
        !Array.isArray(payload.history) || payload.history.length > MAX_IMPORT ||
        !payload.history.every(validEntry))
      throw new Error("Expected a Scanner history backup with schemaVersion 1 and at most 1000 valid records.");
    var ids = new Set();
    payload.history.forEach(function (entry) {
      if (ids.has(entry.id)) throw new Error("Scanner history backup contains duplicate ID: " + entry.id);
      ids.add(entry.id);
    });
    return payload.history.map(normalizeEntry);
  }
  function read(storage) {
    var raw = storage.getItem(KEY);
    if (raw === null || raw === undefined || raw === "") return [];
    var parsed;
    try { parsed = JSON.parse(raw); }
    catch (error) { throw new Error("Stored Scanner history is unreadable; existing bytes were not changed."); }
    if (!Array.isArray(parsed) || !parsed.every(validEntry))
      throw new Error("Stored Scanner history is invalid; existing bytes were not changed.");
    var seen = new Set();
    return parsed.map(function (entry) {
      if (seen.has(entry.id)) throw new Error("Stored Scanner history contains duplicate IDs; existing bytes were not changed.");
      seen.add(entry.id);
      return normalizeEntry(entry);
    });
  }
  function exportState(storage) {
    var history = read(storage);
    return { schemaVersion: 1, history: history };
  }
  function merge(existing, payload) {
    if (!Array.isArray(existing) || !existing.every(validEntry))
      throw new Error("Current Scanner history is invalid; import refused.");
    var incoming = validateState(payload);
    var merged = existing.map(normalizeEntry);
    var byId = new Map(merged.map(function (entry) { return [entry.id, entry]; }));
    var added = 0, duplicates = 0;
    incoming.forEach(function (entry) {
      var prior = byId.get(entry.id);
      if (prior) {
        if (JSON.stringify(prior) !== JSON.stringify(entry))
          throw new Error("Scanner history ID conflict: " + entry.id + ". Existing record was preserved.");
        duplicates++;
        return;
      }
      merged.push(entry);
      byId.set(entry.id, entry);
      added++;
    });
    if (merged.length > LIMIT)
      throw new Error("Merged Scanner history would exceed the " + LIMIT + "-record retention limit; no records were changed.");
    merged.sort(function (a, b) {
      return Date.parse(b.scannedAt) - Date.parse(a.scannedAt);
    });
    return { history: merged, added: added, duplicates: duplicates };
  }
  function importState(storage, payload) {
    if (root && root.document) {
      var election = root.ApexVoidXWriterElectionInstance;
      if (!election || typeof election.assertCanMutate !== "function")
        throw new Error("Shared Design A writer election is unavailable; Scanner history imports are disabled.");
      election.assertCanMutate();
    }
    var current = read(storage);
    var result = merge(current, payload);
    var serialized = JSON.stringify(result.history);
    storage.setItem(KEY, serialized);
    if (storage.getItem(KEY) !== serialized)
      throw new Error("Scanner history did not verify after import.");
    return { ok: true, added: result.added, duplicates: result.duplicates,
      total: result.history.length };
  }

  var api = { KEY: KEY, LIMIT: LIMIT, MAX_BYTES: MAX_BYTES,
    validEntry: validEntry, normalizeEntry: normalizeEntry,
    validateState: validateState, exportState: exportState,
    merge: merge, importState: importState };
  root.ApexVoidXScannerHistoryTransfer = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
