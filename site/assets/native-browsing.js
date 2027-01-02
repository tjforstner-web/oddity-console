/* ApexVoidX Autonomous Native Browsing nb-v4 (hardened + probabilistic).
   ApexVoidX itself browses online — no AgentTJ, no other agents, no
   agent-fed companion. Deterministic/stateful autonomous agent:
   Planner (heuristics) -> Runner (Search/Open/Extract/LinkFollow/
   DecideNextStep action graph) -> append-only evidence ledger with
   canonical-JSON SHA-256 over ALL fields. Owner-enabled only, daily
   budget default 60 minutes, Private Offline fail-closed, recorded
   only: no claim grading, publication or promotion. Before each task
   attempt a deterministic probabilistic prediction (success_prob plus
   per-source/per-domain hit probs, Beta posteriors from prior resolved
   ledger tasks with stated priors/uncertainty) is hashed into the
   ledger as intent, then resolved at finalization with Brier score,
   log loss and calibration buckets — internal task-outcome scoring
   only, separate from and never touching cohort/claim Brier. Runs in Chrome
   and Edge (Chromium, feature-detected standard APIs) while the app
   is open; service-worker background sync is best-effort where
   supported and NOT guaranteed when the browser is closed. */
(function (root) {
  "use strict";
  var VERSION = "nb-v4";
  var STATE_SCHEMA_VERSION = 4;
  var CANONICAL_CODEC_VERSION = "canon-v1";
  var CANONICAL_RULES = "canon-v1:sorted-keys;arrays-ordered;json-primitives;normalized-url-v1;extractor-output-post-normalization;policy-decisions-included";
  /* Probabilistic outcomes prob-v1: deterministic Beta posteriors.
     Priors are explicit and weak; history comes only from prior
     resolved task-summary entries in this ledger. */
  var PROB_MODEL = { version: "prob-v1",
    successPrior: { alpha: 2, beta: 2 },
    sourcePrior: { alpha: 1.5, beta: 1.5 },
    domainPrior: { alpha: 1.5, beta: 1.5 },
    probFloor: 0.02, probCeil: 0.98,
    scope: "native-browsing-task-outcome-only",
    cohortBrier: "separate-untouched" };
  Object.freeze(PROB_MODEL.successPrior); Object.freeze(PROB_MODEL.sourcePrior);
  Object.freeze(PROB_MODEL.domainPrior); Object.freeze(PROB_MODEL);
  var RETRY_BACKOFF_MS = { "rate-limited": 60000, timeout: 5000, "server-error": 15000, network: 10000 };
  var SOURCES = [
    { id: "hn", domain: "technology", url: "https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=10", extractor: "hn-story" },
    { id: "openalex", domain: "science", url: "https://api.openalex.org/works?sort=publication_date:desc&per_page=10", extractor: "openalex-work" },
    { id: "crossref", domain: "science", url: "https://api.crossref.org/v1/works?sort=published&order=desc&rows=10", extractor: "crossref-work" },
    { id: "usgs", domain: "earth", url: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson", extractor: "usgs-event" },
    { id: "wikipedia", domain: "knowledge", url: "https://en.wikipedia.org/w/api.php?action=query&list=recentchanges&rcprop=title|timestamp&format=json&origin=*&rclimit=10", extractor: "wikipedia-change" },
    { id: "dexscreener", domain: "crypto", url: "https://api.dexscreener.com/token-profiles/latest/v1", extractor: "dexscreener-profile" }
  ];
  /* Runtime crawl policy: enforced in the agent itself, not just CSP. */
  var POLICY = {
    allowedOrigins: ["https://hn.algolia.com", "https://api.openalex.org",
      "https://api.crossref.org", "https://earthquake.usgs.gov",
      "https://en.wikipedia.org", "https://api.dexscreener.com"],
    maxRedirects: 3, maxBytes: 1048576, timeoutMs: 20000,
    maxActionsPerTask: 24, maxLinkFollows: 3, leaseTtlMs: 90000, leaseHeartbeatMs: 5000,
    maxSourcesPerDomainPerTask: 2, maxRetriesPerSource: 2,
    failureThrottleWindow: 9, failureThrottleMax: 5
  };
  /* Extractor registry: versioned, schema-bounded, null-safe. */
  var EXTRACTORS = {
    "hn-story": { version: "1", fields: ["title", "url", "source", "domain"], maxItems: 20, maxTitle: 300, maxUrl: 500 },
    "openalex-work": { version: "1", fields: ["title", "url", "source", "domain"], maxItems: 20, maxTitle: 300, maxUrl: 500 },
    "crossref-work": { version: "1", fields: ["title", "url", "source", "domain"], maxItems: 20, maxTitle: 300, maxUrl: 500 },
    "usgs-event": { version: "1", fields: ["title", "url", "source", "domain"], maxItems: 20, maxTitle: 300, maxUrl: 500 },
    "wikipedia-change": { version: "1", fields: ["title", "url", "source", "domain"], maxItems: 20, maxTitle: 300, maxUrl: 500 },
    "dexscreener-profile": { version: "1", fields: ["title", "url", "source", "domain"], maxItems: 20, maxTitle: 300, maxUrl: 500 },
    "wikipedia-page": { version: "1", fields: ["title", "url", "source", "domain"], maxItems: 5, maxTitle: 300, maxUrl: 500 }
  };
  Object.freeze(POLICY.allowedOrigins); Object.freeze(POLICY);
  SOURCES.forEach(Object.freeze); Object.freeze(SOURCES);
  Object.keys(EXTRACTORS).forEach(function (k) { Object.freeze(EXTRACTORS[k].fields); Object.freeze(EXTRACTORS[k]); });
  Object.freeze(EXTRACTORS);
  var ACTION_GRAPH = {
    Search: ["Open", "DecideNextStep"], Open: ["Extract", "DecideNextStep"],
    Extract: ["LinkFollow", "DecideNextStep"], LinkFollow: ["Open", "DecideNextStep"],
    DecideNextStep: ["Search", "Stop"], Stop: []
  };
  function isObj(x) { return x && typeof x === "object" && !Array.isArray(x); }
  function persistVerifiedState(storage, key, state) {
    try {
      var raw = JSON.stringify(state);
      storage.setItem(key, raw);
      if (storage.getItem(key) !== raw)
        return { ok:false, reason:"state write exact read-back mismatch" };
      return { ok:true, raw:raw };
    } catch (e) {
      return { ok:false, reason:"state persistence failed: " +
        String(e && e.message || e).slice(0, 160) };
    }
  }
  function persistVerifiedLeaseHeartbeat(storage, key, ownerId, nowMs, ttlMs) {
    try {
      if (typeof ownerId !== "string" || !ownerId ||
          !Number.isFinite(nowMs) || !Number.isFinite(ttlMs) || ttlMs <= 0)
        return { ok:false, reason:"lease heartbeat arguments invalid" };
      var raw = storage.getItem(key);
      var current = raw ? JSON.parse(raw) : null;
      if (!current || current.leaseOwnerInstanceId !== ownerId)
        return { ok:false, reason:"lease ownership lost" };
      if (!Number.isFinite(current.expiresAt) || current.expiresAt <= nowMs)
        return { ok:false, reason:"lease expired; heartbeat refused" };
      var next = Object.assign({}, current, {
        heartbeatAt:nowMs, expiresAt:nowMs + ttlMs
      });
      var nextRaw = JSON.stringify(next);
      storage.setItem(key, nextRaw);
      var readBack = storage.getItem(key);
      if (readBack !== nextRaw)
        return { ok:false, reason:"lease heartbeat exact read-back mismatch" };
      var verified = JSON.parse(readBack);
      if (!verified || verified.leaseOwnerInstanceId !== ownerId ||
          verified.heartbeatAt !== nowMs || verified.expiresAt !== nowMs + ttlMs)
        return { ok:false, reason:"lease heartbeat verification mismatch" };
      return { ok:true, lease:verified };
    } catch (e) {
      return { ok:false, reason:"lease heartbeat persistence failed: " +
        String(e && e.message || e).slice(0, 160) };
    }
  }
  /* Canonical JSON: stable key order, normalized values. */
  function canonical(v, seen) {
    if (v === null) return "null";
    if (typeof v === "number") {
      if (!Number.isFinite(v)) throw new Error("canonical: non-finite number");
      return JSON.stringify(Object.is(v, -0) ? 0 : v);
    }
    if (typeof v === "string" || typeof v === "boolean") return JSON.stringify(v);
    if (typeof v !== "object") throw new Error("canonical: unsupported type " + typeof v);
    seen = seen || [];
    if (seen.indexOf(v) >= 0) throw new Error("canonical: circular");
    seen.push(v);
    var out;
    if (Array.isArray(v)) out = "[" + v.map(function (x) { return canonical(x, seen); }).join(",") + "]";
    else out = "{" + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ":" + canonical(v[k], seen);
    }).join(",") + "}";
    seen.pop();
    return out;
  }
  function canonicalRulesHash() { return sha256(CANONICAL_RULES); }
  function nowMono() {
    return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
  }
  /* SHA-256 (pure JS, sync) so ledger hashing is identical in Chrome,
     Edge and Node tests; hash covers every field except itself. */
  function sha256(input) {
    var ascii = unescape(encodeURIComponent(String(input).replace(
      /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "\uFFFD")));
    function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
    var maxWord = Math.pow(2, 32), result = "", words = [], bitLen = ascii.length * 8;
    var hash = sha256.h = sha256.h || [], k = sha256.k = sha256.k || [];
    var primeCounter = k.length, isComposite = {};
    for (var candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (var i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    ascii += "\x80";
    while (ascii.length % 64 - 56) ascii += "\x00";
    for (var j = 0; j < ascii.length; j++) {
      var code = ascii.charCodeAt(j);
      words[j >> 2] |= code << ((3 - j) % 4) * 8;
    }
    words[words.length] = (bitLen / maxWord) | 0;
    words[words.length] = bitLen;
    for (var block = 0; block < words.length;) {
      var w = words.slice(block, block += 16), oldHash = hash;
      hash = hash.slice(0, 8);
      for (var t = 0; t < 64; t++) {
        var w15 = w[t - 15], w2 = w[t - 2], a = hash[0], e = hash[4];
        var temp1 = hash[7]
          + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25))
          + ((e & hash[5]) ^ (~e & hash[6])) + k[t]
          + (w[t] = t < 16 ? w[t] : (w[t - 16]
            + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[t - 7]
            + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
        var temp2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22))
          + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }
      for (var u = 0; u < 8; u++) hash[u] = (hash[u] + oldHash[u]) | 0;
    }
    for (var v = 0; v < 8; v++) {
      for (var b = 3; b + 1; b--) {
        var byte = (hash[v] >> (b * 8)) & 255;
        result += (byte < 16 ? "0" : "") + byte.toString(16);
      }
    }
    return result;
  }
  function entryHash(e) {
    var copy = Object.create(null);
    Object.keys(e).forEach(function (k) { if (k !== "hash") copy[k] = e[k]; });
    return sha256(canonical(copy));
  }
  /* One URL normalization (normalized-url-v1) used identically for
     dedupe key, allowlist match and ledger evidence: lowercase
     scheme/host, default port stripped, fragment stripped, query
     sorted, unreserved percent-encodings decoded, remaining percent
     hex uppercased, dot-segments resolved by URL parser. */
  function normalizeUrl(u) {
    try {
      var url = new URL(String(u).trim());
      url.username = ""; url.password = "";
      url.hash = "";
      if ((url.protocol === "https:" && url.port === "443") ||
          (url.protocol === "http:" && url.port === "80")) url.port = "";
      url.pathname = url.pathname.replace(/%([0-9a-fA-F]{2})/g, function (m, hex) {
        var ch = String.fromCharCode(parseInt(hex, 16));
        return /[A-Za-z0-9\-._~]/.test(ch) ? ch : "%" + hex.toUpperCase();
      });
      var params = Array.from(url.searchParams.entries()).filter(function (pp) {
        return !/(token|secret|password|passwd|pwd|auth|credential|signature|jwt|private|session|csrf|otp|bearer|cookie|passphrase|accesskey|api[-_]?key|sig|code|key|sid|data)/i.test(pp[0]);
      }).sort(function (a, b) {
        return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
      });
      url.search = params.length ? "?" + params.map(function (pp) {
        return encodeURIComponent(pp[0]) + "=" + encodeURIComponent(pp[1]); }).join("&") : "";
      var out = url.toString();
      return out.length > 500 ? null : out;
    } catch (e) { return null; }
  }
  function allowlistDecision(u) {
    var effectiveUrl = normalizeUrl(u);
    if (!effectiveUrl) return { allowed: false, effectiveUrl: null, matchedPattern: null, reason: "unparseable-url" };
    var origin;
    try { origin = new URL(effectiveUrl).origin; } catch (e) {
      return { allowed: false, effectiveUrl: effectiveUrl, matchedPattern: null, reason: "unparseable-origin" };
    }
    var hadCredentials = /\/\/[^/@]*@/.test(String(u));
    var hit = !hadCredentials && POLICY.allowedOrigins.indexOf(origin) >= 0;
    return { allowed: hit, effectiveUrl: effectiveUrl,
      matchedPattern: hit ? origin : null,
      reason: hadCredentials ? "credentials-in-url-denied" : hit ? "origin-allowlisted" : "origin-not-allowlisted" };
  }
  function originAllowed(u) { return allowlistDecision(u).allowed; }
  function createState() {
    return { version: VERSION, stateSchemaVersion: STATE_SCHEMA_VERSION,
      enabled: false, running: false, autoInitiate: false,
      lastSessionInitiatedBy: null, lastSessionInitiatedAt: null,
      dailyMinutes: 60,
      intervalMinutes: 5, day: null, usedMinutes: 0, ledger: [], failures: [],
      lastRunAt: null, status: "owner-disabled", lease: null, task: null,
      pendingIntent: null, refused: false };
  }
  function validateConfig(mins, interval) {
    if (!Number.isFinite(mins) || mins < 1 || mins > 1440) return "dailyMinutes 1..1440";
    if (!Number.isFinite(interval) || interval < 1 || interval > 240 || interval > mins) return "intervalMinutes 1..240 and <= daily";
    return null;
  }
  function entryIdFor(key) { return "e-" + String(key).slice(0, 16); }
  /* State schema migration: nb-v2 (schema absent/2) migrates forward,
     upgrading ledger entries with codec/prev anchors and re-hashing;
     a future schema is refused fail-closed, never silently reset. */
  function migrateState(raw) {
    if (!isObj(raw)) return { ok: false, error: "state not an object" };
    var schema = raw.stateSchemaVersion == null ? 2 : raw.stateSchemaVersion;
    if (!Number.isInteger(schema) || schema < 2) return { ok: false, error: "state schema invalid" };
    if (schema > STATE_SCHEMA_VERSION)
      return { ok: false, error: "state schema " + schema + " newer than supported " + STATE_SCHEMA_VERSION + "; refused fail-closed" };
    if (!Array.isArray(raw.ledger) ||
        !chainValid(raw.ledger, { allowLegacy: schema < STATE_SCHEMA_VERSION }))
      return { ok: false, error: "ledger chain invalid; migration refused" };
    try { raw = JSON.parse(JSON.stringify(raw)); } catch (e) {
      return { ok: false, error: "state not serializable" }; }
    var state = createState();
    Object.keys(raw).forEach(function (k) {
      if (k !== "__proto__" && k !== "constructor" && k !== "prototype") state[k] = raw[k];
    });
    if (state.task != null && !(isObj(state.task) && isObj(state.task.stopRules) &&
        isObj(state.task.successCriteria) && typeof state.task.taskId === "string"))
      state.task = null; /* malformed task dropped, ledger preserved */
    if (state.pendingIntent != null &&
        !(isObj(state.pendingIntent) && state.pendingIntent.source && state.pendingIntent.taskId))
      state.pendingIntent = null;
    else if (state.pendingIntent && state.pendingIntent.phase !== "intent")
      state.pendingIntent.phase = "intent"; /* replayable recovery, never bricked */
    state.version = VERSION; state.stateSchemaVersion = STATE_SCHEMA_VERSION;
    state.running = false;
    if (schema < STATE_SCHEMA_VERSION) { state.enabled = false; state.autoInitiate = false; }
    state.autoInitiate = state.autoInitiate === true;
    if (typeof state.lastSessionInitiatedBy !== "string") state.lastSessionInitiatedBy = null;
    if (typeof state.lastSessionInitiatedAt !== "string") state.lastSessionInitiatedAt = null;
    state.lease = null;
    state.failures = Array.isArray(raw.failures) ? raw.failures.slice(-100).map(function (f) { return isObj(f) ? { at: String(f.at||'').slice(0,40), source: String(f.source||'').slice(0,40), class: String(f.class||'').slice(0,40), retryable: !!f.retryable, ms: Math.min(1e6,Math.max(0,Number(f.ms)||0)), error: redactText(String(f.error||'')).slice(0,200) } : null; }).filter(Boolean) : [];
    state.refused = false;
    state.enabled = state.enabled === true;
    if (validateConfig(state.dailyMinutes, state.intervalMinutes) ||
        !Number.isFinite(state.usedMinutes) || state.usedMinutes < 0 || state.usedMinutes > 1440)
      return { ok: false, error: "state config invalid; refused fail-closed" };
    if (state.task) {
      var t = state.task;
      t.stopRules = Object.assign({ maxActions: POLICY.maxActionsPerTask,
        noNewEvidenceRounds: 2, budgetMinutes: state.intervalMinutes }, t.stopRules);
      t.successCriteria = Object.assign({ minNewEvidence: 5, minDomains: 2 }, t.successCriteria);
      ["triedSources","domainsHit","domainQuota","domainTried","sourceAttempts","failureBuckets","sourceHits"]
        .forEach(function (k) { if (!isObj(t[k])) t[k] = {}; });
      /* Prediction is derived from the hashed ledger entry, never
         trusted from stored task state. */
      t.prediction = null;
      Object.keys(t.sourceHits).forEach(function (k) {
        if (!SOURCES.some(function (x) { return x.id === k; })) delete t.sourceHits[k];
        else t.sourceHits[k] = t.sourceHits[k] ? 1 : 0; });
      ["retryQueue","recentOutcomes","debugSnapshots","committedIntents","targetDomains"]
        .forEach(function (k) { if (!Array.isArray(t[k])) t[k] = []; });
      t.stopRules.maxActions = Math.min(POLICY.maxActionsPerTask,
        Math.max(1, Number(t.stopRules.maxActions) || POLICY.maxActionsPerTask));
      t.stopRules.budgetMinutes = Math.min(240,
        Math.max(1, Number(t.stopRules.budgetMinutes) || state.intervalMinutes));
      t.stopRules.noNewEvidenceRounds = Math.min(10,
        Math.max(1, Number(t.stopRules.noNewEvidenceRounds) || 2));
      t.successCriteria.minNewEvidence = Math.min(100,
        Math.max(1, Number(t.successCriteria.minNewEvidence) || 5));
      t.successCriteria.minDomains = Math.min(6,
        Math.max(1, Number(t.successCriteria.minDomains) || 2));
      t.retryQueue = t.retryQueue.filter(function (r) {
        return isObj(r) && SOURCES.some(function (x) { return x.id === r.source; }) &&
          Number.isFinite(r.notBeforeMs); }).slice(0, 12)
        .map(function (r) { r.notBeforeMs = Math.min(r.notBeforeMs, Date.now() + 600000); return r; });
      if (t.throttledAt && (!Number.isFinite(t.throttledAt) || t.throttledAt > Date.now()))
        t.throttledAt = Date.now();
      ["actionsRun","newEvidence","emptyRounds"].forEach(function (k) {
        t[k] = Math.min(1000, Math.max(0, Number(t[k]) || 0)); });
      t.debugSnapshots = t.debugSnapshots.slice(-24);
      t.recentOutcomes = t.recentOutcomes.slice(-20);
      t.committedIntents = t.committedIntents.slice(-100);
      t.targetDomains = t.targetDomains.filter(function (d) { return typeof d === 'string'; }).slice(0, 6);
      Object.keys(t.domainQuota).forEach(function (k) {
        t.domainQuota[k] = Math.min(POLICY.maxSourcesPerDomainPerTask, Math.max(0, Number(t.domainQuota[k]) || 0)); });
      ["domainTried","sourceAttempts","failureBuckets"].forEach(function (k) {
        Object.keys(t[k]).forEach(function (kk) {
          t[k][kk] = Math.min(1000, Math.max(0, Number(t[k][kk]) || 0)); }); });
      t.stopRules.budgetMinutes = Math.min(state.intervalMinutes, t.stopRules.budgetMinutes);
      delete t.startedMono;
    }

    if (schema < STATE_SCHEMA_VERSION &&
        raw.ledger.some(function (e) { return e.canonicalCodecVersion == null; })) {
      var prevHash = "genesis", prevId = "genesis";
      state.ledger = raw.ledger.map(function (e, i) {
        var u = {};
        ["seq","at","action","taskId","idempotencyKey","source","domain","extractor",
         "extractorVersion","budgetDebitMinutes","successEval","stage","provenance","hash"]
         .forEach(function (k) { if (e[k] !== undefined) u[k] = e[k]; });
        Object.assign(u, {
          title: redactText(e.title).trim(),
          url: normalizeUrl(e.url) || ("https://invalid.example/legacy-" + String(e.hash).slice(0, 16)),
          kind: e.kind || "evidence",
          entryId: e.entryId || entryIdFor(e.idempotencyKey),
          canonicalCodecVersion: CANONICAL_CODEC_VERSION,
          canonicalizationRulesHash: canonicalRulesHash(),
          prevSeq: i - 1, prevEntryId: prevId, prev: prevHash,
          effectiveUrl: (e.effectiveUrl && allowlistDecision(e.effectiveUrl).allowed && normalizeUrl(e.effectiveUrl)) || normalizeUrl(e.url) || ("https://invalid.example/legacy-" + String(e.hash).slice(0, 16)),
          policyDecisions: { migratedFrom: "nb-v2", originalHash: e.hash,
            originalPolicyDecisions: e.policyDecisions ? boundedPolicy(e.policyDecisions) : null },
          extractorCompleteness: e.extractorCompleteness || {
            evidenceFieldsPresentCount: 4, evidenceFieldsExpectedCount: 4,
            normalizationWarnings: ["synthesized-at-migration"] },
          extractorOutputHash: e.extractorOutputHash || sha256(canonical({
            title: redactText(e.title).trim(), url: normalizeUrl(e.url) ||
              ("https://invalid.example/legacy-" + String(e.hash).slice(0, 16)), source: e.source, domain: e.domain,
            extractor: e.extractor, extractorVersion: e.extractorVersion,
            completeness: { evidenceFieldsPresentCount: 4,
              evidenceFieldsExpectedCount: 4,
              normalizationWarnings: ["synthesized-at-migration"] } })),
          leaseOwnerInstanceId: e.leaseOwnerInstanceId || null,
          swStatus: e.swStatus || "unknown" });
        u.hash = entryHash(u); prevHash = u.hash; prevId = u.entryId; return u;
      });
      if (!chainValid(state.ledger)) return { ok: false, error: "migrated chain invalid" };
    }
    return { ok: true, state: state, migratedFrom: schema };
  }
  function chainValid(ledger, opts) {
    var allowLegacy = !!(opts && opts.allowLegacy);
    try {
      if (!Array.isArray(ledger)) return false;
      var prev = "genesis", prevId = "genesis", seenIds = Object.create(null), seenKeys = Object.create(null);
      var probCounts = emptyProbCounts(), probPredictions = Object.create(null),
        probResolutions = [], probTasks = Object.create(null);
      function probTask(id) {
        if (!probTasks[id]) probTasks[id] = { prediction: null, attempts: [],
          evidence: [], summarySeen: false, resolved: false };
        return probTasks[id];
      }
      for (var i = 0; i < ledger.length; i++) {
        var e = ledger[i];
        if (!isObj(e) || e.prev !== prev || e.seq !== i || e.stage !== "recorded") return false;
        if (typeof e.url !== "string" || typeof e.title !== "string" ||
            typeof e.action !== "string" || typeof e.idempotencyKey !== "string") return false;
        if (seenKeys[e.idempotencyKey]) return false;
        seenKeys[e.idempotencyKey] = 1;
        var legacy = e.canonicalCodecVersion == null;
        if (legacy && !allowLegacy) return false;
        if (!legacy) {
          if (e.canonicalCodecVersion !== CANONICAL_CODEC_VERSION) return false;
          if (e.canonicalizationRulesHash !== canonicalRulesHash()) return false;
          if (e.prevSeq !== i - 1 || e.prevEntryId !== prevId) return false;
          if (typeof e.entryId !== "string" || !e.entryId || seenIds[e.entryId]) return false;
          seenIds[e.entryId] = 1;
          if (e.kind !== "evidence" && e.kind !== "task-summary" &&
              e.kind !== "task-prediction" && e.kind !== "task-attempt") return false;
          if (e.kind === "evidence") {
            if (!/^https:\/\//.test(e.url)) return false;
            if (!e.extractorOutputHash) return false;
            {
              var normalized = { title: e.title, url: e.url, source: e.source,
                domain: e.domain, extractor: e.extractor,
                extractorVersion: e.extractorVersion };
              var expect = sha256(canonical(Object.assign({}, normalized,
                { completeness: e.extractorCompleteness })));
              if (expect !== e.extractorOutputHash) return false;
            }
            var pd = e.policyDecisions;
            if (e.effectiveUrl && e.effectiveUrl !== e.url &&
                !allowlistDecision(e.effectiveUrl).allowed) return false;
            if (isObj(pd) && (pd.migratedFrom || pd.recorded === "adhoc-capture")) { /* disclosed */ }
            else if (!isObj(pd) || !isObj(pd.allowlist) ||
                pd.allowlist.allowed !== true ||
                POLICY.allowedOrigins.indexOf(pd.allowlist.matchedPattern) < 0) return false;
            else {
              var evSrc = SOURCES.filter(function (x) { return x.id === e.source; })[0];
              if (evSrc) {
                if (e.provenance !== "native-browsing:" + VERSION) return false;
                var evOrigin = new URL(evSrc.url).origin;
                if (pd.allowlist.matchedPattern !== evOrigin ||
                    e.extractor !== evSrc.extractor) return false;
                try { if (new URL(e.effectiveUrl).origin !== evOrigin) return false; }
                catch (err) { return false; }
              }
            }
          }
          if (e.kind === "evidence" && e.taskId && e.taskId !== "adhoc") {
            var et = probTask(e.taskId);
            if (et.summarySeen) return false;
            et.evidence.push(e);
          }
          if (e.kind === "task-attempt") {
            var at = probTask(e.taskId);
            var asrc = SOURCES.filter(function (x) { return x.id === e.source; })[0];
            if (!asrc || e.domain !== asrc.domain || at.summarySeen ||
                !isObj(e.probabilisticAttempt) ||
                e.probabilisticAttempt.source !== e.source ||
                e.probabilisticAttempt.domain !== e.domain ||
                !Number.isInteger(e.probabilisticAttempt.attempt) ||
                e.probabilisticAttempt.attempt < 1 ||
                e.probabilisticAttempt.predictionSeq !==
                  (at.prediction ? at.prediction.seq : null)) return false;
            var priorAttempts = at.attempts.filter(function (a) {
              return a.source === e.source; });
            if (priorAttempts.length &&
                e.probabilisticAttempt.attempt !==
                  priorAttempts[priorAttempts.length - 1].probabilisticAttempt.attempt + 1)
              return false;
            if (e.extractor !== asrc.extractor || e.effectiveUrl !== asrc.url ||
                e.provenance !== "native-browsing:" + VERSION ||
                !isObj(e.policyDecisions) || !isObj(e.policyDecisions.allowlist) ||
                e.policyDecisions.allowlist.allowed !== true ||
                e.policyDecisions.allowlist.matchedPattern !== new URL(asrc.url).origin)
              return false;
            at.attempts.push(e);
          }
          if (e.kind === "task-prediction") {
            var pp = e.probabilisticPrediction;
            var pt = probTask(e.taskId);
            if (pt.prediction || pt.attempts.length || pt.evidence.length ||
                pt.summarySeen) return false; /* never backdated */
            if (!isObj(pp) || pp.recordedBeforeAttempt !== true ||
                pp.modelVersion !== PROB_MODEL.version ||
                pp.scope !== PROB_MODEL.scope ||
                pp.cohortBrier !== PROB_MODEL.cohortBrier ||
                pp.ledgerLengthAtPrediction !== i ||
                probPredictions[e.taskId]) return false;
            if (!isObj(pp.successCriteria) ||
                pp.successCriteria.minNewEvidence !== 5 ||
                pp.successCriteria.minDomains !== 2) return false;
            var expectP = predictionFromCounts(probCounts, pp.successCriteria,
              pp.targetDomains, i);
            if (canonical(expectP) !== canonical(pp)) return false;
            probPredictions[e.taskId] = e; pt.prediction = e;
          }
          if (e.kind === "task-summary") {
            if (e.debugSnapshotHash !== sha256(canonical(e.debugSnapshots || []))) return false;
            var st = probTask(e.taskId);
            var po = e.probabilisticOutcome;
            if (st.prediction) {
              /* A recorded prediction MUST resolve exactly once,
                 regardless of provenance claims. Attempted/hit/
                 new-evidence/domains are derived from attempt +
                 qualifying evidence entries between prediction and
                 summary — never from summary/resolution self-report. */
              if (st.resolved || st.summarySeen || !isObj(po)) return false;
              var derived = deriveFromTracked(st);
              if (!isObj(e.taskSummary) ||
                  e.taskSummary.newEvidence !== derived.newEvidence ||
                  canonical((e.taskSummary.domainsHit || []).slice().sort()) !==
                    canonical(derived.domainsHit)) return false;
              if (po.predictionHash !== st.prediction.hash ||
                  po.predictionSeq !== st.prediction.seq ||
                  po.predictionEntryId !== st.prediction.entryId) return false;
              var expectR = resolutionFromPrediction(st.prediction, e.taskSummary,
                derived.attemptedSources, derived.hitSources, probResolutions);
              if (canonical(expectR) !== canonical(po)) return false;
              st.resolved = true;
              probResolutions.push(po);
              addResolutionToCounts(probCounts, po);
            } else {
              if (po != null) return false; /* no prediction, no outcome */
              if (e.provenance === "native-browsing:" + VERSION &&
                  typeof e.probabilisticOutcomeReason !== "string") return false;
            }
            st.summarySeen = true;
          }
        }
        if (e.hash !== entryHash(e)) return false;
        prev = e.hash; prevId = e.entryId || prevId;
      }
      return true;
    } catch (err) { return false; }
  }
  /* Lease-based concurrency: one coordinator per browser profile;
     heartbeat keeps the lease provably alive, owner instance identity
     is recorded in ledger provenance, takeover only when stale AND
     any pending intent is replayable (two-phase persistence). */
  function acquireLease(state, tabId, nowMs) {
    if (!state.lease || state.lease.leaseOwnerInstanceId === tabId ||
        canTakeOver(state, tabId, nowMs).ok) {
      state.lease = { tabId: tabId, leaseOwnerInstanceId: tabId,
        heartbeatAt: nowMs, expiresAt: nowMs + POLICY.leaseTtlMs };
      return { ok: true, holder: tabId };
    }
    return { ok: false, holder: state.lease.tabId, reason: "lease held by another tab" };
  }
  function heartbeatLease(state, tabId, nowMs) {
    if (!state.lease || state.lease.tabId !== tabId) return { ok: false, reason: "not lease owner" };
    if (leaseStale(state.lease, nowMs)) return { ok: false, reason: "lease already expired; heartbeat cannot revive" };
    state.lease.heartbeatAt = nowMs;
    state.lease.expiresAt = nowMs + POLICY.leaseTtlMs;
    return { ok: true, expiresAt: state.lease.expiresAt };
  }
  function leaseStale(lease, nowMs) {
    return !lease || !Number.isFinite(lease.expiresAt) || lease.expiresAt <= nowMs;
  }
  function canTakeOver(state, tabId, nowMs) {
    if (state.lease && state.lease.leaseOwnerInstanceId === tabId)
      return { ok: true, reason: "already owner" };
    if (!leaseStale(state.lease, nowMs)) return { ok: false, reason: "lease heartbeat alive" };
    var intent = state.pendingIntent;
    if (intent && intent.phase !== "intent")
      return { ok: false, reason: "pending phase not replayable: " + intent.phase };
    return { ok: true, reason: intent ? "stale lease, intent replayable" : "stale lease, no pending intent" };
  }
  function releaseLease(state, tabId) {
    if (state.lease && state.lease.tabId === tabId) state.lease = null;
  }
  function redactText(t) {
    return String(t)
      .replace(/\/\/[^/\s]*@/g, "//[redacted]@")
      .replace(/([?&][^=&\s]*(?:token|secret|password|passwd|pwd|auth|credential|signature|jwt|private|session|csrf|otp|bearer|cookie|api[-_]?key|sig|code)[^=&\s]*=)[^&\s]*/gi, "$1[redacted]")
      .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, "$1[redacted]")
      .replace(/(Authorization:\s*(?:Basic|Bearer)\s+)[^\s]+/gi, "$1[redacted]")
      .replace(/\b(password|passwd|pwd|token|access_token|refresh_token|client_secret|private_key|secret|session|cookie|auth|otp|csrf|signature|credential|api[-_]?key)\s*[:=]\s*[^\s,;"}]+/gi, "$1: [redacted]")
      .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[redacted-jwt]")
      .replace(/\bAKIA[0-9A-Z]{16}\b/g, "[redacted-aws-key]")
      .replace(/("(?:token|access_token|refresh_token|client_secret|private_key|secret|password|auth|api[-_]?key)"\s*:\s*")[^"]*"/gi, "$1[redacted]\"");
  }
  function boundedPolicy(pd) {
    if (!isObj(pd)) return { recorded: "none" };
    var out = {};
    try { out = JSON.parse(redactText(JSON.stringify(pd))); } catch (e) { return { recorded: "unserializable" }; }
    var txt = canonical(out);
    if (txt.length > 2000) return { recorded: "truncated", policyHash: sha256(txt),
      allowlist: isObj(out.allowlist) ? out.allowlist : null,
      redirects: Array.isArray(out.redirects) ? out.redirects.slice(0, 4) : [] };
    return out;
  }
  function appendEntry(state, fields) {
    var prevE = state.ledger.length ? state.ledger[state.ledger.length - 1] : null;
    var e = Object.assign({}, fields, {
      seq: state.ledger.length,
      entryId: entryIdFor(fields.idempotencyKey),
      canonicalCodecVersion: CANONICAL_CODEC_VERSION,
      canonicalizationRulesHash: canonicalRulesHash(),
      prevSeq: state.ledger.length - 1,
      prevEntryId: prevE ? (prevE.entryId || entryIdFor(prevE.idempotencyKey)) : "genesis",
      prev: prevE ? prevE.hash : "genesis", stage: "recorded" });
    e.hash = entryHash(e);
    state.ledger.push(e); /* append-only: history is never rewritten */
    return e;
  }
  function captureInternal(state, items, nowIso, meta) {
    meta = meta || {};
    if (!chainValid(state.ledger)) return { ok: false, error: "ledger chain invalid; capture refused" };
    if (state.ledger.length >= 2000)
      return { ok: false, error: "ledger full (2000); export/archive required, capture refused" };
    var seenUrl = {}, seenKey = {};
    state.ledger.forEach(function (e) { seenUrl[e.url] = 1; seenKey[e.idempotencyKey] = 1; });
    var added = 0, dupes = 0;
    (items || []).slice(0, 60).forEach(function (it) {
      if (state.ledger.length >= 2000) return;
      if (!isObj(it) || typeof it.title !== "string" || !it.title.trim()) return;
      var url = normalizeUrl(it.url);
      if (!url || !/^https:\/\//.test(url)) return;
      try { var host = new URL(url).hostname;
        if (host === "localhost" || /^127\./.test(host) || /^10\./.test(host) ||
            /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
            host === "169.254.169.254" || host === "[::1]") return;
      } catch (e) { return; }
      var ext = Object.prototype.hasOwnProperty.call(EXTRACTORS, it.extractor) ? EXTRACTORS[it.extractor] : { version: "0", maxTitle: 300, fields: ["title", "url", "source", "domain"] };
      if (meta.taskId && meta.taskId !== "adhoc" && isObj(meta.policyDecisions) &&
          isObj(meta.policyDecisions.allowlist)) {
        var itemSrc = SOURCES.filter(function (x) { return x.id === it.source; })[0];
        var effOrigin = null;
        try { effOrigin = meta.effectiveUrl ? new URL(meta.effectiveUrl).origin : null; } catch (e) {}
        if (!itemSrc || meta.policyDecisions.allowlist.matchedPattern !== new URL(itemSrc.url).origin ||
            (effOrigin && effOrigin !== new URL(itemSrc.url).origin) ||
            it.extractor !== itemSrc.extractor) return; /* inconsistent fetch record: skip, never poison chain */
      }
      var key = sha256(url + "|" + String(it.source || "unknown"));
      if (seenUrl[url] || seenKey[key]) { dupes++; return; }
      /* Extractor boundary: hash exactly the post-normalization output. */
      var normalized = { title: redactText(it.title.trim()).slice(0, ext.maxTitle), url: url,
        source: String(it.source || "unknown").slice(0, 40),
        domain: String(it.domain || "unknown").slice(0, 40),
        extractor: String(it.extractor || "unknown").slice(0, 40),
        extractorVersion: ext.version };
      var completeness = isObj(it.completeness) ? {
        evidenceFieldsPresentCount: Math.min(ext.fields.length,
          Math.max(0, it.completeness.evidenceFieldsPresentCount | 0)),
        evidenceFieldsExpectedCount: ext.fields.length,
        normalizationWarnings: (Array.isArray(it.completeness.normalizationWarnings)
          ? it.completeness.normalizationWarnings : []).slice(0, 5)
          .map(function (w) { return String(w).slice(0, 80); })
      } : { evidenceFieldsPresentCount: ext.fields.filter(function (f) { return normalized[f]; }).length,
            evidenceFieldsExpectedCount: ext.fields.length, normalizationWarnings: [] };
      appendEntry(state, { kind: "evidence", at: nowIso, action: meta.action || "Extract",
        taskId: meta.taskId || "adhoc", idempotencyKey: key,
        source: normalized.source, domain: normalized.domain,
        extractor: normalized.extractor, extractorVersion: ext.version,
        title: normalized.title, url: url,
        effectiveUrl: (meta.effectiveUrl && allowlistDecision(meta.effectiveUrl).allowed && normalizeUrl(meta.effectiveUrl)) || url,
        extractorCompleteness: completeness,
        extractorOutputHash: sha256(canonical(Object.assign({}, normalized, { completeness: completeness }))),
        policyDecisions: boundedPolicy(meta.policyDecisions || { recorded: "adhoc-capture" }),
        leaseOwnerInstanceId: meta.leaseOwnerInstanceId || null,
        swStatus: String(meta.swStatus || "unknown").slice(0, 40),
        budgetDebitMinutes: Number(meta.budgetDebitMinutes) || 0,
        successEval: meta.successEval || "recorded",
        provenance: "native-browsing:" + VERSION });
      seenUrl[url] = 1; seenKey[key] = 1; added++;
    });
    return { ok: true, added: added, dupes: dupes, total: state.ledger.length,
      capped: state.ledger.length >= 2000 };
  }

  /* --- Probabilistic outcomes (prob-v1) ---
     Before a task attempt, predict success_prob (task meets its
     success criteria) and per-source/per-domain hit probabilities
     (attempted source/domain yields >=1 new evidence). Deterministic
     Beta posteriors: stated weak priors updated only by prior
     resolved tasks in this same ledger. Uncertainty = posterior SD
     and normal-approx 90% credible interval. The prediction is a
     hashed ledger entry recorded BEFORE any fetch (intent), and is
     resolved in the finalization commit with Brier score, log loss
     and calibration buckets. Internal task scoring only: no claim
     grading, publication or promotion; cohort Brier is separate and
     untouched. Calibration is tracked, not assumed: with few resolved
     tasks the probs are prior-dominated and must be read as such. */
  function round6(x) { return Math.round(x * 1e6) / 1e6; }
  function clampProb(x) {
    return round6(Math.min(PROB_MODEL.probCeil, Math.max(PROB_MODEL.probFloor, x)));
  }
  function betaPosterior(prior, hits, attempts) {
    var alpha = prior.alpha + hits, beta = prior.beta + (attempts - hits);
    var mean = alpha / (alpha + beta);
    var sd = Math.sqrt(alpha * beta /
      (Math.pow(alpha + beta, 2) * (alpha + beta + 1)));
    return { alpha: alpha, beta: beta, attempts: attempts, hits: hits,
      prob: clampProb(mean), sd: round6(sd),
      ci90: [round6(Math.max(0.01, mean - 1.645 * sd)),
             round6(Math.min(0.99, mean + 1.645 * sd))] };
  }
  function probDomains() {
    return SOURCES.map(function (x) { return x.domain; })
      .filter(function (d, i, a) { return a.indexOf(d) === i; }).sort();
  }
  function emptyProbCounts() {
    var c = { success: { attempts: 0, hits: 0 }, sources: {}, domains: {} };
    SOURCES.forEach(function (x) { c.sources[x.id] = { attempts: 0, hits: 0 }; });
    probDomains().forEach(function (d) { c.domains[d] = { attempts: 0, hits: 0 }; });
    return c;
  }
  function addResolutionToCounts(counts, po) {
    if (!isObj(po) || (po.successOutcome !== 0 && po.successOutcome !== 1)) return counts;
    counts.success.attempts++; counts.success.hits += po.successOutcome;
    (po.sourceResolutions || []).forEach(function (r) {
      if (isObj(r) && (r.outcome === 0 || r.outcome === 1) && counts.sources[r.source]) {
        counts.sources[r.source].attempts++;
        counts.sources[r.source].hits += r.outcome; } });
    (po.domainResolutions || []).forEach(function (r) {
      if (isObj(r) && (r.outcome === 0 || r.outcome === 1) && counts.domains[r.domain]) {
        counts.domains[r.domain].attempts++;
        counts.domains[r.domain].hits += r.outcome; } });
    return counts;
  }
  function probCountsFromLedger(ledger) {
    var counts = emptyProbCounts();
    (ledger || []).forEach(function (e) {
      if (e.kind === "task-summary" && isObj(e.probabilisticOutcome))
        addResolutionToCounts(counts, e.probabilisticOutcome);
    });
    return counts;
  }
  /* Ledger-derived task truth: attempted = hashed task-attempt
     entries; hit/new-evidence = qualifying evidence (allowlisted
     fetch-policy record, source/domain match, after prediction and
     after an attempt of that source). Adhoc captures and task
     counters never count. */
  function qualifyingEvidence(e, tracked) {
    var src = SOURCES.filter(function (x) { return x.id === e.source; })[0];
    if (!src || e.domain !== src.domain) return false;
    if (tracked.prediction && e.seq <= tracked.prediction.seq) return false;
    if (!tracked.attempts.some(function (a) {
      return a.source === e.source && a.seq < e.seq; })) return false;
    var pd = e.policyDecisions;
    if (!isObj(pd) || !isObj(pd.allowlist) || pd.allowlist.allowed !== true) return false;
    /* Bind evidence to the actual fetch: matched origin must be this
       source's origin, effectiveUrl must be on that origin, and the
       extractor must be this source's extractor. Caller-asserted
       policy records for other origins/extractors never qualify. */
    var sourceOrigin = new URL(src.url).origin;
    if (pd.allowlist.matchedPattern !== sourceOrigin) return false;
    try { if (new URL(e.effectiveUrl).origin !== sourceOrigin) return false; }
    catch (err) { return false; }
    if (e.extractor !== src.extractor) return false;
    var ext = EXTRACTORS[src.extractor];
    if (ext && e.extractorVersion !== ext.version) return false;
    return true;
  }
  function deriveFromTracked(tracked) {
    var attempted = tracked.attempts.map(function (a) { return a.source; })
      .filter(function (id, i, a) { return a.indexOf(id) === i; }).sort();
    var qual = tracked.evidence.filter(function (e) {
      return qualifyingEvidence(e, tracked); });
    var hit = qual.map(function (e) { return e.source; })
      .filter(function (id, i, a) { return a.indexOf(id) === i; }).sort();
    var domainsHit = qual.map(function (e) { return e.domain; })
      .filter(function (d, i, a) { return a.indexOf(d) === i; }).sort();
    return { attemptedSources: attempted, hitSources: hit,
      newEvidence: qual.length, domainsHit: domainsHit };
  }
  function deriveTaskLedger(state, taskId) {
    var tracked = { prediction: null, attempts: [], evidence: [] };
    state.ledger.forEach(function (e) {
      if (e.taskId !== taskId) return;
      if (e.kind === "task-prediction") tracked.prediction = e;
      else if (e.kind === "task-attempt") tracked.attempts.push(e);
      else if (e.kind === "evidence") tracked.evidence.push(e);
    });
    return deriveFromTracked(tracked);
  }
  function sanitizeCriteria(c) {
    c = isObj(c) ? c : {};
    return { minNewEvidence: Math.min(100, Math.max(1, Number(c.minNewEvidence) || 5)),
      minDomains: Math.min(6, Math.max(1, Number(c.minDomains) || 2)) };
  }
  function predictionFromCounts(counts, criteria, targetDomains, ledgerLength) {
    criteria = sanitizeCriteria(criteria);
    var domains = probDomains();
    targetDomains = (Array.isArray(targetDomains) ? targetDomains : [])
      .filter(function (d) { return domains.indexOf(d) >= 0; })
      .filter(function (d, i, a) { return a.indexOf(d) === i; }).sort();
    if (!targetDomains.length) targetDomains = domains.slice();
    var sourceHitProbs = {}, domainHitProbs = {};
    SOURCES.forEach(function (x) {
      var c = counts.sources[x.id] || { attempts: 0, hits: 0 };
      sourceHitProbs[x.id] = Object.assign({ domain: x.domain },
        betaPosterior(PROB_MODEL.sourcePrior, c.hits, c.attempts));
    });
    domains.forEach(function (d) {
      var c = counts.domains[d] || { attempts: 0, hits: 0 };
      domainHitProbs[d] = betaPosterior(PROB_MODEL.domainPrior, c.hits, c.attempts);
    });
    var successPost = betaPosterior(PROB_MODEL.successPrior,
      counts.success.hits, counts.success.attempts);
    /* Deterministic heuristic adjustment (disclosed, tracked by
       calibration): target-domain hit outlook vs neutral 0.5, and
       criteria difficulty vs the 5-evidence / 2-domain baseline. */
    var domainOutlook = targetDomains.reduce(function (a, d) {
      return a + domainHitProbs[d].prob; }, 0) / targetDomains.length;
    var domainFactor = 0.75 + 0.5 * domainOutlook;
    var evidenceFactor = Math.min(1.3, Math.max(0.7,
      Math.sqrt(5 / criteria.minNewEvidence)));
    var domainsFactor = Math.min(1.3, Math.max(0.7,
      Math.sqrt(2 / criteria.minDomains)));
    var adjustmentFactor = round6(domainFactor * evidenceFactor * domainsFactor);
    var prediction = {
      modelVersion: PROB_MODEL.version, scope: PROB_MODEL.scope,
      cohortBrier: PROB_MODEL.cohortBrier, recordedBeforeAttempt: true,
      successCriteria: criteria, targetDomains: targetDomains,
      ledgerLengthAtPrediction: ledgerLength,
      priorResolvedTasks: counts.success.attempts,
      priors: { success: { alpha: PROB_MODEL.successPrior.alpha, beta: PROB_MODEL.successPrior.beta },
        source: { alpha: PROB_MODEL.sourcePrior.alpha, beta: PROB_MODEL.sourcePrior.beta },
        domain: { alpha: PROB_MODEL.domainPrior.alpha, beta: PROB_MODEL.domainPrior.beta } },
      successPosterior: successPost,
      adjustment: { domainOutlook: round6(domainOutlook),
        domainFactor: round6(domainFactor),
        evidenceFactor: round6(evidenceFactor),
        domainsFactor: round6(domainsFactor),
        adjustmentFactor: adjustmentFactor },
      successProb: clampProb(successPost.prob * adjustmentFactor),
      sourceHitProbs: sourceHitProbs, domainHitProbs: domainHitProbs,
      effects: { score: "internal-task-outcome-only", grading: "none",
        publication: "none", promotion: "none" } };
    prediction.inputsHash = sha256(canonical({
      modelVersion: prediction.modelVersion, criteria: criteria,
      targetDomains: targetDomains, counts: counts,
      priors: prediction.priors, ledgerLengthAtPrediction: ledgerLength }));
    return prediction;
  }
  function predictOutcomes(state, task) {
    return predictionFromCounts(probCountsFromLedger(state.ledger),
      task && task.successCriteria, task && task.targetDomains,
      state.ledger.length);
  }
  function predictionEntryFor(state, taskId) {
    return state.ledger.filter(function (e) {
      return e.kind === "task-prediction" && e.taskId === taskId; })[0] || null;
  }
  /* Record the prediction as a hashed ledger intent BEFORE the task
     attempt fetches anything. Idempotent per task. */
  function recordPrediction(state, task, meta) {
    meta = meta || {};
    if (!task || typeof task.taskId !== "string")
      return { ok: false, error: "prediction refused: no task" };
    if (!chainValid(state.ledger))
      return { ok: false, error: "ledger chain invalid; prediction refused" };
    var existingFirst = predictionEntryFor(state, task.taskId);
    if (existingFirst) { task.prediction = existingFirst.probabilisticPrediction;
      return { ok: true, added: 0, entry: existingFirst }; }
    var crit = sanitizeCriteria(task.successCriteria);
    if (crit.minNewEvidence !== 5 || crit.minDomains !== 2)
      return { ok: false, error: "prediction refused: prob-v1 criteria are fixed 5 evidence / 2 domains" };
    if ((task.actionsRun || 0) > 0 || (task.newEvidence || 0) > 0 ||
        (task.committedIntents || []).length ||
        Object.keys(task.sourceAttempts || {}).some(function (k) {
          return (task.sourceAttempts[k] || 0) > 0; }) ||
        state.ledger.some(function (e) { return e.taskId === task.taskId &&
          (e.kind === "evidence" || e.kind === "task-attempt" ||
           e.kind === "task-summary"); }))
      return { ok: false, error: "prediction refused: task already attempted; never backdated" };
    var existing = predictionEntryFor(state, task.taskId);
    if (existing) { task.prediction = existing.probabilisticPrediction;
      return { ok: true, added: 0, entry: existing }; }
    if (state.ledger.length >= 2000)
      return { ok: false, error: "ledger full (2000); prediction refused" };
    var prediction = predictOutcomes(state, task);
    var entry = appendEntry(state, { kind: "task-prediction",
      at: meta.nowIso || new Date().toISOString(), action: "Predict",
      taskId: task.taskId,
      idempotencyKey: sha256("predict|" + task.taskId),
      source: "native-browsing", domain: "task-prediction", extractor: "none",
      extractorVersion: "0",
      title: "Task prediction " + task.taskId + " success_prob=" + prediction.successProb,
      url: "apexvoidx://task/" + task.taskId + "/prediction",
      effectiveUrl: "apexvoidx://task/" + task.taskId + "/prediction",
      extractorCompleteness: null, extractorOutputHash: null,
      policyDecisions: { recorded: "probabilistic-intent", scope: PROB_MODEL.scope,
        cohortBrier: PROB_MODEL.cohortBrier },
      leaseOwnerInstanceId: meta.leaseOwnerInstanceId || null,
      swStatus: String(meta.swStatus || "unknown").slice(0, 40),
      budgetDebitMinutes: 0, successEval: "pending",
      probabilisticPrediction: prediction,
      provenance: "native-browsing:" + VERSION });
    task.prediction = prediction;
    return { ok: true, added: 1, entry: entry };
  }
  function brierOf(prob, outcome) { return round6(Math.pow(prob - outcome, 2)); }
  function logLossOf(prob, outcome) {
    var p = Math.min(1 - 1e-6, Math.max(1e-6, prob));
    return round6(-(outcome * Math.log(p) + (1 - outcome) * Math.log(1 - p)));
  }
  function calibrationOf(pairs) {
    var buckets = [];
    for (var i = 0; i < 10; i++)
      buckets.push({ lo: i / 10, hi: (i + 1) / 10, n: 0, probSum: 0, outcomeSum: 0 });
    var brierSum = 0, logSum = 0;
    pairs.forEach(function (pr) {
      var idx = Math.min(9, Math.floor(pr.prob * 10));
      buckets[idx].n++; buckets[idx].probSum += pr.prob;
      buckets[idx].outcomeSum += pr.outcome;
      brierSum += Math.pow(pr.prob - pr.outcome, 2);
      logSum += logLossOf(pr.prob, pr.outcome);
    });
    return { n: pairs.length,
      brier: pairs.length ? round6(brierSum / pairs.length) : null,
      logLoss: pairs.length ? round6(logSum / pairs.length) : null,
      buckets: buckets.map(function (b) {
        return { lo: b.lo, hi: b.hi, n: b.n,
          meanProb: b.n ? round6(b.probSum / b.n) : null,
          observedRate: b.n ? round6(b.outcomeSum / b.n) : null }; }) };
  }
  function resolutionPairs(resolutions) {
    var pairs = { success: [], source: [], domain: [], overall: [] };
    resolutions.forEach(function (po) {
      pairs.success.push({ prob: po.successProb, outcome: po.successOutcome });
      pairs.overall.push({ prob: po.successProb, outcome: po.successOutcome });
      (po.sourceResolutions || []).forEach(function (r) {
        pairs.source.push({ prob: r.prob, outcome: r.outcome });
        pairs.overall.push({ prob: r.prob, outcome: r.outcome }); });
      (po.domainResolutions || []).forEach(function (r) {
        pairs.domain.push({ prob: r.prob, outcome: r.outcome });
        pairs.overall.push({ prob: r.prob, outcome: r.outcome }); });
    });
    return pairs;
  }
  function calibrationSummary(ledger) {
    var resolutions = (ledger || []).filter(function (e) {
      return e.kind === "task-summary" && isObj(e.probabilisticOutcome);
    }).map(function (e) { return e.probabilisticOutcome; });
    var pairs = resolutionPairs(resolutions);
    return { resolvedTasks: resolutions.length,
      pooledNote: "overall pools correlated success/source/domain pairs; quote success/source/domain separately",
      success: calibrationOf(pairs.success), source: calibrationOf(pairs.source),
      domain: calibrationOf(pairs.domain), overall: calibrationOf(pairs.overall),
      scope: PROB_MODEL.scope, cohortBrier: PROB_MODEL.cohortBrier };
  }
  /* Pure resolution: same prediction + summary + attempted/hit sources
     + prior resolutions always yields the identical record, so
     chainValid can recompute it exactly. Attempted sources/domains
     only are resolved; unattempted predictions stay unresolved and
     never enter calibration counts. */
  function resolutionFromPrediction(predEntry, summary, attemptedSources,
      hitSources, priorResolutions) {
    var pp = predEntry.probabilisticPrediction;
    var criteria = sanitizeCriteria(pp.successCriteria);
    summary = isObj(summary) ? summary : {};
    var domainsHit = Array.isArray(summary.domainsHit) ? summary.domainsHit : [];
    var successOutcome = ((Number(summary.newEvidence) || 0) >= criteria.minNewEvidence &&
      domainsHit.length >= criteria.minDomains) ? 1 : 0;
    var validIds = SOURCES.map(function (x) { return x.id; });
    attemptedSources = (Array.isArray(attemptedSources) ? attemptedSources : [])
      .filter(function (id) { return validIds.indexOf(id) >= 0; })
      .filter(function (id, i, a) { return a.indexOf(id) === i; }).sort();
    hitSources = (Array.isArray(hitSources) ? hitSources : [])
      .filter(function (id) { return attemptedSources.indexOf(id) >= 0; })
      .filter(function (id, i, a) { return a.indexOf(id) === i; }).sort();
    var sourceResolutions = attemptedSources.map(function (id) {
      var src = SOURCES.filter(function (x) { return x.id === id; })[0];
      var prob = pp.sourceHitProbs[id].prob;
      var outcome = hitSources.indexOf(id) >= 0 ? 1 : 0;
      return { source: id, domain: src.domain, prob: prob, outcome: outcome,
        brier: brierOf(prob, outcome), logLoss: logLossOf(prob, outcome) };
    });
    var attemptedDomains = attemptedSources.map(function (id) {
      return SOURCES.filter(function (x) { return x.id === id; })[0].domain;
    }).filter(function (d, i, a) { return a.indexOf(d) === i; }).sort();
    var hitDomains = sourceResolutions.filter(function (r) { return r.outcome === 1; })
      .map(function (r) { return r.domain; })
      .filter(function (d, i, a) { return a.indexOf(d) === i; }).sort();
    var domainResolutions = attemptedDomains.map(function (d) {
      var prob = pp.domainHitProbs[d].prob;
      var outcome = hitDomains.indexOf(d) >= 0 ? 1 : 0;
      return { domain: d, prob: prob, outcome: outcome,
        brier: brierOf(prob, outcome), logLoss: logLossOf(prob, outcome) };
    });
    var resolution = {
      modelVersion: PROB_MODEL.version, scope: PROB_MODEL.scope,
      cohortBrier: PROB_MODEL.cohortBrier,
      predictionEntryId: predEntry.entryId, predictionSeq: predEntry.seq,
      predictionHash: predEntry.hash,
      successProb: pp.successProb, successOutcome: successOutcome,
      successBrier: brierOf(pp.successProb, successOutcome),
      successLogLoss: logLossOf(pp.successProb, successOutcome),
      attemptedSources: attemptedSources, hitSources: hitSources,
      attemptedDomains: attemptedDomains, hitDomains: hitDomains,
      sourceResolutions: sourceResolutions,
      domainResolutions: domainResolutions,
      effects: { score: "internal-task-outcome-only", grading: "none",
        publication: "none", promotion: "none" } };
    var allPairs = resolutionPairs((priorResolutions || []).concat([resolution]));
    resolution.calibration = {
      pooledNote: "overall pools correlated success/source/domain pairs; quote success/source/domain separately",
      resolvedTasks: (priorResolutions || []).length + 1,
      success: calibrationOf(allPairs.success),
      source: calibrationOf(allPairs.source),
      domain: calibrationOf(allPairs.domain),
      overall: calibrationOf(allPairs.overall) };
    resolution.aggregate = { n: allPairs.overall.length -
        resolutionPairs(priorResolutions || []).overall.length,
      brier: calibrationOf(resolutionPairs([resolution]).overall).brier,
      logLoss: calibrationOf(resolutionPairs([resolution]).overall).logLoss };
    return resolution;
  }
  function resolvePrediction(state, task, summary) {
    var predEntry = predictionEntryFor(state, task.taskId);
    if (!predEntry) return null;
    var derived = deriveTaskLedger(state, task.taskId);
    var attempted = derived.attemptedSources, hit = derived.hitSources;
    var prior = state.ledger.filter(function (e) {
        return e.kind === "task-summary" && isObj(e.probabilisticOutcome) &&
          e.taskId !== task.taskId; })
      .map(function (e) { return e.probabilisticOutcome; });
    return resolutionFromPrediction(predEntry, summary, attempted, hit, prior);
  }
  /* Task summary finalization commit, hashed into the chain.
     Resolves the pre-task probabilistic prediction (Brier/log loss/
     calibration) inside the same hashed commit. */
  function finalizeTask(state, task, meta) {
    meta = meta || {};
    if (!task || task.finalized) return { ok: true, added: 0 };
    if (!chainValid(state.ledger)) return { ok: false, error: "chain invalid; finalize refused" };
    if (state.ledger.length >= 2001) return { ok: false, error: "ledger full; finalize refused" };
    var key = sha256("finalize|" + task.taskId);
    if (state.ledger.some(function (e) { return e.idempotencyKey === key; })) {
      task.finalized = true; return { ok: true, added: 0 };
    }
    var snapshots = JSON.parse(JSON.stringify((task.debugSnapshots || []).slice(-24)));
    var summary = { actionsRun: task.actionsRun || 0, newEvidence: task.newEvidence || 0,
      domainsHit: Object.keys(task.domainsHit || {}).sort(),
      failureBreakdown: Object.assign({}, task.failureBuckets || {}),
      budgetRemainingMinutes: Math.max(0, (state.dailyMinutes || 0) - (state.usedMinutes || 0)),
      stopReason: task.stopReason || task.status || "stopped", status: task.status || "stopped" };
    if (predictionEntryFor(state, task.taskId)) {
      var derivedFin = deriveTaskLedger(state, task.taskId);
      summary.newEvidence = derivedFin.newEvidence;
      summary.domainsHit = derivedFin.domainsHit;
    }
    var probOutcome = resolvePrediction(state, task, summary);
    appendEntry(state, { kind: "task-summary", at: meta.nowIso || new Date().toISOString(),
      action: "Stop", taskId: task.taskId, idempotencyKey: key,
      source: "native-browsing", domain: "task-summary", extractor: "none",
      extractorVersion: "0", title: "Task summary " + task.taskId + " " + task.status,
      url: "apexvoidx://task/" + task.taskId, effectiveUrl: "apexvoidx://task/" + task.taskId,
      extractorCompleteness: null, extractorOutputHash: null,
      policyDecisions: boundedPolicy(meta.policyDecisions),
      leaseOwnerInstanceId: meta.leaseOwnerInstanceId || null,
      swStatus: String(meta.swStatus || "unknown").slice(0, 40),
      budgetDebitMinutes: 0, successEval: task.status,
      taskSummary: summary, debugSnapshots: snapshots,
      probabilisticOutcome: probOutcome,
      probabilisticOutcomeReason: probOutcome ? null :
        "no prediction recorded before attempt (legacy or skipped task); not fabricated",
      debugSnapshotHash: sha256(canonical(snapshots)),
      provenance: "native-browsing:" + VERSION });
    task.finalized = true;
    return { ok: true, added: 1 };
  }
  function coverage(state) {
    var c = Object.create(null);
    state.ledger.forEach(function (e) {
      if (e.kind && e.kind !== "evidence") return;
      c[e.domain] = (c[e.domain] || 0) + 1;
    });
    return c;
  }
  /* Least-covered domain first; deterministic tie-break domain asc,
     then source id asc — same inputs, same plan, every time. */
  function orderedSources(state) {
    var c = coverage(state);
    var empty = state.emptySources || {};
    return SOURCES.slice().sort(function (a, b) {
      var ea = empty[a.id] ? 1 : 0, eb = empty[b.id] ? 1 : 0;
      if (ea !== eb) return ea - eb;
      var d = (c[a.domain] || 0) - (c[b.domain] || 0);
      if (d) return d;
      if (a.domain !== b.domain) return a.domain < b.domain ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
  }
  function extract(sourceId, domain, data) {
    var src = SOURCES.filter(function (s) { return s.id === sourceId; })[0];
    var extId = src ? src.extractor : "unknown";
    var ext = EXTRACTORS[extId] || { maxItems: 20 };
    var out = [];
    try {
      if (sourceId === "hn") (data.hits || []).slice(0, ext.maxItems).filter(Boolean).forEach(function (h) { if (h.url) out.push({ title: h.title, url: h.url }); });
      else if (sourceId === "openalex") (data.results || []).slice(0, ext.maxItems).filter(Boolean).forEach(function (w) { out.push({ title: w.display_name, url: w.doi || w.id }); });
      else if (sourceId === "crossref") (((data.message || {}).items) || []).slice(0, ext.maxItems).filter(Boolean).forEach(function (w) { out.push({ title: (w.title || [])[0], url: w.URL }); });
      else if (sourceId === "usgs") (data.features || []).slice(0, ext.maxItems).filter(function (f) { return f && f.properties; }).forEach(function (f) { out.push({ title: f.properties.title, url: f.properties.url }); });
      else if (sourceId === "wikipedia") (((data.query || {}).recentchanges) || []).slice(0, ext.maxItems).filter(Boolean).forEach(function (r) { out.push({ title: r.title, url: "https://en.wikipedia.org/wiki/" + encodeURIComponent(String(r.title).replace(/ /g, "_")) }); });
      else if (sourceId === "dexscreener") (Array.isArray(data) ? data.slice(0, ext.maxItems).filter(Boolean) : []).forEach(function (t) { out.push({ title: (t.chainId || "") + " " + (t.tokenAddress || ""), url: t.url }); });
    } catch (e) { return []; }
    return out.filter(function (x) { return typeof x.title === "string" && x.title.trim() && typeof x.url === "string"; }).map(function (x) {
      var warnings = [];
      if (String(x.title).length > (ext.maxTitle || 300)) warnings.push("title-truncated");
      if (!normalizeUrl(x.url)) warnings.push("url-unnormalizable");
      var item = { title: String(x.title).trim(), url: normalizeUrl(x.url) || String(x.url),
        source: sourceId, domain: domain, extractor: extId };
      var fields = ext.fields || ["title", "url", "source", "domain"];
      item.completeness = {
        evidenceFieldsPresentCount: fields.filter(function (f) { return item[f]; }).length,
        evidenceFieldsExpectedCount: fields.length,
        normalizationWarnings: warnings };
      return item;
    });
  }
  function canBrowse(state, mode, today) {
    if (state.refused) return { ok: false, reason: "state refused fail-closed" };
    if (validateConfig(state.dailyMinutes, state.intervalMinutes) ||
        !Number.isFinite(state.usedMinutes) || state.usedMinutes < 0 || state.usedMinutes > 1440)
      return { ok: false, reason: "invalid budget config" };
    if (!state.enabled) return { ok: false, reason: "owner-disabled" };
    if (["native", "assisted", "hybrid", "autonomous"].indexOf(mode) < 0)
      return { ok: false, reason: "mode not browsing-authorized: " + mode };
    if (state.day === today && state.usedMinutes >= state.dailyMinutes)
      return { ok: false, reason: "daily budget exhausted" };
    return { ok: true };
  }
  /* TaskSpec + success/stop rules: objective, not wandering. */
  function createTask(state, nowIso) {
    var c = coverage(state);
    var domains = SOURCES.map(function (s) { return s.domain; })
      .filter(function (d, i, a) { return a.indexOf(d) === i; })
      .sort(function (a, b) {
        var d = (c[a] || 0) - (c[b] || 0);
        return d || (a < b ? -1 : a > b ? 1 : 0);
      });
    var quota = {};
    domains.forEach(function (d) { quota[d] = POLICY.maxSourcesPerDomainPerTask; });
    return { taskId: "task-" + sha256(nowIso + "|" + state.ledger.length).slice(0, 16),
      goal: "collect-new-evidence", targetDomains: domains.slice(0, 3),
      successCriteria: { minNewEvidence: 5, minDomains: 2 },
      stopRules: { maxActions: POLICY.maxActionsPerTask, noNewEvidenceRounds: 2,
        budgetMinutes: state.intervalMinutes },
      actionsRun: 0, newEvidence: 0, domainsHit: {}, emptyRounds: 0, triedSources: {},
      domainQuota: quota, domainTried: {}, sourceAttempts: {}, retryQueue: [],
      failureBuckets: {}, recentOutcomes: [], debugSnapshots: [], committedIntents: [],
      sourceHits: {}, prediction: null,
      finalized: false, status: "running", startedAt: nowIso };
  }
  function failureThrottled(task) {
    var recent = (task.recentOutcomes || []).slice(-POLICY.failureThrottleWindow);
    return recent.filter(function (o) { return o === "failure"; }).length >= POLICY.failureThrottleMax;
  }
  /* Planner: deterministic heuristics, domain quota, retry backoff by
     failure class (policy/client/oversize never retry), failure
     throttle, least-covered first with fixed tie-breaks. */
  function planNext(state, task, nowMs) {
    nowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
    if (!task || task.status !== "running") return { action: "Stop", reason: "no running task" };
    if (task.actionsRun >= task.stopRules.maxActions) return { action: "Stop", reason: "max actions" };
    var retryDue = (task.retryQueue || []).some(function (r) { return r.notBeforeMs <= nowMs; });
    if (task.emptyRounds >= Math.max(4, task.stopRules.noNewEvidenceRounds) && !retryDue &&
        !(task.retryQueue || []).length)
      return { action: "Stop", reason: "no new evidence" };
    if (task.newEvidence >= task.successCriteria.minNewEvidence &&
        Object.keys(task.domainsHit).length >= task.successCriteria.minDomains)
      return { action: "Stop", reason: "success criteria met" };
    var tried = task.triedSources || {}, quota = task.domainQuota || {}, domainTried = task.domainTried || {};
    function quotaOk(src) { return (domainTried[src.domain] || 0) < (quota[src.domain] == null ? 99 : quota[src.domain]); }
    task.retryQueue = (task.retryQueue || []).filter(function (r) {
      return SOURCES.some(function (x) { return x.id === r.source; }); });
    var dueEarly = (task.retryQueue || []).filter(function (r) { return r.notBeforeMs <= nowMs; })
      .sort(function (a, b) { return a.notBeforeMs - b.notBeforeMs || (a.source < b.source ? -1 : 1); })[0];
    if (dueEarly && (!failureThrottled(task) ||
        (task.throttledAt && nowMs - task.throttledAt > 60000))) {
      if (failureThrottled(task)) { task.recentOutcomes = []; task.throttledAt = null; }
      var ersrc = SOURCES.filter(function (x) { return x.id === dueEarly.source; })[0];
      if (ersrc) return { action: "Search", source: ersrc.id, domain: ersrc.domain, url: ersrc.url,
        retry: true, attempt: dueEarly.attempt, failureClass: dueEarly.failureClass,
        graph: ACTION_GRAPH.Search.slice() };
    }
    if (failureThrottled(task)) {
      if (!task.throttledAt) task.throttledAt = nowMs;
      return { action: "Stop", reason: (task.retryQueue || []).length
        ? "retry backoff pending" : "failure-rate throttle" };
    }
    var src = orderedSources(state).filter(function (x) {
      return !tried[x.id] && quotaOk(x) &&
        (task.targetDomains.indexOf(x.domain) >= 0 || !task.domainsHit[x.domain]);
    })[0] || orderedSources(state).filter(function (x) { return !tried[x.id] && quotaOk(x); })[0];
    if (src) return { action: "Search", source: src.id, domain: src.domain, url: src.url,
      retry: false, graph: ACTION_GRAPH.Search.slice() };
    task.retryQueue = (task.retryQueue || []).filter(function (r) {
      return SOURCES.some(function (x) { return x.id === r.source; }); });
    var due = (task.retryQueue || []).filter(function (r) { return r.notBeforeMs <= nowMs; })
      .sort(function (a, b) { return a.notBeforeMs - b.notBeforeMs || (a.source < b.source ? -1 : 1); })[0];
    if (due) {
      var rsrc = SOURCES.filter(function (x) { return x.id === due.source; })[0];
      if (rsrc) return { action: "Search", source: rsrc.id, domain: rsrc.domain, url: rsrc.url,
        retry: true, attempt: due.attempt, failureClass: due.failureClass,
        graph: ACTION_GRAPH.Search.slice() };
    }
    if (failureThrottled(task) && (task.retryQueue || []).length)
      return { action: "Stop", reason: "retry backoff pending" };
    if (failureThrottled(task)) return { action: "Stop", reason: "failure-rate throttle" };
    if ((task.retryQueue || []).length) return { action: "Stop", reason: "retry backoff pending" };
    return { action: "Stop", reason: "all sources tried" };
  }
  function structuredFailure(source, err, startedMono) {
    var msg = redactText(String((err && err.message) || err || "unknown"))
      .replace(/("(?:token|access_token|refresh_token|client_secret|private_key|secret|password|auth|api[-_]?key)"\s*:\s*")[^"]*"/gi, "$1[redacted]\"")
      .slice(0, 200);
    var cls = /abort|timeout/i.test(msg) ? "timeout"
      : /429/.test(msg) ? "rate-limited"
      : /HTTP 5/.test(msg) ? "server-error"
      : /HTTP 4/.test(msg) ? "client-error"
      : /not allowlisted|policy/i.test(msg) ? "policy-denied"
      : /too large/.test(msg) ? "oversize"
      : /content-type|not json|ledger full|chain invalid/i.test(msg) ? "policy-denied" : "network";
    return { at: new Date().toISOString(), source: source, class: cls,
      retryable: Object.prototype.hasOwnProperty.call(RETRY_BACKOFF_MS, cls),
      ms: Math.max(0, Math.round(nowMono() - startedMono)), error: msg };
  }
  /* Runner fetch: runtime origin allowlist re-checked per redirect
     hop, JSON/API only (no HTML execution, no tab-scrape fallback),
     size/timeout decisions recorded for the hashed policy record. */
  function fetchPolicyDetailed(url, fetchFn, signal) {
    var current = url, hops = 0;
    var policy = { allowlist: null, redirects: [], size: null, timeout: null, contentType: null };
    var started = nowMono();
    function step() {
      var decision = allowlistDecision(current);
      policy.allowlist = decision;
      if (!decision.allowed)
        return Promise.reject(Object.assign(
          new Error("origin not allowlisted: " + current), { policyDecisions: policy }));
      current = decision.effectiveUrl;
      var fetchPromise;
      try {
        fetchPromise = fetchFn(current, { headers: { accept: "application/json" },
          referrerPolicy: "no-referrer", redirect: "follow", signal: signal });
      } catch (syncErr) { fetchPromise = Promise.reject(syncErr); }
      return Promise.resolve(fetchPromise)
        .then(function (r) {
          if (r.url && normalizeUrl(r.url) !== current) {
            var finalDecision = allowlistDecision(r.url);
            policy.redirects.push({ from: current, to: normalizeUrl(r.url),
              allowed: finalDecision.allowed, reason: finalDecision.reason,
              effectiveUrl: finalDecision.effectiveUrl,
              matchedPattern: finalDecision.matchedPattern, mode: "follow-final-url" });
            if (!finalDecision.allowed) {
              if (r.body && r.body.cancel) r.body.cancel();
              throw Object.assign(new Error("redirect final origin not allowlisted"),
                { policyDecisions: policy });
            }
            policy.allowlist = finalDecision;
            current = finalDecision.effectiveUrl;
          }
          if (r.status >= 300 && r.status < 400) {
            var loc = r.headers && r.headers.get && r.headers.get("location");
            var rawTarget = null;
            try { rawTarget = loc ? new URL(loc, current).toString() : null; } catch (e) { rawTarget = null; }
            var target = rawTarget ? normalizeUrl(rawTarget) : null;
            var hopDecision = rawTarget ? allowlistDecision(rawTarget)
              : { allowed: false, effectiveUrl: null, matchedPattern: null, reason: "missing-location" };
            policy.redirects.push({ from: current, to: target, hop: hops + 1,
              allowed: hopDecision.allowed && hops < POLICY.maxRedirects,
              reason: hops >= POLICY.maxRedirects ? "redirect-limit" : hopDecision.reason,
              effectiveUrl: hopDecision.effectiveUrl, matchedPattern: hopDecision.matchedPattern });
            if (!loc || hops >= POLICY.maxRedirects || !hopDecision.allowed) {
              if (r.body && r.body.cancel) r.body.cancel();
              throw Object.assign(new Error("redirect limit or policy-denied hop"),
                { policyDecisions: policy });
            }
            hops++; current = target; return step();
          }
          if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { policyDecisions: policy });
          var ctype = r.headers && r.headers.get && r.headers.get("content-type");
          policy.contentType = ctype ? String(ctype).slice(0, 80) : null;
          if (!ctype || !/^application\/(geo\+json|json|[a-z0-9.+-]+\+json)\s*(;|$)/i.test(ctype))
            throw Object.assign(new Error("content-type not json: " + ctype), { policyDecisions: policy });
          var len = r.headers && r.headers.get && Number(r.headers.get("content-length"));
          policy.size = { contentLength: len || null, limit: POLICY.maxBytes,
            decision: len && len > POLICY.maxBytes ? "blocked-oversize" : "within-limit" };
          if (len && len > POLICY.maxBytes)
            throw Object.assign(new Error("response too large"), { policyDecisions: policy });
          var readBody = (r.body && r.body.getReader) ? (function () {
            var reader = r.body.getReader(), chunks = [], total = 0;
            function pump() {
              return reader.read().then(function (part) {
                if (part.done) {
                  var buf = new Uint8Array(total), off = 0;
                  chunks.forEach(function (c) { buf.set(c, off); off += c.length; });
                  return new TextDecoder().decode(buf);
                }
                total += part.value.length;
                if (total > POLICY.maxBytes) {
                  if (reader.cancel) reader.cancel();
                  throw Object.assign(new Error("response too large"), { policyDecisions: policy });
                }
                chunks.push(part.value); return pump();
              });
            }
            return pump();
          })() : r.text();
          return readBody.then(function (text) {
            var bytes = new TextEncoder().encode(text).length;
            policy.size = { bytes: bytes, limit: POLICY.maxBytes,
              decision: bytes > POLICY.maxBytes ? "blocked-oversize" : "within-limit" };
            policy.timeout = { elapsedMs: Math.round(nowMono() - started),
              limitMs: POLICY.timeoutMs, decision: "completed" };
            if (bytes > POLICY.maxBytes)
              throw Object.assign(new Error("response too large"), { policyDecisions: policy });
            var data;
            try { data = JSON.parse(text); }
            catch (e) { throw Object.assign(new Error("response not json"), { policyDecisions: policy }); }
            return { data: data, policyDecisions: policy, effectiveUrl: current };
          });
        });
    }
    return step().catch(function (e) {
      if (e && !e.policyDecisions) {
        policy.timeout = { elapsedMs: Math.round(nowMono() - started),
          limitMs: POLICY.timeoutMs,
          decision: /abort|timeout/i.test(String(e.message || e)) ? "timeout-aborted" : "failed" };
        e.policyDecisions = policy;
      }
      throw e;
    });
  }
  function fetchPolicy(url, fetchFn, signal) {
    return fetchPolicyDetailed(url, fetchFn, signal).then(function (r) { return r.data; });
  }
  /* Autonomous task execution with two-phase persistence: intent is
     persisted before each fetch, commit after capture; a crash replays
     only the missing phase, never double-runs a committed intent. */
  function runTask(state, fetchFn, opts) {
    opts = opts || {};
    var nowIso = opts.nowIso || new Date().toISOString();
    var persistRaw = typeof opts.persist === "function" ? opts.persist : function () {};
    var persist = function (st) {
      try { return persistRaw(st); } catch (e) { return false; } };
    var instanceId = opts.instanceId || (state.lease && state.lease.leaseOwnerInstanceId) || null;
    var swStatus = opts.swStatus || "unknown";
    if (state.refused || !state.enabled)
      return Promise.resolve({ ok: false, reason: state.refused ? "state refused" : "owner-disabled", added: 0 });
    if (!chainValid(state.ledger))
      return Promise.resolve({ ok: false, reason: "ledger chain invalid; browsing refused", added: 0 });
    if (state.pendingIntent && state.pendingIntent.phase !== "intent")
      return Promise.resolve({ ok: false, reason: "pending phase not replayable", added: 0 });
    var task = (state.task && state.task.status === "running") ? state.task
      : createTask(state, nowIso);
    if (Number.isFinite(opts.taskBudgetMinutes) && opts.taskBudgetMinutes > 0)
      task.stopRules.budgetMinutes = Math.min(task.stopRules.budgetMinutes, opts.taskBudgetMinutes);
    if (state.task && state.task !== task) {
      state.emptySources = state.emptySources || {};
      Object.keys(state.task.triedSources || {}).forEach(function (id) {
        var d = (SOURCES.filter(function (x) { return x.id === id; })[0] || {}).domain;
        if (!state.task.domainsHit[d]) state.emptySources[id] = Date.now();
        else delete state.emptySources[id];
      });
    }
    if (state.task && state.task !== task && (state.task.retryQueue || []).length) {
      /* Retry queue carries over, but attempts belong to the prior
         taskId and must never enter this task's prediction/resolution. */
      task.retryQueue = state.task.retryQueue.slice();
      task.inheritedAttempts = Object.assign({}, state.task.sourceAttempts);
    }
    var runStartedMono = nowMono();
    state.task = task;
    ["triedSources","domainsHit","domainQuota","domainTried","sourceAttempts",
     "failureBuckets","sourceHits"].forEach(function (k) { task[k] = task[k] || {}; });
    ["retryQueue","recentOutcomes","debugSnapshots","committedIntents"]
      .forEach(function (k) { task[k] = task[k] || []; });
    /* Prediction eligibility is decided BEFORE crash-recovery refunds
       can zero the attempt counters of an already-attempted task. */
    var attemptedBeforePrediction = !predictionEntryFor(state, task.taskId) &&
      (!!(state.pendingIntent && state.pendingIntent.taskId === task.taskId) ||
       (task.actionsRun || 0) > 0 || (task.newEvidence || 0) > 0 ||
       (task.committedIntents || []).length > 0 ||
       Object.keys(task.sourceAttempts || {}).some(function (k) {
         return (task.sourceAttempts[k] || 0) > 0; }) ||
       state.ledger.some(function (e) { return e.taskId === task.taskId &&
         (e.kind === "evidence" || e.kind === "task-attempt" ||
          e.kind === "task-summary"); }));
    /* Crash recovery: replay an uncommitted intent deterministically. */
    if (state.pendingIntent && state.pendingIntent.phase === "intent") {
      var intent = state.pendingIntent;
      if (task.committedIntents.indexOf(intent.idempotencyKey) >= 0) {
        state.pendingIntent = null; /* commit already landed; clear only */
      } else if (intent.taskId === task.taskId && intent.source) {
        if (!intent.retry) {
          delete task.triedSources[intent.source]; /* replay missing phase */
          var isrc = SOURCES.filter(function (x) { return x.id === intent.source; })[0];
          if (isrc && task.domainTried[isrc.domain] > 0) task.domainTried[isrc.domain]--;
          if (task.sourceAttempts[intent.source] > 0) task.sourceAttempts[intent.source]--;
          task.actionsRun = Math.max(0, task.actionsRun - 3);
        } else {
          /* Retry crash: backoff re-applies, quota/attempts not refunded. */
          task.retryQueue.push({ source: intent.source,
            attempt: task.sourceAttempts[intent.source] || 1,
            failureClass: intent.failureClass || "network",
            notBeforeMs: Date.now() + (RETRY_BACKOFF_MS[intent.failureClass] || 10000) });
        }
        state.pendingIntent = null;
      } else {
        state.pendingIntent = null; /* orphan intent cleared, ledger preserved */
        persist(state);
      }
      persist(state);
    }
    /* Probabilistic intent: record success_prob + hit probs in the
       hashed ledger BEFORE this task attempt fetches anything. A
       resumed legacy task that already attempted without a prediction
       is never backdated — its outcome stays unresolved. */
    var existingPrediction = predictionEntryFor(state, task.taskId);
    if (existingPrediction) task.prediction = existingPrediction.probabilisticPrediction;
    else if (!attemptedBeforePrediction) {
      task.successCriteria = { minNewEvidence: 5, minDomains: 2 };
      var ledgerBeforePred = state.ledger.length;
      var predRes = recordPrediction(state, task,
        { nowIso: nowIso, leaseOwnerInstanceId: instanceId, swStatus: swStatus });
      if (!predRes.ok)
        return Promise.resolve({ ok: false, reason: predRes.error, added: 0, task: task });
      if (persist(state) === false) {
        state.ledger.length = ledgerBeforePred; task.prediction = null;
        return Promise.resolve({ ok: false,
          reason: "prediction persistence failed; browsing refused", added: 0, task: task });
      }
    }
    function persistChecked() {
      if (persist(state) === false) throw new Error("intent persistence failed; fetch refused");
    }
    function round() {
      if (state.refused || !state.enabled)
        return Promise.resolve({ ok: false, reason: "disabled mid-run", added: task.newEvidence, task: task });
      if (opts.modeFn && ["native","assisted","hybrid","autonomous"].indexOf(opts.modeFn()) < 0)
        return Promise.resolve({ ok: false, reason: "mode denied mid-run", added: task.newEvidence, task: task });
      if (state.day && (opts.budgetCharged
          ? state.usedMinutes > state.dailyMinutes
          : state.usedMinutes >= state.dailyMinutes))
        return Promise.resolve({ ok: false, reason: "daily budget exhausted", added: task.newEvidence, task: task });
      if ((nowMono() - runStartedMono) / 60000 > task.stopRules.budgetMinutes &&
          task.actionsRun > 0)
        return Promise.resolve({ ok: false, reason: "task budget exhausted", added: task.newEvidence, task: task });
      if (opts.leaseCheck && !opts.leaseCheck())
        return Promise.resolve({ ok: false, reason: "lease lost", added: task.newEvidence, task: task });
      var plan = planNext(state, task, Date.now());
      task.debugSnapshots.push({ round: task.debugSnapshots.length,
        coverage: coverage(state), tried: Object.keys(task.triedSources).sort(),
        failureBuckets: Object.assign({}, task.failureBuckets),
        plan: { action: plan.action, source: plan.source || null,
          reason: plan.reason || null, retry: !!plan.retry } });
      task.debugSnapshots = task.debugSnapshots.slice(-24);
      if (plan.action === "Stop" && plan.reason === "retry backoff pending") {
        persist(state); /* task stays running; retries resume later */
        return Promise.resolve({ ok: true, pending: true, task: task, added: task.newEvidence });
      }
      if (plan.action === "Stop") {
        task.status = plan.reason === "success criteria met" ? "succeeded" : "stopped";
        task.stopReason = plan.reason;
        var ledgerBeforeFin = state.ledger.length;
        var finRes = finalizeTask(state, task, { nowIso: new Date().toISOString(),
          leaseOwnerInstanceId: instanceId, swStatus: swStatus });
        if (!finRes.ok) return Promise.resolve({ ok: false, reason: finRes.error,
          added: task.newEvidence, task: task });
        if (persist(state) === false) {
          state.ledger.length = ledgerBeforeFin; task.finalized = false; task.status = "running";
          return Promise.resolve({ ok: false, reason: "finalize persistence failed",
            added: task.newEvidence, task: task });
        }
        return Promise.resolve({ ok: true, task: task, added: task.newEvidence });
      }
      var src = SOURCES.filter(function (x) { return x.id === plan.source; })[0];
      if (plan.retry)
        task.retryQueue = task.retryQueue.filter(function (r) { return r.source !== src.id; });
      else {
        task.triedSources[src.id] = 1;
        task.domainTried[src.domain] = (task.domainTried[src.domain] || 0) + 1;
      }
      if (task.actionsRun + 3 > task.stopRules.maxActions) {
        task.status = "stopped"; task.stopReason = "max actions";
        var ledgerBeforeMax = state.ledger.length;
        var fin2 = finalizeTask(state, task, { leaseOwnerInstanceId: instanceId, swStatus: swStatus });
        if (!fin2.ok || persist(state) === false) {
          state.ledger.length = ledgerBeforeMax; task.finalized = false; task.status = "running";
          return Promise.resolve({ ok: false, reason: "finalize persistence failed",
            added: task.newEvidence, task: task });
        }
        return Promise.resolve({ ok: true, task: task, added: task.newEvidence });
      }
      task.sourceAttempts[src.id] = (task.sourceAttempts[src.id] || 0) + 1;
      task.actionsRun += 3; /* Search + Open + Extract */
      var intentKey = sha256(task.taskId + "|" + src.id + "|" + task.sourceAttempts[src.id]);
      state.pendingIntent = { phase: "intent", seq: state.ledger.length,
        action: "Search", source: src.id, taskId: task.taskId,
        idempotencyKey: intentKey, retry: !!plan.retry,
        failureClass: plan.failureClass || null,
        leaseOwnerInstanceId: instanceId,
        startedAt: new Date().toISOString() };
      var ledgerBeforeAttempt = state.ledger.length;
      var attemptKey = sha256("attempt|" + intentKey);
      if (!state.ledger.some(function (e) { return e.idempotencyKey === attemptKey; })) {
        var predEntryNow = predictionEntryFor(state, task.taskId);
        appendEntry(state, { kind: "task-attempt",
          at: new Date().toISOString(), action: "Search", taskId: task.taskId,
          idempotencyKey: attemptKey, source: src.id, domain: src.domain,
          extractor: src.extractor, extractorVersion: "0",
          title: "Task attempt " + task.taskId + " " + src.id +
            " #" + task.sourceAttempts[src.id],
          url: "apexvoidx://task/" + task.taskId + "/attempt/" + src.id +
            "/" + task.sourceAttempts[src.id],
          effectiveUrl: src.url, extractorCompleteness: null,
          extractorOutputHash: null,
          policyDecisions: { recorded: "attempt-intent",
            allowlist: allowlistDecision(src.url) },
          leaseOwnerInstanceId: instanceId, swStatus: swStatus,
          budgetDebitMinutes: 0, successEval: "pending",
          probabilisticAttempt: { source: src.id, domain: src.domain,
            attempt: task.sourceAttempts[src.id],
            predictionSeq: predEntryNow ? predEntryNow.seq : null },
          provenance: "native-browsing:" + VERSION });
      }
      try { persistChecked(); } catch (e) {
        state.ledger.length = ledgerBeforeAttempt;
        state.pendingIntent = null;
        if (plan.retry) task.retryQueue.push({ source: src.id, attempt: plan.attempt || 1,
          failureClass: plan.failureClass || "network", notBeforeMs: Date.now() });
        if (!plan.retry) { delete task.triedSources[src.id];
          if (task.domainTried[src.domain] > 0) task.domainTried[src.domain]--; }
        if (task.sourceAttempts[src.id] > 0) task.sourceAttempts[src.id]--;
        task.actionsRun = Math.max(0, task.actionsRun - 3);
        return Promise.resolve({ ok: false, reason: e.message, added: task.newEvidence, task: task }); }
      var started = nowMono();
      var controller = (typeof AbortController !== "undefined") ? new AbortController() : null;
      if (opts.abortRef) opts.abortRef.current = controller;
      var timer = setTimeout(function () { if (controller) controller.abort(); }, POLICY.timeoutMs);
      var fetchPromise = fetchPolicyDetailed(src.url, fetchFn, controller ? controller.signal : undefined);
      var timeoutPromise = new Promise(function (_, reject) {
        setTimeout(function () { reject(new Error("timeout")); }, POLICY.timeoutMs + 1000);
      });
      return Promise.race([fetchPromise, timeoutPromise])
        .then(function (fetched) {
          clearTimeout(timer);
          if (state.refused || !state.enabled ||
              (opts.modeFn && ["native","assisted","hybrid","autonomous"].indexOf(opts.modeFn()) < 0) ||
              (opts.leaseCheck && !opts.leaseCheck())) {
            state.pendingIntent = null; persist(state);
            return { ok: false, reason: "gate closed during fetch; evidence not captured",
              added: task.newEvidence, task: task };
          }
          var ledgerBefore = state.ledger.length;
          var taskBefore = JSON.parse(JSON.stringify(task));
          var intentBefore = state.pendingIntent;
          var items = extract(src.id, src.domain, fetched.data);
          var res = captureInternal(state, items, new Date().toISOString(),
            { action: "Extract", taskId: task.taskId, budgetDebitMinutes: 0,
              successEval: "pending", effectiveUrl: fetched.effectiveUrl,
              policyDecisions: fetched.policyDecisions,
              leaseOwnerInstanceId: instanceId, swStatus: swStatus });
          if (!res.ok) throw new Error(res.error);
          task.committedIntents.push(intentKey);
          state.pendingIntent = null; /* phase 2: commit */
          task.recentOutcomes.push("success");
          task.recentOutcomes = task.recentOutcomes.slice(-20);
          if (res.added > 0) {
            task.newEvidence += res.added; task.domainsHit[src.domain] = 1;
            task.sourceHits[src.id] = 1; task.emptyRounds = 0;
          } else task.emptyRounds++;
          if (persist(state) === false) {
            state.ledger.length = ledgerBefore;
            Object.keys(task).forEach(function (k) { delete task[k]; });
            Object.assign(task, taskBefore);
            state.pendingIntent = intentBefore;
            return { ok: false, reason: "commit persistence failed; rolled back",
              added: task.newEvidence, task: task };
          }
          /* LinkFollow candidates recorded in debug snapshot only;
             evidence URLs are not fetched (no arbitrary navigation). */
          task.debugSnapshots.push({ linkFollowCandidates: items
            .filter(function (it) { return originAllowed(it.url); })
            .slice(0, POLICY.maxLinkFollows).map(function (it) { return it.url; }) });
          persist(state);
          return round();
        })
        .catch(function (e) {
          clearTimeout(timer);
          var taskBeforeFail = JSON.parse(JSON.stringify(task));
          var failuresBefore = state.failures.slice();
          var intentBeforeFail = state.pendingIntent;
          var failure = structuredFailure(src.id, e, started);
          failure.policyDecisions = boundedPolicy(e && e.policyDecisions);
          state.failures.push(failure);
          state.failures = state.failures.slice(-100);
          task.failureBuckets[failure.class] = (task.failureBuckets[failure.class] || 0) + 1;
          task.recentOutcomes.push("failure");
          task.recentOutcomes = task.recentOutcomes.slice(-20);
          task.committedIntents.push(intentKey);
          state.pendingIntent = null;
          if (failure.retryable &&
              (task.sourceAttempts[src.id] || 0) <= POLICY.maxRetriesPerSource) {
            var backoff = RETRY_BACKOFF_MS[failure.class] *
              Math.pow(2, (task.sourceAttempts[src.id] || 1) - 1);
            task.retryQueue.push({ source: src.id, attempt: task.sourceAttempts[src.id],
              failureClass: failure.class, notBeforeMs: Date.now() + backoff });
          }
          if (!failure.retryable ||
              (task.sourceAttempts[src.id] || 0) > POLICY.maxRetriesPerSource)
            task.emptyRounds++;
          if (persist(state) === false) {
            state.failures = failuresBefore;
            Object.keys(task).forEach(function (k) { delete task[k]; });
            Object.assign(task, taskBeforeFail);
            state.pendingIntent = intentBeforeFail;
            return { ok: false, reason: "failure-commit persistence failed; rolled back",
              added: task.newEvidence, task: task };
          }
          return round();
        });
    }
    return Promise.resolve().then(round);
  }
  var api = { VERSION: VERSION, STATE_SCHEMA_VERSION: STATE_SCHEMA_VERSION,
    CANONICAL_CODEC_VERSION: CANONICAL_CODEC_VERSION,
    canonicalRulesHash: canonicalRulesHash, SOURCES: SOURCES, POLICY: POLICY,
    EXTRACTORS: EXTRACTORS, ACTION_GRAPH: ACTION_GRAPH, createState: createState,
    migrateState: migrateState, validateConfig: validateConfig,
    chainValid: chainValid,
    /* Exported capture is adhoc-only: caller-supplied taskId/policy/
       effectiveUrl are ignored, so it can never fabricate qualifying
       task evidence. The fetch-bound internal path is closure-private. */
    capture: function (state, items, nowIso) {
      return captureInternal(state, items, nowIso,
        { taskId: "adhoc", policyDecisions: { recorded: "adhoc-capture" } });
    },
    finalizeTask: finalizeTask,
    persistVerifiedState: persistVerifiedState,
    persistVerifiedLeaseHeartbeat: persistVerifiedLeaseHeartbeat,
    coverage: coverage, orderedSources: orderedSources, extract: extract,
    canBrowse: canBrowse, canonical: canonical, sha256: sha256,
    normalizeUrl: normalizeUrl, originAllowed: originAllowed,
    allowlistDecision: allowlistDecision, acquireLease: acquireLease,
    heartbeatLease: heartbeatLease, leaseStale: leaseStale, canTakeOver: canTakeOver,
    releaseLease: releaseLease, createTask: createTask, planNext: planNext,
    failureThrottled: failureThrottled, fetchPolicy: fetchPolicy,
    fetchPolicyDetailed: fetchPolicyDetailed,
    structuredFailure: structuredFailure, runTask: runTask, nowMono: nowMono,
    PROB_MODEL: PROB_MODEL, predictOutcomes: predictOutcomes,
    recordPrediction: recordPrediction, resolvePrediction: resolvePrediction,
    calibrationSummary: calibrationSummary, predictionEntryFor: predictionEntryFor,
    deriveTaskLedger: deriveTaskLedger,
    effects: { score: "none", confidence: "none", publication: "none", promotion: "none" } };
  root.ApexNativeBrowsing = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  /* Browser panel: ApexVoidX browses itself in Chrome/Edge. */
  if (typeof document === "undefined") return;
  var KEY = "apexvoidx-native-browsing-v2" /* key retained; state migrates to schema 4 */, LEASE_KEY = KEY + "-lease";
  var tabId = (function () {
    try {
      var existing = sessionStorage.getItem("apexvoidx-nb-tab");
      if (existing) return existing;
      var fresh = "tab-" + Math.random().toString(36).slice(2, 10);
      sessionStorage.setItem("apexvoidx-nb-tab", fresh); return fresh;
    } catch (e) { return "tab-" + Math.random().toString(36).slice(2, 10); }
  })();
  var instanceId = tabId + "-" + Date.now().toString(36);
  function load() {
    try {
      var rawText = localStorage.getItem(KEY);
      var raw = rawText ? JSON.parse(rawText) : null;
      if (raw) {
        var mig = migrateState(raw);
        if (mig.ok && !validateConfig(mig.state.dailyMinutes, mig.state.intervalMinutes) &&
            Number.isFinite(mig.state.usedMinutes) && mig.state.usedMinutes >= 0 &&
            mig.state.usedMinutes <= 1440) return mig.state;
        var refused = createState();
        refused.refused = true;
        refused.status = "state refused fail-closed: " + (mig.error || "invalid config");
        return refused; /* never overwrite a refused state */
      }
    } catch (e) {
      var corrupt = createState();
      corrupt.refused = true;
      corrupt.status = "stored state corrupt; refused fail-closed, original preserved";
      return corrupt;
    }
    return createState();
  }
  function syncControls() {
    var autoEl = document.getElementById("nb-auto-initiate");
    if (autoEl) autoEl.checked = state.autoInitiate === true;
    var minsEl = document.getElementById("nb-minutes");
    if (minsEl && document.activeElement !== minsEl) minsEl.value = state.dailyMinutes;
    var intEl = document.getElementById("nb-interval");
    if (intEl && document.activeElement !== intEl) intEl.value = state.intervalMinutes;
  }
  function reloadState() {
    var fresh = load();
    if (fresh.refused) { state = fresh; syncControls(); return; }
    if (fresh.ledger.length >= state.ledger.length) {
      var wasRunning = state.running; state = fresh; state.running = wasRunning;
    }
    syncControls(); /* never let a stale checkbox resurrect auto-initiate */
  }
  var state = load(), timer = null, inFlight = false, pendingEstablish = null;
  function assertWriterMutationAllowed() {
    if (!root || !root.document) return true;
    var election = root.ApexVoidXWriterElectionInstance;
    if (!election || typeof election.assertCanMutate !== "function")
      throw new Error("Design A writer election is unavailable; Native Browsing mutations are disabled.");
    election.assertCanMutate();
    return true;
  }
  function hasWriterAuthority() {
    try { assertWriterMutationAllowed(); return true; }
    catch (error) { return false; }
  }
  var channel = (typeof BroadcastChannel !== "undefined")
    ? new BroadcastChannel("apexvoidx-native-browsing") : null;
  if (channel) channel.onmessage = function (e) {
    if (e.data && e.data.type === "apexvoidx-native-browsing-stop" && e.data.tabId !== tabId) {
      /* BroadcastChannel messages are notifications, not authority. A
         reader can construct this channel and send arbitrary payloads, so
         accept a stop only after the shared writer-owned state says disabled. */
      var latest = load();
      if (latest.refused || latest.enabled !== false) {
        if (!latest.refused) { state = latest; syncControls(); }
        render("unverified cross-tab stop notification ignored; saved owner state remains authoritative");
        return;
      }
      pendingEstablish = null; /* verified owner stop cancels queued establish */
      state = latest;
      var autoElX = document.getElementById("nb-auto-initiate");
      if (autoElX) autoElX.checked = false;
      stop("disabled in another tab; auto-initiate off", false, false, true);
    } else if (!inFlight) { reloadState(); render(); }
  };
  function save() { if (state.refused) return false;
    try {
      assertWriterMutationAllowed();
      var stored = JSON.parse(localStorage.getItem(KEY) || "null");
      if (stored && stored.enabled === false && state.enabled && !state.justEnabled) {
        state.enabled = false; return false;
      }
      if (stored && Array.isArray(stored.ledger) &&
          stored.ledger.length > state.ledger.length && !inFlight) {
        if (!state.enabled) {
          state.ledger = stored.ledger; state.task = stored.task;
          state.usedMinutes = stored.usedMinutes; state.day = stored.day;
        } else { reloadState(); return false; }
      }
      state.justEnabled = false;
      return persistVerifiedState(localStorage, KEY, state).ok;
    } catch (e) { return false; } }
  function swStatus() { return ("serviceWorker" in navigator)
    ? (navigator.serviceWorker.controller ? "active" : "registered-or-none") : "unsupported"; }
  function mode() { var el = document.getElementById("ur-mode"); return el ? el.value : "unknown-mode-element-missing"; }
  function syncSessionToggle() {
    var toggle = document.getElementById("nb-session-toggle");
    if (!toggle) return;
    var active = state.enabled === true;
    var label = active ? "End Session" : "Establish Browsing Session";
    var labelEl = document.getElementById("nb-session-label");
    if (labelEl) labelEl.textContent = label;
    if (toggle.removeAttribute) toggle.removeAttribute("aria-pressed");
    toggle.setAttribute("aria-busy", pendingEstablish ? "true" : "false");
    toggle.setAttribute("aria-label", "ApexVoidX " + label +
      (pendingEstablish ? " (queued until current run settles; press again to cancel)" : ""));
    if (toggle.classList) toggle.classList.toggle("is-active", active);
  }
  function render(msg) {
    syncSessionToggle();
    var el = document.getElementById("nb-panel"); if (!el) return;
    el.textContent = "Autonomous Native Browsing " + VERSION + " — ApexVoidX itself browses; no agent feeds it. " +
      (state.running ? "BROWSING" : "stopped") + " · owner-enabled: " + state.enabled +
      " · auto-initiate on load: " + !!state.autoInitiate +
      (state.lastSessionInitiatedBy ? " · session initiated by " + state.lastSessionInitiatedBy : "") +
      " · daily budget " + state.dailyMinutes + " min, used " + Math.round(state.usedMinutes) +
      " min today · ledger " + state.ledger.length + " entries, SHA-256 chain " +
      (chainValid(state.ledger) ? "valid" : "INVALID") + " · coverage " +
      JSON.stringify(coverage(state)) + " · failures " + state.failures.length +
      (state.task ? " · task " + state.task.status + " (" + state.task.newEvidence + " new)" : "") +
      (function () { var cal = calibrationSummary(state.ledger);
        var lastPred = state.ledger.filter(function (e) {
          return e.kind === "task-prediction"; }).slice(-1)[0];
        return (lastPred ? " · last success_prob " +
            lastPred.probabilisticPrediction.successProb : "") +
          " · internal task Brier " +
          (cal.success.brier == null ? "n/a (no resolved tasks yet)" :
            cal.success.brier + " / log loss " + cal.success.logLoss +
            " over " + cal.resolvedTasks + " resolved task(s)") +
          " (cohort Brier separate)"; })() +
      (msg ? " · " + msg : "") +
      " · Runs while this app is open in Chrome/Edge; closed-browser background sync is best-effort, not guaranteed. Recorded only — nothing publishes, grades or promotes.";
  }
  function claimLease() {
    try {
      assertWriterMutationAllowed();
      var cur = JSON.parse(localStorage.getItem(LEASE_KEY) || "null");
      var now = Date.now();
      var probe = { lease: cur, pendingIntent: state.pendingIntent };
      if (!cur || cur.leaseOwnerInstanceId === instanceId || canTakeOver(probe, instanceId, now).ok) {
        var leaseRaw = JSON.stringify({ tabId: tabId,
          leaseOwnerInstanceId: instanceId, heartbeatAt: now,
          expiresAt: now + POLICY.leaseTtlMs });
        localStorage.setItem(LEASE_KEY, leaseRaw);
        var leaseReadBack = localStorage.getItem(LEASE_KEY);
        if (leaseReadBack !== leaseRaw) return false;
        var verify = JSON.parse(leaseReadBack);
        if (!verify || verify.tabId !== tabId ||
            verify.leaseOwnerInstanceId !== instanceId ||
            verify.heartbeatAt !== now ||
            verify.expiresAt !== now + POLICY.leaseTtlMs) return false;
        state.lease = { tabId: tabId, leaseOwnerInstanceId: instanceId,
          heartbeatAt: now, expiresAt: now + POLICY.leaseTtlMs };
        return true;
      }
      return false;
    } catch (e) { return false; /* storage unavailable: fail closed */ }
  }
  var heartbeatTimer = null, leaseHeartbeatFailureMessage = null;
  var abortCurrent = null;
  function pauseBrowsingFailClosed(message) {
    state.enabled = false; state.autoInitiate = false; state.running = false;
    if (timer) { clearInterval(timer); timer = null; }
    if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
    if (abortCurrent) {
      var abort = abortCurrent; abortCurrent = null;
      try { abort(); } catch (_) {}
    }
    render(message);
  }
  function heartbeatTick() {
    if (!hasWriterAuthority()) {
      leaseHeartbeatFailureMessage = "Native Browsing paused fail-closed: this tab no longer holds the elected Design A writer authority.";
      pauseBrowsingFailClosed(leaseHeartbeatFailureMessage);
      return false;
    }
    var result = persistVerifiedLeaseHeartbeat(localStorage, LEASE_KEY,
      instanceId, Date.now(), POLICY.leaseTtlMs);
    if (!result.ok) {
      leaseHeartbeatFailureMessage = "Native Browsing paused fail-closed: lease heartbeat was not verified (" +
        result.reason + ").";
      pauseBrowsingFailClosed(leaseHeartbeatFailureMessage);
      return false;
    }
    var local = heartbeatLease(state, tabId, result.lease.heartbeatAt);
    if (!local.ok) {
      leaseHeartbeatFailureMessage = "Native Browsing paused fail-closed: local lease state could not be verified (" +
        local.reason + ").";
      pauseBrowsingFailClosed(leaseHeartbeatFailureMessage);
      return false;
    }
    state.lease = { tabId:tabId, leaseOwnerInstanceId:instanceId,
      heartbeatAt:result.lease.heartbeatAt, expiresAt:result.lease.expiresAt };
    return true;
  }
  function startHeartbeat() {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(function () { heartbeatTick(); },
      POLICY.leaseHeartbeatMs);
    return true;
  }
  function settlePendingEstablish() {
    if (!pendingEstablish || inFlight) return;
    var pending = pendingEstablish; pendingEstablish = null;
    if (!state.enabled) start(pending.initiatedBy, pending.autoInitiateOverride);
    else syncSessionToggle();
  }
  function runOnce() {
    if (!hasWriterAuthority()) {
      render("Native Browsing refused: this tab is read-only; only the elected Design A writer may run a task.");
      return Promise.resolve({ ok:false, reason:"writer-authority-required" });
    }
    if (inFlight) return Promise.resolve({ ok: false, reason: "already browsing" });
    reloadState();
    if (navigator.locks && navigator.locks.request) {
      return navigator.locks.request("apexvoidx-native-browsing",
        { ifAvailable: true }, function (lock) {
          if (!lock) { render("another tab is browsing (web lock); this tab observes"); return { ok: false, reason: "web-lock" }; }
          reloadState(); /* reload AFTER lock acquisition */
          if (!state.enabled) { render("disabled in another tab"); return { ok: false, reason: "disabled" }; }
          return runOnceLocked();
        });
    }
    return runOnceLocked();
  }
  function runOnceLocked() {
    if (inFlight) return Promise.resolve({ ok: false, reason: "already browsing" });
    var today = new Date().toLocaleDateString("en-CA");
    if (state.day !== today) { state.day = today; state.usedMinutes = 0; }
    var gate = canBrowse(state, mode(), today);
    if (!gate.ok) { stop(gate.reason, true); return Promise.resolve(gate); }
    if (!claimLease()) { render("another tab holds the browsing lease; this tab observes only"); return Promise.resolve({ ok: false, reason: "lease" }); }
    inFlight = true;
    startHeartbeat();
    var runStarted = nowMono();
    if (state.usedMinutes >= state.dailyMinutes) { inFlight = false;
      stop("daily budget reached", true); settlePendingEstablish();
      return Promise.resolve({ ok: false, reason: "daily budget" }); }
    var charged = Math.min(state.intervalMinutes,
      Math.max(0, state.dailyMinutes - state.usedMinutes));
    state.usedMinutes += charged;
    if (!save()) {
      inFlight = false;
      releaseRunLease();
      pauseBrowsingFailClosed("Native Browsing paused fail-closed: task budget state could not be persisted and read back; no source request was started.");
      return Promise.resolve({ ok:false, reason:"state persistence could not be verified" });
    }
    if (channel) channel.postMessage({ type: "browsing", tabId: tabId });
    return runTask(state, function (u, o) { return fetch(u, o); },
        { persist: save, instanceId: instanceId, swStatus: swStatus(),
          modeFn: mode, budgetCharged: true, taskBudgetMinutes: charged, abortRef: { set current(c) { abortCurrent = c ? function () { c.abort(); } : null; } },
          leaseCheck: function () {
            try { var cur = JSON.parse(localStorage.getItem(LEASE_KEY) || "null");
              return !!cur && cur.leaseOwnerInstanceId === instanceId && cur.expiresAt > Date.now();
            } catch (e) { return false; }
          } })
      .then(function (res) {
        inFlight = false;
        state.lastRunAt = new Date().toISOString();
        var finalStateSaved = save();
        try { window.dispatchEvent(new CustomEvent(
          "apexvoidx-native-browsing-finalized",
          { detail: { taskStatus: res.task ? res.task.status : null,
              ledgerLength: state.ledger.length } })); } catch (e) {}
        render(res.task ? ("task " + res.task.status + ": " + res.added + " new evidence, " +
          res.task.actionsRun + " actions, stop: " + (res.task.stopReason || ""))
          : ("browsing refused: " + (res.reason || "unknown")));
        var elapsedMin = Math.max(1, Math.ceil((nowMono() - runStarted) / 60000));
        state.usedMinutes = Math.max(0, state.usedMinutes - charged +
          Math.min(charged, elapsedMin));
        var budgetStateSaved = save();
        releaseRunLease();
        if (!finalStateSaved || !budgetStateSaved) {
          pauseBrowsingFailClosed("Native Browsing paused fail-closed: completed task state could not be persisted and read back; no further task will start.");
        } else if (state.usedMinutes >= state.dailyMinutes) stop("daily budget reached", true);
        settlePendingEstablish();
        return res;
      })
      .catch(function (e) {
        inFlight = false;
        state.usedMinutes = Math.max(0, state.usedMinutes - charged);
        releaseRunLease();
        state.failures.push(structuredFailure("runner", e, Date.now()));
        var failureSaved = save();
        var failureMessage = leaseHeartbeatFailureMessage ||
          ("runner failure recorded: " + String(e.message || e).slice(0, 120));
        if (!failureSaved) failureMessage += "; failure state could not be verified in storage";
        leaseHeartbeatFailureMessage = null;
        render(failureMessage);
        settlePendingEstablish();
        return { ok: false, reason: String(e.message || e) };
      });
  }
  function start(initiatedBy, autoInitiateOverride) {
    if (!hasWriterAuthority()) {
      render("Native Browsing start refused: this tab is read-only; only the elected Design A writer may establish a session.");
      return false;
    }
    initiatedBy = initiatedBy || "Owner button — ApexVoidX established session";
    if (inFlight) {
      if (!state.enabled) {
        pendingEstablish = { initiatedBy: initiatedBy,
          autoInitiateOverride: autoInitiateOverride };
        render("establish queued until current run settles; ApexVoidX will establish the session itself");
      } else render("browsing already in flight; config unchanged");
      return;
    }
    reloadState();
    if (state.refused) { render(state.status); return; }
    var minsEl = document.getElementById("nb-minutes"), intEl = document.getElementById("nb-interval");
    var mins = minsEl ? Number(minsEl.value) : 60, interval = intEl ? Number(intEl.value) : 5;
    var err = validateConfig(mins, interval); if (err) { render(err); return; }
    if (["native", "assisted", "hybrid", "autonomous"].indexOf(mode()) < 0) {
      render("Private Offline: browsing denied, not enabled"); return;
    }
    state.dailyMinutes = mins; state.intervalMinutes = interval;
    var autoEl = document.getElementById("nb-auto-initiate");
    if (typeof autoInitiateOverride === "boolean") state.autoInitiate = autoInitiateOverride;
    else if (autoEl) state.autoInitiate = autoEl.checked === true;
    if (autoEl) autoEl.checked = state.autoInitiate === true;
    state.enabled = true; state.running = true; state.justEnabled = true;
    state.lastSessionInitiatedBy = initiatedBy;
    state.lastSessionInitiatedAt = new Date().toISOString();
    if (!save()) { state.enabled = false; state.running = false;
      render("state persistence failed; browsing not started"); return; }
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("../sw.js").then(function (reg) {
      if (reg.periodicSync) reg.periodicSync.register("apexvoidx-native-browsing",
        { minInterval: interval * 60000 }).catch(function () {});
    }).catch(function () {});
    render(initiatedBy.indexOf("ApexVoidX (auto-initiate") === 0
      ? "ApexVoidX initiated this browsing session itself on load (owner auto-initiate setting); no agent initiated it"
      : "owner button instructed ApexVoidX; ApexVoidX established the browsing session itself");
    runOnce();
    if (timer) clearInterval(timer);
    timer = setInterval(runOnce, interval * 60000);
  }
  function releaseRunLease() {
    if (heartbeatTimer) clearInterval(heartbeatTimer); heartbeatTimer = null;
    try {
      assertWriterMutationAllowed();
      var cur = JSON.parse(localStorage.getItem(LEASE_KEY) || "null");
      if (cur && cur.leaseOwnerInstanceId === instanceId) localStorage.removeItem(LEASE_KEY);
    } catch (e) {}
  }
  function stop(reason, keepEnabled, broadcast, localOnly) {
    if (localOnly !== true && !hasWriterAuthority()) {
      render("Native Browsing stop refused: this tab is read-only; the elected Design A writer owns the session.");
      return false;
    }
    state.running = false;
    if (!keepEnabled) {
      state.enabled = false; state.autoInitiate = false;
      var autoElStop = document.getElementById("nb-auto-initiate");
      if (autoElStop) autoElStop.checked = false;
    }
    if (abortCurrent) abortCurrent();
    if (channel && broadcast && !keepEnabled && localOnly !== true)
      channel.postMessage({ type: "apexvoidx-native-browsing-stop", tabId: tabId });
    if (heartbeatTimer) clearInterval(heartbeatTimer); heartbeatTimer = null;
    if (!keepEnabled && timer) { clearInterval(timer); timer = null; }
    if (localOnly !== true) {
      try {
        var cur = JSON.parse(localStorage.getItem(LEASE_KEY) || "null");
        if (cur && cur.leaseOwnerInstanceId === instanceId) localStorage.removeItem(LEASE_KEY);
      } catch (e) {}
      save();
    }
    render(reason || "stopped by owner");
    return true;
  }
  document.addEventListener("DOMContentLoaded", function () {
    var minsEl0 = document.getElementById("nb-minutes"), intEl0 = document.getElementById("nb-interval");
    if (minsEl0) minsEl0.value = state.dailyMinutes;
    if (intEl0) intEl0.value = state.intervalMinutes;
    var autoEl0 = document.getElementById("nb-auto-initiate");
    if (autoEl0) autoEl0.checked = state.autoInitiate === true;
    render();
    /* ApexVoidX initiates itself on load when the owner setting is on:
       no AgentTJ, no agent click. Budget/mode/policy gates in start()
       and runOnce() still apply; Private Offline denies. */
    if (state.autoInitiate && !state.refused)
      start("ApexVoidX (auto-initiate owner setting)");
    else if (state.enabled && !state.refused &&
        (!state.lastRunAt || Date.now() - Date.parse(state.lastRunAt) >= state.intervalMinutes * 60000))
      start("ApexVoidX (resuming owner-enabled session)");
    else if (state.enabled && !state.refused && hasWriterAuthority()) {
      state.running = true;
      timer = setInterval(runOnce, state.intervalMinutes * 60000);
      render("owner-enabled; next session at interval");
    } else if (state.enabled && !state.refused) {
      state.running = false;
      render("owner-enabled session visible in this read-only tab; waiting for the elected writer");
    }
    var sessionToggle = document.getElementById("nb-session-toggle");
    syncSessionToggle();
    if (sessionToggle) sessionToggle.addEventListener("click", function () {
      if (!hasWriterAuthority()) {
        render("Native Browsing control refused: this tab is read-only; only the elected Design A writer may change the session.");
        syncSessionToggle();
        return;
      }
      if (pendingEstablish && !state.enabled) {
        pendingEstablish = null;
        render("queued establish cancelled by owner");
      } else if (state.enabled) {
        pendingEstablish = null;
        state.enabled = false; state.autoInitiate = false;
        if (autoEl0) autoEl0.checked = false;
        stop("owner ended session; auto-initiate off", false, true);
      } else {
        start("Owner button — ApexVoidX established session",
          autoEl0 ? autoEl0.checked === true : state.autoInitiate === true);
      }
      syncSessionToggle();
    });
    if (autoEl0) autoEl0.addEventListener("change", function () {
      if (!hasWriterAuthority()) {
        autoEl0.checked = state.autoInitiate === true;
        render("Native Browsing auto-initiate change refused: this tab is read-only.");
        return;
      }
      state.autoInitiate = autoEl0.checked === true;
      if (state.autoInitiate) {
        save(); /* persist owner setting before start reloads state */
        start("Owner button — ApexVoidX established session", true);
      }
      else { if (pendingEstablish) pendingEstablish.autoInitiateOverride = false;
        save(); render("auto-initiate off; ApexVoidX will not start itself on load"); }
    });
    if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("storage", function (e) {
      if (e.key === KEY) {
        try { var stored = JSON.parse(e.newValue || "null");
          if (stored && stored.enabled === false && (state.enabled || pendingEstablish)) {
            pendingEstablish = null;
            state.enabled = false; state.autoInitiate = false;
            var autoElStore = document.getElementById("nb-auto-initiate");
            if (autoElStore) autoElStore.checked = false;
            stop("disabled in another tab; auto-initiate off", false, false, true); return;
          } } catch (err) {}
        if (!inFlight) { reloadState(); render("state reloaded from another tab"); }
      }
    });
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", function (e) {
      if (e.data && e.data.type === "apexvoidx-native-browsing-tick" && state.enabled && state.running) runOnce();
    });
  });
})(typeof window !== "undefined" ? window : globalThis);
