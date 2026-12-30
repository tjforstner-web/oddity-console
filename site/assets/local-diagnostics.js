/* APEXVOIDX local diagnostics v1.
   Owner-triggered, read-only, privacy-minimized health report.
   It reads only an explicit allowlist of known local-store keys.
   It never exports raw records, claims, evidence, URLs, tokens, or storage bytes.
   Report generation does not write, repair, quarantine, migrate, or send data. */
(function (root) {
  "use strict";

  var SPEC = Object.freeze({
    version: "avx-local-diagnostics-v1",
    reportSchema: "apexvoidx-local-diagnostics",
    appVersion: "1.0.0",
    releaseState: "unreleased-candidate"
  });
  var KEYS = Object.freeze({
    alk: "apexvoidx-learning-kernel-v2",
    alkQuarantine: "apexvoidx-learning-kernel-v2-quarantine",
    native: "apexvoidx.native-store.v1",
    nativeQuarantine: "apexvoidx.native-store.v1.quarantine.v1",
    nativeLock: "apexvoidx.native-store.v1.quarantine-lock.v1",
    vaultLog: "apexvoidx-vault-event-log-v1",
    vaultProjection: "oddity-intelligence-vault-v1",
    vaultQuarantinePrefix: "apexvoidx-vault-event-log-v1.projection-quarantine.",
    clr: "apexvoidx-clr-ledger-v1",
    clrQuarantine: "apexvoidx-clr-ledger-v1-quarantine",
    clrPendingQuarantine: "apexvoidx-clr-ledger-v1-pending-quarantine",
    queue: "apexvoidx-experience-bridge-v1",
    queueQuarantine: "apexvoidx-experience-bridge-v1-quarantine"
  });
  var ALK_CATEGORIES = Object.freeze(["scan", "investigation", "development",
    "bug", "bug-fix", "security-audit", "performance", "failure", "success",
    "user-correction", "evaluation", "audio", "offline", "near-failure",
    "recovery", "operation"]);
  var ALK_OUTCOMES = Object.freeze(["success", "failure", "near-failure", "neutral"]);
  var VAULT_TYPES = [
    "vault.initialized", "vault.legacy-baseline-imported", "claim-filed",
    "outcome-recorded", "regrade-recorded", "vault.import-committed",
    "record-snapshot-upserted"
  ];

  function isObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }
  function safeInteger(value) {
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  }
  function stable(value) {
    if (value === null || typeof value !== "object") return JSON.stringify(value);
    if (Array.isArray(value))
      return "[" + value.map(stable).join(",") + "]";
    return "{" + Object.keys(value).sort().map(function (key) {
      return JSON.stringify(key) + ":" + stable(value[key]);
    }).join(",") + "}";
  }
  function fnv1a(value) {
    var hash = 0x811c9dc5;
    value = String(value);
    for (var i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return ("0000000" + hash.toString(16)).slice(-8);
  }
  function readRaw(storage, key) {
    try {
      var value = storage.getItem(key);
      return { state: value === null || value === undefined ? "absent" : "present",
        value: value === undefined ? null : value };
    } catch (_) {
      return { state: "unavailable", value: null };
    }
  }
  function parseStored(entry) {
    if (entry.state !== "present") return { state: entry.state, value: null };
    try { return { state: "present", value: JSON.parse(entry.value) }; }
    catch (_) { return { state: "invalid-json", value: null }; }
  }
  function countPrefix(storage, prefix) {
    try {
      if (!Number.isSafeInteger(storage.length) ||
          typeof storage.key !== "function") return null;
      var count = 0;
      for (var i = 0; i < storage.length; i++) {
        var key = storage.key(i);
        if (typeof key === "string" && key.indexOf(prefix) === 0) count++;
      }
      return count;
    } catch (_) { return null; }
  }
  function nativeRecordValid(record) {
    if (!isObject(record) || record.origin !== "native-core" ||
        record.aiUsed !== false || !isObject(record.provenance)) return false;
    var p = record.provenance;
    var canonical = [
      record.id, record.title, record.claim, record.createdAt,
      record.origin, p.source, p.locator, p.capturedAt
    ].map(function (part) { return String(part == null ? "" : part); }).join("|");
    return record.integrity === fnv1a(canonical);
  }
  function verifyVaultLog(log, hode) {
    if (!isObject(log) || log.schema !== "apexvoidx-vault-event-log" ||
        log.version !== 1 || !Array.isArray(log.events) ||
        log.events.length > 20000 || log.length !== log.events.length ||
        typeof log.head !== "string") return false;
    if (!hode || typeof hode.sha256Hex !== "function") return null;
    var previous = "genesis";
    var ids = Object.create(null);
    var idempotency = Object.create(null);
    try {
      for (var i = 0; i < log.events.length; i++) {
        var event = log.events[i];
        if (!isObject(event) || event.schema !== "apexvoidx-vault-event" ||
            event.seq !== i + 1 || typeof event.id !== "string" ||
            !event.id || ids[event.id] || VAULT_TYPES.indexOf(event.type) < 0 ||
            typeof event.at !== "string" || !Number.isFinite(Date.parse(event.at)) ||
            (event.recordId !== null && typeof event.recordId !== "string") ||
            !isObject(event.payload) || event.previousHash !== previous ||
            typeof event.hash !== "string" ||
            (event.idempotencyKey !== null &&
              typeof event.idempotencyKey !== "string")) return false;
        var unsigned = JSON.parse(JSON.stringify(event));
        delete unsigned.hash;
        if (hode.sha256Hex(stable(unsigned)) !== event.hash) return false;
        ids[event.id] = true;
        if (event.idempotencyKey) {
          if (idempotency[event.idempotencyKey]) return false;
          idempotency[event.idempotencyKey] = true;
        }
        previous = event.hash;
      }
      return log.head === previous;
    } catch (_) { return false; }
  }
  function normalizedStoreState(entry, parsed) {
    if (entry.state !== "present") return entry.state;
    return parsed.state === "invalid-json" ? "invalid-json" : "present";
  }

  function createReport(options) {
    options = isObject(options) ? options : {};
    var storage = options.storage || null;
    var hode = options.hode || (root && root.ApexHODE);
    var learningKernel = options.learningKernel || (root && root.ApexLearningKernel);
    var resilience = options.resilience || (root && root.ApexResilience);
    var now = typeof options.now === "function" ? options.now : function () {
      return new Date().toISOString();
    };
    var report = {
      schema: SPEC.reportSchema,
      schemaVersion: 1,
      generatedAt: now(),
      app: {
        name: "ApexVoidX Oddity Console",
        version: SPEC.appVersion,
        releaseState: SPEC.releaseState
      },
      privacy: {
        collection: "owner-triggered local inspection",
        networkRequests: false,
        telemetry: false,
        backgroundCollection: false,
        rawRecordsIncluded: false,
        claimOrEvidenceTextIncluded: false,
        sourceUrlsIncluded: false,
        credentialsOrStorageBytesIncluded: false,
        writesOrRepairsPerformed: false
      },
      storage: {
        localStorage: storage && typeof storage.getItem === "function"
          ? "read-only inspection available" : "unavailable",
        writeCapability: "not tested; diagnostics are read-only",
        quota: { state: "not-collected" }
      },
      stores: {},
      lastLocalOperation: { state: "not-available" },
      verification: {
        localChecks: "completed",
        automatedCi: "not embedded; consult the exact-head workflow run",
        productionReleaseGate: "not verified by this report",
        note: "This local report is not a penetration test, independent audit, or release approval."
      }
    };
    if (!storage || typeof storage.getItem !== "function") {
      report.storage.localStorage = "unavailable";
      report.verification.localChecks = "partial";
      report.stores = {
        learningKernel: { state: "unavailable" },
        nativeStore: { state: "unavailable" },
        vaultJournal: { state: "unavailable" },
        operationalLedger: { state: "unavailable" },
        experienceQueue: { state: "unavailable" }
      };
      return report;
    }

    /* ALK: validate from the supplied raw snapshot using the pure verifier.
       No store load() is called, because the live loader may quarantine on read. */
    var alkRaw = readRaw(storage, KEYS.alk);
    var alk = parseStored(alkRaw);
    var alkState = normalizedStoreState(alkRaw, alk);
    var alkVerified = null;
    if (alk.state === "present" && isObject(alk.value) &&
        learningKernel && typeof learningKernel.createKernel === "function") {
      try {
        var verifier = learningKernel.createKernel({
          storage: { getItem: function () { return null; } },
          hode: hode
        });
        if (typeof verifier.verifyExport === "function")
          alkVerified = verifier.verifyExport(alk.value);
      } catch (_) { alkVerified = null; }
    }
    var alkEvents = isObject(alk.value) && Array.isArray(alk.value.events)
      ? alk.value.events : null;
    var alkLast = alkEvents && alkEvents.length ? alkEvents[alkEvents.length - 1] : null;
    report.stores.learningKernel = {
      state: alkState,
      schemaVersion: isObject(alk.value) && alk.value.version === "alk-v2"
        ? "alk-v2" : (alk.state === "present" ? "unknown" : null),
      eventCount: alkEvents ? alkEvents.length : null,
      chain: alkVerified === null ? "not-verified"
        : (alkVerified.ok === true ? "valid" : "invalid"),
      quarantinePresent: readRaw(storage, KEYS.alkQuarantine).state === "present"
    };
    /* Never echo caller-controlled strings from local storage into diagnostics.
       Include the last event only after chain verification and strict enum/date
       normalization; damaged JSON metadata is treated as untrusted input. */
    if (alkVerified && alkVerified.ok === true && isObject(alkLast) &&
        ALK_OUTCOMES.indexOf(alkLast.outcome) >= 0 &&
        ALK_CATEGORIES.indexOf(alkLast.category) >= 0 &&
        typeof alkLast.at === "string" && Number.isFinite(Date.parse(alkLast.at))) {
      report.lastLocalOperation = {
        state: "recorded",
        category: alkLast.category,
        outcome: alkLast.outcome,
        at: new Date(alkLast.at).toISOString()
      };
    }

    /* Native Store: inspect array shape + its existing FNV integrity tags.
       No recovery adapter is instantiated; it can quarantine as a side effect. */
    var nativeRaw = readRaw(storage, KEYS.native);
    var native = parseStored(nativeRaw);
    var nativeRecords = Array.isArray(native.value) ? native.value : null;
    var nativeValid = nativeRecords
      ? nativeRecords.filter(nativeRecordValid).length : null;
    report.stores.nativeStore = {
      state: normalizedStoreState(nativeRaw, native),
      schemaVersion: "native-store-record-v1",
      recordCount: nativeRecords ? nativeRecords.length : null,
      integrityValidCount: nativeValid,
      integrityInvalidCount: nativeRecords ? nativeRecords.length - nativeValid : null,
      quarantineCount: countPrefix(storage, KEYS.nativeQuarantine),
      quarantineLockPresent: readRaw(storage, KEYS.nativeLock).state === "present"
    };

    /* Vault journal: independently re-check the SHA-256 event chain only.
       Projection replay/equality is deliberately not run: the store verifier's
       ensure() path may repair state, which a diagnostic must never do. */
    var vaultRaw = readRaw(storage, KEYS.vaultLog);
    var vault = parseStored(vaultRaw);
    var vaultEvents = isObject(vault.value) && Array.isArray(vault.value.events)
      ? vault.value.events : null;
    var vaultChain = vault.state === "present"
      ? verifyVaultLog(vault.value, hode) : null;
    var projectionRaw = readRaw(storage, KEYS.vaultProjection);
    var projection = parseStored(projectionRaw);
    report.stores.vaultJournal = {
      state: normalizedStoreState(vaultRaw, vault),
      schemaVersion: isObject(vault.value) && vault.value.version === 1 &&
        vault.value.schema === "apexvoidx-vault-event-log" ? "v1"
        : (vault.state === "present" ? "unknown" : null),
      eventCount: vaultEvents ? vaultEvents.length : null,
      chain: vault.state !== "present" ? "not-present"
        : (vaultChain === null ? "not-verified" : (vaultChain ? "valid" : "invalid")),
      projectionState: normalizedStoreState(projectionRaw, projection),
      projectionRecordCount: Array.isArray(projection.value) ? projection.value.length : null,
      projectionComparison: "not-run-read-only",
      quarantineCount: countPrefix(storage, KEYS.vaultQuarantinePrefix)
    };

    /* CLR ledger import is into a fresh in-memory verifier only. It cannot
       touch the live localStorage key and returns normalized pass/fail data. */
    var clrRaw = readRaw(storage, KEYS.clr);
    var clr = parseStored(clrRaw);
    var clrEvents = isObject(clr.value) && Array.isArray(clr.value.events)
      ? clr.value.events : null;
    var clrVerified = null;
    if (clr.state === "present" && resilience &&
        typeof resilience.createLedger === "function") {
      try {
        var memoryLedger = resilience.createLedger();
        if (typeof memoryLedger.importState === "function")
          clrVerified = memoryLedger.importState(clr.value);
      } catch (_) { clrVerified = null; }
    }
    var lessons = isObject(clr.value) && isObject(clr.value.lessons)
      ? Object.keys(clr.value.lessons).length : null;
    report.stores.operationalLedger = {
      state: normalizedStoreState(clrRaw, clr),
      schemaVersion: isObject(clr.value) && clr.value.version === "clr-v1"
        ? "clr-v1" : (clr.state === "present" ? "unknown" : null),
      eventCount: clrEvents ? clrEvents.length : null,
      lessonCount: lessons,
      chain: clr.state !== "present" ? "not-present"
        : (clrVerified === null ? "not-verified"
          : (clrVerified.ok === true ? "valid" : "invalid")),
      quarantinePresent:
        readRaw(storage, KEYS.clrQuarantine).state === "present" ||
        readRaw(storage, KEYS.clrPendingQuarantine).state === "present"
    };

    var queueRaw = readRaw(storage, KEYS.queue);
    var queue = parseStored(queueRaw);
    var queueEvents = isObject(queue.value) && Array.isArray(queue.value.events)
      ? queue.value.events : null;
    report.stores.experienceQueue = {
      state: normalizedStoreState(queueRaw, queue),
      schemaVersion: isObject(queue.value) && queue.value.version === "seb-v2"
        ? "seb-v2" : (queue.state === "present" ? "unknown" : null),
      pendingEventCount: queueEvents ? queueEvents.length : null,
      quarantinePresent: readRaw(storage, KEYS.queueQuarantine).state === "present"
    };

    var checked = [
      report.stores.learningKernel.chain,
      report.stores.nativeStore.state === "present"
        ? (report.stores.nativeStore.integrityInvalidCount === 0 ? "valid" : "invalid")
        : report.stores.nativeStore.state,
      report.stores.vaultJournal.chain,
      report.stores.operationalLedger.chain
    ];
    report.verification.storeChecks = {
      valid: checked.filter(function (state) { return state === "valid"; }).length,
      invalid: checked.filter(function (state) { return state === "invalid"; }).length,
      notVerifiedOrAbsent: checked.filter(function (state) {
        return state !== "valid" && state !== "invalid";
      }).length
    };
    return report;
  }

  function addQuotaEstimate(report, storageManager) {
    if (!report || !report.storage) return Promise.resolve(report);
    if (!storageManager || typeof storageManager.estimate !== "function") {
      report.storage.quota = { state: "unavailable" };
      return Promise.resolve(report);
    }
    return Promise.resolve().then(function () {
      return storageManager.estimate();
    }).then(function (estimate) {
      estimate = isObject(estimate) ? estimate : {};
      report.storage.quota = {
        state: "available",
        usageBytes: safeInteger(estimate.usage),
        quotaBytes: safeInteger(estimate.quota)
      };
      return report;
    }).catch(function () {
      report.storage.quota = { state: "unavailable" };
      return report;
    });
  }

  function bindUI() {
    if (!root || !root.document) return false;
    var generate = root.document.getElementById("local-diagnostics-generate");
    var preview = root.document.getElementById("local-diagnostics-preview");
    var consent = root.document.getElementById("local-diagnostics-consent");
    var exportButton = root.document.getElementById("local-diagnostics-export");
    var status = root.document.getElementById("local-diagnostics-status");
    if (!generate || !preview || !consent || !exportButton || !status) return false;
    var currentReport = null;
    exportButton.disabled = true;
    generate.addEventListener("click", function () {
      currentReport = null;
      consent.checked = false;
      exportButton.disabled = true;
      status.textContent = "Inspecting allowlisted local metadata only…";
      try {
        var report = createReport({
          storage: root.localStorage,
          hode: root.ApexHODE,
          learningKernel: root.ApexLearningKernel,
          resilience: root.ApexResilience
        });
        var storageManager = root.navigator && root.navigator.storage;
        addQuotaEstimate(report, storageManager).then(function (ready) {
          currentReport = ready;
          preview.textContent = JSON.stringify(ready, null, 2);
          status.textContent = "Preview generated locally. No records were changed or exported.";
        });
      } catch (_) {
        status.textContent = "Diagnostics could not be generated. No data was changed.";
      }
    });
    consent.addEventListener("change", function () {
      exportButton.disabled = !(currentReport && consent.checked === true);
    });
    exportButton.addEventListener("click", function () {
      if (!currentReport || consent.checked !== true) {
        status.textContent = "Export requires a generated preview and explicit confirmation.";
        return;
      }
      try {
        var blob = new Blob([JSON.stringify(currentReport, null, 2)],
          { type: "application/json" });
        var url = root.URL.createObjectURL(blob);
        var anchor = root.document.createElement("a");
        anchor.href = url;
        anchor.download = "apexvoidx-local-diagnostics.json";
        root.document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        root.setTimeout(function () { root.URL.revokeObjectURL(url); }, 1000);
        status.textContent = "Redacted diagnostics report handed to the browser download flow.";
      } catch (_) {
        status.textContent = "Export failed. The preview remains local and no store was changed.";
      }
    });
    return true;
  }

  var api = {
    SPEC: SPEC,
    createReport: createReport,
    addQuotaEstimate: addQuotaEstimate,
    bindUI: bindUI
  };
  root.ApexLocalDiagnostics = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) bindUI();
})(typeof window !== "undefined" ? window : globalThis);
