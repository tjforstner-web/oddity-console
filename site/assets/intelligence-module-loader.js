(function (root) {
  "use strict";
  var document = root.document;
  if (!document) return;

  var groups = {
    advanced: [
      "github-ci-import.js",
      "github-review-import.js",
      "scanner-history-transfer.js",
      "native-store.js",
      "recovery-package.js"
    ],
    experimental: [
      "native-browsing.js",
      "beyond-frontier.js",
      "superstructure.js",
      "multiplication.js",
      "possibility.js",
      "runtime.js",
      "competitive-engine.js",
      "unknowns-register.js",
      "competitive-engine-ui.js",
      "prediction-ledger.js",
      "prediction-ledger-ui.js",
      "native-evaluation.js",
      "native-intelligence.js",
      "native-intelligence-ui.js",
      "native-store-ui.js",
      "stewardship.js",
      "stewardship-ui.js"
    ]
  };
  var loaded = Object.create(null);
  var pending = Object.create(null);
  var completed = { advanced: false, experimental: false };

  function status(id, message) {
    var el = document.getElementById(id);
    if (el) el.textContent = message;
  }
  function recordFailure(group, file, error) {
    var detail = {
      component: "intelligence-" + group + "-loader",
      phase: "load-" + file,
      failureClass: "module-load"
    };
    try {
      if (typeof root.dispatchEvent === "function" && typeof root.CustomEvent === "function")
        root.dispatchEvent(new root.CustomEvent("apexvoidx-component-failure", { detail: detail }));
    } catch (_) {}
    return new Error(file + ": " + String(error && error.message || error || "load failed"));
  }
  function loadFile(file, group) {
    if (loaded[file]) return Promise.resolve();
    if (pending[file]) return pending[file];
    pending[file] = new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      var nativeInit = null;
      var originalAddEventListener = null;
      if (file === "native-browsing.js" &&
          document.readyState !== "loading") {
        /* This legacy, hash-pinned module registers its UI initializer on
           DOMContentLoaded. When loaded by a disclosure after DOMContentLoaded,
           capture only the listener registered while this exact script is
           executing, then invoke it after script load. Other document event
           registrations remain untouched. The pinned source file is not
           edited or re-hashed. */
        originalAddEventListener = document.addEventListener;
        document.addEventListener = function (type, listener, options) {
          /* A dynamically inserted classic script can expose null for
             document.currentScript in some browser scheduling contexts.
             This wrapper is active only while native-browsing.js is the one
             sequential script being evaluated, so capture its first
             DOMContentLoaded initializer without relying on currentScript. */
          if (type === "DOMContentLoaded" &&
              typeof listener === "function" && nativeInit === null) {
            nativeInit = listener;
            return;
          }
          return originalAddEventListener.call(this, type, listener, options);
        };
      }
      function restoreDocumentListener() {
        if (originalAddEventListener &&
            document.addEventListener !== originalAddEventListener) {
          document.addEventListener = originalAddEventListener;
        }
      }
      script.src = "../assets/" + file;
      script.async = false;
      script.dataset.lazyModule = group;
      script.onload = function () {
        restoreDocumentListener();
        try {
          if (file === "native-browsing.js" && document.readyState !== "loading" &&
              typeof nativeInit !== "function")
            throw new Error("Native Browsing DOMContentLoaded initializer was not captured.");
          if (nativeInit) nativeInit.call(document);
          loaded[file] = true;
          delete pending[file];
          resolve();
        } catch (error) {
          delete pending[file];
          reject(recordFailure(group, file, error));
        }
      };
      script.onerror = function () {
        restoreDocumentListener();
        delete pending[file];
        reject(recordFailure(group, file, new Error("local asset request failed")));
      };
      document.head.appendChild(script);
    });
    return pending[file];
  }
  function loadList(name) {
    var chain = Promise.resolve();
    groups[name].forEach(function (file) {
      chain = chain.then(function () { return loadFile(file, name); });
    });
    return chain.then(function () {
      completed[name] = true;
      return { ok: true, loaded: groups[name].slice() };
    }, function (error) {
      throw recordFailure(name, "bundle", error);
    });
  }
  function loadAdvanced() {
    if (completed.advanced) return Promise.resolve({ ok: true });
    if (pending.advanced) return pending.advanced;
    status("advanced-load-status", "Loading optional Advanced modules…");
    pending.advanced = loadList("advanced").then(function (result) {
      status("advanced-load-status", "Advanced modules ready. Core Loop remains independent of their availability.");
      return result;
    }).catch(function (error) {
      status("advanced-load-status", "Advanced modules unavailable: " +
        String(error.message || error) + ". Core Loop and Vault remain available.");
      throw error;
    }).finally(function () { delete pending.advanced; });
    return pending.advanced;
  }
  function loadExperimental() {
    if (completed.experimental) return Promise.resolve({ ok: true });
    if (pending.experimental) return pending.experimental;
    status("experimental-load-status", "Loading isolated Experimental modules…");
    pending.experimental = loadAdvanced().then(function () {
      return loadList("experimental");
    }).then(function (result) {
      if (root.ApexVoidXIntelligenceUI) {
        root.ApexVoidXIntelligenceUI.initializeRuntimeControls();
        root.ApexVoidXIntelligenceUI.refresh();
      }
      status("experimental-load-status", "Experimental modules ready. Outputs are advisory/mechanism-only and cannot alter Core grades, Vault records, approvals or publication.");
      return result;
    }).catch(function (error) {
      status("experimental-load-status", "Experimental modules unavailable: " +
        String(error.message || error) + ". Core Loop remains available.");
      throw error;
    }).finally(function () { delete pending.experimental; });
    return pending.experimental;
  }

  var advanced = document.getElementById("advanced-layer");
  var experimental = document.getElementById("experimental-layer");
  if (advanced) advanced.addEventListener("toggle", function () {
    if (advanced.open) loadAdvanced().catch(function () {});
  });
  if (experimental) experimental.addEventListener("toggle", function () {
    if (experimental.open) loadExperimental().catch(function () {});
  });

  /* Preserve the previously owner-enabled auto-initiate contract. Only
     profiles with explicit, previously stored authority preload Native
     Browsing and its recovery dependencies; default profiles fetch nothing. */
  try {
    var raw = root.localStorage && root.localStorage.getItem("apexvoidx-native-browsing-v2");
    var state = raw ? JSON.parse(raw) : null;
    if (state && (state.enabled === true || state.autoInitiate === true))
      loadAdvanced().catch(function () {});
  } catch (_) {}

  /* A direct hash into a disclosure opens and loads its parent layer. */
  if (root.location && root.location.hash) {
    var target = document.getElementById(decodeURIComponent(root.location.hash.slice(1)));
    var layer = target && target.closest ? target.closest("details.intelligence-layer") : null;
    if (layer) {
      layer.open = true;
      if (layer.id === "advanced-layer") loadAdvanced().catch(function () {});
      if (layer.id === "experimental-layer") loadExperimental().catch(function () {});
    }
  }

  root.ApexVoidXIntelligenceModuleLoader = {
    loadAdvanced: loadAdvanced,
    loadExperimental: loadExperimental,
    status: function () {
      return { advanced: completed.advanced, experimental: completed.experimental,
        loadedFiles: Object.keys(loaded).sort() };
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
