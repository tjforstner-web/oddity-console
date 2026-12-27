"use strict";
/* Milestone A21: native-intelligence-ui.js derives its panel from
   actual runtime state (window modules + localStorage stores)
   instead of hardcoded evidence. Presence is at most
   documented/implemented-unverified, never demonstrated; missing
   modules and corrupt/unreadable stores downgrade honestly by
   name; learning stays unknown/unverified; pillarComplete stays
   NO; storage denial never throws. Behavioural: the real UI
   script runs in a vm against a fake window/document/localStorage
   with the real gate + capability modules. */
const test = require("node:test"), assert = require("node:assert");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const root = path.join(__dirname, "..");
const UI = fs.readFileSync(path.join(root, "site/assets/native-intelligence-ui.js"), "utf8");

const ALL_MODULES = {
  ApexNativeIntelligence: require("../site/assets/native-intelligence.js"),
  ApexCompetitiveEngine: require("../site/assets/competitive-engine.js"),
  ApexUnknownsRegister: require("../site/assets/unknowns-register.js"),
  ApexPredictionLedger: require("../site/assets/prediction-ledger.js"),
  ApexNativeBrowsing: require("../site/assets/native-browsing.js"),
  ApexNativeStore: require("../site/assets/native-store.js")
};

function setup(opts) {
  opts = opts || {};
  const store = new Map(Object.entries(opts.stores || {}));
  const out = { id: "native-output", textContent: "" };
  const listeners = {};
  const fakeStorage = opts.storage || {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  };
  const win = Object.assign({}, opts.modules === undefined ? ALL_MODULES : opts.modules);
  if (!opts.noWindowStorage) win.localStorage = fakeStorage;
  const sandbox = {
    console,
    window: win,
    document: {
      readyState: opts.readyState || "complete",
      getElementById: id => (id === "native-output" ? out : null),
      addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); }
    },
    localStorage: fakeStorage
  };
  vm.runInNewContext(UI, sandbox);
  return { out, store, win, listeners,
    fire: type => (listeners[type] || []).forEach(fn => fn()) };
}

const HEALTHY_STORES = {
  "oddity-intelligence-signals-v1": JSON.stringify([{ id: "sig-1" }, { id: "sig-2" }]),
  "apexvoidx-ce-assessments-v1": JSON.stringify({ version: "x", schema: "y", claims: { c1: {}, c2: {}, c3: {} } }),
  "apexvoidx-unknowns-register-v1": JSON.stringify([{ id: "u1" }]),
  "apexvoidx-prediction-ledger-v1": JSON.stringify([{ id: "p1" }, { id: "p2" }]),
  "apexvoidx-prediction-resolutions-v1": JSON.stringify({}),
  "apexvoidx.native-store.v1": JSON.stringify([{ id: "n1" }]),
  "apexvoidx-native-browsing-v2": JSON.stringify({ schema: 4, tasks: [] })
};

test("A21: all modules + healthy stores still NOT demonstrated, pillar NO, learning unknown", () => {
  const { out } = setup({ stores: HEALTHY_STORES });
  const t = out.textContent;
  assert.match(t, /Pillar F complete: NO/);
  assert.doesNotMatch(t, /Pillar F complete: YES/);
  assert.doesNotMatch(t, /, demonstrated/);
  assert.doesNotMatch(t, /: verified/);
  assert.match(t, /capability reasoning: documented, not demonstrated/);
  assert.match(t, /capability memory: documented, not demonstrated/);
  assert.match(t, /capability learning: unknown, not demonstrated/);
  assert.match(t, /real-record improvement unverified/);
  assert.match(t, /implemented-unverified/);
  /* actual counts derived from the stores, not hardcoded */
  assert.match(t, /store vault-signals: present, 2 signals/);
  assert.match(t, /store ce-assessments: present, 3 claims/);
  assert.match(t, /store prediction-ledger: present, 2 locked predictions/);
  assert.match(t, /store native-store: present, 1 native records/);
  assert.match(t, /module competitive-engine \(ApexCompetitiveEngine\): present/);
  assert.match(t, /FAIL capabilities-demonstrated/);
  assert.match(t, /FAIL frozen-benchmark-improvement/);
  assert.match(t, /awards no rating/);
});

test("A21: missing modules downgrade their capabilities to unknown, named", () => {
  const modules = Object.assign({}, ALL_MODULES);
  delete modules.ApexCompetitiveEngine;
  delete modules.ApexNativeBrowsing;
  delete modules.ApexNativeStore;
  const { out } = setup({ modules, stores: HEALTHY_STORES });
  const t = out.textContent;
  assert.match(t, /Pillar F complete: NO/);
  assert.match(t, /capability reasoning: unknown, not demonstrated/);
  assert.match(t, /missing module\(s\): competitive-engine/);
  assert.match(t, /capability investigative: unknown/);
  assert.match(t, /capability autonomous: unknown/);
  assert.match(t, /capability memory: unknown/);
  assert.match(t, /missing module\(s\): native-store/);
  assert.match(t, /module native-browsing \(ApexNativeBrowsing\): MISSING/);
  /* surviving module keeps documented ceiling, still not demonstrated */
  assert.match(t, /capability knowledgeIntegrity: documented, not demonstrated/);
  /* shared-memory + ai-optional criteria fall with the missing modules */
  assert.match(t, /FAIL owner-autonomous-shared-memory/);
  assert.match(t, /FAIL ai-optional/);
});

test("A21: module present but wrong shape (no required fn) counts as missing", () => {
  const modules = Object.assign({}, ALL_MODULES, { ApexPredictionLedger: { VERSION: "fake" } });
  const { out } = setup({ modules, stores: HEALTHY_STORES });
  assert.match(out.textContent, /capability knowledgeIntegrity: unknown/);
  assert.match(out.textContent, /module prediction-ledger \(ApexPredictionLedger\): MISSING/);
});

test("A21: corrupt store is named CORRUPT, downgrades its capability, never overwritten", () => {
  const stores = Object.assign({}, HEALTHY_STORES, {
    "apexvoidx-unknowns-register-v1": "{not json",
    "apexvoidx-prediction-ledger-v1": JSON.stringify({ not: "an array" })
  });
  const { out, store } = setup({ stores });
  const t = out.textContent;
  assert.match(t, /store unknowns-register: CORRUPT \(not valid JSON\) — not counted, not overwritten/);
  assert.match(t, /store prediction-ledger: CORRUPT \(expected a JSON array\)/);
  assert.match(t, /capability memory: unknown, not demonstrated/);
  assert.match(t, /unknowns-register store corrupt/);
  assert.match(t, /capability knowledgeIntegrity: unknown/);
  assert.match(t, /Pillar F complete: NO/);
  /* read-only probe: bytes untouched, no quarantine key written */
  assert.strictEqual(store.get("apexvoidx-unknowns-register-v1"), "{not json");
  assert.strictEqual(store.size, Object.keys(stores).length);
});

test("A21: absent stores report absent/0 and do not by themselves demonstrate anything", () => {
  const { out } = setup({ stores: {} });
  const t = out.textContent;
  assert.match(t, /store vault-signals: absent \(0 signals\)/);
  assert.match(t, /store native-store: absent/);
  assert.match(t, /capability reasoning: documented, not demonstrated/);
  assert.doesNotMatch(t, /, demonstrated/);
  assert.match(t, /Pillar F complete: NO/);
});

test("A21: storage denial (getItem throws) never throws, stores UNREADABLE, downgraded", () => {
  const denied = { getItem() { throw new Error("SecurityError: access denied"); },
    setItem() { throw new Error("SecurityError: access denied"); } };
  let r;
  assert.doesNotThrow(() => { r = setup({ storage: denied }); });
  const t = r.out.textContent;
  assert.match(t, /store vault-signals: UNREADABLE \(read denied \(SecurityError: access denied\)\)/);
  assert.match(t, /capability memory: unknown/);
  assert.match(t, /Pillar F complete: NO/);
  assert.doesNotMatch(t, /, demonstrated/);
});

test("A21: localStorage itself unavailable/throwing on access never throws", () => {
  const modules = Object.assign({}, ALL_MODULES);
  const out = { id: "native-output", textContent: "" };
  const win = Object.assign({}, modules);
  Object.defineProperty(win, "localStorage", { get() { throw new Error("denied"); } });
  const sandbox = { console, window: win,
    document: { readyState: "complete", getElementById: () => out,
      addEventListener() {} } };
  /* no bare localStorage in sandbox either */
  assert.doesNotThrow(() => vm.runInNewContext(UI, sandbox));
  assert.match(out.textContent, /UNREADABLE \(localStorage unavailable\/denied\)/);
  assert.match(out.textContent, /Pillar F complete: NO/);
});

test("A21: missing gate module renders honest NO instead of silence/throw", () => {
  const modules = Object.assign({}, ALL_MODULES);
  delete modules.ApexNativeIntelligence;
  const { out } = setup({ modules, stores: HEALTHY_STORES });
  assert.match(out.textContent, /Pillar F complete: NO — native-intelligence gate module missing/);
  assert.match(out.textContent, /module competitive-engine/);
});

test("A21: re-derives on DOMContentLoaded (native-store loads after this script)", () => {
  const modules = Object.assign({}, ALL_MODULES);
  delete modules.ApexNativeStore;
  const r = setup({ modules, stores: HEALTHY_STORES, readyState: "loading" });
  assert.match(r.out.textContent, /module native-store \(ApexNativeStore\): MISSING/);
  r.win.ApexNativeStore = ALL_MODULES.ApexNativeStore;
  r.fire("DOMContentLoaded");
  assert.match(r.out.textContent, /module native-store \(ApexNativeStore\): present/);
  assert.match(r.out.textContent, /capability memory: documented, not demonstrated/);
  assert.match(r.out.textContent, /Pillar F complete: NO/);
});

test("A21: output is textContent-only (no innerHTML anywhere in source)", () => {
  assert.doesNotMatch(UI, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
  assert.match(UI, /textContent/);
});
