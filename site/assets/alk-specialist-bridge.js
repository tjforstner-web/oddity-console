"use strict";

/* Advanced/Experimental operational event adapter.
   Kept off the homepage Core bundle. ALK receives bounded metadata only;
   canonical content remains in its specialist store. */
(function (root) {
  function object(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }
  function count(value) {
    return Number.isSafeInteger(value) && value >= 0 ? Math.min(50000, value) : null;
  }
  function time(value) {
    return typeof value === "string" && value.length <= 40 &&
      Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : "unknown";
  }
  function id(prefix) {
    return prefix + ":" + Date.now().toString(36) + ":" +
      Math.random().toString(36).slice(2, 8);
  }
  var SPECIALISTS = Object.freeze({
    "unknowns-register": ["assess", "resolve", "export"],
    "prediction-ledger": ["lock", "import", "export"],
    "intelligence-signals": ["draft-save", "promote", "import", "export"],
    "scanner-history": ["import", "export", "clear"],
    "vault-store": ["import", "export"],
    "learning-governance": ["import", "export"],
    "native-store": ["export", "raw-preservation-export", "recovery-confirm",
      "package-validation", "restore-prepare", "restore-commit", "start-empty"],
    "beyond-frontier": ["save"],
    "possibility": ["save"],
    "superstructure": ["save"],
    "multiplication": ["save"]
  });
  var RECOVERY_OPS = [
    "logical-export", "raw-preservation-export", "package-validation",
    "restore-prepared", "restore-committed", "restore-refused",
    "preservation-export", "native-store-preservation"
  ];
  var RECOVERY_STATUS = ["success", "failure", "aborted", "raw-only", "refused"];
  var FAILURE_COMPONENTS = [
    "native-browsing", "owner-recovery", "intelligence-advanced-loader",
    "intelligence-experimental-loader", "github-actions-import"
  ];
  var FAILURE_CLASSES = [
    "input-validation", "dependency-unavailable", "execution-error",
    "module-exception", "storage-write", "module-load"
  ];

  function createAdapter(options) {
    options = object(options) ? options : {};
    var target = options.eventTarget || root;
    var capture = options.capture;
    var attached = false;
    function commit(record) {
      if (typeof capture !== "function")
        return { ok: false, reason: "active ALK capture is unavailable" };
      try { return capture(record); }
      catch (_) { return { ok: false, reason: "ALK capture failed" }; }
    }
    function handleFailure(event) {
      var d = object(event && event.detail) ? event.detail : {};
      var component = d.component, phase = d.phase, failureClass = d.failureClass;
      if (FAILURE_COMPONENTS.indexOf(component) < 0 ||
          typeof phase !== "string" || !/^[A-Za-z0-9._:-]{1,60}$/.test(phase) ||
          FAILURE_CLASSES.indexOf(failureClass) < 0) return { ok: false };
      return commit({
        id: id("component-failure"), category: "failure",
        title: "Component operation did not complete",
        detail: "Component " + component + "; phase " + phase +
          "; class " + failureClass + ". Raw error text and user content omitted.",
        component: component,
        tags: ["component-failure", "phase:" + phase, "class:" + failureClass],
        outcome: ["execution-error", "module-exception", "storage-write",
          "module-load"].indexOf(failureClass) >= 0 ? "failure" : "neutral"
      });
    }
    function handleRecovery(event) {
      var d = object(event && event.detail) ? event.detail : {};
      if (d.origin !== "native-core" ||
          RECOVERY_OPS.indexOf(d.operation) < 0 ||
          RECOVERY_STATUS.indexOf(d.status) < 0) return { ok: false };
      var components = d.componentCount === undefined ? 0 : count(d.componentCount);
      var records = d.recordCount === undefined ? 0 : count(d.recordCount);
      if (components === null || records === null ||
          components > 100 || records > 50000) return { ok: false };
      var outcome = d.status === "success" ? "success"
        : ["failure", "refused"].indexOf(d.status) >= 0 ? "failure" : "neutral";
      return commit({
        id: id("owner-recovery"), category: "recovery",
        title: "Owner recovery operation recorded",
        detail: "Operation " + d.operation + "; status " + d.status +
          "; component count " + components + "; record count " + records +
          ". Package contents, IDs, raw bytes and error text are excluded.",
        component: "owner-recovery",
        tags: ["owner-recovery", "operation:" + d.operation, "status:" + d.status],
        outcome: outcome
      });
    }
    function handleSpecialist(event) {
      var d = object(event && event.detail) ? event.detail : {};
      var allowed = SPECIALISTS[d.specialist];
      if (d.origin !== "native-core" || !allowed ||
          allowed.indexOf(d.operation) < 0 ||
          ["success", "failure", "aborted"].indexOf(d.status) < 0)
        return { ok: false };
      var records = d.recordCount === undefined ? 0 : count(d.recordCount);
      var changed = d.changedCount === undefined ? 0 : count(d.changedCount);
      if (records === null || changed === null) return { ok: false };
      var outcome = d.status === "success" ? "success"
        : d.status === "failure" ? "failure" : "neutral";
      return commit({
        id: id("specialist-operation"), category: outcome === "failure"
          ? "failure" : "operation",
        title: "Specialist operation recorded",
        detail: "Specialist " + d.specialist + "; operation " + d.operation +
          "; status " + d.status + "; record count " + records +
          "; changed count " + changed +
          ". Claims, evidence, URLs, record IDs and error text remain in the specialist store.",
        component: d.specialist,
        tags: ["specialist-operation", "specialist:" + d.specialist,
          "operation:" + d.operation, "status:" + d.status],
        outcome: outcome
      });
    }
    function handleNativeStore(event) {
      var d = object(event && event.detail) ? event.detail : {};
      if (d.origin !== "native-core" || d.aiUsed !== false)
        return { ok: false };
      return commit({
        id: id("native-store-record"), category: "investigation",
        title: "Native Store investigation created",
        detail: "A native-core owner-entered record was created at " +
          time(d.createdAt) + "; AI used false. Record IDs, titles, claims, " +
          "sources, locators and evidence remain in Native Store.",
        component: "native-store",
        tags: ["native-store", "record-created", "ai-free"],
        outcome: "neutral"
      });
    }
    function attach() {
      if (attached || !target || typeof target.addEventListener !== "function")
        return { attached: attached };
      target.addEventListener("apexvoidx-component-failure", handleFailure);
      target.addEventListener("apexvoidx-recovery-operation-recorded", handleRecovery);
      target.addEventListener("apexvoidx-specialist-operation-recorded", handleSpecialist);
      target.addEventListener("apexvoidx-native-store-recorded-g07", handleNativeStore);
      attached = true;
      return { attached: true };
    }
    return {
      attach: attach,
      handleFailure: handleFailure,
      handleRecovery: handleRecovery,
      handleSpecialist: handleSpecialist,
      handleNativeStore: handleNativeStore
    };
  }

  function bind() {
    if (!root || !root.ApexActiveExperienceBridge ||
        typeof root.ApexActiveExperienceBridge.capture !== "function") return false;
    var adapter = createAdapter({
      eventTarget: root,
      capture: root.ApexActiveExperienceBridge.capture
    });
    var result = adapter.attach();
    root.ApexALKSpecialistBridge = adapter;
    return result.attached;
  }

  var api = { createAdapter: createAdapter, bind: bind };
  if (root) root.ApexALKSpecialistBridgeAPI = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) bind();
})(typeof window !== "undefined" ? window : globalThis);
