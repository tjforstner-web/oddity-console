/* ApexVoidX Native Browsing nb-v1: ApexVoidX itself browses public
   CORS APIs while the app is open, owner-enabled only. Daily budget
   default 60 minutes. Evidence captured to local hash-chained ledger.
   Advisory/recorded only: no score, publication, promotion, grading.
   Private Offline denies all network. Closed-browser companion cron
   is agent-fed, labelled separately, not this native engine. */
(function (root) {
  "use strict";
  var VERSION = "nb-v1";
  var SOURCES = [
    { id: "hn", domain: "technology", url: "https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=10" },
    { id: "openalex", domain: "science", url: "https://api.openalex.org/works?sort=publication_date:desc&per-page=10" },
    { id: "crossref", domain: "science", url: "https://api.crossref.org/works?sort=published&order=desc&rows=10" },
    { id: "usgs", domain: "earth", url: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson" },
    { id: "wikipedia", domain: "knowledge", url: "https://en.wikipedia.org/w/api.php?action=query&list=recentchanges&rcprop=title|timestamp&format=json&origin=*&rclimit=10" },
    { id: "dexscreener", domain: "crypto", url: "https://api.dexscreener.com/token-profiles/latest/v1" }
  ];
  function fnv(s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ("0000000" + h.toString(16)).slice(-8); }
  function isObj(x) { return x && typeof x === "object" && !Array.isArray(x); }
  function createState() {
    return { version: VERSION, enabled: false, running: false, dailyMinutes: 60, intervalMinutes: 5,
      day: null, usedMinutes: 0, ledger: [], failures: [], lastRunAt: null, status: "owner-disabled" };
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
      if (!isObj(e) || e.prev !== prev || typeof e.url !== "string" || typeof e.title !== "string") return false;
      if (e.stage !== "recorded" || e.hash !== fnv(prev + "|" + e.url + "|" + e.title + "|" + e.at + "|" + e.source + "|" + e.domain + "|" + e.stage + "|" + e.provenance)) return false;
      prev = e.hash;
    }
    return true;
  }
  function capture(state, items, nowIso) {
    if (!chainValid(state.ledger)) return { ok: false, error: "ledger chain invalid; capture refused" };
    var seen = {}; state.ledger.forEach(function (e) { seen[e.url] = 1; });
    var added = 0, dupes = 0;
    (items || []).slice(0, 60).forEach(function (it) {
      if (!isObj(it) || typeof it.url !== "string" || !/^https:\/\//.test(it.url) || typeof it.title !== "string" || !it.title.trim()) return;
      var key = it.url.slice(0, 500); if (seen[key]) { dupes++; return; }
      var prev = state.ledger.length ? state.ledger[state.ledger.length - 1].hash : "genesis";
      var e = { at: nowIso, source: String(it.source || "unknown").slice(0, 40),
        domain: String(it.domain || "unknown").slice(0, 40),
        title: it.title.slice(0, 300), url: it.url.slice(0, 500),
        stage: "recorded", provenance: "native-browsing:" + VERSION, prev: prev };
      e.hash = fnv(prev + "|" + e.url + "|" + e.title + "|" + e.at + "|" + e.source + "|" + e.domain + "|" + e.stage + "|" + e.provenance);
      state.ledger.push(e); seen[key] = 1; added++;
    });
    if (state.ledger.length > 2000) { state.ledger = state.ledger.slice(-2000); var prev2 = "genesis";
      state.ledger.forEach(function (e) { e.prev = prev2; e.hash = fnv(prev2 + "|" + e.url + "|" + e.title + "|" + e.at + "|" + e.source + "|" + e.domain + "|" + e.stage + "|" + e.provenance); prev2 = e.hash; }); }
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
    var out = [];
    try {
      if (sourceId === "hn") (data.hits || []).slice(0,20).filter(Boolean).forEach(function (h) { if (h.url) out.push({ title: h.title, url: h.url }); });
      else if (sourceId === "openalex") (data.results || []).slice(0,20).filter(Boolean).forEach(function (w) { out.push({ title: w.display_name, url: w.doi || w.id }); });
      else if (sourceId === "crossref") (((data.message || {}).items) || []).slice(0,20).filter(Boolean).forEach(function (w) { out.push({ title: (w.title || [])[0], url: w.URL }); });
      else if (sourceId === "usgs") (data.features || []).slice(0,20).filter(function(f){return f&&f.properties;}).forEach(function (f) { out.push({ title: f.properties.title, url: f.properties.url }); });
      else if (sourceId === "wikipedia") (((data.query || {}).recentchanges) || []).slice(0,20).filter(Boolean).forEach(function (r) { out.push({ title: r.title, url: "https://en.wikipedia.org/wiki/" + encodeURIComponent(r.title.replace(/ /g, "_")) }); });
      else if (sourceId === "dexscreener") (Array.isArray(data) ? data.slice(0,20).filter(Boolean) : []).forEach(function (t) { out.push({ title: (t.chainId || "") + " " + (t.tokenAddress || ""), url: t.url }); });
    } catch (e) { return []; }
    return out.filter(function (x) { return x.title && x.url; }).map(function (x) {
      return { title: String(x.title), url: String(x.url), source: sourceId, domain: domain };
    });
  }
  function canBrowse(state, mode, today) {
    if (!state.enabled) return { ok: false, reason: "owner-disabled" };
    if (["native","assisted","hybrid","autonomous"].indexOf(mode) < 0) return { ok: false, reason: "mode not browsing-authorized: " + mode };
    if (state.day === today && state.usedMinutes >= state.dailyMinutes) return { ok: false, reason: "daily budget exhausted" };
    return { ok: true };
  }
  var api = { VERSION: VERSION, SOURCES: SOURCES, createState: createState, validateConfig: validateConfig,
    chainValid: chainValid, capture: capture, coverage: coverage, orderedSources: orderedSources,
    extract: extract, canBrowse: canBrowse,
    effects: { score: "none", confidence: "none", publication: "none", promotion: "none" } };
  root.ApexNativeBrowsing = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  /* Browser panel */
  if (typeof document === "undefined") return;
  var KEY = "apexvoidx-native-browsing-v1";
  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.version === VERSION && Array.isArray(s.ledger) && chainValid(s.ledger) &&
          !validateConfig(s.dailyMinutes, s.intervalMinutes) &&
          Number.isFinite(s.usedMinutes) && s.usedMinutes >= 0 && s.usedMinutes <= 1440) {
        var out = Object.assign(createState(), s, { running: false, enabled: false });
        out.failures = Array.isArray(s.failures) ? s.failures.slice(-100) : [];
        return out;
      } } catch (e) {}
    return createState();
  }
  var state = load(), timer = null, inFlight = false, controller = null;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function mode() { var el = document.getElementById("ur-mode"); return el ? el.value : "native"; }
  function render(msg) {
    var el = document.getElementById("nb-panel"); if (!el) return;
    var c = coverage(state);
    el.textContent = "Native Browsing " + VERSION + " — " + (state.running ? "BROWSING" : "stopped") +
      " · owner-enabled: " + state.enabled + " · daily budget " + state.dailyMinutes + " min, used " +
      Math.round(state.usedMinutes) + " min today · ledger " + state.ledger.length + " evidence events, chain " +
      (chainValid(state.ledger) ? "valid" : "INVALID") + " · coverage " + JSON.stringify(c) +
      " · failures " + state.failures.length + (msg ? " · " + msg : "") +
      " · Runs only while this app is open (service-worker background sync where supported is best-effort, not guaranteed). Closed-browser companion cron is agent-fed, not native. Recorded only — nothing publishes or promotes.";
  }
  function runOnce() {
    if (inFlight) return Promise.resolve({ ok: false, reason: "already browsing" });
    var today = new Date().toLocaleDateString("en-CA");
    if (state.day !== today) { state.day = today; state.usedMinutes = 0; }
    var gate = canBrowse(state, mode(), today);
    if (!gate.ok) { stop(gate.reason); return Promise.resolve(gate); }
    inFlight = true;
    state.usedMinutes += state.intervalMinutes; save();
    controller = (typeof AbortController !== "undefined") ? new AbortController() : null;
    var timeout = setTimeout(function () { if (controller) controller.abort(); }, 20000);
    var jobs = orderedSources(state).map(function (src) {
      return fetch(src.url, { headers: { accept: "application/json" }, referrerPolicy: "no-referrer", signal: controller ? controller.signal : undefined })
        .then(function (r) { if (!r.ok) throw new Error(src.id + " HTTP " + r.status); return r.json(); })
        .then(function (d) { return extract(src.id, src.domain, d); })
        .catch(function (e) { state.failures.push({ at: new Date().toISOString(), source: src.id, error: String(e.message || e).slice(0, 160) }); state.failures = state.failures.slice(-100); return []; });
    });
    return Promise.all(jobs).then(function (lists) {
      clearTimeout(timeout); inFlight = false;
      if (!canBrowse(state, mode(), today).ok && state.usedMinutes < state.dailyMinutes) { render("mode changed mid-flight; results discarded"); return { ok: false, reason: "discarded" }; }
      var items = [].concat.apply([], lists);
      var res = capture(state, items, new Date().toISOString());
      state.lastRunAt = new Date().toISOString(); save();
      render(res.ok ? ("captured " + res.added + " new, " + res.dupes + " duplicates skipped") : res.error);
      if (state.usedMinutes >= state.dailyMinutes) stop("daily budget reached");
      return res;
    });
  }
  function start() {
    var minsEl = document.getElementById("nb-minutes"), intEl = document.getElementById("nb-interval");
    var mins = minsEl ? Number(minsEl.value) : 60, interval = intEl ? Number(intEl.value) : 5;
    var err = validateConfig(mins, interval); if (err) { render(err); return; }
    if (["native","assisted","hybrid","autonomous"].indexOf(mode()) < 0) { render("Private Offline: browsing denied, not enabled"); return; }
    state.dailyMinutes = mins; state.intervalMinutes = interval; state.enabled = true; state.running = true; save();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("../sw.js").then(function (reg) {
      if (reg.periodicSync) reg.periodicSync.register("apexvoidx-native-browsing", { minInterval: interval * 60000 }).catch(function () {});
    }).catch(function () {});
    render("owner enabled; browsing now");
    runOnce();
    if (timer) clearInterval(timer);
    timer = setInterval(runOnce, interval * 60000);
  }
  function stop(reason) {
    state.running = false; if (timer) clearInterval(timer); timer = null;
    if (controller) controller.abort();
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
