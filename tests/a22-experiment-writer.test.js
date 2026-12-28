"use strict";
/* Milestone A22: experiment writer for the A20 evaluation panel.
   The panel read apexvoidx-learning-experiment-store-v1 but no
   writer existed; evaluation-ui.js now lets the owner pre-register
   a learning experiment and record results, persisting
   harness.serialize() to that key via atomic-store CAS (bounded
   retry-merge on a rival tab's write) or a re-read-compare fallback,
   refusing a corrupt existing store untouched with byte-for-byte
   quarantine. Behavioural checks run the real browser scripts in a
   vm with a fake DOM and fake localStorage, mirroring
   a20-evaluation-ui.test.js. Mechanism only: these tests assert
   persistence discipline and honest labels, never that learning
   improved. Not a browser test, not independent verification. */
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
  const st = {
    map, writes: 0, afterGet: null,
    getItem(k) {
      const v = map.has(k) ? map.get(k) : null;
      if (st.afterGet) st.afterGet(k, v);
      return v;
    },
    setItem(k, v) { st.writes += 1; map.set(k, String(v)); },
    removeItem(k) { st.writes += 1; map.delete(k); }
  };
  return st;
}

const ELEMENT_IDS = ["evaluation-output", "evaluation-writer-output",
  "evaluation-register-spec", "evaluation-register-template",
  "evaluation-register-confirm", "evaluation-register-button",
  "evaluation-results-id", "evaluation-results-spec",
  "evaluation-results-confirm", "evaluation-results-button"];

function loadUi(storage, omit) {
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
  const scripts = ["competitive-engine.js"];
  if (!omit || !omit.atomic) scripts.push("atomic-store.js");
  scripts.push("learning-experiment.js", "three-role.js",
    "evaluation-ui.js");
  for (const name of scripts) {
    vm.runInContext(
      fs.readFileSync(path.join(root, "site/assets", name), "utf8"),
      sandbox, { filename: name });
  }
  return { elements, sandbox, writer: sandbox.ApexEvaluationWriter };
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
function storedExperiments(storage) {
  const raw = storage.map.get(STORE_KEY);
  assert.ok(raw, "store persisted");
  return le.createHarness({ serialized: raw }).listExperiments();
}
function assertHonest(message) {
  assert.match(message, /[Mm]echanism only/);
  assert.match(message, /no learning improvement is claimed/i);
  assert.match(message, /synthetic\/mixed results can never verify/);
  assert.match(message, /rating remains 3\.8\/5/i);
  assert.doesNotMatch(message,
    /\b(superior to|outperforms?|top-rated|learning (has )?improved|4\.[0-9]\/5)\b/i);
}

test("static wiring: writer controls once each, honest copy, no delete path", () => {
  const html = fs.readFileSync(
    path.join(root, "site/intelligence/index.html"), "utf8");
  for (const id of ELEMENT_IDS) {
    assert.strictEqual((html.match(new RegExp('id="' + id + '"', "g")) || []).length,
      1, id + " exactly once");
  }
  const section = html.slice(html.indexOf('id="evaluation"'),
    html.indexOf('id="method-title"'));
  assert.match(section, /Synthetic or mixed results can never verify/);
  assert.match(section, /caller-asserted/);
  assert.match(section, /corrupt existing store is refused untouched and quarantined/);
  assert.match(section, /not a trusted timestamp/);
  assert.match(section, /[Nn]o learning improvement is claimed/);
  assert.match(section, /Rating remains 3\.8\/5/);
  assert.doesNotMatch(section, /<form[\s>]/, "no form submission path");

  const ui = fs.readFileSync(
    path.join(root, "site/assets/evaluation-ui.js"), "utf8");
  assert.match(ui, /apexvoidx-learning-experiment-store-v1/);
  assert.match(ui, /compareAndSwap/);
  assert.match(ui, /\.serialize\(\)/);
  assert.doesNotMatch(ui, /innerHTML|outerHTML|document\.write|insertAdjacentHTML/);
  assert.doesNotMatch(ui, /localStorage\.(removeItem|clear)/,
    "writer never deletes or clears storage");
});

test("loading writes nothing; register persists via CAS and re-validates", () => {
  const storage = mockStorage();
  const { writer } = loadUi(storage);
  assert.strictEqual(storage.writes, 0, "page load writes nothing");
  const out = writer.registerExperiment(spec());
  assert.strictEqual(out.ok, true, out.message);
  assert.strictEqual(out.viaCas, true);
  assertHonest(out.message);
  assert.match(out.message, /anchor it somewhere auditable/);
  const exps = storedExperiments(storage);
  assert.strictEqual(exps.length, 1);
  assert.strictEqual(exps[0].registration.id, "exp-1");
  assert.strictEqual(exps[0].status, "registered");
  assert.ok(!storage.map.get(STORE_KEY).includes("held-0"),
    "persisted bytes disclose no plaintext held-out ids");
});

test("second registration appends; duplicate id and leakage refused, bytes unchanged", () => {
  const storage = mockStorage();
  const { writer } = loadUi(storage);
  assert.strictEqual(writer.registerExperiment(spec()).ok, true);
  assert.strictEqual(writer.registerExperiment(spec({ id: "exp-2" })).ok, true);
  assert.strictEqual(storedExperiments(storage).length, 2);
  const before = storage.map.get(STORE_KEY);

  const dup = writer.registerExperiment(spec());
  assert.strictEqual(dup.ok, false);
  assert.match(dup.message, /already registered/);
  assert.strictEqual(storage.map.get(STORE_KEY), before);

  const leak = writer.registerExperiment(spec({
    id: "exp-3", trainingCaseIds: ["held-0"] }));
  assert.strictEqual(leak.ok, false);
  assert.match(leak.message, /leakage refused/);
  assert.strictEqual(storage.map.get(STORE_KEY), before);
});

test("corrupt existing store: refused untouched, quarantined byte-for-byte", () => {
  const corrupt = "{not json, definitely not a store";
  const storage = mockStorage({ [STORE_KEY]: corrupt });
  const { writer } = loadUi(storage);
  assert.strictEqual(storage.writes, 0, "load does not quarantine or write");
  const out = writer.registerExperiment(spec());
  assert.strictEqual(out.ok, false);
  assert.strictEqual(out.corrupt, true);
  assert.match(out.message, /left untouched in place/);
  assert.match(out.message, /quarantined at apexvoidx-learning-experiment-store-v1\.corrupt/);
  assert.strictEqual(storage.map.get(STORE_KEY), corrupt,
    "corrupt bytes untouched in place");
  assert.strictEqual(storage.map.get(STORE_KEY + ".corrupt"), corrupt);

  const again = writer.recordResults("exp-1",
    { dataKind: "synthetic", cases: rows() });
  assert.strictEqual(again.ok, false);
  assert.match(again.message, /already quarantined/);
  assert.strictEqual(storage.map.get(STORE_KEY), corrupt);
  assert.ok(!storage.map.has(STORE_KEY + ".corrupt.2"),
    "same bytes reuse the same quarantine slot");
});

test("quarantine slot occupied by different bytes: next slot, rival bytes preserved", () => {
  const corrupt = "tampered-store-bytes";
  const storage = mockStorage({
    [STORE_KEY]: corrupt,
    [STORE_KEY + ".corrupt"]: "someone else's quarantine"
  });
  const { writer } = loadUi(storage);
  const out = writer.registerExperiment(spec());
  assert.strictEqual(out.ok, false);
  assert.strictEqual(storage.map.get(STORE_KEY + ".corrupt"),
    "someone else's quarantine");
  assert.strictEqual(storage.map.get(STORE_KEY + ".corrupt.2"), corrupt);
  assert.strictEqual(storage.map.get(STORE_KEY), corrupt);
});

test("results: synthetic bar-met cannot verify; second recording refused", () => {
  const storage = mockStorage();
  const { writer } = loadUi(storage);
  writer.registerExperiment(spec());
  const out = writer.recordResults("exp-1",
    { dataKind: "synthetic", cases: rows() });
  assert.strictEqual(out.ok, true, out.message);
  assertHonest(out.message);
  assert.match(out.message, /synthetic-bar-met-not-verified/);
  assert.match(out.message, /SYNTHETIC RESULTS/);
  assert.match(out.message, /caller-asserted/);
  const exps = storedExperiments(storage);
  assert.strictEqual(exps[0].status, "decided");
  assert.strictEqual(exps[0].decision.decision, "reject");
  assert.strictEqual(exps[0].decision.verifiedImprovement, false);

  const before = storage.map.get(STORE_KEY);
  const second = writer.recordResults("exp-1",
    { dataKind: "synthetic", cases: rows() });
  assert.strictEqual(second.ok, false);
  assert.match(second.message, /already has recorded results/);
  assert.strictEqual(storage.map.get(STORE_KEY), before);
});

test("results for unregistered id and partial coverage refused, not consumed", () => {
  const storage = mockStorage();
  const { writer } = loadUi(storage);
  const unreg = writer.recordResults("nope",
    { dataKind: "synthetic", cases: rows() });
  assert.strictEqual(unreg.ok, false);
  assert.match(unreg.message, /never registered/);
  assert.strictEqual(storage.map.size, 0, "nothing written");

  writer.registerExperiment(spec());
  const partial = writer.recordResults("exp-1",
    { dataKind: "synthetic", cases: rows().slice(0, 9) });
  assert.strictEqual(partial.ok, false);
  assert.match(partial.message, /partial results/);
  const full = writer.recordResults("exp-1",
    { dataKind: "synthetic", cases: rows() });
  assert.strictEqual(full.ok, true, full.message);
});

test("dataKind upgrade invalidation is persisted and survives reload", () => {
  const storage = mockStorage();
  const { writer } = loadUi(storage);
  writer.registerExperiment(spec()); // synthetic
  const out = writer.recordResults("exp-1",
    { dataKind: "real", cases: rows({ synthetic: false }) });
  assert.strictEqual(out.ok, false);
  assert.strictEqual(out.invalidatedPersisted, true);
  assert.match(out.message, /invalidation .* was persisted/);
  const exps = storedExperiments(storage);
  assert.strictEqual(exps[0].status, "invalidated");
  assert.match(exps[0].invalidatedReason, /dataKind upgrade/);
  const retry = writer.recordResults("exp-1",
    { dataKind: "synthetic", cases: rows() });
  assert.strictEqual(retry.ok, false);
  assert.match(retry.message, /invalidated/);
});

test("real results meeting the bar: decision stored, still no learning claim", () => {
  const storage = mockStorage();
  const { writer } = loadUi(storage);
  writer.registerExperiment(spec({ dataKind: "real" }));
  const out = writer.recordResults("exp-1",
    { dataKind: "real", cases: rows({ synthetic: false }) });
  assert.strictEqual(out.ok, true, out.message);
  assertHonest(out.message);
  assert.match(out.message, /not by itself evidence of improved learning/);
  assert.strictEqual(storedExperiments(storage)[0].decision.status,
    "caller-asserted-bar-met-unverified");
});

test("CAS rival tab: retry-merge preserves both registrations", () => {
  const storage = mockStorage();
  const { writer } = loadUi(storage);
  /* Rival tab registers exp-rival after our load read returns. */
  storage.afterGet = (k) => {
    if (k !== STORE_KEY) return;
    storage.afterGet = null;
    const h = le.createHarness();
    h.registerExperiment(spec({ id: "exp-rival" }));
    storage.map.set(STORE_KEY, h.serialize());
  };
  const out = writer.registerExperiment(spec());
  assert.strictEqual(out.ok, true, out.message);
  assert.ok(out.attempts > 1, "conflict retried");
  const ids = storedExperiments(storage)
    .map((e) => e.registration.id).sort();
  assert.deepStrictEqual(ids, ["exp-1", "exp-rival"]);
});

test("CAS conflict exhaustion: explicit refusal, nothing claimed persisted", () => {
  const storage = mockStorage();
  const { sandbox, writer } = loadUi(storage);
  sandbox.ApexAtomicStore = {
    compareAndSwap: () => ({ ok: false, conflict: true,
      reason: "stale-expected" })
  };
  const out = writer.registerExperiment(spec());
  assert.strictEqual(out.ok, false);
  assert.strictEqual(out.conflict, true);
  assert.match(out.message, /another tab changed the store/);
  assert.strictEqual(storage.map.size, 0);
});

test("fallback without atomic-store: register+results work, rival merged", () => {
  const storage = mockStorage();
  const { writer } = loadUi(storage, { atomic: true });
  const out = writer.registerExperiment(spec());
  assert.strictEqual(out.ok, true, out.message);
  assert.strictEqual(out.viaCas, false);
  assert.match(out.message, /atomic-store unavailable/);
  const res = writer.recordResults("exp-1",
    { dataKind: "synthetic", cases: rows() });
  assert.strictEqual(res.ok, true, res.message);

  const storage2 = mockStorage();
  const ui2 = loadUi(storage2, { atomic: true });
  storage2.afterGet = (k) => {
    if (k !== STORE_KEY) return;
    storage2.afterGet = null;
    const h = le.createHarness();
    h.registerExperiment(spec({ id: "exp-rival" }));
    storage2.map.set(STORE_KEY, h.serialize());
  };
  const merged = ui2.writer.registerExperiment(spec());
  assert.strictEqual(merged.ok, true, merged.message);
  assert.deepStrictEqual(
    storedExperiments(storage2).map((e) => e.registration.id).sort(),
    ["exp-1", "exp-rival"]);
});

test("owner form: template, confirmation gate, JSON errors, panel refresh", () => {
  const storage = mockStorage();
  const { elements } = loadUi(storage);
  elements["evaluation-register-template"].click();
  assert.match(elements["evaluation-register-spec"].value, /template-exp-1/);
  assert.match(elements["evaluation-writer-output"].textContent,
    /NOT registered/);
  assert.strictEqual(storage.writes, 0);

  elements["evaluation-register-spec"].value = JSON.stringify(spec());
  elements["evaluation-register-button"].click();
  assert.match(elements["evaluation-writer-output"].textContent,
    /tick the confirmation/);
  assert.strictEqual(storage.map.size, 0, "unconfirmed click writes nothing");

  elements["evaluation-register-spec"].value = "{bad json";
  elements["evaluation-register-confirm"].checked = true;
  elements["evaluation-register-button"].click();
  assert.match(elements["evaluation-writer-output"].textContent,
    /not valid JSON/);
  assert.strictEqual(storage.map.size, 0);

  elements["evaluation-register-spec"].value = JSON.stringify(spec());
  elements["evaluation-register-button"].click();
  assert.match(elements["evaluation-writer-output"].textContent,
    /Pre-registered 'exp-1'/);
  assert.match(elements["evaluation-output"].textContent,
    /1 pre-registration\(s\) persisted/);

  elements["evaluation-results-id"].value = "exp-1";
  elements["evaluation-results-spec"].value =
    JSON.stringify({ dataKind: "synthetic", cases: rows() });
  elements["evaluation-results-button"].click();
  assert.match(elements["evaluation-writer-output"].textContent,
    /tick the confirmation/);
  elements["evaluation-results-confirm"].checked = true;
  elements["evaluation-results-button"].click();
  assert.match(elements["evaluation-writer-output"].textContent,
    /Results recorded once for 'exp-1'/);
  assert.match(elements["evaluation-output"].textContent,
    /status decided/);
});
