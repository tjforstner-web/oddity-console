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
  function legacyCanonical(r) {
    return [r.id, r.title, r.claim, r.createdAt, r.origin, r.provenance.source,
      r.provenance.locator, r.provenance.capturedAt].join("|");
  }
  function stableJson(value) {
    if (value === null || typeof value === "string" || typeof value === "boolean")
      return JSON.stringify(value);
    if (typeof value === "number") {
      if (!Number.isFinite(value)) throw new Error("record contains a non-finite number");
      return JSON.stringify(value);
    }
    if (Array.isArray(value)) return "[" + value.map(stableJson).join(",") + "]";
    if (value && typeof value === "object") return "{" + Object.keys(value).sort().map(function (key) {
      return JSON.stringify(key) + ":" + stableJson(value[key]);
    }).join(",") + "}";
    throw new Error("record contains a non-JSON value");
  }
  function canonicalV2(record) {
    var material = {};
    Object.keys(record || {}).forEach(function (key) {
      if (key !== "integrity") material[key] = record[key];
    });
    return stableJson(material);
  }
  function sealRecord(record) {
    record.integrityVersion = 2;
    record.integrityAlgorithm = "fnv1a-32-non-cryptographic";
    record.integrity = hash(canonicalV2(record));
    return record;
  }
  function cloneJson(value) { return JSON.parse(JSON.stringify(value)); }
  function previewIntegrityMigration(records) {
    if (!Array.isArray(records)) throw new Error("migration input must be an array");
    var invalidRecords = [], legacyReviewRecords = [], migratableCount = 0, alreadyCurrentCount = 0;
    var migratedRecords = records.map(function (record, index) {
      if (!verifyRecord(record)) {
        invalidRecords.push({ index:index, id:record && record.id || null });
        return cloneJson(record);
      }
      var copy = cloneJson(record);
      if (copy.integrityVersion === 2) { alreadyCurrentCount++; return copy; }
      migratableCount++;
      legacyReviewRecords.push({ index:index, id:copy.id,
        unprotectedFields:["provenance.evidenceRefs", "investigation", "outcome", "history"] });
      return sealRecord(copy);
    });
    return { format:"apexvoidx-native-store-integrity-preview-v2",
      count:records.length, migratableCount:migratableCount,
      alreadyCurrentCount:alreadyCurrentCount,
      requiresLegacyOwnerReview:legacyReviewRecords.length > 0,
      legacyReviewRecords:legacyReviewRecords, invalidCount:invalidRecords.length,
      invalidRecords:invalidRecords, migratedRecords:migratedRecords };
  }
  function applyIntegrityMigration(records, opts) {
    opts = opts || {};
    if (opts.ownerConfirmed !== true)
      throw new Error("integrity migration requires an explicit local owner assertion (not authenticated)");
    var note = text(opts.reviewNote);
    if (note.length < 12) throw new Error("integrity migration requires a substantive review note");
    var preview = previewIntegrityMigration(records);
    if (preview.invalidCount)
      throw new Error("integrity migration refused: one or more records are invalid");
    if (preview.requiresLegacyOwnerReview && opts.reviewedLegacyFields !== true)
      throw new Error("integrity migration requires explicit owner review of legacy unprotected fields");
    var appliedAt = opts.now || new Date().toISOString();
    if (!Number.isFinite(Date.parse(appliedAt)))
      throw new Error("integrity migration timestamp is invalid");
    return { format:"apexvoidx-native-store-integrity-migration-v2",
      migrationId:"native-integrity-v2-" + hash(JSON.stringify(records)) + "-" + Date.parse(appliedAt),
      appliedAt:appliedAt, reviewNote:note,
      legacyFieldsReviewedByOwner:preview.requiresLegacyOwnerReview,
      ownerAssertionAttribution:"local-owner-assertion-not-authenticated",
      originalRecords:cloneJson(records), migratedRecords:preview.migratedRecords,
      migratedCount:preview.migratableCount };
  }
  function rollbackIntegrityMigration(pkg) {
    if (!pkg || pkg.format !== "apexvoidx-native-store-integrity-migration-v2" ||
        !Array.isArray(pkg.originalRecords) || !Array.isArray(pkg.migratedRecords))
      throw new Error("invalid Native Store integrity migration package");
    return cloneJson(pkg.originalRecords);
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
    sealRecord(record);
    return record;
  }
  function verifyRecord(r) {
    if (!r || r.origin !== "native-core" || r.aiUsed !== false) return false;
    if (r.integrityVersion === undefined)
      return r.integrity === hash(legacyCanonical(r));
    if (r.integrityVersion !== 2 ||
        r.integrityAlgorithm !== "fnv1a-32-non-cryptographic") return false;
    try { return r.integrity === hash(canonicalV2(r)); }
    catch (e) { return false; }
  }
  function addInvestigationStep(record, step, opts) {
    if (!verifyRecord(record)) throw new Error("record integrity check failed");
    step = text(step); if (step.length < 8) throw new Error("investigation step must be substantive");
    var at = (opts && opts.now) || new Date().toISOString();
    var next = JSON.parse(JSON.stringify(record));
    next.investigation.status = "investigating";
    next.investigation.steps.push({ at: at, step: step });
    next.history.push({ at: at, event: "investigation-step", note: step });
    if (record.integrityVersion !== 2)
      throw new Error("legacy Native Store records are read-only until explicit integrity migration is reviewed and applied");
    return sealRecord(next);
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
    if (record.integrityVersion !== 2)
      throw new Error("legacy Native Store records are read-only until explicit integrity migration is reviewed and applied");
    return sealRecord(next);
  }
  function retrieve(records, query) {
    var q = text(query).toLowerCase();
    return (records || []).filter(function (r) {
      return verifyRecord(r) && (!q || (r.title + " " + r.claim).toLowerCase().indexOf(q) >= 0);
    });
  }
  function legacyStorageAdapter(storage) {
    var QUARANTINE_KEY = KEY + ".quarantine.v1";
    var LOCK_KEY = KEY + ".quarantine-lock.v1";
    var pendingRecoveryExports = Object.create(null);
    var confirmedRecoveryExports = Object.create(null);
    var recoveryExportCounter = 0;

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
        var archiveJson = JSON.stringify({
          version: 1, quarantinedAt: new Date().toISOString(),
          reason: reason, raw: raw
        });
        storage.setItem(archiveKey, archiveJson);
        if (storage.getItem(archiveKey) !== archiveJson)
          throw new Error("quarantine archive did not verify after storage write");
        var lockJson = JSON.stringify({
          quarantineKey: archiveKey, reason: reason,
          quarantinedAt: new Date().toISOString()
        });
        storage.setItem(LOCK_KEY, lockJson);
        if (storage.getItem(LOCK_KEY) !== lockJson)
          throw new Error("quarantine lock did not verify after storage write");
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
              key.indexOf(QUARANTINE_KEY + ".") === 0)) keys.push(key);
        }
        return keys.sort();
      }
      // Minimal storage adapters used in tests may not implement key()/length.
      // Quarantine names are allocated sequentially, so stop at the first gap.
      for (i = 0; i < 10000; i++) {
        key = i === 0 ? QUARANTINE_KEY : QUARANTINE_KEY + "." + i;
        if (storage.getItem(key) === null) break;
        keys.push(key);
      }
      return keys;
    }
    function captureRecoveryState() {
      var raw, lockRaw, archives = [];
      try {
        raw = storage.getItem(KEY);
        lockRaw = storage.getItem(LOCK_KEY);
        listQuarantineKeys().forEach(function (key) {
          archives.push({ key: key, raw: storage.getItem(key) });
        });
      } catch (e) {
        throw fail("cannot export recovery data because browser storage could not be read", e);
      }
      return { sourceKey: KEY, originalRaw: raw, lockKey: LOCK_KEY,
        lockRaw: lockRaw, quarantine: archives };
    }
    function recoveryStateFingerprint(state) {
      // Exact serialized state comparison is used as a freshness guard; this
      // is not an authenticity signature and does not replace external trust.
      return JSON.stringify(state);
    }
    function restoreCanonicalAndLock(state) {
      var errors = [];
      function restoreKey(key, raw, label) {
        try {
          var current = storage.getItem(key);
          if (raw === null || raw === undefined) {
            if (current !== null && current !== undefined) {
              if (typeof storage.removeItem !== "function")
                throw new Error("storage adapter cannot remove " + label);
              storage.removeItem(key);
            }
            if (storage.getItem(key) !== null)
              throw new Error(label + " absence did not verify after rollback");
          } else {
            if (current !== raw) storage.setItem(key, raw);
            if (storage.getItem(key) !== raw)
              throw new Error(label + " bytes did not verify after rollback");
          }
        } catch (error) {
          errors.push(label + ": " + String(error && error.message || error));
        }
      }
      // Restore the canonical value before restoring/removing its write lock.
      restoreKey(KEY, state.originalRaw, "original Native Store");
      restoreKey(LOCK_KEY, state.lockRaw, "original Native Store quarantine lock");
      return errors;
    }
    function recoveryNeeded(state) {
      if (state.lockRaw) return true;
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
          typeof pkg.original.raw !== "string") {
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
          repairedCount++;
        }
        copy.recoveryReview = {
          method: wasIntegrityValid
            ? "owner-reviewed-preservation-restore-v2"
            : "owner-reviewed-native-store-v1-repair-v2",
          reviewedAt: reviewedAt,
          reviewNote: reviewNote,
          integrityValidBeforePreparation: wasIntegrityValid
        };
        sealRecord(copy);
        if (!verifyRecord(copy))
          throw fail("record " + index + " failed post-repair v2 verification");
        return copy;
      });
      validateRecords(prepared, "prepared recovery records");
      return { records: prepared, repairedCount: repairedCount, count: prepared.length };
    }
    return {
      load: function () {
        return inspectStored();
      },
      previewIntegrityMigration: function () {
        // Preview is strictly read-only, including when stored bytes are corrupt.
        // Do not call inspectStored(): its recovery path may create a quarantine
        // copy, which is inappropriate for a preview and for reader tabs.
        var raw;
        try { raw = storage.getItem(KEY); }
        catch (e) { throw fail("Native Store migration preview could not read storage; no bytes were changed", e); }
        if (raw === null || raw === undefined || raw === "")
          return previewIntegrityMigration([]);
        var records;
        try { records = JSON.parse(raw); }
        catch (e) { throw fail("Native Store migration preview refused unreadable JSON; original bytes were not changed", e); }
        if (!Array.isArray(records))
          throw fail("Native Store migration preview refused an invalid stored shape; original bytes were not changed");
        return previewIntegrityMigration(records);
      },
      applyIntegrityMigration: function (opts) {
        var records = inspectStored();
        var migration = applyIntegrityMigration(records, opts || {});
        if (!migration.migratedCount)
          return { applied:false, alreadyCurrent:true, migratedCount:0, migrationId:null };
        var originalRaw;
        try { originalRaw = storage.getItem(KEY); }
        catch (e) { throw fail("migration refused: original bytes could not be snapshotted", e); }
        if (typeof originalRaw !== "string")
          throw fail("migration refused: original serialized bytes are unavailable");
        var backupKey = KEY + ".integrity-migration.v2." + migration.migrationId;
        if (storage.getItem(backupKey) !== null)
          throw fail("migration refused: migration backup key already exists");
        var migratedRaw = JSON.stringify(migration.migratedRecords);
        var backup = JSON.stringify({ format:migration.format, migrationId:migration.migrationId,
          appliedAt:migration.appliedAt, reviewNote:migration.reviewNote,
          originalRaw:originalRaw, appliedRaw:migratedRaw });
        try {
          storage.setItem(backupKey, backup);
          if (storage.getItem(backupKey) !== backup)
            throw new Error("migration backup did not verify after write");
          storage.setItem(KEY, migratedRaw);
          var postRaw = storage.getItem(KEY);
          var postRecords = JSON.parse(postRaw);
          if (postRaw !== migratedRaw || !Array.isArray(postRecords) ||
              postRecords.some(function (record) { return !verifyRecord(record); }))
            throw new Error("post-migration bytes failed integrity verification");
        } catch (e) {
          try {
            storage.setItem(KEY, originalRaw);
            if (storage.getItem(KEY) !== originalRaw)
              throw new Error("original byte restoration mismatch");
          } catch (restoreError) {
            throw fail("migration failed and compensating restore failed; preserve backup " + backupKey, restoreError);
          }
          throw fail("migration failed; original bytes were restored", e);
        }
        return { applied:true, migrationId:migration.migrationId,
          migratedCount:migration.migratedCount, backupKey:backupKey };
      },
      rollbackIntegrityMigration: function (migrationId) {
        var backupKey = KEY + ".integrity-migration.v2." + text(migrationId);
        var raw = storage.getItem(backupKey);
        if (!raw) throw fail("migration rollback refused: migration backup not found");
        var backup;
        try { backup = JSON.parse(raw); }
        catch (e) { throw fail("migration rollback refused: backup is unreadable", e); }
        if (backup.format !== "apexvoidx-native-store-integrity-migration-v2" ||
            backup.migrationId !== migrationId || typeof backup.originalRaw !== "string" ||
            typeof backup.appliedRaw !== "string")
          throw fail("migration rollback refused: backup metadata is invalid");
        if (storage.getItem(KEY) !== backup.appliedRaw)
          throw fail("migration rollback refused: current store differs from the migration output");
        storage.setItem(KEY, backup.originalRaw);
        if (storage.getItem(KEY) !== backup.originalRaw)
          throw fail("migration rollback failed: original serialized bytes did not verify");
        return { rolledBack:true, migrationId:migrationId };
      },
      save: function (records) {
        // Never use a caller-supplied subset to overwrite bytes that have not
        // first been read and verified from the authoritative store.
        inspectStored();
        validateRecords(records, "records to save");
        var before;
        try { before = storage.getItem(KEY); }
        catch (snapshotError) {
          throw fail("Native Store save refused because the original bytes could not be snapshotted", snapshotError);
        }
        var serialized = JSON.stringify(records);
        try {
          storage.setItem(KEY, serialized);
          if (storage.getItem(KEY) !== serialized)
            throw new Error("saved bytes did not verify after storage write");
          validateRecords(JSON.parse(storage.getItem(KEY)), "post-save store");
        } catch (writeError) {
          var rollbackError = null;
          try {
            var current = storage.getItem(KEY);
            if (current !== before) {
              if (before === null || before === undefined) {
                if (typeof storage.removeItem !== "function")
                  throw new Error("storage adapter cannot remove a newly created value");
                storage.removeItem(KEY);
              } else {
                storage.setItem(KEY, before);
              }
            }
            if (storage.getItem(KEY) !== (before == null ? null : before))
              throw new Error("original bytes did not verify after rollback");
          } catch (restoreError) { rollbackError = restoreError; }
          throw fail("Native Store save failed; " +
            (rollbackError
              ? "rollback incomplete: " + String(rollbackError.message || rollbackError)
              : "original bytes were restored and verified") +
            ". " + String(writeError.message || writeError), writeError);
        }
        return records;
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
        if (state.lockRaw && typeof storage.removeItem !== "function")
          throw fail("start empty blocked: storage adapter cannot clear the quarantine lock");
        try {
          storage.setItem(KEY, "[]");
          if (storage.getItem(KEY) !== "[]")
            throw new Error("empty store could not be verified after writing");
          if (state.lockRaw) {
            storage.removeItem(LOCK_KEY);
            if (storage.getItem(LOCK_KEY) !== null)
              throw new Error("quarantine lock remained after start-empty commit");
          }
        } catch (e) {
          var rollbackErrors = restoreCanonicalAndLock(state);
          throw fail("start empty failed; " +
            (rollbackErrors.length
              ? "rollback incomplete: " + rollbackErrors.join("; ")
              : "original canonical and quarantine-lock bytes were restored and verified") +
            "; keep the confirmed external recovery package and quarantine archive", e);
        }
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
        if (state.lockRaw && typeof storage.removeItem !== "function")
          throw fail("recovery blocked: storage adapter cannot clear the quarantine lock");
        var serialized = JSON.stringify(records);
        try {
          storage.setItem(KEY, serialized);
          if (storage.getItem(KEY) !== serialized)
            throw new Error("recovered bytes did not verify after storage write");
          var written = JSON.parse(storage.getItem(KEY));
          if (!Array.isArray(written) || written.some(function (r) { return !verifyRecord(r); }))
            throw new Error("recovered records failed post-write integrity verification");
          if (state.lockRaw) {
            storage.removeItem(LOCK_KEY);
            if (storage.getItem(LOCK_KEY) !== null)
              throw new Error("quarantine lock remained after recovery commit");
          }
        } catch (e) {
          var rollbackErrors = restoreCanonicalAndLock(state);
          throw fail("Native Store recovery failed; " +
            (rollbackErrors.length
              ? "rollback incomplete: " + rollbackErrors.join("; ")
              : "original canonical and quarantine-lock bytes were restored and verified") +
            "; the exported copy remains the recovery source", e);
        }
        delete confirmedRecoveryExports[exportId];
        return records;
      },
      merge: function (records) {
        var existing = inspectStored();
        validateRecords(records || [], "records to merge");
        var byId = new Map();
        existing.forEach(function (record) { byId.set(record.id, record); });
        var merged = existing.slice();
        var added = 0, duplicates = 0;
        (records || []).forEach(function (record) {
          var prior = byId.get(record.id);
          if (prior) {
            if (JSON.stringify(prior) !== JSON.stringify(record))
              throw fail("Native Store ID conflict: " + record.id +
                "; existing record was preserved and no merge was written");
            duplicates++;
            return;
          }
          byId.set(record.id, record);
          merged.push(record);
          added++;
        });
        if (merged.length > 10000)
          throw fail("Native Store merge exceeds 10000 records; no merge was written");
        if (added) {
          var before = null;
          try { before = storage.getItem(KEY); }
          catch (readError) {
            throw fail("Native Store merge refused because the original bytes could not be snapshotted", readError);
          }
          var serialized = JSON.stringify(merged);
          try {
            storage.setItem(KEY, serialized);
            if (storage.getItem(KEY) !== serialized)
              throw new Error("merged bytes did not verify after write");
            validateRecords(JSON.parse(storage.getItem(KEY)), "post-merge store");
          } catch (writeError) {
            var rollbackError = null;
            try {
              if (before === null || before === undefined) {
                if (typeof storage.removeItem !== "function")
                  throw new Error("storage adapter cannot remove a newly created value");
                storage.removeItem(KEY);
              } else {
                storage.setItem(KEY, before);
              }
              if (storage.getItem(KEY) !== (before == null ? null : before))
                throw new Error("original bytes did not verify after rollback");
            } catch (restoreError) { rollbackError = restoreError; }
            throw fail("Native Store merge failed; " +
              (rollbackError
                ? "rollback incomplete: " + String(rollbackError.message || rollbackError)
                : "original bytes were restored and verified") +
              ". " + String(writeError.message || writeError), writeError);
          }
        }
        return { records: merged, added: added, duplicates: duplicates,
          total: merged.length };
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

  function createWriterAdapter(storage, election) {
    if (!storage || typeof storage.getItem !== "function" ||
        !election || typeof election.withWriter !== "function" ||
        typeof election.snapshot !== "function")
      throw new Error("Native Store requires the shared Design A writer election instance.");
    if (root && root.document && election !== root.ApexVoidXWriterElectionInstance)
      throw new Error("Native Store accepts only the application-owned shared Design A election instance.");
    var legacy = legacyStorageAdapter(storage);
    var QUARANTINE_KEY = KEY + ".quarantine.v1";
    var QUARANTINE_LOCK_KEY = KEY + ".quarantine-lock.v1";

    function recoveryRequired(message, cause) {
      var e = new Error(message);
      e.name = "NativeStoreRecoveryRequiredError";
      if (cause) e.cause = cause;
      return e;
    }
    function loadReadOnly() {
      var lockRaw, raw;
      try {
        lockRaw = storage.getItem(QUARANTINE_LOCK_KEY);
        raw = storage.getItem(KEY);
      } catch (e) {
        throw recoveryRequired("Native Store cannot be inspected because browser storage is unreadable; no repair was attempted.", e);
      }
      if (lockRaw)
        throw recoveryRequired("Native Store is quarantined; this read-only inspection did not change storage.");
      if (raw === null || raw === undefined) return [];
      var records;
      try { records = JSON.parse(raw); }
      catch (e) { throw recoveryRequired("Native Store JSON is corrupt; quarantine is pending an elected writer.", e); }
      if (!Array.isArray(records))
        throw recoveryRequired("Native Store value is not a record array; quarantine is pending an elected writer.");
      var invalid = records.findIndex(function (record) { return !verifyRecord(record); });
      if (invalid >= 0)
        throw recoveryRequired("Native Store record " + invalid + " failed integrity verification; quarantine is pending an elected writer.");
      return records;
    }
    function withWriter(callback) {
      return election.withWriter(callback);
    }
    function inspectExistingQuarantine() {
      var lockRaw, canonicalRaw, marker, archiveRaw, archive;
      try {
        lockRaw = storage.getItem(QUARANTINE_LOCK_KEY);
        if (!lockRaw) return null;
        canonicalRaw = storage.getItem(KEY);
        marker = JSON.parse(lockRaw);
        var archiveKey = marker && marker.quarantineKey;
        var archiveSuffix = typeof archiveKey === "string"
          ? archiveKey.slice(QUARANTINE_KEY.length + 1) : "";
        var validArchiveKey = archiveKey === QUARANTINE_KEY ||
          (typeof archiveKey === "string" &&
            archiveKey.indexOf(QUARANTINE_KEY + ".") === 0 &&
            /^[0-9]+$/.test(archiveSuffix));
        if (!validArchiveKey) {
          return {
            quarantined: false, alreadyQuarantined: true, quarantineFailed: true,
            originalBytesMatch: false,
            reason: "quarantine lock does not identify a valid Native Store archive key"
          };
        }
        archiveRaw = storage.getItem(archiveKey);
        if (archiveRaw === null || archiveRaw === undefined)
          throw new Error("quarantine lock points to a missing archive");
        archive = JSON.parse(archiveRaw);
        if (!archive || typeof archive.raw !== "string")
          throw new Error("quarantine archive does not contain preserved raw bytes");
        return {
          quarantined: true,
          alreadyQuarantined: true,
          quarantineFailed: false,
          originalBytesMatch: archive.raw === canonicalRaw,
          reason: archive.raw === canonicalRaw
            ? "existing quarantine archive verified against the current canonical bytes"
            : "existing quarantine archive is present, but its preserved bytes differ from the current canonical value"
        };
      } catch (error) {
        return {
          quarantined: false, alreadyQuarantined: true, quarantineFailed: true,
          originalBytesMatch: false,
          reason: String(error && error.message || error)
        };
      }
    }
    function quarantineStored() {
      return withWriter(function () {
        var existing = inspectExistingQuarantine();
        if (existing) return existing;
        try {
          legacy.load();
          return { quarantined: false, alreadyHealthy: true };
        } catch (e) {
          var message = String(e && e.message || "Native Store recovery required");
          if (/corruption detected|quarantined/i.test(message)) {
            var archiveVerified = /original bytes quarantined at/.test(message);
            var quarantineFailed = /quarantine could not be written/i.test(message);
            return {
              quarantined: archiveVerified,
              alreadyQuarantined: false,
              quarantineFailed: quarantineFailed,
              originalBytesMatch: archiveVerified,
              reason: message
            };
          }
          throw e;
        }
      });
    }
    return {
      load: loadReadOnly,
      append: function (record) {
        return withWriter(function () {
          var records = legacy.load();
          records.push(record);
          legacy.save(records);
          return records;
        });
      },
      save: function (records) {
        return withWriter(function () { return legacy.save(records); });
      },
      merge: function (records) {
        return withWriter(function () { return legacy.merge(records); });
      },
      /* Owner Recovery Package supplies its short-lived synchronous scope.
         This raw component adapter is intentionally not a general writer
         capability: the caller must hold the recovery-scope permit. */
      mergeForRecovery: function (records) {
        return legacy.merge(records);
      },
      recover: function (records, opts) {
        return withWriter(function () { return legacy.recover(records, opts); });
      },
      startEmpty: function (opts) {
        return withWriter(function () { return legacy.startEmpty(opts); });
      },
      quarantineStored: quarantineStored,
      previewIntegrityMigration: legacy.previewIntegrityMigration,
      applyIntegrityMigration: function (opts) {
        return withWriter(function () { return legacy.applyIntegrityMigration(opts); });
      },
      rollbackIntegrityMigration: function (migrationId) {
        return withWriter(function () { return legacy.rollbackIntegrityMigration(migrationId); });
      },
      recoveryRequired: legacy.recoveryRequired,
      exportRecoveryPackage: legacy.exportRecoveryPackage,
      noteRecoveryExportStarted: legacy.noteRecoveryExportStarted,
      confirmRecoveryExport: legacy.confirmRecoveryExport,
      inspectRecoveryPackage: legacy.inspectRecoveryPackage,
      prepareRecoveryRecords: legacy.prepareRecoveryRecords,
      exportJson: legacy.exportJson,
      importJson: legacy.importJson
    };
  }

  function storageAdapter(storage, election) {
    if (election) return createWriterAdapter(storage, election);
    if (root && root.document)
      throw new Error("Direct Native Store adapter access is disabled in browsers; pass the shared Design A writer election.");
    return legacyStorageAdapter(storage);
  }

  var api = { VERSION: VERSION, KEY: KEY, QUARANTINE_KEY: KEY + ".quarantine.v1", createRecord: createRecord,
    verifyRecord: verifyRecord, previewIntegrityMigration: previewIntegrityMigration,
    applyIntegrityMigration: applyIntegrityMigration, rollbackIntegrityMigration: rollbackIntegrityMigration,
    addInvestigationStep: addInvestigationStep, recordOutcome: recordOutcome,
    retrieve: retrieve, storageAdapter: storageAdapter, createWriterAdapter: createWriterAdapter };
  root.ApexNativeStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
