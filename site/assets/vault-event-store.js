/* APEXVOIDX Vault Event Store (avx-vault-events-v1).
   Append-only local event journal with deterministic projections.
   Offline-first, synchronous, provider-independent. The legacy Vault JSON key
   remains the read-model projection for compatibility. This journal is
   tamper-evident, not a cryptographic signature or remote trust anchor. */
(function (root) {
  "use strict";

  var VERSION = "avx-vault-events-v1";
  var SCHEMA = "apexvoidx-vault-event-log";
  var EVENT_SCHEMA = "apexvoidx-vault-event";
  var EVENT_KEY = "apexvoidx-vault-event-log-v1";
  var PROJECTION_KEY = "oddity-intelligence-vault-v1";
  var GENESIS = "genesis";
  var MAX_EVENTS = 20000;
  var TYPES = [
    "vault.initialized",
    "vault.legacy-baseline-imported",
    "claim-filed",
    "outcome-recorded",
    "regrade-recorded",
    "vault.import-committed",
    "record-snapshot-upserted"
  ];

  function isObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }
  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }
  function stable(value) {
    if (value === null || typeof value !== "object") return JSON.stringify(value);
    if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
    return "{" + Object.keys(value).sort().map(function (key) {
      return JSON.stringify(key) + ":" + stable(value[key]);
    }).join(",") + "}";
  }
  function errorText(error) {
    return String(error && error.message || error || "unknown failure").slice(0, 500);
  }

  function assertMutationAllowed() {
    if (root && root.document) {
      var election = root.ApexVoidXWriterElectionInstance;
      if (!election || typeof election.assertCanMutate !== "function")
        throw new Error("Shared Design A writer election is unavailable; Vault writes are disabled.");
      election.assertCanMutate();
    }
  }

  function createStore(storage) {
    storage = storage || (typeof root.localStorage !== "undefined" ? root.localStorage : null);

    function hash(value) {
      var hode = root.ApexHODE;
      if (!hode || typeof hode.sha256Hex !== "function")
        throw new Error("Native HODE SHA-256 is unavailable.");
      return hode.sha256Hex(typeof value === "string" ? value : stable(value));
    }
    function readRaw(key) {
      if (!storage) throw new Error("Vault event storage is unavailable.");
      return storage.getItem(key);
    }
    function parseRaw(raw, key) {
      try { return raw === null || raw === undefined ? null : JSON.parse(raw); }
      catch (error) { throw new Error(key + " is corrupt JSON; original bytes were not modified."); }
    }
    function writeRawVerified(key, raw) {
      try {
        assertMutationAllowed();
        storage.setItem(key, raw);
        return storage.getItem(key) === raw;
      } catch (error) {
        /* Convert quota/security exceptions into an ordinary failed write so
           commitBatch executes its snapshot rollback before returning. */
        return false;
      }
    }
    function preserveProjection(raw) {
      var stamp = new Date().toISOString().replace(/[^0-9]/g, "").slice(0, 14);
      var base = EVENT_KEY + ".projection-quarantine." + stamp;
      /* Multiple corruptions can occur in the same second. Never overwrite
         an earlier archive: reuse an exact match or claim the next free slot. */
      for (var attempt = 1; attempt <= 64; attempt++) {
        var key = base + (attempt === 1 ? "" : "." + attempt);
        var existing;
        try { existing = storage.getItem(key); }
        catch (error) {
          return { ok: false, reason: "Vault projection quarantine read failed: " + errorText(error) };
        }
        if (existing === raw) return { ok: true, key: key, reused: true };
        if (existing !== null && existing !== undefined) continue;
        if (!writeRawVerified(key, raw))
          return { ok: false, reason: "Vault projection quarantine write/read-back failed." };
        return { ok: true, key: key, reused: false };
      }
      return { ok: false, reason: "No free Vault projection quarantine slot was available." };
    }
    function snapshot(keys) {
      return keys.map(function (key) {
        return { key: key, raw: readRaw(key) };
      });
    }
    function restore(items) {
      var failures = [];
      items.forEach(function (item) {
        try {
          var current = storage.getItem(item.key);
          if (current === item.raw) return;
          assertMutationAllowed();
          if (item.raw === null || item.raw === undefined) storage.removeItem(item.key);
          else storage.setItem(item.key, item.raw);
        } catch (error) { failures.push(item.key); }
      });
      return failures;
    }
    function validateRecordList(records) {
      if (!Array.isArray(records)) throw new Error("Vault projection is not an array.");
      var seen = Object.create(null);
      records.forEach(function (record) {
        if (!isObject(record) || typeof record.id !== "string" || !record.id.trim())
          throw new Error("Vault projection contains a record without a stable ID.");
        if (seen[record.id]) throw new Error("Vault projection contains duplicate record ID " + record.id + ".");
        seen[record.id] = true;
      });
      return true;
    }
    function findRecord(records, id) {
      return records.filter(function (record) { return record && record.id === id; })[0] || null;
    }
    function replaceRecord(records, record) {
      var index = records.findIndex(function (existing) {
        return existing && existing.id === record.id;
      });
      if (index < 0) records.push(clone(record));
      else records[index] = clone(record);
    }
    function appendHistory(record, item) {
      if (!Array.isArray(record.history)) record.history = [];
      record.history.push(item);
    }

    function replayEvents(events) {
      var records = [];
      events.forEach(function (event, index) {
        var payload = event.payload || {};
        if (event.type === "vault.initialized") {
          if (index !== 0 || records.length)
            throw new Error("Vault initialization event must be the stream origin.");
        } else if (event.type === "vault.legacy-baseline-imported") {
          if (index !== 0 || records.length)
            throw new Error("Legacy baseline can only be imported at the stream origin.");
          records = clone(payload.records);
          validateRecordList(records);
        } else if (event.type === "claim-filed") {
          if (!isObject(payload.record) || typeof payload.record.id !== "string")
            throw new Error("Claim-filed event is missing its record snapshot.");
          if (findRecord(records, payload.record.id))
            throw new Error("Claim-filed event duplicates record ID " + payload.record.id + ".");
          records.unshift(clone(payload.record));
        } else if (event.type === "outcome-recorded") {
          var target = findRecord(records, event.recordId);
          if (!target) throw new Error("Outcome event references missing Vault record " + event.recordId + ".");
          var previous = target.outcome === undefined || target.outcome === null ? null : target.outcome;
          if (previous !== payload.from)
            throw new Error("Outcome event prior state mismatch for " + event.recordId + ".");
          if (payload.to !== true && payload.to !== false && payload.to !== null)
            throw new Error("Outcome event target state is invalid.");
          appendHistory(target, {
            at: event.at, type: "outcome", from: payload.from, to: payload.to,
            scoreAtMarking: payload.scoreAtMarking, system: payload.system || "retrospective-vault-click"
          });
          target.outcome = payload.to;
          target.resolvedAt = payload.resolvedAt || event.at;
        } else if (event.type === "regrade-recorded") {
          var regraded = findRecord(records, event.recordId);
          if (!regraded) throw new Error("Regrade event references missing Vault record " + event.recordId + ".");
          var currentScore = regraded.currentScore !== undefined ? regraded.currentScore : regraded.score;
          if (currentScore !== payload.fromScore)
            throw new Error("Regrade event prior score mismatch for " + event.recordId + ".");
          if (!Number.isInteger(payload.toScore) || payload.toScore < 2 || payload.toScore > 98)
            throw new Error("Regrade event target score is invalid.");
          if (regraded.originalScore === undefined) regraded.originalScore = regraded.score;
          appendHistory(regraded, {
            at: event.at, type: "regrade", fromScore: payload.fromScore,
            toScore: payload.toScore, band: payload.band || null,
            reason: payload.reason || null, system: payload.system || "claim"
          });
          regraded.currentScore = payload.toScore;
          regraded.currentBand = payload.band || null;
        } else if (event.type === "vault.import-committed") {
          var added = Array.isArray(payload.recordsAdded) ? payload.recordsAdded : [];
          var updated = Array.isArray(payload.recordsUpdated) ? payload.recordsUpdated : [];
          added.forEach(function (record) {
            if (!isObject(record) || typeof record.id !== "string" || findRecord(records, record.id))
              throw new Error("Vault import event contains an invalid or duplicate added record.");
            records.push(clone(record));
          });
          updated.forEach(function (record) {
            if (!isObject(record) || typeof record.id !== "string" || !findRecord(records, record.id))
              throw new Error("Vault import event contains an invalid updated record.");
            replaceRecord(records, record);
          });
        } else if (event.type === "record-snapshot-upserted") {
          if (!isObject(payload.record) || typeof payload.record.id !== "string")
            throw new Error("Snapshot-upsert event is missing its record.");
          replaceRecord(records, payload.record);
        } else {
          throw new Error("Unknown Vault event type " + event.type + ".");
        }
      });
      validateRecordList(records);
      return records;
    }

    function validateLog(log) {
      if (!isObject(log) || log.schema !== SCHEMA || log.version !== 1 ||
          !Array.isArray(log.events) || log.events.length > MAX_EVENTS ||
          log.length !== log.events.length || typeof log.head !== "string")
        throw new Error("Vault event-log envelope is invalid.");
      var previous = GENESIS, ids = Object.create(null), idempotency = Object.create(null);
      log.events.forEach(function (event, index) {
        if (!isObject(event) || event.schema !== EVENT_SCHEMA ||
            event.seq !== index + 1 || typeof event.id !== "string" || !event.id ||
            ids[event.id] || TYPES.indexOf(event.type) < 0 ||
            typeof event.at !== "string" || !Number.isFinite(Date.parse(event.at)) ||
            Date.parse(event.at) > Date.now() + 86400000 ||
            (event.recordId !== null && typeof event.recordId !== "string") ||
            !isObject(event.payload) || event.previousHash !== previous ||
            typeof event.hash !== "string" ||
            (event.idempotencyKey !== null && typeof event.idempotencyKey !== "string"))
          throw new Error("Vault event envelope invalid at sequence " + (index + 1) + ".");
        var unsigned = clone(event);
        delete unsigned.hash;
        if (hash(unsigned) !== event.hash)
          throw new Error("Vault event hash mismatch at sequence " + (index + 1) + ".");
        ids[event.id] = true;
        if (event.idempotencyKey) {
          if (idempotency[event.idempotencyKey])
            throw new Error("Duplicate Vault idempotency key at sequence " + (index + 1) + ".");
          idempotency[event.idempotencyKey] = true;
        }
        previous = event.hash;
      });
      if (log.head !== previous) throw new Error("Vault event-log head mismatch.");
      var projection = replayEvents(log.events);
      return { ok: true, length: log.events.length, head: previous, projection: projection };
    }

    function createEvent(log, spec) {
      if (!isObject(spec) || TYPES.indexOf(spec.type) < 0)
        throw new Error("Unsupported Vault event type.");
      if (log.events.length >= MAX_EVENTS)
        throw new Error("Vault event cap reached; export and archive before further writes.");
      var at = spec.at || new Date().toISOString();
      if (typeof at !== "string" || !Number.isFinite(Date.parse(at)) ||
          Date.parse(at) > Date.now() + 86400000)
        throw new Error("Vault event timestamp is invalid.");
      var idempotencyKey = spec.idempotencyKey === undefined || spec.idempotencyKey === null
        ? null : String(spec.idempotencyKey).slice(0, 240);
      if (idempotencyKey && log.events.some(function (event) {
        return event.idempotencyKey === idempotencyKey;
      })) return null;
      var event = {
        schema: EVENT_SCHEMA,
        seq: log.events.length + 1,
        id: "vlt-" + String(log.events.length + 1).padStart(8, "0"),
        type: spec.type,
        recordId: typeof spec.recordId === "string" ? spec.recordId : null,
        at: at,
        payload: isObject(spec.payload) ? clone(spec.payload) : {},
        previousHash: log.head,
        idempotencyKey: idempotencyKey
      };
      event.hash = hash(event);
      event.id += "-" + event.hash.slice(0, 12);
      /* The ID participates in its hash, so compute the final digest again. */
      delete event.hash;
      event.hash = hash(event);
      return event;
    }
    function emptyLog() {
      return { schema: SCHEMA, version: 1, createdAt: new Date().toISOString(),
        events: [], length: 0, head: GENESIS };
    }
    function readLog() {
      var raw = readRaw(EVENT_KEY);
      return { raw: raw, log: parseRaw(raw, EVENT_KEY) };
    }
    function ensure() {
      try {
        if (!storage) return { ok: false, reason: "Vault event storage unavailable." };
        var current = readLog();
        if (current.log) {
          var verified = validateLog(current.log);
          var projectionRaw = readRaw(PROJECTION_KEY);
          var projection = null, projectionMatches = false;
          if (projectionRaw !== null && projectionRaw !== undefined) {
            try {
              projection = JSON.parse(projectionRaw);
              if (Array.isArray(projection)) {
                validateRecordList(projection);
                projectionMatches = stable(projection) === stable(verified.projection);
              }
            } catch (projectionError) {
              projectionMatches = false;
            }
          }
          var restoredProjection = !projectionMatches;
          if (restoredProjection &&
              projectionRaw !== null && projectionRaw !== undefined) {
            /* Preserve every mismatched projection before rebuilding from the
               verified journal, including valid-JSON tampering and invalid
               shapes. A failed quarantine leaves the old projection intact. */
            var preservedProjection = preserveProjection(projectionRaw);
            if (!preservedProjection.ok)
              return { ok: false, reason: "Vault projection mismatch could not be preserved; " +
                preservedProjection.reason + " Original projection remains untouched." };
          }
          if (restoredProjection) {
            var expectedProjection = JSON.stringify(verified.projection);
            if (!writeRawVerified(PROJECTION_KEY, expectedProjection))
              return { ok: false, reason: "Vault projection rebuild could not be verified." };
          }
          return { ok: true, log: current.log, projection: verified.projection,
            restoredProjection: restoredProjection };
        }
        var legacyRaw = readRaw(PROJECTION_KEY);
        var legacy = parseRaw(legacyRaw, PROJECTION_KEY);
        var log = emptyLog();
        var baseline;
        if (legacyRaw === null || legacyRaw === undefined) {
          baseline = createEvent(log, {
            type: "vault.initialized", at: log.createdAt,
            idempotencyKey: "vault-initialized-v1",
            payload: { source: "empty-offline-vault" }
          });
        } else {
          validateRecordList(legacy);
          baseline = createEvent(log, {
            type: "vault.legacy-baseline-imported", at: log.createdAt,
            idempotencyKey: "legacy-baseline-v1",
            payload: {
              records: legacy,
              source: "oddity-intelligence-vault-v1",
              migration: "one-time-baseline-import",
              historicalEventsFabricated: false,
              legacyFiledAtPreserved: true
            }
          });
        }
        log.events.push(baseline);
        log.length = log.events.length;
        log.head = baseline.hash;
        var saved = JSON.stringify(log);
        if (!writeRawVerified(EVENT_KEY, saved))
          return { ok: false, reason: "Vault event-log migration could not be verified." };
        var projection = replayEvents(log.events);
        if (!writeRawVerified(PROJECTION_KEY, JSON.stringify(projection))) {
          assertMutationAllowed();
          storage.removeItem(EVENT_KEY);
          if (storage.getItem(EVENT_KEY) !== null)
            throw new Error("Vault event-log migration rollback did not verify.");
          return { ok: false, reason: "Legacy projection migration could not be verified." };
        }
        return { ok: true, log: log, projection: projection, migrated: true };
      } catch (error) {
        return { ok: false, reason: errorText(error) };
      }
    }

    function commitBatch(specs, extraWrites) {
      extraWrites = Array.isArray(extraWrites) ? extraWrites : [];
      specs = Array.isArray(specs) ? specs : (specs ? [specs] : []);
      var ready = ensure();
      if (!ready.ok) return ready;
      try {
        var current = readLog();
        if (!current.log) throw new Error("Vault event log disappeared before commit.");
        var checked = validateLog(current.log);
        var beforeHead = checked.head;
        var candidate = clone(current.log);
        var appended = [];
        specs.forEach(function (spec) {
          var event = createEvent(candidate, spec);
          if (!event) return; /* exact idempotent replay is a no-op */
          candidate.events.push(event);
          candidate.length = candidate.events.length;
          candidate.head = event.hash;
          appended.push(event);
        });
        var projected = replayEvents(candidate.events);
        var candidateRaw = JSON.stringify(candidate);
        var projectionRaw = JSON.stringify(projected);
        var writes = [
          { key: EVENT_KEY, raw: candidateRaw },
          { key: PROJECTION_KEY, raw: projectionRaw }
        ];
        extraWrites.forEach(function (item) {
          if (!isObject(item) || typeof item.key !== "string" ||
              item.key === EVENT_KEY || item.key === PROJECTION_KEY)
            throw new Error("Extra atomic write contains an invalid or protected key.");
          writes.push({ key: item.key,
            raw: typeof item.raw === "string" ? item.raw : JSON.stringify(item.value) });
        });
        var snapshotItems = snapshot(writes.map(function (item) { return item.key; }));
        /* Optimistic head check detects stale multi-tab writers before writes. */
        var latest = readLog();
        if (!latest.log || validateLog(latest.log).head !== beforeHead)
          return { ok: false, reason: "Concurrent Vault writer detected; reload before retrying." };
        var failed = false, writeFailure = null;
        for (var i = 0; i < writes.length; i++) {
          try {
            if (!writeRawVerified(writes[i].key, writes[i].raw)) {
              failed = true;
              writeFailure = "write/read-back verification failed for " + writes[i].key;
              break;
            }
          } catch (error) {
            failed = true;
            writeFailure = "write threw for " + writes[i].key + ": " + errorText(error);
            break;
          }
        }
        if (failed) {
          var rollback = restore(snapshotItems);
          return { ok: false, reason: "Atomic event/projection persistence failed; " +
            (writeFailure ? writeFailure + "; " : "") +
            (rollback.length ? "rollback incomplete: " + rollback.join(", ")
              : "previous state was restored") + "." };
        }
        var verify = readLog();
        if (!verify.log || validateLog(verify.log).head !== candidate.head)
          return { ok: false, reason: "Post-write event head mismatch; reload required." };
        return {
          ok: true, persisted: true,
          appended: appended.length,
          events: appended,
          head: candidate.head,
          length: candidate.length,
          records: clone(projected),
          record: specs.length && specs[specs.length - 1].recordId
            ? clone(findRecord(projected, specs[specs.length - 1].recordId)) : null
        };
      } catch (error) {
        return { ok: false, reason: errorText(error) };
      }
    }
    function append(spec, extraWrites) {
      return commitBatch([spec], extraWrites);
    }
    function initializeFrom(records, options) {
      options = isObject(options) ? options : {};
      try {
        var current = readLog();
        if (current.log) return ensure();
        validateRecordList(records);
        var log = emptyLog();
        var event = createEvent(log, {
          type: "vault.legacy-baseline-imported",
          at: options.at || log.createdAt,
          idempotencyKey: "recovered-baseline-v1",
          payload: {
            records: clone(records),
            source: options.source || "verified-local-recovery",
            migration: "one-time-baseline-import",
            historicalEventsFabricated: false,
            legacyFiledAtPreserved: true,
            originalProjectionQuarantined: options.originalProjectionQuarantined === true
          }
        });
        log.events.push(event);
        log.length = 1;
        log.head = event.hash;
        var projection = replayEvents(log.events);
        var writes = [
          { key: EVENT_KEY, raw: JSON.stringify(log) },
          { key: PROJECTION_KEY, raw: JSON.stringify(projection) }
        ];
        var before = snapshot(writes.map(function (item) { return item.key; }));
        for (var i = 0; i < writes.length; i++) {
          if (!writeRawVerified(writes[i].key, writes[i].raw)) {
            var failed = restore(before);
            return { ok: false, reason: "Recovered Vault baseline could not be persisted." +
              (failed.length ? " Rollback incomplete: " + failed.join(", ") : "") };
          }
        }
        return { ok: true, migrated: true, log: log, projection: projection };
      } catch (error) {
        return { ok: false, reason: errorText(error) };
      }
    }
    function query() {
      var ready = ensure();
      if (!ready.ok) throw new Error("Vault event projection unavailable: " + ready.reason);
      return clone(ready.projection);
    }
    function events(filter) {
      filter = isObject(filter) ? filter : {};
      var ready = ensure();
      if (!ready.ok) throw new Error("Vault event history unavailable: " + ready.reason);
      return clone(ready.log.events.filter(function (event) {
        return (!filter.recordId || event.recordId === filter.recordId) &&
          (!filter.type || event.type === filter.type) &&
          (!filter.fromSeq || event.seq >= filter.fromSeq) &&
          (!filter.toSeq || event.seq <= filter.toSeq);
      }));
    }
    function recordHistory(recordId) {
      var ready = ensure();
      if (!ready.ok) throw new Error("Vault event history unavailable: " + ready.reason);
      return clone(ready.log.events.filter(function (event) {
        return event.recordId === recordId;
      }));
    }
    function replay() {
      var ready = ensure();
      if (!ready.ok) return ready;
      return { ok: true, records: clone(replayEvents(ready.log.events)),
        eventCount: ready.log.events.length, head: ready.log.head };
    }
    function verify() {
      try {
        var ready = ensure();
        if (!ready.ok) return ready;
        var checked = validateLog(ready.log);
        return { ok: true, schema: SCHEMA, version: VERSION,
          eventCount: checked.length, head: checked.head,
          projectionRecords: checked.projection.length,
          replayMatchesProjection: stable(checked.projection) === stable(ready.projection) };
      } catch (error) { return { ok: false, reason: errorText(error) }; }
    }
    function exportState() {
      var ready = ensure();
      if (!ready.ok) return ready;
      return { ok: true, export: clone(ready.log), projection: clone(ready.projection),
        note: "Append-only Vault events and their deterministic projection; event hashes are local tamper-evidence, not signatures." };
    }

    return {
      VERSION: VERSION, SCHEMA: SCHEMA, EVENT_KEY: EVENT_KEY,
      PROJECTION_KEY: PROJECTION_KEY, MAX_EVENTS: MAX_EVENTS,
      ensure: ensure, initializeFrom: initializeFrom,
      commitBatch: commitBatch, append: append,
      query: query, events: events, recordHistory: recordHistory,
      replay: replay, verify: verify, exportState: exportState,
      stableStringify: stable
    };
  }

  var api = { VERSION: VERSION, SCHEMA: SCHEMA, createStore: createStore };
  root.ApexVaultEventStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
