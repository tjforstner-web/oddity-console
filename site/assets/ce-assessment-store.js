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
   - Claim-ID migration (A13): claim-id v2 preserves decimals and
     other meaning-bearing symbols that v1 collapsed (5.5% != 55%).
     A stored container keyed by an exact legacy v1 ID is accepted
     and disclosed as legacy (validateStoreData warnings /
     legacyClaimIds, listClaims claimIdVersion) and is NEVER
     rewritten in place — its entries hash-bind the legacy ID, so
     rewriting would falsify the chain, and distinct claims may
     already share that ID. New saves always use the v2 ID, so a
     claim with a legacy container starts a separate v2 history;
     both are listed, neither is merged or erased. A supplied
     legacy ID on a new save is refused. An ID matching neither
     v2 nor v1 for its claim text is still corruption (quarantine).
     Grandfathering is era-bound (claim-id A13_CUTOFF_AT): import
     may introduce a legacy container, or append entries to one,
     only when every entry it would newly write predates the
     cutoff — a post-cutoff legacy append/container is refused, so
     import cannot mint fresh legacy history. Entries already
     stored (an already-present prefix) are not re-judged, keeping
     re-import idempotent. Looking a claim up by text falls back
     to its legacy container only when that container's claim
     v2-normalizes equal to the query, so the 55% claim never
     inherits the 5.5% legacy history they shared under v1.
   - Export is deterministic (sorted claim IDs, sorted keys, no
     export timestamp): export -> import into an empty store ->
     export yields the identical string. Import validates fully
     before writing and merges append-only: a history that extends
     the stored one appends its suffix, an already-present prefix is
     skipped, and a diverged history is refused with no partial write.

   Cross-tab writes (Milestone A10): every save/import writes with
   compare-and-swap against the exact raw bytes it loaded
   (atomic-store.js compareAndSwap when present; otherwise an
   equivalent re-read-and-compare before writing). If another tab
   wrote first, the write is refused — never a silent clobber —
   and the append-only save/import is retried against the fresh
   store (bounded; opts.maxConflictRetries, default 3, and
   opts.onConflict notified per conflict), so both tabs' entries
   survive in CAS-win order. A rival merging after our setItem but
   before the CAS read-back also surfaces as a conflict even though
   our write landed; the retry loop therefore checks for its own
   landed entry/imported prefix before re-appending or declaring
   exhaustion, so it never duplicates its own entry or falsely
   reports failure for a write that is in the store. Retries
   exhausted (with own-landed ruled out), or a retry that would now
   backdate/diverge, fails explicitly with nothing of the caller's
   written. Honest limit: localStorage has no true
   atomic CAS (see atomic-store.js header for the remaining
   check-then-write race window); this detects and merges the
   overwhelmingly common interleaving, it is not a lock.

   Browser: load claim-id.js and competitive-engine.js (atomic-store.js
   optional, used for CAS writes when present) before calling;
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
  function classifyClaimId(claim, id) {
    var mod = claimIdMod();
    if (mod && typeof mod.classifyClaimId === "function")
      return mod.classifyClaimId(claim, id);
    try { return recomputeClaimId(claim) === id ? "current" : "mismatch"; }
    catch (e) { return "mismatch"; }
  }
  function a13CutoffAt() {
    var mod = claimIdMod();
    return (mod && mod.A13_CUTOFF_AT) || "2026-12-27T00:00:00.000Z";
  }
  function claimIdMismatchMessage(supplied, claim, current) {
    return classifyClaimId(claim, supplied) === "legacy-v1"
      ? "claimId is a legacy claim-id v1 ID for this claim text " +
        "(superseded: v1 collapsed decimals/symbols, e.g. 5.5% = 55%); " +
        "new writes must use the current claimId " + current +
        " — stored legacy records are preserved, never rewritten"
      : "claimId does not match claim text (linkage poisoning refused): " +
        supplied + " !== " + current;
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
  function validateAssessment(assessment, opts) {
    opts = isObj(opts) ? opts : {};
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
    if (assessment.claimId != null && claimId && assessment.claimId !== claimId &&
        assessment.claimId !== opts.allowStoredClaimId)
      errors.push(claimIdMismatchMessage(assessment.claimId,
        assessment.claim, claimId));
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
    var errors = [], warnings = [], legacyClaimIds = [];
    if (!isObj(data))
      return { ok: false, errors: ["store data must be an object"],
        warnings: warnings, legacyClaimIds: legacyClaimIds };
    exactKeys(data, ["version", "schema", "claims"], "store", errors);
    if (data.version !== VERSION)
      errors.push("store version mismatch: " + data.version + " !== " + VERSION);
    if (data.schema !== SCHEMA)
      errors.push("store schema mismatch: " + data.schema + " !== " + SCHEMA);
    if (!isObj(data.claims)) {
      errors.push("store.claims must be an object keyed by claimId");
      return { ok: false, errors: errors, warnings: warnings,
        legacyClaimIds: legacyClaimIds };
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
      var claimIdClass = "mismatch";
      if (typeof c.claim !== "string" || !c.claim.trim())
        errors.push(label + ".claim must be a non-empty string");
      else {
        claimIdClass = classifyClaimId(c.claim, key);
        if (claimIdClass === "mismatch")
          errors.push(label + ".claim does not recompute to its claimId key " +
            "(neither current claim-id v2 nor legacy v1)");
        else if (claimIdClass === "legacy-v1") {
          legacyClaimIds.push(key);
          warnings.push(label + " uses a legacy claim-id v1 ID " +
            "(v1 collapsed decimals/symbols, e.g. 5.5% = 55%, so distinct " +
            "claims may share it); preserved as stored, never rewritten — " +
            "new saves for this claim use the current v2 ID and a " +
            "separate history");
        }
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
        var v = validateAssessment(entry.assessment,
          claimIdClass === "legacy-v1" ? { allowStoredClaimId: key } : null);
        v.errors.forEach(function (e) { errors.push(el + ".assessment: " + e); });
        if (v.claimId && v.claimId !== key &&
            !(claimIdClass === "legacy-v1" && isObj(entry.assessment) &&
              classifyClaimId(entry.assessment.claim, key) === "legacy-v1"))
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
    return { ok: errors.length === 0, errors: errors, warnings: warnings,
      legacyClaimIds: legacyClaimIds };
  }

  /* ---- persistence ---------------------------------------------- */
  function quarantine(storage, raw) {
    for (var n = 1; n <= 100; n++) {
      var qk = KEY + ".corrupt" + (n === 1 ? "" : "." + n);
      var existing;
      try { existing = storage.getItem(qk); }
      catch (e) { continue; /* unreadable slot: never overwrite unknown bytes */ }
      if (existing === raw) return qk;
      if (existing == null || existing === "") {
        /* CAS the slot claim too: a rival tab quarantining different
           bytes into the same slot first must not be overwritten —
           on conflict, move to the next slot. */
        var atomic = atomicMod();
        if (atomic && typeof atomic.compareAndSwap === "function") {
          var result = atomic.compareAndSwap(storage,
            { key: qk, expected: existing == null ? null : "", value: raw });
          if (result.ok) return qk;
          if (result.conflict) {
            if (result.actualValue === raw) return qk;
            continue;
          }
          fail("quarantine write failed for " + qk + " (" + result.reason +
            "): " + (result.error || "unknown storage error"),
            "CE_STORE_CORRUPT");
        }
        /* No atomic-store: same slot-claim discipline by hand.
           Re-read immediately before writing so a rival claim that
           landed since the first read moves us to the next slot
           instead of being overwritten; a rival overwriting the
           slot after our setItem (read-back shows its bytes, not
           ours) likewise preserves its bytes and moves us on. */
        var current;
        try { current = storage.getItem(qk); } catch (e) { continue; }
        if (current === raw) return qk;
        if (current != null && current !== "") continue;
        storage.setItem(qk, raw);
        var back = storage.getItem(qk);
        if (back === raw) return qk;
        if (back != null && back !== "") continue;
        fail("quarantine read-back mismatch for " + qk, "CE_STORE_CORRUPT");
      }
    }
    fail("no free quarantine key for corrupt assessment store", "CE_STORE_CORRUPT");
  }

  /* Returns the parsed store plus the exact raw bytes it came from
     (null when absent, "" when present-but-empty): that raw value is
     the CAS expectation for the write that follows, so a rival tab's
     intervening write is detected instead of overwritten. */
  function loadStoreRaw(storage) {
    checkStorage(storage);
    requireDeps();
    var raw = storage.getItem(KEY);
    if (raw == null) return { data: emptyStore(), raw: null };
    raw = String(raw);
    if (raw === "") return { data: emptyStore(), raw: "" };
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
    return { data: data, raw: raw };
  }

  function loadStore(storage) { return loadStoreRaw(storage).data; }

  /* A refused CAS write: another tab's bytes are in the store and
     were preserved; nothing of the caller's was written. */
  function conflictError(info, attempts) {
    var err = new Error("CE assessment store concurrent-write conflict: " +
      "another tab saved first (" + (info.reason || "stale-expected") +
      ") and its entries were preserved, not overwritten" +
      (attempts > 1
        ? "; giving up after " + attempts + " attempts — retry the save " +
          "to append after the other tab's entries"
        : "; retry the save to append after the other tab's entries"));
    err.code = "CE_STORE_CONFLICT";
    err.conflict = true;
    err.key = KEY;
    err.reason = info.reason || "stale-expected";
    err.expectedHash = info.expectedHash || null;
    err.actualHash = info.actualHash || null;
    err.attempts = attempts;
    return err;
  }

  /* CAS write against the exact raw bytes the caller loaded. Throws
     a CE_STORE_CONFLICT error (err.conflict) when the stored bytes
     no longer match that expectation; other storage failures throw
     CE_STORE_WRITE (err.uncertain when a write may have landed). */
  function writeStoreCas(storage, data, expectedRaw) {
    var v = validateStoreData(data);
    if (!v.ok)
      fail("refusing to write invalid CE assessment store: " + v.errors.join("; "),
        "CE_STORE_INVALID");
    var raw = serialize(data);
    var atomic = atomicMod();
    if (atomic && typeof atomic.compareAndSwap === "function") {
      var result = atomic.compareAndSwap(storage,
        { key: KEY, expected: expectedRaw, value: raw });
      if (result.ok) return data;
      if (result.conflict) throw conflictError(result, 1);
      var err = new Error("CE assessment store write failed (" +
        result.reason + "): " + (result.error || "unknown storage error") +
        (result.uncertain
          ? "; the write may or may not have landed — reload before retrying"
          : "; nothing was written"));
      err.code = "CE_STORE_WRITE";
      err.reason = result.reason;
      err.uncertain = !!result.uncertain;
      throw err;
    }
    /* No atomic-store loaded: re-read and compare before writing.
       Same check-then-write race window as CAS itself, but a rival
       write that landed since the load is still refused, not
       silently overwritten. */
    var current = storage.getItem(KEY);
    current = current == null ? null : String(current);
    if (current !== expectedRaw)
      throw conflictError({ reason: "stale-expected" }, 1);
    storage.setItem(KEY, raw);
    if (storage.getItem(KEY) !== raw)
      /* A rival write landed after our setItem, before the
         read-back. That is a conflict for the retry loop to sort
         out (own-landed check, then merge), not a plain write
         failure: our write may be in the store under the rival's
         merged entries. */
      throw conflictError({ reason: "concurrent-change" }, 1);
    return data;
  }

  var DEFAULT_MAX_CONFLICT_RETRIES = 3;
  function conflictPolicy(opts) {
    var max = opts.maxConflictRetries === undefined
      ? DEFAULT_MAX_CONFLICT_RETRIES : opts.maxConflictRetries;
    if (!Number.isInteger(max) || max < 0 || max > 10)
      fail("maxConflictRetries must be an integer in [0,10]", "CE_STORE_INVALID");
    return max;
  }
  /* Notification only: a throwing onConflict must not change
     persistence semantics (the refused write already wrote nothing). */
  function notifyConflict(opts, info) {
    if (typeof opts.onConflict !== "function") return;
    try { opts.onConflict(info); } catch (e) { /* notification only */ }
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
        fail(claimIdMismatchMessage(id, assessment.claim, v.claimId),
          "CE_STORE_MISMATCH");
    });
    return { assessment: assessment, claimId: v.claimId, savedAt: savedAt };
  }

  function saveAssessment(storage, input, opts) {
    checkStorage(storage);
    opts = isObj(opts) ? opts : {};
    var maxRetries = conflictPolicy(opts);
    var resolved = resolveInput(input, opts);
    /* CAS + bounded retry-merge: append-only history can always be
       re-based onto a rival tab's entries (fresh seq/prevHash), so a
       conflict reloads and appends after them instead of clobbering
       them — unless the re-based entry would now backdate, which is
       refused explicitly. Exhaustion throws CE_STORE_CONFLICT.
       Own-landed check: a rival merging after our setItem but
       before the CAS read-back reports a conflict although our
       entry landed (under the rival's). Before re-appending — which
       would duplicate the entry, or backdate-refuse it — and
       before declaring exhaustion, look for the exact attempted
       entry hash in the freshly loaded (validated) history; if it
       is there, the save succeeded exactly once. */
    var attemptedEntry = null;
    function ownLandedEntry(data) {
      if (!attemptedEntry) return null;
      var c = data.claims[resolved.claimId];
      if (!c) return null;
      for (var i = 0; i < c.history.length; i++)
        if (c.history[i].hash === attemptedEntry.hash) return c.history[i];
      return null;
    }
    for (var attempt = 0; ; attempt++) {
      var loaded = loadStoreRaw(storage);
      var data = loaded.data;
      var landed = ownLandedEntry(data);
      if (landed) return clone(landed);
      var container = data.claims[resolved.claimId];
      if (!container) {
        container = { claimId: resolved.claimId, claim: resolved.assessment.claim,
          history: [] };
        data.claims[resolved.claimId] = container;
      }
      var history = container.history;
      var last = history[history.length - 1] || null;
      if (last && Date.parse(resolved.savedAt) < Date.parse(last.savedAt))
        fail((attempt > 0
            ? "another tab saved a later entry for this claim first; "
            : "") +
          "savedAt " + resolved.savedAt + " precedes the latest entry for " +
          resolved.claimId + " (" + last.savedAt + "); backdating refused" +
          (attempt > 0 ? " — nothing was overwritten" : ""),
          "CE_STORE_BACKDATE");
      var entry = {
        seq: history.length + 1,
        claimId: resolved.claimId,
        savedAt: resolved.savedAt,
        prevHash: last ? last.hash : "GENESIS",
        assessment: clone(resolved.assessment)
      };
      entry.hash = entryHash(entry);
      attemptedEntry = clone(entry);
      history.push(entry);
      try {
        writeStoreCas(storage, data, loaded.raw);
        return clone(entry);
      } catch (e) {
        if (!e || e.code !== "CE_STORE_CONFLICT") throw e;
        var willRetry = attempt < maxRetries;
        notifyConflict(opts, { key: KEY, attempt: attempt + 1,
          reason: e.reason, expectedHash: e.expectedHash,
          actualHash: e.actualHash, willRetry: willRetry });
        if (!willRetry) {
          /* Last attempt conflicted: our entry may still have
             landed under a rival merge after setItem. Verify
             before reporting failure — never a false NOT saved. */
          var finalLanded = ownLandedEntry(loadStore(storage));
          if (finalLanded) return clone(finalLanded);
          throw conflictError(e, attempt + 1);
        }
      }
    }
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
    var claims = loadStore(storage).claims;
    var container = claims[claimId];
    if (!container && !CLAIM_ID_RE.test(claimIdOrClaim)) {
      /* Read-only legacy fallback: a claim assessed before claim-id
         v2 lives under its v1 ID; looking it up by text must not
         orphan that history. If a v2 history also exists it wins
         here and both remain visible via listClaims. The fallback
         fires only when the legacy container's own claim
         v2-normalizes equal to the query: v1 collapsed distinct
         claims onto one ID (5.5% and 55% share the legacy ID), so
         an ID match alone would hand one claim the other's
         history. */
      var mod = claimIdMod();
      if (mod && typeof mod.normalizeClaimText === "function") {
        var normalizedQuery = mod.normalizeClaimText(claimIdOrClaim);
        var legacyId = typeof mod.safeLegacyClaimId === "function"
          ? mod.safeLegacyClaimId(claimIdOrClaim) : null;
        /* Scan, not just the query's legacy ID: a v2-equivalent
           spelling ("1000" for a stored "1,000") has a different
           legacy ID, so an ID-only lookup would orphan it. Every
           candidate must still v2-normalize equal to the query. */
        var matches = Object.keys(claims).sort().filter(function (key) {
          return classifyClaimId(claims[key].claim, key) === "legacy-v1" &&
            mod.normalizeClaimText(claims[key].claim) === normalizedQuery;
        });
        if (legacyId && matches.indexOf(legacyId) >= 0)
          container = claims[legacyId];
        else if (matches.length === 1)
          container = claims[matches[0]];
        /* Multiple v2-equal legacy containers with no exact legacy
           ID match are ambiguous: return no history here rather
           than silently picking/merging; listClaims shows both. */
      }
    }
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
      var legacy = classifyClaimId(c.claim, claimId) === "legacy-v1";
      return { claimId: claimId, claim: c.claim, assessments: c.history.length,
        latestSavedAt: last.savedAt, latestState: last.assessment.state,
        claimIdVersion: legacy ? "legacy-v1" : "current",
        legacyClaimId: legacy,
        migrationNote: legacy
          ? "legacy claim-id v1 ID (decimals/symbols were collapsed, " +
            "e.g. 5.5% = 55%); preserved as stored, never rewritten; " +
            "new saves use the current v2 ID in a separate history"
          : null };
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
    var maxRetries = conflictPolicy(opts);

    /* CAS + bounded retry-merge, as in saveAssessment: a rival tab's
       write refuses our write, the merge is re-planned against the
       fresh store (divergence re-checked), and exhaustion throws
       CE_STORE_CONFLICT with nothing imported and nothing clobbered.
       Corrupt existing data quarantines/refuses on load, before any
       write, on every attempt. Own-landed check, as in
       saveAssessment: a rival merging after our setItem reports a
       conflict although the import landed; if every history we
       attempted to write is still a prefix of the fresh store, the
       import succeeded exactly once — report the original counts
       against the current totals instead of re-planning to a
       misleading appended=0 or falsely declaring exhaustion. */
    var attemptedData = null, attemptedSummary = null;
    function ownImportLanded(current) {
      if (!attemptedData) return false;
      return Object.keys(attemptedData.claims).every(function (claimId) {
        var cur = current.claims[claimId];
        if (!cur) return false;
        var att = attemptedData.claims[claimId].history;
        if (cur.history.length < att.length) return false;
        return att.every(function (entry, i) {
          return cur.history[i].hash === entry.hash;
        });
      });
    }
    function importSummary(counts, data, conflictRetries) {
      var totalEntries = Object.keys(data.claims).reduce(function (sum, claimId) {
        return sum + data.claims[claimId].history.length;
      }, 0);
      return { ok: true, newClaims: counts.newClaims,
        appendedEntries: counts.appendedEntries,
        skippedEntries: counts.skippedEntries,
        totalClaims: Object.keys(data.claims).length,
        totalEntries: totalEntries, conflictRetries: conflictRetries };
    }
    for (var attempt = 0; ; attempt++) {
    var loaded = loadStoreRaw(storage);
    var data = loaded.data;
    if (ownImportLanded(data))
      return importSummary(attemptedSummary, data, attempt);
    var incomingAll = clone(imported);
    var appended = 0, skipped = 0, newClaims = 0;
    var claimIds = Object.keys(incomingAll.claims).sort();
    /* Decide the whole merge first: a diverged history anywhere
       refuses the import with no partial write. */
    var plan = claimIds.map(function (claimId) {
      var incoming = incomingAll.claims[claimId];
      var existing = data.claims[claimId];
      var appendFrom = existing ? existing.history.length : 0;
      if (existing) {
        var shared = Math.min(existing.history.length, incoming.history.length);
        for (var i = 0; i < shared; i++) {
          if (existing.history[i].hash !== incoming.history[i].hash)
            fail("import refused: history for " + claimId + " diverges at seq " +
              (i + 1) + "; append-only merge cannot overwrite stored entries",
              "CE_STORE_IMPORT_DIVERGED");
        }
      }
      /* Era-bound grandfathering: a legacy container/append may be
         imported only when every entry this import would newly
         write predates the A13 cutoff. A post-cutoff legacy entry
         is a new write wearing legacy treatment and is refused
         with the whole import (no partial write); an
         already-present prefix is skipped, not re-judged. */
      if (classifyClaimId(incoming.claim, claimId) === "legacy-v1") {
        var cutoffMs = Date.parse(a13CutoffAt());
        var fresh = incoming.history.slice(appendFrom);
        for (var j = 0; j < fresh.length; j++) {
          if (Date.parse(fresh[j].savedAt) >= cutoffMs)
            fail("import refused: legacy claim-id v1 " +
              (existing ? "append to" : "container for") + " " + claimId +
              " has an entry savedAt " + fresh[j].savedAt +
              " at/after the A13 cutoff " + a13CutoffAt() +
              "; imported legacy entries must predate the cutoff — " +
              "post-cutoff assessments use the current v2 claimId " +
              "in a separate history",
              "CE_STORE_IMPORT_LEGACY_POST_CUTOFF");
        }
      }
      return { claimId: claimId, incoming: incoming,
        appendFrom: appendFrom, isNew: !existing };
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
    if (appended > 0) {
      attemptedData = clone(data);
      attemptedSummary = { newClaims: newClaims, appendedEntries: appended,
        skippedEntries: skipped };
      try { writeStoreCas(storage, data, loaded.raw); }
      catch (e) {
        if (!e || e.code !== "CE_STORE_CONFLICT") throw e;
        var willRetry = attempt < maxRetries;
        notifyConflict(opts, { key: KEY, attempt: attempt + 1,
          reason: e.reason, expectedHash: e.expectedHash,
          actualHash: e.actualHash, willRetry: willRetry });
        if (!willRetry) {
          var finalData = loadStore(storage);
          if (ownImportLanded(finalData))
            return importSummary(attemptedSummary, finalData, attempt + 1);
          throw conflictError(e, attempt + 1);
        }
        continue;
      }
    }
    return importSummary({ newClaims: newClaims, appendedEntries: appended,
      skippedEntries: skipped }, data, attempt);
    }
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
    A13_CUTOFF_AT: a13CutoffAt(),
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
