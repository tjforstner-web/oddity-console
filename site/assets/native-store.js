"use strict";
/* AVX-EXEC-01 first offline-native milestone.
   Store → restart (serialize/reload) → retrieve → provenance →
   investigation → outcome, entirely local, AI optional/absent.
   Append-only investigation/outcome history; corrections retain prior evidence. */
(function (root) {
  var VERSION = "native-store-v2-2026-12-30";
  var KEY = "apexvoidx.native-store.v1";
  var WRITE_LOCK_NAME = "apexvoidx.native-store.write.v1";
  var MAX_RECORDS = 10000;
  var MAX_STORE_BYTES = 2 * 1024 * 1024;
  var MAX_QUARANTINE_ARCHIVES = 1000;
  function text(v) { return String(v == null ? "" : v).trim(); }
  function validTimestamp(value) {
    if (typeof value !== "string") return false;
    var match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|([+-])(\d{2}):(\d{2}))$/.exec(value);
    if (!match) return false;
    var year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    var hour = Number(match[4]), minute = Number(match[5]), second = Number(match[6]);
    var leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    var days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (year < 1 || month < 1 || month > 12 || day < 1 ||
        day > days[month - 1] || hour > 23 || minute > 59 || second > 59)
      return false;
    if (match[9] && (Number(match[10]) > 23 || Number(match[11]) > 59))
      return false;
    return isFinite(Date.parse(value));
  }
  function slug(s) { return text(s).toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "").slice(0, 64) || "record"; }
  function hash(s) { // Legacy v1 FNV-1a tag; not a full-record integrity proof.
    var h = 0x811c9dc5; s = String(s);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ("0000000" + h.toString(16)).slice(-8);
  }
  function utf8Bytes(value) {
    var out = [], s = String(value);
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      if (code >= 0xd800 && code <= 0xdbff && i + 1 < s.length) {
        var low = s.charCodeAt(i + 1);
        if (low >= 0xdc00 && low <= 0xdfff) {
          code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
          i++;
        }
      }
      if (code < 0x80) out.push(code);
      else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 63));
      else if (code < 0x10000)
        out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
      else out.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 63),
        0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
    }
    return out;
  }
  function canonicalValue(value, ancestors, depth) {
    if (depth > 64) throw new Error("record nesting exceeds integrity limit");
    if (value === null) return "null";
    var kind = typeof value;
    if (kind === "string" || kind === "boolean") return JSON.stringify(value);
    if (kind === "number") {
      if (!isFinite(value)) throw new Error("non-finite record number");
      return JSON.stringify(value);
    }
    if (kind !== "object") throw new Error("unsupported value in integrity record");
    if (ancestors.indexOf(value) >= 0) throw new Error("cyclic integrity record");
    if (Object.getOwnPropertySymbols && Object.getOwnPropertySymbols(value).length)
      throw new Error("symbol properties are not supported in integrity records");
    var nextAncestors = ancestors.concat([value]);
    if (Array.isArray(value)) {
      var arrayKeys = Object.keys(value);
      if (arrayKeys.length !== value.length)
        throw new Error("sparse or extended array in integrity record");
      var items = [];
      for (var i = 0; i < value.length; i++) {
        var arrayDescriptor = Object.getOwnPropertyDescriptor(value, String(i));
        if (!arrayDescriptor || !Object.prototype.hasOwnProperty.call(arrayDescriptor, "value"))
          throw new Error("accessor array item in integrity record");
        items.push(canonicalValue(arrayDescriptor.value, nextAncestors, depth + 1));
      }
      return "[" + items.join(",") + "]";
    }
    var prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null)
      throw new Error("non-plain object in integrity record");
    var keys = Object.keys(value).sort(), fields = [];
    keys.forEach(function (key) {
      var descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, "value"))
        throw new Error("accessor property in integrity record");
      fields.push(JSON.stringify(key) + ":" +
        canonicalValue(descriptor.value, nextAncestors, depth + 1));
    });
    return "{" + fields.join(",") + "}";
  }
  function canonicalV2(record) {
    if (!record || typeof record !== "object" || Array.isArray(record))
      throw new Error("record must be an object");
    if (Object.getOwnPropertySymbols && Object.getOwnPropertySymbols(record).length)
      throw new Error("symbol properties are not supported in integrity records");
    var keys = Object.keys(record).filter(function (key) {
      return key !== "integrity";
    }).sort();
    var fields = [];
    keys.forEach(function (key) {
      var descriptor = Object.getOwnPropertyDescriptor(record, key);
      if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, "value"))
        throw new Error("accessor property in integrity record");
      fields.push(JSON.stringify(key) + ":" +
        canonicalValue(descriptor.value, [record], 1));
    });
    return "{" + fields.join(",") + "}";
  }
  function sha256(value) {
    var bytes = utf8Bytes(value);
    var bitLength = bytes.length * 8;
    var highBits = Math.floor(bitLength / 0x100000000) >>> 0;
    var lowBits = bitLength >>> 0;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    bytes.push((highBits >>> 24) & 255, (highBits >>> 16) & 255,
      (highBits >>> 8) & 255, highBits & 255,
      (lowBits >>> 24) & 255, (lowBits >>> 16) & 255,
      (lowBits >>> 8) & 255, lowBits & 255);
    var k = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    var h = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,
      0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    function rotateRight(x, n) { return (x >>> n) | (x << (32 - n)); }
    for (var offset = 0; offset < bytes.length; offset += 64) {
      var w = new Array(64);
      for (var t = 0; t < 16; t++) {
        var j = offset + t * 4;
        w[t] = ((bytes[j] << 24) | (bytes[j + 1] << 16) |
          (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0;
      }
      for (var n = 16; n < 64; n++) {
        var x = w[n - 15], y = w[n - 2];
        var s0 = rotateRight(x, 7) ^ rotateRight(x, 18) ^ (x >>> 3);
        var s1 = rotateRight(y, 17) ^ rotateRight(y, 19) ^ (y >>> 10);
        w[n] = (w[n - 16] + s0 + w[n - 7] + s1) >>> 0;
      }
      var a=h[0],b=h[1],c=h[2],d=h[3],e=h[4],g=h[6],f=h[5],hh=h[7];
      for (var round = 0; round < 64; round++) {
        var big1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
        var choose = (e & f) ^ (~e & g);
        var temp1 = (hh + big1 + choose + k[round] + w[round]) >>> 0;
        var big0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
        var majority = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (big0 + majority) >>> 0;
        hh=g; g=f; f=e; e=(d+temp1)>>>0;
        d=c; c=b; b=a; a=(temp1+temp2)>>>0;
      }
      h[0]=(h[0]+a)>>>0; h[1]=(h[1]+b)>>>0;
      h[2]=(h[2]+c)>>>0; h[3]=(h[3]+d)>>>0;
      h[4]=(h[4]+e)>>>0; h[5]=(h[5]+f)>>>0;
      h[6]=(h[6]+g)>>>0; h[7]=(h[7]+hh)>>>0;
    }
    return h.map(function (word) {
      return ("00000000" + word.toString(16)).slice(-8);
    }).join("");
  }
  function sealRecord(record) {
    if (record && record.integrityVersion === 2)
      record.integrity = sha256(canonicalV2(record));
    else record.integrity = hash(canonical(record));
    return record;
  }
  function canonical(r) {
    if (!r || typeof r !== "object" || Array.isArray(r))
      throw new Error("record must be an object");
    var provenance = r.provenance;
    if (!provenance || typeof provenance !== "object" || Array.isArray(provenance))
      throw new Error("record provenance must be an object");
    return [r.id, r.title, r.claim, r.createdAt, r.origin, provenance.source,
      provenance.locator, provenance.capturedAt].join("|");
  }
  function createRecord(input, opts) {
    input = input || {}; opts = opts || {};
    var title = text(input.title), claim = text(input.claim);
    if (title.length < 4) throw new Error("title must be substantive");
    if (claim.length < 12) throw new Error("claim must be substantive");
    var createdAt = Object.prototype.hasOwnProperty.call(opts, "now")
      ? opts.now : new Date().toISOString();
    if (!validTimestamp(createdAt))
      throw new Error("createdAt must be a valid RFC 3339 timestamp with an explicit timezone");
    var provenance = {
      source: text(input.source) || "owner-entry",
      locator: text(input.locator) || "local",
      capturedAt: text(input.capturedAt) || createdAt,
      evidenceRefs: Array.isArray(input.evidenceRefs) ? input.evidenceRefs.map(text).filter(Boolean) : [] };
    if (!validTimestamp(provenance.capturedAt))
      throw new Error("provenance capturedAt must be a valid RFC 3339 timestamp with an explicit timezone");

    var record = { id: slug(title) + "-" + hash(title + claim + createdAt),
      title: title, claim: claim, createdAt: createdAt,
      origin: "native-core", aiUsed: false, integrityVersion: 2,
      provenance: provenance,
      investigation: { status: "open", steps: [] }, outcome: null, outcomes: [],
      history: [{ at: createdAt, event: "stored", note: "offline-native store" }] };
    record.integrity = sha256(canonicalV2(record));
    return record;
  }
  function verifyRecord(r) {
    /* Total predicate for both legacy v1 and full-record SHA-256 v2 records. */
    try {
      if (!r || typeof r !== "object" || Array.isArray(r)) return false;
      if (typeof r.id !== "string" || typeof r.title !== "string" ||
          typeof r.claim !== "string" || typeof r.createdAt !== "string" ||
          r.origin !== "native-core" || r.aiUsed !== false) return false;
      var provenance = r.provenance;
      if (!provenance || typeof provenance !== "object" || Array.isArray(provenance))
        return false;
      if (typeof provenance.source !== "string" ||
          typeof provenance.locator !== "string" ||
          typeof provenance.capturedAt !== "string" ||
          typeof r.integrity !== "string") return false;
      if (r.integrityVersion === 2)
        return /^[0-9a-f]{64}$/i.test(r.integrity) &&
          r.integrity === sha256(canonicalV2(r));
      if (r.integrityVersion !== undefined && r.integrityVersion !== 1)
        return false;
      return /^[0-9a-f]{8}$/i.test(r.integrity) &&
        r.integrity === hash(canonical(r));
    } catch (e) {
      /* Malformed nested values, accessors and proxies are untrusted input. */
      return false;
    }
  }
  function assertTimestampFollowsHistory(record, at, label) {
    var history = Array.isArray(record.history) ? record.history : [];
    var previousAt = history.length && history[history.length - 1]
      ? history[history.length - 1].at : record.createdAt;
    if (!validTimestamp(previousAt))
      throw new Error("existing event history has an invalid timestamp; refusing to append " + label);
    if (Date.parse(at) < Date.parse(previousAt))
      throw new Error(label + " cannot predate the latest recorded event");
    if (record.outcome && record.outcome.recordedAt) {
      if (!validTimestamp(record.outcome.recordedAt))
        throw new Error("existing outcome has an invalid timestamp; refusing to append " + label);
      if (Date.parse(at) < Date.parse(record.outcome.recordedAt))
        throw new Error(label + " cannot predate the latest recorded outcome");
    }
  }
  function addInvestigationStep(record, step, opts) {
    if (!verifyRecord(record)) throw new Error("record integrity check failed");
    step = text(step); if (step.length < 8) throw new Error("investigation step must be substantive");
    var at = opts && Object.prototype.hasOwnProperty.call(opts, "now")
      ? opts.now : new Date().toISOString();
    if (!validTimestamp(at))
      throw new Error("investigation step timestamp must be a valid RFC 3339 timestamp with an explicit timezone");
    assertTimestampFollowsHistory(record, at, "investigation step");
    var next = JSON.parse(JSON.stringify(record));
    next.investigation.status = "investigating";
    next.investigation.steps.push({ at: at, step: step });
    next.history.push({ at: at, event: "investigation-step", note: step });
    sealRecord(next);
    return next;
  }
  function recordOutcome(record, outcome, opts) {
    if (!verifyRecord(record)) throw new Error("record integrity check failed");
    outcome = outcome || {};
    var result = text(outcome.result), evidence = text(outcome.evidence);
    if (["supported", "contradicted", "unresolved"].indexOf(result) < 0)
      throw new Error("outcome result must be supported, contradicted or unresolved");
    if (evidence.length < 12) throw new Error("outcome requires substantive evidence");
    var at = opts && Object.prototype.hasOwnProperty.call(opts, "now")
      ? opts.now : new Date().toISOString();
    if (!validTimestamp(at))
      throw new Error("outcome timestamp must be a valid RFC 3339 timestamp with an explicit timezone");
    assertTimestampFollowsHistory(record, at, "outcome");
    var next = JSON.parse(JSON.stringify(record));
    var previousOutcome = next.outcome
      ? JSON.parse(JSON.stringify(next.outcome)) : null;
    if (!Array.isArray(next.outcomes)) next.outcomes = [];
    if (previousOutcome && (!next.outcomes.length ||
        JSON.stringify(next.outcomes[next.outcomes.length - 1]) !== JSON.stringify(previousOutcome)))
      next.outcomes.push(previousOutcome);
    var correctionReason = text(outcome.correctionReason);
    if (previousOutcome && correctionReason.length < 12)
      throw new Error("outcome correction requires a substantive correctionReason");
    var entry = { result: result, evidence: evidence, recordedAt: at,
      executedCheck: outcome.executedCheck === true };
    if (previousOutcome) entry.correctionReason = correctionReason;
    next.outcomes.push(entry);
    next.outcome = entry;
    next.investigation.status = "closed";
    var historyEvent = { at: at,
      event: previousOutcome ? "outcome-correction" : "outcome",
      note: result, outcome: JSON.parse(JSON.stringify(entry)) };
    if (previousOutcome) {
      historyEvent.previousOutcome = previousOutcome;
      historyEvent.correctionReason = correctionReason;
    }
    next.history.push(historyEvent);
    sealRecord(next);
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
    var writerLockDepth = 0;

    function fail(message, cause) {
      var error = new Error(message);
      if (cause) error.cause = cause;
      return error;
    }
    function assertWriteAccess() {
      if (root && root.window === root) {
        var locks = root.navigator && root.navigator.locks;
        if (!locks || typeof locks.request !== "function")
          throw fail("Native Store writes are disabled because this browser does not expose the Web Locks API; use a supported browser to protect cross-tab storage integrity");
        if (writerLockDepth < 1)
          throw fail("Native Store write refused outside its origin-wide exclusive writer lock");
      }
    }
    function writeExclusive(operation) {
      if (typeof operation !== "function")
        return Promise.reject(fail("exclusive writer operation must be a function"));
      if (!(root && root.window === root)) {
        try { return Promise.resolve(operation()); }
        catch (e) { return Promise.reject(e); }
      }
      var locks = root.navigator && root.navigator.locks;
      if (!locks || typeof locks.request !== "function")
        return Promise.reject(fail("Native Store writes are disabled because this browser does not expose the Web Locks API; use a supported browser to protect cross-tab storage integrity"));
      return locks.request(WRITE_LOCK_NAME, { mode: "exclusive" }, function () {
        writerLockDepth++;
        try {
          var value = operation();
          if (value && typeof value.then === "function")
            throw fail("Native Store writer callbacks must be synchronous; asynchronous work cannot hold the localStorage write lock safely");
          return value;
        } finally {
          writerLockDepth--;
        }
      });
    }
    function stableValue(value) {
      return canonicalValue(value, [], 0);
    }
    function assertAppendOnlyUpdate(previous, next, index) {
      var mutable = { integrity: true, history: true, investigation: true,
        outcome: true, outcomes: true };
      var priorBase = {}, nextBase = {};
      Object.keys(previous).forEach(function (key) {
        if (!mutable[key]) priorBase[key] = previous[key];
      });
      Object.keys(next).forEach(function (key) {
        if (!mutable[key]) nextBase[key] = next[key];
      });
      if (stableValue(priorBase) !== stableValue(nextBase))
        throw fail("Native Store save refused: immutable fields changed for existing record " +
          previous.id + " at index " + index);
      var oldHistory = Array.isArray(previous.history) ? previous.history : [];
      var newHistory = Array.isArray(next.history) ? next.history : [];
      if (newHistory.length < oldHistory.length)
        throw fail("Native Store save refused: append-only history was shortened for " + previous.id);
      for (var h = 0; h < oldHistory.length; h++)
        if (stableValue(oldHistory[h]) !== stableValue(newHistory[h]))
          throw fail("Native Store save refused: prior history was rewritten for " + previous.id);
      var latestHistoryAt = oldHistory.length
        ? oldHistory[oldHistory.length - 1].at : previous.createdAt;
      for (var addedHistory = oldHistory.length; addedHistory < newHistory.length; addedHistory++) {
        var newEvent = newHistory[addedHistory];
        if (!newEvent || !validTimestamp(newEvent.at) || !validTimestamp(latestHistoryAt) ||
            Date.parse(newEvent.at) < Date.parse(latestHistoryAt))
          throw fail("Native Store save refused: appended history timestamps must be valid and chronological for " + previous.id);
        latestHistoryAt = newEvent.at;
      }
      var oldSteps = previous.investigation && Array.isArray(previous.investigation.steps)
        ? previous.investigation.steps : [];
      var newSteps = next.investigation && Array.isArray(next.investigation.steps)
        ? next.investigation.steps : [];
      if (newSteps.length < oldSteps.length)
        throw fail("Native Store save refused: investigation steps were removed for " + previous.id);
      for (var s = 0; s < oldSteps.length; s++)
        if (stableValue(oldSteps[s]) !== stableValue(newSteps[s]))
          throw fail("Native Store save refused: a prior investigation step was rewritten for " + previous.id);
      var ranks = { open: 0, investigating: 1, closed: 2 };
      var oldStatus = previous.investigation && previous.investigation.status;
      var newStatus = next.investigation && next.investigation.status;
      if (!Object.prototype.hasOwnProperty.call(ranks, oldStatus) ||
          !Object.prototype.hasOwnProperty.call(ranks, newStatus) ||
          ranks[newStatus] < ranks[oldStatus])
        throw fail("Native Store save refused: investigation status regressed or is invalid for " + previous.id);
      var oldOutcomes = Array.isArray(previous.outcomes) ? previous.outcomes.slice() : [];
      if (!oldOutcomes.length && previous.outcome) oldOutcomes.push(previous.outcome);
      var newOutcomes = Array.isArray(next.outcomes) ? next.outcomes : [];
      if (newOutcomes.length < oldOutcomes.length)
        throw fail("Native Store save refused: outcome history was shortened for " + previous.id);
      for (var o = 0; o < oldOutcomes.length; o++)
        if (stableValue(oldOutcomes[o]) !== stableValue(newOutcomes[o]))
          throw fail("Native Store save refused: prior outcome evidence was rewritten for " + previous.id);
      var latestOutcomeAt = oldOutcomes.length ? oldOutcomes[oldOutcomes.length - 1].recordedAt : null;
      for (var addedOutcome = oldOutcomes.length; addedOutcome < newOutcomes.length; addedOutcome++) {
        var appendedOutcome = newOutcomes[addedOutcome];
        if (!appendedOutcome || !validTimestamp(appendedOutcome.recordedAt) ||
            (latestOutcomeAt && (!validTimestamp(latestOutcomeAt) ||
             Date.parse(appendedOutcome.recordedAt) < Date.parse(latestOutcomeAt))))
          throw fail("Native Store save refused: appended outcome timestamps must be valid and chronological for " + previous.id);
        latestOutcomeAt = appendedOutcome.recordedAt;
      }
      if (next.outcome && newOutcomes.length &&
          stableValue(next.outcome) !== stableValue(newOutcomes[newOutcomes.length - 1]))
        throw fail("Native Store save refused: latest outcome pointer does not match append-only history for " + previous.id);
      if (newOutcomes.length && !next.outcome)
        throw fail("Native Store save refused: latest outcome pointer is missing for " + previous.id);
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
          if (suffix >= MAX_QUARANTINE_ARCHIVES)
            throw new Error("Native Store quarantine archive slots are exhausted");
          archiveKey = QUARANTINE_KEY + "." + suffix;
        }
        assertWriteAccess();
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
              key.indexOf(QUARANTINE_KEY + ".") === 0)) keys.push(key);
        }
        return keys.sort();
      }
      // Minimal storage adapters used in tests may not implement key()/length.
      // Quarantine names are allocated sequentially, so stop at the first gap.
      for (i = 0; i < MAX_QUARANTINE_ARCHIVES; i++) {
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
    function restoreExactStorageValue(key, raw) {
      var expected = raw === undefined || raw === null ? null : raw;
      if (expected === null) {
        if (typeof storage.removeItem === "function") storage.removeItem(key);
        else if (storage.getItem(key) !== null)
          throw new Error("storage adapter cannot remove key " + key);
      } else {
        storage.setItem(key, expected);
      }
      if (storage.getItem(key) !== expected)
        throw new Error("exact previous bytes did not verify for key " + key);
    }
    function restoreRecoveryState(state) {
      var errors = [];
      try { restoreExactStorageValue(KEY, state.originalRaw); }
      catch (e) { errors.push("active store: " + String(e.message || e)); }
      try { restoreExactStorageValue(LOCK_KEY, state.lockRaw); }
      catch (e) { errors.push("quarantine lock: " + String(e.message || e)); }
      if (errors.length) throw new Error(errors.join("; "));
      return true;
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
      if (records.length > MAX_RECORDS)
        throw fail(label + " exceeds the " + MAX_RECORDS + " record limit");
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
      if (!validTimestamp(reviewedAt))
        throw fail("owner review timestamp must be a valid RFC 3339 timestamp with an explicit timezone");
      var repairedCount = 0;
      var prepared = records.map(function (record, index) {
        var wasIntegrityValid = verifyRecord(record);
        var copy = JSON.parse(JSON.stringify(record));
        if (copy && copy.integrityVersion !== undefined &&
            copy.integrityVersion !== 1 && copy.integrityVersion !== 2)
          throw fail("record " + index + " uses an unsupported integrity version; preserve it for a version-specific recovery tool");
        if (!wasIntegrityValid) {
          if (!record || typeof record !== "object" || Array.isArray(record) ||
              record.origin !== "native-core" || record.aiUsed !== false ||
              !text(record.id) || text(record.title).length < 4 ||
              text(record.claim).length < 12 || !record.provenance ||
              typeof record.provenance !== "object" || Array.isArray(record.provenance) ||
              !text(record.provenance.source) || !text(record.provenance.locator) ||
              !validTimestamp(record.createdAt) ||
              !validTimestamp(record.provenance.capturedAt)) {
            throw fail("record " + index + " is incomplete or has invalid timestamps and cannot be safely reconstituted; keep it in the recovery package and repair its fields first");
          }
          repairedCount++;
        }
        if (!record || typeof record !== "object" || Array.isArray(record) ||
            !validTimestamp(copy.createdAt) || !copy.provenance ||
            !validTimestamp(copy.provenance.capturedAt))
          throw fail("record " + index + " has invalid core timestamps and cannot be upgraded safely");
        var sourceIntegrityVersion = copy.integrityVersion === 2 ? 2 : 1;
        copy.integrityVersion = 2;
        copy.recoveryReview = {
          method: wasIntegrityValid ? "owner-reviewed-preservation-restore-v2" : "owner-reviewed-native-store-v2-repair",
          reviewedAt: reviewedAt,
          reviewNote: reviewNote,
          integrityValidBeforePreparation: sourceIntegrityVersion === 2
            ? wasIntegrityValid : null,
          legacyDigestMatchedBeforePreparation: sourceIntegrityVersion === 1
            ? wasIntegrityValid : null,
          sourceIntegrityVersion: sourceIntegrityVersion,
          legacyCoverage: sourceIntegrityVersion === 2 ? "full-record-sha256" :
            "partial-v1-fields-only; prior tampering status unknown"
        };
        sealRecord(copy);
        if (!verifyRecord(copy))
          throw fail("record " + index + " failed post-repair integrity verification");
        return copy;
      });
      validateRecords(prepared, "prepared recovery records");
      return { records: prepared, repairedCount: repairedCount, count: prepared.length };
    }
    return {
      writeExclusive: writeExclusive,
      load: function () {
        return inspectStored();
      },
      save: function (records) {
        assertWriteAccess();
        var existing = inspectStored();
        validateRecords(records, "records to save");
        var incoming = new Map();
        records.forEach(function (record) {
          if (incoming.has(record.id))
            throw fail("Native Store save refused: duplicate record ID " + record.id);
          incoming.set(record.id, record);
        });
        existing.forEach(function (record, index) {
          var candidate = incoming.get(record.id);
          if (!candidate)
            throw fail("Native Store save refused: existing record " + record.id +
              " cannot be deleted or silently omitted");
          assertAppendOnlyUpdate(record, candidate, index);
        });
        var serialized = JSON.stringify(records);
        if (serialized.length * 2 > MAX_STORE_BYTES)
          throw fail("Native Store save refused: the serialized store exceeds the " +
            MAX_STORE_BYTES + " byte safety limit; existing data remains unchanged");
        var before;
        try { before = storage.getItem(KEY); }
        catch (readError) {
          throw fail("Native Store save refused because the pre-write value could not be snapshotted", readError);
        }
        try {
          storage.setItem(KEY, serialized);
          if (storage.getItem(KEY) !== serialized)
            throw new Error("stored bytes did not match the requested write");
          validateRecords(JSON.parse(storage.getItem(KEY)), "post-write store");
        } catch (writeError) {
          var rollbackError = null;
          try {
            if (before === null || before === undefined) {
              if (typeof storage.removeItem !== "function")
                throw new Error("storage adapter cannot remove a newly created value");
              storage.removeItem(KEY);
            } else storage.setItem(KEY, before);
            if (storage.getItem(KEY) !== (before == null ? null : before))
              throw new Error("pre-write bytes did not verify after rollback");
          } catch (restoreError) { rollbackError = restoreError; }
          throw fail("Native Store write failed; " +
            (rollbackError
              ? "rollback incomplete: " + String(rollbackError.message || rollbackError)
              : "exact pre-write bytes were restored and verified") +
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
        assertWriteAccess();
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
              throw new Error("quarantine lock remained after start-empty write");
          }
        } catch (e) {
          var rollbackError = null;
          try { restoreRecoveryState(state); }
          catch (restoreErrorValue) { rollbackError = restoreErrorValue; }
          throw fail("start empty failed; " +
            (rollbackError
              ? "exact rollback incomplete: " + String(rollbackError.message || rollbackError)
              : "the exact pre-start active bytes and quarantine lock were restored and verified") +
            ". Keep the confirmed external recovery package and quarantine archive.", e);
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
      migrateIntegrityV2: function (opts) {
        assertWriteAccess();
        opts = opts || {};
        var exportId = opts.exportConfirmationId;
        var confirmedFingerprint = exportId && confirmedRecoveryExports[exportId];
        if (!confirmedFingerprint)
          throw fail("v2 migration blocked: download and explicitly confirm a fresh Native Store recovery export first");
        var state = captureRecoveryState();
        if (recoveryStateFingerprint(state) !== confirmedFingerprint)
          throw fail("v2 migration blocked: stored data changed after export confirmation; export and confirm a fresh copy");
        if (state.lockRaw)
          throw fail("v2 migration blocked: the Native Store is quarantined; complete recovery before migration");
        var current = inspectStored();
        var upgraded = current.map(function (record, index) {
          if (!verifyRecord(record))
            throw fail("v2 migration blocked: record " + index + " failed legacy integrity verification");
          if (record.integrityVersion === 2) return JSON.parse(JSON.stringify(record));
          if (record.integrityVersion !== undefined && record.integrityVersion !== 1)
            throw fail("v2 migration blocked: unsupported record integrity version at index " + index);
          var copy = JSON.parse(JSON.stringify(record));
          copy.integrityMigration = {
            fromVersion: 1,
            migratedAt: new Date().toISOString(),
            priorIntegrity: "legacy-fnv1a-partial",
            priorCoverage: ["id","title","claim","createdAt","origin",
              "provenance.source","provenance.locator","provenance.capturedAt"],
            priorTamperingStatus: "unknown"
          };
          copy.integrityVersion = 2;
          copy.integrity = sha256(canonicalV2(copy));
          if (!verifyRecord(copy))
            throw fail("v2 migration generated an invalid digest at record " + index);
          return copy;
        });
        var migratedCount = upgraded.filter(function (record) {
          return record.integrityVersion === 2;
        }).length - current.filter(function (record) {
          return record.integrityVersion === 2;
        }).length;
        if (!migratedCount) {
          delete confirmedRecoveryExports[exportId];
          return { migrated: 0, alreadyV2: current.length, total: current.length };
        }
        var originalRaw = state.originalRaw;
        var serialized = JSON.stringify(upgraded);
        if (serialized.length * 2 > MAX_STORE_BYTES)
          throw fail("v2 migration refused: the migrated store exceeds the storage safety limit; legacy bytes remain unchanged");
        try {
          storage.setItem(KEY, serialized);
          if (storage.getItem(KEY) !== serialized)
            throw new Error("v2 bytes did not verify after write");
          var written = JSON.parse(storage.getItem(KEY));
          validateRecords(written, "post-migration records");
          if (written.some(function (record) { return record.integrityVersion !== 2; }))
            throw new Error("post-migration store contains a legacy record");
        } catch (writeError) {
          var rollbackError = null;
          try {
            if (originalRaw === null || originalRaw === undefined) {
              if (typeof storage.removeItem !== "function")
                throw new Error("storage adapter cannot remove a newly created value");
              storage.removeItem(KEY);
            } else storage.setItem(KEY, originalRaw);
            if (storage.getItem(KEY) !== (originalRaw == null ? null : originalRaw))
              throw new Error("pre-migration bytes did not verify after rollback");
          } catch (restoreError) { rollbackError = restoreError; }
          throw fail("v2 migration failed; " +
            (rollbackError
              ? "rollback incomplete: " + String(rollbackError.message || rollbackError)
              : "exact pre-migration bytes were restored and verified") +
            ". The downloaded recovery package remains the external recovery source.", writeError);
        }
        delete confirmedRecoveryExports[exportId];
        return { migrated: migratedCount, alreadyV2: current.length - migratedCount,
          total: upgraded.length };
      },
      recover: function (records, opts) {
        assertWriteAccess();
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
        if (serialized.length * 2 > MAX_STORE_BYTES)
          throw fail("recovery refused: the replacement store exceeds the storage safety limit; original bytes remain unchanged");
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
              throw new Error("quarantine lock remained after recovery write");
          }
        } catch (e) {
          var rollbackError = null;
          try { restoreRecoveryState(state); }
          catch (restoreErrorValue) { rollbackError = restoreErrorValue; }
          throw fail("native store recovery failed; " +
            (rollbackError
              ? "exact rollback incomplete: " + String(rollbackError.message || rollbackError)
              : "the exact pre-recovery active bytes and quarantine lock were restored and verified") +
            ". The exported copy and quarantine archive remain available.", e);
        }
        delete confirmedRecoveryExports[exportId];
        return records;
      },
      merge: function (records) {
        assertWriteAccess();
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
          if (serialized.length * 2 > MAX_STORE_BYTES)
            throw fail("Native Store merge refused: the merged store exceeds the storage safety limit; original bytes remain unchanged");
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
  var api = { VERSION: VERSION, KEY: KEY, QUARANTINE_KEY: KEY + ".quarantine.v1", createRecord: createRecord,
    verifyRecord: verifyRecord, hash: hash, sha256: sha256,
    addInvestigationStep: addInvestigationStep,
    recordOutcome: recordOutcome, retrieve: retrieve, storageAdapter: storageAdapter };
  root.ApexNativeStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
