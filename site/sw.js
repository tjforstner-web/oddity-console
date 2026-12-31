/* ApexVoidX service worker: bounded same-origin static app-shell cache plus
   periodic-sync messaging to open clients only. User memory is never cached;
   external API responses and dynamic data are excluded. Background browsing
   remains best-effort and is NOT guaranteed when the browser is closed. */
self.addEventListener("install", function (e) { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener("periodicsync", function (e) {
  if (e.tag === "apexvoidx-native-browsing") {
    e.waitUntil(self.clients.matchAll().then(function (cs) {
      cs.forEach(function (c) { c.postMessage({ type: "apexvoidx-native-browsing-tick" }); });
    }));
  }
});


/* Static app-shell cache. Never cache user memory or external API responses. */
(function () {
  "use strict";
  var CACHE_PREFIX = "apexvoidx-static-shell-";
  var CACHE_NAME = CACHE_PREFIX + "v1";
  var MAX_CACHE_ENTRIES = 150;
  var SHELL_PATHS = [
    "./",
    "intelligence/",
    "scanner/",
    "favicon.svg",
    "media/mark.svg",
    "cover-gem.jpg",
    "word-only.png",
    "assets/offline-shell.js",
    "assets/console.css",
    "assets/merged-preview.css",
    "assets/intelligence.css",
    "assets/console.js",
    "assets/merged-preview.js",
    "assets/grader.js",
    "assets/evidence-foundation.js",
    "assets/learning.js",
    "assets/aci.js",
    "assets/hode.js",
    "assets/vault-event-store.js",
    "assets/evidence-graph.js",
    "assets/scanner-evidence-capture.js",
    "assets/bayesian-evidence.js",
    "assets/resilience.js",
    "assets/learning-kernel.js",
    "assets/learning-governance.js",
    "assets/experience-bridge.js",
    "assets/github-ci-import.js",
    "assets/scanner-history-transfer.js",
    "assets/transaction-wal.js",
    "assets/recovery-package.js",
    "assets/native-browsing.js",
    "assets/intelligence.js",
    "assets/intelligence-module-loader.js",
    "assets/competitive-engine.js",
    "assets/unknowns-register.js",
    "assets/competitive-engine-ui.js",
    "assets/prediction-ledger.js",
    "assets/prediction-ledger-ui.js",
    "assets/native-intelligence.js",
    "assets/native-intelligence-ui.js",
    "assets/single-writer-election.js",
    "assets/native-store.js",
    "assets/native-store-ui.js",
    "assets/stewardship.js",
    "assets/stewardship-ui.js",
    "assets/beyond-frontier.js",
    "assets/superstructure.js",
    "assets/multiplication.js",
    "assets/possibility.js",
    "assets/runtime.js"
  ];
  var STATIC_EXTENSION =
    /\.(?:css|js|mjs|html|svg|png|jpe?g|webp|gif|woff2?|ttf|otf|ico)$/i;

  function scopeUrl() {
    return new URL(self.registration.scope);
  }

  function isAllowedUrl(value) {
    var url;
    try { url = new URL(value, self.registration.scope); }
    catch (error) { return false; }
    var scope = scopeUrl();
    return !url.search && !url.hash &&
      url.origin === self.location.origin &&
      url.pathname.indexOf(scope.pathname) === 0 &&
      (STATIC_EXTENSION.test(url.pathname) ||
       url.pathname === scope.pathname ||
       url.pathname === scope.pathname + "intelligence/" ||
       url.pathname === scope.pathname + "scanner/") &&
      !url.pathname.endsWith("/sw.js");
  }

  function isCacheableRequest(request) {
    if (!request || request.method !== "GET") return false;
    var url;
    try { url = new URL(request.url); }
    catch (error) { return false; }
    var scope = scopeUrl();
    if (url.search || url.hash ||
        url.origin !== self.location.origin ||
        url.pathname.indexOf(scope.pathname) !== 0) return false;
    if (STATIC_EXTENSION.test(url.pathname)) return true;
    return request.mode === "navigate" &&
      (url.pathname === scope.pathname ||
       url.pathname === scope.pathname + "intelligence/" ||
       url.pathname === scope.pathname + "scanner/");
  }

  function trimCache(cache) {
    return cache.keys().then(function (keys) {
      if (keys.length <= MAX_CACHE_ENTRIES) return;
      return Promise.all(keys.slice(0, keys.length - MAX_CACHE_ENTRIES).map(
        function (key) { return cache.delete(key); }));
    }).catch(function () { /* cache pressure must never break the app */ });
  }

  function storeUrl(cache, value) {
    if (!isAllowedUrl(value)) return Promise.resolve(false);
    var url = new URL(value, self.registration.scope);
    var controller = typeof AbortController === "function"
      ? new AbortController() : null;
    var timeout = null;
    var request;
    try {
      request = self.fetch(url.href, {
        method: "GET",
        credentials: "same-origin",
        cache: "reload",
        redirect: "follow",
        signal: controller ? controller.signal : undefined
      });
    } catch (error) {
      return Promise.resolve(false);
    }
    return Promise.race([
      Promise.resolve(request),
      new Promise(function (resolve) {
        timeout = setTimeout(function () {
          if (controller) {
            try { controller.abort(); } catch (ignored) {}
          }
          resolve(null);
        }, 8000);
      })
    ]).then(function (response) {
      if (timeout !== null) clearTimeout(timeout);
      if (!response || !response.ok || response.type !== "basic" ||
          !isAllowedUrl(response.url || url.href)) return false;
      var policy = (response.headers.get("Cache-Control") || "").toLowerCase();
      if (policy.indexOf("no-store") >= 0 ||
          policy.indexOf("private") >= 0) return false;
      var putTimeout = null;
      return Promise.race([
        cache.put(url.href, response.clone()).then(function () { return true; }),
        new Promise(function (resolve) {
          putTimeout = setTimeout(function () { resolve(false); }, 8000);
        })
      ]).then(function (saved) {
        if (putTimeout !== null) clearTimeout(putTimeout);
        return saved;
      }).catch(function () {
        if (putTimeout !== null) clearTimeout(putTimeout);
        return false;
      });
    }).catch(function () {
      if (timeout !== null) clearTimeout(timeout);
      return false;
    });
  }

  function cacheResources(values) {
    var list = Array.isArray(values) ? values.slice(0, 100) : [];
    return self.caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(list.map(function (value) {
        return storeUrl(cache, value);
      })).then(function (results) {
        return trimCache(cache).then(function () {
          return results.filter(Boolean).length;
        });
      });
    }).catch(function () { return 0; });
  }

  self.addEventListener("install", function (event) {
    var urls = SHELL_PATHS.map(function (path) {
      return new URL(path, self.registration.scope).href;
    });
    event.waitUntil(cacheResources(urls).then(function () {
      return self.skipWaiting();
    }));
  });

  self.addEventListener("activate", function (event) {
    event.waitUntil(self.caches.keys().then(function (names) {
      return Promise.all(names.filter(function (name) {
        return name.indexOf(CACHE_PREFIX) === 0 && name !== CACHE_NAME;
      }).map(function (name) { return self.caches.delete(name); }));
    }).catch(function () {
      return [];
    }).then(function () {
      return self.clients.claim();
    }).catch(function () {
      return undefined;
    }));
  });

  self.addEventListener("message", function (event) {
    var data = event.data;
    if (!data || data.type !== "APEXVOIDX_CACHE_STATIC_RESOURCES") return;
    var work = cacheResources(data.urls);
    event.waitUntil(work.then(function (count) {
      if (event.ports && event.ports[0]) {
        event.ports[0].postMessage({ ok: true, cached: count });
      }
    }));
  });

  self.addEventListener("fetch", function (event) {
    var request = event.request;
    if (!isCacheableRequest(request)) return;
    var responsePromise = self.caches.open(CACHE_NAME).then(function (cache) {
      return self.fetch(request).then(function (response) {
        if (response && response.ok && response.type === "basic" &&
            isAllowedUrl(response.url || request.url)) {
          var policy = (response.headers.get("Cache-Control") || "").toLowerCase();
          if (policy.indexOf("no-store") < 0 &&
              policy.indexOf("private") < 0) {
            return cache.put(request, response.clone()).then(function () {
              return trimCache(cache).then(function () { return response; });
            }).catch(function () { return response; });
          }
        }
        return response;
      }).catch(function () {
        return cache.match(request, { ignoreSearch: true }).then(function (cached) {
          if (cached) return cached;
          return new Response(
            "ApexVoidX offline: this static resource has not been cached yet.",
            { status: 503, headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "Cache-Control": "no-store"
            } }
          );
        });
      });
    }).catch(function () {
      return new Response(
        "ApexVoidX offline: static cache unavailable.",
        { status: 503, headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store"
        } }
      );
    });
    event.respondWith(responsePromise);
  });
})();
