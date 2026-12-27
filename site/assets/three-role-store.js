"use strict";
/* ApexVoidX three-role pipeline store (Milestone B12).
   B11 gave the three-role blind pipeline (three-role.js) a
   persistent serialize/restore, but nothing persisted the string.
   This module is that writer/reader: it saves the serialized
   pipeline to localStorage under KEY and loads it back through
   three-role restorePipeline, so every B11 cross-check (integrity
   hash, stage seals, artifact hash, recomputed deterministic
   checks, stage prefix, actor/stage agreement) runs again on load
   and the same-model conditional cap is recomputed from the
   restored actors — never read from storage, never lifted here.

   Integrity rules (fail closed, never silently overwrite):
   - Save validates first: the input (a pipeline object with
     serialize(), or a serialized string) must restore cleanly via
     restorePipeline before anything is written, and the canonical
     re-serialized form is what gets stored (a valid but
     non-canonical input string is normalized, and that is
     disclosed in the result). Invalid input writes nothing.
   - Corrupt or tampered stored bytes (unparseable, wrong
     kind/version, broken integrity hash or stage seal, oversized)
     are refused whole and left byte-for-byte untouched in the main
     key; a byte-for-byte copy is quarantined under KEY + ".corrupt"
     (".corrupt.2" .. ".corrupt.100" when a slot already holds
     different bytes; identical bytes reuse their slot). The error
     names the actual quarantine slot, or says plainly when
     quarantine itself failed — it never claims a quarantine that
     did not happen. Saving over corrupt bytes is refused the same
     way: corrupt evidence is never overwritten to make room.
   - Writes use atomic-store compareAndSwap against the exact raw
     bytes read at save/clear time when atomic-store.js is present
     (opts.atomicStore may inject it, or null to force the fallback;
     otherwise it is resolved lazily). Without it, an equivalent
     re-read-and-compare before writing plus read-back verification
     is used. A rival tab's intervening write is a conflict:
     refused, rival bytes preserved, nothing of the caller's
     written. There is no retry-merge: this is a single pipeline
     slot, and two divergent pipelines cannot be merged without
     inventing a history — the caller reloads and decides.
     Callers who loaded earlier may pass opts.expectedRaw (the exact
     stored string, or null for absent) to make the CAS expectation
     the state they actually based their pipeline on.
   - Clear is explicit owner action only: clearPipeline requires
     opts.ownerConfirmed === true and refuses otherwise. It removes
     only the main key; quarantine slots are preserved (they are
     evidence, and clearing them is a separate owner decision this
     module does not offer). Clearing corrupt bytes quarantines them
     first and reports the slot. Clearing an absent key is an honest
     no-op result, not a fake success.
   - A storage read failure is reported as read-failed, never
     disguised as an absent/empty store, and nothing is quarantined
     or written on the strength of an unknown state. A present but
     empty string reads as empty (the CE-store convention) and is
     disclosed as presentEmpty by inspectPipeline.
   - inspectPipeline never mutates: it reports empty/valid/corrupt/
     read-failed without quarantining or writing anything.

   Honesty limits (by construction, not fine print):
   - Mechanism only. Persistence proves nothing about independence
     or learning: actor/model identity is caller-asserted, distinct
     declared families are not proven separate models or humans, and
     same-model agreement restored from storage is still one
     correlated opinion, capped conditional by three-role.js.
   - The B11 integrity hash is unkeyed: a fully consistent rewrite
     of the whole stored pipeline, deleting the key, or rolling
     back to an earlier snapshot (e.g. pre-verifier bytes, then
     sealing a different verdict) cannot be detected here. That
     needs an external auditable anchor, which this module does not
     provide. CAS narrows the cross-tab race but localStorage has
     no true atomic CAS (see atomic-store.js header).
   - KEY and its quarantine slots joined atomic-store's
     KNOWN_STORES / backup allowlist in A24, so stewardship
     backup/restore covers this store and its quarantine evidence
     byte-exactly. Backup hashes prove internal consistency only,
     not authenticity or independence.
   No DOM, network, publication, scoring or rating change.

   Browser: load competitive-engine.js and three-role.js
   (atomic-store.js optional, used for CAS when present) before
   calling; dependencies are resolved lazily from window at call
   time. Node: dependencies are required from sibling asset files. */
(function (root) {
  var VERSION = "three-role-store-v1-2026-12-27";
  var KEY = "apexvoidx-three-role-pipeline-v1";
  var MAX_QUARANTINE_SLOT = 100;

  var nodeDeps = null;
  if (typeof module !== "undefined" && module.exports &&
      typeof require === "function") {
    nodeDeps = {};
    try { nodeDeps.threeRole = require("./three-role.js"); }
    catch (e) { nodeDeps.threeRole = null; }
    try { nodeDeps.atomic = require("./atomic-store.js"); }
    catch (e) { nodeDeps.atomic = null; }
  }
  function threeRoleMod() {
    return (nodeDeps && nodeDeps.threeRole) || root.ApexThreeRole || null;
  }
  /* opts.atomicStore: undefined = resolve default, null = force the
     no-atomic-store fallback, object = use that module. */
  function atomicMod(opts) {
    if (opts && Object.prototype.hasOwnProperty.call(opts, "atomicStore"))
      return opts.atomicStore || null;
    return (nodeDeps && nodeDeps.atomic) || root.ApexAtomicStore || null;
  }

  function fail(message, code, extra) {
    var err = new Error(message);
    if (code) err.code = code;
    if (extra) Object.keys(extra).forEach(function (k) { err[k] = extra[k]; });
    throw err;
  }
  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }

  /* Missing dependencies must fail before any read/quarantine, so a
     script-load-order mistake can never quarantine valid stored
     data or be mistaken for corruption. */
  function requireDeps() {
    var tr = threeRoleMod();
    if (!tr || typeof tr.restorePipeline !== "function")
      fail("three-role module unavailable; load three-role.js first",
        "THREE_ROLE_STORE_DEPENDENCY");
    return tr;
  }
  function checkStorage(storage) {
    if (!storage || typeof storage.getItem !== "function" ||
        typeof storage.setItem !== "function")
      fail("storage with getItem/setItem required",
        "THREE_ROLE_STORE_INVALID");
  }
  function checkOpts(opts) {
    if (opts === undefined) return {};
    if (!isObj(opts))
      fail("options must be an object", "THREE_ROLE_STORE_INVALID");
    return opts;
  }

  /* Exact stored bytes: null when absent, "" when present-but-empty.
     A read failure throws read-failed; unknown is never absent. */
  function readRaw(storage) {
    var raw;
    try { raw = storage.getItem(KEY); }
    catch (e) {
      fail("three-role pipeline store read failed for " + KEY + " (" +
        e.message + "); stored state is unknown, not absent — " +
        "nothing was written or quarantined",
        "THREE_ROLE_STORE_READ", { key: KEY, readFailed: true });
    }
    return raw == null ? null : String(raw);
  }

  /* Validate a serialized string by restoring it (all B11 checks).
     Returns {pipeline, canonical, sealedStages}. Throws the B11
     refusal unchanged; callers wrap with store context. */
  function validateSerialized(serialized) {
    var tr = requireDeps();
    var pipeline = tr.restorePipeline(serialized);
    var canonical = pipeline.serialize();
    var sealedStages = 0;
    try {
      var env = JSON.parse(canonical);
      sealedStages = env && isObj(env.stages)
        ? Object.keys(env.stages).length : 0;
    } catch (e) { sealedStages = 0; }
    return { pipeline: pipeline, canonical: canonical,
      sealedStages: sealedStages };
  }

  /* Quarantine corrupt bytes byte-for-byte. Returns the slot key
     actually holding them; throws (with the main key untouched)
     when no slot could be claimed. Slot claiming itself is CAS
     when atomic-store is present, so a rival tab quarantining
     different bytes into the same slot first is never overwritten. */
  function quarantine(storage, raw, opts) {
    for (var n = 1; n <= MAX_QUARANTINE_SLOT; n++) {
      var qk = KEY + ".corrupt" + (n === 1 ? "" : "." + n);
      var existing;
      try { existing = storage.getItem(qk); }
      catch (e) { continue; /* unreadable slot: never overwrite unknown bytes */ }
      existing = existing == null ? null : String(existing);
      if (existing === raw) return qk;
      if (existing !== null && existing !== "") continue;
      var atomic = atomicMod(opts);
      if (atomic && typeof atomic.compareAndSwap === "function") {
        var result = atomic.compareAndSwap(storage,
          { key: qk, expected: existing, value: raw });
        if (result.ok) return qk;
        if (result.conflict) {
          if (result.actualValue === raw) return qk;
          continue;
        }
        fail("quarantine write failed for " + qk + " (" + result.reason +
          "): " + (result.error || "unknown storage error"),
          "THREE_ROLE_STORE_CORRUPT");
      }
      /* No atomic-store: re-read immediately before writing so a
         rival claim that landed since the first read moves us to
         the next slot instead of being overwritten; a rival
         overwriting the slot after our setItem (read-back shows its
         bytes, not ours) likewise preserves its bytes. */
      var current;
      try { current = storage.getItem(qk); } catch (e) { continue; }
      current = current == null ? null : String(current);
      if (current === raw) return qk;
      if (current !== null && current !== "") continue;
      try { storage.setItem(qk, raw); }
      catch (e) {
        fail("quarantine write failed for " + qk + " (" + e.message + ")",
          "THREE_ROLE_STORE_CORRUPT");
      }
      var back;
      try { back = storage.getItem(qk); }
      catch (e) {
        fail("quarantine read-back failed for " + qk + " (" + e.message +
          "); whether the copy landed is unknown",
          "THREE_ROLE_STORE_CORRUPT");
      }
      back = back == null ? null : String(back);
      if (back === raw) return qk;
      if (back !== null && back !== "") continue;
      fail("quarantine read-back mismatch for " + qk,
        "THREE_ROLE_STORE_CORRUPT");
    }
    fail("no free quarantine key for corrupt three-role pipeline store " +
      "(slots " + KEY + ".corrupt .. .corrupt." + MAX_QUARANTINE_SLOT +
      " all hold different bytes)",
      "THREE_ROLE_STORE_CORRUPT");
  }

  /* Refuse corrupt stored bytes: quarantine a copy, leave the main
     key untouched, and throw naming the actual slot — or stating
     plainly that quarantine failed. Never returns. */
  function refuseCorrupt(storage, raw, cause, opts) {
    var quarantineKey = null, quarantineError = null;
    try { quarantineKey = quarantine(storage, raw, opts); }
    catch (e) { quarantineError = e.message; }
    fail("three-role pipeline store corrupt — " +
      (quarantineKey
        ? "bytes quarantined at " + quarantineKey
        : "quarantine FAILED (" + quarantineError + "); the corrupt " +
          "bytes exist only in the main key") +
      ", main key " + KEY + " left untouched, refusing silent " +
      "overwrite or partial load: " + cause,
      "THREE_ROLE_STORE_CORRUPT",
      { key: KEY, quarantineKey: quarantineKey,
        quarantineError: quarantineError });
  }

  /* Read + validate the stored pipeline. Returns
     {raw, status:"empty"|"valid", serialized, sealedStages}.
     Corrupt bytes throw via refuseCorrupt (quarantined, untouched). */
  function loadRawValidated(storage, opts) {
    var raw = readRaw(storage);
    if (raw === null || raw === "")
      return { raw: raw, status: "empty", serialized: null, sealedStages: 0 };
    var v;
    try { v = validateSerialized(raw); }
    catch (e) { refuseCorrupt(storage, raw, e.message, opts); }
    return { raw: raw, status: "valid", serialized: raw,
      sealedStages: v.sealedStages };
  }

  function conflictError(info) {
    return fail("three-role pipeline store concurrent-write conflict: " +
      "another tab wrote first (" + (info.reason || "stale-expected") +
      ") and its bytes were preserved, not overwritten; nothing of " +
      "the caller's was written — reload and decide, pipelines are " +
      "not auto-merged",
      "THREE_ROLE_STORE_CONFLICT",
      { key: KEY, conflict: true, reason: info.reason || "stale-expected",
        expectedHash: info.expectedHash || null,
        actualHash: info.actualHash || null });
  }

  /* CAS write (value string, or null to delete) against the exact
     expected raw bytes. Own-landed check: if the stored bytes
     already equal the intended value when a conflict surfaces (our
     write landed, then a rival re-wrote identical bytes, or the
     rival wrote the same pipeline), that is success, not a false
     failure. Returns {noop} when nothing needed writing. */
  function writeCas(storage, value, expectedRaw, opts) {
    var atomic = atomicMod(opts);
    if (atomic && typeof atomic.compareAndSwap === "function") {
      var result = atomic.compareAndSwap(storage,
        { key: KEY, expected: expectedRaw, value: value });
      if (result.ok) return { noop: !!result.noop };
      if (result.conflict) {
        if (value !== null && result.actualValue === value)
          return { noop: true, ownLanded: true };
        conflictError(result);
      }
      fail("three-role pipeline store write failed (" + result.reason +
        "): " + (result.error || "unknown storage error") +
        (result.uncertain
          ? "; the write may or may not have landed — reload before retrying"
          : "; nothing was written"),
        "THREE_ROLE_STORE_WRITE",
        { key: KEY, reason: result.reason, uncertain: !!result.uncertain });
    }
    /* No atomic-store: re-read and compare before writing. Same
       check-then-write race window as CAS itself, but a rival write
       that landed since the load is still refused. */
    var current = readRaw(storage);
    if (current !== expectedRaw) {
      if (value !== null && current === value)
        return { noop: true, ownLanded: true };
      conflictError({ reason: "stale-expected" });
    }
    if (value === expectedRaw) return { noop: true };
    if (value === null && typeof storage.removeItem !== "function")
      fail("three-role pipeline store delete unsupported: storage has " +
        "no removeItem; nothing was written",
        "THREE_ROLE_STORE_WRITE", { key: KEY, reason: "delete-unsupported" });
    try {
      if (value === null) storage.removeItem(KEY);
      else storage.setItem(KEY, value);
    } catch (e) {
      fail("three-role pipeline store write failed (" + e.message +
        "); reload to confirm the stored state before retrying",
        "THREE_ROLE_STORE_WRITE", { key: KEY, reason: "write-failed" });
    }
    var back = readRaw(storage);
    if (back !== value) {
      if (value !== null && back === value) return { noop: false };
      /* A rival write landed after ours, before the read-back, or
         the write did not stick: either way the stored bytes are
         not what the caller asked for and are preserved as-is. */
      conflictError({ reason: "concurrent-change" });
    }
    return { noop: false };
  }

  /* ---- save ------------------------------------------------------ */
  function savePipeline(storage, input, opts) {
    checkStorage(storage);
    opts = checkOpts(opts);
    requireDeps();
    var serialized = null;
    if (typeof input === "string") serialized = input;
    else if (input && typeof input.serialize === "function") {
      try { serialized = input.serialize(); }
      catch (e) {
        fail("pipeline serialize() failed (" + e.message +
          "); nothing was written", "THREE_ROLE_STORE_INVALID");
      }
    }
    if (typeof serialized !== "string" || !serialized)
      fail("save requires a pipeline object with serialize() or a " +
        "serialized pipeline string; nothing was written",
        "THREE_ROLE_STORE_INVALID");
    /* Validate before touching storage: invalid input must not
       disturb whatever is already stored, valid or corrupt. */
    var v;
    try { v = validateSerialized(serialized); }
    catch (e) {
      fail("refusing to save invalid three-role pipeline (" + e.message +
        "); nothing was written", "THREE_ROLE_STORE_INVALID");
    }
    var canonical = v.canonical;
    /* Existing corrupt bytes refuse the save (quarantined copy,
       main key untouched) instead of being overwritten. */
    var loaded = loadRawValidated(storage, opts);
    var expectedRaw = loaded.raw;
    if (Object.prototype.hasOwnProperty.call(opts, "expectedRaw")) {
      if (opts.expectedRaw !== null && typeof opts.expectedRaw !== "string")
        fail("opts.expectedRaw must be the exact stored string or null " +
          "(absent)", "THREE_ROLE_STORE_INVALID");
      expectedRaw = opts.expectedRaw;
    }
    var wrote = writeCas(storage, canonical, expectedRaw, opts);
    return { ok: true, key: KEY, status: "saved",
      serialized: canonical, sealedStages: v.sealedStages,
      normalized: canonical !== serialized,
      noop: !!wrote.noop, ownLanded: !!wrote.ownLanded,
      replaced: loaded.status === "valid" && loaded.raw !== canonical,
      disclosure: "Mechanism only: persisted agreement is not " +
        "independent corroboration; actor/model identity is " +
        "caller-asserted and same-model roles stay capped " +
        "conditional on restore." };
  }

  /* ---- load ------------------------------------------------------ */
  function loadPipeline(storage, opts) {
    checkStorage(storage);
    opts = checkOpts(opts);
    requireDeps();
    var loaded = loadRawValidated(storage, opts);
    if (loaded.status === "empty")
      return { ok: true, key: KEY, status: "empty", pipeline: null,
        serialized: null, sealedStages: 0,
        presentEmpty: loaded.raw === "",
        disclosure: "No persisted three-role pipeline; nothing was " +
          "loaded and no verdict exists." };
    /* Restore again for the caller: the same-model cap is recomputed
       inside three-role.js from the restored actors. */
    var v = validateSerialized(loaded.serialized);
    return { ok: true, key: KEY, status: "loaded", pipeline: v.pipeline,
      serialized: loaded.serialized, sealedStages: v.sealedStages,
      disclosure: "Restored pipeline: sealed stages stay sealed, " +
        "reveal still requires all three seals, and same-model " +
        "agreement is not independent corroboration (cap recomputed " +
        "from restored actors, never read from storage). Identity " +
        "is caller-asserted, not proven." };
  }

  function loadSerialized(storage, opts) {
    var result = loadPipeline(storage, opts);
    return result.status === "empty" ? null : result.serialized;
  }

  /* Non-mutating status probe: never quarantines, never writes. */
  function inspectPipeline(storage, opts) {
    checkStorage(storage);
    opts = checkOpts(opts);
    requireDeps();
    var raw;
    try { raw = readRaw(storage); }
    catch (e) {
      return { ok: false, key: KEY, status: "read-failed",
        serialized: null, sealedStages: 0, error: e.message };
    }
    if (raw === null || raw === "")
      return { ok: true, key: KEY, status: "empty", serialized: null,
        sealedStages: 0, presentEmpty: raw === "" };
    try {
      var v = validateSerialized(raw);
      return { ok: true, key: KEY, status: "valid", serialized: raw,
        sealedStages: v.sealedStages };
    } catch (e) {
      return { ok: false, key: KEY, status: "corrupt", serialized: null,
        sealedStages: 0, error: e.message,
        note: "inspect does not quarantine or modify the stored " +
          "bytes; load/save/clear handle quarantine explicitly" };
    }
  }

  /* ---- clear (explicit owner action only) ------------------------ */
  function clearPipeline(storage, opts) {
    checkStorage(storage);
    opts = checkOpts(opts);
    requireDeps();
    if (opts.ownerConfirmed !== true)
      fail("clear refused: clearing the persisted three-role pipeline " +
        "is an explicit owner action and requires " +
        "opts.ownerConfirmed === true; nothing was removed",
        "THREE_ROLE_STORE_OWNER_CONFIRMATION", { key: KEY });
    var raw = readRaw(storage);
    if (raw === null || raw === "")
      return { ok: true, key: KEY, status: "already-absent",
        cleared: false, presentEmpty: raw === "",
        quarantineKey: null,
        note: "nothing stored under the main key; quarantine slots, " +
          "if any, were preserved" };
    /* Corrupt bytes are evidence: quarantine a copy before the
       owner-confirmed delete, and report the actual slot. If
       quarantine fails, refuse the clear rather than destroy the
       only copy silently. */
    var quarantineKey = null;
    try { validateSerialized(raw); }
    catch (e) {
      try { quarantineKey = quarantine(storage, raw, opts); }
      catch (qe) {
        fail("clear refused: stored bytes are corrupt (" + e.message +
          ") and quarantine failed (" + qe.message + "); deleting " +
          "would destroy the only copy, so the main key was left " +
          "untouched", "THREE_ROLE_STORE_CORRUPT",
          { key: KEY, quarantineKey: null, quarantineError: qe.message });
      }
    }
    if (typeof storage.removeItem !== "function")
      fail("clear refused: storage has no removeItem; nothing was removed",
        "THREE_ROLE_STORE_WRITE", { key: KEY, reason: "delete-unsupported",
          quarantineKey: quarantineKey });
    writeCas(storage, null, raw, opts);
    return { ok: true, key: KEY, status: "cleared", cleared: true,
      quarantineKey: quarantineKey,
      note: quarantineKey
        ? "corrupt bytes were quarantined at " + quarantineKey +
          " before clearing; quarantine slots are preserved"
        : "main key removed; quarantine slots, if any, were preserved" };
  }

  function createStore(storage) {
    checkStorage(storage);
    return {
      save: function (input, opts) { return savePipeline(storage, input, opts); },
      load: function (opts) { return loadPipeline(storage, opts); },
      loadSerialized: function (opts) { return loadSerialized(storage, opts); },
      inspect: function (opts) { return inspectPipeline(storage, opts); },
      clear: function (opts) { return clearPipeline(storage, opts); }
    };
  }

  var api = { VERSION: VERSION, KEY: KEY, CORRUPT_KEY: KEY + ".corrupt",
    MAX_QUARANTINE_SLOT: MAX_QUARANTINE_SLOT,
    savePipeline: savePipeline, loadPipeline: loadPipeline,
    loadSerialized: loadSerialized, inspectPipeline: inspectPipeline,
    clearPipeline: clearPipeline, createStore: createStore };
  root.ApexThreeRoleStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
