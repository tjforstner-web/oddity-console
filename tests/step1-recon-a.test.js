/* Step 1 recon-a (Scope A): Native Store UI save-error handling +
   ACI runCycle persist-failure surfacing. Regression, adversarial
   and failure-injection coverage. No claim of verified learning
   improvement; rating unchanged. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const aci = require("../site/assets/aci.js");
const nativeStore = require("../site/assets/native-store.js");
const UI_SRC = fs.readFileSync(
  path.join(__dirname, "../site/assets/native-store-ui.js"), "utf8");
const NATIVE_KEY = "apexvoidx.native-store.v1";

function memStorage(seed) {
  const m = new Map(seed || []);
  return { getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k), _map: m };
}

/* Minimal DOM harness: runs the real native-store-ui.js IIFE. */
function runUi({ storage, apexNativeStore }) {
  const els = {};
  const mk = (id) => (els[id] = { id, value: "", textContent: "",
    download: "", href: "", _listeners: {}, clicked: false, removed: false,
    addEventListener(ev, fn) { this._listeners[ev] = fn; },
    click() { this.clicked = true; if (this._listeners.click) this._listeners.click(); },
    remove() { this.removed = true; } });
  ["native-store-output", "native-search-input", "native-store-save",
   "native-title-input", "native-claim-input", "native-source-input",
   "native-store-export"].forEach(mk);
  const created = [];
  const sandbox = {
    console, setTimeout: () => 0,
    localStorage: storage,
    Blob: class { constructor(parts) { this.parts = parts; } },
    URL: { createObjectURL: () => "blob:fake", revokeObjectURL: () => {} },
    document: {
      getElementById: (id) => els[id] || null,
      createElement: () => { const a = mk("a" + created.length); created.push(a); return a; },
      body: { appendChild: () => {} }
    }
  };
  sandbox.window = { ApexNativeStore: apexNativeStore || nativeStore };
  vm.createContext(sandbox);
  vm.runInContext(UI_SRC, sandbox);
  return { els, created,
    fire: (id, ev) => els[id]._listeners[ev] && els[id]._listeners[ev]() };
}

/* ---- (1) Native Store UI ---- */

test("recon-a native-ui: corrupt store — initial render surfaces, never throws, bytes preserved", () => {
  const corrupt = "{not json!!";
  const storage = memStorage([[NATIVE_KEY, corrupt]]);
  const { els } = runUi({ storage }); // must not throw
  assert.match(els["native-store-output"].textContent, /Native Store unavailable:/);
  assert.match(els["native-store-output"].textContent, /No stored records were discarded/);
  assert.strictEqual(storage.getItem(NATIVE_KEY), corrupt);
});

test("recon-a native-ui: save on corrupt store — original error surfaced, not masked by render load()", () => {
  const corrupt = JSON.stringify([{ id: "tampered" }]);
  const storage = memStorage([[NATIVE_KEY, corrupt]]);
  const { els, fire } = runUi({ storage });
  els["native-title-input"].value = "T";
  els["native-claim-input"].value = "Some claim text";
  els["native-source-input"].value = "src";
  fire("native-store-save", "click"); // must not throw
  const out = els["native-store-output"].textContent;
  assert.match(out, /^Not stored: /);
  assert.match(out, /Native Store unavailable:/);
  assert.strictEqual(storage.getItem(NATIVE_KEY), corrupt);
});

test("recon-a native-ui: search input on corrupt store does not throw", () => {
  const storage = memStorage([[NATIVE_KEY, "garbage"]]);
  const { els, fire } = runUi({ storage });
  els["native-search-input"].value = "x";
  fire("native-search-input", "input");
  assert.match(els["native-store-output"].textContent, /unavailable/);
});

test("recon-a native-ui: export on corrupt store refuses visibly, no download, bytes unchanged", () => {
  const corrupt = "{broken";
  const storage = memStorage([[NATIVE_KEY, corrupt]]);
  const { els, created, fire } = runUi({ storage });
  fire("native-store-export", "click"); // must not throw
  assert.match(els["native-store-output"].textContent, /^Export refused: /);
  assert.match(els["native-store-output"].textContent, /not changed/);
  assert.strictEqual(created.filter((a) => a.clicked).length, 0);
  assert.strictEqual(storage.getItem(NATIVE_KEY), corrupt);
});

test("recon-a native-ui: healthy save + export round-trip still works", () => {
  const storage = memStorage();
  const { els, created, fire } = runUi({ storage });
  els["native-title-input"].value = "Gauge";
  els["native-claim-input"].value = "Reservoir rose 12 percent";
  els["native-source-input"].value = "agency";
  fire("native-store-save", "click");
  assert.match(els["native-store-output"].textContent, /Stored offline-native investigation:/);
  fire("native-store-export", "click");
  assert.strictEqual(created.filter((a) => a.clicked).length, 1);
  assert.strictEqual(created[0].download, "apexvoidx-native-store.json");
});

test("recon-a native-ui: export prefers exportStoredJson(); falls back to exportJson(load())", () => {
  const calls = [];
  const stub = (adapter) => ({ storageAdapter: () => adapter,
    retrieve: (r) => r, createRecord: () => ({ id: "x" }) });
  // Preferred path: exportStoredJson present, load() must not be used for export.
  let ui = runUi({ storage: memStorage(), apexNativeStore: stub({
    load: () => { calls.push("load"); return []; },
    save: () => {}, exportJson: () => { calls.push("exportJson"); return "{}"; },
    exportStoredJson: () => { calls.push("exportStoredJson"); return "{}"; } }) });
  calls.length = 0; // ignore initial render load
  ui.fire("native-store-export", "click");
  assert.deepStrictEqual(calls, ["exportStoredJson"]);
  // Fallback path: no exportStoredJson.
  ui = runUi({ storage: memStorage(), apexNativeStore: stub({
    load: () => { calls.push("load"); return []; },
    save: () => {}, exportJson: () => { calls.push("exportJson"); return "{}"; } }) });
  calls.length = 0;
  ui.fire("native-store-export", "click");
  assert.deepStrictEqual(calls, ["load", "exportJson"]);
});

test("recon-a native-ui: save write-failure (quota) surfaces Not stored, no throw", () => {
  const storage = memStorage();
  const realSet = storage.setItem;
  storage.setItem = () => { throw new Error("QuotaExceededError"); };
  const { els, fire } = runUi({ storage });
  els["native-title-input"].value = "T";
  els["native-claim-input"].value = "Claim text here";
  els["native-source-input"].value = "s";
  fire("native-store-save", "click");
  assert.match(els["native-store-output"].textContent, /^Not stored: /);
  storage.setItem = realSet;
});

/* ---- (3) ACI runCycle persist surfacing ---- */

function aciStore(storage) {
  const s = aci.createStore(storage || memStorage());
  s.load(); return s;
}

test("recon-a aci: runCycle success reports ok/persisted, no warning", () => {
  const cycle = aci.runCycle(aciStore());
  assert.strictEqual(cycle.ok, true);
  assert.strictEqual(cycle.persisted, true);
  assert.strictEqual(cycle.persistError, null);
  assert.strictEqual(cycle.warning, null);
});

test("recon-a aci: runCycle persist write-failure is surfaced, never silent success", () => {
  const storage = memStorage();
  const store = aciStore(storage);
  storage.setItem = () => { throw new Error("QuotaExceededError"); };
  const cycle = aci.runCycle(store);
  assert.strictEqual(cycle.ok, false);
  assert.strictEqual(cycle.persisted, false);
  assert.ok(cycle.persistError, "persistError present");
  assert.strictEqual(cycle.persistError.ok, false);
  assert.match(cycle.warning, /did NOT persist/);
  assert.match(cycle.warning, /will not survive reload/);
});

test("recon-a aci: runCycle throwing persist() is surfaced, not propagated as crash/success", () => {
  const store = aciStore();
  store.persist = () => { throw new Error("disk on fire"); };
  const cycle = aci.runCycle(store);
  assert.strictEqual(cycle.ok, false);
  assert.strictEqual(cycle.persisted, false);
  assert.strictEqual(cycle.persistError.reason, "persist-threw");
  assert.match(cycle.warning, /disk on fire/);
});

test("recon-a aci: runCycle persist() returning non-true is failure, not success", () => {
  const store = aciStore();
  store.persist = () => undefined; // adversarial: falsy non-boolean
  const cycle = aci.runCycle(store);
  assert.strictEqual(cycle.ok, false);
  assert.strictEqual(cycle.persisted, false);
  assert.ok(cycle.warning);
});

test("recon-a aci: quarantined runCycle reports ok:false/persisted:false with warning", () => {
  const storage = memStorage([[aci.ACI_KEY || "apexvoidx.aci.v1", "{corrupt"]]);
  const store = aciStore(storage);
  if (!store.state.quarantined) {
    // Key name differs: discover via a fresh corrupt load on known keys is
    // brittle; fail loudly rather than silently skipping.
    assert.fail("expected quarantined state, ACI_KEY=" + aci.ACI_KEY);
  }
  const cycle = aci.runCycle(store);
  assert.strictEqual(cycle.quarantined, true);
  assert.strictEqual(cycle.ok, false);
  assert.strictEqual(cycle.persisted, false);
  assert.match(cycle.warning, /did NOT run or persist/);
});
