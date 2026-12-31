/* APEXVOIDX Owner Recovery Package v1.
   Wraps named component-native backups; it does not snapshot arbitrary
   browser storage. Imports are monotonic/merge-only and wrapped in a
   known-key snapshot rollback. Native Browsing is de-privileged on import.
   A damaged Native Store is preserved byte-for-byte for its dedicated
   human-reviewed recovery workflow; it is never silently replaced. */
(function (root) {
  "use strict";
  var FORMAT = "apexvoidx-owner-recovery-package";
  var VERSION = 1;
  var MAX_BYTES = 20 * 1024 * 1024;
  var EVENT_LOG_KEY = "apexvoidx-vault-event-log-v1";
  var TRANSACTION_KEY = "apexvoidx-owner-recovery-transaction-v1";
  var TRANSACTION_FORMAT = "apexvoidx-owner-recovery-transaction";
  var MANAGED_BASES = [
    "oddity-intelligence-vault-v1",
    EVENT_LOG_KEY,
    "oddity-learning-v1",
    "apexvoidx.aci.v1",
    "apexvoidx-learning-kernel-v2",
    "apexvoidx-learning-kernel-v1",
    "apexvoidx-learning-governance-v2",
    "apexvoidx-learning-governance-v1",
    "apexvoidx-clr-ledger-v1",
    "apexvoidx-clr-pin-v1",
    "apexvoidx-clr-ledger-v1-pending",
    "apexvoidx-clr-ledger-v1-quarantine",
    "apexvoidx-clr-ledger-v1-pending-quarantine",
    "apexvoidx-experience-bridge-v1",
    "apexvoidx-experience-bridge-v1-quarantine",
    "apexvoidx-native-browsing-v2",
    "oddity-intelligence-signals-v1",
    "oddity-console-scanner-history-v1",
    "apexvoidx.native-store.v1"
  ];
  var EXCLUSIONS = [
    "Logical Native Browsing restore removes running/enabled authority, auto-initiate, leases and pending network intents. The exact-byte preservation-only section intentionally retains the original raw value of its named Native Browsing key and is never auto-restored.",
    "Published Intelligence signals; the repository data file remains authoritative and is not copied into local drafts.",
    "Service-worker cache, temporary UI state, computed views and in-memory-only values.",
    "Browser cookies, passwords, browser-profile credentials, sessionStorage and unrelated localStorage keys are not enumerated. User-entered content already present in named ApexVoidX stores may be included; treat recovery files as sensitive.",
    "External websites, provider accounts, GitHub private data, test logs, artifacts and remote files."
  ];

  function isObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }
  function json(value) {
    return JSON.stringify(value);
  }
  function byteLength(text) {
    if (typeof TextEncoder !== "undefined")
      return new TextEncoder().encode(text).length;
    return unescape(encodeURIComponent(text)).length;
  }
  function errorText(error) {
    return String(error && error.message || error || "unknown recovery error").slice(0, 300);
  }
  function ownCopy(value) {
    return JSON.parse(JSON.stringify(value));
  }
  function withoutChecksum(bundle) {
    var copy = {};
    Object.keys(bundle).forEach(function (key) {
      if (key !== "checksum") copy[key] = bundle[key];
    });
    return copy;
  }
  function isManagedKey(key) {
    return MANAGED_BASES.some(function (base) {
      return key === base || key.indexOf(base + ".quarantine") === 0 ||
        key.indexOf(base + "-quarantine") === 0 ||
        key.indexOf(base + ".projection-quarantine.") === 0 ||
        key === base + ".corrupt-backup";
    });
  }

  function createManager(options) {
    options = isObject(options) ? options : {};
    var storage = options.storage || (root && root.localStorage);
    var hode = options.hode || (root && root.ApexHODE);
    var oddityLearning = options.oddityLearning || (root && root.OddityLearning);
    var kernel = options.kernel || null;
    var governance = options.governance || null;
    var bridge = options.bridge || null;
    var nativeBrowsing = options.nativeBrowsing || (root && root.ApexNativeBrowsing);
    var nativeStoreAdapter = options.nativeStoreAdapter || null;
    var writerElection = options.writerElection || (root && root.ApexVoidXWriterElectionInstance) || null;
    // No implicit or unlocked fallback: recovery mutations require the
    // application-owned Design A election. Read/export/prepare may remain
    // available, but commitRestore fails closed when no election is supplied.
    var signalsTransfer = options.signalsTransfer ||
      (root && root.ApexVoidXSignalsTransfer);
    var scannerTransfer = options.scannerTransfer ||
      (root && root.ApexVoidXScannerHistoryTransfer);
    var pendingRestore = null;

    function assertSynchronousRecoveryMethod(label, method) {
      if (typeof method !== "function")
        throw new Error(label + " API is unavailable; restore was refused.");
      var prototype = Object.getPrototypeOf(method);
      var constructor = prototype && prototype.constructor;
      if (constructor && constructor.name === "AsyncFunction")
        throw new Error(label + " must be a synchronous import API; async component writers are refused before invocation.");
      return true;
    }

    function runRecoveryAsWriter(callback) {
      if (!writerElection) return Promise.reject(new Error("Shared Design A writer election is unavailable."));
      if (typeof writerElection.withRecoveryTransaction === "function")
        return writerElection.withRecoveryTransaction(function (scope) {
          if (scope && typeof scope.setWriteObserver === "function") {
            scope.setWriteObserver(function (method, key) {
              if (!isManagedKey(key) && key !== NATIVE_BROWSING_KEY + "-lease")
                throw new Error("Owner recovery attempted to mutate an unmanaged browser key: " +
                  String(key) + ". The write was refused before storage changed.");
            });
          }
          return Promise.resolve(callback(scope)).then(function (result) {
            if (result && result.refreshRequired === true) {
              if (!scope || typeof scope.requireReloadBeforeWrites !== "function")
                throw new Error("Recovery completed but the elected writer cannot enforce a reload before further writes.");
              scope.requireReloadBeforeWrites();
            }
            return result;
          });
        });
      return Promise.reject(new Error(
        "Shared Design A recovery scope is unavailable; restore mutations are disabled."));
    }

    function assertReady() {
      if (!storage || typeof storage.getItem !== "function" ||
          typeof storage.setItem !== "function" ||
          typeof storage.removeItem !== "function")
        throw new Error("Browser storage adapter is unavailable.");
      if (!hode || typeof hode.sha256Hex !== "function")
        throw new Error("Native HODE SHA-256 verifier is unavailable; recovery refuses an unverifiable package.");
      assertNoPendingTransaction();
      if (!oddityLearning || typeof oddityLearning.exportVerified !== "function" ||
          typeof oddityLearning.importState !== "function")
        throw new Error("Oddity Vault export/import API is unavailable.");
      if (!kernel || typeof kernel.exportState !== "function" ||
          typeof kernel.importState !== "function" ||
          typeof kernel.verifyExport !== "function")
        throw new Error("APEXVOIDX Learning Kernel transfer API is unavailable.");
      if (!governance || typeof governance.exportState !== "function" ||
          typeof governance.importState !== "function" ||
          typeof governance.verifyExport !== "function")
        throw new Error("APEXVOIDX Learning Governance transfer API is unavailable.");
      if (!bridge || typeof bridge.exportState !== "function" ||
          typeof bridge.importState !== "function" ||
          typeof bridge.validateState !== "function")
        throw new Error("APEXVOIDX Experience Bridge transfer API is unavailable.");
      if (!nativeBrowsing || typeof nativeBrowsing.migrateState !== "function" ||
          typeof nativeBrowsing.chainValid !== "function" ||
          typeof nativeBrowsing.createState !== "function")
        throw new Error("Native Browsing migration/chain verifier is not loaded. Open the Experimental layer, then retry the complete recovery operation.");
      if (!nativeStoreAdapter || typeof nativeStoreAdapter.exportRecoveryPackage !== "function" ||
          typeof nativeStoreAdapter.importJson !== "function" ||
          typeof nativeStoreAdapter.merge !== "function")
        throw new Error("Native Store recovery adapter is unavailable.");
      if (!signalsTransfer || typeof signalsTransfer.exportState !== "function" ||
          typeof signalsTransfer.validateState !== "function" ||
          typeof signalsTransfer.importState !== "function")
        throw new Error("Intelligence signal transfer adapter is unavailable.");
      if (!scannerTransfer || typeof scannerTransfer.exportState !== "function" ||
          typeof scannerTransfer.validateState !== "function" ||
          typeof scannerTransfer.importState !== "function")
        throw new Error("Scanner history transfer adapter is unavailable.");
    }

    var NATIVE_BROWSING_KEY = "apexvoidx-native-browsing-v2";

    function readNativeBrowsing(raw) {
      if (raw === null || raw === undefined || raw === "")
        return {ok:true,state:nativeBrowsing.createState()};
      var parsed;
      try { parsed = typeof raw === "string" ? JSON.parse(raw) : raw; }
      catch (error) {
        return {ok:false,reason:"Native Browsing stored state is unreadable; original bytes preserved."};
      }
      var migrated = nativeBrowsing.migrateState(parsed);
      if (!migrated || migrated.ok !== true ||
          !nativeBrowsing.chainValid(migrated.state && migrated.state.ledger))
        return {ok:false,reason:migrated && migrated.error ||
          "Native Browsing state failed migration or SHA-256 chain verification."};
      return {ok:true,state:migrated.state};
    }

    function deprivilegeNativeBrowsing(state) {
      var copy = ownCopy(state);
      copy.enabled = false;
      copy.autoInitiate = false;
      copy.running = false;
      copy.lease = null;
      copy.pendingIntent = null;
      copy.status = "owner-disabled; imported state requires explicit review";
      if (copy.task && isObject(copy.task)) {
        copy.task.status = "paused";
        copy.task.ownerReviewRequired = true;
      }
      return copy;
    }

    function exportNativeBrowsing(raw) {
      var loaded = readNativeBrowsing(raw);
      if (!loaded.ok) return loaded;
      return {ok:true,format:"apexvoidx-native-browsing-state-v1",
        state:deprivilegeNativeBrowsing(loaded.state)};
    }

    function prepareNativeBrowsingImport(currentRaw, input) {
      if (!isObject(input) ||
          input.format !== "apexvoidx-native-browsing-state-v1" ||
          !isObject(input.state))
        return {ok:false,reason:"Native Browsing backup format is invalid."};
      var incoming = readNativeBrowsing(input.state);
      if (!incoming.ok) return incoming;
      var current = readNativeBrowsing(currentRaw);
      if (!current.ok)
        return {ok:false,reason:"Current Native Browsing state is invalid and was not overwritten: " + current.reason};
      var have = current.state.ledger || [];
      var got = incoming.state.ledger || [];
      if (got.length < have.length)
        return {ok:false,reason:"Native Browsing rollback refused; current evidence ledger is longer."};
      for (var i = 0; i < have.length; i++) {
        if (have[i].hash !== got[i].hash ||
            have[i].entryId !== got[i].entryId)
          return {ok:false,reason:"Native Browsing divergent history refused; current ledger preserved."};
      }
      var chosen = got.length >= have.length ? incoming.state : current.state;
      return {ok:true,state:deprivilegeNativeBrowsing(chosen),
        importedEntries:Math.max(0,got.length-have.length),
        totalEntries:Math.max(have.length,got.length),
        autoInitiate:false,ownerApprovalRequired:true};
    }

    function checksum(payload) {
      return hode.sha256Hex(json(payload));
    }

    function exportBundle() {
      assertReady();
      var verifiedVault = oddityLearning.exportVerified();
      if (!verifiedVault || verifiedVault.verified !== true ||
          !verifiedVault.payload)
        throw new Error("Vault export failed its existing count/serialization verification.");
      var vault = verifiedVault.payload;
      if (!isObject(vault) || vault.schemaVersion !== 1 ||
          !Array.isArray(vault.vault))
        throw new Error("Vault export failed its existing schema check.");
      var storedAci = storage.getItem("apexvoidx.aci.v1");
      if (storedAci && vault.aci === null)
        throw new Error("ACI exists in browser storage but the unified Vault export could not include it; backup refused.");

      var kernelResult = kernel.exportState();
      if (!kernelResult || kernelResult.ok !== true || !kernelResult.export ||
          kernel.verifyExport(kernelResult.export).ok !== true)
        throw new Error("Learning Kernel export failed SHA-256 chain verification.");
      var governanceResult = governance.exportState();
      if (!governanceResult || governanceResult.ok !== true ||
          !governanceResult.export ||
          governance.verifyExport(governanceResult.export).ok !== true)
        throw new Error("Native lesson governance export failed chain verification.");
      var bridgeResult = bridge.exportState();
      if (!bridgeResult || bridgeResult.ok !== true || !bridgeResult.export ||
          bridge.validateState(bridgeResult.export).ok !== true)
        throw new Error("Experience Bridge export failed ledger/pin/queue validation.");

      var nativeRaw = storage.getItem(NATIVE_BROWSING_KEY);
      var nativeExport = exportNativeBrowsing(nativeRaw);
      if (!nativeExport || nativeExport.ok !== true)
        throw new Error("Native Browsing export refused: " +
          String(nativeExport && nativeExport.reason || "verification failed"));

      var signals = signalsTransfer.exportState();
      signalsTransfer.validateState(signals);
      var scannerHistory = scannerTransfer.exportState(storage);
      scannerTransfer.validateState(scannerHistory);

      var healthyNativeStore = null, nativeStoreMode = "healthy";
      try {
        var records = nativeStoreAdapter.load();
        healthyNativeStore = JSON.parse(nativeStoreAdapter.exportJson(records));
      } catch (nativeError) {
        nativeStoreMode = "preservation-only";
      }
      var preserved = nativeStoreAdapter.exportRecoveryPackage();
      var preservation = JSON.parse(preserved.json);
      if (!isObject(preservation) ||
          preservation.format !== "apexvoidx-native-store-recovery-v1" ||
          !preservation.original ||
          preservation.original.key !== (nativeStoreAdapter.KEY || "apexvoidx.native-store.v1"))
        throw new Error("Native Store could not produce its exact raw-byte preservation package.");

      var rawPreservation = {
        format:"apexvoidx-managed-store-preservation-v1",
        schemaVersion:2,
        checksumAlgorithm:"HODE-SHA-256",
        exportedAt:new Date().toISOString(),
        items:captureSnapshot(),
        note:"Schema v2 preserves the canonical Vault event journal and its projection-quarantine archives in addition to the named stores. Exact bytes are preservation-only and are not automatic restore authorization."
      };
      rawPreservation.checksum = checksum(rawPreservation);

      var bundle = {
        format: FORMAT,
        schemaVersion: VERSION,
        exportedAt: new Date().toISOString(),
        checksumAlgorithm: "HODE-SHA-256",
        components: {
          vault: vault,
          experienceIndex: kernelResult.export,
          lessonGovernance: governanceResult.export,
          experienceBridge: bridgeResult.export,
          nativeBrowsing: nativeExport,
          intelligenceSignals: signals,
          scannerHistory: scannerHistory,
          nativeStore: {
            mode: nativeStoreMode,
            healthyBackup: healthyNativeStore,
            preservation: preservation,
            note: nativeStoreMode === "healthy"
              ? "Healthy Native Store records are included as a merge-only backup; raw bytes and quarantine archives are also preserved."
              : "Native Store integrity/read failed. Exact raw bytes and quarantine archives are preserved. This component requires its dedicated owner-reviewed recovery flow."
          }
        },
        exclusions: EXCLUSIONS.slice(),
        rawPreservation: rawPreservation
      };
      bundle.checksum = checksum(bundle);
      var serialized = json(bundle);
      if (byteLength(serialized) > MAX_BYTES)
        throw new Error("Recovery package exceeds the 20 MiB safety limit; export component backups separately. No records were truncated.");
      return bundle;
    }

    function validateRawPreservationPackage(pkg) {
      if (!isObject(pkg) || pkg.format !== "apexvoidx-managed-store-preservation-v1" ||
          [1, 2].indexOf(pkg.schemaVersion) < 0 ||
          pkg.checksumAlgorithm !== "HODE-SHA-256" ||
          !Array.isArray(pkg.items) || typeof pkg.checksum !== "string")
        throw new Error("Managed-store preservation package has an unsupported format.");
      var expected = checksum(withoutChecksum(pkg));
      if (expected !== pkg.checksum)
        throw new Error("Managed-store preservation checksum mismatch.");
      var seen = new Set();
      pkg.items.forEach(function (entry) {
        if (!isObject(entry) || typeof entry.key !== "string" ||
            !isManagedKey(entry.key) ||
            !(entry.raw === null || typeof entry.raw === "string") ||
            seen.has(entry.key))
          throw new Error("Managed-store preservation package contains an invalid or duplicate key.");
        seen.add(entry.key);
      });
      /* v1 predates the canonical Vault event journal. Continue accepting
         those packages because their Vault projection remains importable;
         v2 requires the new journal key to be explicitly present (null is
         valid when the browser had not initialized the event store). */
      var requiredBases = pkg.schemaVersion === 1
        ? MANAGED_BASES.filter(function (key) { return key !== EVENT_LOG_KEY; })
        : MANAGED_BASES;
      if (!requiredBases.every(function (key) { return seen.has(key); }))
        throw new Error("Managed-store preservation package is missing a named base store.");
      return {ok:true,items:pkg.items.length,checksum:pkg.checksum,
        schemaVersion:pkg.schemaVersion,
        vaultEventLogPreserved:seen.has(EVENT_LOG_KEY)};
    }

    function exportRawPreservation() {
      if (!storage || typeof storage.getItem !== "function" ||
          typeof storage.setItem !== "function" || typeof storage.removeItem !== "function")
        throw new Error("Browser storage adapter is unavailable.");
      if (!hode || typeof hode.sha256Hex !== "function")
        throw new Error("HODE SHA-256 verifier unavailable.");
      assertNoPendingTransaction();
      var pkg = {
        format:"apexvoidx-managed-store-preservation-v1",
        schemaVersion:2,
        checksumAlgorithm:"HODE-SHA-256",
        exportedAt:new Date().toISOString(),
        items:captureSnapshot(),
        note:"Exact raw strings for named ApexVoidX browser stores and quarantine keys only. Preservation bytes are not an automatic restore authorization."
      };
      pkg.checksum = checksum(pkg);
      if (byteLength(json(pkg)) > MAX_BYTES)
        throw new Error("Managed-store preservation exceeds 20 MiB; keep component exports and use the existing recovery tools.");
      return pkg;
    }

    function extractRawPreservation(bundle) {
      if (!isObject(bundle) || bundle.format !== FORMAT ||
          bundle.schemaVersion !== VERSION ||
          checksum(withoutChecksum(bundle)) !== bundle.checksum)
        throw new Error("Recovery package checksum/format invalid; preservation bytes withheld.");
      var checked = validateRawPreservationPackage(bundle.rawPreservation);
      if (!checked.ok) throw new Error("Managed-store preservation validation failed.");
      return ownCopy(bundle.rawPreservation);
    }

    function validateBundle(bundle) {
      assertReady();
      if (!isObject(bundle) || bundle.format !== FORMAT ||
          bundle.schemaVersion !== VERSION || !isObject(bundle.components) ||
          bundle.checksumAlgorithm !== "HODE-SHA-256" ||
          typeof bundle.checksum !== "string")
        throw new Error("File is not a supported APEXVOIDX Owner Recovery Package v1.");
      var serialized = json(bundle);
      if (byteLength(serialized) > MAX_BYTES)
        throw new Error("Recovery package exceeds the 20 MiB safety limit.");
      var expected = checksum(withoutChecksum(bundle));
      if (expected !== bundle.checksum)
        throw new Error("Recovery package SHA-256 checksum mismatch; no restore was attempted.");
      validateRawPreservationPackage(bundle.rawPreservation);
      var c = bundle.components;
      var required = ["vault","experienceIndex","lessonGovernance",
        "experienceBridge","nativeBrowsing","intelligenceSignals",
        "scannerHistory","nativeStore"];
      if (!required.every(function (key) {
        return Object.prototype.hasOwnProperty.call(c, key);
      }))
        throw new Error("Recovery package is missing one or more required components.");
      if (!isObject(c.vault) || c.vault.schemaVersion !== 1 ||
          !Array.isArray(c.vault.vault) || c.vault.vault.length > 10000)
        throw new Error("Vault component failed basic schema/size validation.");
      if (c.vault.aci != null) {
        if (!root.ApexACI || typeof root.ApexACI.importState !== "function")
          throw new Error("ACI verifier unavailable; bundled ACI data cannot be trusted.");
        try { root.ApexACI.importState(json(c.vault.aci)); }
        catch (error) {
          throw new Error("Bundled ACI component failed its own hash validation: " + errorText(error));
        }
      }
      var kernelCheck = kernel.verifyExport(c.experienceIndex);
      if (!kernelCheck || kernelCheck.ok !== true)
        throw new Error("Learning Kernel component failed SHA-256 chain verification.");
      var governanceCheck = governance.verifyExport(c.lessonGovernance);
      if (!governanceCheck || governanceCheck.ok !== true)
        throw new Error("Native lesson governance component failed chain verification.");
      var bridgeCheck = bridge.validateState(c.experienceBridge);
      if (!bridgeCheck || bridgeCheck.ok !== true)
        throw new Error("Experience Bridge component failed validation: " +
          String(bridgeCheck && bridgeCheck.reason || "invalid state"));
      var nativePlan = prepareNativeBrowsingImport(
        storage.getItem(NATIVE_BROWSING_KEY), c.nativeBrowsing);
      if (!nativePlan || nativePlan.ok !== true)
        throw new Error("Native Browsing component failed append-only preflight: " +
          String(nativePlan && nativePlan.reason || "invalid state"));
      signalsTransfer.validateState(c.intelligenceSignals);
      scannerTransfer.validateState(c.scannerHistory);
      if (!isObject(c.nativeStore) ||
          ["healthy","preservation-only"].indexOf(c.nativeStore.mode) < 0 ||
          !isObject(c.nativeStore.preservation) ||
          c.nativeStore.preservation.format !== "apexvoidx-native-store-recovery-v1" ||
          !c.nativeStore.preservation.original ||
          c.nativeStore.preservation.original.key !==
            (nativeStoreAdapter.KEY || "apexvoidx.native-store.v1") ||
          !(c.nativeStore.preservation.original.raw === null ||
            typeof c.nativeStore.preservation.original.raw === "string") ||
          !isObject(c.nativeStore.preservation.lock) ||
          typeof c.nativeStore.preservation.lock.key !== "string" ||
          !(c.nativeStore.preservation.lock.raw === null ||
            typeof c.nativeStore.preservation.lock.raw === "string") ||
          !Array.isArray(c.nativeStore.preservation.quarantine) ||
          !c.nativeStore.preservation.quarantine.every(function (entry) {
            return isObject(entry) && typeof entry.key === "string" &&
              entry.key.indexOf((nativeStoreAdapter.KEY || "apexvoidx.native-store.v1") + ".quarantine") === 0 &&
              (entry.raw === null || typeof entry.raw === "string");
          }))
        throw new Error("Native Store preservation component failed its exact-byte envelope check.");
      if (c.nativeStore.mode === "healthy") {
        if (!isObject(c.nativeStore.healthyBackup) ||
            !Array.isArray(c.nativeStore.healthyBackup.records))
          throw new Error("Healthy Native Store backup is missing its records array.");
        nativeStoreAdapter.importJson(json(c.nativeStore.healthyBackup));
      } else if (c.nativeStore.healthyBackup !== null) {
        throw new Error("Preservation-only Native Store package must not include a trusted healthy backup.");
      }
      return {ok:true, checksum:bundle.checksum,
        components:required.length, nativeStoreMode:c.nativeStore.mode,
        nativeStoreQuarantineCount:c.nativeStore.preservation.quarantine.length};
    }

    function currentManagedKeys(includeSessionAuthority) {
      var keys = new Set(MANAGED_BASES);
      if (includeSessionAuthority === true)
        keys.add(NATIVE_BROWSING_KEY + "-lease");
      if (Number.isInteger(storage.length) && typeof storage.key === "function") {
        for (var i = 0; i < storage.length; i++) {
          var key = storage.key(i);
          if (key && (isManagedKey(key) ||
              (includeSessionAuthority === true &&
               key === NATIVE_BROWSING_KEY + "-lease")))
            keys.add(key);
        }
      }
      return Array.from(keys).sort();
    }

    function captureSnapshot(includeSessionAuthority) {
      var snapshot = currentManagedKeys(includeSessionAuthority === true).map(function (key) {
        return {key:key, raw:storage.getItem(key)};
      });
      return snapshot;
    }
    function snapshotHash(snapshot) {
      return checksum(snapshot);
    }
    function restoreSnapshot(snapshot) {
      var errors = [];
      var allowed = new Set(snapshot.map(function (entry) { return entry.key; }));
      currentManagedKeys(true).forEach(function (key) {
        if (!allowed.has(key)) {
          try {
            storage.removeItem(key);
            if (storage.getItem(key) !== null)
              throw new Error("key removal did not verify");
          } catch (error) { errors.push(key + ": " + errorText(error)); }
        }
      });
      snapshot.forEach(function (entry) {
        try {
          if (entry.raw === null || entry.raw === undefined)
            storage.removeItem(entry.key);
          else storage.setItem(entry.key, entry.raw);
          if (storage.getItem(entry.key) !== (entry.raw == null ? null : entry.raw))
            throw new Error("restored bytes did not verify");
        } catch (error) { errors.push(entry.key + ": " + errorText(error)); }
      });
      return errors;
    }

    function validateTransactionSnapshot(snapshot) {
      if (!Array.isArray(snapshot) || snapshot.length > 50000)
        throw new Error("recovery transaction snapshot is missing or exceeds its entry limit");
      var seen = new Set();
      snapshot.forEach(function (entry) {
        if (!isObject(entry) || typeof entry.key !== "string" ||
            !(isManagedKey(entry.key) || entry.key === NATIVE_BROWSING_KEY + "-lease") ||
            !(entry.raw === null || typeof entry.raw === "string") ||
            seen.has(entry.key))
          throw new Error("recovery transaction snapshot contains an invalid or duplicate managed key");
        seen.add(entry.key);
      });
      if (!MANAGED_BASES.every(function (key) { return seen.has(key); }) ||
          !seen.has(NATIVE_BROWSING_KEY + "-lease"))
        throw new Error("recovery transaction snapshot is missing a required managed key");
      return true;
    }

    function validateTransactionJournal(raw) {
      var journal;
      try { journal = typeof raw === "string" ? JSON.parse(raw) : raw; }
      catch (error) { throw new Error("recovery transaction journal is corrupt JSON; managed stores were not changed"); }
      if (!isObject(journal) || journal.format !== TRANSACTION_FORMAT ||
          [1, 2].indexOf(journal.schemaVersion) < 0 ||
          ["prepared", "committed"].indexOf(journal.state) < 0 ||
          typeof journal.transactionId !== "string" || !journal.transactionId ||
          typeof journal.preparedAt !== "string" ||
          !Number.isFinite(Date.parse(journal.preparedAt)) ||
          typeof journal.snapshotHash !== "string" ||
          !/^[a-f0-9]{64}$/.test(journal.snapshotHash) ||
          typeof journal.checksum !== "string" ||
          !/^[a-f0-9]{64}$/.test(journal.checksum))
        throw new Error("recovery transaction journal envelope is invalid; managed stores were not changed");
      validateTransactionSnapshot(journal.snapshot);
      if (snapshotHash(journal.snapshot) !== journal.snapshotHash)
        throw new Error("recovery transaction before-image hash mismatch; managed stores were not changed");
      if (journal.schemaVersion === 2) {
        if (journal.state === "committed") {
          validateTransactionSnapshot(journal.afterSnapshot);
          if (typeof journal.afterSnapshotHash !== "string" ||
              !/^[a-f0-9]{64}$/.test(journal.afterSnapshotHash) ||
              snapshotHash(journal.afterSnapshot) !== journal.afterSnapshotHash)
            throw new Error("recovery transaction after-image hash mismatch; managed stores were not changed");
        } else if (journal.afterSnapshot !== undefined ||
                   journal.afterSnapshotHash !== undefined) {
          throw new Error("prepared recovery transaction must not contain committed after-images");
        }
      }
      if (checksum(withoutChecksum(journal)) !== journal.checksum)
        throw new Error("recovery transaction journal checksum mismatch; managed stores were not changed");
      if (journal.state === "committed" &&
          (typeof journal.committedAt !== "string" ||
           !Number.isFinite(Date.parse(journal.committedAt))))
        throw new Error("committed recovery transaction has no valid commit timestamp");
      return journal;
    }

    function writeTransactionJournal(journal) {
      var copy = ownCopy(journal);
      delete copy.checksum;
      copy.checksum = checksum(copy);
      var serialized = json(copy);
      if (byteLength(serialized) > MAX_BYTES)
        throw new Error("recovery transaction journal exceeds the 20 MiB safety limit; restore was not started");
      storage.setItem(TRANSACTION_KEY, serialized);
      if (storage.getItem(TRANSACTION_KEY) !== serialized)
        throw new Error("recovery transaction journal write/read-back verification failed");
      return validateTransactionJournal(serialized);
    }

    function clearTransactionJournal() {
      storage.removeItem(TRANSACTION_KEY);
      if (storage.getItem(TRANSACTION_KEY) !== null)
        throw new Error("recovery transaction journal removal did not verify");
      return true;
    }

    function assertNoPendingTransaction() {
      var raw;
      try { raw = storage.getItem(TRANSACTION_KEY); }
      catch (error) {
        throw new Error("recovery transaction journal cannot be inspected; recovery exports and restores are blocked");
      }
      if (raw !== null && raw !== undefined)
        throw new Error("an interrupted owner recovery transaction exists; invoke recoverInterruptedRestore before continuing");
    }

    function createTransactionJournal(snapshot) {
      var snapshotCopy = ownCopy(snapshot);
      var digest = snapshotHash(snapshotCopy);
      return {
        format:TRANSACTION_FORMAT,
        schemaVersion:2,
        transactionId:"rp-" + Date.now() + "-" + digest.slice(0, 16),
        state:"prepared",
        preparedAt:new Date().toISOString(),
        snapshotHash:digest,
        snapshot:snapshotCopy
      };
    }

    function rollForwardCommittedAfterImage(journal) {
      var before = Object.create(null), after = Object.create(null), keys = new Set();
      journal.snapshot.forEach(function (entry) {
        before[entry.key] = entry.raw;
        keys.add(entry.key);
      });
      journal.afterSnapshot.forEach(function (entry) {
        after[entry.key] = entry.raw;
        keys.add(entry.key);
      });
      currentManagedKeys(true).forEach(function (key) { keys.add(key); });

      /* Validate every key before the first replay write. A key is safe to
         advance only when its current bytes are exactly the recorded before
         or after image. Unknown divergence is never overwritten. */
      var conflicts = [];
      keys.forEach(function (key) {
        var current;
        try { current = storage.getItem(key); }
        catch (error) {
          conflicts.push(key + ": current bytes unreadable (" + errorText(error) + ")");
          return;
        }
        var beforeRaw = Object.prototype.hasOwnProperty.call(before, key) ? before[key] : null;
        var afterRaw = Object.prototype.hasOwnProperty.call(after, key) ? after[key] : null;
        if (current !== beforeRaw && current !== afterRaw)
          conflicts.push(key + ": current bytes match neither the recorded before-image nor after-image");
      });
      if (conflicts.length) return {
        ok:false,reason:"Committed restore roll-forward refused because managed bytes diverged. " +
          "The journal and all current bytes remain untouched.",
        conflicts:conflicts
      };

      var failures = [];
      Array.from(keys).sort().forEach(function (key) {
        if (failures.length) return;
        var expected = Object.prototype.hasOwnProperty.call(after, key) ? after[key] : null;
        try {
          var current = storage.getItem(key);
          if (current !== expected) {
            if (expected === null || expected === undefined) storage.removeItem(key);
            else storage.setItem(key, expected);
          }
          if (storage.getItem(key) !== (expected == null ? null : expected))
            throw new Error("after-image bytes did not verify");
        } catch (error) {
          failures.push(key + ": " + errorText(error));
        }
      });
      if (failures.length) return {
        ok:false,reason:"Committed restore roll-forward is incomplete. The journal remains for an idempotent writer-authorized retry.",
        failures:failures
      };
      var actualHash;
      try { actualHash = snapshotHash(captureSnapshot(true)); }
      catch (error) {
        return {ok:false,reason:"Committed after-image replay completed, but final verification could not read the stores: " + errorText(error)};
      }
      if (actualHash !== journal.afterSnapshotHash)
        return {ok:false,reason:"Committed after-image replay completed, but the final managed-store snapshot does not match the journal hash."};
      return {ok:true,afterImagesVerified:true,rolledForward:true};
    }

    async function recoverInterruptedRestoreAsWriter(recoveryScope) {
      var raw;
      try { raw = storage.getItem(TRANSACTION_KEY); }
      catch (error) {
        return {ok:false,recovered:false,reason:"Could not read the recovery transaction journal: " + errorText(error)};
      }
      if (raw === null || raw === undefined)
        return {ok:true,recovered:false,committed:false,reason:"No interrupted owner recovery transaction exists."};
      var journal;
      try { journal = validateTransactionJournal(raw); }
      catch (error) {
        return {ok:false,recovered:false,reason:errorText(error) +
          ". The journal and managed store bytes were left untouched."};
      }
      recoveryScope.requireReloadBeforeWrites();
      if (journal.state === "committed") {
        if (journal.schemaVersion === 2) {
          var replay = await recoveryScope.withWriter(function () {
            return rollForwardCommittedAfterImage(journal);
          });
          if (!replay.ok)
            return Object.assign({recovered:false,committed:true,rolledBack:false,
              refreshRequired:true,transactionId:journal.transactionId}, replay);
        }
        try {
          await recoveryScope.withWriter(function () { return clearTransactionJournal(); });
          return {ok:true,recovered:true,committed:true,rolledBack:false,
            refreshRequired:true,transactionId:journal.transactionId,
            afterImagesVerified:journal.schemaVersion === 2,
            rolledForward:journal.schemaVersion === 2,
            reason:journal.schemaVersion === 2
              ? "The committed restore after-images were safely rolled forward, verified byte-for-byte, and its journal was cleared."
              : "The legacy committed restore was finalized; its completed journal was safely cleared."};
        } catch (error) {
          return {ok:false,recovered:false,committed:true,rolledBack:false,
            refreshRequired:true,transactionId:journal.transactionId,
            reason:"The restore was committed, but journal cleanup is still required: " + errorText(error)};
        }
      }
      var rollbackErrors = await recoveryScope.withWriter(function () {
        return restoreSnapshot(journal.snapshot);
      });
      if (rollbackErrors.length)
        return {ok:false,recovered:false,committed:false,rolledBack:false,
          refreshRequired:true,transactionId:journal.transactionId,rollbackErrors:rollbackErrors,
          reason:"Interrupted restore rollback is incomplete. The prepared journal remains for a safe retry."};
      try {
        await recoveryScope.withWriter(function () { return clearTransactionJournal(); });
      } catch (error) {
        return {ok:false,recovered:false,committed:false,rolledBack:true,
          refreshRequired:true,journalRetained:true,transactionId:journal.transactionId,
          reason:"Original managed bytes were restored and verified, but the prepared journal could not be cleared: " + errorText(error)};
      }
      return {ok:true,recovered:true,committed:false,rolledBack:true,
        refreshRequired:true,transactionId:journal.transactionId,
        reason:"Interrupted restore was rolled back to its exact pre-restore managed bytes."};
    }

    function recoverInterruptedRestore() {
      if (!writerElection || typeof writerElection.withRecoveryTransaction !== "function")
        return Promise.resolve({ok:false,recovered:false,
          reason:"Shared Design A recovery writer scope is unavailable; interrupted recovery is read-only."});
      return runRecoveryAsWriter(function (recoveryScope) {
        return recoverInterruptedRestoreAsWriter(recoveryScope);
      }).catch(function (error) {
        return {ok:false,recovered:false,reason:String(error && error.message || error)};
      });
    }

    function prepareRestore(bundle) {
      try {
        var validation = validateBundle(bundle);
        var safetyBundle = exportBundle();
        /* Preserve the current target-profile lease only in the in-memory
           rollback snapshot. It is excluded from every portable file. */
        var snapshot = captureSnapshot(true);
        pendingRestore = {
          bundle: ownCopy(bundle),
          snapshot: snapshot,
          snapshotHash: snapshotHash(snapshot),
          preparedAt: new Date().toISOString()
        };
        return {ok:true, validation:validation,
          safetyBundle:safetyBundle,
          safetyFileName:"apexvoidx-recovery-before-restore.json",
          components:["Vault + embedded ACI","Learning Kernel","Lesson Governance",
            "Experience Bridge","Native Browsing (paused)","Intelligence local drafts",
            "Scanner history","Native Store (merge or manual preservation)"]};
      } catch (error) {
        pendingRestore = null;
        return {ok:false, reason:errorText(error)};
      }
    }

    function commitRestore(ownerConfirmed) {
      if (!writerElection || typeof writerElection.withRecoveryTransaction !== "function")
        return Promise.resolve({ok:false,reason:"Shared Design A recovery writer scope is unavailable; recovery writes are disabled."});
      return runRecoveryAsWriter(function (recoveryScope) {
        var transactionRaw;
        try { transactionRaw = storage.getItem(TRANSACTION_KEY); }
        catch (error) {
          return {ok:false,reason:"Recovery transaction journal cannot be inspected; no restore was attempted."};
        }
        if (transactionRaw !== null && transactionRaw !== undefined) {
          var reconciled = await recoverInterruptedRestoreAsWriter(recoveryScope);
          if (!reconciled.ok) return reconciled;
          pendingRestore = null;
          return {ok:false,recoveredInterruptedRestore:true,refreshRequired:true,
            reason:"An interrupted owner recovery transaction was reconciled. Reload this page to refresh every browser-local module, review the current profile, then prepare a fresh restore if one is still required."};
        }
        return commitRestoreAsWriter(ownerConfirmed,recoveryScope);
      }).catch(function (error) {
        return {ok:false,reason:String(error && error.message || error)};
      });
    }

    async function commitRestoreAsWriter(ownerConfirmed,recoveryScope) {
      if (!pendingRestore)
        return {ok:false, reason:"No prepared restore exists. Select and validate a recovery package first."};
      if (ownerConfirmed !== true)
        return {ok:false, reason:"Owner confirmation that the pre-restore safety file was saved outside this browser is required."};
      var pending = pendingRestore;
      var currentHash;
      try { currentHash = snapshotHash(captureSnapshot(true)); }
      catch (error) {
        pendingRestore = null;
        return {ok:false, reason:"Could not re-check local storage before restore: " + errorText(error)};
      }
      if (currentHash !== pending.snapshotHash) {
        pendingRestore = null;
        return {ok:false, reason:"Local records changed after the safety copy was prepared. Prepare a new safety copy; nothing was restored."};
      }
      /* Quiesce same-tab async modules after restore. They may have started
         before the journal and must not write stale state after it closes.
         The owner explicitly reloads to refresh every module's view. */
      recoveryScope.requireReloadBeforeWrites();
      var transactionJournal;
      try {
        transactionJournal = await recoveryScope.withWriter(function () {
          return writeTransactionJournal(createTransactionJournal(pending.snapshot));
        });
      } catch (journalError) {
        return {ok:false,refreshRequired:true,reason:"The before-image transaction journal could not be durably written and verified; no managed restore writes were started: " + errorText(journalError)};
      }
      var c = pending.bundle.components;
      var result = {
        vault:null, experienceIndex:null, experienceBridge:null,
        lessonGovernance:null, nativeBrowsing:null,
        intelligenceSignals:null, scannerHistory:null,
        nativeStore:null, manualNativeStore:false
      };
      try {
        assertSynchronousRecoveryMethod("Vault import",oddityLearning.importState);
        result.vault = await recoveryScope.withWriter(function () {
          return oddityLearning.importState(c.vault);
        });
        if (!result.vault || result.vault.ok === false)
          throw new Error("Vault/ACI import refused: " +
            String(result.vault && result.vault.reason || "validator refused"));

        assertSynchronousRecoveryMethod("Learning Kernel import",kernel.importState);
        result.experienceIndex = await recoveryScope.withWriter(function () {
          return kernel.importState(c.experienceIndex);
        });
        if (!result.experienceIndex || result.experienceIndex.ok !== true)
          throw new Error("Learning Kernel import refused: " +
            String(result.experienceIndex && result.experienceIndex.reason || "validator refused"));

        assertSynchronousRecoveryMethod("Experience Bridge import",bridge.importState);
        result.experienceBridge = await recoveryScope.withWriter(function () {
          return bridge.importState(c.experienceBridge);
        });
        if (!result.experienceBridge || result.experienceBridge.ok !== true)
          throw new Error("Experience Bridge import refused: " +
            String(result.experienceBridge && result.experienceBridge.reason || "validator refused"));

        assertSynchronousRecoveryMethod("Lesson Governance import",governance.importState);
        result.lessonGovernance = await recoveryScope.withWriter(function () {
          return governance.importState(c.lessonGovernance);
        });
        if (!result.lessonGovernance || result.lessonGovernance.ok !== true)
          throw new Error("Lesson Governance import refused: " +
            String(result.lessonGovernance && result.lessonGovernance.reason || "validator refused"));

        var nativePlan = prepareNativeBrowsingImport(
          storage.getItem(NATIVE_BROWSING_KEY), c.nativeBrowsing);
        if (!nativePlan || nativePlan.ok !== true)
          throw new Error("Native Browsing import refused: " +
            String(nativePlan && nativePlan.reason || "validator refused"));
        /* Invalidate any lease held by this browser profile. The logical
           imported state is paused; a stale separate lease must not revive it. */
        await recoveryScope.withWriter(function () {
          storage.removeItem(NATIVE_BROWSING_KEY + "-lease");
          storage.setItem(NATIVE_BROWSING_KEY, json(nativePlan.state));
          if (storage.getItem(NATIVE_BROWSING_KEY) !== json(nativePlan.state))
            throw new Error("Native Browsing imported state did not verify after storage write");
        });
        result.nativeBrowsing = {
          ok:true, importedEntries:nativePlan.importedEntries,
          totalEntries:nativePlan.totalEntries, autoInitiate:false
        };

        result.intelligenceSignals = await signalsTransfer.importState(
          c.intelligenceSignals,recoveryScope);
        if (!result.intelligenceSignals || result.intelligenceSignals.ok !== true)
          throw new Error("Intelligence signals import refused");

        assertSynchronousRecoveryMethod("Scanner history import",scannerTransfer.importState);
        result.scannerHistory = await recoveryScope.withWriter(function () {
          return scannerTransfer.importState(storage,c.scannerHistory);
        });
        if (!result.scannerHistory || result.scannerHistory.ok !== true)
          throw new Error("Scanner history import refused");

        var storeNeedsManual = c.nativeStore.mode !== "healthy";
        try {
          if (typeof nativeStoreAdapter.recoveryRequired === "function" &&
              nativeStoreAdapter.recoveryRequired()) storeNeedsManual = true;
        } catch (nativeError) {
          storeNeedsManual = true;
        }
        if (storeNeedsManual) {
          result.nativeStore = {ok:true, merged:false, reason:"Native Store requires its dedicated recovery review."};
          result.manualNativeStore = true;
        } else {
          var records = nativeStoreAdapter.importJson(json(c.nativeStore.healthyBackup));
          if (typeof nativeStoreAdapter.mergeForRecovery !== "function")
            throw new Error("Native Store adapter lacks the explicit owner-recovery merge API.");
          assertSynchronousRecoveryMethod("Native Store recovery merge",nativeStoreAdapter.mergeForRecovery);
          result.nativeStore = await recoveryScope.withWriter(function () {
            return nativeStoreAdapter.mergeForRecovery(records);
          });
          result.nativeStore.ok = true;
        }
        /* The complete after-image is captured only after every component
           import and each store's own verification has succeeded. The
           committed marker is never written without a checksummed after-image. */
        transactionJournal.afterSnapshot = captureSnapshot(true);
        transactionJournal.afterSnapshotHash = snapshotHash(transactionJournal.afterSnapshot);
        transactionJournal.state = "committed";
        transactionJournal.committedAt = new Date().toISOString();
        await recoveryScope.withWriter(function () {
          return writeTransactionJournal(transactionJournal);
        });
        var journalCleanupPending = false, journalCleanupReason = null;
        try { await recoveryScope.withWriter(function () { return clearTransactionJournal(); }); }
        catch (cleanupError) {
          journalCleanupPending = true;
          journalCleanupReason = errorText(cleanupError);
        }
        pendingRestore = null;
        return {ok:true, results:result,
          note:"Existing append-only histories were retained. Imported Native Browsing is disabled until the owner explicitly reviews and restarts it.",
          nativeStorePreservationAvailable:true,
          journalCleanupPending:journalCleanupPending,
          journalCleanupReason:journalCleanupReason,
          refreshRequired:true};
      } catch (error) {
        /* A storage acknowledgement can fail after the committed journal
           bytes have actually landed. Never roll a durable commit marker
           backwards: the next elected writer must reconcile its after-images. */
        var durableJournal = null;
        try { durableJournal = validateTransactionJournal(storage.getItem(TRANSACTION_KEY)); }
        catch (journalReadError) { durableJournal = null; }
        if (durableJournal && durableJournal.state === "committed" &&
            transactionJournal &&
            durableJournal.transactionId === transactionJournal.transactionId) {
          var durableReplay = await recoveryScope.withWriter(function () {
            return rollForwardCommittedAfterImage(durableJournal);
          });
          pendingRestore = null;
          if (!durableReplay.ok)
            return {ok:false,refreshRequired:true,reason:errorText(error),
              committed:true,rolledBack:false,journalRetained:true,
              recoveryAdvice:"A committed journal is durable but its after-images could not yet be reconciled. Do not write to this profile; the next elected writer must retry recovery.",
              recoveryFailure:durableReplay};
          var durableCleanupPending = false, durableCleanupReason = null;
          try { await recoveryScope.withWriter(function () { return clearTransactionJournal(); }); }
          catch (cleanupError) {
            durableCleanupPending = true;
            durableCleanupReason = errorText(cleanupError);
          }
          return {ok:true,results:result,
            committed:true,rolledBack:false,
            journalCleanupPending:durableCleanupPending,
            journalCleanupReason:durableCleanupReason,
            note:"The committed recovery journal was verified and its after-images reconciled. Imported Native Browsing remains disabled pending owner review.",
            nativeStorePreservationAvailable:true,
            refreshRequired:true};
        }
        var rollbackErrors = await recoveryScope.withWriter(function () {
          return restoreSnapshot(pending.snapshot);
        });
        var journalCleanupError = null;
        if (!rollbackErrors.length) {
          try { await recoveryScope.withWriter(function () { return clearTransactionJournal(); }); }
          catch (cleanupError) { journalCleanupError = errorText(cleanupError); }
        }
        pendingRestore = null;
        return {ok:false,refreshRequired:true, reason:errorText(error),
          rolledBack:rollbackErrors.length === 0,
          rollbackErrors:rollbackErrors,
          journalRetained:rollbackErrors.length > 0 || !!journalCleanupError,
          journalCleanupError:journalCleanupError,
          recoveryAdvice:rollbackErrors.length
            ? "Rollback was incomplete. The prepared transaction journal remains for a writer-authorized recovery retry; do not continue writing to this browser profile."
            : journalCleanupError
              ? "The exact pre-restore bytes were restored and verified, but the recovery journal remains and must be cleared by recoverInterruptedRestore before continuing."
              : "The exact pre-restore bytes were restored and verified. Existing data remains unchanged."};
      }
    }

    function preservationPackage(bundle) {
      if (!isObject(bundle) || bundle.format !== FORMAT ||
          bundle.schemaVersion !== VERSION ||
          checksum(withoutChecksum(bundle)) !== bundle.checksum)
        throw new Error("Recovery package checksum/format invalid; Native Store preservation bytes withheld.");
      validateRawPreservationPackage(bundle.rawPreservation);
      if (!isObject(bundle.components) || !isObject(bundle.components.nativeStore) ||
          !isObject(bundle.components.nativeStore.preservation))
        throw new Error("Recovery package has no Native Store preservation component.");
      return ownCopy(bundle.components.nativeStore.preservation);
    }

    return {
      VERSION: VERSION, FORMAT: FORMAT, MAX_BYTES: MAX_BYTES,
      exportBundle: exportBundle, validateBundle: validateBundle,
      prepareRestore: prepareRestore, commitRestore: commitRestore,
      recoverInterruptedRestore: recoverInterruptedRestore,
      hasInterruptedRestore: function () {
        return storage.getItem(TRANSACTION_KEY) !== null;
      },
      exportRawPreservation: exportRawPreservation,
      validateRawPreservation: validateRawPreservationPackage,
      rawPreservation: extractRawPreservation,
      nativeStorePreservation: preservationPackage,
      hasPendingRestore: function () { return !!pendingRestore; }
    };
  }

  var api = {VERSION:VERSION, FORMAT:FORMAT, MAX_BYTES:MAX_BYTES,
    MANAGED_BASES:MANAGED_BASES.slice(), createManager:createManager};
  root.ApexVoidXRecoveryPackage = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  function bindOwnerRecoveryUI() {
    if (!root.document) return;
    var exportButton = root.document.getElementById("owner-recovery-export");
    var exportRawButton = root.document.getElementById("owner-recovery-export-raw");
    var importInput = root.document.getElementById("owner-recovery-import");
    var status = root.document.getElementById("owner-recovery-status");
    var panel = root.document.getElementById("owner-recovery-restore");
    var preview = root.document.getElementById("owner-recovery-preview");
    var prepareButton = root.document.getElementById("owner-recovery-prepare");
    var confirmInput = root.document.getElementById("owner-recovery-confirm");
    var commitButton = root.document.getElementById("owner-recovery-commit");
    var nativeStoreButton = root.document.getElementById("owner-recovery-native-store");
    var rawDownloadButton = root.document.getElementById("owner-recovery-raw-download");
    var reloadButton = root.document.getElementById("owner-recovery-reload");
    if (!exportButton || !importInput || !status || !panel) return;

    var manager;
    var selectedBundle = null;
    var selectedRawPreservation = null;
    var safetyPrepared = false;
    var writerElection = root.ApexVoidXWriterElectionInstance;

    function updateCommitAvailability() {
      if (commitButton)
        commitButton.disabled = !(safetyPrepared && confirmInput && confirmInput.checked &&
          writerElection && writerElection.snapshot().state === "writer");
    }

    function report(message) {
      status.textContent = String(message || "");
    }
    function requireOwnerReload(message) {
      [exportButton,exportRawButton,importInput,prepareButton,
        confirmInput,commitButton,nativeStoreButton,rawDownloadButton].forEach(function (control) {
        if (control) control.disabled = true;
      });
      if (reloadButton) reloadButton.hidden = false;
      report(String(message || "Recovery reconciled.") +
        " This tab is read-only until you reload and refresh every browser-local module.");
    }
    function downloadJson(filename, value) {
      var content = JSON.stringify(value, null, 2);
      if (byteLength(content) > MAX_BYTES)
        throw new Error("Download exceeds the 20 MiB package limit.");
      var blob = new Blob([content], {type:"application/json"});
      var url = URL.createObjectURL(blob);
      var anchor = root.document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      root.document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      root.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }
    function makeManager() {
      if (!root.localStorage || !root.ApexHODE)
        throw new Error("Browser storage or native HODE SHA-256 is unavailable.");
      var kernel = root.ApexLearningKernel &&
        typeof root.ApexLearningKernel.createKernel === "function" &&
        root.ApexResilience
          ? root.ApexLearningKernel.createKernel({
              storage:root.localStorage, resilience:root.ApexResilience, hode:root.ApexHODE
            }) : null;
      var bridge = root.ApexExperienceBridge &&
        typeof root.ApexExperienceBridge.createBridge === "function" &&
        root.ApexResilience
          ? root.ApexExperienceBridge.createBridge({
              storage:root.localStorage, eventTarget:root,
              resilience:root.ApexResilience, hode:root.ApexHODE,
              nativeBrowsing:root.ApexNativeBrowsing, aci:root.ApexACI,
              learningKernel:kernel, requireKernel:true
            }) : null;
      return api.createManager({
        storage:root.localStorage, hode:root.ApexHODE,
        writerElection:root.ApexVoidXWriterElectionInstance,
        oddityLearning:root.OddityLearning, kernel:kernel,
        governance:bridge && bridge.learningGovernance,
        bridge:bridge, nativeBrowsing:root.ApexNativeBrowsing,
        nativeStoreAdapter:root.ApexNativeStore &&
          typeof root.ApexNativeStore.storageAdapter === "function"
            ? root.ApexNativeStore.createWriterAdapter(root.localStorage, root.ApexVoidXWriterElectionInstance) : null,
        signalsTransfer:root.ApexVoidXSignalsTransfer,
        scannerTransfer:root.ApexVoidXScannerHistoryTransfer
      });
    }
    /* Module loading is intentionally layered. Recovery UI can be created
       from Advanced before Native Browsing is loaded by Experimental, so
       rebuild the manager at full export/import time to bind the currently
       available, verified module APIs rather than retaining an early null. */
    function refreshManager() {
      manager = makeManager();
      return manager;
    }
    function packageSummary(bundle) {
      var c = bundle.components;
      return [
        "APEXVOIDX Owner Recovery Package v1",
        "Exported: " + bundle.exportedAt,
        "Checksum: " + bundle.checksum,
        "Vault records: " + c.vault.vault.length + " (ACI included in this component where present)",
        "Experience Index events: " + c.experienceIndex.events.length,
        "Lesson Governance records: " + c.lessonGovernance.records.length,
        "Experience Bridge: " + c.experienceBridge.ledger.length +
          " CLR events; " + c.experienceBridge.queue.length + " queued events",
        "Native Browsing evidence entries: " + c.nativeBrowsing.state.ledger.length +
          " (session authority will be disabled on restore)",
        "Intelligence local drafts: " + c.intelligenceSignals.signals.length,
        "Scanner history: " + c.scannerHistory.history.length,
        "Native Store: " + c.nativeStore.mode +
          (c.nativeStore.healthyBackup
            ? "; " + c.nativeStore.healthyBackup.records.length + " healthy record(s)"
            : "; exact raw-byte preservation only"),
        "Credentials and unrelated browser storage: excluded"
      ].join("\n");
    }
    try {
      manager = makeManager();
      if (manager.hasInterruptedRestore()) {
        if (exportButton) exportButton.disabled = true;
        if (exportRawButton) exportRawButton.disabled = true;
        if (importInput) importInput.disabled = true;
        if (prepareButton) prepareButton.disabled = true;
        if (confirmInput) confirmInput.disabled = true;
        if (commitButton) commitButton.disabled = true;
        report("Interrupted owner recovery transaction detected. Managed exports and new restores are disabled while the elected writer verifies the journal and restores the pre-transaction bytes.");
        var recoveryAttemptStarted = false;
        var unsubscribeRecoveryWait = null;
        function attemptInterruptedRecovery(writerState) {
          if (recoveryAttemptStarted || !writerState || writerState.state !== "writer") return;
          recoveryAttemptStarted = true;
          if (unsubscribeRecoveryWait) unsubscribeRecoveryWait();
          manager.recoverInterruptedRestore().then(function (recovery) {
            if (recovery && recovery.ok) {
              if (confirmInput) {
                confirmInput.checked = false;
                confirmInput.disabled = true;
              }
              if (recovery.refreshRequired) {
                requireOwnerReload(String(recovery.reason || "Interrupted recovery reconciled.") +
                  " Review the current profile after reload, then prepare a fresh recovery package if one is still required.");
              } else {
                if (exportButton) exportButton.disabled = false;
                if (exportRawButton) exportRawButton.disabled = false;
                if (importInput) importInput.disabled = false;
                if (prepareButton) prepareButton.disabled = !selectedBundle;
                report(String(recovery.reason || "Interrupted recovery reconciled.") +
                  " Review the current profile, then prepare a fresh recovery package if one is still required.");
              }
            } else if (recovery && recovery.refreshRequired) {
              requireOwnerReload("Interrupted recovery remains blocked: " +
                String(recovery.reason || "writer-authorized recovery could not be verified") +
                ". Preserve the external safety file and review the profile after reload.");
            } else {
              report("Interrupted recovery remains blocked: " +
                String(recovery && recovery.reason || "writer-authorized recovery could not be verified") +
                ". Keep this browser profile unchanged and preserve the external safety file.");
            }
          });
        }
        if (writerElection && typeof writerElection.subscribe === "function") {
          unsubscribeRecoveryWait = writerElection.subscribe(attemptInterruptedRecovery);
          if (recoveryAttemptStarted && unsubscribeRecoveryWait) unsubscribeRecoveryWait();
        } else {
          attemptInterruptedRecovery(writerElection && writerElection.snapshot
            ? writerElection.snapshot() : null);
        }
      }
    } catch (error) {
      report("Portable recovery unavailable: " + errorText(error) +
        ". Check that browser storage and HODE SHA-256 are available.");
      if (exportButton) exportButton.disabled = true;
      if (importInput) importInput.disabled = true;
      if (exportRawButton) exportRawButton.disabled = true;
      return;
    }

    exportButton.addEventListener("click", function () {
      try {
        refreshManager();
        var bundle = manager.exportBundle();
        downloadJson("apexvoidx-owner-recovery-v1.json", bundle);
        report("Complete recovery package download requested (" +
          bundle.checksum + "). Check that the file was saved outside this browser. Nothing was uploaded.");
      } catch (error) {
        report("Complete logical recovery export refused: " + errorText(error) +
          ". Use the separate raw preservation package to retain exact bytes without claiming the damaged component is valid.");
      }
    });

    if (exportRawButton) exportRawButton.addEventListener("click", function () {
      try {
        var rawPackage = manager.exportRawPreservation();
        downloadJson("apexvoidx-managed-store-preservation-v1.json", rawPackage);
        report("Raw preservation package download requested (" +
          rawPackage.items.length + " named-key entries). This preserves bytes only; it is not an automatic restore or repair file.");
      } catch (error) {
        report("Raw preservation export refused: " + errorText(error));
      }
    });

    importInput.addEventListener("change", async function () {
      var file = importInput.files && importInput.files[0];
      if (!file) return;
      try { refreshManager(); }
      catch (managerError) {
        report("Portable recovery could not refresh its module dependencies: " +
          errorText(managerError) + ". No package was read or restored.");
        importInput.value = "";
        return;
      }
      selectedBundle = null;
      selectedRawPreservation = null;
      safetyPrepared = false;
      panel.hidden = true;
      if (confirmInput) { confirmInput.checked = false; confirmInput.disabled = true; }
      if (commitButton) commitButton.disabled = true;
      if (rawDownloadButton) rawDownloadButton.hidden = true;
      if (nativeStoreButton) nativeStoreButton.hidden = true;
      try {
        if (file.size > MAX_BYTES)
          throw new Error("Selected package exceeds the 20 MiB safety limit.");
        var payload = JSON.parse(await file.text());
        if (payload && payload.format === "apexvoidx-managed-store-preservation-v1") {
          manager.validateRawPreservation(payload);
          selectedRawPreservation = payload;
          panel.hidden = false;
          if (preview) preview.textContent =
            "MANAGED-STORE RAW PRESERVATION ONLY\n" +
            payload.items.length + " exact named-key entries. " +
            "This file preserves bytes but does not validate records or authorize automatic restore. Keep it outside this browser and use component-specific recovery controls.";
          if (prepareButton) prepareButton.disabled = true;
          if (commitButton) commitButton.disabled = true;
          if (rawDownloadButton) rawDownloadButton.hidden = false;
          if (rawDownloadButton) rawDownloadButton.disabled = false;
          if (reloadButton) reloadButton.hidden = true;
          report("Raw preservation file validated. No writes were made. You may download another copy, but it cannot be automatically restored.");
          return;
        }
        try {
          var checked = manager.validateBundle(payload);
          selectedBundle = payload;
          panel.hidden = false;
          if (preview) preview.textContent = packageSummary(payload);
          if (nativeStoreButton)
            nativeStoreButton.hidden = !payload.components.nativeStore.preservation;
          if (prepareButton) prepareButton.disabled = false;
          if (nativeStoreButton) nativeStoreButton.disabled = false;
          if (rawDownloadButton) rawDownloadButton.hidden = false;
          if (reloadButton) reloadButton.hidden = true;
          report("Package checksum and component preflight passed (" +
            checked.components + " named components). No records have been written. Next step downloads a safety copy of this browser's current managed records.");
        } catch (logicalError) {
          try {
            selectedRawPreservation = manager.rawPreservation(payload);
            panel.hidden = false;
            if (preview) preview.textContent =
              "LOGICAL RESTORE REFUSED — RAW PRESERVATION AVAILABLE\n" +
              "Component validation failed: " + errorText(logicalError) +
              "\nThe package contains exact raw storage bytes for the named ApexVoidX stores. These bytes are preservation evidence only; repair remains component-specific.";
            if (rawDownloadButton) {
              rawDownloadButton.hidden = false;
              rawDownloadButton.disabled = false;
            }
            if (prepareButton) prepareButton.disabled = true;
            if (commitButton) commitButton.disabled = true;
            report("Logical restore refused. Package checksum is valid and raw preservation bytes are available for a separate download. No records were changed.");
          } catch (rawError) {
            throw new Error(errorText(logicalError) +
              "; raw preservation unavailable: " + errorText(rawError));
          }
        }
      } catch (error) {
        report("Recovery package refused: " + errorText(error) +
          ". Existing browser data was not changed.");
      } finally {
        importInput.value = "";
      }
    });

    if (prepareButton) prepareButton.addEventListener("click", function () {
      if (!selectedBundle) {
        report("Select and validate a recovery package first.");
        return;
      }
      try {
        var prepared = manager.prepareRestore(selectedBundle);
        if (!prepared.ok) throw new Error(prepared.reason);
        downloadJson(prepared.safetyFileName, prepared.safetyBundle);
        safetyPrepared = true;
        if (confirmInput) {
          confirmInput.disabled = false;
          confirmInput.checked = false;
        }
        updateCommitAvailability();
        report("Pre-restore safety-copy download requested. Verify the file exists outside this browser. Only then check the confirmation and commit the merge. No imported records have been written yet.");
      } catch (error) {
        safetyPrepared = false;
        if (confirmInput) confirmInput.disabled = true;
        updateCommitAvailability();
        report("Restore preparation refused: " + errorText(error) +
          ". Nothing was imported.");
      }
    });

    if (confirmInput) confirmInput.addEventListener("change", updateCommitAvailability);
    if (writerElection && typeof writerElection.subscribe === "function")
      writerElection.subscribe(updateCommitAvailability);
    if (commitButton) commitButton.disabled = true;

    if (rawDownloadButton) rawDownloadButton.addEventListener("click", function () {
      try {
        if (!selectedRawPreservation) {
          if (!selectedBundle)
            throw new Error("Select a valid full recovery package or raw preservation file first.");
          selectedRawPreservation = manager.rawPreservation(selectedBundle);
        }
        downloadJson("apexvoidx-managed-store-preservation-v1.json",
          selectedRawPreservation);
        report("Exact managed-store preservation download requested. This file does not auto-restore any records.");
      } catch (error) {
        report("Managed-store raw preservation download refused: " + errorText(error));
      }
    });

    if (nativeStoreButton) nativeStoreButton.addEventListener("click", function () {
      if (!selectedBundle) return;
      try {
        var preserved = manager.nativeStorePreservation(selectedBundle);
        downloadJson("apexvoidx-native-store-recovery.json", preserved);
        report("Native Store exact-byte preservation subfile download requested. Use the existing Native Store review/attestation controls for any damaged-record repair; this bundle never repairs those records automatically.");
      } catch (error) {
        report("Native Store preservation export refused: " + errorText(error));
      }
    });

    if (commitButton) commitButton.addEventListener("click", async function () {
      if (!writerElection || writerElection.snapshot().state !== "writer") {
        report("Recovery commit refused: this tab is not the elected Native Store writer.");
        updateCommitAvailability();
        return;
      }
      if (!safetyPrepared || !confirmInput || !confirmInput.checked) {
        report("Save the pre-restore safety file and confirm before merging.");
        return;
      }
      commitButton.disabled = true;
      try {
        var result = await manager.commitRestore(true);
        if (!result.ok) {
          var rollbackText = result.rolledBack
            ? " All managed records were restored to their pre-import bytes."
            : " ROLLBACK INCOMPLETE: " + JSON.stringify(result.rollbackErrors || []);
          if (result.refreshRequired) {
            requireOwnerReload("Recovery merge refused: " + result.reason + rollbackText +
              " " + String(result.recoveryAdvice || ""));
          } else {
            report("Recovery merge refused: " + result.reason + rollbackText +
              " " + String(result.recoveryAdvice || ""));
            if (reloadButton) reloadButton.hidden = !result.rolledBack;
          }
          return;
        }
        var nativeNote = result.results.manualNativeStore
          ? " Native Store remains in its dedicated manual recovery flow; its raw bytes are preserved in the included subfile."
          : " Native Store healthy records merged without replacing local records.";
        var journalNote = result.journalCleanupPending
          ? " COMMITTED, BUT JOURNAL FINALIZATION IS PENDING: " +
            String(result.journalCleanupReason || "journal cleanup did not verify") +
            ". Ordinary browser-local writes remain fenced until the next elected writer reloads and verifies this committed after-image."
          : "";
        requireOwnerReload("Recovery merge completed. Existing histories were retained; Native Browsing auto-initiate is OFF and the imported session is paused." +
          nativeNote + journalNote + " The current page remains read-only until reload.");
        panel.dataset.restored = "true";
        if (confirmInput) { confirmInput.checked = false; confirmInput.disabled = true; }
        safetyPrepared = false;
        updateCommitAvailability();
      } catch (error) {
        report("Recovery merge failed: " + errorText(error) +
          ". Check the pre-restore safety package before further writes.");
      }
    });

    if (reloadButton) reloadButton.addEventListener("click", function () {
      root.location.reload();
    });
  }

  if (root.document) {
    if (root.document.readyState === "loading")
      root.document.addEventListener("DOMContentLoaded", bindOwnerRecoveryUI, {once:true});
    else bindOwnerRecoveryUI();
  }
})(typeof window !== "undefined" ? window : globalThis);
