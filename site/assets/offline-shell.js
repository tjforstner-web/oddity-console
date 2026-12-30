/* Registers the static app-shell service worker on first visit.
   User memory remains in localStorage/IndexedDB; this module only supplies
   same-origin static files so the app can be reopened after going offline. */
(function (root) {
  "use strict";
  if (!root || !root.navigator ||
      !("serviceWorker" in root.navigator) ||
      !root.document) return;

  var script = root.document.currentScript;
  if (!script || !script.src) return;

  var scriptUrl = new URL(script.src, root.location.href);
  var workerUrl = new URL("../sw.js", scriptUrl);
  var scopeUrl = new URL("../", scriptUrl);
  var api = root.ApexVoidXOfflineShell = {
    supported: true,
    state: "registering",
    reason: null,
    ready: null
  };

  function workerState(worker) {
    return worker ? String(worker.state || "unknown") +
      "@" + String(worker.scriptURL || "unknown") : "none";
  }
  function registrationState(registration) {
    return "scope=" + String(registration && registration.scope || "none") +
      "; installing=" + workerState(registration && registration.installing) +
      "; waiting=" + workerState(registration && registration.waiting) +
      "; active=" + workerState(registration && registration.active) +
      "; controller=" + workerState(root.navigator.serviceWorker.controller);
  }

  function staticResources() {
    var selectors = [
      "script[src]", "link[rel~='stylesheet'][href]",
      "link[rel='preload'][href]", "img[src]", "source[src]"
    ].join(",");
    var nodes = Array.prototype.slice.call(
      root.document.querySelectorAll(selectors));
    var resources = [];
    nodes.forEach(function (node) {
      var value = node.src || node.href;
      if (!value) return;
      try {
        var url = new URL(value, root.location.href);
        if (url.origin !== scopeUrl.origin ||
            url.pathname.indexOf(scopeUrl.pathname) !== 0) return;
        if (!/\.(?:css|js|mjs|html|svg|png|jpe?g|webp|gif|woff2?|ttf|otf|ico)$/i
            .test(url.pathname)) return;
        resources.push(url.href);
      } catch (ignored) { /* ignore malformed or cross-origin references */ }
    });
    return Array.from(new Set(resources)).slice(0, 100);
  }

  api.ready = root.navigator.serviceWorker.register(workerUrl.href, {
    scope: scopeUrl.pathname,
    updateViaCache: "none"
  }).then(function (registration) {
    var activationDeadline;
    var activeRegistration = new Promise(function (resolve) {
      var settled = false;
      activationDeadline = setTimeout(function () {
        if (settled) return;
        settled = true;
        api.reason = "service worker did not activate within 20 seconds; " +
          registrationState(registration);
        resolve(null);
      }, 20000);
      root.navigator.serviceWorker.ready.then(function (readyRegistration) {
        if (settled) return;
        settled = true;
        clearTimeout(activationDeadline);
        resolve(readyRegistration);
      });
    });
    return activeRegistration.then(function (readyRegistration) {
      var current = readyRegistration || registration;
      var worker = root.navigator.serviceWorker.controller ||
        current.active;
      if (!worker || typeof worker.postMessage !== "function") {
        api.state = "unavailable";
        if (!api.reason)
          api.reason = "service worker did not activate; " +
            registrationState(registration);
        return null;
      }
      worker.postMessage({
        type: "APEXVOIDX_CACHE_STATIC_RESOURCES",
        urls: staticResources()
      });
      api.state = "ready";
      return current;
    });
  }).catch(function (error) {
    api.state = "unavailable";
    api.reason = String(error && error.message || error).slice(0, 180);
    return null;
  });
})(typeof window !== "undefined" ? window : null);
