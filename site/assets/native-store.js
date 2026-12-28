"use strict";
/* AVX-EXEC-01 first offline-native milestone.
   Store → restart (serialize/reload) → retrieve → provenance →
   investigation → outcome, entirely local, AI optional/absent.
   Append-only history; outcomes never rewrite the original record. */
(function (root) {
  var VERSION = "native-store-v1-2026-12-26";
  var KEY = "apexvoidx.native-store.v1";
  var CORRUPT_KEY = KEY + ".corrupt";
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
    var pendingRecoveryExports = Object.create(null);
    var confirmedRecoveryExports = Object.create(null);
    var recoveryExportCounter = 0;
    var hasLoaded = false, lastLoadedRaw = null;
    var blockedByCorruption = false;
    var leaseApi = root && root.ApexStorageLease;
    if (!leaseApi && typeof require === "function") {
      try { leaseApi = require("./storage-lease.js"); } catch (ignore) {}
    }
    var writerLease = leaseApi && typeof leaseApi.createLease === "function"
      ? leaseApi.createLease(storage, KEY + ".write-lease.v1") : null;

    function fail(message, cause) {
      var error = new Error(message);
      if (cause) error.cause = cause;
      return error;
    }
    function locked() {
      var marker, corruptMarker;
      try {
        marker = storage.getItem(LOCK_KEY);
        corruptMarker = storage.getItem(CORRUPT_KEY);
      } catch (e) {
        throw fail("native store storage is unreadable; reads and writes are blocked", e);
      }
      if (marker || corruptMarker !== null && corruptMarker !== undefined) {
        var detail = {};
        try { detail = JSON.parse(marker || "null") || {}; } catch (ignore) {}
        throw fail("native store is quarantined (" +
          (detail.reason || (corruptMarker !== null && corruptMarker !== undefined
            ? "legacy corruption marker requires recovery" : "recovery required")) +
          "); ordinary reads and writes are blocked until explicit recovery");
      }
    }
    function quarantine(raw, reason) {
      blockedByCorruption = true;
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
        // The original KEY has not been modified. Export it before recovery.
        throw fail("native store corruption detected; original bytes remain in place, " +
          "but quarantine could not be written; export and confirm a recovery copy before recovery", e);
      }
      throw fail("native store corruption detected; original bytes quarantined at " +
        archiveKey + "; writes are blocked until explicit recovery");
    }
    function listQuarantineKeys() {
      var keys = [], i, key;
      if (typeof storage.length === "number" && typeof storage.key === "function") {
        for (i = 0; i < storage.length; i++) {
          key = storage.key(i);
          if (key === QUARANTINE_KEY || (typeof key === "string" &&
              (key.indexOf(QUARANTINE_KEY + ".") === 0 ||
               key === CORRUPT_KEY || key.indexOf(CORRUPT_KEY + ".") === 0)))
            keys.push(key);
        }
        return keys.sort();
      }
      // Minimal storage adapters used in tests may not implement key()/length.
      // Include the legacy .corrupt preservation key and sequential archives.
      var corruptRaw = storage.getItem(CORRUPT_KEY);
      if (corruptRaw !== null && corruptRaw !== undefined) keys.push(CORRUPT_KEY);
      for (i = 0; i < 10000; i++) {
        key = i === 0 ? QUARANTINE_KEY : QUARANTINE_KEY + "." + i;
        var archiveRaw = storage.getItem(key);
        if (archiveRaw === null || archiveRaw === undefined) break;
        keys.push(key);
      }
      for (i = 1; i < 10000; i++) {
        key = CORRUPT_KEY + "." + i;
        var corruptArchiveRaw = storage.getItem(key);
        if (corruptArchiveRaw === null || corruptArchiveRaw === undefined) break;
        keys.push(key);
      }
      return keys.sort();
    }
    function captureRecoveryState() {
      var raw, lockRaw, corruptMarkerRaw, archives = [];
      try {
        raw = storage.getItem(KEY);
        lockRaw = storage.getItem(LOCK_KEY);
        corruptMarkerRaw = storage.getItem(CORRUPT_KEY);
        listQuarantineKeys().forEach(function (key) {
          archives.push({ key: key, raw: storage.getItem(key) });
        });
      } catch (e) {
        throw fail("cannot export recovery data because browser storage could not be read", e);
      }
      return { sourceKey: KEY, originalRaw: raw, lockKey: LOCK_KEY,
        lockRaw: lockRaw, quarantine: archives,
        corruptMarkerKey: CORRUPT_KEY,
        corruptMarkerRaw: corruptMarkerRaw };
    }
    function recoveryStateFingerprint(state) {
      // Exact serialized state comparison is used as a freshness guard; this
      // is not an authenticity signature and does not replace external trust.
      return JSON.stringify(state);
    }
    function recoveryNeeded(state) {
      if (state.lockRaw || state.corruptMarkerRaw !== null &&
          state.corruptMarkerRaw !== undefined) return true;
      if (state.originalRaw === null || state.originalRaw === undefined) return false;
      try {
        var parsed = JSON.parse(state.originalRaw);
        return !Array.isArray(parsed) || parsed.some(function (r) { return !verifyRecord(r); });
      } catch (e) { return true; }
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
    function inspectRecoveryPackage(json) {
      var pkg;
      try { pkg = typeof json === "string" ? JSON.parse(json) : json; }
      catch (e) { throw fail("recovery package is not valid JSON", e); }
      if (!pkg || pkg.format !== "apexvoidx-native-store-recovery-v1" ||
          !pkg.original || pkg.original.key !== KEY ||
          typeof pkg.original.raw !== "string" ||
          (pkg.corruptMarker !== undefined &&
           (!pkg.corruptMarker || pkg.corruptMarker.key !== CORRUPT_KEY ||
            !(pkg.corruptMarker.raw === null || typeof pkg.corruptMarker.raw === "string")))) {
        throw fail("file is not a compatible ApexVoidX Native Store recovery package");
      }
      var records;
      try { records = JSON.parse(pkg.original.raw); }
      catch (e) {
        throw fail("the preserved original value is not parseable JSON; reconstruct records manually from the exported raw value or use a healthy backup", e);
      }
      if (!Array.isArray(records))
        throw fail("the preserved original value is not a Native Store record array");
      var invalid = [];
      records.forEach(function (record, index) {
        if (!verifyRecord(record)) invalid.push({
          index: index, id: record && record.id || null,
          title: record && record.title || null
        });
      });
      return {
        exportedAt: pkg.exportedAt || null,
        records: records,
        count: records.length,
        verifiedCount: records.length - invalid.length,
        invalidRecords: invalid,
        quarantineCount: Array.isArray(pkg.quarantine) ? pkg.quarantine.length : 0,
        corruptMarkerRaw: pkg.corruptMarker ? pkg.corruptMarker.raw : null,
        originalRaw: pkg.original.raw
      };
    }
    function prepareRecoveryRecords(records, opts) {
      opts = opts || {};
      if (opts.ownerReviewed !== true)
        throw fail("damaged records require explicit owner review before legacy integrity can be repaired");
      var reviewNote = text(opts.reviewNote);
      if (reviewNote.length < 12)
        throw fail("owner review requires a substantive note describing the independent verification");
      if (!Array.isArray(records) || records.length === 0)
        throw fail("empty recovery is blocked; a damaged or absent store must not silently restore as []");
      var reviewedAt = opts.now || new Date().toISOString();
      if (isNaN(Date.parse(reviewedAt))) throw fail("owner review timestamp is invalid");
      var repairedCount = 0;
      var prepared = records.map(function (record, index) {
        var wasIntegrityValid = verifyRecord(record);
        var copy = JSON.parse(JSON.stringify(record));
        if (!wasIntegrityValid) {
          if (!record || typeof record !== "object" || record.origin !== "native-core" ||
              record.aiUsed !== false || !text(record.id) || text(record.title).length < 4 ||
              text(record.claim).length < 12 || !record.provenance ||
              typeof record.provenance !== "object" ||
              !text(record.provenance.source) || !text(record.provenance.locator) ||
              !isFinite(Date.parse(record.createdAt)) ||
              !isFinite(Date.parse(record.provenance.capturedAt))) {
            throw fail("record " + index + " is incomplete and cannot be safely reconstituted; keep it in the recovery package and repair its fields first");
          }
          // This deliberately retains the v1 FNV-1a format. It is a legacy
          // integrity re-stamp after owner review, not cryptographic proof.
          copy.integrity = hash(canonical(copy));
          repairedCount++;
        }
        // Preserve the owner's attestation for every record included in this
        // reviewed preservation restore. This metadata is not an external
        // signature and is not covered by the legacy v1 integrity tag.
        copy.recoveryReview = {
          method: wasIntegrityValid
            ? "owner-reviewed-preservation-restore-v1"
            : "owner-reviewed-native-store-v1-repair",
          reviewedAt: reviewedAt,
          reviewNote: reviewNote,
          integrityValidBeforePreparation: wasIntegrityValid
        };
        if (!verifyRecord(copy))
          throw fail("record " + index + " failed post-repair v1 verification");
        return copy;
      });
      validateRecords(prepared, "prepared recovery records");
      return { records: prepared, repairedCount: repairedCount, count: prepared.length };
    }
    return {
      load: function () {
        var records = inspectStored();
        lastLoadedRaw = storage.getItem(KEY);
        hasLoaded = true;
        return records;
      },
      save: function (records) {
        if (blockedByCorruption)
          throw fail("native store corruption detected; recovery required before saving");
        validateRecords(records, "records to save");
        if (!writerLease)
          throw fail("native store writer lease unavailable; write refused");
        var expectedRaw = hasLoaded ? lastLoadedRaw : null;
        if (!hasLoaded) {
          var initialRaw;
          try { initialRaw = storage.getItem(KEY); }
          catch (e) { throw fail("native store could not be read before first save", e); }
          if (initialRaw !== null && initialRaw !== undefined)
            throw fail("native store already contains records; load it before saving to avoid a stale overwrite");
        }
        var committed = writerLease.withLease(function () {
          var currentRaw = storage.getItem(KEY);
          if (currentRaw !== expectedRaw)
            throw fail("native store changed since last load; concurrent write conflict, reload before retry");
          var recoveryState = captureRecoveryState();
          if (recoveryNeeded(recoveryState))
            throw fail("native store corruption/recovery marker detected; explicit recovery required before saving");
          inspectStored();
          var serialized = JSON.stringify(records);
          storage.setItem(KEY, serialized);
          if (storage.getItem(KEY) !== serialized)
            throw new Error("native store write read-back mismatch; persistence not confirmed");
          var written = JSON.parse(storage.getItem(KEY));
          validateRecords(written, "records read back after save");
          lastLoadedRaw = serialized;
          hasLoaded = true;
          return records;
        });
        if (!committed || committed.ok !== true)
          throw fail("native store write refused: " +
            (committed && committed.reason || "writer lease could not be acquired"));
        return committed.value;
      },
      inspectRecoveryPackage: inspectRecoveryPackage,
      prepareRecoveryRecords: prepareRecoveryRecords,
      recoveryRequired: function () {
        return recoveryNeeded(captureRecoveryState());
      },
      startEmpty: function (opts) {
        opts = opts || {};
        var exportId = opts.exportConfirmationId;
        var confirmedFingerprint = exportId && confirmedRecoveryExports[exportId];
        if (!confirmedFingerprint)
          throw fail("start empty blocked: first download and explicitly confirm the recovery export");
        if (opts.ownerConfirmedEmpty !== true)
          throw fail("start empty blocked: explicit owner confirmation is required");
        var state = captureRecoveryState();
        if (recoveryStateFingerprint(state) !== confirmedFingerprint)
          throw fail("start empty blocked: stored data changed after export confirmation; export and confirm a fresh copy");
        if (!recoveryNeeded(state))
          throw fail("start empty is available only while the Native Store is damaged or quarantined");
        if ((state.lockRaw || state.corruptMarkerRaw !== null &&
            state.corruptMarkerRaw !== undefined) &&
            typeof storage.removeItem !== "function")
          throw fail("start empty blocked: storage adapter cannot clear recovery markers");
        if (!writerLease)
          throw fail("start empty blocked: writer lease unavailable");
        var committed = writerLease.withLease(function () {
          var latest = captureRecoveryState();
          if (recoveryStateFingerprint(latest) !== confirmedFingerprint)
            throw fail("start empty blocked: storage changed while waiting for writer lease; export and confirm again");
          if (!recoveryNeeded(latest))
            throw fail("start empty is available only while the Native Store is damaged or quarantined");
          if (latest.lockRaw && typeof storage.removeItem !== "function")
            throw fail("start empty blocked: storage adapter cannot clear the quarantine lock");
          storage.setItem(KEY, "[]");
          if (storage.getItem(KEY) !== "[]")
            throw new Error("empty store could not be verified after writing");
          if (latest.lockRaw) storage.removeItem(LOCK_KEY);
          if (latest.corruptMarkerRaw !== null &&
              latest.corruptMarkerRaw !== undefined)
            storage.removeItem(CORRUPT_KEY);
          if (storage.getItem(CORRUPT_KEY) !== null &&
              storage.getItem(CORRUPT_KEY) !== undefined)
            throw new Error("legacy corruption marker could not be cleared after external export confirmation");
          lastLoadedRaw = "[]";
          hasLoaded = true;
          blockedByCorruption = false;
          return true;
        });
        if (!committed || committed.ok !== true || committed.value !== true)
          throw fail("start empty failed; keep the confirmed external recovery package and quarantine archive: " +
            (committed && committed.reason || "writer lease could not be acquired"));
        delete confirmedRecoveryExports[exportId];
        return { records: [], count: 0, startedEmpty: true };
      },
      exportRecoveryPackage: function () {
        var state = captureRecoveryState();
        var id = "native-recovery-" + hash(recoveryStateFingerprint(state)) +
          "-" + (++recoveryExportCounter);
        var pkg = {
          format: "apexvoidx-native-store-recovery-v1",
          exportedAt: new Date().toISOString(),
          note: "Preservation package. Raw values are exact browser-storage strings. A stored hash beside editable data is not an external authenticity proof.",
          original: { key: state.sourceKey, raw: state.originalRaw },
          quarantine: state.quarantine,
          corruptMarker: { key: state.corruptMarkerKey,
            raw: state.corruptMarkerRaw },
          lock: { key: state.lockKey, raw: state.lockRaw }
        };
        var json = JSON.stringify(pkg, null, 2);
        pendingRecoveryExports[id] = {
          fingerprint: recoveryStateFingerprint(state),
          json: json,
          downloadStarted: false
        };
        return { id: id, json: json, fileName: "apexvoidx-native-store-recovery.json" };
      },
      noteRecoveryExportStarted: function (id) {
        var pending = pendingRecoveryExports[id];
        if (!pending) throw fail("recovery export is unknown or expired");
        pending.downloadStarted = true;
        return true;
      },
      confirmRecoveryExport: function (id) {
        var pending = pendingRecoveryExports[id];
        if (!pending || !pending.downloadStarted)
          throw fail("recovery export must be downloaded before it can be confirmed");
        var currentState = captureRecoveryState();
        var fingerprint = recoveryStateFingerprint(currentState);
        if (fingerprint !== pending.fingerprint)
          throw fail("stored data changed after export; download a fresh recovery package before confirming");
        confirmedRecoveryExports[id] = fingerprint;
        delete pendingRecoveryExports[id];
        return { confirmed: true, id: id };
      },
      recover: function (records, opts) {
        opts = opts || {};
        var exportId = opts.exportConfirmationId;
        var confirmedFingerprint = exportId && confirmedRecoveryExports[exportId];
        if (!confirmedFingerprint)
          throw fail("recovery blocked: download the original bytes and quarantine archive, then explicitly confirm the exported copy");
        var state = captureRecoveryState();
        if (recoveryStateFingerprint(state) !== confirmedFingerprint)
          throw fail("recovery blocked: stored data changed after export confirmation; export and confirm a fresh copy");
        if (!recoveryNeeded(state))
          throw fail("native store does not currently require recovery");
        if (!Array.isArray(records) || records.length === 0)
          throw fail("empty recovery is blocked; select a non-empty trusted backup or repair the preserved records");
        validateRecords(records, "recovery records");
        if ((state.lockRaw || state.corruptMarkerRaw !== null &&
            state.corruptMarkerRaw !== undefined) &&
            typeof storage.removeItem !== "function")
          throw fail("recovery blocked: storage adapter cannot clear recovery markers");
        var serialized = JSON.stringify(records);
        if (!writerLease)
          throw fail("recovery blocked: writer lease unavailable");
        var committed = writerLease.withLease(function () {
          var latest = captureRecoveryState();
          if (recoveryStateFingerprint(latest) !== confirmedFingerprint)
            throw fail("recovery blocked: storage changed while waiting for writer lease; export and confirm again");
          if (!recoveryNeeded(latest))
            throw fail("native store does not currently require recovery");
          if (latest.lockRaw && typeof storage.removeItem !== "function")
            throw fail("recovery blocked: storage adapter cannot clear the quarantine lock");
          storage.setItem(KEY, serialized);
          if (storage.getItem(KEY) !== serialized)
            throw new Error("recovered bytes did not verify after storage write");
          var written = JSON.parse(storage.getItem(KEY));
          if (!Array.isArray(written) || written.some(function (r) { return !verifyRecord(r); }))
            throw new Error("recovered records failed post-write integrity verification");
          if (latest.lockRaw) storage.removeItem(LOCK_KEY);
          if (latest.corruptMarkerRaw !== null &&
              latest.corruptMarkerRaw !== undefined)
            storage.removeItem(CORRUPT_KEY);
          if (storage.getItem(CORRUPT_KEY) !== null &&
              storage.getItem(CORRUPT_KEY) !== undefined)
            throw new Error("legacy corruption marker could not be cleared after recovery export confirmation");
          lastLoadedRaw = serialized;
          hasLoaded = true;
          blockedByCorruption = false;
          return true;
        });
        if (!committed || committed.ok !== true || committed.value !== true)
          throw fail("native store recovery failed; the exported copy remains the recovery source: " +
            (committed && committed.reason || "writer lease could not be acquired"));
        delete confirmedRecoveryExports[exportId];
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
  var api = { VERSION: VERSION, KEY: KEY, CORRUPT_KEY: CORRUPT_KEY, QUARANTINE_KEY: KEY + ".quarantine.v1", createRecord: createRecord,
    verifyRecord: verifyRecord, addInvestigationStep: addInvestigationStep,
    recordOutcome: recordOutcome, retrieve: retrieve, storageAdapter: storageAdapter };
  root.ApexNativeStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
