"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const api = require("../site/assets/single-writer-election.js");

function fakeLocks(mode) {
  let held = false;
  return {
    request(name, options, callback) {
      assert.equal(name, "avx:writer");
      assert.equal(options.mode, "exclusive");
      assert.equal(options.ifAvailable, true);
      if (mode === "unavailable") return Promise.resolve(callback(null));
      if (held) return Promise.resolve(callback(null));
      held = true;
      return Promise.resolve(callback({ name })).finally(() => { held = false; });
    }
  };
}

test("Design A uses the exact exclusive ifAvailable Web Lock name", async () => {
  const locks = fakeLocks("available");
  const election = api.createElection({ locks, navigator: {}, window: null });
  assert.equal(election.LOCK_NAME, "avx:writer");
  const state = await election.startAndWait();
  assert.equal(state.state, "writer");
  election.stop();
});

test("writer mutation is refused while initial election is pending", async () => {
  let resolveRequest;
  const locks = { request() {
    return new Promise(resolve => { resolveRequest = resolve; });
  }};
  const election = api.createElection({ locks, navigator: {}, window: null });
  election.start();
  assert.equal(election.snapshot().state, "pending");
  let called = false;
  await assert.rejects(election.withWriter(() => { called = true; }),
    { name: "WriterUnavailableError" });
  assert.equal(called, false);
  await new Promise(resolve => setImmediate(resolve));
  resolveRequest(false);
  election.stop();
});

test("reader write attempts return a typed refusal without invoking callback", async () => {
  const election = api.createElection({ locks: fakeLocks("unavailable"), navigator: {}, window: null });
  const state = await election.startAndWait();
  assert.equal(state.state, "reader");
  let called = false;
  await assert.rejects(election.withWriter(() => { called = true; }), { name: "ReadOnlyWriterError" });
  assert.equal(called, false);
  election.stop();
});

test("unsupported Web Locks fail closed with a typed error", async () => {
  const election = api.createElection({ locks: null, navigator: {}, window: null });
  const state = await election.startAndWait();
  assert.equal(state.state, "unsupported");
  await assert.rejects(election.withWriter(() => {}), { name: "WriterUnavailableError" });
  election.stop();
});

test("stop releases the lifetime lock and clears writer state", async () => {
  const locks = { request(name, options, callback) {
    return Promise.resolve(callback({ name }));
  }};
  const election = api.createElection({ locks, navigator: {}, window: null });
  const state = await election.startAndWait();
  assert.equal(state.state, "writer");
  election.stop();
  assert.equal(election.snapshot().state, "stopped");
});

test("browser smoke has no dangling reference to the deleted transaction coordinator", () => {
  const fs = require("node:fs");
  const smoke = fs.readFileSync(require("node:path").join(__dirname, "../scripts/browser-smoke.js"), "utf8");
  assert.doesNotMatch(smoke, /verifyStoreWriteCoordinatorPersistentProfile/);
});

test("offline shell caches Intelligence scripts when that route is visited", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const serviceWorker = fs.readFileSync(path.join(__dirname, "../site/sw.js"), "utf8");
  const intelligenceHtml = fs.readFileSync(path.join(__dirname, "../site/intelligence/index.html"), "utf8");
  const registrar = fs.readFileSync(path.join(__dirname, "../site/assets/offline-shell.js"), "utf8");
  const assets = Array.from(intelligenceHtml.matchAll(/<script[^>]+src="\.\.\/assets\/([^"]+)"/g),
    match => "assets/" + match[1]);
  const shell = serviceWorker.match(/var SHELL_PATHS = \[([\s\S]*?)\];/);
  assert.ok(shell, "service worker declares its install-only navigation shell");
  assert.ok(assets.includes("assets/single-writer-election.js"),
    "the shared Design A election must load before Intelligence stores");
  assert.ok(assets.includes("assets/intelligence-module-loader.js"),
    "the optional module loader remains part of the Intelligence route");
  for (const asset of assets) {
    assert.ok(!shell[1].includes('"' + asset + '"'),
      asset + " is cached by the route that requests it, not by homepage installation");
  }
  assert.match(registrar, /staticResources\(\)/,
    "the page registers its own scripts, styles and images for caching");
  assert.match(serviceWorker, /APEXVOIDX_CACHE_STATIC_RESOURCES/);
  assert.match(serviceWorker, /STATIC_EXTENSION/);
});


test("stop disables new writes but retains the exclusive lock until an in-flight async writer settles", async () => {
  let lockHeld = false;
  const locks = {
    request(name, options, callback) {
      return Promise.resolve().then(() => {
        lockHeld = true;
        return callback({name});
      }).finally(() => { lockHeld = false; });
    }
  };
  let releaseOperation;
  let started;
  const startedPromise = new Promise(resolve => { started = resolve; });
  const operationGate = new Promise(resolve => { releaseOperation = resolve; });
  class FakeStorage {
    constructor() { this.values = new Map(); }
    getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
    setItem(key,value) { this.values.set(key,String(value)); }
    removeItem(key) { this.values.delete(key); }
    clear() { this.values.clear(); }
  }
  const localStorage = new FakeStorage();
  const fakeWindow = {Storage:FakeStorage,localStorage,document:{},
    addEventListener(){},removeEventListener(){},dispatchEvent(){},CustomEvent:function(){}};
  const election = api.createElection({locks,navigator:{},window:fakeWindow,storage:localStorage});
  assert.equal((await election.startAndWait()).state,"writer");

  const operation = election.withWriter(async () => {
    started();
    await operationGate;
    localStorage.setItem("write-after-stop","must-not-land");
    return "finished";
  });
  await startedPromise;
  assert.equal(lockHeld,true);

  election.stop();
  assert.equal(election.snapshot().state,"stopped");
  assert.equal(lockHeld,true,
    "stopping the tab must not release its cross-context lock while a writer is still mutating");
  await assert.rejects(election.withWriter(() => "must not run"),
    {name:"WriterUnavailableError"});

  releaseOperation();
  await assert.rejects(operation,{name:"WriterUnavailableError"});
  assert.equal(localStorage.getItem("write-after-stop"),null,
    "an in-flight async writer must not mutate after stop has revoked its state");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(lockHeld,false,"the lifetime lock is released after the in-flight operation settles");
});

test("interrupted recovery journal fences ordinary elected writes but permits its recovery scope", async () => {
  const journalKey = "apexvoidx-owner-recovery-transaction-v1";
  const values = new Map([[journalKey,"prepared-journal"]]);
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key,value) { values.set(key,String(value)); },
    removeItem(key) { values.delete(key); }
  };
  const locks = {
    request(name, options, callback) {
      return Promise.resolve(callback({name}));
    }
  };
  const election = api.createElection({locks,navigator:{},window:null,storage});
  assert.equal((await election.startAndWait()).state,"writer");

  let ordinaryCalled = false;
  await assert.rejects(election.withWriter(() => { ordinaryCalled = true; }),
    {name:"RecoveryTransactionPendingError"});
  assert.equal(ordinaryCalled,false);

  let nestedWriterCalled = false;
  let ordinaryDuringRecovery = null;
  const recovery = await election.withRecoveryTransaction(async scope => {
    await scope.withWriter(() => { nestedWriterCalled = true; });
    try { await election.withWriter(() => {}); }
    catch (error) { ordinaryDuringRecovery = error.name; }
    return "reconciled";
  });
  assert.equal(recovery,"reconciled");
  assert.equal(nestedWriterCalled,true,
    "component adapters use the explicit synchronous recovery scope");
  assert.equal(ordinaryDuringRecovery,"RecoveryWriteScopeRequiredError",
    "an unrelated writer cannot borrow the active recovery permit");

  await assert.rejects(election.withWriter(() => {}),
    {name:"RecoveryTransactionPendingError"},
    "the recovery scope cannot be used to re-enable ordinary writes while the journal still exists");
  assert.throws(() => election.assertCanMutate(),
    {name:"RecoveryTransactionPendingError"},
    "synchronous legacy stores must be fenced by the same recovery journal");

  storage.removeItem(journalKey);
  assert.equal(election.assertCanMutate(),true);
  let resumed = false;
  await election.withWriter(() => { resumed = true; });
  assert.equal(resumed,true);
  election.stop();
});


test("homepage Scanner loads the shared election before its async history writer", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname,"../site/index.html"),"utf8");
  const consoleSource = fs.readFileSync(path.join(__dirname,"../site/assets/console.js"),"utf8");
  const electionAt = html.indexOf('src="assets/single-writer-election.js"');
  const consoleAt = html.indexOf('src="assets/console.js"');
  assert.ok(electionAt >= 0 && consoleAt > electionAt,
    "the homepage must initialize the shared writer election before the Scanner module");
  assert.match(consoleSource,/async function saveHistory\(/);
  assert.match(consoleSource,/await election\.withWriter\(function \(\) \{[\s\S]*?localStorage\.setItem\(HISTORY_KEY/);
  assert.match(consoleSource,/await election\.withWriter\(function \(\) \{[\s\S]*?localStorage\.removeItem\(HISTORY_KEY/);
  assert.match(consoleSource,/async function executeScan\(/);
  assert.match(consoleSource,/await election\.withWriter\(async function \(\) \{[\s\S]*?runMode\(mode, query, profile\)/);
  assert.match(consoleSource,/await recordScan\(mode, query/);
});


test("Intelligence local draft writes use the shared election and async recovery transfer", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const source = fs.readFileSync(path.join(__dirname,"../site/assets/intelligence.js"),"utf8");
  const recovery = fs.readFileSync(path.join(__dirname,"../site/assets/recovery-package.js"),"utf8");
  assert.match(source,/async function persistLocal\(/);
  assert.match(source,/var election = window\.ApexVoidXWriterElectionInstance/);
  assert.match(source,/await election\.withWriter\(write\)/);
  assert.match(source,/await recoveryScope\.withWriter\(write\)/);
  assert.match(source,/localStorage\.setItem\(STORAGE_KEY, serialized\)/);
  assert.match(source,/async function promoteSignal\(/);
  assert.match(source,/async function saveDraft\(/);
  assert.match(source,/await persistLocal\(result\.local\)/);
  assert.match(source,/importState: async function \(payload, recoveryScope\)/);
  assert.match(source,/async function \(\) \{[\s\S]*?await election\.withWriter\(function \(\) \{[\s\S]*?OddityLearning\.recordOutcome/);
  assert.match(source,/await election\.withWriter\(function \(\) \{[\s\S]*?OddityLearning\.importState\(payload\)/);
  assert.match(source,/async function \(\) \{[\s\S]*?await persistLocal\(\[entry\]\.concat\(localSignals\)\)/);
  assert.match(recovery,/await signalsTransfer\.importState\(\s*c\.intelligenceSignals,\s*recoveryScope\s*\)/);
});


test("synchronous canonical store writers fail closed without the shared elected writer", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const read = file => fs.readFileSync(path.join(__dirname,"..",file),"utf8");
  const guarded = [
    ["site/assets/learning.js",/function assertMutationAllowed\(\)[\s\S]*?election\.assertCanMutate\(\)[\s\S]*?function commitVaultEvents[\s\S]*?assertMutationAllowed\(\)/],
    ["site/assets/vault-event-store.js",/function assertMutationAllowed\(\)[\s\S]*?election\.assertCanMutate\(\)[\s\S]*?function writeRawVerified[\s\S]*?assertMutationAllowed\(\)/],
    ["site/assets/experience-bridge.js",/function assertMutationAllowed\(\)[\s\S]*?election\.assertCanMutate\(\)[\s\S]*?function setStored[\s\S]*?assertMutationAllowed\(\)/],
    ["site/assets/learning-kernel.js",/function assertMutationAllowed\(\)[\s\S]*?election\.assertCanMutate\(\)[\s\S]*?function save\(state\)[\s\S]*?assertMutationAllowed\(\)/],
    ["site/assets/learning-governance.js",/function assertMutationAllowed\(\)[\s\S]*?election\.assertCanMutate\(\)[\s\S]*?function save\(state\)[\s\S]*?assertMutationAllowed\(\)/],
    ["site/assets/scanner-history-transfer.js",/function importState\(storage, payload\)[\s\S]*?election\.assertCanMutate\(\)/],
    ["site/assets/prediction-ledger-ui.js",/function save\(records\)[\s\S]*?election\.assertCanMutate\(\)/],
    ["site/assets/unknowns-register.js",/save: function \(register\)[\s\S]*?election\.assertCanMutate\(\)/],
  ];
  guarded.forEach(([file, pattern]) => {
    assert.match(read(file),pattern,file + " must require the elected writer before storage mutation");
  });
});

test("all app entry pages install the central localStorage fence before mutable modules", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const home = fs.readFileSync(path.join(__dirname,"../site/index.html"),"utf8");
  const intelligence = fs.readFileSync(path.join(__dirname,"../site/intelligence/index.html"),"utf8");
  const election = fs.readFileSync(path.join(__dirname,"../site/assets/single-writer-election.js"),"utf8");
  const native = fs.readFileSync(path.join(__dirname,"../site/assets/native-browsing.js"),"utf8");
  const homeElection = 'src="assets/single-writer-election.js"';
  const intelligenceElection = 'src="../assets/single-writer-election.js"';
  assert.ok(home.indexOf(homeElection) >= 0 &&
    home.indexOf(homeElection) < home.indexOf('src="assets/console.js"'));
  assert.ok(intelligence.indexOf(intelligenceElection) >= 0 &&
    intelligence.indexOf(intelligenceElection) < intelligence.indexOf('src="../assets/learning.js"'));
  assert.ok(intelligence.includes('src="../assets/intelligence-module-loader.js"'));
  assert.match(election,/function installLocalStorageFence\(storage, StorageCtor, checker\)/);
  assert.match(election,/var methods = \["setItem", "removeItem", "clear"\]/);
  assert.match(election,/if \(method === "setItem" && key === CHANGE_KEY\) return/);
  assert.match(election,/function assertCanMutate\(\)[\s\S]*?assertNoInterruptedRecoveryTransaction\(\)/);
  assert.match(native,/function save\(\)[\s\S]*?persistVerifiedState\(localStorage, KEY, state\)\.ok/,
    "Native Browsing state writes require exact read-back verification behind the central fence");
  assert.match(native,/function heartbeatTick\(\)[\s\S]*?persistVerifiedLeaseHeartbeat\(localStorage, LEASE_KEY/,
    "Native Browsing lease heartbeats require exact read-back verification behind the central fence");
  assert.match(native,/paused fail-closed: lease heartbeat was not verified/,
    "heartbeat persistence failures must disable the browsing session");
});


test("browser localStorage prototype fence blocks legacy synchronous bypasses", async () => {
  class FakeStorage {
    constructor() { this.values = new Map(); }
    getItem(key) { return this.values.has(String(key)) ? this.values.get(String(key)) : null; }
    setItem(key,value) { this.values.set(String(key),String(value)); }
    removeItem(key) { this.values.delete(String(key)); }
    clear() { this.values.clear(); }
  }
  const localStorage = new FakeStorage();
  const sessionStorage = new FakeStorage();
  const waiters = [];
  const locks = {
    request(name, options, callback) {
      return new Promise(resolve => {
        waiters.push(() => {
          const acquired = callback({name});
          Promise.resolve(acquired).then(resolve);
        });
      });
    }
  };
  const fakeWindow = {
    Storage:FakeStorage, localStorage, sessionStorage,
    document:{visibilityState:"visible"},
    addEventListener(){}, removeEventListener(){},
    dispatchEvent(){}, CustomEvent:function CustomEvent(){}
  };
  const election = api.createElection({
    locks, navigator:{}, window:fakeWindow, storage:localStorage
  });
  assert.equal(election.storageFence().installed,true);
  assert.equal(election.storageFence().applicable,true);
  election.start();
  await new Promise(resolve => setImmediate(resolve));
  waiters.shift()();
  await election.whenReady();
  assert.equal(election.snapshot().state,"writer");

  // Existing synchronous app modules cannot write or delete around the API,
  // including calls made through the shared Storage prototype itself.
  localStorage.setItem("legacy-canonical-key","writer-value");
  assert.equal(localStorage.getItem("legacy-canonical-key"),"writer-value");
  FakeStorage.prototype.setItem.call(localStorage,"prototype-call","writer-value");
  assert.equal(localStorage.getItem("prototype-call"),"writer-value");
  assert.throws(() => localStorage.clear(),{name:"StorageClearForbiddenError"});
  assert.equal(localStorage.getItem("legacy-canonical-key"),"writer-value",
    "clear is always refused, even by the elected writer");

  // Per-tab state is not part of the shared localStorage fence.
  sessionStorage.setItem("apexvoidx-nb-tab","tab-local-value");
  assert.equal(sessionStorage.getItem("apexvoidx-nb-tab"),"tab-local-value");

  // The election's own storage notification remains exempt from app-write checks.
  const readerStorage = new FakeStorage();
  const readerWindow = Object.assign({},fakeWindow,{localStorage:readerStorage});
  const reader = api.createElection({
    locks:{request(name,options,callback) { return Promise.resolve(callback(null)); }},
    navigator:{},window:readerWindow,storage:readerStorage
  });
  await reader.startAndWait();
  assert.equal(reader.snapshot().state,"reader");
  readerStorage.setItem("avx:writer:changed","coordination-only");
  assert.throws(() => FakeStorage.prototype.setItem.call(
    readerStorage,"legacy-canonical-key","prototype-reader-write"),
    {name:"ReadOnlyWriterError"});
  assert.throws(() => readerStorage.setItem("legacy-canonical-key","reader-write"),
    {name:"ReadOnlyWriterError"});
  assert.throws(() => readerStorage.removeItem("legacy-canonical-key"),
    {name:"ReadOnlyWriterError"});

  // A pending WAL fences all normal writes; only the elected recovery scope
  // may update stores and clear the marker.
  await election.withRecoveryTransaction(scope => scope.withWriter(() => {
    localStorage.setItem("apexvoidx-owner-recovery-transaction-v1","prepared");
  }));
  assert.throws(() => localStorage.setItem("other-store","must-be-blocked"),
    {name:"RecoveryTransactionPendingError"});
  await election.withRecoveryTransaction(scope => scope.withWriter(() => {
    localStorage.setItem("other-store","recovered");
    localStorage.removeItem("apexvoidx-owner-recovery-transaction-v1");
  }));
  assert.equal(localStorage.getItem("other-store"),"recovered");
  assert.equal(localStorage.getItem("apexvoidx-owner-recovery-transaction-v1"),null);

  election.stop();
  reader.stop();
});

test("failing to interpose on the browser Storage prototype refuses application writes", () => {
  class UnpatchableStorage {
    getItem() { return null; }
    setItem() {}
    removeItem() {}
    clear() {}
  }
  const storage = new UnpatchableStorage();
  Object.preventExtensions(storage);
  const original = Object.getOwnPropertyDescriptor(UnpatchableStorage.prototype,"setItem");
  Object.defineProperty(UnpatchableStorage.prototype,"setItem",{
    configurable:false,writable:false,value:original.value
  });
  const fakeWindow = {Storage:UnpatchableStorage,localStorage:storage,document:{}};
  const election = api.createElection({
    locks:{request() { return Promise.resolve(); }},
    navigator:{},window:fakeWindow,storage
  });
  assert.equal(election.storageFence().applicable,true);
  assert.equal(election.storageFence().installed,false);
  assert.ok(election.storageFence().reason);
  assert.doesNotMatch(election.storageFence().reason,/instanceError is not defined/);
  assert.equal(election.start().state,"unsupported");
  assert.throws(() => election.assertCanMutate(),
    {name:"WriterUnavailableError"});
  election.stop();
});


test("Storage instance fallback remains fenced when the browser prototype cannot be patched", async () => {
  class LockedPrototypeStorage {
    constructor() { this.values = new Map(); }
    getItem(key) { return this.values.has(String(key)) ? this.values.get(String(key)) : null; }
    setItem(key,value) { this.values.set(String(key),String(value)); }
    removeItem(key) { this.values.delete(String(key)); }
    clear() { this.values.clear(); }
  }
  const original = Object.getOwnPropertyDescriptor(LockedPrototypeStorage.prototype,"setItem");
  Object.defineProperty(LockedPrototypeStorage.prototype,"setItem",{
    configurable:false,writable:false,value:original.value
  });
  const storage = new LockedPrototypeStorage();
  const fakeWindow = {
    Storage:LockedPrototypeStorage, localStorage:storage,
    document:{visibilityState:"visible"},
    addEventListener(){},removeEventListener(){},
    dispatchEvent(){},CustomEvent:function(){}
  };
  const election = api.createElection({
    locks:{request(name,options,callback) { return Promise.resolve(callback({name})); }},
    navigator:{},window:fakeWindow,storage
  });
  assert.equal(election.storageFence().installed,true);
  assert.equal(election.storageFence().mode,"instance-fallback");
  await election.startAndWait();
  assert.equal(election.snapshot().state,"writer");
  storage.setItem("fallback-writer","allowed");
  assert.equal(storage.getItem("fallback-writer"),"allowed");
  election.stop();
});

test("browser context without a Storage constructor does not become an unfenced writer", () => {
  const storage = {getItem(){return null;},setItem(){},removeItem(){},clear(){}};
  let lockRequested = false;
  const election = api.createElection({
    locks:{request(){lockRequested=true;return Promise.resolve();}},
    navigator:{},
    window:{document:{},localStorage:storage},
    storage
  });
  assert.equal(election.storageFence().installed,false);
  assert.equal(election.start().state,"unsupported");
  assert.equal(lockRequested,false);
  election.stop();
});


test("a reader reloads after promotion before any stale in-memory state becomes writable", async () => {
  class FakeStorage {
    constructor() { this.values = new Map(); }
    getItem(key) { return this.values.has(String(key)) ? this.values.get(String(key)) : null; }
    setItem(key,value) { this.values.set(String(key),String(value)); }
    removeItem(key) { this.values.delete(String(key)); }
    clear() { this.values.clear(); }
  }
  const localStorage = new FakeStorage();
  let otherTabOwnsLock = true;
  let reloadCallback = null;
  let reloadCount = 0;
  const events = {};
  const fakeWindow = {
    Storage:FakeStorage,localStorage,document:{visibilityState:"visible"},
    location:{reload(){reloadCount++;}},
    setTimeout(fn){reloadCallback=fn;return 17;},
    clearTimeout(){reloadCallback=null;},
    addEventListener(name,fn){events[name]=fn;},
    removeEventListener(name){delete events[name];},
    dispatchEvent(){},CustomEvent:function(){}
  };
  const locks = {
    request(name,options,callback) {
      return Promise.resolve().then(() => {
        if (otherTabOwnsLock) return callback(null);
        return callback({name});
      });
    }
  };
  const election = api.createElection({
    locks,navigator:{},window:fakeWindow,storage:localStorage,retryMs:2
  });
  assert.equal((await election.startAndWait()).state,"reader");
  otherTabOwnsLock = false;
  events.focus();
  await new Promise(resolve => setTimeout(resolve,300));

  assert.equal(election.snapshot().state,"refreshing");
  assert.equal(election.snapshot().writable,false);
  assert.throws(() => election.assertCanMutate(),{name:"WriterRefreshRequiredError"});
  assert.equal(reloadCount,0);
  assert.equal(typeof reloadCallback,"function");

  reloadCallback();
  assert.equal(reloadCount,1,
    "the reader must reload to rehydrate every browser-local component before writes are enabled");
  election.stop();
});


test("Native Store UI explains the rehydration pause and keeps all writes disabled until writer state", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const ui = fs.readFileSync(path.join(__dirname,"../site/assets/native-store-ui.js"),"utf8");
  assert.match(ui,/state\.state === "refreshing"[\s\S]*?reloading before writes are enabled/);
  assert.match(ui,/saveButton\.disabled = state\.state !== "writer"/);
  assert.match(ui,/recoveryRunButton\.disabled = !writable/);
  assert.match(ui,/recoveryStartEmptyButton\.disabled = !writable/);
});


test("browser context without localStorage fails closed before requesting the writer lock", () => {
  let lockRequested = false;
  const election = api.createElection({
    locks:{request(){lockRequested=true;return Promise.resolve();}},
    navigator:{},
    window:{Storage:function Storage(){},document:{}}
  });
  assert.equal(election.storageFence().installed,false);
  assert.equal(election.start().state,"unsupported");
  assert.equal(lockRequested,false);
  assert.throws(() => election.assertCanMutate(),
    {name:"WriterUnavailableError"});
  election.stop();
});

test("browser context whose localStorage getter throws fails closed", () => {
  let lockRequested = false;
  const fakeWindow = {Storage:function Storage(){},document:{}};
  Object.defineProperty(fakeWindow,"localStorage",{
    configurable:true,get(){throw new Error("storage access denied");}
  });
  const election = api.createElection({
    locks:{request(){lockRequested=true;return Promise.resolve();}},
    navigator:{},window:fakeWindow
  });
  assert.equal(election.start().state,"unsupported");
  assert.equal(lockRequested,false);
  assert.throws(() => election.assertCanMutate(),
    {name:"WriterUnavailableError"});
  election.stop();
});


test("browser context with an unusable localStorage Storage proxy fails closed", () => {
  class FakeStorage {
    getItem() { return null; }
    setItem() {}
    removeItem() {}
    clear() {}
  }
  const pair = Proxy.revocable(new FakeStorage(), {});
  pair.revoke();
  let lockRequested = false;
  const election = api.createElection({
    locks:{request(){lockRequested=true;return Promise.resolve();}},
    navigator:{},
    window:{Storage:FakeStorage,localStorage:pair.proxy,document:{}}
  });
  assert.equal(election.storageFence().installed,false);
  assert.equal(election.start().state,"unsupported");
  assert.equal(lockRequested,false);
  election.stop();
});


test("homepage Scanner displays writer state and disables all browser-local mutators for readers", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname,"../site/index.html"),"utf8");
  const source = fs.readFileSync(path.join(__dirname,"../site/assets/console.js"),"utf8");
  assert.match(html,/<p class="writer-status" id="writer-status" role="status" aria-live="polite"/);
  assert.match(source,/writerStatus: byId\("writer-status"\)/);
  assert.match(source,/runButton: byId\("scanner-run-button"\)/);
  assert.match(source,/writerElection\.subscribe\(updateWriterStatus\)/);
  assert.match(source,/writerElection\.whenReady\(\)\.then\(updateWriterStatus\)/);
  assert.match(source,/elements\.runButton\.disabled = !writable/);
  assert.match(source,/elements\.importButton\.disabled = !writable/);
  assert.match(source,/elements\.importFile\.disabled = !writable/);
  assert.match(source,/elements\.clearButton\.disabled = !writable/);
  assert.match(source,/elements\.exportButton\.disabled = current === "refreshing"/,
    "reader tabs retain export, but same-tab recovery views must reload before exporting");
});


test("Intelligence workspace exposes writer state and disables local mutation forms for readers", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname,"../site/intelligence/index.html"),"utf8");
  const source = fs.readFileSync(path.join(__dirname,"../site/assets/intelligence.js"),"utf8");
  assert.match(html,/<p id="workspace-writer-status" class="workspace-writer-status" role="status" aria-live="polite"/);
  assert.match(source,/workspaceWriterElection\.subscribe\(applyWorkspaceWriterState\)/);
  assert.match(source,/workspaceWriterElection\.whenReady\(\)\.then\(applyWorkspaceWriterState\)/);
  assert.match(source,/control\.disabled = !writable/);
  assert.match(source,/"signals-import-button","signals-import-file"/);
  assert.match(source,/"vault-import-button","vault-import-file"/);
  assert.match(source,/"native-lesson-import","learning-kernel-import"/);
  assert.match(source,/#ur-controls input, #ur-controls select, #ur-controls button/);
  assert.match(source,/#nb-session-toggle, #nb-auto-initiate, #nb-minutes, #nb-interval/);
  assert.match(source,/#ce-run, #ce-claim, #ce-support, #ce-contra, #unknowns-resolve/);
  assert.match(source,/#pl-lock, #pl-import/);
  assert.match(source,/#native-store-save/);
  assert.match(source,/#native-store-recovery-run, #native-store-recovery-start-empty/);
  assert.match(source,/label\.setAttribute\("aria-disabled",String\(!writable\)\)/);
  assert.match(source,/\["native-lesson-import","learning-kernel-import","pl-import"\]/);
  assert.match(source,/label\.classList\.toggle\("writer-disabled",!writable\)/);
  assert.match(source,/document\.body\.setAttribute\("data-avx-writer-state",current\)/);
  assert.match(source,/vault-export-button","signals-export-button/);
  assert.match(source,/control\.disabled = current === "refreshing"/);
  assert.match(source,/var workspaceWritable = false/);
  assert.match(source,/promote\.disabled = !workspaceWritable/);
  assert.match(source,/btn\.disabled = !workspaceWritable/);
  assert.match(source,/querySelectorAll\("button\.signal-promote"\)/);
});


test("recovery scope rejects async component callbacks and releases the permit before later turns", async () => {
  class FakeStorage {
    constructor() { this.values = new Map(); }
    getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
    setItem(key,value) { this.values.set(String(key),String(value)); }
    removeItem(key) { this.values.delete(String(key)); }
    clear() { this.values.clear(); }
  }
  const storage = new FakeStorage();
  const fakeWindow = {Storage:FakeStorage,localStorage:storage,document:{},
    addEventListener(){},removeEventListener(){},dispatchEvent(){},CustomEvent:function(){}};
  const election = api.createElection({
    locks:{request(name,options,callback){return Promise.resolve().then(()=>callback({name}));}},
    navigator:{},window:fakeWindow,storage
  });
  assert.equal((await election.startAndWait()).state,"writer");

  await election.withRecoveryTransaction(async scope => {
    await assert.rejects(
      scope.withWriter(() => Promise.resolve().then(() =>
        storage.setItem("late-recovery-write","must-not-land"))),
      {name:"RecoveryScopeAsyncOperationError"});
    await Promise.resolve();
    assert.equal(storage.getItem("late-recovery-write"),null,
      "storage calls after a prohibited async continuation must be refused");
    await scope.withWriter(() => storage.setItem("scoped-sync-write","allowed"));
  });

  assert.equal(storage.getItem("scoped-sync-write"),"allowed");
  assert.equal(storage.getItem("late-recovery-write"),null);
  election.stop();
});


test("Owner Recovery UI discloses committed-but-pending journal cleanup", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const source = fs.readFileSync(path.join(__dirname,"../site/assets/recovery-package.js"),"utf8");
  assert.match(source,/var journalNote = result\.journalCleanupPending/);
  assert.match(source,/COMMITTED, BUT JOURNAL FINALIZATION IS PENDING/);
  assert.match(source,/Ordinary browser-local writes remain fenced until the next elected writer reloads/);
  assert.match(source,/result\.journalCleanupReason/);
});


test("only one owner recovery transaction can hold the explicit component scope", async () => {
  const storage = {
    getItem() { return null; },
    setItem() {},
    removeItem() {}
  };
  const election = api.createElection({
    locks:{request(name,options,callback){return Promise.resolve().then(()=>callback({name}));}},
    navigator:{},window:null,storage
  });
  assert.equal((await election.startAndWait()).state,"writer");

  let release;
  let entered;
  const enteredPromise = new Promise(resolve => { entered = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  const first = election.withRecoveryTransaction(async scope => {
    entered();
    await gate;
    await scope.withWriter(() => "first-scope-only");
    return "first-complete";
  });
  await enteredPromise;
  await assert.rejects(
    election.withRecoveryTransaction(() => "second-scope-must-not-run"),
    {name:"RecoveryTransactionAlreadyActiveError"});
  release();
  assert.equal(await first,"first-complete");
  election.stop();
});


test("a stale recovery scope cannot replace the observer in a later transaction", async () => {
  const storage = {getItem(){return null;},setItem(){},removeItem(){}};
  const election = api.createElection({
    locks:{request(name,options,callback){return Promise.resolve().then(()=>callback({name}));}},
    navigator:{},window:null,storage
  });
  assert.equal((await election.startAndWait()).state,"writer");
  let staleScope;
  await election.withRecoveryTransaction(async scope => { staleScope = scope; });
  await election.withRecoveryTransaction(async currentScope => {
    assert.throws(() => staleScope.setWriteObserver(function () {}),
      {name:"RecoveryScopeUnavailableError"});
    currentScope.setWriteObserver(null);
  });
  election.stop();
});


test("owner recovery requires a full writer reload before canonical writes resume", async () => {
  const storage = {getItem(){return null;},setItem(){},removeItem(){}};
  const election = api.createElection({
    locks:{request(name,options,callback){return Promise.resolve().then(()=>callback({name}));}},
    navigator:{},window:null,storage
  });
  assert.equal((await election.startAndWait()).state,"writer");
  await election.withRecoveryTransaction(async scope => {
    assert.equal(scope.requireReloadBeforeWrites(),true);
  });
  assert.equal(election.snapshot().state,"refreshing");
  await assert.rejects(election.withWriter(() => "must-not-write"),
    {name:"WriterRefreshRequiredError"});
  election.stop();
});


test("recovery completion requires a full page reload before any stale same-tab write", async () => {
  class FakeStorage {
    constructor() { this.values = new Map(); }
    getItem(key) { return this.values.has(String(key)) ? this.values.get(String(key)) : null; }
    setItem(key,value) { this.values.set(String(key),String(value)); }
    removeItem(key) { this.values.delete(String(key)); }
    clear() { this.values.clear(); }
  }
  const localStorage = new FakeStorage();
  const fakeWindow = {
    Storage:FakeStorage,localStorage,document:{visibilityState:"visible"},
    addEventListener(){},removeEventListener(){},dispatchEvent(){},CustomEvent:function(){}
  };
  let lockRequests = 0;
  const election = api.createElection({
    locks:{request(name,options,callback) {
      lockRequests++;
      return Promise.resolve().then(() => callback({name}));
    }},
    navigator:{},window:fakeWindow,storage:localStorage
  });
  assert.equal((await election.startAndWait()).state,"writer");

  let resumeStaleTask;
  const staleTaskGate = new Promise(resolve => { resumeStaleTask = resolve; });
  let staleTaskError = null;
  const staleTask = staleTaskGate.then(() => {
    try {
      localStorage.setItem("apexvoidx-native-browsing-v2","stale-pre-restore-state");
    } catch (error) { staleTaskError = error.name; }
  });

  await election.withRecoveryTransaction(async scope => {
    assert.equal(scope.requireReloadBeforeWrites(),true);
    await scope.withWriter(() => {
      localStorage.setItem("apexvoidx-native-browsing-v2","committed-restored-state");
    });
  });

  assert.equal(election.snapshot().state,"refreshing");
  assert.equal(election.snapshot().writable,false);
  await assert.rejects(election.withWriter(() => {}),
    {name:"WriterRefreshRequiredError"});
  resumeStaleTask();
  await staleTask;
  assert.equal(staleTaskError,"WriterRefreshRequiredError",
    "a task started before the restore cannot overwrite restored state after WAL cleanup");
  assert.equal(localStorage.getItem("apexvoidx-native-browsing-v2"),
    "committed-restored-state");

  const requestsBeforeRestart = lockRequests;
  election.stop();
  assert.equal(election.start().state,"refreshing");
  assert.equal(lockRequests,requestsBeforeRestart,
    "the same JavaScript realm must not re-elect itself without a full page reload");
  election.stop();
});


test("Owner Recovery requires a manual reload and disables export/restore controls on this page", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const source = fs.readFileSync(path.join(__dirname,"../site/assets/recovery-package.js"),"utf8");
  assert.match(source,/function requireOwnerReload\(message\)/);
  assert.match(source,/exportButton\.disabled = true|\[exportButton,exportRawButton,importInput,prepareButton,[\s\S]*?\.forEach\(function \(control\)/);
  assert.match(source,/reloadButton\.hidden = false/);
  assert.match(source,/this tab is read-only until you reload and refresh every browser-local module/i);
  assert.match(source,/recoveryScope\.requireReloadBeforeWrites\(\)/);
});


test("Native Store backup exports are disabled while the post-recovery page is stale", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const ui = fs.readFileSync(path.join(__dirname,"../site/assets/native-store-ui.js"),"utf8");
  assert.match(ui,/var staleView = state\.state === "refreshing"/);
  assert.match(ui,/nativeExport\.disabled = staleView/);
  assert.match(ui,/nativeRecoveryExport\.disabled = staleView/);
});
