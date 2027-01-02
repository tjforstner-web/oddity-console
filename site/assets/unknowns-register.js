"use strict";
/* ApexVoidX unknowns register: persistent, explicit unknowns.
   An unknown is not a vague note: it carries the claim it blocks, when it
   opened, what would resolve it, an owner, and a status. Closing requires
   evidence; deleting an unknown is not supported. Pure functions plus an
   optional localStorage adapter; no network, no publication, no scoring. */
(function (root) {
  var VERSION = "unknowns-register-v1-2026-12-26";
  var STATUSES = ["open", "investigating", "resolved", "accepted-risk"];
  function text(v) { return String(v == null ? "" : v).trim(); }
  function isDate(s) { return typeof s === "string" && !isNaN(Date.parse(s)); }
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
  function openUnknown(input, existing, opts) {
    opts = opts || {}; existing = Array.isArray(existing) ? existing : [];
    var openedAt = opts.now || new Date().toISOString();
    var base = slug((input && input.claimId ? input.claimId + "-" : "") + text(input && input.unknown));
    var id = base, n = 2;
    var ids = {}; existing.forEach(function (e) { ids[e.id] = 1; });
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
  function storageAdapter(storage, key) {
    key = key || "apexvoidx-unknowns-register-v1";
    var corruptStoredValue = false;
    var storageLoaded = false;
    return {
      load: function () {
        var raw;
        try { raw = storage.getItem(key); }
        catch (e) {
          corruptStoredValue = true;
          throw new Error("Unknowns Register storage could not be read; original bytes are preserved.");
        }
        if (raw === null || raw === "") { storageLoaded = true; return []; }
        var parsed;
        try { parsed = JSON.parse(raw); }
        catch (e) {
          corruptStoredValue = true;
          throw new Error("Unknowns Register JSON is unreadable; original bytes are preserved and writes are blocked.");
        }
        if (!Array.isArray(parsed)) {
          corruptStoredValue = true;
          throw new Error("Unknowns Register has an invalid stored shape; original bytes are preserved and writes are blocked.");
        }
        storageLoaded = true;
        return parsed;
      },
      save: function (register) {
        if (corruptStoredValue)
          throw new Error("Unknowns Register save refused; unreadable original bytes remain preserved until explicit recovery and page reload.");
        if (!storageLoaded) {
          var existing;
          try { existing = storage.getItem(key); }
          catch (e) {
            corruptStoredValue = true;
            throw new Error("Unknowns Register save refused; existing storage could not be read.");
          }
          if (existing !== null && existing !== "")
            throw new Error("Unknowns Register save refused until existing storage has been loaded and validated.");
          storageLoaded = true;
        }
        if (typeof window !== "undefined" && window.document) {
          var election = window.ApexVoidXWriterElectionInstance;
          if (!election || typeof election.assertCanMutate !== "function")
            throw new Error("Shared Design A writer election is unavailable; unknowns register writes are disabled.");
          election.assertCanMutate();
        }
        var serialized = JSON.stringify(register || []);
        storage.setItem(key, serialized);
        if (storage.getItem(key) !== serialized)
          throw new Error("Unknowns register did not verify after write.");
        return register;
      },
      exportJson: function (register) {
        return JSON.stringify({ version: VERSION, exportedAt: new Date().toISOString(), register: register || [] }, null, 2);
      },
      importJson: function (json) {
        var parsed = typeof json === "string" ? JSON.parse(json) : json;
        var register = Array.isArray(parsed) ? parsed : parsed && parsed.register;
        if (!Array.isArray(register)) throw new Error("import must contain a register array");
        register.forEach(function (e, i) {
          var v = validateEntry(e);
          if (!v.ok) throw new Error("import entry " + i + " invalid: " + v.errors.join("; "));
        });
        return register;
      }
    };
  }
  var api = { VERSION: VERSION, STATUSES: STATUSES, validateEntry: validateEntry,
    openUnknown: openUnknown, fromAssessment: fromAssessment, transition: transition,
    summarize: summarize, storageAdapter: storageAdapter };
  root.ApexUnknownsRegister = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
