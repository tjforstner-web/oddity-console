"use strict";
/* ApexVoidX unknowns register: persistent, explicit unknowns.
   An unknown is not a vague note: it carries the claim it blocks, when it
   opened, what would resolve it, an owner, and a status. Closing requires
   evidence; deleting an unknown is not supported. Pure functions plus an
   optional localStorage adapter; no network, no publication, no scoring.

   Cross-tab writes (Milestone A12): adapter.save() is compare-and-swap
   against the exact raw bytes freshly loaded on each attempt
   (atomic-store.js compareAndSwap when present; otherwise an equivalent
   re-read-and-compare before writing), never an unconditional overwrite.
   The adapter remembers the register it last loaded (the baseline);
   save() three-way merges baseline / caller's register / fresh stored
   register: entries only the caller changed are applied, entries only
   another tab changed (or added) are preserved, an entry both tabs
   changed differently is an explicit conflict refusal (the rival entry
   stands, the caller's change is NOT saved), and deleting a baseline
   entry is refused outright. A freshly-opened duplicate of an unknown
   another tab already opened for the same claim is deduplicated, not
   doubled and not a conflict. If another tab merges after our setItem
   but before the CAS read-back, the CAS reports a conflict although our
   write landed; the retry loop recognises its own landed entries (the
   merge then equals the fresh register) instead of duplicating them or
   falsely reporting failure, including on the final attempt. Bounded
   retries (opts.maxConflictRetries, default 3, opts.onConflict notified
   per CAS conflict); exhaustion is an explicit UNKNOWNS_CONFLICT error
   with nothing of the caller's written. Saving through an adapter that
   never loaded merges append-only onto the stored register (it cannot
   delete or overwrite stored entries; same-id different content is a
   conflict). Corrupt stored bytes (unparseable, not an array, invalid
   or duplicate-id entries) are quarantined byte-for-byte into a
   CAS-claimed ".corrupt" slot (".corrupt.2", ... when a slot already
   holds different bytes — a previous quarantine is never overwritten)
   and the operation is refused; the main key is left untouched.
   Honest limit: localStorage has no true atomic CAS (see
   atomic-store.js header for the remaining check-then-write window). */
(function (root) {
  var VERSION = "unknowns-register-v1-2026-12-26";
  var KEY = "apexvoidx-unknowns-register-v1";
  var STATUSES = ["open", "investigating", "resolved", "accepted-risk"];
  var nodeAtomic = null;
  if (typeof module !== "undefined" && module.exports &&
      typeof require === "function") {
    try { nodeAtomic = require("./atomic-store.js"); } catch (e) { nodeAtomic = null; }
  }
  function atomicMod() { return nodeAtomic || root.ApexAtomicStore || null; }
  function text(v) { return String(v == null ? "" : v).trim(); }
  function isDate(s) { return typeof s === "string" && !isNaN(Date.parse(s)); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function slug(s) {
    return text(s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "unknown";
  }
  function validateEntry(e) {
    var errors = [];
    if (!e || typeof e !== "object") return { ok: false, errors: ["entry must be an object"] };
    if (!text(e.unknown) || text(e.unknown).length < 8) errors.push("unknown must be a substantive statement");
    if (!text(e.resolutionTest) || text(e.resolutionTest).length < 8) errors.push("resolutionTest must say what evidence would close this unknown");
    if (!text(e.owner)) errors.push("owner is required");
    if (!isDate(e.openedAt)) errors.push("openedAt must be a parseable timestamp");
    if (STATUSES.indexOf(e.status) < 0) errors.push("status must be one of " + STATUSES.join(", "));
    if (e.status === "resolved" && !text(e.resolutionEvidence)) errors.push("resolved unknown requires resolutionEvidence");
    if (e.status === "accepted-risk" && !text(e.riskAcceptance)) errors.push("accepted-risk requires an explicit riskAcceptance note");
    return { ok: errors.length === 0, errors: errors };
  }
  /* Null-prototype id maps throughout: an id like "__proto__" must be
     a real entry, never a prototype mutation that bypasses the
     duplicate check. */
  function validateRegister(register) {
    var errors = [];
    if (!Array.isArray(register)) return { ok: false, errors: ["register must be an array"] };
    var seen = Object.create(null);
    register.forEach(function (e, i) {
      if (!e || typeof e !== "object" || Array.isArray(e)) {
        errors.push("entry " + i + " must be an object"); return;
      }
      if (typeof e.id !== "string" || !e.id) {
        errors.push("entry " + i + " invalid: missing/duplicate id"); return;
      }
      if (seen[e.id]) errors.push("entry " + i + " invalid: missing/duplicate id: " + e.id);
      seen[e.id] = 1;
      var v = validateEntry(e);
      v.errors.forEach(function (m) { errors.push("entry " + i + " (" + e.id + "): " + m); });
    });
    return { ok: errors.length === 0, errors: errors };
  }
  function openUnknown(input, existing, opts) {
    opts = opts || {}; existing = Array.isArray(existing) ? existing : [];
    var openedAt = opts.now || new Date().toISOString();
    var base = slug((input && input.claimId ? input.claimId + "-" : "") + text(input && input.unknown));
    var id = base, n = 2;
    var ids = Object.create(null);
    existing.forEach(function (e) { if (e && e.id) ids[e.id] = 1; });
    while (ids[id]) id = base + "-" + (n++);
    var entry = {
      id: id,
      unknown: text(input && input.unknown),
      claimId: text(input && input.claimId) || null,
      claim: text(input && input.claim) || null,
      openedAt: openedAt,
      resolutionTest: text(input && input.resolutionTest),
      owner: text(input && input.owner) || "unassigned",
      status: "open",
      source: text(input && input.source) || "manual",
      history: [{ at: openedAt, event: "opened", note: text(input && input.note) || null }]
    };
    var v = validateEntry(entry);
    if (!v.ok) throw new Error("cannot open unknown: " + v.errors.join("; "));
    return entry;
  }
  /* Append unknowns from a Competitive Engine assessment. Duplicates of an
     already-open unknown for the same claim are not re-opened. */
  function fromAssessment(assessment, existing, opts) {
    opts = opts || {}; existing = Array.isArray(existing) ? existing : [];
    var claim = text(assessment && assessment.claim);
    var claimId = text(opts.claimId) || slug(claim).slice(0, 48);
    var wanted = [];
    ((assessment && assessment.missingEvidence) || []).forEach(function (m) { wanted.push(m); });
    ((assessment && assessment.abstainReasons) || []).forEach(function (m) {
      if (wanted.indexOf(m) < 0) wanted.push("Abstention: " + m);
    });
    var added = [], register = existing.slice();
    wanted.forEach(function (w) {
      var dup = register.some(function (e) {
        return e.claimId === claimId && e.unknown === w && e.status !== "resolved";
      });
      if (dup) return;
      var entry = openUnknown({
        unknown: w, claimId: claimId, claim: claim,
        resolutionTest: "Supply the missing evidence named here with exact passage, source, retrievedAt, locator and passage hash, then re-run the assessment.",
        owner: opts.owner || "owner", source: "competitive-engine"
      }, register, opts);
      register.push(entry); added.push(entry);
    });
    return { register: register, added: added };
  }
  function transition(register, id, status, opts) {
    opts = opts || {};
    if (STATUSES.indexOf(status) < 0) throw new Error("unknown status: " + status);
    var at = opts.now || new Date().toISOString();
    var found = false;
    var next = (register || []).map(function (e) {
      if (e.id !== id) return e;
      found = true;
      var copy = Object.assign({}, e, { status: status });
      if (status === "resolved") copy.resolutionEvidence = text(opts.evidence);
      if (status === "accepted-risk") copy.riskAcceptance = text(opts.note);
      copy.history = (e.history || []).concat([{ at: at, event: status, note: text(opts.note || opts.evidence) || null }]);
      var v = validateEntry(copy);
      if (!v.ok) throw new Error("cannot transition unknown: " + v.errors.join("; "));
      return copy;
    });
    if (!found) throw new Error("unknown not found: " + id);
    return next;
  }
  function summarize(register) {
    var counts = { total: 0, open: 0, investigating: 0, resolved: 0, "accepted-risk": 0, invalid: 0 };
    (register || []).forEach(function (e) {
      counts.total++;
      if (!validateEntry(e).ok) counts.invalid++;
      else counts[e.status]++;
    });
    return counts;
  }

  /* ---- CAS persistence (A12) ------------------------------------- */
  function sameJson(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    var ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
    if (ka.length !== kb.length) return false;
    for (var i = 0; i < ka.length; i++)
      if (ka[i] !== kb[i] || !sameJson(a[ka[i]], b[kb[i]])) return false;
    return true;
  }
  function isFreshOpen(e) {
    return e.status === "open" && Array.isArray(e.history) &&
      e.history.length === 1 && e.history[0] && e.history[0].event === "opened";
  }
  /* Same unknown in substance, ignoring openedAt/history/status
     progression: two tabs opening the same assessment unknown. */
  function sameSubstance(a, b) {
    return a.unknown === b.unknown && a.claimId === b.claimId &&
      a.claim === b.claim && a.resolutionTest === b.resolutionTest &&
      a.owner === b.owner && a.source === b.source;
  }
  function byId(register) {
    var map = Object.create(null);
    register.forEach(function (e) { map[e.id] = e; });
    return map;
  }
  /* Three-way merge. Returns {merged, conflictIds}. Fresh order is
     preserved; the caller's new entries append in caller order. */
  function mergeRegisters(baseline, ours, fresh) {
    var base = byId(baseline), our = byId(ours), freshById = byId(fresh);
    var merged = [], conflictIds = [];
    fresh.forEach(function (f) {
      var b = base[f.id], o = our[f.id];
      if (!o) { merged.push(f); return; } // rival-added, or deletion (refused earlier)
      if (sameJson(o, f)) { merged.push(f); return; } // identical / own landed
      if (b && sameJson(o, b)) { merged.push(f); return; } // only rival changed it
      if (b && sameJson(f, b)) { merged.push(o); return; } // only we changed it
      /* Both tabs opened the same unknown (same deterministic id):
         our freshly-opened copy is a duplicate of the stored one —
         keep the stored entry, including any progression on it,
         rather than doubling it or resurrecting it over a resolution. */
      if (isFreshOpen(o) && sameSubstance(o, f)) { merged.push(f); return; }
      conflictIds.push(f.id);
      merged.push(f);
    });
    ours.forEach(function (o) {
      if (freshById[o.id]) return;
      var b = base[o.id];
      if (b) {
        /* Stored entry vanished under us (restore/other tool): an
           unchanged copy does not resurrect it; a changed copy is an
           explicit conflict, never a silent re-add. */
        if (!sameJson(o, b)) conflictIds.push(o.id);
        return;
      }
      /* Cross-tab duplicate under a different id (slug suffix): a
         freshly-opened unknown the stored register already holds
         unresolved for the same claim is not opened twice. */
      if (isFreshOpen(o) && fresh.some(function (f) {
            return f.claimId === o.claimId && f.unknown === o.unknown &&
              f.status !== "resolved";
          })) return;
      merged.push(o);
    });
    return { merged: merged, conflictIds: conflictIds };
  }
  function registersEqual(a, b) {
    return a.length === b.length && a.every(function (e, i) {
      return sameJson(e, b[i]);
    });
  }
  /* Claim a quarantine slot without ever overwriting different bytes
     already there (A10 discipline): CAS when atomic-store is present,
     otherwise re-read immediately before writing and treat a read-back
     showing a rival's bytes as a lost slot claim (next suffix). */
  function quarantine(storage, key, raw) {
    for (var n = 1; n <= 100; n++) {
      var qk = key + ".corrupt" + (n === 1 ? "" : "." + n);
      var existing;
      try { existing = storage.getItem(qk); }
      catch (e) { continue; /* unreadable slot: never overwrite unknown bytes */ }
      if (existing === raw) return qk;
      if (existing != null && existing !== "") continue;
      var atomic = atomicMod();
      if (atomic && typeof atomic.compareAndSwap === "function") {
        var result = atomic.compareAndSwap(storage,
          { key: qk, expected: existing == null ? null : "", value: raw });
        if (result.ok) return qk;
        if (result.conflict) {
          if (result.actualValue === raw) return qk;
          continue;
        }
        throw new Error("quarantine write failed for " + qk + " (" +
          result.reason + "): " + (result.error || "unknown storage error"));
      }
      var current;
      try { current = storage.getItem(qk); } catch (e) { continue; }
      if (current === raw) return qk;
      if (current != null && current !== "") continue;
      storage.setItem(qk, raw);
      var back = storage.getItem(qk);
      if (back === raw) return qk;
      if (back != null && back !== "") continue;
      throw new Error("quarantine read-back mismatch for " + qk);
    }
    throw new Error("no free quarantine key for " + key);
  }
  function conflictError(message, info) {
    var err = new Error(message);
    err.code = "UNKNOWNS_CONFLICT";
    err.conflict = true;
    if (info) {
      err.conflictIds = info.conflictIds || null;
      err.reason = info.reason || null;
      err.attempts = info.attempts || null;
    }
    return err;
  }

  function storageAdapter(storage, key) {
    key = key || KEY;
    if (!storage || typeof storage.getItem !== "function" ||
        typeof storage.setItem !== "function")
      throw new Error("storage with getItem/setItem required");
    /* {raw, register}: the register this adapter last loaded, or after
       a save the caller's register that was merged in (so re-saving it,
       or a register derived from the returned merge, is not mistaken
       for deleting the rival entries the merge preserved). */
    var baseline = null;
    function loadRaw() {
      var raw;
      try { raw = storage.getItem(key); }
      catch (e) {
        var readErr = new Error("unknowns register read failed: " + e.message);
        readErr.code = "UNKNOWNS_READ";
        throw readErr;
      }
      if (raw == null) return { register: [], raw: null };
      raw = String(raw);
      if (raw === "") return { register: [], raw: "" };
      var parsed = null, errors = [];
      try { parsed = JSON.parse(raw); }
      catch (e) { errors.push("stored data is not valid JSON: " + e.message); }
      if (!errors.length) {
        var v = validateRegister(parsed);
        if (!v.ok) errors = v.errors;
      }
      if (errors.length) {
        var quarantineKey = null, quarantineError = null;
        try { quarantineKey = quarantine(storage, key, raw); }
        catch (e) { quarantineError = e.message; }
        var err = new Error("unknowns register corrupt — " +
          (quarantineKey
            ? "quarantined at " + quarantineKey
            : "quarantine failed (" + quarantineError + ")") +
          ", refusing silent overwrite: " + errors.join("; "));
        err.code = "UNKNOWNS_CORRUPT";
        err.quarantineKey = quarantineKey;
        err.errors = errors;
        throw err;
      }
      return { register: parsed, raw: raw };
    }
    function load() {
      var loaded = loadRaw();
      baseline = { raw: loaded.raw, register: clone(loaded.register) };
      return clone(loaded.register);
    }
    /* Returns {ok:true} or {conflict:true, reason}; storage failures
       throw. A conflict means the rival tab's bytes were preserved. */
    function casWrite(expectedRaw, raw) {
      var atomic = atomicMod();
      if (atomic && typeof atomic.compareAndSwap === "function") {
        var result = atomic.compareAndSwap(storage,
          { key: key, expected: expectedRaw, value: raw });
        if (result.ok) return { ok: true };
        if (result.conflict) return { conflict: true, reason: result.reason };
        var err = new Error("unknowns register save failed (" + result.reason +
          "): " + (result.error || "unknown storage error") +
          (result.uncertain
            ? "; the write may or may not have landed — reload before retrying"
            : "; nothing was written"));
        err.code = "UNKNOWNS_WRITE";
        err.reason = result.reason;
        err.uncertain = !!result.uncertain;
        throw err;
      }
      var current;
      try { current = storage.getItem(key); }
      catch (e) {
        var readErr = new Error("unknowns register save failed (read-failed): " +
          e.message + "; nothing was written");
        readErr.code = "UNKNOWNS_WRITE"; readErr.reason = "read-failed";
        throw readErr;
      }
      current = current == null ? null : String(current);
      if (current !== expectedRaw)
        return { conflict: true, reason: "stale-expected" };
      storage.setItem(key, raw);
      if (storage.getItem(key) !== raw)
        /* Rival landed after our setItem, before the read-back: a
           conflict for the retry loop (own-landed check, then merge). */
        return { conflict: true, reason: "concurrent-change" };
      return { ok: true };
    }
    function save(register, opts) {
      opts = opts || {};
      var maxRetries = opts.maxConflictRetries === undefined
        ? 3 : opts.maxConflictRetries;
      if (!Number.isInteger(maxRetries) || maxRetries < 0 || maxRetries > 10)
        throw new Error("maxConflictRetries must be an integer in [0,10]");
      var v = validateRegister(register);
      if (!v.ok)
        throw new Error("refusing to save invalid unknowns register: " +
          v.errors.join("; "));
      var ours = clone(register);
      var base = baseline ? baseline.register : [];
      var ourById = byId(ours);
      var deleted = base.filter(function (e) { return !ourById[e.id]; })
        .map(function (e) { return e.id; });
      if (deleted.length) {
        var delErr = new Error("refusing to save: deleting an unknown is " +
          "not supported (missing baseline entr" +
          (deleted.length === 1 ? "y " : "ies ") + deleted.join(", ") +
          "); nothing was written");
        delErr.code = "UNKNOWNS_DELETE_REFUSED";
        throw delErr;
      }
      for (var attempt = 0; ; attempt++) {
        var loaded = loadRaw();
        var plan = mergeRegisters(base, ours, loaded.register);
        if (plan.conflictIds.length)
          throw conflictError("unknowns register concurrent-write conflict: " +
            "another tab changed the same unknown(s) first (" +
            plan.conflictIds.join(", ") + "); yours was NOT saved and " +
            "theirs was not overwritten — reload and re-apply",
            { conflictIds: plan.conflictIds, reason: "same-unknown",
              attempts: attempt + 1 });
        if (registersEqual(plan.merged, loaded.register)) {
          /* Nothing to write: no change, a deduplicated duplicate, or
             our own write already landed under a rival merge. */
          baseline = { raw: loaded.raw, register: clone(ours) };
          return clone(loaded.register);
        }
        var raw = JSON.stringify(plan.merged);
        var saved = casWrite(loaded.raw, raw);
        if (saved.ok) {
          baseline = { raw: raw, register: clone(ours) };
          return clone(plan.merged);
        }
        var willRetry = attempt < maxRetries;
        if (typeof opts.onConflict === "function") {
          try {
            opts.onConflict({ key: key, attempt: attempt + 1,
              reason: saved.reason, willRetry: willRetry });
          } catch (e) { /* notification only */ }
        }
        if (!willRetry) {
          /* Final attempt conflicted: our write may still have landed
             under a rival merge after setItem. Verify before reporting
             failure — never a false NOT saved. */
          var finalLoaded = loadRaw();
          var finalPlan = mergeRegisters(base, ours, finalLoaded.register);
          if (!finalPlan.conflictIds.length &&
              registersEqual(finalPlan.merged, finalLoaded.register)) {
            baseline = { raw: finalLoaded.raw, register: clone(ours) };
            return clone(finalLoaded.register);
          }
          if (finalPlan.conflictIds.length)
            throw conflictError("unknowns register concurrent-write conflict: " +
              "another tab changed the same unknown(s) first (" +
              finalPlan.conflictIds.join(", ") + "); yours was NOT saved " +
              "and theirs was not overwritten — reload and re-apply",
              { conflictIds: finalPlan.conflictIds, reason: "same-unknown",
                attempts: attempt + 1 });
          throw conflictError("unknowns register concurrent-write conflict: " +
            "another tab kept writing first (" + (saved.reason || "stale-expected") +
            "); giving up after " + (attempt + 1) + " attempt(s) — yours " +
            "was NOT saved and no stored unknown was overwritten; retry the save",
            { reason: saved.reason, attempts: attempt + 1 });
        }
      }
    }
    return {
      load: load,
      save: save,
      exportJson: function (register) {
        return JSON.stringify({ version: VERSION, exportedAt: new Date().toISOString(), register: register || [] }, null, 2);
      },
      importJson: function (json) {
        var parsed = typeof json === "string" ? JSON.parse(json) : json;
        var register = Array.isArray(parsed) ? parsed : parsed && parsed.register;
        var v = validateRegister(register);
        if (!v.ok) throw new Error("import invalid: " + v.errors.join("; "));
        return register;
      }
    };
  }
  var api = { VERSION: VERSION, KEY: KEY, CORRUPT_KEY: KEY + ".corrupt",
    STATUSES: STATUSES, validateEntry: validateEntry,
    validateRegister: validateRegister,
    openUnknown: openUnknown, fromAssessment: fromAssessment, transition: transition,
    summarize: summarize, storageAdapter: storageAdapter };
  root.ApexUnknownsRegister = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
