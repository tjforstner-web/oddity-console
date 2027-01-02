/* Unified Master Autonomous Execution: signals-import defect fixes,
   permanent architecture docs, learning/competitive benchmark honesty.
   Rating frozen 3.8/5; nothing here awards a rating. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");

function loadGate() {
  const el = () => ({ addEventListener() {}, textContent: "", className: "",
    dataset: {}, classList: { toggle() {} }, setAttribute() {},
    appendChild() {}, append() {}, querySelectorAll: () => [] });
  const sandbox = { console, URL, Date, JSON, Map, Set, Array, Object,
    Promise, setTimeout,
    document: { getElementById: () => el(), querySelector: () => null, querySelectorAll: () => [],
      createElement: () => el(), body: el() },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: async () => { throw new Error("offline in test"); } };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(
    path.join(root, "site/assets/intelligence.js"), "utf8"), sandbox);
  return sandbox.window.OdditySignalsGate;
}
const gate = loadGate();
const sig = (id, extra) => ({ id, date: "2026-12-26", category: "signals",
  topic: "T" + id, observation: "O", status: "Draft", verdict: "V",
  signalStrength: 50, ...extra });

test("import merge rejects intra-file duplicate ids (no silent last-wins)", () => {
  assert.throws(() => gate.mergeImportedSignals([], [],
    [sig("a"), sig("a", { topic: "other" })]), /duplicate signal id/);
});

test("import merge never copies trusted published records into local", () => {
  const published = [gate.normalizeSignal(sig("pub", { published: true }), false, true)];
  const r = gate.mergeImportedSignals([], published, [sig("new")]);
  assert.deepStrictEqual(r.local.map(s => s.id), ["new"]);
  assert.strictEqual(r.imported, 1);
  assert.strictEqual(r.skippedPublished, 0);
});

test("import colliding with published id is skipped and counted, forced draft", () => {
  const published = [gate.normalizeSignal(sig("pub", { published: true }), false, true)];
  const r = gate.mergeImportedSignals([], published,
    [sig("pub", { published: true }), sig("x", { published: true })]);
  assert.strictEqual(r.skippedPublished, 1);
  assert.deepStrictEqual(r.local.map(s => s.id), ["x"]);
  assert.strictEqual(r.local[0].published, false);
});

test("import merge purges pre-existing local copy of published record", () => {
  const published = [gate.normalizeSignal(sig("pub", { published: true }), false, true)];
  const staleLocal = [gate.normalizeSignal(sig("pub")), sig("keep")];
  const r = gate.mergeImportedSignals(staleLocal, published, []);
  assert.strictEqual(r.purgedLocal, 1);
  assert.deepStrictEqual(r.local.map(s => s.id), ["keep"]);
  const src = fs.readFileSync(path.join(root, "site/assets/intelligence.js"), "utf8");
  assert.match(src, /filter\(function \(signal\) \{ return !publishedIds\.has\(signal\.id\); \}\)/,
    "loadSignals also purges local published-id shadows");
});

test("init isolation: gate exposed and init errors recorded, not fatal", () => {
  assert.ok(Array.isArray(gate.initErrors));
  const src = fs.readFileSync(path.join(root, "site/assets/intelligence.js"), "utf8");
  assert.match(src, /Init isolation/);
  assert.ok(src.indexOf("loadSignals();") > src.indexOf("initErrors.push"));
});

const DOCS = [
  "docs/architecture/NATIVE-INTELLIGENCE-CHARTER.md",
  "docs/architecture/NATIVE-INTELLIGENCE-TRACEABILITY.md",
  "docs/architecture/COMPOUNDING-LEARNING-CHARTER.md",
  "docs/architecture/STRATEGIC-INTELLIGENCE-DOCTRINE.md",
];
test("permanent architecture charters exist with honest statuses", () => {
  for (const d of DOCS) {
    const text = fs.readFileSync(path.join(root, d), "utf8");
    assert.ok(text.length > 800, d + " substantive");
    assert.match(text, /3\.8\/5/, d + " rating frozen");
    assert.doesNotMatch(text, /rating (is|of) 4\.5|achieved 4\.5|pristine product achieved/i, d);
  }
  const trace = fs.readFileSync(path.join(root, DOCS[1]), "utf8");
  const rows = trace.split("\n").filter(l => /^\| (NIC|PRIS|SIG|INIT|COMP|LEARN|STRAT)-/.test(l));
  assert.ok(rows.length >= 15, "traceability rows present: " + rows.length);
  for (const row of rows)
    assert.match(row, /\| (NOT STARTED|IN DESIGN|IN DEVELOPMENT|IMPLEMENTED — UNVERIFIED|VERIFIED|BLOCKED|FAILED) \|/, row);
  assert.ok(!rows.some(r => /\| VERIFIED \|/.test(r)),
    "no VERIFIED rows without independent demonstration (same-model only)");
  assert.match(trace, /\| NIC-04 \|[^\n]*\| BLOCKED \|/);
  assert.match(trace, /\| PRIS-01 \|[^\n]*\| FAILED \|/);
});

test("competitive benchmark: synthetic labelled, empty is null, no superiority claim", () => {
  const ce = require(path.join(root, "site/assets/competitive-engine.js"));
  const b = ce.benchmark(ce.syntheticCases());
  assert.strictEqual(b.n, 40);
  assert.ok(b.engine.brier < b.fixedBaseRate.brier, "engine vs fixed on synthetic");
  assert.ok(b.engine.brier < b.sham.brier, "engine vs sham on synthetic");
  assert.match(b.interpretation, /does not prove real-world/);
  const empty = ce.benchmark([]);
  assert.ok(empty.n === 0 && empty.engine.accuracy === null && empty.engine.brier === null,
    "empty benchmark must not report perfect metrics: " + JSON.stringify(empty));
  const doctrine = fs.readFileSync(path.join(root, DOCS[3]), "utf8");
  for (const name of ["Hermes", "Letta", "Perplexity", "Elicit"])
    assert.ok(doctrine.includes(name), name);
  assert.match(doctrine, /documented/i);
  assert.doesNotMatch(doctrine, /ApexVoidX (is|beats|surpasses) (superior|better)/i);
});

test("learning benchmark protocol requires frozen fixed+sham held-out, no multiplier claim", () => {
  const charter = fs.readFileSync(path.join(root, DOCS[2]), "utf8");
  assert.match(charter, /fixed/); assert.match(charter, /sham/);
  assert.match(charter, /held-out/);
  assert.doesNotMatch(charter, /ApexVoidX is (2|3|5|10|50|100)×/);
  assert.match(charter, /not.*(claim|demonstrated)|no .*multiplier.*claim/i);
});
