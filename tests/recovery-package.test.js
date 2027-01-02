"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
globalThis.ApexVoidXTransactionWAL = require("../site/assets/transaction-wal.js");
const recoveryApi = require("../site/assets/recovery-package.js");
const hode = require("../site/assets/hode.js");
const writerApi = require("../site/assets/single-writer-election.js");

function memoryStorage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    get length() { return map.size; },
    key(index) { return Array.from(map.keys())[index] || null; },
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); },
    map
  };
}
function components(storage, flags) {
  flags = flags || {};
  const healthyNativeStore = flags.nativeStoreMode !== "preservation-only";
  const nativeKey = "apexvoidx-native-browsing-v2";
  const preservation = {
    format:"apexvoidx-native-store-recovery-v1",
    exportedAt:"2026-12-29T10:00:00.000Z",
    original:{key:"apexvoidx.native-store.v1",raw:null},
    quarantine:[], lock:{key:"apexvoidx.native-store.v1.quarantine-lock.v1",raw:null}
  };
  const vaultPayload = {schemaVersion:1,exportedAt:"2026-12-29T10:00:00.000Z",
    vault:[],learning:{weights:{},resolved:0,events:0},aci:null};
  const vault = {
    exportVerified() { return {verified:true,payload:vaultPayload}; },
    importState(payload) {
      storage.setItem("oddity-intelligence-vault-v1", JSON.stringify(payload.vault));
      storage.setItem("oddity-learning-v1", JSON.stringify(payload.learning));
      return {added:payload.vault.length,duplicates:0};
    }
  };
  const kernel = {
    exportState() { return {ok:true,export:{version:"alk-v2",length:0,head:"genesis",events:[]}}; },
    verifyExport(payload) { return payload && payload.head === "genesis" ? {ok:true} : {ok:false}; },
    importState(payload) {
      storage.setItem("apexvoidx-learning-kernel-v2", JSON.stringify(payload));
      if (typeof flags.onKernelImport === "function") flags.onKernelImport();
      return {ok:true,imported:payload.events.length};
    }
  };
  if (flags.asyncKernelImport) {
    kernel.importState = async function (payload) {
      flags.asyncKernelInvoked = true;
      await Promise.resolve();
      storage.setItem("apexvoidx-learning-kernel-v2",JSON.stringify(payload));
      return {ok:true,imported:payload.events.length};
    };
  }
  const governance = {
    exportState() { return {ok:true,export:{version:"apexvoidx-learning-governance-v2",length:0,head:"genesis",records:[]}}; },
    verifyExport(payload) { return payload && payload.head === "genesis" ? {ok:true} : {ok:false}; },
    importState(payload) {
      storage.setItem("apexvoidx-learning-governance-v2", JSON.stringify(payload));
      return {ok:true,imported:payload.records.length};
    }
  };
  const bridge = {
    exportState() {
      return {ok:true,export:{format:"apexvoidx-experience-bridge-v1",
        ledger:{length:0,head:"genesis",events:[]},
        pin:{length:0,head:"genesis",lessonsDigest:""},
        queue:[]}};
    },
    validateState(payload) { return payload && payload.format === "apexvoidx-experience-bridge-v1" ? {ok:true} : {ok:false,reason:"invalid"}; },
    importState(payload) {
      storage.setItem("apexvoidx-clr-ledger-v1", JSON.stringify(payload.ledger));
      storage.setItem("apexvoidx-experience-bridge-v1", JSON.stringify(payload.queue));
      return {ok:true,importedLedgerEvents:0,queued:0};
    }
  };
  const nativeBrowsing = {
    createState() {
      return {enabled:false,autoInitiate:false,running:false,lease:null,
        pendingIntent:null,ledger:[],task:null};
    },
    migrateState(input) {
      return input && Array.isArray(input.ledger)
        ? {ok:true,state:Object.assign(this.createState(),input)}
        : {ok:false,error:"invalid synthetic Native Browsing state"};
    },
    chainValid() { return true; }
  };
  const signalsTransfer = {
    exportState() { return {schemaVersion:2,signals:[]}; },
    validateState(payload) { if (!payload || !Array.isArray(payload.signals)) throw new Error("bad signals"); return true; },
    importState(payload) {
      storage.setItem("oddity-intelligence-signals-v1", JSON.stringify(payload.signals));
      return {ok:true,added:payload.signals.length,duplicates:0};
    }
  };
  const scannerTransfer = {
    exportState() { return {schemaVersion:1,history:[]}; },
    validateState(payload) { if (!payload || !Array.isArray(payload.history)) throw new Error("bad scanner history"); return true; },
    importState(target, payload) {
      target.setItem("oddity-console-scanner-history-v1", JSON.stringify(payload.history));
      return {ok:true,added:payload.history.length,duplicates:0};
    }
  };
  const nativeStoreAdapter = {
    KEY:"apexvoidx.native-store.v1",
    load() {
      if (flags.nativeStoreMode === "preservation-only")
        throw new Error("synthetic damaged Native Store");
      return [];
    },
    exportJson(records) { return JSON.stringify({version:"native-store-v1",records}); },
    exportRecoveryPackage() { return {json:JSON.stringify(preservation)}; },
    importJson(text) { return JSON.parse(text).records; },
    recoveryRequired() { return false; },
    merge(records) {
      if (flags.failNativeStoreMerge) {
        if (typeof flags.onNativeStoreMergeFailure === "function")
          flags.onNativeStoreMergeFailure();
        throw new Error("synthetic native-store write failure");
      }
      storage.setItem("apexvoidx.native-store.v1", JSON.stringify(records));
      return {records,added:records.length,duplicates:0,total:records.length};
    },
    mergeForRecovery(records) {
      return this.merge(records);
    }
  };
  return {oddityLearning:vault,kernel,governance,bridge,nativeBrowsing,
    nativeStoreAdapter,signalsTransfer,scannerTransfer};
}
function deterministicWriterElection(flags) {
  flags = flags || {};
  return {
    withWriter(callback) { return Promise.resolve().then(callback); },
    withRecoveryTransaction(callback) {
      const scope = {
        setWriteObserver() {},
        requireReloadBeforeWrites() {
          flags.reloadRequired = true;
          return true;
        },
        withWriter(componentCallback) {
          try { return Promise.resolve(componentCallback()); }
          catch (error) { return Promise.reject(error); }
        }
      };
      return Promise.resolve().then(() => callback(scope));
    }
  };
}
function manager(storage, flags) {
  // Explicit deterministic election for unit tests only. Production code
  // must receive the application-owned Design A election; no implicit
  // unlocked fallback is provided by createManager.
  const testWriterElection = deterministicWriterElection(flags);
  return recoveryApi.createManager(Object.assign({
    storage,hode,writerElection:testWriterElection
  },components(storage,flags)));
}
function makeBundle(store) {
  return manager(store).exportBundle();
}

test("owner recovery package exports named components with a HODE SHA-256 checksum", () => {
  const storage = memoryStorage({"unrelated-private-data":"must never be read or exported"});
  const bundle = makeBundle(storage);
  assert.equal(bundle.format, "apexvoidx-owner-recovery-package");
  assert.equal(bundle.schemaVersion, 1);
  assert.equal(bundle.checksumAlgorithm, "HODE-SHA-256");
  assert.match(bundle.checksum, /^[a-f0-9]{64}$/);
  assert.deepEqual(Object.keys(bundle.components).sort(), [
    "experienceBridge","experienceIndex","intelligenceSignals","lessonGovernance",
    "nativeBrowsing","nativeStore","scannerHistory","vault"
  ].sort());
  assert.equal(JSON.stringify(bundle).includes("unrelated-private-data"), false);
});

test("owner recovery package refuses modified payloads and wrong formats", () => {
  const source = manager(memoryStorage());
  const bundle = source.exportBundle();
  const target = manager(memoryStorage());
  const changed = JSON.parse(JSON.stringify(bundle));
  changed.components.vault.vault.push({id:"forged"});
  assert.throws(() => target.validateBundle(changed), /checksum mismatch/);
  assert.throws(() => target.validateBundle({format:"other"}), /supported APEXVOIDX/);
});

test("restore requires a downloaded safety snapshot and explicit owner confirmation", async () => {
  const current = memoryStorage({"oddity-intelligence-vault-v1":"local-vault",
    "apexvoidx-native-browsing-v2-lease":"target-profile-lease",
    "unrelated-private-data":"untouched"});
  const source = manager(memoryStorage());
  const backup = source.exportBundle();
  const flags = {};
  const target = manager(current,flags);
  const prepared = target.prepareRestore(backup);
  assert.equal(prepared.ok, true);
  assert.ok(prepared.safetyBundle.checksum);
  const refused = await target.commitRestore(false);
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /Owner confirmation/);
  const result = await target.commitRestore(true);
  assert.equal(result.ok, true);
  assert.equal(result.refreshRequired, true);
  assert.equal(flags.reloadRequired, true,
    "a successful restore must force the elected writer to refresh before any further canonical writes");
  assert.equal(current.getItem("unrelated-private-data"), "untouched");
  assert.equal(current.getItem("apexvoidx-native-browsing-v2") !== null, true);
  assert.equal(current.getItem("apexvoidx-native-browsing-v2-lease"), null,
    "successful restore invalidates the target profile's separate Native Browsing lease");
});

test("restore refuses if managed browser memory changes after safety snapshot preparation", async () => {
  const current = memoryStorage();
  const backup = makeBundle(memoryStorage());
  const target = manager(current);
  assert.equal(target.prepareRestore(backup).ok, true);
  current.setItem("oddity-learning-v1", "newer-local-data");
  const result = await target.commitRestore(true);
  assert.equal(result.ok, false);
  assert.match(result.reason, /changed after the safety copy/);
  assert.equal(current.getItem("oddity-learning-v1"), "newer-local-data");
});

test("failed component import rolls back all managed keys and preserves unrelated keys", async () => {
  const original = {
    "oddity-intelligence-vault-v1":"old-vault-bytes",
    "apexvoidx-learning-kernel-v2":"old-kernel-bytes",
    "apexvoidx-native-browsing-v2-lease":"target-lease-before-failed-restore",
    "unrelated-private-data":"never-captured"
  };
  const storage = memoryStorage(original);
  const backup = makeBundle(memoryStorage());
  const target = recoveryApi.createManager(Object.assign({
    storage,hode,failNativeStoreMerge:true,
    writerElection:deterministicWriterElection()
  },components(storage,{failNativeStoreMerge:true})));
  assert.equal(target.prepareRestore(backup).ok, true);
  const result = await target.commitRestore(true);
  assert.equal(result.ok, false);
  assert.equal(result.rolledBack, true);
  assert.equal(storage.getItem("oddity-intelligence-vault-v1"), original["oddity-intelligence-vault-v1"]);
  assert.equal(storage.getItem("apexvoidx-learning-kernel-v2"), original["apexvoidx-learning-kernel-v2"]);
  assert.equal(storage.getItem("apexvoidx-native-browsing-v2-lease"),
    original["apexvoidx-native-browsing-v2-lease"],
    "failed restore rolls back the target profile's separate lease");
  assert.equal(storage.getItem("unrelated-private-data"), "never-captured");
});

test("preservation-only Native Store is retained and never auto-restored", async () => {
  const source = memoryStorage();
  const bundle = recoveryApi.createManager(Object.assign({storage:source,hode},
    components(source,{nativeStoreMode:"preservation-only"}))).exportBundle();
  assert.equal(bundle.components.nativeStore.mode,"preservation-only");
  assert.equal(bundle.components.nativeStore.healthyBackup,null);
  const targetStorage = memoryStorage();
  const target = manager(targetStorage);
  const plan = target.prepareRestore(bundle);
  assert.equal(plan.ok,true);
  const result = await target.commitRestore(true);
  assert.equal(result.ok,true);
  assert.equal(result.results.manualNativeStore,true);
  assert.equal(target.nativeStorePreservation(bundle).format,"apexvoidx-native-store-recovery-v1");
  assert.equal(targetStorage.getItem("apexvoidx.native-store.v1"),null);
});

test("raw managed-store preservation is checksummed, exact and limited to named ApexVoidX keys", () => {
  const vaultEventLog = JSON.stringify({
    schema:"apexvoidx-vault-event-log",
    version:1,
    length:1,
    head:"synthetic-event-head",
    events:[{id:"synthetic-event-1",type:"vault.initialized"}]
  });
  const projectionQuarantineKey =
    "apexvoidx-vault-event-log-v1.projection-quarantine.20261229120000";
  const projectionQuarantineBytes = "{damaged-vault-projection-bytes";
  const original = {
    "oddity-intelligence-vault-v1":"{damaged-vault-bytes",
    "apexvoidx-vault-event-log-v1":vaultEventLog,
    [projectionQuarantineKey]:projectionQuarantineBytes,
    "apexvoidx.aci.v1.corrupt-backup":"{original-aci-corrupt-backup-bytes",
    "apexvoidx-learning-kernel-v2":"{damaged-kernel-bytes",
    "apexvoidx-unknowns-register-v1":"{unknowns-raw-bytes",
    "apexvoidx-prediction-ledger-v1":"{prediction-raw-bytes",
    "apexvoidx.odi.v1":"{odi-raw-bytes",
    "apexvoidx-acs-memory-v1":"{acs-raw-bytes",
    "apexvoidx-ime-memory-v1":"{ime-raw-bytes",
    "apexvoidx-pel-memory-v1":"{pel-raw-bytes",
    "unrelated-private-data":"must-not-be-captured"
  };
  const store = memoryStorage(original);
  const recovery = manager(store);
  const pkg = recovery.exportRawPreservation();
  assert.equal(pkg.format,"apexvoidx-managed-store-preservation-v1");
  assert.equal(pkg.schemaVersion,2,
    "new exports use schema v2 because they include the canonical Vault event journal");
  assert.equal(pkg.checksumAlgorithm,"HODE-SHA-256");
  assert.match(pkg.checksum,/^[a-f0-9]{64}$/);
  const byKey = new Map(pkg.items.map(item => [item.key,item.raw]));
  assert.equal(byKey.get("oddity-intelligence-vault-v1"),original["oddity-intelligence-vault-v1"]);
  assert.equal(byKey.get("apexvoidx-vault-event-log-v1"),vaultEventLog,
    "the canonical append-only Vault journal must be preserved byte-for-byte");
  assert.equal(byKey.get(projectionQuarantineKey),projectionQuarantineBytes,
    "corrupt Vault projections quarantined by the event store must also be preserved exactly");
  assert.equal(byKey.get("apexvoidx.aci.v1.corrupt-backup"),
    original["apexvoidx.aci.v1.corrupt-backup"],
    "ACI's legacy corruption backup must be included in the exact-byte preservation set");
  assert.equal(byKey.get("apexvoidx-learning-kernel-v2"),original["apexvoidx-learning-kernel-v2"]);
  [
    "apexvoidx-unknowns-register-v1",
    "apexvoidx-prediction-ledger-v1",
    "apexvoidx.odi.v1",
    "apexvoidx-acs-memory-v1",
    "apexvoidx-ime-memory-v1",
    "apexvoidx-pel-memory-v1"
  ].forEach(key => assert.equal(byKey.get(key),original[key],
    key + " is included as exact raw-preservation bytes"));
  assert.equal(byKey.has("apexvoidx-native-browsing-v2-lease"),false,
    "portable raw preservation deliberately excludes separate cross-tab session leases");
  assert.equal(byKey.has("unrelated-private-data"),false);
  assert.equal(recovery.validateRawPreservation(pkg).ok,true);
  const changed = JSON.parse(JSON.stringify(pkg));
  changed.items.find(item => item.key === "oddity-intelligence-vault-v1").raw = "replacement";
  assert.throws(() => recovery.validateRawPreservation(changed),/checksum mismatch/);
});

test("six auxiliary managed stores are preserved in the package but never auto-restored", async () => {
  const keys = [
    "apexvoidx-unknowns-register-v1",
    "apexvoidx-prediction-ledger-v1",
    "apexvoidx.odi.v1",
    "apexvoidx-acs-memory-v1",
    "apexvoidx-ime-memory-v1",
    "apexvoidx-pel-memory-v1"
  ];
  const sourceSeed = Object.fromEntries(keys.map((key, i) => [key, "source-raw-" + i]));
  const sourceStorage = memoryStorage(sourceSeed);
  const bundle = makeBundle(sourceStorage);
  const raw = new Map(bundle.rawPreservation.items.map(item => [item.key, item.raw]));
  keys.forEach(key => assert.equal(raw.get(key), sourceSeed[key],
    key + " must be part of the exact raw-preservation section"));

  const targetSeed = Object.fromEntries(keys.map((key, i) => [key, "target-raw-" + i]));
  const targetStorage = memoryStorage(targetSeed);
  const target = manager(targetStorage);
  assert.equal(target.prepareRestore(bundle).ok, true);
  const restored = await target.commitRestore(true);
  assert.equal(restored.ok, true);
  keys.forEach(key => assert.equal(targetStorage.getItem(key), targetSeed[key],
    key + " remains unchanged because no logical automatic importer exists"));
});

test("raw preservation v1 packages remain readable without a Vault event journal", () => {
  const recovery = manager(memoryStorage());
  const legacy = recovery.exportRawPreservation();
  legacy.schemaVersion = 1;
  legacy.items = legacy.items.filter(item =>
    item.key !== "apexvoidx-vault-event-log-v1" &&
    !item.key.startsWith("apexvoidx-vault-event-log-v1.projection-quarantine."));
  delete legacy.checksum;
  legacy.checksum = hode.sha256Hex(JSON.stringify(legacy));

  const checked = recovery.validateRawPreservation(legacy);
  assert.equal(checked.ok,true,
    "pre-event-store preservation schema remains importable");
  assert.equal(checked.schemaVersion,1);
  assert.equal(checked.vaultEventLogPreserved,false,
    "legacy package is not misrepresented as containing the canonical journal");
});

test("raw preservation can be downloaded even when logical validators are unavailable", () => {
  const store = memoryStorage({
    "oddity-intelligence-vault-v1":"{not-json",
    "unrelated-private-data":"must-remain-outside-the-package"
  });
  const recovery = recoveryApi.createManager({storage:store,hode});
  const pkg = recovery.exportRawPreservation();
  assert.equal(pkg.items.find(item => item.key === "oddity-intelligence-vault-v1").raw,"{not-json");
  assert.equal(pkg.items.some(item => item.key === "unrelated-private-data"),false);
  assert.throws(() => recovery.exportBundle(),/unavailable/);
});

test("Recovery Package fails closed when no Design A writer election is supplied", async () => {
  const current = memoryStorage({
    "oddity-intelligence-vault-v1":JSON.stringify([]),
    "apexvoidx-native-browsing-v2":JSON.stringify({
      enabled:false,autoInitiate:false,running:false,lease:null,
      pendingIntent:null,ledger:[],task:null
    }),
    "unrelated-private-data":"untouched"
  });
  const backup = makeBundle(memoryStorage());
  const target = recoveryApi.createManager(Object.assign({
    storage:current,hode
  },components(current)));
  assert.equal(target.prepareRestore(backup).ok,true);
  const before = Array.from(current.map.entries()).sort();
  const refused = await target.commitRestore(true);
  assert.equal(refused.ok,false);
  assert.match(refused.reason,/writer election is unavailable/i);
  assert.deepEqual(Array.from(current.map.entries()).sort(),before,
    "missing writer election must refuse before changing any managed or unrelated bytes");
});

test("Design A Recovery Package refuses unsupported writers before any managed storage write", async () => {
  const storage = memoryStorage({
    "oddity-intelligence-vault-v1":"original-vault",
    "apexvoidx-native-browsing-v2":JSON.stringify({
      enabled:false,autoInitiate:false,running:false,lease:null,
      pendingIntent:null,ledger:[],task:null
    }),
    "unrelated-private-data":"untouched"
  });
  const backup = makeBundle(memoryStorage());
  const unavailableElection = {
    withRecoveryTransaction() {
      const error = new Error("Safe writer election is unavailable; canonical writes are disabled.");
      error.name = "WriterUnavailableError";
      return Promise.reject(error);
    }
  };
  const target = recoveryApi.createManager(Object.assign({
    storage,hode,writerElection:unavailableElection
  },components(storage)));
  assert.equal(target.prepareRestore(backup).ok,true);
  const before = Array.from(storage.map.entries()).sort();
  const result = await target.commitRestore(true);
  assert.equal(result.ok,false);
  assert.match(result.reason,/writer election is unavailable/i);
  assert.deepEqual(Array.from(storage.map.entries()).sort(),before,
    "unsupported election must refuse before any managed or unrelated storage write");
});

test("Design A Recovery Package refuses a reader before any managed storage write", async () => {
  const storage = memoryStorage({
    "oddity-intelligence-vault-v1":"original-vault",
    "apexvoidx-native-browsing-v2":JSON.stringify({
      enabled:false, autoInitiate:false, running:false, lease:null,
      pendingIntent:null, ledger:[], task:null
    }),
    "unrelated-private-data":"untouched"
  });
  const backup = makeBundle(memoryStorage());
  const election = {
    withRecoveryTransaction() {
      const error = new Error("This tab is read-only. Another tab is the active writer.");
      error.name = "ReadOnlyWriterError";
      return Promise.reject(error);
    }
  };
  const target = recoveryApi.createManager(Object.assign({
    storage, hode, writerElection:election
  }, components(storage)));
  assert.equal(target.prepareRestore(backup).ok, true,
    "a valid backup and healthy target state must prepare before the ownership refusal is tested");
  const before = {
    vault:storage.getItem("oddity-intelligence-vault-v1"),
    browsing:storage.getItem("apexvoidx-native-browsing-v2"),
    unrelated:storage.getItem("unrelated-private-data")
  };
  const result = await target.commitRestore(true);
  assert.equal(result.ok, false);
  assert.match(result.reason, /read-only/i);
  assert.equal(storage.getItem("oddity-intelligence-vault-v1"), before.vault);
  assert.equal(storage.getItem("apexvoidx-native-browsing-v2"), before.browsing);
  assert.equal(storage.getItem("unrelated-private-data"), before.unrelated);
});

const TRANSACTION_KEY = "apexvoidx-owner-recovery-transaction-v1";

test("multi-store restore writes and verifies a before-image journal before the first managed mutation", async () => {
  const storage = memoryStorage({"unrelated-private-data":"untouched"});
  const baseSetItem = storage.setItem.bind(storage);
  let observedJournalBeforeMutation = false;
  storage.setItem = function (key, value) {
    if (key !== TRANSACTION_KEY && storage.getItem(TRANSACTION_KEY) !== null)
      observedJournalBeforeMutation = true;
    return baseSetItem(key, value);
  };

  const backup = makeBundle(memoryStorage());
  const target = manager(storage);
  assert.equal(target.prepareRestore(backup).ok, true);
  const committed = await target.commitRestore(true);

  assert.equal(committed.ok, true);
  assert.equal(observedJournalBeforeMutation, true,
    "the journal must be present before a component importer writes any managed key");
  assert.equal(storage.getItem(TRANSACTION_KEY), null,
    "a fully committed and finalized transaction removes its journal");
  assert.equal(storage.getItem("unrelated-private-data"), "untouched");
});

test("interrupted multi-store restore can be rolled back from its durable journal by the next elected writer", async () => {
  const original = {
    "oddity-intelligence-vault-v1":"old-vault-bytes",
    "oddity-learning-v1":"old-learning-bytes",
    "apexvoidx-learning-kernel-v2":"old-kernel-bytes",
    "apexvoidx-native-browsing-v2-lease":"target-lease-before-restore",
    "unrelated-private-data":"never-captured"
  };
  const storage = memoryStorage(original);
  const baseSetItem = storage.setItem.bind(storage);
  let rollbackWriteBlocked = false;
  storage.setItem = function (key, value) {
    if (rollbackWriteBlocked && key === "oddity-intelligence-vault-v1" &&
        value === original["oddity-intelligence-vault-v1"])
      throw new Error("synthetic crash-window rollback write failure");
    return baseSetItem(key, value);
  };

  const backup = makeBundle(memoryStorage());
  const failing = recoveryApi.createManager(Object.assign({
    storage,hode,
    writerElection:deterministicWriterElection()
  },components(storage,{
    failNativeStoreMerge:true,
    onNativeStoreMergeFailure() { rollbackWriteBlocked = true; }
  })));
  assert.equal(failing.prepareRestore(backup).ok, true);
  const incomplete = await failing.commitRestore(true);

  assert.equal(incomplete.ok, false);
  assert.equal(incomplete.rolledBack, false);
  assert.equal(incomplete.journalRetained, true);
  const journalBeforeRecovery = storage.getItem(TRANSACTION_KEY);
  assert.ok(journalBeforeRecovery, "prepared before-image journal remains after incomplete rollback");
  assert.equal(JSON.parse(journalBeforeRecovery).state, "prepared");

  rollbackWriteBlocked = false;
  const nextWriter = manager(storage);
  const recovered = await nextWriter.recoverInterruptedRestore();

  assert.equal(recovered.ok, true);
  assert.equal(recovered.recovered, true);
  assert.equal(recovered.rolledBack, true);
  assert.equal(storage.getItem(TRANSACTION_KEY), null);
  for (const [key, value] of Object.entries(original))
    assert.equal(storage.getItem(key), value, "recovery must restore exact pre-restore bytes for " + key);
});

test("a committed transaction journal is finalized without rolling back committed component data", async () => {
  const storage = memoryStorage();
  const baseRemoveItem = storage.removeItem.bind(storage);
  let retainJournal = true;
  storage.removeItem = function (key) {
    if (key === TRANSACTION_KEY && retainJournal) return;
    return baseRemoveItem(key);
  };
  const backup = makeBundle(memoryStorage());
  const target = manager(storage);
  assert.equal(target.prepareRestore(backup).ok, true);
  const result = await target.commitRestore(true);

  assert.equal(result.ok, true);
  assert.equal(result.journalCleanupPending, true);
  const committedJournal = JSON.parse(storage.getItem(TRANSACTION_KEY));
  assert.equal(committedJournal.schemaVersion, 3);
  assert.deepEqual(committedJournal.participants,
    ["vault","experienceIndex","experienceBridge","lessonGovernance",
      "nativeBrowsing","intelligenceSignals","scannerHistory","nativeStore"]);
  assert.deepEqual(committedJournal.acknowledgedParticipants,committedJournal.participants,
    "the committed WAL must contain acknowledgement from every recovery participant");
  assert.equal(committedJournal.state, "committed");
  assert.ok(Array.isArray(committedJournal.snapshot),
    "the journal stores a verified before-image set");
  assert.ok(Array.isArray(committedJournal.afterSnapshot),
    "the journal stores a verified after-image set");
  assert.equal(committedJournal.snapshotHash,
    hode.sha256Hex(JSON.stringify(committedJournal.snapshot)));
  assert.equal(committedJournal.afterSnapshotHash,
    hode.sha256Hex(JSON.stringify(committedJournal.afterSnapshot)));
  const committedVault = storage.getItem("oddity-intelligence-vault-v1");
  const beforeVaultEntry = committedJournal.snapshot.filter(entry =>
    entry.key === "oddity-intelligence-vault-v1")[0];
  assert.ok(beforeVaultEntry);

  // Divergent bytes match neither journal image and must never be overwritten.
  storage.setItem("oddity-intelligence-vault-v1","unexpected-post-commit-bytes");
  const nextWriter = manager(storage);
  const mismatch = await nextWriter.recoverInterruptedRestore();
  assert.equal(mismatch.ok, false);
  assert.match(mismatch.reason,/diverged/i);
  assert.ok(storage.getItem(TRANSACTION_KEY),
    "the committed journal remains when current bytes match neither image");
  assert.equal(storage.getItem("oddity-intelligence-vault-v1"),
    "unexpected-post-commit-bytes",
    "recovery must not overwrite unknown divergent data");

  // A crash after the commit marker may leave one or more keys on their
  // before-images. Replay must advance them to after-images idempotently.
  if (beforeVaultEntry.raw === null) storage.removeItem("oddity-intelligence-vault-v1");
  else storage.setItem("oddity-intelligence-vault-v1",beforeVaultEntry.raw);
  const baseSetItem = storage.setItem.bind(storage);
  let failOneReplayWrite = true;
  storage.setItem = function (key, value) {
    if (failOneReplayWrite && key === "oddity-intelligence-vault-v1" &&
        value === committedVault) {
      failOneReplayWrite = false;
      throw new Error("synthetic after-image replay write failure");
    }
    return baseSetItem(key, value);
  };

  retainJournal = false;
  const partial = await nextWriter.recoverInterruptedRestore();
  assert.equal(partial.ok,false);
  assert.match(partial.reason,/roll-forward is incomplete/i);
  assert.ok(storage.getItem(TRANSACTION_KEY),
    "a partially replayed committed journal must remain for an idempotent retry");

  const finalized = await nextWriter.recoverInterruptedRestore();
  assert.equal(finalized.ok, true);
  assert.equal(finalized.committed, true);
  assert.equal(finalized.rolledBack, false);
  assert.equal(finalized.afterImagesVerified,true);
  assert.equal(finalized.rolledForward,true);
  assert.equal(storage.getItem(TRANSACTION_KEY), null);
  assert.equal(storage.getItem("oddity-intelligence-vault-v1"), committedVault,
    "committed recovery must roll forward all stores to the checksummed after-image");
});

test("an invalid recovery transaction journal blocks exports and remains byte-for-byte untouched", async () => {
  const raw = "{invalid transaction journal bytes";
  const storage = memoryStorage({[TRANSACTION_KEY]:raw,
    "oddity-intelligence-vault-v1":"must-not-change"});
  const target = manager(storage);

  assert.throws(() => target.exportBundle(), /interrupted owner recovery transaction/i);
  assert.throws(() => target.exportRawPreservation(), /interrupted owner recovery transaction/i);
  const recovered = await target.recoverInterruptedRestore();

  assert.equal(recovered.ok, false);
  assert.match(recovered.reason, /corrupt JSON|envelope is invalid/i);
  assert.equal(storage.getItem(TRANSACTION_KEY), raw);
  assert.equal(storage.getItem("oddity-intelligence-vault-v1"), "must-not-change");
});


test("owner recovery commit requires a page reload before any stale same-tab module can write", async () => {
  const storage = memoryStorage();
  const locks = {
    request(name, options, callback) {
      return Promise.resolve(callback({name}));
    }
  };
  const election = writerApi.createElection({locks,navigator:{},window:null,storage});
  assert.equal((await election.startAndWait()).state,"writer");

  const parts = components(storage);
  let scopedMerge = false;
  const nativeStore = parts.nativeStoreAdapter;
  parts.nativeStoreAdapter = Object.assign({},nativeStore,{
    mergeForRecovery(records) {
      scopedMerge = true;
      return nativeStore.mergeForRecovery(records);
    }
  });
  const target = recoveryApi.createManager(Object.assign({
    storage,hode,writerElection:election
  },parts));
  const backup = makeBundle(memoryStorage());
  assert.equal(target.prepareRestore(backup).ok,true);

  let ordinaryWriteRan = false;
  const result = await target.commitRestore(true);
  assert.equal(result.ok,true,
    "component writers must use the explicit synchronous recovery scope");
  assert.equal(scopedMerge,true);
  assert.equal(storage.getItem(TRANSACTION_KEY),null,
    "successful recovery clears the completed journal");
  assert.equal(result.refreshRequired,true);
  assert.equal(election.snapshot().state,"refreshing",
    "a completed owner restore leaves this same page read-only until every local module is rehydrated");
  await assert.rejects(election.withWriter(() => { ordinaryWriteRan = true; }),
    {name:"WriterRefreshRequiredError"});
  assert.equal(ordinaryWriteRan,false);
  assert.equal(storage.getItem("oddity-intelligence-vault-v1"),"[]");
  assert.equal(storage.getItem("apexvoidx.native-store.v1"),"[]");

  election.stop();
});


test("a durable committed journal is never rolled back when its first read-back acknowledgement fails", async () => {
  const storage = memoryStorage();
  const baseSetItem = storage.setItem.bind(storage);
  const baseGetItem = storage.getItem.bind(storage);
  let failCommitReadbackOnce = false;
  storage.setItem = function (key,value) {
    baseSetItem(key,value);
    if (key === TRANSACTION_KEY) {
      try {
        if (JSON.parse(String(value)).state === "committed")
          failCommitReadbackOnce = true;
      } catch (_) {}
    }
  };
  storage.getItem = function (key) {
    if (key === TRANSACTION_KEY && failCommitReadbackOnce) {
      failCommitReadbackOnce = false;
      return "synthetic-readback-mismatch";
    }
    return baseGetItem(key);
  };

  const target = manager(storage);
  assert.equal(target.prepareRestore(makeBundle(memoryStorage())).ok,true);
  const result = await target.commitRestore(true);
  assert.equal(result.ok,true,
    "the persisted commit marker and after-image must take precedence over a transient acknowledgement error");
  assert.equal(result.committed,true);
  assert.equal(result.rolledBack,false);
  assert.equal(storage.getItem(TRANSACTION_KEY),null);
  assert.equal(storage.getItem("oddity-intelligence-vault-v1"),"[]",
    "the imported Vault after-image remains committed after the acknowledgement failure");
  assert.ok(storage.getItem("apexvoidx-learning-kernel-v2"));
});


test("Recovery Package refuses out-of-scope localStorage writes before touching unrelated bytes", async () => {
  class FencedStorage {
    constructor(initial) { this.map = new Map(Object.entries(initial || {})); }
    get length() { return this.map.size; }
    key(index) { return Array.from(this.map.keys())[index] || null; }
    getItem(key) { return this.map.has(String(key)) ? this.map.get(String(key)) : null; }
    setItem(key,value) { this.map.set(String(key),String(value)); }
    removeItem(key) { this.map.delete(String(key)); }
    clear() { this.map.clear(); }
  }

  const storage = new FencedStorage({
    "oddity-intelligence-vault-v1":"original-vault-bytes",
    "unrelated-private-data":"must-remain-untouched"
  });
  const fakeWindow = {
    Storage:FencedStorage, localStorage:storage,
    document:{visibilityState:"visible"},
    addEventListener(){}, removeEventListener(){},
    dispatchEvent(){}, CustomEvent:function(){}
  };
  const election = writerApi.createElection({
    locks:{request(name,options,callback) {
      return Promise.resolve().then(() => callback({name}));
    }},
    navigator:{},window:fakeWindow,storage
  });
  assert.equal((await election.startAndWait()).state,"writer");

  const parts = components(storage);
  const vault = parts.oddityLearning;
  parts.oddityLearning = Object.assign({},vault,{
    importState(payload) {
      const imported = vault.importState(payload);
      // A faulty component must not be able to change a key that the
      // Recovery Package did not include in its before/after images.
      storage.setItem("unrelated-private-data","unexpected-overwrite");
      return imported;
    }
  });
  const target = recoveryApi.createManager(Object.assign({
    storage,hode,writerElection:election
  },parts));
  const backup = makeBundle(memoryStorage());
  assert.equal(target.prepareRestore(backup).ok,true);

  const result = await target.commitRestore(true);
  assert.equal(result.ok,false);
  assert.match(result.reason,/unmanaged browser key/i);
  assert.equal(result.rolledBack,true);
  assert.equal(storage.getItem("oddity-intelligence-vault-v1"),"original-vault-bytes");
  assert.equal(storage.getItem("unrelated-private-data"),"must-remain-untouched");
  assert.equal(storage.getItem(TRANSACTION_KEY),null,
    "a successful rollback clears its prepared journal after byte verification");

  // Recovery latches reload before further writes on the same election instance.
  await assert.rejects(election.withWriter(() => {
    storage.setItem("oddity-intelligence-vault-v1","subsequent-elected-write");
  }), { name: "WriterRefreshRequiredError" });
  assert.equal(storage.getItem("oddity-intelligence-vault-v1"),"original-vault-bytes");
  election.stop();
});


test("unrelated writer operations and direct storage calls cannot borrow the active recovery permit", async () => {
  class FencedStorage {
    constructor(initial) { this.map = new Map(Object.entries(initial || {})); }
    get length() { return this.map.size; }
    key(index) { return Array.from(this.map.keys())[index] || null; }
    getItem(key) { return this.map.has(String(key)) ? this.map.get(String(key)) : null; }
    setItem(key,value) { this.map.set(String(key),String(value)); }
    removeItem(key) { this.map.delete(String(key)); }
    clear() { this.map.clear(); }
  }
  const storage = new FencedStorage();
  const fakeWindow = {Storage:FencedStorage,localStorage:storage,
    document:{visibilityState:"visible"},addEventListener(){},removeEventListener(){},
    dispatchEvent(){},CustomEvent:function(){}};
  const locks = {request(name,options,callback) {
    return Promise.resolve().then(() => callback({name}));
  }};
  const election = writerApi.createElection({locks,navigator:{},window:fakeWindow,storage});
  assert.equal((await election.startAndWait()).state,"writer");

  let unrelatedWriterResult = null;
  let directStorageError = null;
  let journalStorageError = null;
  const flags = {
    onKernelImport() {
      queueMicrotask(async () => {
        try {
          await election.withWriter(() => {
            storage.setItem("unrelated-private-data","unauthorized-writer");
          });
          unrelatedWriterResult = "unexpected-success";
        } catch (error) { unrelatedWriterResult = error.name; }
        try {
          storage.setItem("unrelated-private-data","unauthorized-direct-write");
        } catch (error) { directStorageError = error.name; }
        try {
          storage.setItem(TRANSACTION_KEY,"tampered-journal");
        } catch (error) { journalStorageError = error.name; }
      });
    }
  };
  const parts = components(storage,flags);
  const target = recoveryApi.createManager(Object.assign({
    storage,hode,writerElection:election
  },parts));
  assert.equal(target.prepareRestore(makeBundle(memoryStorage())).ok,true);
  const committed = await target.commitRestore(true);
  assert.equal(committed.ok,false);
  assert.equal(committed.rolledBack,true);
  assert.match(committed.reason,/explicit synchronous permit/i);

  assert.equal(unrelatedWriterResult,"RecoveryWriteScopeRequiredError",
    "an unrelated withWriter call must not inherit the recovery component permit");
  assert.equal(directStorageError,"RecoveryWriteScopeRequiredError",
    "a raw localStorage call outside the synchronous component permit must be refused");
  assert.equal(journalStorageError,"RecoveryWriteScopeRequiredError",
    "the reserved WAL key must not be rewritten outside the explicit recovery scope");
  assert.equal(storage.getItem(TRANSACTION_KEY),null,
    "an unrelated callback cannot forge a recovery journal after commit");
  assert.equal(storage.getItem("unrelated-private-data"),null);
  election.stop();
});


test("Recovery Package rejects async component import APIs before invoking or scheduling their writes", async () => {
  const original = {
    "oddity-intelligence-vault-v1":"pre-restore-vault-bytes",
    "apexvoidx-learning-kernel-v2":"pre-restore-kernel-bytes",
    "unrelated-private-data":"untouched"
  };
  const storage = memoryStorage(original);
  const flags = {asyncKernelImport:true,asyncKernelInvoked:false};
  const target = recoveryApi.createManager(Object.assign({
    storage,hode,writerElection:deterministicWriterElection()
  },components(storage,flags)));
  assert.equal(target.prepareRestore(makeBundle(memoryStorage())).ok,true);

  const result = await target.commitRestore(true);
  assert.equal(result.ok,false);
  assert.match(result.reason,/must be a synchronous import API/i);
  assert.equal(result.rolledBack,true);
  assert.equal(flags.asyncKernelInvoked,false,
    "the async import function must be refused before it can begin executing");
  for (const [key,value] of Object.entries(original))
    assert.equal(storage.getItem(key),value);
  await new Promise(resolve => setImmediate(resolve));
  for (const [key,value] of Object.entries(original))
    assert.equal(storage.getItem(key),value,
      "no delayed async component write may land after rollback for " + key);
});
