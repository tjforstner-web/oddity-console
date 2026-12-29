(function () {
  "use strict";

  /* The Signals + Vault surface is the page's core path. Advanced and
     experimental engines are loaded only when their native disclosure
     is opened. A failed optional script is reported locally and never
     prevents the core page from initializing. */
  var advanced = [
    "aci.js",
    "hode.js",
    "competitive-engine.js",
    "ce-assessment-store.js",
    "unknowns-register.js",
    "competitive-engine-ui.js",
    "prediction-ledger.js",
    "resolution-due-queue.js",
    "resolution-due-queue-ui.js",
    "prediction-ledger-ui.js",
    "core-schema.js",
    "domain-adapters.js",
    "platform-flow.js",
    "platform-ui.js"
  ];

  var experimental = [
    "beyond-frontier.js",
    "superstructure.js",
    "multiplication.js",
    "possibility.js",
    "runtime.js",
    "resilience.js",
    "native-browsing.js",
    "native-intelligence.js",
    "native-intelligence-ui.js",
    "native-store.js",
    "native-store-ui.js",
    "stewardship.js",
    "stewardship-ui.js",
    "learning-experiment.js",
    "three-role.js",
    "three-role-store.js",
    "human-audit-labelling.js",
    "evaluation-ui.js",
    "human-audit-ui.js"
  ];

  var loaded = Object.create(null);
  var pending = Object.create(null);

  function loadOne(name) {
    if (loaded[name]) return Promise.resolve(true);
    if (pending[name]) return pending[name];

    pending[name] = new Promise(function (resolve) {
      var script = document.createElement("script");
      script.src = "../assets/" + name;
      script.async = false;
      script.addEventListener("load", function () {
        loaded[name] = true;
        delete pending[name];
        resolve(true);
      }, { once: true });
      script.addEventListener("error", function () {
        delete pending[name];
        script.remove();
        resolve(false);
      }, { once: true });
      document.head.appendChild(script);
    });
    return pending[name];
  }

  function loadList(names) {
    var failures = [];
    return names.reduce(function (chain, name) {
      return chain.then(function () {
        return loadOne(name).then(function (ok) {
          if (!ok) failures.push(name);
        });
      });
    }, Promise.resolve()).then(function () {
      return failures;
    });
  }

  var advancedPromise = null;
  function ensureAdvanced() {
    if (!advancedPromise) {
      advancedPromise = loadList(advanced).then(function (failures) {
        return { failures: failures, complete: failures.length === 0 };
      });
    }
    return advancedPromise;
  }

  var experimentalPromise = null;
  function ensureExperimental() {
    if (!experimentalPromise) {
      experimentalPromise = ensureAdvanced().then(function (advancedResult) {
        return loadList(experimental).then(function (failures) {
          return {
            failures: advancedResult.failures.concat(failures),
            complete: advancedResult.complete && failures.length === 0
          };
        });
      });
    }
    return experimentalPromise;
  }

  function bindDisclosure(details) {
    var group = details.getAttribute("data-load-group");
    var status = document.getElementById(details.getAttribute("data-status-id"));
    if (!group || !status) return;

    details.addEventListener("toggle", function () {
      if (!details.open || details.dataset.loadAttempt === "loading") return;
      details.dataset.loadAttempt = "loading";
      status.textContent = group === "advanced"
        ? "Loading Advanced tools; Core remains available."
        : "Loading Experimental tools and their prerequisites; Core remains available.";

      var task = group === "advanced"
        ? ensureAdvanced() : ensureExperimental();

      return task.then(function (result) {
        details.dataset.loadAttempt = "complete";
        if (result.complete) {
          status.textContent = group === "advanced"
            ? "Advanced tools loaded. Their evidence and maturity limits remain in force."
            : "Experimental tools loaded. Mechanism-only and experimental results cannot change the Core grade or publish.";
        } else {
          details.dataset.loadAttempt = "";
          status.textContent =
            "Some optional modules did not load: " + result.failures.join(", ") +
            ". Core Signals, Evidence and Vault remain available. Close and reopen this section to retry.";
        }
      }).catch(function (error) {
        details.dataset.loadAttempt = "";
        status.textContent =
          "Optional module loading failed: " + String(error && error.message || error) +
          ". Core remains available.";
      });
    });
  }

  Array.prototype.forEach.call(
    document.querySelectorAll("details[data-load-group]"),
    bindDisclosure
  );

  window.ApexIntelligenceProgressive = {
    loadAdvanced: ensureAdvanced,
    loadExperimental: ensureExperimental,
    loadedScripts: function () { return Object.keys(loaded); }
  };
})();
