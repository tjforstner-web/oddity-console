"use strict";
/* Milestone A56: cross-tab governed-store integrity, experiment
   store own-landed recognition. Real-browser two-tab verification
   (evidence browser-crosstab-a56) found evaluation-ui.js mutate()
   falsely refusing its own landed write when a rival tab merged
   after this tab's setItem but before the CAS read-back: the retry
   re-applied and the harness refused a "duplicate" registration /
   second results recording, reporting "Nothing was written" for a
   write that was in the store. These tests pin the fix with the
   same deterministic interleaving injection at the CAS boundary
   (rival write performed with the actual modules, then the real
   CAS result/conflict returned), mirroring a22's vm harness.
   Mechanism only; no learning claim; rating remains 3.8/5. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const le = require("../site/assets/learning-experiment.js");

const root = path.join(__dirname, "..");
const STORE_KEY = "apexvoidx-learning-experiment-store-v1";

function mockStorage(seed) {
  const map = new Map(Object.entries(seed || {}));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); }
  };
}

const ELEMENT_IDS = ["evaluation-output", "evaluation-writer-output",
  "evaluation-register-spec", "evaluation-register-template",
  "evaluation-register-confirm", "evaluation-register-button",
  "evaluation-results-id", "evaluation-results-spec",
  "evaluation-results-confirm", "evaluation-results-button"];

function loadUi(storage) {
  const elements = {};
  for (const id of ELEMENT_IDS) {
    elements[id] = {
      id, textContent: "", value: "", checked: false, listeners: {},
      addEventListener(ev, fn) { this.listeners[ev] = fn; },
      click() { if (this.listeners.click) this.listeners.click(); }
    };
  }
  const sandbox = {
    console, URL, TextEncoder,
    document: {
      readyState: "complete",
      getElementById: (id) => elements[id] || null,
      addEventListener() {}
    },
    localStorage: storage
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const name of ["competitive-engine.js", "atomic-store.js",
    "learning-experiment.js", "three-role.js", "evaluation-ui.js"]) {
    vm.runInContext(
      fs.readFileSync(path.join(root, "site/assets", name), "utf8"),
      sandbox, { filename: name });
  }
  return { sandbox, writer: sandbox.ApexEvaluationWriter };
}

function spec(over) {
  return Object.assign({
    id: "exp-1",
    hypothesis: "Candidate lesson retrieval improves held-out action choice",
    candidateId: "candidate-v2",
    frozenBaselineId: "fixed-policy-v1",
    comparators: {
      fixed: { id: "fixed-policy-v1",
        description: "Frozen fixed policy, no learned strategies" },
      sham: { id: "sham-deranged-v1",
        description: "Deranged-retrieval sham arm",
        method: "deterministic case-id-hash derangement, sealed seeds" }
    },
    heldOutCaseIds: Array.from({ length: 10 }, (_, i) => "held-" + i),
    trainingCaseIds: ["train-0"],
    burnedCaseIds: [],
    successBar: { metric: "correct-cases", minCases: 8,
      minMarginVsFixed: 2, minMarginVsSham: 2 },
    multiplicity: { note: "single candidate, first attempt on this holdout",
      candidatesTested: 1, priorAttempts: 0 },
    dataKind: "synthetic"
  }, over || {});
}
function rows(over) {
  return Array.from({ length: 10 }, (_, i) => Object.assign({
    caseId: "held-" + i, candidateCorrect: i < 9,
    fixedCorrect: i < 5, shamCorrect: i < 5, synthetic: true
  }, over || {}));
}
function storedIds(storage) {
  return le.createHarness({ serialized: storage.map.get(STORE_KEY) })
    .listExperiments().map((e) => e.registration.id);
}
function rivalRegister(sandbox, storage, id) {
  const raw = storage.map.get(STORE_KEY);
  const h = raw
    ? sandbox.ApexLearningExperiment.createHarness({ serialized: raw })
    : sandbox.ApexLearningExperiment.createHarness();
  h.registerExperiment(spec({ id,
    hypothesis: "Rival tab registration " + id + " merged concurrently" }));
  storage.map.set(STORE_KEY, h.serialize());
}
/* Wrap CAS: on the first experiment-store write that lands, merge a
   rival registration on top and report the conflict the real CAS
   read-back would surface. */
function injectOwnLanded(sandbox, storage, rivalId) {
  const orig = sandbox.ApexAtomicStore.compareAndSwap;
  let done = false;
  sandbox.ApexAtomicStore.compareAndSwap = function (st, casSpec) {
    const r = orig(st, casSpec);
    if (!done && casSpec.key === STORE_KEY && r.ok) {
      done = true;
      rivalRegister(sandbox, storage, rivalId);
      return { ok: false, conflict: true, reason: "concurrent-change",
        key: casSpec.key, actualValue: storage.map.get(STORE_KEY) };
    }
    return r;
  };
  return () => { sandbox.ApexAtomicStore.compareAndSwap = orig; };
}

test("A56 own-landed register: success recognised, rival kept, no duplicate", () => {
  const storage = mockStorage();
  const { sandbox, writer } = loadUi(storage);
  const restore = injectOwnLanded(sandbox, storage, "exp-rival");
  const out = writer.registerExperiment(spec());
  restore();
  assert.strictEqual(out.ok, true, out.message);
  assert.strictEqual(out.ownLanded, true);
  assert.match(out.message, /recognised as already persisted/);
  assert.deepStrictEqual(storedIds(storage).sort(),
    ["exp-1", "exp-rival"]);
});

test("A56 own-landed recordResults: decision recognised, rival kept", () => {
  const storage = mockStorage();
  const { sandbox, writer } = loadUi(storage);
  assert.strictEqual(writer.registerExperiment(spec()).ok, true);
  const restore = injectOwnLanded(sandbox, storage, "exp-rival");
  const out = writer.recordResults("exp-1",
    { dataKind: "synthetic", cases: rows() });
  restore();
  assert.strictEqual(out.ok, true, out.message);
  assert.strictEqual(out.ownLanded, true);
  const h = le.createHarness({ serialized: storage.map.get(STORE_KEY) });
  assert.strictEqual(h.getExperiment("exp-1").status, "decided");
  assert.deepStrictEqual(storedIds(storage).sort(),
    ["exp-1", "exp-rival"]);
});

test("A56 own-landed invalidation: persisted recognised, rival kept", () => {
  const storage = mockStorage();
  const { sandbox, writer } = loadUi(storage);
  assert.strictEqual(writer.registerExperiment(spec()).ok, true);
  const restore = injectOwnLanded(sandbox, storage, "exp-rival");
  const out = writer.recordResults("exp-1",
    { dataKind: "real", cases: rows({ synthetic: false }) });
  restore();
  assert.strictEqual(out.ok, false);
  assert.strictEqual(out.invalidatedPersisted, true);
  assert.strictEqual(out.ownLanded, true);
  const h = le.createHarness({ serialized: storage.map.get(STORE_KEY) });
  assert.strictEqual(h.getExperiment("exp-1").status, "invalidated");
  assert.deepStrictEqual(storedIds(storage).sort(),
    ["exp-1", "exp-rival"]);
});

test("A56 rival different registration same id is NOT own-landed", () => {
  const storage = mockStorage();
  const { sandbox, writer } = loadUi(storage);
  const orig = sandbox.ApexAtomicStore.compareAndSwap;
  let done = false;
  sandbox.ApexAtomicStore.compareAndSwap = function (st, casSpec) {
    const r = orig(st, casSpec);
    if (!done && casSpec.key === STORE_KEY && r.ok) {
      done = true;
      /* Rival store replaces ours wholesale with a DIFFERENT
         registration under the same id (snapshot must not match). */
      const h = sandbox.ApexLearningExperiment.createHarness();
      h.registerExperiment(spec({
        hypothesis: "A completely different rival hypothesis text" }));
      storage.map.set(STORE_KEY, h.serialize());
      return { ok: false, conflict: true, reason: "concurrent-change",
        key: casSpec.key, actualValue: storage.map.get(STORE_KEY) };
    }
    return r;
  };
  const out = writer.registerExperiment(spec());
  sandbox.ApexAtomicStore.compareAndSwap = orig;
  assert.strictEqual(out.ok, false, out.message);
  assert.notStrictEqual(out.ownLanded, true);
  const h = le.createHarness({ serialized: storage.map.get(STORE_KEY) });
  assert.match(h.getExperiment("exp-1").registration.hypothesis,
    /different rival/);
});

test("A56 final-attempt own-landed recognised before exhaustion refusal", () => {
  const storage = mockStorage();
  const { sandbox, writer } = loadUi(storage);
  const orig = sandbox.ApexAtomicStore.compareAndSwap;
  let calls = 0;
  sandbox.ApexAtomicStore.compareAndSwap = function (st, casSpec) {
    if (casSpec.key !== STORE_KEY) return orig(st, casSpec);
    calls += 1;
    if (calls < 3) {
      /* Rival lands before our CAS: genuine stale conflict. */
      rivalRegister(sandbox, storage, "exp-rival-" + calls);
      return orig(st, casSpec);
    }
    const r = orig(st, casSpec);
    assert.strictEqual(r.ok, true);
    rivalRegister(sandbox, storage, "exp-rival-3");
    return { ok: false, conflict: true, reason: "concurrent-change",
      key: casSpec.key, actualValue: storage.map.get(STORE_KEY) };
  };
  const out = writer.registerExperiment(spec());
  sandbox.ApexAtomicStore.compareAndSwap = orig;
  assert.strictEqual(out.ok, true, out.message);
  assert.strictEqual(out.ownLanded, true);
  assert.strictEqual(out.attempts, 3);
  assert.deepStrictEqual(storedIds(storage).sort(),
    ["exp-1", "exp-rival-1", "exp-rival-2", "exp-rival-3"]);
});

test("A56 exhaustion without landing still refuses, rivals preserved", () => {
  const storage = mockStorage();
  const { sandbox, writer } = loadUi(storage);
  const orig = sandbox.ApexAtomicStore.compareAndSwap;
  let calls = 0;
  sandbox.ApexAtomicStore.compareAndSwap = function (st, casSpec) {
    if (casSpec.key !== STORE_KEY) return orig(st, casSpec);
    calls += 1;
    rivalRegister(sandbox, storage, "exp-rival-" + calls);
    return orig(st, casSpec); /* stale every time: never lands */
  };
  const out = writer.registerExperiment(spec());
  sandbox.ApexAtomicStore.compareAndSwap = orig;
  assert.strictEqual(out.ok, false, out.message);
  assert.strictEqual(out.conflict, true);
  assert.deepStrictEqual(storedIds(storage).sort(),
    ["exp-rival-1", "exp-rival-2", "exp-rival-3"]);
});
