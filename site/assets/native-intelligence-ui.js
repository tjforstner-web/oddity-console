(function () {
  "use strict";
  /* Milestone A21: derive this panel from actual runtime state —
     which window modules actually loaded and which localStorage
     stores actually exist (with counts) — instead of hardcoded
     capability evidence. Honest ceiling: presence of a module or
     store is at most "documented / implemented-unverified". It is
     NEVER "verified" or "demonstrated" here: demonstration needs
     resolved-record evidence, and this panel credits none
     (resolved N=0 for rating purposes; learning stays
     unknown/unverified; pillarComplete remains NO). Read-only:
     corrupt stores are named, never overwritten or quarantined
     by this panel. Output is textContent only. Nothing here may
     throw: storage denial, corrupt JSON and hostile getters all
     degrade to a named status line. */
  var MODULES = [
    { id: "competitive-engine", global: "ApexCompetitiveEngine", fn: "assess" },
    { id: "unknowns-register", global: "ApexUnknownsRegister", fn: "storageAdapter" },
    { id: "prediction-ledger", global: "ApexPredictionLedger", fn: "lockPrediction" },
    { id: "native-browsing", global: "ApexNativeBrowsing", fn: "createState" },
    { id: "native-store", global: "ApexNativeStore", fn: "storageAdapter" }
  ];
  var STORES = [
    { id: "vault-signals", key: "oddity-intelligence-signals-v1", kind: "array", unit: "signals" },
    { id: "ce-assessments", key: "apexvoidx-ce-assessments-v1", kind: "claims", unit: "claims" },
    { id: "unknowns-register", key: "apexvoidx-unknowns-register-v1", kind: "array", unit: "unknowns" },
    { id: "prediction-ledger", key: "apexvoidx-prediction-ledger-v1", kind: "array", unit: "locked predictions" },
    { id: "prediction-resolutions", key: "apexvoidx-prediction-resolutions-v1", kind: "object", unit: "stored resolutions (unverified, not scored here)" },
    { id: "native-store", key: "apexvoidx.native-store.v1", kind: "array", unit: "native records" },
    { id: "native-browsing-state", key: "apexvoidx-native-browsing-v2", kind: "object", unit: "state keys" }
  ];

  function probeModule(spec) {
    try {
      var mod = window[spec.global];
      var present = !!mod && (typeof mod === "object" || typeof mod === "function") &&
        typeof mod[spec.fn] === "function";
      return { id: spec.id, global: spec.global, present: present,
        version: present && typeof mod.VERSION === "string" ? mod.VERSION : null };
    } catch (e) {
      return { id: spec.id, global: spec.global, present: false, version: null,
        error: "unreadable (" + (e && e.message ? e.message : "access denied") + ")" };
    }
  }

  function storage() {
    try {
      if (window.localStorage) return window.localStorage;
    } catch (e) { /* fall through */ }
    try {
      if (typeof localStorage !== "undefined" && localStorage) return localStorage;
    } catch (e) { /* denied */ }
    return null;
  }

  /* status: absent | present(count) | corrupt | unreadable. Never throws. */
  function probeStore(spec, store) {
    var base = { id: spec.id, key: spec.key, unit: spec.unit, count: null };
    if (!store) { base.status = "unreadable"; base.detail = "localStorage unavailable/denied"; return base; }
    var raw;
    try { raw = store.getItem(spec.key); }
    catch (e) {
      base.status = "unreadable";
      base.detail = "read denied (" + (e && e.message ? e.message : "storage error") + ")";
      return base;
    }
    if (raw == null || raw === "") { base.status = "absent"; base.count = 0; return base; }
    var parsed;
    try { parsed = JSON.parse(String(raw)); }
    catch (e) { base.status = "corrupt"; base.detail = "not valid JSON"; return base; }
    if (spec.kind === "array") {
      if (!Array.isArray(parsed)) { base.status = "corrupt"; base.detail = "expected a JSON array"; return base; }
      base.count = parsed.length;
    } else if (spec.kind === "claims") {
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
          !parsed.claims || typeof parsed.claims !== "object" || Array.isArray(parsed.claims)) {
        base.status = "corrupt"; base.detail = "expected an object with a claims map"; return base;
      }
      base.count = Object.keys(parsed.claims).length;
    } else {
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        base.status = "corrupt"; base.detail = "expected a JSON object"; return base;
      }
      base.count = Object.keys(parsed).length;
    }
    base.status = "present";
    return base;
  }

  function byId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* Capability from module presence (+ backing store health).
     Present module(s) + healthy/absent store => documented,
     implemented-unverified. Any required module missing, or a
     corrupt/unreadable backing store => unknown, named. */
  function capability(modules, stores, requiredModules, backingStores, limitation) {
    var refs = [], missing = [], badStores = [];
    requiredModules.forEach(function (id) {
      var m = byId(modules, id);
      if (m && m.present) refs.push("module:" + id + " present (implemented-unverified)");
      else missing.push(id);
    });
    (backingStores || []).forEach(function (id) {
      var s = byId(stores, id);
      if (s && (s.status === "corrupt" || s.status === "unreadable"))
        badStores.push(id + " store " + s.status);
      else if (s && s.status === "present")
        refs.push("store:" + id + " present, " + s.count + " " + s.unit + " (implemented-unverified)");
    });
    if (missing.length || badStores.length) {
      var why = [];
      if (missing.length) why.push("missing module(s): " + missing.join(", "));
      if (badStores.length) why.push(badStores.join(", "));
      return { evidenceClass: "unknown", evidenceRefs: refs, demonstrated: false,
        limitation: why.join("; ") + " — downgraded, not demonstrated" };
    }
    return { evidenceClass: "documented", evidenceRefs: refs, demonstrated: false,
      limitation: limitation || "implemented-unverified: presence is not demonstration on resolved real records" };
  }

  function render() {
    var out = null;
    try { out = document.getElementById("native-output"); } catch (e) { out = null; }
    if (!out) return;
    try {
      var modules = MODULES.map(probeModule);
      var store = storage();
      var stores = STORES.map(function (spec) { return probeStore(spec, store); });
      var present = function (id) { var m = byId(modules, id); return !!(m && m.present); };

      var lines = [];
      var gate = null;
      try { gate = window.ApexNativeIntelligence; } catch (e) { gate = null; }

      if (!gate || typeof gate.assess !== "function") {
        lines.push("Pillar F complete: NO — native-intelligence gate module missing/unreadable in this runtime");
      } else {
        var sharedIds = (present("unknowns-register") && present("native-store"))
          ? ["vault", "unknowns"] : [];
        var stages = [];
        if (present("native-browsing") || present("native-store")) stages.push("experience", "capture");
        if (present("native-store") || present("unknowns-register")) stages.push("remember");
        if (present("native-store")) stages.push("retrieve");
        if (present("competitive-engine")) stages.push("reason", "apply");
        if (present("prediction-ledger")) stages.push("evaluate");
        /* adapt/improve are never claimed: learning is unverified. */
        var a = gate.assess({
          claim: "Native intelligence gate — current honest state",
          capabilities: {
            reasoning: capability(modules, stores, ["competitive-engine"], ["ce-assessments"]),
            memory: capability(modules, stores, ["unknowns-register", "native-store"],
              ["vault-signals", "unknowns-register", "native-store"]),
            investigative: capability(modules, stores, ["native-browsing"], ["native-browsing-state"]),
            learning: { evidenceClass: "unknown", evidenceRefs: [], demonstrated: false,
              limitation: "real-record improvement unverified; no resolved-record evidence credited by this panel" },
            autonomous: capability(modules, stores, ["native-browsing"], ["native-browsing-state"]),
            knowledgeIntegrity: capability(modules, stores, ["prediction-ledger"],
              ["prediction-ledger", "prediction-resolutions"])
          },
          modes: { owner: { sharedMemoryIds: sharedIds },
            autonomous: { sharedMemoryIds: sharedIds.slice() } },
          aiOptional: present("native-store"),
          nativeWorksWithoutAi: false, nativeEvidenceRefs: [],
          selfImprovement: { stages: stages,
            benchmark: { id: null, hash: "", frozen: false, preregistered: false, heldOut: false, n: 0 } }
        });
        lines.push("Pillar F complete: " + (a.pillarComplete ? "YES" : "NO — mandatory criteria remain"));
        Object.keys(a.capabilities).forEach(function (name) {
          var c = a.capabilities[name];
          lines.push("- capability " + name + ": " + c.evidenceClass +
            (c.demonstrated ? ", demonstrated" : ", not demonstrated") +
            (c.evidenceRefs.length ? " [" + c.evidenceRefs.join("; ") + "]" : " [no runtime evidence]") +
            (c.limitation ? " — " + c.limitation : ""));
        });
        a.acceptanceCriteria.forEach(function (c) {
          lines.push("- " + (c.pass ? "PASS" :
            c.callerAsserted ? "UNVERIFIED (caller-asserted)" : "FAIL") +
            " " + c.id + ": " + c.detail);
        });
        lines.push(a.interpretation);
      }

      lines.push("Runtime modules (presence = implemented-unverified, never demonstrated):");
      modules.forEach(function (m) {
        lines.push("- module " + m.id + " (" + m.global + "): " +
          (m.present ? "present" + (m.version ? " " + m.version : "") : "MISSING") +
          (m.error ? " — " + m.error : ""));
      });
      lines.push("Runtime stores (read-only probe; corrupt stores named, never overwritten):");
      stores.forEach(function (s) {
        if (s.status === "present")
          lines.push("- store " + s.id + ": present, " + s.count + " " + s.unit);
        else if (s.status === "absent")
          lines.push("- store " + s.id + ": absent (0 " + s.unit + ")");
        else if (s.status === "corrupt")
          lines.push("- store " + s.id + ": CORRUPT (" + s.detail + ") — not counted, not overwritten");
        else
          lines.push("- store " + s.id + ": UNREADABLE (" + s.detail + ") — not counted");
      });
      lines.push("This panel awards no rating and credits no resolved-record evidence; " +
        "learning remains unknown/unverified until resolved records demonstrate improvement.");
      out.textContent = lines.join("\n");
    } catch (e) {
      try {
        out.textContent = "Pillar F complete: NO — native panel could not read runtime state (" +
          (e && e.message ? e.message : "unknown error") + "); nothing is demonstrated.";
      } catch (_) { /* output element itself is unwritable; stay silent */ }
    }
  }

  render();
  /* native-store.js is deferred after this script in
     intelligence/index.html, so re-derive once every deferred
     script has run; the first render honestly reports it missing
     until then. */
  try {
    if (document.readyState === "loading" &&
        typeof document.addEventListener === "function")
      document.addEventListener("DOMContentLoaded", render);
  } catch (e) { /* immediate render already done */ }
})();
