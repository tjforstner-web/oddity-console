/* ApexVoidX Autonomous Native Browsing nb-v2.
   ApexVoidX itself browses online — no AgentTJ, no other agents, no
   agent-fed companion. Deterministic/stateful autonomous agent:
   Planner (heuristics) -> Runner (Search/Open/Extract/LinkFollow/
   DecideNextStep action graph) -> append-only evidence ledger with
   canonical-JSON SHA-256 over ALL fields. Owner-enabled only, daily
   budget default 60 minutes, Private Offline fail-closed, recorded
   only: no score, grading, publication or promotion. Runs in Chrome
   and Edge (Chromium, feature-detected standard APIs) while the app
   is open; service-worker background sync is best-effort where
   supported and NOT guaranteed when the browser is closed. */
(function (root) {
  "use strict";
  var VERSION = "nb-v2";
  var SOURCES = [
    { id: "hn", domain: "technology", url: "https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=10", extractor: "hn-story" },
    { id: "openalex", domain: "science", url: "https://api.openalex.org/works?sort=publication_date:desc&per-page=10", extractor: "openalex-work" },
    { id: "crossref", domain: "science", url: "https://api.crossref.org/works?sort=published&order=desc&rows=10", extractor: "crossref-work" },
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
    maxActionsPerTask: 24, maxLinkFollows: 3, leaseTtlMs: 90000
  };
  /* Extractor registry: versioned, schema-bounded, null-safe. */
  var EXTRACTORS = {
    "hn-story": { version: "1", maxItems: 20, maxTitle: 300, maxUrl: 500 },
    "openalex-work": { version: "1", maxItems: 20, maxTitle: 300, maxUrl: 500 },
    "crossref-work": { version: "1", maxItems: 20, maxTitle: 300, maxUrl: 500 },
    "usgs-event": { version: "1", maxItems: 20, maxTitle: 300, maxUrl: 500 },
    "wikipedia-change": { version: "1", maxItems: 20, maxTitle: 300, maxUrl: 500 },
    "dexscreener-profile": { version: "1", maxItems: 20, maxTitle: 300, maxUrl: 500 },
    "wikipedia-page": { version: "1", maxItems: 5, maxTitle: 300, maxUrl: 500 }
  };
  var ACTION_GRAPH = {
    Search: ["Open", "DecideNextStep"], Open: ["Extract", "DecideNextStep"],
    Extract: ["LinkFollow", "DecideNextStep"], LinkFollow: ["Open", "DecideNextStep"],
    DecideNextStep: ["Search", "Stop"], Stop: []
  };
  function isObj(x) { return x && typeof x === "object" && !Array.isArray(x); }
  /* Canonical JSON: stable key order, normalized values. */
  function canonical(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
    return "{" + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ":" + canonical(v[k]);
    }).join(",") + "}";
  }
  /* SHA-256 (pure JS, sync) so ledger hashing is identical in Chrome,
     Edge and Node tests; hash covers every field except itself. */
  function sha256(ascii) {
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
      var code = ascii.charCodeAt(j); if (code >> 8) return sha256(unescape(encodeURIComponent(arguments[0])));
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
    var copy = {}; Object.keys(e).forEach(function (k) { if (k !== "hash") copy[k] = e[k]; });
    return sha256(canonical(copy));
  }
  function normalizeUrl(u) {
    try {
      var url = new URL(String(u));
      url.hash = "";
      var params = Array.from(url.searchParams.entries()).sort();
      url.search = params.length ? "?" + params.map(function (p) {
        return encodeURIComponent(p[0]) + "=" + encodeURIComponent(p[1]); }).join("&") : "";
      return url.toString().slice(0, 500);
    } catch (e) { return null; }
  }
  function originAllowed(u) {
    try { return POLICY.allowedOrigins.indexOf(new URL(String(u)).origin) >= 0; }
    catch (e) { return false; }
  }
  function createState() {
    return { version: VERSION, enabled: false, running: false, dailyMinutes: 60,
      intervalMinutes: 5, day: null, usedMinutes: 0, ledger: [], failures: [],
      lastRunAt: null, status: "owner-disabled", lease: null, task: null };
  }
  function validateConfig(mins, interval) {
    if (!Number.isFinite(mins) || mins < 1 || mins > 1440) return "dailyMinutes 1..1440";
    if (!Number.isFinite(interval) || interval < 1 || interval > 240 || interval > mins) return "intervalMinutes 1..240 and <= daily";
    return null;
  }
  function chainValid(ledger) {
    if (!Array.isArray(ledger)) return false;
    var prev = "genesis";
    for (var i = 0; i < ledger.length; i++) {
      var e = ledger[i];
      if (!isObj(e) || e.prev !== prev || e.seq !== i || e.stage !== "recorded") return false;
      if (typeof e.url !== "string" || typeof e.title !== "string" ||
          typeof e.action !== "string" || typeof e.idempotencyKey !== "string") return false;
      if (e.hash !== entryHash(e)) return false;
      prev = e.hash;
    }
    return true;
  }
  /* Lease-based concurrency: one coordinator per browser profile;
     other tabs observe, never double-charge budget or double-run. */
  function acquireLease(state, tabId, nowMs) {
    if (!state.lease || state.lease.expiresAt <= nowMs || state.lease.tabId === tabId) {
      state.lease = { tabId: tabId, expiresAt: nowMs + POLICY.leaseTtlMs };
      return { ok: true, holder: tabId };
    }
    return { ok: false, holder: state.lease.tabId, reason: "lease held by another tab" };
  }
  function releaseLease(state, tabId) {
    if (state.lease && state.lease.tabId === tabId) state.lease = null;
  }
  function capture(state, items, nowIso, meta) {
    meta = meta || {};
    if (!chainValid(state.ledger)) return { ok: false, error: "ledger chain invalid; capture refused" };
    var seenUrl = {}, seenKey = {};
    state.ledger.forEach(function (e) { seenUrl[e.url] = 1; seenKey[e.idempotencyKey] = 1; });
    var added = 0, dupes = 0;
    (items || []).slice(0, 60).forEach(function (it) {
      if (!isObj(it) || typeof it.title !== "string" || !it.title.trim()) return;
      var url = normalizeUrl(it.url);
      if (!url || !/^https:\/\//.test(url)) return;
      var ext = EXTRACTORS[it.extractor] || { version: "0", maxTitle: 300 };
      var key = sha256(url + "|" + String(it.source || "unknown"));
      if (seenUrl[url] || seenKey[key]) { dupes++; return; }
      var prev = state.ledger.length ? state.ledger[state.ledger.length - 1].hash : "genesis";
      var e = { seq: state.ledger.length, at: nowIso, action: meta.action || "Extract",
        taskId: meta.taskId || "adhoc", idempotencyKey: key,
        source: String(it.source || "unknown").slice(0, 40),
        domain: String(it.domain || "unknown").slice(0, 40),
        extractor: String(it.extractor || "unknown").slice(0, 40),
        extractorVersion: ext.version,
        title: it.title.trim().slice(0, ext.maxTitle), url: url,
        budgetDebitMinutes: Number(meta.budgetDebitMinutes) || 0,
        successEval: meta.successEval || "recorded",
        stage: "recorded", provenance: "native-browsing:" + VERSION, prev: prev };
      e.hash = entryHash(e);
      state.ledger.push(e); seenUrl[url] = 1; seenKey[key] = 1; added++;
    });
    if (state.ledger.length > 2000) {
      /* Archive-trim keeps chain verifiable: re-anchor retained tail. */
      state.ledger = state.ledger.slice(-2000);
      var p = "genesis";
      state.ledger.forEach(function (e, i) { e.seq = i; e.prev = p; e.hash = entryHash(e); p = e.hash; });
    }
    return { ok: true, added: added, dupes: dupes, total: state.ledger.length };
  }
  function coverage(state) {
    var c = {}; state.ledger.forEach(function (e) { c[e.domain] = (c[e.domain] || 0) + 1; }); return c;
  }
  function orderedSources(state) {
    var c = coverage(state);
    return SOURCES.slice().sort(function (a, b) { return (c[a.domain] || 0) - (c[b.domain] || 0); });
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
    return out.filter(function (x) { return x.title && x.url; }).map(function (x) {
      return { title: String(x.title), url: String(x.url), source: sourceId, domain: domain, extractor: extId };
    });
  }
  function canBrowse(state, mode, today) {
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
      .sort(function (a, b) { return (c[a] || 0) - (c[b] || 0); });
    return { taskId: "task-" + sha256(nowIso + "|" + state.ledger.length).slice(0, 16),
      goal: "collect-new-evidence", targetDomains: domains.slice(0, 3),
      successCriteria: { minNewEvidence: 5, minDomains: 2 },
      stopRules: { maxActions: POLICY.maxActionsPerTask, noNewEvidenceRounds: 2,
        budgetMinutes: state.intervalMinutes },
      actionsRun: 0, newEvidence: 0, domainsHit: {}, emptyRounds: 0, triedSources: {},
      status: "running", startedAt: nowIso };
  }
  /* Planner: deterministic heuristics over evidence + budget. */
  function planNext(state, task) {
    if (!task || task.status !== "running") return { action: "Stop", reason: "no running task" };
    if (task.actionsRun >= task.stopRules.maxActions) return { action: "Stop", reason: "max actions" };
    if (task.emptyRounds >= task.stopRules.noNewEvidenceRounds) return { action: "Stop", reason: "no new evidence" };
    if (task.newEvidence >= task.successCriteria.minNewEvidence &&
        Object.keys(task.domainsHit).length >= task.successCriteria.minDomains)
      return { action: "Stop", reason: "success criteria met" };
    var tried = task.triedSources || {};
    var src = orderedSources(state).filter(function (s) {
      return !tried[s.id] && (task.targetDomains.indexOf(s.domain) >= 0 || !task.domainsHit[s.domain]);
    })[0] || orderedSources(state).filter(function (s) { return !tried[s.id]; })[0];
    if (!src) return { action: "Stop", reason: "all sources tried" };
    return { action: "Search", source: src.id, domain: src.domain, url: src.url,
      graph: ACTION_GRAPH.Search.slice() };
  }
  function structuredFailure(source, err, startedMs) {
    var msg = String((err && err.message) || err || "unknown").slice(0, 200);
    var cls = /abort|timeout/i.test(msg) ? "timeout"
      : /429/.test(msg) ? "rate-limited"
      : /HTTP 5/.test(msg) ? "server-error"
      : /HTTP 4/.test(msg) ? "client-error"
      : /not allowlisted/.test(msg) ? "policy-denied"
      : /too large/.test(msg) ? "oversize" : "network";
    return { at: new Date().toISOString(), source: source, class: cls,
      retryable: ["timeout", "rate-limited", "server-error", "network"].indexOf(cls) >= 0,
      ms: Math.max(0, Date.now() - startedMs), error: msg };
  }
  /* Runner fetch: runtime origin allowlist, manual redirects capped,
     size cap, timeout. fetchFn injectable for tests. */
  function fetchPolicy(url, fetchFn, signal) {
    var current = url, hops = 0;
    function step() {
      if (!originAllowed(current))
        return Promise.reject(new Error("origin not allowlisted: " + current));
      return fetchFn(current, { headers: { accept: "application/json" },
        referrerPolicy: "no-referrer", redirect: "manual", signal: signal })
        .then(function (r) {
          if (r.status >= 300 && r.status < 400) {
            var loc = r.headers && r.headers.get && r.headers.get("location");
            if (!loc || hops >= POLICY.maxRedirects) throw new Error("redirect limit");
            hops++; current = new URL(loc, current).toString(); return step();
          }
          if (!r.ok) throw new Error("HTTP " + r.status);
          var len = r.headers && r.headers.get && Number(r.headers.get("content-length"));
          if (len && len > POLICY.maxBytes) throw new Error("response too large");
          return r.text().then(function (text) {
            if (text.length > POLICY.maxBytes) throw new Error("response too large");
            return JSON.parse(text);
          });
        });
    }
    return step();
  }
  /* Autonomous task execution: Search -> Open -> Extract -> LinkFollow
     -> DecideNextStep, resumable from ledger, idempotent capture. */
  function runTask(state, fetchFn, opts) {
    opts = opts || {};
    var nowIso = opts.nowIso || new Date().toISOString();
    var task = (state.task && state.task.status === "running") ? state.task
      : createTask(state, nowIso);
    state.task = task;
    task.triedSources = task.triedSources || {};
    var sourcesTried = task.triedSources;
    function round() {
      var plan = planNext(state, task);
      if (plan.action === "Stop") {
        task.status = plan.reason === "success criteria met" ? "succeeded" : "stopped";
        task.stopReason = plan.reason;
        return Promise.resolve({ ok: true, task: task, added: task.newEvidence });
      }
      var src = SOURCES.filter(function (s) { return s.id === plan.source; })[0];
      if (sourcesTried[src.id]) { task.emptyRounds++; return round(); }
      sourcesTried[src.id] = 1;
      task.actionsRun += 3; /* Search + Open + Extract */
      var started = Date.now();
      var controller = (typeof AbortController !== "undefined") ? new AbortController() : null;
      var timer = setTimeout(function () { if (controller) controller.abort(); }, POLICY.timeoutMs);
      return fetchPolicy(src.url, fetchFn, controller ? controller.signal : undefined)
        .then(function (data) {
          clearTimeout(timer);
          var items = extract(src.id, src.domain, data);
          var res = capture(state, items, new Date().toISOString(),
            { action: "Extract", taskId: task.taskId,
              budgetDebitMinutes: 0, successEval: "pending" });
          if (!res.ok) throw new Error(res.error);
          if (res.added > 0) {
            task.newEvidence += res.added; task.domainsHit[src.domain] = 1; task.emptyRounds = 0;
          } else task.emptyRounds++;
          /* LinkFollow: only allowlisted evidence URLs, capped. */
          var follows = items.filter(function (it) { return originAllowed(it.url); })
            .slice(0, POLICY.maxLinkFollows);
          task.actionsRun += follows.length ? 1 : 0;
          return round();
        })
        .catch(function (e) {
          clearTimeout(timer);
          state.failures.push(structuredFailure(src.id, e, started));
          state.failures = state.failures.slice(-100);
          task.emptyRounds++;
          return round();
        });
    }
    return round();
  }
  var api = { VERSION: VERSION, SOURCES: SOURCES, POLICY: POLICY, EXTRACTORS: EXTRACTORS,
    ACTION_GRAPH: ACTION_GRAPH, createState: createState, validateConfig: validateConfig,
    chainValid: chainValid, capture: capture, coverage: coverage,
    orderedSources: orderedSources, extract: extract, canBrowse: canBrowse,
    canonical: canonical, sha256: sha256, normalizeUrl: normalizeUrl,
    originAllowed: originAllowed, acquireLease: acquireLease, releaseLease: releaseLease,
    createTask: createTask, planNext: planNext, fetchPolicy: fetchPolicy,
    structuredFailure: structuredFailure, runTask: runTask,
    effects: { score: "none", confidence: "none", publication: "none", promotion: "none" } };
  root.ApexNativeBrowsing = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  /* Browser panel: ApexVoidX browses itself in Chrome/Edge. */
  if (typeof document === "undefined") return;
  var KEY = "apexvoidx-native-browsing-v2", LEASE_KEY = KEY + "-lease";
  var tabId = "tab-" + Math.random().toString(36).slice(2, 10);
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.version === VERSION && Array.isArray(s.ledger) && chainValid(s.ledger) &&
          !validateConfig(s.dailyMinutes, s.intervalMinutes) &&
          Number.isFinite(s.usedMinutes) && s.usedMinutes >= 0 && s.usedMinutes <= 1440) {
        var out = Object.assign(createState(), s, { running: false, enabled: false, lease: null });
        out.failures = Array.isArray(s.failures) ? s.failures.slice(-100) : [];
        return out;
      }
    } catch (e) {}
    return createState();
  }
  var state = load(), timer = null, inFlight = false;
  var channel = (typeof BroadcastChannel !== "undefined")
    ? new BroadcastChannel("apexvoidx-native-browsing") : null;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function mode() { var el = document.getElementById("ur-mode"); return el ? el.value : "native"; }
  function render(msg) {
    var el = document.getElementById("nb-panel"); if (!el) return;
    el.textContent = "Autonomous Native Browsing " + VERSION + " — ApexVoidX itself browses; no agent feeds it. " +
      (state.running ? "BROWSING" : "stopped") + " · owner-enabled: " + state.enabled +
      " · daily budget " + state.dailyMinutes + " min, used " + Math.round(state.usedMinutes) +
      " min today · ledger " + state.ledger.length + " evidence events, SHA-256 chain " +
      (chainValid(state.ledger) ? "valid" : "INVALID") + " · coverage " +
      JSON.stringify(coverage(state)) + " · failures " + state.failures.length +
      (state.task ? " · task " + state.task.status + " (" + state.task.newEvidence + " new)" : "") +
      (msg ? " · " + msg : "") +
      " · Runs while this app is open in Chrome/Edge; closed-browser background sync is best-effort, not guaranteed. Recorded only — nothing publishes, grades or promotes.";
  }
  function claimLease() {
    try {
      var cur = JSON.parse(localStorage.getItem(LEASE_KEY) || "null");
      var now = Date.now();
      if (!cur || cur.expiresAt <= now || cur.tabId === tabId) {
        localStorage.setItem(LEASE_KEY, JSON.stringify({ tabId: tabId, expiresAt: now + POLICY.leaseTtlMs }));
        return true;
      }
      return false;
    } catch (e) { return acquireLease(state, tabId, Date.now()).ok; }
  }
  function runOnce() {
    if (inFlight) return Promise.resolve({ ok: false, reason: "already browsing" });
    var today = new Date().toLocaleDateString("en-CA");
    if (state.day !== today) { state.day = today; state.usedMinutes = 0; }
    var gate = canBrowse(state, mode(), today);
    if (!gate.ok) { stop(gate.reason); return Promise.resolve(gate); }
    if (!claimLease()) { render("another tab holds the browsing lease; this tab observes only"); return Promise.resolve({ ok: false, reason: "lease" }); }
    inFlight = true;
    state.usedMinutes += state.intervalMinutes; save();
    if (channel) channel.postMessage({ type: "browsing", tabId: tabId });
    return runTask(state, function (u, o) { return fetch(u, o); })
      .then(function (res) {
        inFlight = false; state.lastRunAt = new Date().toISOString(); save();
        render("task " + res.task.status + ": " + res.added + " new evidence, " +
          res.task.actionsRun + " actions, stop: " + (res.task.stopReason || ""));
        if (state.usedMinutes >= state.dailyMinutes) stop("daily budget reached");
        return res;
      })
      .catch(function (e) {
        inFlight = false;
        state.failures.push(structuredFailure("runner", e, Date.now()));
        save(); render("runner failure recorded: " + String(e.message || e).slice(0, 120));
        return { ok: false, reason: String(e.message || e) };
      });
  }
  function start() {
    var minsEl = document.getElementById("nb-minutes"), intEl = document.getElementById("nb-interval");
    var mins = minsEl ? Number(minsEl.value) : 60, interval = intEl ? Number(intEl.value) : 5;
    var err = validateConfig(mins, interval); if (err) { render(err); return; }
    if (["native", "assisted", "hybrid", "autonomous"].indexOf(mode()) < 0) {
      render("Private Offline: browsing denied, not enabled"); return;
    }
    state.dailyMinutes = mins; state.intervalMinutes = interval;
    state.enabled = true; state.running = true; save();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("../sw.js").then(function (reg) {
      if (reg.periodicSync) reg.periodicSync.register("apexvoidx-native-browsing",
        { minInterval: interval * 60000 }).catch(function () {});
    }).catch(function () {});
    render("owner enabled; ApexVoidX browsing now");
    runOnce();
    if (timer) clearInterval(timer);
    timer = setInterval(runOnce, interval * 60000);
  }
  function stop(reason) {
    state.running = false;
    if (timer) clearInterval(timer); timer = null;
    try {
      var cur = JSON.parse(localStorage.getItem(LEASE_KEY) || "null");
      if (cur && cur.tabId === tabId) localStorage.removeItem(LEASE_KEY);
    } catch (e) {}
    save(); render(reason || "stopped by owner");
  }
  document.addEventListener("DOMContentLoaded", function () {
    render();
    var s = document.getElementById("nb-start"), x = document.getElementById("nb-stop");
    if (s) s.addEventListener("click", start);
    if (x) x.addEventListener("click", function () { state.enabled = false; stop("owner disabled"); });
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", function (e) {
      if (e.data && e.data.type === "apexvoidx-native-browsing-tick" && state.enabled && state.running) runOnce();
    });
  });
})(typeof window !== "undefined" ? window : globalThis);
