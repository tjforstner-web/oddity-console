"use strict";
/* Milestone A20: wire B9 learning-experiment.js and B10 three-role.js
   into the Intelligence page with a read-only mechanism-status panel
   (evaluation-ui.js). Static wiring checks plus behavioural checks
   running the real browser scripts in a vm with a fake DOM and fake
   localStorage, mirroring ce-ui-wiring.test.js. Mechanism only:
   these tests assert honest labels and derived counts, never that
   learning improved. Not a browser test, not independent verification. */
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
    writes: 0,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem(k, v) { this.writes += 1; map.set(k, String(v)); },
    removeItem(k) { this.writes += 1; map.delete(k); }
  };
}

function loadUi(storage, omit) {
  const elements = {
    "evaluation-output": { id: "evaluation-output", textContent: "" }
  };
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
  if (!omit || !omit.learning) scripts.push("learning-experiment.js");
  if (!omit || !omit.threeRole) scripts.push("three-role.js");
  scripts.push("evaluation-ui.js");
  for (const name of scripts) {
    vm.runInContext(
      fs.readFileSync(path.join(root, "site/assets", name), "utf8"),
      sandbox, { filename: name });
  }
  return { elements, sandbox };
}

function clock() {
  let t = Date.parse("2026-12-27T01:00:00Z");
  return () => { const v = new Date(t).toISOString(); t += 60000; return v; };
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

const FORBIDDEN_CLAIMS =
  /\b(superior to|outperforms?|best-in-class|top-rated|state-of-the-art|learning (has )?improved|improvement (is )?verified|accuracy (is )?\d|4\.[0-9]\/5)\b/i;

function assertHonestLabels(text) {
  assert.match(text, /mechanism only/i);
  assert.match(text, /[Nn]o learning improvement is claimed/);
  assert.match(text, /Same-model agreement is not independent corroboration/);
  assert.match(text, /human audit error rate:?\s+(is\s+)?unknown/i);
  assert.match(text, /Rating remains 3\.8\/5/);
  assert.doesNotMatch(text, FORBIDDEN_CLAIMS);
}

test("static wiring: B9/B10 after competitive-engine, before evaluation-ui, each once; one panel element", () => {
  const html = fs.readFileSync(
    path.join(root, "site/intelligence/index.html"), "utf8");
  const srcs = [...html.matchAll(/src="\.\.\/assets\/([^"]+)"/g)].map((m) => m[1]);
  const at = (name) => srcs.indexOf(name);
  for (const name of ["learning-experiment.js", "three-role.js",
                      "evaluation-ui.js"]) {
    assert.ok(at(name) >= 0, name + " included");
    assert.strictEqual(srcs.filter((s) => s === name).length, 1,
      name + " included exactly once");
    assert.ok(at("competitive-engine.js") < at(name),
      "competitive-engine.js (shared dependency) loads before " + name);
  }
  assert.ok(at("learning-experiment.js") < at("evaluation-ui.js"));
  assert.ok(at("three-role.js") < at("evaluation-ui.js"));
  assert.strictEqual((html.match(/id="evaluation-output"/g) || []).length, 1,
    "exactly one evaluation-output element");
  assert.match(html,
    /<pre id="evaluation-output" role="status" aria-live="polite">/);
  const section = html.slice(html.indexOf('id="evaluation"'),
    html.indexOf('id="method-title"'));
  assertHonestLabels(section);

  const ui = fs.readFileSync(
    path.join(root, "site/assets/evaluation-ui.js"), "utf8");
  assert.match(ui, /ApexLearningExperiment/);
  assert.match(ui, /ApexThreeRole/);
  assert.match(ui, /\.textContent =/);
  assert.doesNotMatch(ui, /innerHTML|outerHTML|document\.write|insertAdjacentHTML/,
    "dynamic text via textContent only");
  /* A22 supersedes the A20 read-only contract: evaluation-ui.js now
     also holds the owner writer. Loading still writes nothing
     (asserted behaviourally below: storage.writes === 0 on load,
     including the corrupt-store case); writes happen only on an
     explicit owner action, never delete/clear, and are covered by
     tests/a22-experiment-writer.test.js. */
  assert.doesNotMatch(ui, /localStorage\.(removeItem|clear)/,
    "writer never deletes or clears storage");
  assert.doesNotMatch(ui, FORBIDDEN_CLAIMS);
});

test("empty state: no persisted store, honest zero, nothing written", () => {
  const storage = mockStorage();
  const { elements, sandbox } = loadUi(storage);
  assert.strictEqual(typeof sandbox.ApexLearningExperiment.createHarness,
    "function", "B9 module exposed in browser context");
  assert.deepStrictEqual([...sandbox.ApexThreeRole.ROLES],
    ["discoverer", "investigator", "verifier"],
    "B10 module exposed in browser context");
  const text = elements["evaluation-output"].textContent;
  assert.match(text, /no persisted store in this browser yet/);
  assert.match(text, /0 pre-registrations recorded here/);
  assert.match(text, /discoverer -> investigator -> verifier/);
  assert.match(text, /forces ABSTAIN/);
  assertHonestLabels(text);
  assert.strictEqual(storage.map.size, 0);
  assert.strictEqual(storage.writes, 0, "loading writes nothing");
});

test("persisted store: count/status derived from the validated store itself", () => {
  const h = le.createHarness({ now: clock() });
  h.registerExperiment(spec());
  h.registerExperiment(spec({ id: "exp-2" }));
  const rows = Array.from({ length: 10 }, (_, i) => ({
    caseId: "held-" + i, candidateCorrect: i < 9,
    fixedCorrect: i < 5, shamCorrect: i < 5, synthetic: true
  }));
  const decision = h.recordResults("exp-1",
    { dataKind: "synthetic", cases: rows });
  assert.strictEqual(decision.status, "synthetic-bar-met-not-verified");
  const serialized = h.serialize();

  const storage = mockStorage({ [STORE_KEY]: serialized });
  const { elements } = loadUi(storage);
  const text = elements["evaluation-output"].textContent;
  assert.match(text, /2 pre-registration\(s\) persisted in this browser/);
  assert.match(text,
    /- exp-1 · status decided · data kind synthetic · held-out cases 10 · decision reject \(synthetic-bar-met-not-verified\)/);
  assert.match(text,
    /- exp-2 · status registered · data kind synthetic · held-out cases 10/);
  assert.match(text, /not, by itself, evidence of improved learning/);
  assertHonestLabels(text);
  assert.strictEqual(storage.getItem(STORE_KEY), serialized,
    "store bytes untouched");
  assert.strictEqual(storage.writes, 0);
});

test("corrupt/tampered store: refused whole, no count trusted, bytes untouched", () => {
  const h = le.createHarness({ now: clock() });
  h.registerExperiment(spec());
  const env = JSON.parse(h.serialize());
  env.entries[0].registration.dataKind = "real"; // post-hoc relabel
  const tampered = JSON.stringify(env);

  for (const raw of ["{not json", tampered]) {
    const storage = mockStorage({ [STORE_KEY]: raw });
    const { elements } = loadUi(storage);
    const text = elements["evaluation-output"].textContent;
    assert.match(text, /REFUSED whole on validation/);
    assert.match(text, /no count or status from it is trusted/);
    assert.doesNotMatch(text, /pre-registration\(s\) persisted/);
    assert.doesNotMatch(text, /- exp-1/);
    assertHonestLabels(text);
    assert.strictEqual(storage.getItem(STORE_KEY), raw);
    assert.strictEqual(storage.writes, 0);
  }
});

test("modules missing: panel says unavailable, claims no count or pipeline", () => {
  const storage = mockStorage();
  const { elements } = loadUi(storage, { learning: true, threeRole: true });
  const text = elements["evaluation-output"].textContent;
  assert.match(text, /learning-experiment\.js is not loaded/);
  assert.match(text, /three-role\.js is not loaded/);
  assert.doesNotMatch(text, /0 pre-registrations/);
  assertHonestLabels(text);
  assert.strictEqual(storage.writes, 0);
});
