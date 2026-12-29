"use strict";
/* End-to-end prediction-lock UI interaction.
   Loads the shipped claim-id, atomic-store, competitive-engine,
   prediction-ledger, and prediction-ledger-ui scripts in browser order.
   Exercises a real form lock, verified persistence/reload, duplicate
   refusal, validation refusal, and storage-write failure. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const SCRIPT_NAMES = [
  "claim-id.js",
  "atomic-store.js",
  "competitive-engine.js",
  "prediction-ledger.js",
  "prediction-ledger-ui.js"
];
const SOURCES = SCRIPT_NAMES.map(name => ({
  name,
  source: fs.readFileSync(path.join(ROOT, "site/assets", name), "utf8")
}));
const LEDGER_KEY = "apexvoidx-prediction-ledger-v1";
const RESOLUTION_KEY = "apexvoidx-prediction-resolutions-v1";

class FakeElement {
  constructor(id) {
    this.id = id;
    this.value = "";
    this.checked = false;
    this.textContent = "";
    this.listeners = Object.create(null);
  }
  addEventListener(type, callback) {
    (this.listeners[type] = this.listeners[type] || []).push(callback);
  }
  dispatch(type) {
    (this.listeners[type] || []).forEach(callback =>
      callback({ target: this, preventDefault() {} }));
  }
  click() { this.dispatch("click"); }
}

function createPage(seed, options) {
  const opts = options || {};
  const values = seed || new Map();
  const elements = new Map();
  function get(id) {
    if (!elements.has(id)) elements.set(id, new FakeElement(id));
    return elements.get(id);
  }

  [
    "pl-lock", "pl-output", "pl-id", "pl-subject", "pl-proposition",
    "pl-resolution", "pl-source", "pl-deadline", "pl-timezone",
    "pl-probability", "pl-comparator", "pl-tie", "pl-void", "pl-roots",
    "pl-counter", "pl-evidence", "pl-not-resolved"
  ].forEach(get);
  get("pl-subject").value = "technology";
  get("pl-timezone").value = "America/Toronto";
  get("pl-probability").value = "72";
  get("pl-comparator").value = "45";
  get("pl-not-resolved").checked = true;

  const localStorage = {
    get length() { return values.size; },
    key(index) { return Array.from(values.keys())[index] || null; },
    getItem(key) {
      if (opts.failRead) throw new Error("storage read denied");
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      if (opts.failWrite) throw new Error("storage write denied");
      values.set(key, String(value));
    },
    removeItem(key) {
      if (opts.failWrite) throw new Error("storage remove denied");
      values.delete(key);
    }
  };
  const document = {
    getElementById(id) { return elements.get(id) || null; }
  };
  const sandbox = {
    document,
    localStorage,
    console: { log() {}, warn() {}, error() {} },
    Date, Math, JSON, Number, String, Array, Object, Set, Map, Promise, Intl
  };
  sandbox.window = sandbox;
  sandbox.localStorage = localStorage;
  vm.createContext(sandbox);

  SOURCES.forEach(file => {
    vm.runInContext(file.source, sandbox, {
      filename: "site/assets/" + file.name
    });
  });
  return { elements, values, sandbox, localStorage };
}

function fillValidPrediction(app, overrides) {
  const values = Object.assign({
    id: "pred-demo-001",
    subject: "technology",
    proposition: "The published benchmark will exceed 10 units by the registered deadline",
    resolution: "The official first-release dataset reports a value greater than 10 units",
    source: "National statistics agency first released dataset",
    deadline: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 16),
    timezone: "America/Toronto",
    probability: "72",
    comparator: "45",
    tie: "Exactly equal values count as a tie and remain unscored under this pre-registered rule",
    voidRule: "Void only if the official data provider permanently withdraws the source before the deadline under this pre-registered rule",
    roots: "national-statistics-agency,independent-audit",
    counter: "Searched the primary provider and independent audit publisher for corrections, retractions, and contrary measurements.",
    passage: "The official first-release dataset records a measured benchmark value of 12.4 units for the registered reporting period.",
    sourceName: "National statistics agency",
    url: "https://data.example.org/benchmark/first-release",
    locator: "table 4, row 2",
    retrievedAt: new Date(Date.now() - 60000).toISOString()
  }, overrides || {});
  const ce = app.sandbox.ApexCompetitiveEngine;
  const evidenceLine = values.passage +
    " || source=" + values.sourceName +
    " || url=" + values.url +
    " || retrievedAt=" + values.retrievedAt +
    " || locator=" + values.locator +
    " || hash=" + ce.passageHash(values.passage);
  const fields = {
    "pl-id": values.id,
    "pl-subject": values.subject,
    "pl-proposition": values.proposition,
    "pl-resolution": values.resolution,
    "pl-source": values.source,
    "pl-deadline": values.deadline,
    "pl-timezone": values.timezone,
    "pl-probability": values.probability,
    "pl-comparator": values.comparator,
    "pl-tie": values.tie,
    "pl-void": values.voidRule,
    "pl-roots": values.roots,
    "pl-counter": values.counter,
    "pl-evidence": evidenceLine
  };
  Object.entries(fields).forEach(([id, value]) => {
    app.elements.get(id).value = String(value);
  });
  app.elements.get("pl-not-resolved").checked = true;
}

function lock(app) {
  const button = app.elements.get("pl-lock");
  assert.equal(typeof button.listeners.click?.[0], "function",
    "shipped lock handler is bound");
  button.click();
}

test("prediction lock saves a provenance-complete record, verifies chain, and reloads", () => {
  const app = createPage();
  fillValidPrediction(app);
  lock(app);

  const raw = app.values.get(LEDGER_KEY);
  assert.ok(raw, "ledger bytes persisted");
  const records = JSON.parse(raw);
  assert.equal(records.length, 1);
  assert.equal(records[0].id, "pred-demo-001");
  assert.equal(records[0].status, "locked");
  assert.equal(records[0].probability, 0.72);
  assert.equal(records[0].comparatorProbability, 0.45);
  assert.equal(records[0].prevHash, "GENESIS");
  assert.equal(records[0].evidence.length, 1);
  assert.ok(records[0].evidence[0].passageSha256);
  assert.equal(records[0].evidence[0].source, "National statistics agency");

  const verification = app.sandbox.ApexPredictionLedger.verifyLedger(records);
  assert.equal(verification.ok, true, verification.errors.join("; "));
  assert.match(app.elements.get("pl-output").textContent,
    /Locked prediction pred-demo-001/);
  assert.match(app.elements.get("pl-output").textContent,
    /Locked records: 1 · verification: PASS/);
  assert.match(app.elements.get("pl-output").textContent,
    /Resolved scored: 0/);
  assert.match(app.elements.get("pl-output").textContent,
    /Rating is not computed or awarded here/);

  const restarted = createPage(app.values);
  assert.match(restarted.elements.get("pl-output").textContent,
    /Locked records: 1 · verification: PASS/);
  assert.match(restarted.elements.get("pl-output").textContent,
    /Unresolved: pred-demo-001/);
  assert.equal(JSON.parse(restarted.values.get(LEDGER_KEY))[0].hash,
    records[0].hash);
});

test("prediction UI refuses duplicate propositions without overwriting the locked record", () => {
  const app = createPage();
  fillValidPrediction(app);
  lock(app);
  const before = app.values.get(LEDGER_KEY);

  const secondTab = createPage(app.values);
  fillValidPrediction(secondTab, { id: "pred-demo-002" });
  lock(secondTab);

  assert.match(secondTab.elements.get("pl-output").textContent,
    /Not locked: duplicate proposition already locked/);
  assert.equal(secondTab.values.get(LEDGER_KEY), before);
  assert.equal(JSON.parse(secondTab.values.get(LEDGER_KEY)).length, 1);
});

test("prediction UI rejects invalid probability and missing provenance before persistence", () => {
  const badProbability = createPage();
  fillValidPrediction(badProbability, { probability: "99" });
  lock(badProbability);
  assert.match(badProbability.elements.get("pl-output").textContent,
    /Not locked: cannot lock invalid prediction/);
  assert.equal(badProbability.values.has(LEDGER_KEY), false);

  const missingEvidence = createPage();
  fillValidPrediction(missingEvidence, { passage: "too short" });
  lock(missingEvidence);
  assert.match(missingEvidence.elements.get("pl-output").textContent,
    /Not locked: cannot lock invalid prediction/);
  assert.equal(missingEvidence.values.has(LEDGER_KEY), false);
});

test("prediction UI surfaces storage denial and does not claim the lock was saved", () => {
  const app = createPage(undefined, { failWrite: true });
  fillValidPrediction(app);
  lock(app);
  assert.match(app.elements.get("pl-output").textContent,
    /Not locked: ledger save failed/);
  assert.equal(app.values.has(LEDGER_KEY), false);
});
