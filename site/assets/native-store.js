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
  function storageAdapter(storage) {
    return {
      load: function () {
        var raw = storage.getItem(KEY); if (!raw) return [];
        try { var parsed = JSON.parse(raw);
          if (!Array.isArray(parsed) || parsed.some(function(r){return !verifyRecord(r);})) throw new Error("invalid records");
          return parsed; }
        catch (e) { try{storage.setItem(KEY+".corrupt",raw);}catch(_){}
          throw new Error("native store corrupt — quarantined, refusing silent overwrite"); }
      },
      save: function (records) {
        (records || []).forEach(function (r) {
          if (!verifyRecord(r)) throw new Error("refusing to store record failing integrity: " + (r && r.id));
        });
        storage.setItem(KEY, JSON.stringify(records || []));
        return records;
      },
      exportJson: function (records) {
        return JSON.stringify({ version: VERSION, exportedAt: new Date().toISOString(),
          records: records || [] }, null, 2);
      },
      importJson: function (json) {
        var parsed = JSON.parse(json);
        var records = Array.isArray(parsed) ? parsed : parsed.records;
        if (!Array.isArray(records) || records.some(function (r) { return !verifyRecord(r); }))
          throw new Error("import refused: invalid or tampered native records");
        return records;
      }
    };
  }
  var api = { VERSION: VERSION, KEY: KEY, createRecord: createRecord,
    verifyRecord: verifyRecord, addInvestigationStep: addInvestigationStep,
    recordOutcome: recordOutcome, retrieve: retrieve, storageAdapter: storageAdapter };
  root.ApexNativeStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
