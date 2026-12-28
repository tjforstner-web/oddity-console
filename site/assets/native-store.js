"use strict";
/* AVX-EXEC-01 first offline-native milestone.
   Store → restart (serialize/reload) → retrieve → provenance →
   investigation → outcome, entirely local, AI optional/absent.
   Append-only history; outcomes never rewrite the original record. */
(function (root) {
  var VERSION = "native-store-v1-2026-12-26";
  var KEY = "apexvoidx.native-store.v1";
  function text(v) { return String(v == null ? "" : v).trim(); }
  function slug(s) { return text(s).toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "").slice(0, 64) || "record"; }
  function hash(s) { // FNV-1a integrity tag (not cryptographic; labelled as such)
    var h = 0x811c9dc5; s = String(s);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ("0000000" + h.toString(16)).slice(-8);
  }
  function canonical(r) {
    return [r.id, r.title, r.claim, r.createdAt, r.origin, r.provenance.source,
      r.provenance.locator, r.provenance.capturedAt].join("|");
  }
  function createRecord(input, opts) {
    input = input || {}; opts = opts || {};
    var title = text(input.title), claim = text(input.claim);
    if (title.length < 4) throw new Error("title must be substantive");
    if (claim.length < 12) throw new Error("claim must be substantive");
    var createdAt = opts.now || new Date().toISOString();
    if (isNaN(Date.parse(createdAt))) throw new Error("createdAt must parse");
    var provenance = {
      source: text(input.source) || "owner-entry",
      locator: text(input.locator) || "local",
      capturedAt: text(input.capturedAt) || createdAt,
      evidenceRefs: Array.isArray(input.evidenceRefs) ? input.evidenceRefs.map(text).filter(Boolean) : []
    };
    var record = { id: slug(title) + "-" + hash(title + claim + createdAt),
      title: title, claim: claim, createdAt: createdAt,
      origin: "native-core", aiUsed: false, provenance: provenance,
      investigation: { status: "open", steps: [] }, outcome: null,
      history: [{ at: createdAt, event: "stored", note: "offline-native store" }] };
    record.integrity = hash(canonical(record));
    return record;
  }
  function verifyRecord(r) {
    return !!r && r.origin === "native-core" && r.aiUsed === false &&
      r.integrity === hash(canonical(r));
  }
  function addInvestigationStep(record, step, opts) {
    if (!verifyRecord(record)) throw new Error("record integrity check failed");
    step = text(step); if (step.length < 8) throw new Error("investigation step must be substantive");
    var at = (opts && opts.now) || new Date().toISOString();
    var next = JSON.parse(JSON.stringify(record));
    next.investigation.status = "investigating";
    next.investigation.steps.push({ at: at, step: step });
    next.history.push({ at: at, event: "investigation-step", note: step });
    return next;
  }
  function recordOutcome(record, outcome, opts) {
    if (!verifyRecord(record)) throw new Error("record integrity check failed");
    outcome = outcome || {};
    var result = text(outcome.result), evidence = text(outcome.evidence);
    if (["supported", "contradicted", "unresolved"].indexOf(result) < 0)
      throw new Error("outcome result must be supported, contradicted or unresolved");
    if (evidence.length < 12) throw new Error("outcome requires substantive evidence");
    var at = (opts && opts.now) || new Date().toISOString();
    if (Date.parse(at) < Date.parse(record.createdAt)) throw new Error("outcome cannot predate record");
    var next = JSON.parse(JSON.stringify(record));
    next.outcome = { result: result, evidence: evidence, recordedAt: at,
      executedCheck: outcome.executedCheck === true };
    next.investigation.status = "closed";
    next.history.push({ at: at, event: "outcome", note: result });
    return next;
  }
  function retrieve(records, query) {
    var q = text(query).toLowerCase();
    return (records || []).filter(function (r) {
      return verifyRecord(r) && (!q || (r.title + " " + r.claim).toLowerCase().indexOf(q) >= 0);
    });
  }
  function storageAdapter(storage) {
    var QUARANTINE_KEY = KEY + ".quarantine.v1";
    var LOCK_KEY = KEY + ".quarantine-lock.v1";

    function fail(message, cause) {
      var error = new Error(message);
      if (cause) error.cause = cause;
      return error;
    }
    function locked() {
      var marker;
      try { marker = storage.getItem(LOCK_KEY); }
      catch (e) { throw fail("native store storage is unreadable; writes are blocked", e); }
      if (marker) {
        var detail = {};
        try { detail = JSON.parse(marker) || {}; } catch (ignore) {}
        throw fail("native store is quarantined (" + (detail.reason || "recovery required") +
          "); writes are blocked until explicit recovery");
      }
    }
    function quarantine(raw, reason) {
      var archiveKey = QUARANTINE_KEY, suffix = 0;
      try {
        while (storage.getItem(archiveKey) !== null) {
          suffix++;
          archiveKey = QUARANTINE_KEY + "." + suffix;
        }
        storage.setItem(archiveKey, JSON.stringify({
          version: 1, quarantinedAt: new Date().toISOString(),
          reason: reason, raw: raw
        }));
        storage.setItem(LOCK_KEY, JSON.stringify({
          quarantineKey: archiveKey, reason: reason,
          quarantinedAt: new Date().toISOString()
        }));
      } catch (e) {
        // The original KEY has not been modified. A later save must re-read it
        // and will fail validation again rather than replacing it.
        throw fail("native store corruption detected; original bytes remain in place, " +
          "but quarantine could not be written and all writes are blocked", e);
      }
      throw fail("native store corruption detected; original bytes quarantined at " +
        archiveKey + "; writes are blocked until explicit recovery");
    }
    function inspectStored() {
      locked();
      var raw;
      try { raw = storage.getItem(KEY); }
      catch (e) { throw fail("native store read failed; refusing to overwrite existing data", e); }
      if (raw === null || raw === undefined) return [];
      var parsed;
      try { parsed = JSON.parse(raw); }
      catch (e) { quarantine(raw, "stored JSON is unreadable"); }
      if (!Array.isArray(parsed)) quarantine(raw, "stored value is not a record array");
      var invalidIndex = parsed.findIndex(function (r) { return !verifyRecord(r); });
      if (invalidIndex >= 0) quarantine(raw, "record " + invalidIndex + " failed integrity verification");
      return parsed;
    }
    function validateRecords(records, label) {
      if (!Array.isArray(records)) throw fail(label + " must be an array");
      records.forEach(function (r, i) {
        if (!verifyRecord(r))
          throw fail(label + " contains a record failing integrity at index " + i +
            " (" + (r && r.id || "unknown") + ")");
      });
    }
    return {
      load: function () {
        return inspectStored();
      },
      save: function (records) {
        // Never use a caller-supplied subset to overwrite bytes that have not
        // first been read and verified from the authoritative store.
        inspectStored();
        validateRecords(records, "records to save");
        var serialized = JSON.stringify(records);
        try { storage.setItem(KEY, serialized); }
        catch (e) { throw fail("native store write failed; existing data was not intentionally replaced", e); }
        return records;
      },
      recover: function (records) {
        var marker;
        try { marker = storage.getItem(LOCK_KEY); }
        catch (e) { throw fail("native store recovery state is unreadable", e); }
        if (!marker) throw fail("native store has no active quarantine to recover");
        validateRecords(records, "recovery records");
        var serialized = JSON.stringify(records);
        // Keep the quarantined original bytes as an archive. Recovery writes
        // a verified replacement first; the lock is cleared only afterwards.
        try {
          storage.setItem(KEY, serialized);
          if (storage.getItem(KEY) !== serialized)
            throw new Error("recovered bytes did not verify after storage write");
          if (typeof storage.removeItem !== "function")
            throw new Error("storage adapter does not support clearing the recovery lock");
          storage.removeItem(LOCK_KEY);
        } catch (e) {
          throw fail("native store recovery failed; quarantine remains and writes stay blocked", e);
        }
        return records;
      },
      exportJson: function (records) {
        validateRecords(records || [], "records to export");
        return JSON.stringify({ version: VERSION, exportedAt: new Date().toISOString(),
          records: records || [] }, null, 2);
      },
      importJson: function (json) {
        var parsed = JSON.parse(json);
        var records = Array.isArray(parsed) ? parsed : parsed.records;
        try { validateRecords(records, "import"); }
        catch (e) { throw fail("import refused: invalid or tampered native records: " + e.message, e); }
        return records;
      }
    };
  }
  var api = { VERSION: VERSION, KEY: KEY, QUARANTINE_KEY: KEY + ".quarantine.v1", createRecord: createRecord,
    verifyRecord: verifyRecord, addInvestigationStep: addInvestigationStep,
    recordOutcome: recordOutcome, retrieve: retrieve, storageAdapter: storageAdapter };
  root.ApexNativeStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
