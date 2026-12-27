"use strict";
/* ApexVoidX Competitive Engine assessment store.
   Persistent, append-only history of CE assessments keyed by the
   shared claim ID (claim-id.js). Local storage only: no network, no
   publication, no scoring-formula change, no rating is computed or
   awarded here.

   Integrity rules (fail closed, never silently overwrite):
   - The claimId is always recomputed from the assessment's claim
     text; a supplied claimId that disagrees is refused (linkage
     poisoning), whether it arrives on the wrapper, in options, or
     inside the assessment itself.
   - When raw evidence is supplied alongside an assessment, the
     assessment is recomputed with the Competitive Engine and a
     mismatch in the core result fields is refused.
   - History is append-only: saving again appends a new sequenced,
     hash-chained entry; prior entries are never edited or replaced,
     and a save dated before the latest entry is refused.
   - Corrupt or tampered stored data (unparseable, wrong schema,
     claimId mismatch, broken hash chain) is quarantined byte-for-byte
     under KEY + ".corrupt" (".corrupt.2", ... if that key already
     holds different bytes) and the operation is refused; the main
     key is left untouched.
   - Export is deterministic (sorted claim IDs, sorted keys, no
     export timestamp): export -> import into an empty store ->
     export yields the identical string. Import validates fully
     before writing and merges append-only: a history that extends
     the stored one appends its suffix, an already-present prefix is
     skipped, and a diverged history is refused with no partial write.

   Browser: load claim-id.js and competitive-engine.js (atomic-store.js
   optional, used for verified writes when present) before calling;
   dependencies are resolved lazily from window at call time.
   Node: dependencies are required from sibling asset files. */
(function (root) {
  var VERSION = "ce-assessment-store-v1-2026-12-27";
  var SCHEMA = "apexvoidx.ce-assessments.v1";
  var KEY = "apexvoidx-ce-assessments-v1";
  var CLAIM_ID_RE = /^claim-[0-9a-f]{16}$/;
  var STATES = ["not-investigated", "insufficient-evidence", "contested",
    "supported", "contradicted"];

  var nodeDeps = null;
  if (typeof module !== "undefined" && module.exports &&
      typeof require === "function") {
    nodeDeps = {};
    try { nodeDeps.claimId = require("./claim-id.js"); } catch (e) { nodeDeps.claimId = null; }
    try { nodeDeps.ce = require("./competitive-engine.js"); } catch (e) { nodeDeps.ce = null; }
    try { nodeDeps.atomic = require("./atomic-store.js"); } catch (e) { nodeDeps.atomic = null; }
  }
  function claimIdMod() { return (nodeDeps && nodeDeps.claimId) || root.ApexClaimId || null; }
  function ceMod() { return (nodeDeps && nodeDeps.ce) || root.ApexCompetitiveEngine || null; }
  function atomicMod() { return (nodeDeps && nodeDeps.atomic) || root.ApexAtomicStore || null; }

  function fail(message, code) {
    var err = new Error(message);
    if (code) err.code = code;
    throw err;
  }
  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  /* Canonical JSON: sorted object keys, arrays in order. Rejects
     non-JSON values (undefined, functions, non-finite numbers,
     circular structures) instead of silently dropping them. */
  function canonical(v, seen) {
    if (v === null || typeof v === "string" || typeof v === "boolean")
      return JSON.stringify(v);
    if (typeof v === "number") {
      if (!isFinite(v)) fail("canonical: non-finite number", "CE_STORE_INVALID");
      return JSON.stringify(v);
    }
    if (typeof v !== "object")
      fail("canonical: unsupported value type " + typeof v, "CE_STORE_INVALID");
    seen = seen || [];
    if (seen.indexOf(v) >= 0) fail("canonical: circular value", "CE_STORE_INVALID");
    seen.push(v);
    var out = Array.isArray(v)
      ? "[" + v.map(function (x) { return canonical(x, seen); }).join(",") + "]"
      : "{" + Object.keys(v).sort().map(function (k) {
          return JSON.stringify(k) + ":" + canonical(v[k], seen);
        }).join(",") + "}";
    seen.pop();
    return out;
  }
  function sortDeep(v) {
    if (Array.isArray(v)) return v.map(sortDeep);
    if (isObj(v)) {
      var out = {};
      Object.keys(v).sort().forEach(function (k) { out[k] = sortDeep(v[k]); });
      return out;
    }
    return v;
  }
  function serialize(data) { return JSON.stringify(sortDeep(data), null, 2); }
  function sha(s) {
    var ce = ceMod();
    if (!ce || typeof ce.sha256Hex !== "function")
      fail("competitive-engine sha256 unavailable; load competitive-engine.js first",
        "CE_STORE_DEPENDENCY");
    return ce.sha256Hex(s);
  }
  function recomputeClaimId(claim) {
    var mod = claimIdMod();
    if (!mod || typeof mod.claimIdFor !== "function")
      fail("claim-id module unavailable; load claim-id.js first", "CE_STORE_DEPENDENCY");
    return mod.claimIdFor(claim);
  }
  function entryHash(entry) {
    var copy = clone(entry);
    delete copy.hash;
    return sha(canonical(copy));
  }

  /* Missing dependencies must fail before any read/quarantine, so a
     script-load-order mistake can never quarantine valid stored data. */
  function requireDeps() {
    if (!claimIdMod()) fail("claim-id module unavailable; load claim-id.js first",
      "CE_STORE_DEPENDENCY");
    if (!ceMod()) fail("competitive-engine unavailable; load competitive-engine.js first",
      "CE_STORE_DEPENDENCY");
  }
  function checkStorage(storage) {
    if (!storage || typeof storage.getItem !== "function" ||
        typeof storage.setItem !== "function")
      fail("storage with getItem/setItem required", "CE_STORE_INVALID");
  }

  /* ---- assessment validation ------------------------------------ */
  function validateAssessment(assessment) {
    var errors = [], claimId = null;
    if (!isObj(assessment))
      return { ok: false, errors: ["assessment must be an object"], claimId: null };
    try { canonical(assessment); }
    catch (e) { errors.push("assessment is not JSON-safe: " + e.message); }
    if (typeof assessment.claim !== "string" || !assessment.claim.trim())
      errors.push("assessment.claim must be a non-empty string");
    else {
      try { claimId = recomputeClaimId(assessment.claim); }
      catch (e) { errors.push("assessment.claim cannot be keyed: " + e.message); }
    }
    if (assessment.claimId != null && claimId && assessment.claimId !== claimId)
      errors.push("claimId does not match claim text (linkage poisoning refused): " +
        assessment.claimId + " !== " + claimId);
    if (STATES.indexOf(assessment.state) < 0)
      errors.push("assessment.state must be one of " + STATES.join(", "));
    if (typeof assessment.probability !== "number" ||
        !isFinite(assessment.probability) ||
        assessment.probability < 0 || assessment.probability > 1)
      errors.push("assessment.probability must be a number in [0,1]");
    if (assessment.version != null && typeof assessment.version !== "string")
      errors.push("assessment.version must be a string");
    if (assessment.abstain != null && typeof assessment.abstain !== "boolean")
      errors.push("assessment.abstain must be a boolean");
    if (assessment.headlineProbability != null &&
        (typeof assessment.headlineProbability !== "number" ||
         !isFinite(assessment.headlineProbability) ||
         assessment.headlineProbability < 0 || assessment.headlineProbability > 1))
      errors.push("assessment.headlineProbability must be null or a number in [0,1]");
    if (assessment.interval != null) {
      var iv = assessment.interval;
      if (!Array.isArray(iv) || iv.length !== 2 ||
          iv.some(function (x) { return typeof x !== "number" || !isFinite(x) || x < 0 || x > 1; }) ||
          iv[0] > iv[1])
        errors.push("assessment.interval must be [low, high] within [0,1]");
    }
    if (assessment.independentRoots != null &&
        (!Number.isInteger(assessment.independentRoots) || assessment.independentRoots < 0))
      errors.push("assessment.independentRoots must be a non-negative integer");
    ["supportWeight", "contradictionWeight"].forEach(function (k) {
      if (assessment[k] != null &&
          (typeof assessment[k] !== "number" || !isFinite(assessment[k]) || assessment[k] < 0))
        errors.push("assessment." + k + " must be a non-negative number");
    });
    ["warnings", "abstainReasons", "missingEvidence"].forEach(function (k) {
      if (assessment[k] != null &&
          (!Array.isArray(assessment[k]) ||
           assessment[k].some(function (x) { return typeof x !== "string"; })))
        errors.push("assessment." + k + " must be an array of strings");
    });
    return { ok: errors.length === 0, errors: errors, claimId: claimId };
  }

  /* ---- stored-data validation ----------------------------------- */
  function emptyStore() { return { version: VERSION, schema: SCHEMA, claims: {} }; }

  function exactKeys(obj, allowed, label, errors) {
    Object.keys(obj).forEach(function (k) {
      if (allowed.indexOf(k) < 0) errors.push(label + " has unknown field: " + k);
    });
    allowed.forEach(function (k) {
      if (!(k in obj)) errors.push(label + " is missing field: " + k);
    });
  }

  function validateStoreData(data) {
    var errors = [];
    if (!isObj(data))
      return { ok: false, errors: ["store data must be an object"] };
    exactKeys(data, ["version", "schema", "claims"], "store", errors);
    if (data.version !== VERSION)
      errors.push("store version mismatch: " + data.version + " !== " + VERSION);
    if (data.schema !== SCHEMA)
      errors.push("store schema mismatch: " + data.schema + " !== " + SCHEMA);
    if (!isObj(data.claims)) {
      errors.push("store.claims must be an object keyed by claimId");
      return { ok: false, errors: errors };
    }
    Object.keys(data.claims).sort().forEach(function (key) {
      var c = data.claims[key], label = "claims[" + key + "]";
      if (!CLAIM_ID_RE.test(key)) {
        errors.push(label + ": key is not a claimId");
        return;
      }
      if (!isObj(c)) { errors.push(label + " must be an object"); return; }
      exactKeys(c, ["claimId", "claim", "history"], label, errors);
      if (c.claimId !== key) errors.push(label + ".claimId does not match its key");
      if (typeof c.claim !== "string" || !c.claim.trim())
        errors.push(label + ".claim must be a non-empty string");
      else {
        var recomputed = null;
        try { recomputed = recomputeClaimId(c.claim); } catch (e) { /* reported below */ }
        if (recomputed !== key)
          errors.push(label + ".claim does not recompute to its claimId key");
      }
      if (!Array.isArray(c.history) || !c.history.length) {
        errors.push(label + ".history must be a non-empty array");
        return;
      }
      var prevHash = "GENESIS", prevSavedAt = null, seenHashes = {};
      c.history.forEach(function (entry, i) {
        var el = label + ".history[" + i + "]";
        if (!isObj(entry)) { errors.push(el + " must be an object"); return; }
        exactKeys(entry, ["seq", "claimId", "savedAt", "prevHash", "hash", "assessment"],
          el, errors);
        if (entry.seq !== i + 1)
          errors.push(el + ".seq must be " + (i + 1) + " (append-only sequence)");
        if (entry.claimId !== key)
          errors.push(el + ".claimId does not match its claim key");
        var savedMs = typeof entry.savedAt === "string" ? Date.parse(entry.savedAt) : NaN;
        if (isNaN(savedMs) || new Date(savedMs).toISOString() !== entry.savedAt)
          errors.push(el + ".savedAt must be a normalized ISO timestamp");
        else {
          if (prevSavedAt !== null && savedMs < prevSavedAt)
            errors.push(el + ".savedAt precedes the previous entry (backdating refused)");
          prevSavedAt = savedMs;
        }
        if (entry.prevHash !== prevHash)
          errors.push(el + ".prevHash breaks the hash chain");
        var v = validateAssessment(entry.assessment);
        v.errors.forEach(function (e) { errors.push(el + ".assessment: " + e); });
        if (v.claimId && v.claimId !== key)
          errors.push(el + ".assessment claim does not recompute to its claimId key");
        if (i === 0 && isObj(entry.assessment) && entry.assessment.claim !== c.claim)
          errors.push(label + ".claim must equal the first assessment's claim");
        if (typeof entry.hash !== "string" || !/^[0-9a-f]{64}$/.test(entry.hash))
          errors.push(el + ".hash must be a SHA-256 hex digest");
        else {
          if (seenHashes[entry.hash]) errors.push(el + ".hash duplicates an earlier entry");
          seenHashes[entry.hash] = 1;
          try {
            if (entryHash(entry) !== entry.hash)
              errors.push(el + ".hash mismatch (tampered or overwritten in place)");
          } catch (e) { errors.push(el + " cannot be hashed: " + e.message); }
        }
        prevHash = entry.hash;
      });
    });
    return { ok: errors.length === 0, errors: errors };
  }

  /* ---- persistence ---------------------------------------------- */
  function quarantine(storage, raw) {
    for (var n = 1; n <= 100; n++) {
      var qk = KEY + ".corrupt" + (n === 1 ? "" : "." + n);
      var existing;
      try { existing = storage.getItem(qk); } catch (e) { existing = undefined; }
      if (existing === raw) return qk;
      if (existing == null || existing === "") {
        storage.setItem(qk, raw);
        if (storage.getItem(qk) !== raw)
          fail("quarantine read-back mismatch for " + qk, "CE_STORE_CORRUPT");
        return qk;
      }
    }
    fail("no free quarantine key for corrupt assessment store", "CE_STORE_CORRUPT");
  }

  function loadStore(storage) {
    checkStorage(storage);
    requireDeps();
    var raw = storage.getItem(KEY);
    if (raw == null || raw === "") return emptyStore();
    raw = String(raw);
    var data = null, errors = [];
    try { data = JSON.parse(raw); }
    catch (e) { errors.push("stored data is not valid JSON: " + e.message); }
    if (!errors.length) {
      var v = validateStoreData(data);
      if (!v.ok) errors = v.errors;
    }
    if (errors.length) {
      var quarantineKey = null, quarantineError = null;
      try { quarantineKey = quarantine(storage, raw); }
      catch (e) { quarantineError = e.message; }
      var err = new Error("CE assessment store corrupt — " +
        (quarantineKey
          ? "quarantined at " + quarantineKey
          : "quarantine failed (" + quarantineError + ")") +
        ", refusing silent overwrite: " + errors.join("; "));
      err.code = "CE_STORE_CORRUPT";
      err.quarantineKey = quarantineKey;
      err.errors = errors;
      throw err;
    }
    return data;
  }

  function writeStore(storage, data) {
    var v = validateStoreData(data);
    if (!v.ok)
      fail("refusing to write invalid CE assessment store: " + v.errors.join("; "),
        "CE_STORE_INVALID");
    var raw = serialize(data);
    var atomic = atomicMod();
    if (atomic && typeof atomic.atomicWrite === "function") {
      atomic.atomicWrite(storage, [{ key: KEY, value: raw }]);
    } else {
      storage.setItem(KEY, raw);
      if (storage.getItem(KEY) !== raw)
        fail("CE assessment store write read-back mismatch", "CE_STORE_WRITE");
    }
    return data;
  }

  /* ---- save (append-only) --------------------------------------- */
  var CORE_FIELDS = ["claim", "version", "state", "probability",
    "headlineProbability", "interval", "abstain", "supportWeight",
    "contradictionWeight", "independentRoots"];

  function resolveInput(input, opts) {
    if (!isObj(input)) fail("assessment input must be an object", "CE_STORE_INVALID");
    var assessment = null, evidence = null, claimText = null;
    var suppliedClaimIds = [];
    if (opts.claimId != null) suppliedClaimIds.push(opts.claimId);
    if (input.claimId != null) suppliedClaimIds.push(input.claimId);

    if (isObj(input.assessment)) {
      assessment = input.assessment;
      if (Array.isArray(input.evidence)) evidence = input.evidence;
      if (typeof input.claim === "string") claimText = input.claim;
    } else if (Array.isArray(input.evidence) &&
               typeof input.claim === "string" && input.state == null) {
      /* Raw claim + evidence: the assessment is computed, not trusted. */
      claimText = input.claim;
      evidence = input.evidence;
    } else {
      assessment = input;
      if (Array.isArray(input.evidence)) evidence = input.evidence;
    }
    if (assessment && assessment.claimId != null)
      suppliedClaimIds.push(assessment.claimId);

    var savedAtRaw = opts.now || opts.savedAt || input.savedAt ||
      input.assessedAt || (assessment && (assessment.savedAt || assessment.assessedAt)) ||
      new Date().toISOString();
    var savedMs = Date.parse(savedAtRaw);
    if (isNaN(savedMs))
      fail("savedAt must be a parseable timestamp: " + savedAtRaw, "CE_STORE_INVALID");
    var savedAt = new Date(savedMs).toISOString();

    if (evidence) {
      var ce = ceMod();
      if (!ce || typeof ce.assess !== "function")
        fail("competitive-engine unavailable; load competitive-engine.js first",
          "CE_STORE_DEPENDENCY");
      var recomputed = ce.assess(
        { claim: claimText || (assessment && assessment.claim), evidence: evidence },
        { now: savedAt });
      if (assessment) {
        var mismatched = CORE_FIELDS.filter(function (k) {
          return canonical(assessment[k] === undefined ? null : assessment[k]) !==
                 canonical(recomputed[k] === undefined ? null : recomputed[k]);
        });
        if (mismatched.length)
          fail("supplied assessment does not match recomputation from evidence " +
            "(mismatched: " + mismatched.join(", ") + "); refused",
            "CE_STORE_MISMATCH");
      } else {
        assessment = recomputed;
      }
    }
    if (!assessment) fail("no assessment supplied or computable", "CE_STORE_INVALID");
    /* The stored assessment is a detached JSON copy; wrapper fields
       (evidence/savedAt/claimId) are not smuggled into it. */
    assessment = clone(assessment);
    delete assessment.evidence;
    delete assessment.savedAt;
    delete assessment.assessedAt;

    var v = validateAssessment(assessment);
    if (!v.ok)
      fail("refusing to save invalid assessment: " + v.errors.join("; "),
        "CE_STORE_INVALID");
    if (claimText && recomputeClaimId(claimText) !== v.claimId)
      fail("wrapper claim does not recompute to the assessment claimId; refused",
        "CE_STORE_MISMATCH");
    suppliedClaimIds.forEach(function (id) {
      if (id !== v.claimId)
        fail("claimId does not match claim text (linkage poisoning refused): " +
          id + " !== " + v.claimId, "CE_STORE_MISMATCH");
    });
    return { assessment: assessment, claimId: v.claimId, savedAt: savedAt };
  }

  function saveAssessment(storage, input, opts) {
    checkStorage(storage);
    opts = isObj(opts) ? opts : {};
    var resolved = resolveInput(input, opts);
    var data = loadStore(storage);
    var container = data.claims[resolved.claimId];
    if (!container) {
      container = { claimId: resolved.claimId, claim: resolved.assessment.claim,
        history: [] };
      data.claims[resolved.claimId] = container;
    }
    var history = container.history;
    var last = history[history.length - 1] || null;
    if (last && Date.parse(resolved.savedAt) < Date.parse(last.savedAt))
      fail("savedAt " + resolved.savedAt + " precedes the latest entry for " +
        resolved.claimId + " (" + last.savedAt + "); backdating refused",
        "CE_STORE_BACKDATE");
    var entry = {
      seq: history.length + 1,
      claimId: resolved.claimId,
      savedAt: resolved.savedAt,
      prevHash: last ? last.hash : "GENESIS",
      assessment: resolved.assessment
    };
    entry.hash = entryHash(entry);
    history.push(entry);
    writeStore(storage, data);
    return clone(entry);
  }

  /* ---- reads ----------------------------------------------------- */
  function resolveClaimIdArg(claimIdOrClaim) {
    if (typeof claimIdOrClaim !== "string" || !claimIdOrClaim.trim())
      fail("claimId or claim text required", "CE_STORE_INVALID");
    return CLAIM_ID_RE.test(claimIdOrClaim)
      ? claimIdOrClaim
      : recomputeClaimId(claimIdOrClaim);
  }
  function historyFor(storage, claimIdOrClaim) {
    var claimId = resolveClaimIdArg(claimIdOrClaim);
    var container = loadStore(storage).claims[claimId];
    return container ? clone(container.history) : [];
  }
  function latestFor(storage, claimIdOrClaim) {
    var history = historyFor(storage, claimIdOrClaim);
    return history.length ? history[history.length - 1] : null;
  }
  function listClaims(storage) {
    var data = loadStore(storage);
    return Object.keys(data.claims).sort().map(function (claimId) {
      var c = data.claims[claimId];
      var last = c.history[c.history.length - 1];
      return { claimId: claimId, claim: c.claim, assessments: c.history.length,
        latestSavedAt: last.savedAt, latestState: last.assessment.state };
    });
  }

  /* ---- export / import ------------------------------------------- */
  function exportStore(storage) {
    return serialize(loadStore(storage));
  }
  function exportData(data) {
    requireDeps();
    var v = validateStoreData(data);
    if (!v.ok)
      fail("refusing to export invalid CE assessment store data: " +
        v.errors.join("; "), "CE_STORE_INVALID");
    return serialize(data);
  }

  function importStore(storage, json, opts) {
    checkStorage(storage);
    opts = isObj(opts) ? opts : {};
    var imported = json;
    if (typeof json === "string") {
      try { imported = JSON.parse(json); }
      catch (e) {
        fail("import refused: not valid JSON (" + e.message + ")", "CE_STORE_IMPORT");
      }
    }
    var v = validateStoreData(imported);
    if (!v.ok)
      fail("import refused: invalid CE assessment store data: " +
        v.errors.join("; "), "CE_STORE_IMPORT");
    imported = clone(imported);

    /* Corrupt existing data quarantines/refuses here, before any write. */
    var data = loadStore(storage);
    var appended = 0, skipped = 0, newClaims = 0;
    var claimIds = Object.keys(imported.claims).sort();
    /* Decide the whole merge first: a diverged history anywhere
       refuses the import with no partial write. */
    var plan = claimIds.map(function (claimId) {
      var incoming = imported.claims[claimId];
      var existing = data.claims[claimId];
      if (!existing)
        return { claimId: claimId, incoming: incoming, appendFrom: 0,
          isNew: true };
      var shared = Math.min(existing.history.length, incoming.history.length);
      for (var i = 0; i < shared; i++) {
        if (existing.history[i].hash !== incoming.history[i].hash)
          fail("import refused: history for " + claimId + " diverges at seq " +
            (i + 1) + "; append-only merge cannot overwrite stored entries",
            "CE_STORE_IMPORT_DIVERGED");
      }
      return { claimId: claimId, incoming: incoming,
        appendFrom: existing.history.length, isNew: false };
    });
    plan.forEach(function (step) {
      var incoming = step.incoming;
      if (step.isNew) {
        data.claims[step.claimId] = incoming;
        newClaims++;
        appended += incoming.history.length;
      } else {
        var suffix = incoming.history.slice(step.appendFrom);
        suffix.forEach(function (entry) {
          data.claims[step.claimId].history.push(entry);
        });
        appended += suffix.length;
        skipped += Math.min(step.appendFrom, incoming.history.length);
      }
    });
    if (appended > 0) writeStore(storage, data);
    var totalEntries = Object.keys(data.claims).reduce(function (sum, claimId) {
      return sum + data.claims[claimId].history.length;
    }, 0);
    return { ok: true, newClaims: newClaims, appendedEntries: appended,
      skippedEntries: skipped, totalClaims: Object.keys(data.claims).length,
      totalEntries: totalEntries };
  }

  function createStore(storage) {
    checkStorage(storage);
    return {
      save: function (input, opts) { return saveAssessment(storage, input, opts); },
      append: function (input, opts) { return saveAssessment(storage, input, opts); },
      load: function () { return loadStore(storage); },
      history: function (claimIdOrClaim) { return historyFor(storage, claimIdOrClaim); },
      latest: function (claimIdOrClaim) { return latestFor(storage, claimIdOrClaim); },
      list: function () { return listClaims(storage); },
      exportJson: function () { return exportStore(storage); },
      importJson: function (json, opts) { return importStore(storage, json, opts); }
    };
  }

  var api = { VERSION: VERSION, SCHEMA: SCHEMA, KEY: KEY,
    CORRUPT_KEY: KEY + ".corrupt",
    emptyStore: emptyStore,
    validateAssessment: validateAssessment,
    validateStoreData: validateStoreData,
    loadStore: loadStore, saveAssessment: saveAssessment,
    historyFor: historyFor, latestFor: latestFor, listClaims: listClaims,
    exportStore: exportStore, exportData: exportData,
    importStore: importStore, createStore: createStore,
    canonical: canonical };
  root.ApexCeAssessmentStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
