/* ApexVoidX Continuous Learning & Self-Preservation (clr-v1),
   2026-12-22. Permanent directive: learn from everything,
   including development, defects, corrections and audits;
   compounding intelligence AND compounding reliability.

   Ownership (dedupe): ACI owns outcome/policy learning,
   learning.js owns verdict weights, runtime.js owns modes/
   permissions/continuity. This module owns ONLY the
   operational learning ledger (events, lessons, governance
   stages, retrieval-before-operation, measured application)
   and the Resilience Engine (fault isolation, health and
   near-failure monitoring, checkpoints, corruption and
   regression detection, safe mode, verified backup restore,
   last-known-good). It delegates; it never duplicates a
   grader, a memory store or a promotion gate.

   Governance stages are distinct and enforced in order:
   recorded -> proposed -> validated -> approved.
   Validation is recomputed from raw control/treatment case
   outcomes, never from asserted rates. Approval requires
   owner === true exactly. This module can never promote,
   publish or modify production: those requests are refused
   with requires-owner-authorization, always.

   The ledger is hash-chained (FNV-1a, tamper-evident, not
   cryptographic). Import verifies the whole chain and
   refuses tamper, rollback and same-length forks against
   a pinned head. Asserted verified/approved/score fields
   in input are dropped, never trusted. Inputs are never
   mutated. Advisory re scores: scoreEffect /
   confidenceEffect / publicationEffect are always "none".
   Mechanism only; genuine improvement on real records is
   measured, never assumed. Rating unchanged. Not AGI/ASI. */
(function (root) {
  "use strict";
  var CATEGORIES = ["scan", "investigation", "development", "bug",
    "bug-fix", "security-audit", "performance", "failure",
    "success", "user-correction", "evaluation", "audio",
    "offline", "near-failure", "recovery", "operation"];
  var STAGES = ["recorded", "proposed", "validated", "approved"];
  var SPEC = Object.freeze({
    version: "clr-v1",
    mechanism: true,
    demonstratedOnRealRecords: false,
    evidenceClass: "mechanism-only",
    advisory: true,
    scoreEffect: "none",
    confidenceEffect: "none",
    publicationEffect: "none",
    autoPromotion: false,
    autoPublication: false,
    autoProductionModification: false,
    categories: Object.freeze(CATEGORIES.slice()),
    stages: Object.freeze(STAGES.slice()),
    directive: "Every experience must have the opportunity to " +
      "become knowledge; every failure a preventative lesson; " +
      "every improvement tested before promotion.",
    honestLimits: Object.freeze([
      "Hash chain is FNV-1a tamper-evidence, not cryptography.",
      "Seeded historical lessons are recorded from project " +
        "reports; their fixes were verified then, not re-proven here.",
      "Measured improvement requires raw case outcomes; " +
        "asserted rates are refused.",
      "Browser persistence is per-browser local storage; " +
        "export a backup to move or preserve the ledger."
    ])
  });

  function isObj(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }
  function clone(v, depth) {
    depth = depth || 0;
    if (depth > 12) return null;
    if (v === null || typeof v !== "object") return v;
    if (Array.isArray(v))
      return v.map(function (x) {
        try { return clone(x, depth + 1); }
        catch (err) { return null; }
      });
    var out = {};
    Object.keys(v).forEach(function (k) {
      if (k === "__proto__" || k === "constructor" || k === "prototype")
        return;
      try { out[k] = clone(v[k], depth + 1); }
      catch (err) { out[k] = null; /* hostile getter contained */ }
    });
    return out;
  }
  function stable(v, depth) {
    depth = depth || 0;
    if (depth > 12) return "null";
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v))
      return "[" + v.map(function (x) {
        return stable(x, depth + 1); }).join(",") + "]";
    return "{" + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ":" + stable(v[k], depth + 1);
    }).join(",") + "}";
  }
  function hash(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return ("0000000" + h.toString(16)).slice(-8);
  }
  function str(v, max) {
    return typeof v === "string" && v.trim().length > 0 &&
      v.length <= (max || 2000) ? v.trim() : null;
  }
  function strList(v, maxItems, maxLen) {
    if (!Array.isArray(v) || v.length > (maxItems || 24)) return null;
    var out = [];
    for (var i = 0; i < v.length; i++) {
      var s = str(v[i], maxLen || 120);
      if (!s) return null;
      if (out.indexOf(s) < 0) out.push(s);
    }
    return out;
  }
  function refuse(reason, extra) {
    var out = { ok: false, reason: reason,
      scoreEffect: "none", confidenceEffect: "none",
      publicationEffect: "none" };
    if (isObj(extra)) Object.keys(extra).forEach(function (k) {
      out[k] = extra[k]; });
    return out;
  }
  function advisory(extra) {
    var out = { ok: true, scoreEffect: "none",
      confidenceEffect: "none", publicationEffect: "none" };
    if (isObj(extra)) Object.keys(extra).forEach(function (k) {
      out[k] = extra[k]; });
    return out;
  }

  /* ---- Historical lessons: real defects from project reports.
     Recorded with root cause, correction and prevention.
     Stage "validated": each fix was independently verified
     in its own build report; approval/promotion of any new
     change remains the owner's, never this module's. ---- */
  var HISTORICAL = [
    { id: "lesson-signal-demotion-2026-12-21",
      category: "bug",
      title: "Signal demotion: .map index passed as imported flag",
      component: "intelligence-signals",
      rootCause: "Bare .map(normalizeSignal) passed the array " +
        "index as the imported flag, forcing every published " +
        "signal after the first to Draft on load/reload/export.",
      correction: "Explicit single-argument wrapper at all three " +
        "call sites; import path still passes imported=true so " +
        "the publication gate stayed intact. Regression test added.",
      prevention: "Never pass a multi-parameter function bare to " +
        ".map/.forEach; wrap it. Any status-flag parameter must " +
        "be set explicitly and regression-tested at index > 0.",
      tags: ["map-callback-arity", "status-flag", "publication-gate",
        "silent-demotion"],
      evidenceRef: "PRESTIGE_BUILD_COMPLETION_2026-12-21.md",
      occurredAt: "2026-12-21" },
    { id: "lesson-asserted-promotion-2026-12-22",
      category: "security-audit",
      title: "Promotion gates trusted asserted fields",
      component: "promotion-gates",
      rootCause: "ACS/IME/ODI promotion and certification gates " +
        "trusted caller-asserted n, scores and case ids; a forged " +
        "n=999 with one case id promoted. Baselines could be " +
        "lowballed and held-out sets relabelled copies of training.",
      correction: "Gates recompute from recorded raw cases, " +
        "require unique disjoint case ids exactly matching n, " +
        "unique held-out content, and recorded scores beating " +
        "baseline; attack regression probes added.",
      prevention: "Never trust asserted counts, rates, baselines " +
        "or approvals. Recompute from raw recorded evidence; " +
        "require disjoint unique ids and content; owner approval " +
        "only as === true.",
      tags: ["asserted-fields", "promotion-gate", "recompute",
        "held-out", "forgery"],
      evidenceRef: "COGNITIVE_SUPERSTRUCTURE_2026-12-22.md; " +
        "SINGULARITY_MULTIPLIED_2026-12-22.md; " +
        "BEYOND_FRONTIER_2026-12-22.md",
      occurredAt: "2026-12-22" },
    { id: "lesson-stale-hash-2026-12-21",
      category: "bug",
      title: "Stale hashes shipped in a deliverable report",
      component: "release-integrity",
      rootCause: "ENGINEERING.md was generated pre-fix and " +
        "circulated with superseded hashes; byte-identity across " +
        "app-v2, site/ and gh-pages was a manual claim, not enforced.",
      correction: "Report banner-regenerated with superseding " +
        "values; SHA256SUMS manifest pinned and checked in CI " +
        "(push, PR and weekly scheduled, fetching gh-pages) plus " +
        "a local three-copy check binding app-v2.",
      prevention: "Every deliverable hash must be regenerated " +
        "post-fix and enforced by a manifest check, never " +
        "asserted. Drift in any copy must fail a check.",
      tags: ["stale-hash", "manifest", "byte-identity", "ci-check",
        "deliverable"],
      evidenceRef: "ACI_BUILD_2026-12-21.md",
      occurredAt: "2026-12-21" },
    { id: "lesson-memory-rollback-2026-12-22",
      category: "security-audit",
      title: "Memory load allowed rollback and fork adoption",
      component: "native-memory",
      rootCause: "Hash-chained stores accepted load() of an " +
        "older or same-length forked chain, silently discarding " +
        "newer lessons and negative evidence.",
      correction: "Import/load pins head hash and length; " +
        "rollback, empty-wipe and fork restores are refused; " +
        "conflicts retain both versions.",
      prevention: "Any chained store must pin its head and " +
        "refuse shorter or divergent restores; never adopt a " +
        "longer fork without owner authorization.",
      tags: ["rollback", "fork", "hash-chain", "memory", "provenance"],
      evidenceRef: "SINGULARITY_MULTIPLIED_2026-12-22.md; " +
        "UNIVERSAL_RUNTIME_APEXVOICE_2026-12-22.md",
      occurredAt: "2026-12-22" }
  ];

  /* Weakness signatures: how a subsequent operation is
     recognized as the same failure class before it runs. */
  var SIGNATURES = [
    { lessonId: "lesson-signal-demotion-2026-12-21",
      any: ["map-callback", ".map(", "foreach", "status-flag",
        "normalize", "demot"] },
    { lessonId: "lesson-asserted-promotion-2026-12-22",
      any: ["promot", "asserted", "certif", "baseline", "held-out",
        "heldout", "approval", " gate", "gates"] },
    { lessonId: "lesson-stale-hash-2026-12-21",
      any: ["hash", "manifest", "sha256", "byte-identical",
        "deliverable", "deploy"] },
    { lessonId: "lesson-memory-rollback-2026-12-22",
      any: ["rollback", "fork", "restore", "import", "load(",
        "memory", "chain"] }
  ];

  function cleanEvent(raw) {
    if (!isObj(raw)) return null;
    if (CATEGORIES.indexOf(raw.category) < 0) return null;
    var title = str(raw.title, 300);
    var detail = str(raw.detail, 2000);
    if (!title || !detail) return null;
    var tags = raw.tags === undefined ? [] : strList(raw.tags);
    if (!tags) return null;
    var ev = { category: raw.category, title: title, detail: detail,
      component: str(raw.component, 120) || "unspecified",
      tags: tags,
      outcome: ["success", "failure", "near-failure", "neutral"]
        .indexOf(raw.outcome) >= 0 ? raw.outcome : "neutral",
      rootCause: str(raw.rootCause, 1000),
      correction: str(raw.correction, 1000),
      prevention: str(raw.prevention, 1000),
      evidenceRef: str(raw.evidenceRef, 300) };
    return ev;
  }

  function createLedger(options) {
    var opts = isObj(options) ? options : {};
    var nowFn = typeof opts.now === "function" ? opts.now
      : function () { return new Date().toISOString(); };
    var events = [];       /* hash-chained learning events */
    var lessons = Object.create(null); /* id -> lesson record */
    var pinnedLessons = null; /* id -> prevention digest pin */
    var retrievals = [];   /* retrieval-before-operation log */
    var pinnedHead = null; /* {length, head} anti-rollback pin */

    function refreshPins() {
      pinnedHead = { length: events.length, head: head() };
      pinnedLessons = Object.create(null);
      Object.keys(lessons).forEach(function (id) {
        pinnedLessons[id] = hash(stable(lessons[id]));
      });
    }
    function head() {
      return events.length ? events[events.length - 1].hash : "genesis";
    }
    var EVENT_CAP = 50000;
    function capRefusal(needed) {
      return events.length + (needed || 1) > EVENT_CAP
        ? refuse("ledger event cap: 50000 events; export/archive " +
          "before recording more (record refused, store intact)")
        : null;
    }
    function append(ev) {
      if (events.length >= EVENT_CAP) return null;
      var rec = clone(ev);
      rec.seq = events.length + 1;
      rec.at = nowFn();
      rec.prev = head();
      rec.hash = hash(stable([rec.seq, rec.at, rec.prev,
        rec.category, rec.title, rec.detail, rec.component,
        rec.tags, rec.outcome, rec.rootCause, rec.correction,
        rec.prevention, rec.evidenceRef]));
      events.push(rec);
      refreshPins();
      return clone(rec);
    }
    function optField(v, max) {
      return v === null || (typeof v === "string" &&
        v.length > 0 && v.length <= max && v === v.trim());
    }
    function verifyChain(list) {
      var prev = "genesis";
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        if (!isObj(r) || r.seq !== i + 1 || r.prev !== prev)
          return { ok: false, at: i + 1, reason: "chain link broken" };
        if (CATEGORIES.indexOf(r.category) < 0 ||
            typeof r.title !== "string" ||
            typeof r.detail !== "string" ||
            typeof r.component !== "string" ||
            !Array.isArray(r.tags) ||
            r.tags.some(function (x) { return typeof x !== "string"; }) ||
            r.title.length > 300 || r.detail.length > 2000 ||
            r.component.length > 120 || r.tags.length > 24 ||
            !r.title.trim() || !r.detail.trim() ||
            !r.component.trim() ||
            r.tags.some(function (x) {
              return !x.trim() || x.length > 120 ||
                x !== x.trim(); }) ||
            typeof r.at !== "string" || r.at.length > 40 ||
            !isFinite(Date.parse(r.at)) ||
            Date.parse(r.at) > Date.now() + 86400000 ||
            ["success", "failure", "near-failure", "neutral"]
              .indexOf(r.outcome) < 0 ||
            !optField(r.rootCause, 1000) ||
            !optField(r.correction, 1000) ||
            !optField(r.prevention, 1000) ||
            !optField(r.evidenceRef, 300) ||
            r.title !== r.title.trim() ||
            r.detail !== r.detail.trim() ||
            r.component !== r.component.trim())
          return { ok: false, at: i + 1,
            reason: "event field types invalid" };
        var expect = hash(stable([r.seq, r.at, r.prev, r.category,
          r.title, r.detail, r.component, r.tags, r.outcome,
          r.rootCause, r.correction, r.prevention, r.evidenceRef]));
        if (expect !== r.hash)
          return { ok: false, at: i + 1, reason: "event hash mismatch" };
        prev = r.hash;
      }
      return { ok: true, length: list.length, head: prev };
    }


    function shapeValidValidation(v) {
      return isObj(v) &&
        Number.isInteger(v.treatmentN) && v.treatmentN >= 8 &&
        Number.isInteger(v.controlN) && v.controlN >= 8 &&
        Number.isInteger(v.treatmentWins) &&
        v.treatmentWins >= 0 && v.treatmentWins <= v.treatmentN &&
        Number.isInteger(v.controlWins) &&
        v.controlWins >= 0 && v.controlWins <= v.controlN &&
        typeof v.treatmentRate === "number" &&
        Math.abs(v.treatmentRate -
          v.treatmentWins / v.treatmentN) < 1e-9 &&
        typeof v.controlRate === "number" &&
        Math.abs(v.controlRate - v.controlWins / v.controlN) < 1e-9 &&
        typeof v.improvement === "number" &&
        Math.abs(v.improvement -
          (v.treatmentRate - v.controlRate)) < 1e-9 &&
        v.improvement >= 0.15;
    }
    function importStateInner(input) {
        if (isObj(input) && Array.isArray(input.events) &&
            input.events.length > 50000)
          return refuse("ledger import cap: 50000 events");
        if (isObj(input) && isObj(input.lessons) &&
            Object.keys(input.lessons).length > 5000)
          return refuse("ledger import cap: 5000 lessons");
        var raw = clone(input);
        if (!isObj(raw) || raw.version !== "clr-v1" ||
            !Array.isArray(raw.events) || !isObj(raw.lessons))
          return refuse("invalid ledger state");
        var check = verifyChain(raw.events);
        if (!check.ok)
          return refuse("ledger chain invalid at seq " + check.at +
            ": " + check.reason);
        if (raw.length !== raw.events.length ||
            raw.head !== check.head)
          return refuse("ledger head/length mismatch; asserted " +
            "head is not trusted");
        if (raw.lessonsDigest !== undefined &&
            raw.lessonsDigest !== hash(stable(raw.lessons)))
          return refuse("lessons digest mismatch; lessons are " +
            "bound to the exported state");
        if (pinnedHead && raw.events.length < pinnedHead.length)
          return refuse("rollback refused: imported ledger is " +
            "shorter than the pinned head");
        if (pinnedHead && pinnedHead.length > 0 &&
            raw.events.length === pinnedHead.length &&
            check.head !== pinnedHead.head)
          return refuse("fork refused: same length, different head");
        if (pinnedHead && pinnedHead.length > 0 &&
            raw.events.length > pinnedHead.length &&
            raw.events[pinnedHead.length - 1].hash !== pinnedHead.head)
          return refuse("divergent history refused: imported " +
            "chain does not extend the pinned head");
        /* Lessons rebuilt in known stages. Imported approval is
           never trusted: approved demotes to validated only
           with a shape-valid validation record, else proposed.
           Applications are sanitized, never preserved verbatim. */
        var cleanLessons = Object.create(null);
        Object.keys(raw.lessons).forEach(function (id) {
          if (id === "__proto__" || id === "constructor" ||
              id === "prototype") return;
          var l = raw.lessons[id];
          if (!isObj(l) || l.id !== id || id.length > 120 ||
              !str(l.title, 300) || !str(l.prevention, 1000)) return;
          var stage = STAGES.indexOf(l.stage) >= 0 ? l.stage
            : "proposed";
          var validVal = shapeValidValidation(l.validation);
          var hist = HISTORICAL.filter(function (h) {
            return h.id === id && h.prevention === l.prevention &&
              h.evidenceRef === l.evidenceRef &&
              h.title === l.title && h.rootCause === l.rootCause &&
              h.correction === l.correction;
          })[0];
          if (stage === "approved" || stage === "validated")
            stage = "proposed";
          if (hist) { stage = "validated"; validVal = true; }
          /* Imported validation is caller-asserted; only
             historical report-backed lessons restore validated. */
          var apps = [];
          if (Array.isArray(l.applications))
            l.applications.slice(0, 1000).forEach(function (a) {
              if (isObj(a) && typeof a.success === "boolean" &&
                  str(a.context, 500))
                apps.push({ at: str(a.at, 40), context: a.context,
                  success: a.success === true });
            });
          cleanLessons[id] = { id: id, title: l.title.trim(),
            component: str(l.component, 120) || "unspecified",
            tags: strList(l.tags) || [],
            rootCause: str(l.rootCause, 1000),
            correction: str(l.correction, 1000),
            prevention: l.prevention.trim(),
            evidenceRef: str(l.evidenceRef, 300),
            occurredAt: str(l.occurredAt, 40),
            stage: stage,
            validation: hist
              ? { source: "independent build report",
                  evidenceRef: hist.evidenceRef }
              : null,
            attempts: Number.isInteger(l.attempts) &&
              l.attempts >= 0 ? l.attempts : 0,
            usedCaseIds: Array.isArray(l.usedCaseIds)
              ? l.usedCaseIds.filter(function (x) {
                  return str(x, 120); })
                  .map(function (x) { return x.trim(); })
                  .slice(-2000) : [],
            applications: hist ? [] : apps };
          if (hist) {
            cleanLessons[id].tags = hist.tags.slice();
            cleanLessons[id].component = hist.component;
            cleanLessons[id].attempts = 0;
            cleanLessons[id].usedCaseIds = [];
            cleanLessons[id].occurredAt = hist.occurredAt;
          }
        });
        /* Negative evidence cannot be dropped or rewritten
           against a pinned state. */
        if (pinnedLessons) {
          var dropped = Object.keys(pinnedLessons).filter(
            function (id) {
              if (!cleanLessons[id]) return true;
              var merged = clone(cleanLessons[id]);
              merged.attempts = Math.max(merged.attempts || 0,
                (lessons[id] && lessons[id].attempts) || 0);
              merged.usedCaseIds = Array.from(new Set(
                (merged.usedCaseIds || []).concat(
                  (lessons[id] && lessons[id].usedCaseIds) || [])));
              cleanLessons[id] = merged;
              return hash(stable(merged)) !== pinnedLessons[id] &&
                hash(stable(Object.assign({}, merged,
                  { stage: lessons[id] ? lessons[id].stage
                      : merged.stage }))) !== pinnedLessons[id];
            });
          if (dropped.length)
            return refuse("import drops or rewrites pinned " +
              "lessons (" + dropped.join(", ") +
              "); negative evidence is preserved");
        }
        /* Events rebuilt clean: unknown/asserted fields stripped. */
        Object.keys(cleanLessons).forEach(function (id) {
          if (lessons[id] && Number.isInteger(lessons[id].attempts))
            cleanLessons[id].attempts = Math.max(
              cleanLessons[id].attempts, lessons[id].attempts);
        });
        events = raw.events.map(function (r) {
          return { seq: r.seq, at: r.at, prev: r.prev,
            hash: r.hash, category: r.category, title: r.title,
            detail: r.detail, component: r.component,
            tags: r.tags.slice(), outcome: r.outcome,
            rootCause: str(r.rootCause, 1000),
            correction: str(r.correction, 1000),
            prevention: str(r.prevention, 1000),
            evidenceRef: str(r.evidenceRef, 300) };
        });
        lessons = cleanLessons;
        refreshPins();
        return advisory({ imported: events.length,
          lessons: Object.keys(lessons).length });
    }
    var ledger = {
      capture: function (input) {
        var cap = capRefusal(); if (cap) return cap;
        var rawIn = clone(input);
        if (isObj(rawIn) && typeof rawIn.title === "string" &&
            rawIn.title.length > 300)
          return refuse("invalid learning event: title exceeds " +
            "300 characters (rejected, not clamped)");
        if (isObj(rawIn) && typeof rawIn.detail === "string" &&
            rawIn.detail.length > 2000)
          return refuse("invalid learning event: detail exceeds " +
            "2000 characters (rejected, not clamped)");
        var ev = cleanEvent(rawIn);
        if (!ev) return refuse("invalid learning event: category, " +
          "title and detail are required; asserted verified/" +
          "approved/score fields are dropped");
        return advisory({ event: append(ev) });
      },
      seedHistorical: function () {
        var needed = HISTORICAL.filter(function (h) {
          var cur = lessons[h.id];
          return !(cur && (cur.stage === "validated" ||
            cur.stage === "approved") && cur.title === h.title &&
            cur.component === h.component &&
            cur.rootCause === h.rootCause &&
            cur.correction === h.correction &&
            cur.prevention === h.prevention &&
            cur.evidenceRef === h.evidenceRef);
        }).length;
        var cap = capRefusal(needed);
        if (cap) return cap;
        var added = [];
        HISTORICAL.forEach(function (h) {
          var cur = lessons[h.id];
          if (cur && (cur.stage === "validated" ||
              cur.stage === "approved") &&
              cur.title === h.title &&
              cur.component === h.component &&
              cur.rootCause === h.rootCause &&
              cur.correction === h.correction &&
              cur.prevention === h.prevention &&
              cur.evidenceRef === h.evidenceRef) return;
          /* collision or demoted copy: historical truth wins */
          append({ category: h.category, title: h.title,
            detail: "Historical defect recorded from project " +
              "reports. Root cause, correction and prevention " +
              "preserved so the failure class is recognized " +
              "before it recurs.",
            component: h.component, tags: h.tags.slice(),
            outcome: "failure", rootCause: h.rootCause,
            correction: h.correction, prevention: h.prevention,
            evidenceRef: h.evidenceRef });
          lessons[h.id] = { id: h.id, title: h.title,
            component: h.component, tags: h.tags.slice(),
            rootCause: h.rootCause, correction: h.correction,
            prevention: h.prevention, evidenceRef: h.evidenceRef,
            occurredAt: h.occurredAt, stage: "validated",
            validation: { source: "independent build report",
              evidenceRef: h.evidenceRef },
            applications: [] };
          added.push(h.id);
        });
        refreshPins();
        return advisory({ seeded: added,
          note: "Seeded lessons are validated by their original " +
            "reports, not re-proven here; no promotion implied." });
      },
      proposeLesson: function (input) {
        var cap = capRefusal(); if (cap) return cap;
        var raw = clone(input);
        if (!isObj(raw)) return refuse("lesson must be an object");
        var id = str(raw.id, 120), title = str(raw.title, 300);
        var prevention = str(raw.prevention, 1000);
        var tags = raw.tags === undefined ? [] : strList(raw.tags);
        if (!id || !title || !prevention || !tags ||
            id === "__proto__" || id === "constructor" ||
            id === "prototype")
          return refuse("lesson requires valid id, title, " +
            "prevention, tags");
        if (HISTORICAL.some(function (h) { return h.id === id; }))
          return refuse("lesson id is a reserved historical id; " +
            "historical lessons are seeded only from canonical " +
            "records");
        if (lessons[id]) return refuse("lesson id already exists");
        lessons[id] = { id: id, title: title,
          component: str(raw.component, 120) || "unspecified",
          tags: tags, rootCause: str(raw.rootCause, 1000),
          correction: str(raw.correction, 1000),
          prevention: prevention,
          evidenceRef: str(raw.evidenceRef, 300),
          stage: "proposed", validation: null, applications: [] };
        append({ category: "operation",
          title: "Lesson proposed: " + id,
          detail: "Proposed lesson recorded; not validated, " +
            "not approved, not applied to production.",
          component: lessons[id].component, tags: tags,
          outcome: "neutral", rootCause: lessons[id].rootCause,
          correction: lessons[id].correction,
          prevention: prevention,
          evidenceRef: lessons[id].evidenceRef });
        return advisory({ lesson: clone(lessons[id]) });
      },
      /* Validation recomputed from raw outcomes only.
         treatment/control: arrays of {caseId, success===true}.
         Case ids must be unique and disjoint across arms. */
      validateLesson: function (id, evidence) {
        var cap = capRefusal(); if (cap) return cap;
        if (HISTORICAL.some(function (h) { return h.id === id; }))
          return refuse("historical lessons are validated by " +
            "their canonical reports; caller validation refused");
        var lesson = lessons[id];
        if (!lesson) return refuse("unknown lesson");
        if (lesson.stage !== "proposed" && lesson.stage !== "recorded")
          return refuse("lesson is " + lesson.stage +
            "; validation requires proposed stage");
        var raw = clone(evidence);
        if (!isObj(raw) || !Array.isArray(raw.treatment) ||
            !Array.isArray(raw.control))
          return refuse("validation requires raw treatment and " +
            "control case outcomes; asserted rates are refused");
        function arm(list, name) {
          if (list.length < 8 || list.length > 10000) return null;
          var ids = Object.create(null), wins = 0;
          for (var i = 0; i < list.length; i++) {
            var c = list[i];
            if (!isObj(c) || !str(c.caseId, 120) ||
                typeof c.success !== "boolean") return null;
            var cid = c.caseId.trim();
            if (ids[cid]) return null;
            ids[cid] = true;
            if (c.success === true) wins++;
          }
          return { n: list.length, wins: wins, ids: ids,
            rate: wins / list.length, name: name };
        }
        var t = arm(raw.treatment, "treatment");
        var c = arm(raw.control, "control");
        if (!t || !c) return refuse("each arm needs >=8 unique " +
          "cases with boolean success; duplicates refused");
        var overlap = Object.keys(t.ids).some(function (k) {
          return c.ids[k]; });
        var used = lesson.usedCaseIds || [];
        var reused = Object.keys(t.ids).concat(Object.keys(c.ids))
          .some(function (k) { return used.indexOf(k) >= 0; });
        if (reused) return refuse("validation case ids must be " +
          "fresh per attempt; retrying flipped outcomes refused");
        if (overlap) return refuse("treatment/control case ids " +
          "must be disjoint");
        var improvement = t.rate - c.rate;
        lesson.attempts = (lesson.attempts || 0) + 1;
        lesson.usedCaseIds = (lesson.usedCaseIds || [])
          .concat(Object.keys(t.ids), Object.keys(c.ids))
          .slice(-2000);
        var record = { treatmentN: t.n, treatmentWins: t.wins,
          treatmentRate: t.rate, controlN: c.n,
          controlWins: c.wins, controlRate: c.rate,
          improvement: improvement,
          validated: improvement >= 0.15, attempts: lesson.attempts,
          caseProvenance: "caller-supplied cases", at: nowFn() };
        append({ category: "evaluation",
          title: "Lesson validation " +
            (record.validated ? "passed" : "failed") + ": " +
            lesson.id,
          detail: "Recomputed from raw cases: treatment " +
            t.wins + "/" + t.n + " vs control " + c.wins + "/" +
            c.n + "; improvement " + improvement.toFixed(4) + ".",
          component: lesson.component, tags: lesson.tags.slice(),
          outcome: record.validated ? "success" : "failure",
          rootCause: null, correction: null,
          prevention: lesson.prevention,
          evidenceRef: lesson.evidenceRef });
        if (!record.validated)
          return refuse("improvement below the 0.15 minimum bar " +
            "over control; " +
            "lesson stays proposed and the failure is retained",
            { validation: record });
        lesson.stage = "validated";
        lesson.validation = record;
        return advisory({ lesson: clone(lesson),
          validation: record });
      },
      approveLesson: function (id, approval) {
        var cap = capRefusal(); if (cap) return cap;
        var lesson = lessons[id];
        if (!lesson) return refuse("unknown lesson");
        if (lesson.stage !== "validated")
          return refuse("only a validated lesson can be approved; " +
            "current stage " + lesson.stage);
        if (!isObj(approval) || approval.owner !== true)
          return refuse("approval requires owner === true exactly; " +
            "asserted/truthy approvals are refused");
        lesson.stage = "approved";
        append({ category: "operation",
          title: "Lesson approved by owner: " + lesson.id,
          detail: "Owner approval recorded. Approval of a lesson " +
            "is not a production change; production changes " +
            "still require separate explicit authorization.",
          component: lesson.component, tags: lesson.tags.slice(),
          outcome: "neutral", rootCause: null, correction: null,
          prevention: lesson.prevention,
          evidenceRef: lesson.evidenceRef });
        return advisory({ lesson: clone(lesson) });
      },
      /* Production self-modification is never this module's
         to grant, at any stage, with any asserted approval. */
      requestProductionChange: function () {
        return refuse("requires-owner-authorization: production " +
          "changes are never auto-applied by the learning system",
          { requiresOwnerAuthorization: true });
      },
      retrieve: function (query) {
        var q = isObj(clone(query)) ? clone(query) : {};
        var tags = Array.isArray(q.tags) ? q.tags : [];
        var text = (str(q.text, 500) || "").toLowerCase();
        var scored = Object.keys(lessons).map(function (id) {
          var l = lessons[id], score = 0;
          tags.forEach(function (t) {
            if (l.tags.indexOf(t) >= 0) score += 3; });
          if (q.component && l.component === q.component) score += 2;
          if (text && (l.title + " " + l.prevention).toLowerCase()
              .indexOf(text) >= 0) score += 1;
          return { lesson: clone(l), score: score };
        }).filter(function (x) { return x.score > 0; })
          .sort(function (a, b) { return b.score - a.score; });
        retrievals.push({ at: nowFn(), query: clone(q),
          returned: scored.map(function (x) { return x.lesson.id; }) });
        if (retrievals.length > 200) retrievals.shift();
        return advisory({ lessons: scored,
          retrievalLogged: true });
      },
      /* Retrieval BEFORE a related operation, plus weakness
         recognition against historical failure signatures. */
      beginOperation: function (input) {
        var cap = capRefusal(); if (cap) return cap;
        var raw = clone(input);
        if (!isObj(raw) || !str(raw.description, 500))
          return refuse("operation requires a description");
        var desc = raw.description.toLowerCase();
        var tags = raw.tags === undefined ? [] : strList(raw.tags);
        if (!tags) return refuse("operation tags must be strings");
        var recognized = [];
        SIGNATURES.forEach(function (sig) {
          var hit = sig.any.some(function (needle) {
            var re = new RegExp("(^|[^a-z])" +
              needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
              "([^a-z]|$)");
            return re.test(desc) || tags.indexOf(needle) >= 0 ||
              tags.indexOf(needle.trim()) >= 0;
          });
          var sigLesson = lessons[sig.lessonId];
          var sigHist = HISTORICAL.filter(function (h) {
            return h.id === sig.lessonId; })[0];
          if (hit && sigLesson && sigHist &&
              (sigLesson.stage === "validated" ||
               sigLesson.stage === "approved") &&
              sigLesson.prevention === sigHist.prevention &&
              sigLesson.title === sigHist.title)
            recognized.push({ lessonId: sig.lessonId,
              prevention: lessons[sig.lessonId].prevention,
              stage: lessons[sig.lessonId].stage });
        });
        var found = ledger.retrieve({ tags: tags,
          component: raw.component, text: raw.description });
        append({ category: "operation",
          title: "Operation begun: " + raw.description.slice(0, 200),
          detail: "Lessons retrieved before operation: " +
            found.lessons.length + " lesson(s)" +
            ". Recognized historical weakness classes: " +
            (recognized.map(function (r) {
              return r.lessonId; }).join(", ") || "none") + ".",
          component: str(raw.component, 120) || "unspecified",
          tags: tags.slice(0, 24), outcome: "neutral",
          rootCause: null, correction: null, prevention: null,
          evidenceRef: null });
        return advisory({ recognized: recognized,
          lessons: found.lessons,
          applyPrevention: recognized.length > 0 });
      },
      recordApplication: function (lessonId, input) {
        var cap = capRefusal(); if (cap) return cap;
        var lesson = lessons[lessonId];
        if (!lesson) return refuse("unknown lesson");
        if (lesson.stage !== "validated" &&
            lesson.stage !== "approved")
          return refuse("only validated/approved lessons can " +
            "record applications; stage " + lesson.stage);
        if (lesson.applications.length >= 1000)
          return refuse("application record cap reached");
        var raw = clone(input);
        if (!isObj(raw) || typeof raw.success !== "boolean" ||
            !str(raw.context, 500))
          return refuse("application requires context and " +
            "boolean success");
        var rec = { at: nowFn(), context: raw.context.trim(),
          success: raw.success === true };
        lesson.applications.push(rec);
        append({ category: "operation",
          title: "Lesson applied: " + lesson.id,
          detail: rec.context + " Outcome: " +
            (rec.success ? "success" : "failure") + ".",
          component: lesson.component, tags: lesson.tags.slice(),
          outcome: rec.success ? "success" : "failure",
          rootCause: null, correction: null,
          prevention: lesson.prevention,
          evidenceRef: lesson.evidenceRef });
        return advisory({ application: rec,
          applications: lesson.applications.length });
      },
      verify: function () { return advisory(verifyChain(events)); },
      exportState: function () {
        return advisory({ state: { version: "clr-v1",
          events: clone(events), lessons: clone(lessons),
          lessonsDigest: hash(stable(lessons)),
          head: head(), length: events.length } });
      },
      importState: function (input) {
        try { return importStateInner(input); }
        catch (err) {
          return refuse("malformed ledger state refused: " +
            String(err && err.message || err).slice(0, 200));
        }
      },
      status: function () {
        var byStage = {};
        STAGES.forEach(function (s) { byStage[s] = 0; });
        Object.keys(lessons).forEach(function (id) {
          byStage[lessons[id].stage]++; });
        var byCategory = {};
        events.forEach(function (e) {
          byCategory[e.category] = (byCategory[e.category] || 0) + 1;
        });
        return advisory({ events: events.length,
          lessons: Object.keys(lessons).length, byStage: byStage,
          byCategory: byCategory, retrievals: retrievals.length,
          head: head(), chainValid: verifyChain(events).ok });
      },
      _events: function () { return clone(events); },
      _lessons: function () { return clone(lessons); }
    };
    return ledger;
  }

  /* ---- Resilience Engine ---- */
  function createSupervisor(options) {
    var opts = isObj(options) ? options : {};
    var failureThreshold = typeof opts.failureThreshold === "number" &&
      isFinite(opts.failureThreshold) && opts.failureThreshold >= 1
      ? Math.min(100, Math.floor(opts.failureThreshold)) : 3;
    var modules = Object.create(null); /* name -> health record */
    var checkpoints = [];
    var lastKnownGood = null;
    var safeMode = false;
    var running = false;
    var checkpointSeq = 0;
    var minAccuracy = null;
    var samples = [];
    var cumulative = Object.create(null);

    function jsonSafe(v, depth) {
      depth = depth || 0;
      if (depth > 12) return false;
      if (typeof v === "number") return isFinite(v);
      if (v === null || typeof v === "string" ||
          typeof v === "boolean") return true;
      if (Array.isArray(v)) return v.every(function (x) {
        return jsonSafe(x, depth + 1); });
      if (isObj(v)) return Object.keys(v).every(function (k) {
        try { return jsonSafe(v[k], depth + 1); }
        catch (err) { return false; }
      });
      return false;
    }
    function cleanName(name) {
      var n = str(name, 120);
      if (!n || n === "__proto__" || n === "constructor" ||
          n === "prototype") return null;
      return n.toLowerCase();
    }
    function record(name) {
      if (!modules[name]) modules[name] = { name: name, runs: 0,
        failures: 0, consecutiveFailures: 0, lastError: null,
        circuitOpen: false, critical: false };
      return modules[name];
    }
    var sup = {
      register: function (name, regOpts) {
        var n = cleanName(name);
        if (!n) return refuse("valid module name required");
        var existed = !!modules[n];
        var m = record(n);
        /* Criticality is set once; re-registering cannot
           escalate a suspended module past safe mode. */
        if (!existed)
          m.critical = isObj(regOpts) && regOpts.critical === true;
        return advisory({ module: clone(m) });
      },
      /* Fault isolation: a throwing module is contained,
         recorded, and never propagates to the core. */
      run: function (name, fn) {
        var n = cleanName(name);
        if (!n || typeof fn !== "function")
          return refuse("run requires module name and function");
        name = n;
        if (running)
          return refuse("re-entrant module execution refused; " +
            "fault isolation boundary preserved",
            { isolated: true });
        var m = record(name);
        if (safeMode && !m.critical)
          return refuse("safe mode: non-critical module " + name +
            " suspended; core continues", { safeMode: true });
        if (m.circuitOpen)
          return refuse("circuit open for " + name + " after " +
            m.consecutiveFailures + " consecutive failures; " +
            "core continues", { circuitOpen: true });
        m.runs++;
        running = true;
        try {
          var value = fn();
          if (value && typeof value.then === "function") {
            /* Async work is refused explicitly rather than
               escaping isolation; swallow its rejection. */
            value.then(null, function () {});
            m.failures++;
            m.consecutiveFailures++;
            m.lastError = "async module refused: isolation " +
              "requires synchronous execution";
            if (m.consecutiveFailures >= failureThreshold)
              m.circuitOpen = true;
            running = false;
            return refuse("module " + name + " returned a " +
              "promise; async execution is refused so failures " +
              "cannot escape isolation; core continues",
              { module: name, isolated: true,
                circuitOpen: m.circuitOpen });
          }
          m.consecutiveFailures = 0;
          running = false;
          return advisory({ module: name, value: value,
            isolated: true });
        } catch (err) {
          running = false;
          m.failures++;
          m.consecutiveFailures++;
          m.lastError = String(err && err.message || err).slice(0, 300);
          if (m.consecutiveFailures >= failureThreshold)
            m.circuitOpen = true;
          return refuse("module " + name + " failed in isolation: " +
            m.lastError + "; core and other modules continue",
            { module: name, isolated: true,
              circuitOpen: m.circuitOpen,
              consecutiveFailures: m.consecutiveFailures });
        }
      },
      resetCircuit: function (name) {
        var m = modules[cleanName(name) || ""];
        if (!m) return refuse("unknown module");
        m.circuitOpen = false;
        m.consecutiveFailures = 0;
        return advisory({ module: clone(m) });
      },
      setSafeMode: function (on) {
        safeMode = on === true;
        return advisory({ safeMode: safeMode,
          note: safeMode ? "Safe mode: critical core only."
            : "Safe mode off." });
      },
      checkpoint: function (label, state) {
        label = str(label, 200);
        if (!label) return refuse("checkpoint label required");
        if (!jsonSafe(state))
          return refuse("checkpoint state exceeds depth 12 or " +
            "carries non-JSON values; refused, not truncated");
        var snap;
        try { snap = clone(state); stable(snap); }
        catch (err) {
          return refuse("checkpoint state is not JSON-safe; refused");
        }
        var roundTrips = false;
        try {
          roundTrips = stable(snap) === stable(state) &&
            stable(JSON.parse(JSON.stringify(state))) ===
              stable(state);
        } catch (err) { roundTrips = false; }
        if (!roundTrips)
          return refuse("checkpoint state does not round-trip " +
            "unchanged (depth/type loss); refused, nothing stored");
        var rec = { label: label, state: snap,
          hash: hash(stable(snap)), seq: ++checkpointSeq };
        checkpoints.push(rec);
        if (checkpoints.length > 50) checkpoints.shift();
        return advisory({ checkpoint: { label: label,
          hash: rec.hash, seq: rec.seq } });
      },
      restoreCheckpoint: function (label) {
        label = str(label, 200) || label;
        for (var i = checkpoints.length - 1; i >= 0; i--) {
          if (checkpoints[i].label === label) {
            var rec = checkpoints[i];
            if (hash(stable(rec.state)) !== rec.hash)
              return refuse("checkpoint corrupted: hash mismatch; " +
                "restore refused, current state untouched");
            return advisory({ label: label,
              state: clone(rec.state), hash: rec.hash });
          }
        }
        return refuse("no checkpoint labelled " + label);
      },
      /* Last-known-good updates only on a passing health
         check; a failing state can never overwrite it. */
      markLastKnownGood: function (state, health) {
        if (!isObj(health) || health.ok !== true)
          return refuse("last-known-good requires a passing " +
            "health check (ok === true); asserted health refused");
        var anyCircuit = Object.keys(modules).some(function (k) {
          return modules[k].circuitOpen; });
        if (anyCircuit)
          return refuse("last-known-good refused while a module " +
            "circuit is open; health is recomputed, not asserted");
        if (!jsonSafe(state))
          return refuse("last-known-good state exceeds depth 12 " +
            "or carries non-JSON values; refused");
        var snap;
        try {
          snap = clone(state);
          if (stable(snap) !== stable(state) ||
              stable(JSON.parse(JSON.stringify(state))) !==
                stable(state))
            return refuse("last-known-good state does not " +
              "round-trip unchanged; refused");
        } catch (err) {
          return refuse("last-known-good state is not JSON-safe; " +
            "refused");
        }
        lastKnownGood = { state: snap, hash: hash(stable(snap)) };
        return advisory({ hash: lastKnownGood.hash });
      },
      restoreLastKnownGood: function () {
        if (!lastKnownGood) return refuse("no last-known-good recorded");
        if (hash(stable(lastKnownGood.state)) !== lastKnownGood.hash)
          return refuse("last-known-good corrupted; restore refused");
        return advisory({ state: clone(lastKnownGood.state),
          hash: lastKnownGood.hash });
      },
      /* Verified backup: export, then prove restore by
         re-importing into a throwaway ledger and verifying
         chain, head and lesson count before trusting it. */
      verifiedBackup: function (ledger) {
        if (!ledger || typeof ledger.exportState !== "function")
          return refuse("verified backup requires a ledger");
        var exported;
        try { exported = ledger.exportState(); }
        catch (err) {
          return refuse("backup export threw; contained: " +
            String(err && err.message || err).slice(0, 200));
        }
        if (!exported.ok) return refuse("export failed");
        var probe = createLedger();
        var imported = probe.importState(clone(exported.state));
        if (!imported.ok)
          return refuse("backup restore verification failed: " +
            imported.reason);
        var st = probe.status();
        var srcLessons = isObj(exported.state.lessons)
          ? Object.keys(exported.state.lessons).length : -1;
        if (!st.chainValid ||
            st.events !== exported.state.length ||
            st.lessons !== srcLessons ||
            st.head !== exported.state.head)
          return refuse("backup restore verification failed: " +
            "chain, length, lesson count or head mismatch");
        return advisory({ backup: probe.exportState().state,
          verifiedRestore: true, events: st.events,
          lessons: st.lessons, head: st.head });
      },
      detectRegression: function (baseline, current) {
        if (!isObj(baseline) || !isObj(current))
          return refuse("regression check requires baseline and " +
            "current result maps");
        var regressed = [], missing = [];
        Object.keys(baseline).forEach(function (k) {
          if (!Object.prototype.hasOwnProperty.call(current, k))
            missing.push(k);
          else if (baseline[k] === true && current[k] !== true)
            regressed.push(k);
        });
        return advisory({ regressed: regressed, missing: missing,
          ok: regressed.length === 0 && missing.length === 0 });
      },
      detectCorruption: function (ledger) {
        if (!ledger || typeof ledger.verify !== "function")
          return refuse("corruption check requires a ledger");
        var v = ledger.verify();
        return advisory({ corrupted: !v.ok, chain: v });
      },
      /* Near-failure monitoring: trend and threshold warnings
         before breakage. Samples are caller-supplied numbers;
         non-finite values are refused, never banked. */
      sample: function (input) {
        var raw = clone(input);
        if (!isObj(raw)) return refuse("sample must be an object");
        var keys = ["memoryBytes", "storageBytes", "delayMs",
          "apiFailures", "extractionErrors", "inconsistencies",
          "regressions", "accuracy"];
        var clean = {};
        for (var i = 0; i < keys.length; i++) {
          var v = raw[keys[i]];
          if (v === undefined) continue;
          if (typeof v !== "number" || !isFinite(v) || v < 0)
            return refuse("sample field " + keys[i] +
              " must be a finite non-negative number");
          if (keys[i] === "accuracy" && v > 1)
            return refuse("accuracy must be within [0,1]");
          if (["apiFailures", "extractionErrors",
               "inconsistencies", "regressions"]
              .indexOf(keys[i]) >= 0 && !Number.isInteger(v))
            return refuse("sample field " + keys[i] +
              " must be an integer count");
          clean[keys[i]] = v;
        }
        if (!Object.keys(clean).length)
          return refuse("sample carries no recognized metrics");
        if (typeof clean.accuracy === "number")
          minAccuracy = minAccuracy === null ? clean.accuracy
            : Math.min(minAccuracy, clean.accuracy);
        samples.push(clean);
        if (samples.length > 200) samples.shift();
        ["apiFailures", "extractionErrors", "inconsistencies",
         "regressions"].forEach(function (k) {
          if (typeof clean[k] === "number")
            cumulative[k] = (cumulative[k] || 0) + clean[k];
        });
        return advisory({ warnings: sup.warnings(),
          samples: samples.length });
      },
      warnings: function () {
        var out = [];
        function series(key) {
          return samples.filter(function (s) {
            return typeof s[key] === "number";
          }).map(function (s) { return s[key]; });
        }
        function rising(key, label, minGrowth) {
          var s = series(key);
          if (s.length >= 3 && s[s.length - 1] > s[s.length - 2] &&
              s[s.length - 2] > s[s.length - 3] &&
              s[0] > 0 && s[s.length - 1] >= s[0] * (1 + minGrowth))
            out.push(label + " rising across samples (" +
              s[0] + " -> " + s[s.length - 1] + ")");
        }
        if ((series("memoryBytes").slice(-1)[0] || 0) >= 1048576)
          rising("memoryBytes", "memory consumption", 0.25);
        if ((series("storageBytes").slice(-1)[0] || 0) >= 1048576)
          rising("storageBytes", "storage usage", 0.25);
        if ((series("delayMs").slice(-1)[0] || 0) >= 100)
          rising("delayMs", "processing delay", 0.5);
        [["apiFailures", "repeated API failures"],
         ["extractionErrors", "repeated extraction errors"],
         ["inconsistencies", "inconsistent records"],
         ["regressions", "regression frequency"]].forEach(
          function (pair) {
            var s = series(pair[0]);
            var total = Math.max(
              s.reduce(function (a, b) { return a + b; }, 0),
              cumulative[pair[0]] || 0);
            if (total >= 5)
              out.push(pair[1] + ": " + total + " cumulative");
          });
        var acc = series("accuracy");
        if (acc.length >= 3 &&
            acc[acc.length - 1] < acc[acc.length - 2] &&
            acc[acc.length - 2] < acc[acc.length - 3] &&
            acc[0] - acc[acc.length - 1] >= 0.02)
          out.push("analysis accuracy deteriorating (" +
            acc[0] + " -> " + acc[acc.length - 1] + ")");
        else if (minAccuracy !== null && acc.length &&
            acc[acc.length - 1] <= minAccuracy &&
            acc[acc.length - 1] < 0.9)
          out.push("analysis accuracy at recorded low (" +
            acc[acc.length - 1] + ")");
        Object.keys(modules).forEach(function (name) {
          var m = modules[name];
          if (m.circuitOpen)
            out.push("circuit open: " + name);
          else if (m.consecutiveFailures > 0)
            out.push("module " + name + " failing (" +
              m.consecutiveFailures + " consecutive)");
        });
        return out;
      },
      health: function () {
        var mods = Object.keys(modules).map(function (k) {
          return clone(modules[k]); });
        var degraded = mods.some(function (m) {
          return m.circuitOpen || m.consecutiveFailures > 0; });
        return advisory({ safeMode: safeMode, modules: mods,
          degraded: degraded, warnings: sup.warnings(),
          checkpoints: checkpoints.length,
          lastKnownGood: !!lastKnownGood,
          coreOperational: !mods.some(function (m) {
            return m.critical && m.circuitOpen; }) });
      }
    };
    return sup;
  }

  /* Acceptance demonstration, recomputed end to end:
     remember a defect, retrieve it, recognize the same
     weakness in a subsequent operation, apply the validated
     prevention, beat a no-lesson control on raw cases, and
     recover from an intentionally introduced module failure
     with evidence intact. Synthetic control cases are
     labelled as such; historical lessons are real records. */
  function acceptanceDemo() {
    var ledger = createLedger();
    ledger.seedHistorical();
    var before = ledger.status();
    var begun = ledger.beginOperation({
      description: "Add a promotion gate that trusts asserted " +
        "held-out scores and baseline",
      component: "promotion-gates", tags: ["promotion-gate"] });
    var recognized = begun.ok && begun.recognized.some(
      function (r) {
        return r.lessonId === "lesson-asserted-promotion-2026-12-22";
      });
    /* Control: gate trusts asserted fields -> forged
       promotions succeed (failure). Treatment: prevention
       applied, recompute from raw cases -> forgeries refused.
       Cases are synthetic attack probes, labelled. */
    /* Actual gates run over the same forged probes:
       control = the old asserted-field gate (trusts asserted
       n/rate), treatment = the prevention (recompute from
       recorded unique case ids). Constructed synthetic
       contrast, labelled; not a real-record measurement. */
    function assertedGate(probe) {
      return probe.assertedN >= 8 && probe.assertedRate > 0.5;
    }
    function recomputeGate(probe) {
      var unique = Object.create(null);
      probe.caseIds.forEach(function (id) { unique[id] = true; });
      return Object.keys(unique).length >= 8 &&
        Object.keys(unique).length === probe.assertedN;
    }
    var treatment = [], control = [];
    for (var i = 0; i < 12; i++) {
      var forged = { assertedN: 999, caseIds: ["only-" + i],
        assertedRate: 1 };
      control.push({ caseId: "ctrl-" + i,
        success: !assertedGate(forged) });
      treatment.push({ caseId: "treat-" + i,
        success: !recomputeGate(forged) });
    }
    ledger.proposeLesson({ id: "lesson-demo-recompute",
      title: "Recompute promotion evidence (demo)",
      prevention: "Recompute from raw disjoint cases; refuse " +
        "asserted n/rates/baselines.",
      tags: ["promotion-gate", "recompute"],
      component: "promotion-gates" });
    var validated = ledger.validateLesson("lesson-demo-recompute",
      { treatment: treatment, control: control });
    var sup = createSupervisor();
    sup.register("evidence-core", { critical: true });
    sup.register("audio-engine", { critical: false });
    var crash = sup.run("audio-engine", function () {
      throw new Error("simulated audio crash"); });
    var coreAfter = sup.run("evidence-core", function () {
      return ledger.status().events; });
    var backup = sup.verifiedBackup(ledger);
    var after = ledger.status();
    return advisory({
      rememberedDefects: before.lessons,
      recognizedWeakness: recognized,
      preventionApplied: begun.applyPrevention === true,
      measuredImprovement: validated.ok
        ? validated.validation.improvement : null,
      syntheticControlCases: true,
      moduleCrashIsolated: crash.ok === false &&
        crash.isolated === true,
      coreContinuedAfterCrash: coreAfter.ok === true,
      evidencePreserved: after.chainValid &&
        after.events >= before.events,
      verifiedBackupRestore: backup.ok &&
        backup.verifiedRestore === true,
      note: "Historical lessons are real project records; " +
        "control/treatment is a constructed synthetic contrast " +
        "running the actual old asserted-field gate vs the " +
        "recompute prevention over forged probes, not a " +
        "real-record measurement. " +
        "Mechanism demonstrated, real-record improvement " +
        "still measured by the cohort/Brier evidence." });
  }


  /* ---- Six permanent additions (2026-12-22), same module,
     no new subsystem: learning verification, failure
     anticipation, mistake analysis, independent thinking,
     knowledge expiry, performance against alternatives, and
     capability self-assessment. ---- */

  /* 1. Learning verification: prove stored -> retrieved ->
     used, and alert on silent stop or inconsistency. */
  function verifyLearningLoop(ledger, options) {
    try { return verifyLearningLoopInner(ledger, options); }
    catch (err) { return refuse("verifyLearningLoop contained: " + String(err && err.message || err).slice(0, 200)); }
  }
  function verifyLearningLoopInner(ledger, options) {
    if (!ledger || typeof ledger.status !== "function" ||
        typeof ledger._events !== "function" ||
        typeof ledger._lessons !== "function" ||
        typeof ledger.exportState !== "function")
      return refuse("learning verification requires a real ledger");
    var opts = isObj(options) ? options : {};
    var st = ledger.status();
    var events = ledger._events();
    var lessons = ledger._lessons();
    var alerts = [];
    var nowMs = typeof opts.nowMs === "number" && isFinite(opts.nowMs)
      ? opts.nowMs : Date.now();
    var maxSilenceMs = typeof opts.maxSilenceMs === "number" &&
      isFinite(opts.maxSilenceMs) && opts.maxSilenceMs > 0
      ? Math.min(opts.maxSilenceMs, 30 * 24 * 3600 * 1000)
      : 7 * 24 * 3600 * 1000;
    var lastAt = events.length
      ? Date.parse(events[events.length - 1].at) : NaN;
    if (isFinite(lastAt) && nowMs < lastAt) nowMs = lastAt;
    if (!events.length)
      alerts.push("silent-stop: no learning events recorded");
    else if (isFinite(lastAt) && nowMs - lastAt > maxSilenceMs)
      alerts.push("silent-stop: last learning event " +
        Math.round((nowMs - lastAt) / 86400000) +
        " days ago exceeds the silence window");
    if (!st.chainValid)
      alerts.push("inconsistency: ledger chain invalid");
    var applied = 0, validated = 0;
    Object.keys(lessons).forEach(function (id) {
      var l = lessons[id];
      if (!isObj(l)) { alerts.push("inconsistency: lesson " +
        id + " malformed"); return; }
      if (l.stage === "validated" || l.stage === "approved")
        validated++;
      if (l.stage === "validated" || l.stage === "approved")
        applied += (l.applications || []).length;
      if (!l.prevention)
        alerts.push("inconsistency: lesson " + id +
          " has no prevention");
    });
    if (st.lessons > 0 && st.retrievals === 0)
      alerts.push("stored-not-retrieved: lessons exist but no " +
        "retrieval before operation is recorded");
    if (validated > 0 && applied === 0)
      alerts.push("retrieved-not-used: validated lessons exist " +
        "but no application is recorded");
    /* Stored proof: export and re-import into a probe. */
    var probe = createLedger();
    var stored = probe.importState(
      clone(ledger.exportState().state)).ok;
    if (!stored)
      alerts.push("inconsistency: exported ledger does not " +
        "re-import cleanly");
    return advisory({ stored: stored,
      retrieved: st.retrievals > 0, used: applied > 0,
      events: st.events, lessons: st.lessons,
      validated: validated, applications: applied,
      alerts: alerts, healthy: alerts.length === 0 });
  }

  /* 2. Failure anticipation: near-failure warnings plus
     recurring mistake patterns become predicted risks with
     the recorded prevention attached. */
  function anticipateFailures(ledger, supervisor) {
    try { return anticipateFailuresInner(ledger, supervisor); }
    catch (err) { return refuse("anticipateFailures contained: " + String(err && err.message || err).slice(0, 200)); }
  }
  function anticipateFailuresInner(ledger, supervisor) {
    if (!ledger && !supervisor)
      return refuse("failure anticipation requires a ledger " +
        "or supervisor; empty input is not an all-clear");
    var risks = [];
    var warnings = [];
    try {
      if (supervisor && typeof supervisor.warnings === "function")
        warnings = supervisor.warnings();
      if (!Array.isArray(warnings)) warnings = [];
    } catch (err) {
      risks.push({ risk: "supervisor warnings unavailable: " +
          String(err && err.message || err).slice(0, 200),
        source: "near-failure-monitor",
        prevention: "Treat monitor failure itself as a risk." });
    }
    warnings.forEach(function (w) {
        risks.push({ risk: w, source: "near-failure-monitor",
          prevention: "Investigate before it becomes a failure; " +
            "checkpoint state and verify backup restore." });
      });
    if (ledger && typeof ledger._events === "function") {
      var byComponent = Object.create(null);
      ledger._events().forEach(function (e) {
        if (e.outcome === "failure" || e.outcome === "near-failure") {
          byComponent[e.component] =
            (byComponent[e.component] || 0) + 1;
        }
      });
      var totalFailures = Object.keys(byComponent).reduce(
        function (a, c) { return a + byComponent[c]; }, 0);
      if (totalFailures >= 6)
        risks.push({ risk: "elevated total failures (" +
            totalFailures + " recorded across components)",
          source: "mistake-history",
          prevention: "Review recurring patterns before new work." });
      Object.keys(byComponent).forEach(function (c) {
        if (byComponent[c] >= 3)
          risks.push({ risk: "recurring failures in " + c +
              " (" + byComponent[c] + " recorded)",
            source: "mistake-history",
            prevention: "Retrieve lessons for " + c +
              " before the next operation; recurrence test " +
              "required before promotion of any fix." });
      });
    }
    return advisory({ risks: risks,
      note: "Anticipation is a warning, not a prediction " +
        "claim; each risk carries its prevention." });
  }

  /* 3. Mistake analysis: root-cause grouping, recurring
     detection, correction on record, recurrence test via
     weakness recognition on a subsequent operation. */
  function analyzeMistakes(ledger) {
    try { return analyzeMistakesInner(ledger); }
    catch (err) { return refuse("analyzeMistakes contained: " + String(err && err.message || err).slice(0, 200)); }
  }
  function analyzeMistakesInner(ledger) {
    if (!ledger || typeof ledger._events !== "function")
      return refuse("mistake analysis requires a ledger");
    var groups = Object.create(null);
    ledger._events().forEach(function (e) {
      if (!isObj(e)) return;
      if (e.outcome !== "failure" &&
          e.outcome !== "near-failure") return;
      var key = e.component;
      if (!groups[key]) groups[key] = { key: key,
        component: e.component, count: 0, nearFailures: 0,
        rootCauses: [], corrections: [], preventions: [] };
      var g = groups[key];
      if (e.outcome === "near-failure") g.nearFailures++;
      else g.count++;
      if (e.rootCause && g.rootCauses.indexOf(e.rootCause) < 0)
        g.rootCauses.push(e.rootCause);
      if (e.correction && g.corrections.indexOf(e.correction) < 0)
        g.corrections.push(e.correction);
      if (e.prevention && g.preventions.indexOf(e.prevention) < 0)
        g.preventions.push(e.prevention);
    });
    var list = Object.keys(groups).map(function (k) {
      var g = groups[k];
      g.recurring = g.count >= 2;
      g.correctionRecorded = g.corrections.length > 0;
      return g;
    }).sort(function (a, b) { return b.count - a.count; });
    return advisory({ mistakes: list,
      recurring: list.filter(function (g) { return g.recurring; })
        .length,
      note: "Recurrence test: beginOperation recognition " +
        "against historical signatures before related work." });
  }

  /* 4. Independent thinking: challenge a conclusion.
     Anti-echo-chamber: sources sharing one origin are one
     voice, not corroboration. Disagreement is generated,
     assumptions named, falsification test required. */
  function challengeConclusion(input) {
    var raw = clone(input);
    if (!isObj(raw) || !str(raw.conclusion, 1000))
      return refuse("challenge requires a conclusion");
    var sources = Array.isArray(raw.sources)
      ? raw.sources.slice(0, 100) : [];
    var origins = Object.create(null);
    sources.forEach(function (src) {
      if (isObj(src) && str(src.origin, 120))
        origins[src.origin.normalize("NFKC").replace(/[\u200b-\u200d\ufeff]/g, "").trim().toLowerCase()] = true;
    });
    var originCount = Object.keys(origins).length;
    var echo = sources.length > 1 && originCount <= 1;
    var assumptions = Array.isArray(raw.assumptions)
      ? raw.assumptions.slice(0, 100).filter(function (a) {
          return str(a, 300) && a.trim().length >= 10; }) : [];
    return advisory({
      conclusion: raw.conclusion,
      independentOrigins: originCount,
      echoChamberRisk: echo,
      disagreement: [
        "What evidence would make this conclusion false?",
        "Which assumption, if wrong, collapses it?",
        "What alternative explanation fits the same evidence?",
        "Is any supporting source repeating another source?"
      ],
      assumptionsNamed: assumptions,
      assumptionsMissing: assumptions.length === 0,
      falsificationTest: str(raw.falsificationTest, 500) ||
        "MISSING: no falsification test supplied; conclusion " +
        "stays unvalidated until one exists.",
      verdict: echo ? "echo-chamber risk: agreement is not " +
          "independent corroboration"
        : (assumptions.length === 0
          ? "assumptions unnamed: challenge incomplete"
          : "challenge recorded; conclusion not endorsed") });
  }

  /* 5. Knowledge expiry: old assumptions are never fact.
     Lessons/knowledge carry review dates; expired items are
     queued for reconsideration, never silently trusted. */
  function staleKnowledge(ledger, options) {
    try { return staleKnowledgeInner(ledger, options); }
    catch (err) { return refuse("staleKnowledge contained: " + String(err && err.message || err).slice(0, 200)); }
  }
  function staleKnowledgeInner(ledger, options) {
    if (!ledger || typeof ledger._lessons !== "function")
      return refuse("knowledge expiry requires a ledger");
    var opts = isObj(options) ? options : {};
    var nowMs = typeof opts.nowMs === "number" && isFinite(opts.nowMs)
      ? opts.nowMs : Date.now();
    var maxAgeMs = typeof opts.maxAgeMs === "number" &&
      isFinite(opts.maxAgeMs) && opts.maxAgeMs > 0
      ? Math.min(opts.maxAgeMs, 365 * 24 * 3600 * 1000)
      : 180 * 24 * 3600 * 1000;
    var lessons = ledger._lessons();
    var stale = [];
    Object.keys(lessons).forEach(function (id) {
      var l = lessons[id];
      if (!isObj(l)) { stale.push({ id: id, title: null,
        stage: null, occurredAt: null,
        action: "reconsider: malformed record" }); return; }
      var when = Date.parse(l.occurredAt || "");
      if (!isFinite(when) || when > nowMs ||
          nowMs - when > maxAgeMs)
        stale.push({ id: id, title: l.title, stage: l.stage,
          occurredAt: l.occurredAt || null,
          action: "reconsider: re-validate against current " +
            "evidence or retire; never treat as fact by age" });
    });
    return advisory({ stale: stale, checked:
      Object.keys(lessons).length,
      principle: "An old assumption is a hypothesis with a " +
        "history, never a fact." });
  }

  /* 6. Performance against alternatives: benchmark across
     accuracy, reliability, discovery, reasoning, efficiency
     and improvement. Failed comparisons are preserved in
     the ledger, not discarded. */
  function benchmarkAlternatives(ledger, input) {
    var raw = clone(input);
    if (!isObj(raw) || !Array.isArray(raw.alternatives) ||
        raw.alternatives.length < 2 ||
        raw.alternatives.length > 50)
      return refuse("benchmark requires at least two alternatives");
    var dims = ["accuracy", "reliability", "discovery",
      "reasoning", "efficiency", "improvement"];
    var scored = [];
    for (var i = 0; i < raw.alternatives.length; i++) {
      var alt = raw.alternatives[i];
      if (!isObj(alt) || !str(alt.name, 120))
        return refuse("each alternative requires a name");
      if (scored.some(function (x) {
            return x.name.toLowerCase() ===
              alt.name.trim().toLowerCase(); }))
        return refuse("duplicate alternative name refused: " +
          alt.name);
      var total = 0, per = {};
      for (var j = 0; j < dims.length; j++) {
        var v = alt[dims[j]];
        if (typeof v !== "number" || !isFinite(v) ||
            v < 0 || v > 1)
          return refuse("alternative " + alt.name + " dimension " +
            dims[j] + " must be a number in [0,1]; asserted " +
            "superiority without measured dimensions refused");
        per[dims[j]] = v;
        total += v;
      }
      scored.push({ name: alt.name, dimensions: per,
        mean: total / dims.length });
    }
    scored.sort(function (a, b) { return b.mean - a.mean; });
    var winner = scored[0];
    var self = scored.filter(function (x) {
      return x.name.trim().toLowerCase() === "apexvoidx"; })[0];
    var result = { ranking: scored, winner: winner.name,
      apexVoidXWon: !!self &&
        winner.name.trim().toLowerCase() === "apexvoidx" &&
        scored.length > 1 && winner.mean > scored[1].mean,
      dimensions: dims.slice(),
      note: "Caller-measured dimensions; failed comparisons " +
        "are preserved as evidence, not discarded." };
    try {
    if (ledger && typeof ledger.capture === "function")
      ledger.capture({ category: "evaluation",
        title: "Benchmark vs alternatives: winner " + winner.name,
        detail: scored.map(function (x) {
          return x.name + " mean " + x.mean.toFixed(3);
        }).join("; ") + ". " + (result.apexVoidXWon
          ? "ApexVoidX led this comparison."
          : "ApexVoidX did NOT lead; failure preserved."),
        component: "benchmark", tags: ["benchmark", "alternatives"],
        outcome: "neutral" });
    } catch (err) { /* benchmark result stands; capture contained */ }
    return advisory(result);
  }

  /* Capability self-assessment: improved / not improved /
     regressed / insufficient evidence, detecting declining
     accuracy, false positives, memory degradation,
     regressions and overconfidence. Never inflated. */
  function assessCapability(input) {
    var raw = clone(input);
    if (!isObj(raw) || !Array.isArray(raw.history) ||
        raw.history.length > 1000)
      return refuse("history capped at 1000 periods");
    if (!isObj(raw) || !Array.isArray(raw.history) ||
        raw.history.length < 4)
      return advisory({ assessment: "insufficient evidence",
        reason: "fewer than four measured periods; no " +
          "capability claim is made" });
    var dims = ["accuracy", "falsePositiveRate",
      "retrievalHitRate", "regressions", "confidence"];
    for (var i = 0; i < raw.history.length; i++) {
      var h = raw.history[i];
      if (!isObj(h)) return refuse("history entries must be objects");
      for (var j = 0; j < dims.length; j++) {
        if (h[dims[j]] !== undefined &&
            (typeof h[dims[j]] !== "number" ||
             !isFinite(h[dims[j]]) || h[dims[j]] < 0 ||
             (dims[j] !== "regressions" && h[dims[j]] > 1) ||
             (dims[j] === "regressions" &&
              (!Number.isInteger(h[dims[j]]) ||
               h[dims[j]] > 10000))))
          return refuse("history dimension " + dims[j] +
            " out of range");
      }
    }
    var first = raw.history[0];
    var last = raw.history[raw.history.length - 1];
    var signals = [];
    function delta(key) {
      return typeof first[key] === "number" &&
        typeof last[key] === "number" ? last[key] - first[key]
        : null;
    }
    var dAcc = delta("accuracy");
    var accSeries = raw.history.map(function (h) {
      return h.accuracy; }).filter(function (v) {
        return typeof v === "number"; });
    if (accSeries.length >= 3 &&
        Math.min.apply(null, accSeries) <=
          accSeries[0] - 0.1)
      signals.push("intermediate accuracy collapse (min " +
        Math.min.apply(null, accSeries).toFixed(3) + ")");
    if (dAcc !== null && dAcc <= -0.02)
      signals.push("declining accuracy (" + dAcc.toFixed(3) + ")");
    var dFp = delta("falsePositiveRate");
    if (dFp !== null && dFp >= 0.02)
      signals.push("rising false positives (" +
        dFp.toFixed(3) + ")");
    var dRet = delta("retrievalHitRate");
    if (dRet !== null && dRet <= -0.02)
      signals.push("memory degradation: retrieval hit rate " +
        dRet.toFixed(3));
    var dReg = delta("regressions");
    if (dReg !== null && dReg > 0)
      signals.push("regressions increasing (+" + dReg + ")");
    if (typeof last.confidence === "number" &&
        typeof last.accuracy === "number" &&
        last.confidence - last.accuracy >= 0.15)
      signals.push("overconfidence: confidence exceeds " +
        "accuracy by " +
        (last.confidence - last.accuracy).toFixed(3));
    var assessment;
    if (signals.length >= 2) assessment = "regressed";
    else if (signals.length === 1) assessment = "not improved";
    else if (dAcc !== null && dAcc >= 0.02 &&
             dFp !== null && dFp <= 0 &&
             dRet !== null && dRet >= 0 &&
             dReg !== null && dReg <= 0 &&
             typeof last.confidence === "number")
      assessment = "improved";
    else assessment = "not improved";
    return advisory({ assessment: assessment, signals: signals,
      periods: raw.history.length,
      note: "Self-assessment from caller-measured history; " +
        "insufficient evidence is a valid verdict and is " +
        "never upgraded by architecture or synthetic tests." });
  }


  /* Competitor-informed gaps (2026-12-22), existing module:
     ProjectMem-style file/component precheck before an edit,
     Hermes-style periodic review/curator nudge, Letta-style
     read-only lessons. Documented competitor capabilities
     were not hands-on tested; see COMPETITOR_BENCHMARK. */
  function precheck(ledger, input) {
    var raw = clone(input);
    if (!ledger || typeof ledger._events !== "function" ||
        !isObj(raw) || !str(raw.target, 300))
      return refuse("precheck requires a ledger and target");
    var target = raw.target.toLowerCase();
    var warnings = [];
    ledger._events().forEach(function (e) {
      if (!isObj(e)) return;
      var hay = (e.component + " " + e.title + " " +
        e.tags.join(" ")).toLowerCase();
      if (hay.indexOf(target) >= 0 &&
          (e.outcome === "failure" ||
           e.outcome === "near-failure"))
        warnings.push({ title: e.title, outcome: e.outcome,
          rootCause: e.rootCause, prevention: e.prevention });
    });
    var begun = ledger.beginOperation({
      description: "precheck " + raw.target,
      component: raw.component, tags: raw.tags });
    return advisory({ target: raw.target, warnings: warnings,
      recognized: begun.ok ? begun.recognized : [],
      proceed: warnings.length === 0,
      note: "Advisory precheck before edit/operation; " +
        "recorded failures surface first, not after." });
  }
  function reviewDue(ledger, options) {
    if (!ledger || typeof ledger._lessons !== "function")
      return refuse("review requires a ledger");
    var opts = isObj(options) ? options : {};
    var nowMs = typeof opts.nowMs === "number" &&
      isFinite(opts.nowMs) ? opts.nowMs : Date.now();
    var intervalMs = 7 * 24 * 3600 * 1000;
    var lessons = ledger._lessons();
    var due = Object.keys(lessons).filter(function (id) {
      var l = lessons[id];
      if (!isObj(l)) return true;
      var when = Date.parse(l.occurredAt || "");
      return l.stage === "proposed" ||
        (isFinite(when) && nowMs - when > intervalMs &&
         !(l.applications || []).length);
    });
    return advisory({ reviewDue: due,
      curatorNote: "Periodic review: validate, apply, retire " +
        "or archive proposed/unused lessons; nothing is " +
        "auto-promoted or auto-deleted." });
  }

  /* Final strategic layer (2026-12-22), existing module:
     causal memory, intelligence health score, knowledge
     self-challenge, canonical record with rebuildable
     derived indexes, compounding test, limitation discovery.
     Stop building bigger; prove capable/independent/reliable. */

  /* Causal memory first-class: cause -> effect links over
     recorded events/lessons, queryable both directions.
     Correlation is labelled; causation requires a recorded
     intervention or validated lesson, never asserted. */
  function causalMemory(ledger) {
    if (!ledger || typeof ledger._events !== "function")
      return refuse("causal memory requires a ledger");
    var links = [];
    ledger._events().forEach(function (e) {
      if (!isObj(e)) return;
      if (e.rootCause)
        links.push({ cause: e.rootCause, effect: e.title,
          component: e.component, outcome: e.outcome,
          correction: e.correction, prevention: e.prevention,
          evidenceClass: e.correction
            ? "recorded-intervention" : "recorded-association" });
    });
    return advisory({ links: links,
      note: "Recorded association is not causation; only a " +
        "recorded intervention/correction upgrades the class." });
  }

  /* Intelligence health score: dimensions kept separate,
     each with sample size and uncertainty; no dimension
     hides another's failure behind a composite. */
  function intelligenceHealth(input) {
    var raw = clone(input);
    if (!isObj(raw) || !isObj(raw.dimensions))
      return refuse("health requires dimension measurements");
    var names = ["accuracy", "learning", "evidence", "research",
      "security", "offline", "efficiency"];
    var out = {}, weakest = null;
    for (var i = 0; i < names.length; i++) {
      var d = raw.dimensions[names[i]];
      if (!isObj(d) || typeof d.score !== "number" ||
          !isFinite(d.score) || d.score < 0 || d.score > 1 ||
          !Number.isInteger(d.sample) || d.sample < 0)
        return refuse("dimension " + names[i] +
          " requires score in [0,1] and integer sample");
      var uncertainty = d.sample === 0 ? 1
        : Math.min(1, 1.96 * Math.sqrt(
            d.score * (1 - d.score) / d.sample));
      out[names[i]] = { score: d.score, sample: d.sample,
        uncertainty: uncertainty,
        evidence: d.sample === 0 ? "insufficient evidence"
          : (d.synthetic === true ? "synthetic" : "measured") };
      if (!weakest || d.score < out[weakest].score)
        weakest = names[i];
    }
    return advisory({ dimensions: out, weakest: weakest,
      composite: null,
      note: "No composite: a strong dimension never hides a " +
        "failing one. Sample and uncertainty travel with " +
        "every score; synthetic stays labelled." });
  }

  /* Knowledge challenges itself: revise a lesson/conclusion
     only with recorded reason and new evidence; the change
     of mind and why are preserved, never overwritten. */
  function reviseKnowledge(ledger, input) {
    var raw = clone(input);
    if (!ledger || typeof ledger.capture !== "function" ||
        !isObj(raw) || !str(raw.subject, 300) ||
        !str(raw.previous, 1000) || !str(raw.revised, 1000) ||
        !str(raw.why, 1000) || !str(raw.evidenceRef, 300))
      return refuse("revision requires subject, previous, " +
        "revised, why and evidenceRef; changing mind without " +
        "a recorded reason is refused");
    if (raw.previous.trim() === raw.revised.trim())
      return refuse("revision identical to previous position");
    var captured = ledger.capture({ category: "user-correction",
      title: "Knowledge revised: " + raw.subject,
      detail: "Previous: " + raw.previous + " Revised: " +
        raw.revised + " Why: " + raw.why,
      component: str(raw.component, 120) || "knowledge",
      tags: ["revision", "self-challenge"], outcome: "neutral",
      evidenceRef: raw.evidenceRef });
    return advisory({ revised: captured.ok,
      event: captured.event || null,
      note: "Previous position preserved in the record; " +
        "the change and its reason are the evidence." });
  }

  /* Long-lifetime canonical record: events are canonical;
     every derived index is rebuildable from them alone and
     rebuild is verified against the live status. */
  function rebuildIndexes(ledger) {
    if (!ledger || typeof ledger._events !== "function")
      return refuse("rebuild requires a ledger");
    var events = ledger._events();
    var byCategory = Object.create(null);
    var byComponent = Object.create(null);
    var failures = 0;
    events.forEach(function (e) {
      if (!isObj(e)) return;
      byCategory[e.category] = (byCategory[e.category] || 0) + 1;
      byComponent[e.component] =
        (byComponent[e.component] || 0) + 1;
      if (e.outcome === "failure") failures++;
    });
    var st = ledger.status();
    return advisory({ rebuilt: { byCategory: byCategory,
        byComponent: byComponent, failures: failures,
        events: events.length },
      matchesLive: st.events === events.length &&
        JSON.stringify(st.byCategory) ===
          JSON.stringify(byCategory),
      note: "Canonical record is the event chain; indexes " +
        "are derived and disposable." });
  }

  /* Compounding test: repeated, unseen, control, no-learning
     and longitudinal restart/update arms, recomputed from
     raw cases. Synthetic unless real cases are supplied and
     labelled; improvement must beat BOTH controls. */
  function compoundingTest(input) {
    var raw = clone(input);
    if (!isObj(raw)) return refuse("compounding test input required");
    var arms = ["repeated", "unseen", "control", "noLearning",
      "longitudinal"];
    var rates = {};
    for (var i = 0; i < arms.length; i++) {
      var list = raw[arms[i]];
      if (!Array.isArray(list) || list.length < 8 ||
          list.length > 10000)
        return refuse("arm " + arms[i] +
          " requires >=8 raw cases");
      var ids = Object.create(null), wins = 0;
      for (var j = 0; j < list.length; j++) {
        var c = list[j];
        if (!isObj(c) || !str(c.caseId, 120) ||
            typeof c.success !== "boolean")
          return refuse("arm " + arms[i] + " cases invalid");
        var cid = c.caseId.trim();
        if (ids[cid]) return refuse("duplicate case id in " +
          arms[i]);
        ids[cid] = true;
        if (c.success === true) wins++;
      }
      rates[arms[i]] = wins / list.length;
    }
    var compounding = rates.unseen > rates.control &&
      rates.unseen > rates.noLearning &&
      rates.longitudinal >= rates.unseen - 0.05;
    return advisory({ rates: rates, compounding: compounding,
      evidenceClass: raw.realRecords === true
        ? "caller-supplied real records" : "synthetic",
      note: "Compounding requires unseen transfer beating " +
        "both controls and surviving longitudinal restart/" +
        "update; repeated-task gains alone are memorization." });
  }

  /* Discover own limitations; propose isolated experiments.
     Proposals never auto-run in production. */
  function discoverLimitations(ledger, supervisor) {
    var limits = [];
    var loop = ledger ? verifyLearningLoop(ledger) : null;
    if (loop && loop.alerts)
      loop.alerts.forEach(function (a) {
        limits.push({ limitation: a,
          experiment: "Isolated: reproduce the alert condition " +
            "in a sandbox ledger, fix, re-verify loop healthy " +
            "before any production change." });
      });
    var risks = anticipateFailures(ledger, supervisor);
    if (risks.ok) risks.risks.forEach(function (r) {
      limits.push({ limitation: r.risk,
        experiment: "Isolated: " + r.prevention });
    });
    var stale = ledger ? staleKnowledge(ledger) : null;
    if (stale && stale.stale.length)
      limits.push({ limitation: stale.stale.length +
          " knowledge items past review age",
        experiment: "Isolated: re-validate stale lessons " +
          "against current evidence; retire or renew." });
    return advisory({ limitations: limits,
      note: "Experiments are proposals for isolated testing; " +
        "promotion requires measured improvement and owner " +
        "authorization." });
  }
  function advise() {
    return advisory({ component: "continuous-learning-resilience",
      version: SPEC.version, categories: CATEGORIES.slice(),
      stages: STAGES.slice(), directive: SPEC.directive,
      honestLimits: SPEC.honestLimits.slice(),
      note: "Compounding intelligence and compounding " +
        "reliability. Advisory only: never a score, confidence " +
        "or publication change; no auto-promotion or production " +
        "self-modification; not AGI/ASI." });
  }

  var api = { SPEC: SPEC, HISTORICAL: clone(HISTORICAL),
    createLedger: createLedger, createSupervisor: createSupervisor,
    acceptanceDemo: acceptanceDemo, advise: advise,
    verifyLearningLoop: verifyLearningLoop,
    anticipateFailures: anticipateFailures,
    analyzeMistakes: analyzeMistakes,
    challengeConclusion: challengeConclusion,
    staleKnowledge: staleKnowledge,
    benchmarkAlternatives: benchmarkAlternatives,
    assessCapability: assessCapability,
    precheck: precheck, reviewDue: reviewDue,
    causalMemory: causalMemory,
    intelligenceHealth: intelligenceHealth,
    reviseKnowledge: reviseKnowledge,
    rebuildIndexes: rebuildIndexes,
    compoundingTest: compoundingTest,
    discoverLimitations: discoverLimitations,
    hash: hash, stableStringify: stable };
  root.ApexResilience = api;
  if (typeof module !== "undefined" && module.exports)
    module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
