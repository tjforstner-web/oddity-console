/* ApexVoidX service worker (A50, home registration A52, data
   precache A54, cache version step2-v8 for the Lesson Loop v1 P1/P2/P3 blocking-defect fixes): offline
   app shell + periodic-sync
   messaging to open clients only.

   Offline contract:
   - Install precaches the app shell: the root page, the intelligence
     page, the 404 page, every script/style/icon/image those two
     pages reference, and the two same-origin data files those pages
     fetch on load (data/status-log.json for home,
     data/intelligence-signals.json for intelligence; A54 browser
     verification found a first-visit home-only visitor got a 503
     for the status log on offline reload because the fetch target
     was not precached and runtime caching only helps after a
     SW-controlled online load). PRECACHE below;
     tests/a50-offline-recovery.test.js recomputes that set from the
     pages and their on-load fetch targets and fails on any drift,
     so a renamed/added/removed asset cannot silently stale it.
   - Fetch is network-first for every same-origin GET we handle, so
     online visitors never run stale code or stale data; the cache is
     only the offline fallback (last-seen copy). Cross-origin requests
     (native-browsing APIs), non-GET requests, range requests and
     sw.js itself are never intercepted or cached.
   - Caches are versioned. Bump CACHE_VERSION whenever the shell
     changes incompatibly; activate deletes every older apexvoidx-*
     cache, so a version bump cannot leave a mixed old/new shell.
     Unrelated caches on the origin are left untouched.
   - Registration installs this shell from the home page
     (assets/sw-register.js, A52) and from the intelligence page
     (native-browsing.js on load, A50); neither registration starts
     browsing. Periodic sync is registered only by the
     owner-enabled browsing start on the intelligence page, and
     background browsing remains best-effort: closed-browser browsing
     is NOT guaranteed. */
"use strict";

var CACHE_VERSION = "step2-v8";
var SHELL_CACHE = "apexvoidx-shell-" + CACHE_VERSION;
var RUNTIME_CACHE = "apexvoidx-runtime-" + CACHE_VERSION;
var CACHE_PREFIX = "apexvoidx-";
var CORE_PAGES = ["./", "intelligence/", "404.html"];
var PRECACHE = CORE_PAGES.concat([
  "assets/aci.js",
  "assets/atomic-store.js",
  "assets/beyond-frontier.js",
  "assets/ce-assessment-store.js",
  "assets/claim-id.js",
  "assets/competitive-engine-ui.js",
  "assets/competitive-engine.js",
  "assets/console.css",
  "assets/console.js",
  "assets/core-schema.js",
  "assets/domain-adapters.js",
  "assets/evaluation-ui.js",
  "assets/evidence-foundation.js",
  "assets/grader.js",
  "assets/hode.js",
  "assets/human-audit-labelling.js",
  "assets/human-audit-ui.js",
  "assets/intelligence.css",
  "assets/intelligence.js",
  "assets/intelligence-progressive.js",
  "assets/learning-experiment.js",
  "assets/learning.js",
  "assets/merged-preview.css",
  "assets/merged-preview.js",
  "assets/multiplication.js",
  "assets/native-browsing.js",
  "assets/native-intelligence-ui.js",
  "assets/native-intelligence.js",
  "assets/native-store-ui.js",
  "assets/native-store.js",
  "assets/p0-identity.css",
  "assets/platform-flow.js",
  "assets/platform-ui.js",
  "assets/possibility.js",
  "assets/prediction-ledger-ui.js",
  "assets/prediction-ledger.js",
  "assets/resilience.js",
  "assets/resolution-due-queue-ui.js",
  "assets/resolution-due-queue.js",
  "assets/runtime.js",
  "assets/stewardship-ui.js",
  "assets/stewardship.js",
  "assets/superstructure.js",
  "assets/sw-register.js",
  "assets/three-role-store.js",
  "assets/three-role.js",
  "assets/unknowns-register.js",
  "cover-gem.jpg",
  "data/intelligence-signals.json",
  "data/status-log.json",
  "favicon.svg",
  "media/mark-144.jpg",
  "word-only.png"
]);

function scopeUrl() {
  if (self.registration && self.registration.scope)
    return self.registration.scope;
  return new URL("./", self.location.href).href;
}
function absolute(rel) { return new URL(rel, scopeUrl()).href; }
function precacheUrls() { return PRECACHE.map(absolute); }

self.__APEXVOIDX_SW__ = {
  version: CACHE_VERSION,
  shellCache: SHELL_CACHE,
  runtimeCache: RUNTIME_CACHE,
  corePages: CORE_PAGES.slice(),
  precache: PRECACHE.slice()
};

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      var core = {};
      CORE_PAGES.forEach(function (p) { core[absolute(p)] = true; });
      /* Per-item adds: one renamed asset must not block the whole
         shell update forever, but a missing core page fails install
         closed rather than activating a shell with no offline page. */
      return Promise.all(PRECACHE.map(function (rel) {
        var url = absolute(rel);
        return cache.add(url).then(function () { return null; },
          function (err) { return { url: url, core: !!core[url], err: err }; });
      })).then(function (results) {
        var failedCore = results.filter(function (r) { return r && r.core; });
        if (failedCore.length)
          throw new Error("offline shell core precache failed: " +
            failedCore.map(function (r) { return r.url; }).join(", "));
      });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.filter(function (name) {
        return name.indexOf(CACHE_PREFIX) === 0 &&
          name !== SHELL_CACHE && name !== RUNTIME_CACHE;
      }).map(function (name) { return caches.delete(name); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function matchCurrent(url) {
  return caches.open(SHELL_CACHE).then(function (shell) {
    return shell.match(url, { ignoreSearch: true });
  }).then(function (hit) {
    if (hit) return hit;
    return caches.open(RUNTIME_CACHE).then(function (runtime) {
      return runtime.match(url, { ignoreSearch: true });
    });
  });
}

function navigationCandidates(url) {
  var out = [url];
  if (/\/index\.html$/.test(url)) out.push(url.replace(/index\.html$/, ""));
  else if (url.charAt(url.length - 1) === "/") out.push(url + "index.html");
  return out;
}

function offlineUnavailable() {
  return new Response(
    "ApexVoidX is offline and this page has not been cached yet.",
    { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

function offlineNavigation(requestUrl) {
  var candidates = navigationCandidates(requestUrl);
  var chain = Promise.resolve(null);
  candidates.forEach(function (candidate) {
    chain = chain.then(function (hit) {
      return hit || matchCurrent(candidate);
    });
  });
  return chain.then(function (hit) {
    if (hit) return hit;
    return matchCurrent(absolute("404.html")).then(function (notFound) {
      if (!notFound) return offlineUnavailable();
      return notFound.text().then(function (body) {
        return new Response(body, {
          status: 404,
          headers: { "Content-Type": "text/html; charset=utf-8" }
        });
      });
    });
  });
}

self.addEventListener("fetch", function (e) {
  var request = e.request;
  if (!request || request.method !== "GET") return;
  var url;
  try { url = new URL(request.url); } catch (err) { return; }
  if (url.origin !== new URL(scopeUrl()).origin) return;
  if (/\/sw\.js$/.test(url.pathname)) return;
  if (request.headers && request.headers.get &&
      request.headers.get("range")) return;

  var isNavigation = request.mode === "navigate";
  e.respondWith(
    fetch(request).then(function (response) {
      if (response && response.ok) {
        var copy = response.clone();
        var precached = precacheUrls();
        var target = precached.indexOf(url.href) >= 0 ||
          navigationCandidates(url.href).some(function (candidate) {
            return precached.indexOf(candidate) >= 0;
          }) ? SHELL_CACHE : RUNTIME_CACHE;
        e.waitUntil(caches.open(target).then(function (cache) {
          return cache.put(request, copy);
        }).catch(function () {}));
      }
      return response;
    }).catch(function () {
      if (isNavigation) return offlineNavigation(url.href);
      return matchCurrent(url.href).then(function (hit) {
        return hit || offlineUnavailable();
      });
    })
  );
});

self.addEventListener("periodicsync", function (e) {
  if (e.tag === "apexvoidx-native-browsing") {
    e.waitUntil(self.clients.matchAll().then(function (cs) {
      cs.forEach(function (c) { c.postMessage({ type: "apexvoidx-native-browsing-tick" }); });
    }));
  }
});
