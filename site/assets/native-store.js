"use strict";
/* AVX-EXEC-01 first offline-native milestone.
   Store → restart (serialize/reload) → retrieve → provenance →
   investigation → outcome, entirely local, AI optional/absent.
   Append-only history; outcomes never rewrite the original record.

   RSI Step 1 storage hardening (2026-12-28): corrupt is never
   empty — unparseable, tampered, or unknown/newer-schema bytes
   are a distinct corrupt/unsupported-version state, preserved
   byte-exactly in a numbered quarantine slot (KEY.corrupt,
   KEY.corrupt.2 … KEY.corrupt.100, never overwriting different
   bytes) and refused, never silently replaced. Saves are
   compare-and-swap against the exact bytes this adapter last
   loaded/wrote (via ApexAtomicStore when loaded, under its
   cooperative writer lease on KEY — recon-C: rival lease is a
   merge-retry conflict, corrupt lease fails closed unwritten;
   checked read-back with no lease otherwise): a rival tab's
   write is merged by record id on conflict, or refused loudly
   when the same record diverged — never silently lost.
   localStorage has no true atomic CAS; the residual race
   window is the one documented in atomic-store.js. */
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
  function stable(v){ if(Array.isArray(v)) return "["+v.map(stable).join(",")+"]";
    if(v&&typeof v==="object") return "{"+Object.keys(v).sort().map(function(k){return JSON.stringify(k)+":"+stable(v[k]);}).join(",")+"}";
    return JSON.stringify(v); }
  function canonical(r) {
    var c=JSON.parse(JSON.stringify(r)); delete c.integrity;
    return stable(c);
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
    next.integrity = hash(canonical(next)); return next;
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
    next.integrity = hash(canonical(next)); return next;
  }
  function retrieve(records, query) {
    var q = text(query).toLowerCase();
    return (records || []).filter(function (r) {
      return verifyRecord(r) && (!q || (r.title + " " + r.claim).toLowerCase().indexOf(q) >= 0);
    });
  }
  function storeError(code, message, extra) {
    var e = new Error(message); e.code = code;
    if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; });
    return e;
  }
  /* Classify stored bytes without touching storage. Absent (null)
     and present-but-empty ("", the delete fallback other stores
     write) are empty; anything else that is not a valid record
     list is corrupt, and a recognisable envelope from an
     unknown/newer schema is unsupported-version. Both refuse. */
  function classifyRaw(raw) {
    if (raw === null || raw === undefined || raw === "")
      return { status: "empty", records: [] };
    var parsed;
    try { parsed = JSON.parse(raw); }
    catch (e) { return { status: "corrupt", records: null,
      reason: "unparseable JSON" }; }
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      var version = parsed.version !== undefined ? parsed.version
        : parsed.schemaVersion;
      if (version !== undefined && version !== VERSION && version !== 1)
        return { status: "unsupported-version", records: null,
          reason: "unknown schema version " + JSON.stringify(version) };
      if (version === VERSION && Array.isArray(parsed.records))
        parsed = parsed.records;
      else return { status: "corrupt", records: null,
        reason: "stored value is not a record list" };
    }
    if (!Array.isArray(parsed) ||
        parsed.some(function (r) { return !verifyRecord(r); }))
      return { status: "corrupt", records: null,
        reason: "records failing integrity check" };
    return { status: parsed.length ? "ok" : "empty", records: parsed };
  }
  function atomicMod() {
    var a = root.ApexAtomicStore;
    return (a && typeof a.compareAndSwap === "function") ? a : null;
  }
  /* Byte-exact numbered quarantine: first free slot wins, a slot
     already holding identical bytes is reused, different bytes
     are never overwritten. CAS-claimed when atomic-store is
     loaded. Returns the slot key, or null when no slot could be
     claimed (main key is still left untouched by callers). */
  function quarantine(storage, raw) {
    for (var n = 1; n <= 100; n++) {
      var qk = KEY + ".corrupt" + (n === 1 ? "" : "." + n);
      var existing;
      try { existing = storage.getItem(qk); }
      catch (e) { continue; /* unreadable slot: never overwrite unknown bytes */ }
      if (existing === raw) return qk;
      if (existing !== null && existing !== undefined && existing !== "")
        continue;
      var atomic = atomicMod();
      if (atomic) {
        var result = atomic.compareAndSwap(storage,
          { key: qk, expected: existing == null ? null : "", value: raw });
        if (result.ok) return qk;
        if (result.conflict) {
          if (result.actualValue === raw) return qk;
          continue;
        }
        return null;
      }
      try {
        var current = storage.getItem(qk);
        if (current === raw) return qk;
        if (current !== null && current !== undefined && current !== "")
          continue;
        storage.setItem(qk, raw);
        if (storage.getItem(qk) === raw) return qk;
      } catch (e2) { return null; }
    }
    return null;
  }
  /* Three-way merge by id against the baseline both writers
     started from. A side that changed a record the other side
     left alone wins that record; additions on either side are
     kept; both sides changing the same record differently (or
     one deleting what the other changed) is a divergence the
     caller must surface — merging never picks a winner silently. */
  function mergeRecords(baseline, rival, incoming) {
    function index(list) {
      var m = {};
      (list || []).forEach(function (r) { m[r.id] = r; });
      return m;
    }
    var b = index(baseline), r = index(rival), i = index(incoming);
    var ids = {}, order = [], diverged = [], out = [];
    [baseline, rival, incoming].forEach(function (list) {
      (list || []).forEach(function (rec) {
        if (!ids[rec.id]) { ids[rec.id] = 1; order.push(rec.id); }
      });
    });
    order.forEach(function (id) {
      var base = b[id], theirs = r[id], mine = i[id];
      var same = function (x, y) {
        return (!x && !y) || (x && y && canonical(x) === canonical(y));
      };
      if (same(theirs, mine)) { if (mine) out.push(mine); return; }
      if (same(base, theirs)) { if (mine) out.push(mine); return; }
      if (same(base, mine)) { if (theirs) out.push(theirs); return; }
      diverged.push(id);
      if (theirs) out.push(theirs); /* rival preserved on refusal */
    });
    return { records: out, diverged: diverged };
  }
  function storageAdapter(storage) {
    /* Exact bytes this adapter last loaded or wrote: the CAS
       expectation. undefined = never loaded, so a save must not
       blindly replace state it has never seen. */
    var lastRaw;
    function readRaw() {
      var raw = storage.getItem(KEY);
      return raw === undefined ? null : raw;
    }
    function refuseCorrupt(raw, classified) {
      var qk = quarantine(storage, raw);
      throw storeError(
        classified.status === "unsupported-version"
          ? "native-store-unsupported-version" : "native-store-corrupt",
        "native store " + classified.status + " (" + classified.reason +
        ") — " + (qk ? "quarantined byte-exactly at " + qk
                      : "quarantine FAILED, bytes left in place") +
        ", refusing silent overwrite",
        { status: classified.status, quarantineKey: qk });
    }
    function loadState() {
      var raw;
      try { raw = readRaw(); }
      catch (e) {
        throw storeError("native-store-read-failed",
          "native store could not be read (" + e.message +
          "); treating it as unknown, never as empty");
      }
      var classified = classifyRaw(raw);
      if (classified.status === "corrupt" ||
          classified.status === "unsupported-version")
        refuseCorrupt(raw, classified);
      lastRaw = raw;
      return { status: classified.status, records: classified.records };
    }
    /* CAS write of `serialized` over exactly `expectedRaw`.
       Returns {ok} / {conflict, actualRaw} / throws on persist
       failure so the caller surfaces it same-interaction. */
    function casWrite(expectedRaw, serialized) {
      var atomic = atomicMod();
      if (atomic) {
        var casSpec = { key: KEY, expected: expectedRaw,
          value: serialized };
        var result;
        if (typeof atomic.withWriteLease === "function") {
          var leased = atomic.withWriteLease(storage,
            { key: KEY, owner: "apex-native-store", ttlMs: 5000 },
            function () {
              return atomic.compareAndSwap(storage, casSpec);
            });
          if (!leased.ok) {
            if (leased.reason === "lease-held" ||
                leased.reason === "lease-race") {
              var currentRaw;
              try { currentRaw = readRaw(); }
              catch (e) { currentRaw = expectedRaw; }
              return { ok: false, conflict: true, lease: true,
                actualRaw: currentRaw };
            }
            throw storeError("native-store-persist-failed",
              "native store save failed: writer lease refused (" +
              leased.reason +
              (leased.error ? ": " + leased.error : "") +
              "); the record was NOT stored, nothing overwritten" +
              (leased.reason === "lease-corrupt"
                ? " — corrupt lease left untouched" : "") +
              (leased.uncertain ? " — persistence UNVERIFIED" : ""));
          }
          result = leased.value;
          if (result.ok && !leased.leaseReleased)
            result.leaseReleaseFailed = true;
        } else {
          result = atomic.compareAndSwap(storage, casSpec);
        }
        if (result.ok) return { ok: true };
        if (result.conflict)
          return { ok: false, conflict: true,
            actualRaw: result.actualValue === undefined
              ? null : result.actualValue };
        throw storeError("native-store-persist-failed",
          "native store save failed (" + result.reason + "): " +
          (result.error || "unknown storage error") +
          (result.uncertain ? " — persistence UNVERIFIED" : ""));
      }
      var current;
      try { current = readRaw(); }
      catch (e) {
        throw storeError("native-store-persist-failed",
          "native store unreadable before save (" + e.message +
          "); nothing written");
      }
      if (current !== expectedRaw)
        return { ok: false, conflict: true, actualRaw: current };
      try { storage.setItem(KEY, serialized); }
      catch (e2) {
        throw storeError("native-store-persist-failed",
          "native store save failed (" + e2.message +
          "); the record was NOT stored");
      }
      var back;
      try { back = readRaw(); }
      catch (e3) {
        throw storeError("native-store-persist-failed",
          "native store save reported success but read-back failed (" +
          e3.message + "); persistence is UNVERIFIED");
      }
      if (back !== serialized)
        return { ok: false, conflict: true, actualRaw: back };
      return { ok: true };
    }
    return {
      loadState: loadState,
      load: function () { return loadState().records; },
      /* Cross-tab-safe save. With a known baseline the write is
         CAS over the loaded bytes; on conflict the rival state
         is reloaded and merged by id (append-only store: union,
         divergence refused), then retried. Without a baseline
         (never loaded) existing unseen records are merged in
         rather than silently replaced, unless the caller passes
         {replace:true, expectedRaw} for an explicit owner
         replace. Returns the records actually stored. */
      save: function (records, opts) {
        opts = opts || {};
        records = records || [];
        records.forEach(function (r) {
          if (!verifyRecord(r)) throw new Error("refusing to store record failing integrity: " + (r && r.id));
        });
        var expectedRaw, toWrite = records, baseline = [];
        if (opts.replace === true) {
          if (!Object.prototype.hasOwnProperty.call(opts, "expectedRaw"))
            throw new Error("explicit replace requires expectedRaw (the bytes being replaced)");
          expectedRaw = opts.expectedRaw;
        } else if (lastRaw !== undefined) {
          expectedRaw = lastRaw;
          baseline = classifyRaw(lastRaw).records || [];
        } else {
          var seen = loadState(); /* throws on corrupt; sets lastRaw */
          expectedRaw = lastRaw;
          baseline = seen.records;
          if (seen.records.length) {
            /* Never saw this state: union with it (baseline empty
               for the merge, so an id collision with different
               content diverges instead of overwriting). */
            var merged0 = mergeRecords([], seen.records, records);
            if (merged0.diverged.length)
              throw storeError("native-store-conflict",
                "native store save refused: record(s) " +
                merged0.diverged.join(", ") +
                " already stored with different content; nothing overwritten",
                { divergedIds: merged0.diverged });
            toWrite = merged0.records;
            baseline = seen.records;
          }
        }
        for (var attempt = 0; attempt < 4; attempt++) {
          var serialized = JSON.stringify(toWrite);
          var outcome = casWrite(expectedRaw, serialized);
          if (outcome.ok) { lastRaw = serialized; return toWrite; }
          if (opts.replace === true)
            throw storeError("native-store-conflict",
              "native store replace conflict: the store changed " +
              "since expectedRaw was read; nothing overwritten");
          /* Rival write: reload, three-way merge, retry. Corrupt
             rival bytes refuse via loadState's quarantine path. */
          var rival = loadState();
          var merged = mergeRecords(baseline, rival.records, toWrite);
          if (merged.diverged.length)
            throw storeError("native-store-conflict",
              "native store save conflict: record(s) " +
              merged.diverged.join(", ") +
              " changed in another tab with different content; " +
              "rival version preserved, this save NOT applied",
              { divergedIds: merged.diverged });
          toWrite = merged.records;
          baseline = rival.records;
          expectedRaw = lastRaw;
        }
        throw storeError("native-store-conflict",
          "native store save kept conflicting with another tab; " +
          "this save was NOT applied and nothing was overwritten");
      },
      exportJson: function (records) {
        (records || []).forEach(function (r) {
          if (!verifyRecord(r))
            throw storeError("native-store-corrupt",
              "export refused: record failing integrity: " + (r && r.id));
        });
        return JSON.stringify({ version: VERSION, exportedAt: new Date().toISOString(),
          records: records || [] }, null, 2);
      },
      /* Export what is actually stored; refuses over corrupt or
         unsupported-version bytes instead of exporting emptiness. */
      exportStoredJson: function () {
        return this.exportJson(loadState().records);
      },
      importJson: function (json) {
        var parsed = JSON.parse(json);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          var version = parsed.version !== undefined ? parsed.version
            : parsed.schemaVersion;
          if (version !== undefined && version !== VERSION && version !== 1)
            throw storeError("native-store-unsupported-version",
              "import refused: unknown native-store schema version " +
              JSON.stringify(version) + " (this build reads " + VERSION + ")");
        }
        var records = Array.isArray(parsed) ? parsed : parsed.records;
        if (!Array.isArray(records) || records.some(function (r) { return !verifyRecord(r); }))
          throw new Error("import refused: invalid or tampered native records");
        return records;
      }
    };
  }
  var api = { VERSION: VERSION, KEY: KEY, createRecord: createRecord,
    verifyRecord: verifyRecord, addInvestigationStep: addInvestigationStep,
    recordOutcome: recordOutcome, retrieve: retrieve, storageAdapter: storageAdapter,
    classifyRaw: classifyRaw };
  root.ApexNativeStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
