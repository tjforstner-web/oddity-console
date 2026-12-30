/* APEXVOIDX Learning Kernel (ALK v2).
   Provider-independent owner of the shared operational experience index.
   Specialist stores remain authoritative for their own domains:
   ACI (claim-policy learning), CLR (operational lessons), Vault
   (owner-labelled claim outcomes), Native Browsing (task evidence).
   This kernel stores bounded, redacted event envelopes and references;
   it does not merge incompatible scores or assert claim truth.
   Records use the native HODE SHA-256 implementation for synchronous
   offline hashing. A hash chain is tamper-evident, not a signed identity.
   No AI provider, network, API key, or cloud account is required. */
(function (root) {
  "use strict";

  var KEY = "apexvoidx-learning-kernel-v2";
  var LEGACY_KEY = "apexvoidx-learning-kernel-v1";
  var QUARANTINE = KEY + "-quarantine";
  var VERSION = "alk-v2";
  var MAX_EVENTS = 2000;
  var MAX_TITLE = 240;
  var MAX_DETAIL = 1200;
  var CATEGORIES = ["scan", "investigation", "development", "bug",
    "bug-fix", "security-audit", "performance", "failure", "success",
    "user-correction", "evaluation", "audio", "offline", "near-failure",
    "recovery", "operation"];
  var OUTCOMES = ["success", "failure", "near-failure", "neutral"];

  function isObject(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }
  function text(v, max) {
    return typeof v === "string" && v.trim() && v.length <= max
      ? v.trim() : null;
  }
  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }
  function stable(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
    return "{" + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ":" + stable(v[k]);
    }).join(",") + "}";
  }
  function now() { return new Date().toISOString(); }
  function generatedId() {
    return "alk-" + Date.now().toString(36) + "-" +
      Math.random().toString(36).slice(2, 10);
  }
  function refusal(reason, extra) {
    return Object.assign({ ok: false, reason: reason }, extra || {});
  }

  function createKernel(options) {
    options = isObject(options) ? options : {};
    var storage = options.storage || (root && root.localStorage);
    var hashApi = options.hode || (root && root.ApexHODE);
    var stableFn = hashApi && typeof hashApi.stableStringify === "function"
      ? hashApi.stableStringify : stable;
    var hashFn = hashApi && typeof hashApi.sha256Hex === "function"
      ? hashApi.sha256Hex : null;

    function initial() {
      return { version: VERSION, events: [], length: 0, head: "genesis" };
    }
    function digest(record) {
      return hashFn(stableFn([
        record.seq, record.id, record.at, record.category, record.title,
        record.detail, record.component, record.tags, record.outcome,
        record.relatedId, record.epistemic, record.prev
      ]));
    }
    function verifyState(state) {
      if (typeof hashFn !== "function")
        return refusal("native HODE SHA-256 unavailable; Learning Kernel fails closed");
      if (!isObject(state) || state.version !== VERSION ||
          !Array.isArray(state.events) || state.events.length > MAX_EVENTS ||
          state.length !== state.events.length ||
          typeof state.head !== "string")
        return refusal("learning-kernel envelope invalid");
      var prev = "genesis", seen = Object.create(null);
      for (var i = 0; i < state.events.length; i++) {
        var r = state.events[i];
        if (!isObject(r) || r.seq !== i + 1 ||
            !text(r.id, 120) || seen[r.id] ||
            !text(r.at, 40) || !isFinite(Date.parse(r.at)) ||
            Date.parse(r.at) > Date.now() + 86400000 ||
            CATEGORIES.indexOf(r.category) < 0 ||
            !text(r.title, MAX_TITLE) || !text(r.detail, MAX_DETAIL) ||
            !text(r.component, 120) || !Array.isArray(r.tags) ||
            r.tags.length > 12 || r.tags.some(function (t) {
              return !text(t, 64);
            }) || OUTCOMES.indexOf(r.outcome) < 0 ||
            !(r.relatedId === null || text(r.relatedId, 120)) ||
            r.epistemic !== "operational-observation" ||
            r.prev !== prev || typeof r.hash !== "string")
          return refusal("learning-kernel record invalid at sequence " + (i + 1));
        if (digest(r) !== r.hash)
          return refusal("learning-kernel hash mismatch at sequence " + (i + 1));
        seen[r.id] = true;
        prev = r.hash;
      }
      if (state.head !== prev)
        return refusal("learning-kernel head mismatch");
      return { ok: true, length: state.events.length, head: prev };
    }
    function quarantine(raw) {
      try {
        if (storage && !storage.getItem(QUARANTINE))
          storage.setItem(QUARANTINE, raw);
      } catch (e) { /* original remains untouched */ }
    }
    function load() {
      if (!storage) return refusal("learning-kernel storage unavailable");
      if (typeof hashFn !== "function")
        return refusal("native HODE SHA-256 unavailable; Learning Kernel fails closed without quarantining stored data");
      var raw;
      try { raw = storage.getItem(KEY); }
      catch (e) { return refusal("learning-kernel storage read failed"); }
      if (!raw) return { ok: true, state: initial(), restored: false };
      var parsed;
      try { parsed = JSON.parse(raw); }
      catch (e) {
        quarantine(raw);
        return refusal("learning-kernel JSON unreadable; original preserved");
      }
      var checked = verifyState(parsed);
      if (!checked.ok) {
        quarantine(raw);
        return refusal(checked.reason + "; original preserved in quarantine");
      }
      return { ok: true, state: parsed, restored: true };
    }
    function save(state) {
      var checked = verifyState(state);
      if (!checked.ok) return checked;
      try {
        storage.setItem(KEY, JSON.stringify(state));
        return { ok: true, head: state.head, length: state.length };
      } catch (e) {
        return refusal("learning-kernel write failed; prior state retained");
      }
    }
    function normalize(raw) {
      if (!isObject(raw) || CATEGORIES.indexOf(raw.category) < 0)
        return null;
      var title = text(raw.title, MAX_TITLE);
      var detail = text(raw.detail, MAX_DETAIL);
      var component = text(raw.component, 120);
      var id = raw.id === undefined ? generatedId() : text(raw.id, 120);
      if (!title || !detail || !component || !id) return null;
      if (raw.tags !== undefined && raw.tags !== null &&
          !Array.isArray(raw.tags)) return null;
      var tags = Array.isArray(raw.tags) ? raw.tags.slice(0, 12)
        .map(function (tag) { return text(tag, 64); }) : [];
      if (Array.isArray(raw.tags) && raw.tags.length > 12) return null;
      if (tags.some(function (tag) { return !tag; })) return null;
      var at = raw.at === undefined || raw.at === null
        ? now() : text(raw.at, 40);
      if (!at || !isFinite(Date.parse(at)) ||
          Date.parse(at) > Date.now() + 86400000) return null;
      var relatedId = raw.relatedId == null ? null : text(raw.relatedId, 120);
      if (raw.relatedId != null && !relatedId) return null;
      var outcome = raw.outcome === undefined || raw.outcome === null
        ? "neutral" : raw.outcome;
      if (OUTCOMES.indexOf(outcome) < 0) return null;
      return { id: id, at: at, category: raw.category, title: title,
        detail: detail, component: component, tags: tags,
        outcome: outcome, relatedId: relatedId,
        epistemic: "operational-observation" };
    }
    function sameContent(record, normalized) {
      return record.id === normalized.id &&
        record.category === normalized.category &&
        record.title === normalized.title &&
        record.detail === normalized.detail &&
        record.component === normalized.component &&
        stableFn(record.tags) === stableFn(normalized.tags) &&
        record.outcome === normalized.outcome &&
        record.relatedId === normalized.relatedId;
    }

    function capture(raw) {
      var normalized = normalize(raw);
      if (!normalized) return refusal("invalid or oversized learning-kernel event");
      var opened = load();
      if (!opened.ok) return opened;
      var state = opened.state;
      var previous = state.events.find(function (e) { return e.id === normalized.id; });
      if (previous) {
        if (!sameContent(previous, normalized))
          return refusal("learning-kernel event ID collision; no overwrite performed");
        return { ok: true, duplicate: true, committed: true,
          id: previous.id, seq: previous.seq, head: state.head };
      }
      if (state.events.length >= MAX_EVENTS)
        return refusal("learning-kernel event cap reached; export before adding more");
      var record = Object.assign({ seq: state.events.length + 1,
        prev: state.head }, normalized);
      record.hash = digest(record);
      state.events.push(record);
      state.length = state.events.length;
      state.head = record.hash;
      var saved = save(state);
      if (!saved.ok) return saved;
      return { ok: true, duplicate: false, committed: true,
        id: record.id, seq: record.seq, head: state.head };
    }

    function retrieve(query) {
      var opened = load();
      if (!opened.ok) return opened;
      query = isObject(query) ? query : {};
      var component = text(query.component, 120);
      var tags = Array.isArray(query.tags)
        ? query.tags.filter(function (t) { return text(t, 64); }).slice(0, 12) : [];
      var terms = (text(query.text, 500) || "").toLowerCase()
        .split(/[^a-z0-9_-]+/).filter(function (t) { return t.length >= 3; })
        .slice(0, 20);
      var matches = [];
      opened.state.events.forEach(function (event) {
        var score = 0;
        if (component && event.component === component) score += 3;
        tags.forEach(function (tag) {
          if (event.tags.indexOf(tag) >= 0) score += 4;
        });
        var hay = (event.title + " " + event.detail + " " +
          event.component + " " + event.tags.join(" ")).toLowerCase();
        terms.forEach(function (term) {
          if (hay.indexOf(term) >= 0) score += 1;
        });
        if (score > 0) matches.push({ event: clone(event), score: score,
          classification: "recorded-observation-not-validated-guidance" });
      });
      matches.sort(function (a, b) {
        return b.score - a.score || b.event.seq - a.event.seq;
      });
      var limit = Number.isInteger(query.limit)
        ? Math.max(1, Math.min(20, query.limit)) : 10;
      return { ok: true, matches: matches.slice(0, limit),
        totalMatches: matches.length, source: "apexvoidx-native-learning-kernel",
        advisoryOnly: true };
    }

    function recordOutcome(input) {
      input = isObject(input) ? input : {};
      var ref = text(input.relatedId, 120);
      var outcomeLabel = text(input.outcomeLabel, 80);
      var component = text(input.component, 120) || "specialist-outcome";
      if (!ref || !outcomeLabel)
        return refusal("outcome requires a specialist record reference and label");
      return capture({
        id: text(input.id, 120) || generatedId(),
        category: "evaluation",
        title: "Specialist outcome recorded",
        detail: "Specialist record " + ref + "; outcome state " +
          outcomeLabel + ". This is not an operational success/failure label.",
        component: component, tags: ["specialist-outcome"],
        outcome: "neutral", relatedId: ref
      });
    }

    function exportState() {
      var opened = load();
      if (!opened.ok) return opened;
      return { ok: true, export: clone(opened.state),
        note: "Browser-local APEXVOIDX event index; specialist source records remain in their authoritative stores." };
    }

    function importState(input) {
      var checked = verifyState(input);
      if (!checked.ok) return refusal(checked.reason);
      var opened = load();
      if (!opened.ok) return opened;
      var current = opened.state.events;
      var incoming = input.events;
      if (incoming.length < current.length)
        return refusal("learning-kernel rollback refused");
      for (var i = 0; i < current.length; i++) {
        if (current[i].hash !== incoming[i].hash ||
            current[i].id !== incoming[i].id)
          return refusal("learning-kernel divergent history refused");
      }
      var candidate = clone(input);
      var saved = save(candidate);
      return saved.ok ? { ok: true, imported: incoming.length,
        head: candidate.head } : saved;
    }

    /* Provider access is a mediated, read-only projection. The caller
       must provide a live permission getter so revocation is observed on
       every request. Providers never receive the kernel object or a write,
       delete, relabel, promotion or export capability. */
    function createProviderAccess(config) {
      config = isObject(config) ? config : {};
      var runtimeApi = config.runtime || (root && root.ApexRuntime);
      var provider = text(config.provider, 120);
      var agent = config.agent === undefined || config.agent === null
        ? null : text(config.agent, 120);
      var registry = config.registry || null;
      var getPermissions = typeof config.getPermissions === "function"
        ? config.getPermissions : null;

      function denied(reason) {
        return refusal(reason, { access: "denied",
          provider: provider || null, agent: agent });
      }
      function read(query) {
        if (!provider || !registry || typeof registry.list !== "function" ||
            !getPermissions || !runtimeApi ||
            typeof runtimeApi.authorize !== "function")
          return denied("provider memory access requires a registered provider, live permission getter and APEXVOIDX runtime");
        var registered;
        try { registered = registry.list(); }
        catch (e) { return denied("provider registry unavailable; access refused"); }
        if (!Array.isArray(registered))
          return denied("provider registry invalid; access refused");
        var descriptor = registered.filter(function (item) {
          return isObject(item) && item.id === provider && item.kind === "ai";
        })[0];
        if (!descriptor)
          return denied("provider is not currently registered as an AI provider");
        /* Host-classified locality only: descriptor.local is never
           trusted, even from a foreign registry implementation. */
        var localProvider = false;
        try {
          localProvider = typeof runtimeApi.classifyEndpointLocality ===
            "function" &&
            runtimeApi.classifyEndpointLocality(descriptor.endpoint) === true;
        } catch (e) { localProvider = false; }
        var permissions;
        try { permissions = getPermissions(); }
        catch (e) { return denied("current permissions unavailable; access refused"); }
        if (!isObject(permissions))
          return denied("invalid current permissions; access refused");
        /* Revocation: access binds to the current registration
           instance; a descriptor without one fails closed. */
        if (typeof descriptor.registration !== "string" ||
            !descriptor.registration)
          return denied("provider registration unbound; re-grant required");
        /* Registration is bound to descriptor identity: a copied
           token on a substituted endpoint/kind/capabilities fails. */
        try {
          var suffix = descriptor.registration.split("-").pop();
          var expect = runtimeApi.hash(runtimeApi.stableStringify({
            id: descriptor.id, kind: descriptor.kind,
            endpoint: descriptor.endpoint === undefined
              ? null : descriptor.endpoint,
            capabilities: descriptor.capabilities }));
          if (suffix !== expect)
            return denied("provider descriptor does not match its " +
              "registration; access refused");
        } catch (e) {
          return denied("provider descriptor unverifiable; access refused");
        }
        var aiRequest = { action: "ai-call", provider: provider,
          registration: descriptor.registration };
        var memoryRequest = { action: "memory-read",
          store: "learning-kernel",
          registration: descriptor.registration };
        if (agent) {
          aiRequest.agent = agent;
          memoryRequest.agent = agent;
        }
        var aiAuth = runtimeApi.authorize(permissions, aiRequest);
        if (!aiAuth || aiAuth.allowed !== true)
          return denied("provider call is not authorized: " +
            (aiAuth && aiAuth.reason || "permission refused"));
        var memoryAuth = runtimeApi.authorize(permissions, memoryRequest);
        if (!memoryAuth || memoryAuth.allowed !== true)
          return denied("learning-kernel read is not authorized: " +
            (memoryAuth && memoryAuth.reason || "permission refused"));
        if (!localProvider) {
          var egressRequest = { action: "egress",
            registration: descriptor.registration };
          if (agent) egressRequest.agent = agent;
          var egressAuth = runtimeApi.authorize(permissions, egressRequest);
          if (!egressAuth || egressAuth.allowed !== true)
            return denied("external provider memory egress is not authorized: " +
              (egressAuth && egressAuth.reason || "egress permission refused"));
        }

        query = isObject(query) ? query : {};
        var request = {
          component: text(query.component, 120),
          text: text(query.text, 500),
          tags: Array.isArray(query.tags) ? query.tags
            .map(function (tag) { return text(tag, 64); })
            .filter(Boolean).slice(0, 12) : [],
          limit: 5
        };
        var result = retrieve(request);
        if (!result || result.ok !== true)
          return denied(result && result.reason || "native retrieval failed");

        var matches = result.matches.slice(0, 5).map(function (match) {
          var e = match.event;
          return { event: {
              id: e.id, at: e.at, category: e.category,
              title: e.title, detail: e.detail,
              component: e.component, tags: e.tags.slice(),
              outcome: e.outcome, relatedId: e.relatedId,
              epistemic: e.epistemic
            },
            score: match.score,
            classification: "recorded-observation-not-validated-guidance"
          };
        });
        var audit = capture({
          id: generatedId(),
          category: "operation",
          title: "Provider memory read authorized",
          detail: "Provider " + provider +
            (agent ? "; agent " + agent : "") +
            "; returned " + matches.length +
            " redacted operational observation(s). Query text is not retained.",
          component: "learning-kernel-access",
          tags: ["provider-memory-read", "provider:" + provider],
          outcome: "neutral",
          relatedId: null
        });
        if (!audit || audit.ok !== true)
          return denied("provider memory read audit could not be committed; context withheld");
        return { ok: true, access: "read-only", provider: provider,
          agent: agent, localProvider: localProvider,
          matches: matches, count: matches.length,
          auditEventId: audit.id,
          classification: "observations-only; not verified facts or validated guidance" };
      }
      function write() {
        return denied("AI providers cannot write canonical memory; use the APEXVOIDX native proposal and validation path");
      }
      return {
        read: read,
        write: write,
        capabilities: Object.freeze({
          read: true, write: false, delete: false, relabel: false,
          promote: false, publish: false, export: false,
          network: false
        })
      };
    }

    function status() {
      var opened = load();
      if (!opened.ok) return { version: VERSION, available: false,
        storage: storage ? "browser-local" : "unavailable",
        error: opened.reason };
      return { version: VERSION, available: true,
        storage: "browser-local", events: opened.state.events.length,
        head: opened.state.head, chainValid: true,
        providerIndependent: true, aiProviderRequired: false,
        maxEvents: MAX_EVENTS,
        hashAlgorithm: "SHA-256",
        legacyV1Present: (function () {
          try { return !!(storage && storage.getItem(LEGACY_KEY)); }
          catch (e) { return null; }
        })() };
    }

    return { SPEC: { version: VERSION, owner: "APEXVOIDX",
        providerIndependent: true, aiRequired: false,
        networkRequired: false, canonicalScope: "redacted-operational-experience-index",
        specialistStoresRemainAuthoritative: true,
        hashStrength: "HODE SHA-256 chain; tamper-evident but not a digital signature",
        hashProvider: "ApexHODE.sha256Hex; native and offline" },
      capture: capture, retrieve: retrieve, recordOutcome: recordOutcome,
      verify: function () {
        var opened = load();
        return opened.ok ? Object.assign({ ok: true }, verifyState(opened.state)) : opened;
      },
      exportState: exportState, importState: importState,
      verifyExport: verifyState,
      createProviderAccess: createProviderAccess, status: status,
      keys: { state: KEY, quarantine: QUARANTINE, legacyV1: LEGACY_KEY } };
  }

  var api = { VERSION: VERSION, createKernel: createKernel };
  root.ApexLearningKernel = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
