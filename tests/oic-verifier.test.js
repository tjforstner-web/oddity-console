/* OIC verifier gap-closer tests (2026-12-22): fail-closed
   publication + owner approval record, honest-unknown Scanner ACI
   context, unified vault+learning+ACI export/import. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadIntelligence() {
  const el = () => ({ addEventListener() {}, textContent: "", className: "",
    dataset: {}, classList: { toggle() {} }, setAttribute() {},
    appendChild() {}, append() {}, querySelectorAll: () => [] });
  const sandbox = { console, URL, Date, JSON, Map, Set, Array, Object,
    Promise, setTimeout,
    document: { getElementById: () => el(), querySelectorAll: () => [],
      createElement: () => el(), body: el() },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: async () => { throw new Error("offline in test"); } };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(
    path.join(__dirname, "..", "site/assets/intelligence.js"), "utf8"), sandbox);
  return sandbox.window.OdditySignalsGate;
}
const gate = loadIntelligence();
const sig = (extra) => ({ id: "s1", date: "2026-12-22", category: "signals",
  topic: "T", observation: "O", status: "Observed", verdict: "V",
  signalStrength: 50, ...extra });
const approval = { actor: "owner-local", action: "promote-local",
  at: "2026-12-22T00:00:00.000Z", priorStatus: "Draft", scope: "local" };

test("publication fail-closed: absent/null/string/false never publish", () => {
  for (const extra of [{}, { published: null }, { published: "true" },
      { published: false }, { published: 1 }]) {
    assert.strictEqual(gate.normalizeSignal(sig(extra), false, true).published, false, JSON.stringify(extra));
    assert.strictEqual(gate.normalizeSignal(sig(extra)).published, false);
  }
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "..",
    "site/assets/intelligence.js"), "utf8"), /published !== false/);
});
test("explicit true publishes only from trusted data file or with approval", () => {
  assert.strictEqual(gate.normalizeSignal(sig({ published: true }), false, true).published, true);
  assert.strictEqual(gate.normalizeSignal(sig({ published: true })).published, false,
    "local true without approval record demotes fail-closed");
  const approved = gate.normalizeSignal(sig({ published: true, approval }));
  assert.strictEqual(approved.published, true);
  assert.strictEqual(approved.approval.actor, "owner-local");
  assert.strictEqual(gate.normalizeSignal(sig({ published: true, approval: { actor: "x" } })).published, false);
});
test("import always Draft and strips approval", () => {
  const n = gate.normalizeSignal(sig({ published: true, approval }), true, true);
  assert.strictEqual(n.published, false);
  assert.strictEqual(n.approval, null);
  assert.strictEqual(n.status, "Observed"); // non-Published status retained
  assert.strictEqual(gate.normalizeSignal(sig({ status: "Published" }), true).status, "Draft");
});
test("promote requires owner confirmation and writes approval record (source)", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "site/assets/intelligence.js"), "utf8");
  assert.match(src, /window\.confirm\("Owner approval: promote/);
  assert.match(src, /actor: "owner-local", action: "promote-local"/);
  assert.match(src, /priorStatus: target\.status/);
  assert.match(src, /owner approval, local only/);
});
test("deployed data: owner-confirmed sig-001..003 published; sig-004/005 Draft (numbering collision fix 2026-12-22)", () => {
  const data = require("../site/data/intelligence-signals.json");
  const explicit = data.signals.filter((s) => s.published === true).map((s) => s.id);
  // Tyson confirmed ODDITY SIGNAL #001-#003 posted. In-app sig-004
  // (AshCrypto) / sig-005 (exomoon) are DIFFERENT claims from X
  // Signals #004 (Amodei) / #005 (Polymarket), posting unconfirmed;
  // thorough scan 2026-12-22 set them Draft until owner approval.
  assert.deepStrictEqual(explicit.sort(), ["sig-001", "sig-002", "sig-003"]);
  // nar-*/watch-* carry no published field and render Draft (fail-closed).
  assert.strictEqual(data.signals.filter((s) =>
    gate.normalizeSignal(s, false, true).published).length, 3);
  for (const s of data.signals.filter((x) => /^(nar|watch)-/.test(x.id))) {
    assert.strictEqual("published" in s, false, s.id);
    assert.strictEqual(gate.normalizeSignal(s, false, true).published, false, s.id);
  }
});

test("Scanner ACI context: honest unknowns, no fabricated confirmation", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "site/assets/console.js"), "utf8");
  assert.match(src, /rawSources: null/);
  assert.match(src, /independentSources: null/);
  assert.match(src, /contested: null/);
  assert.doesNotMatch(src, /rawSources: 1 \+ input\.corroboration/);
  assert.doesNotMatch(src, /contested: false/);
  const aci = require("../site/assets/aci.js");
  const ctx = { claim: "The report documents the event", subject: "other",
    sourceTier: "primary", corroboration: 2, extraordinary: "ordinary",
    flags: ["falsifiable"], rawSources: null, independentSources: null,
    counterSourceStatus: "absent-unrecorded", evidenceStances: ["unknown"],
    contested: null };
  const signature = aci.structuralSignature(ctx);
  assert.ok(!signature.includes("structure:independently-confirmed"), signature.join(","));
  assert.ok(!signature.includes("structure:contested"));
  assert.ok(signature.includes("structure:stance-unknown"));
  assert.ok(signature.includes("counter:absent-unrecorded"));
  assert.strictEqual(aci.fixedPolicy(ctx), "verify-source-independence",
    "unknown floors at verify, never routine");
  const plan = aci.plan(ctx, aci.createStore(
    { getItem: () => null, setItem() {} }).state);
  assert.ok(!("score" in plan) && !("published" in plan) && !("confidence" in plan),
    "ACI advisory-only: no score/confidence/publication");
});

test("unified production export/import: vault+learning+ACI round-trip", () => {
  const store = new Map();
  global.localStorage = { getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k) };
  global.ApexACI = require("../site/assets/aci.js");
  delete require.cache[require.resolve("../site/assets/learning.js")];
  const learning = require("../site/assets/learning.js");
  const aciStore = global.ApexACI.createStore(global.localStorage);
  aciStore.load();
  aciStore.captureInvestigation({ id: "inv1",
    context: { claim: "X will happen", subject: "other", sourceTier: "social",
      corroboration: 0, extraordinary: "ordinary", flags: [],
      counterSourceStatus: "absent-unrecorded",
      evidenceStances: ["unknown"], contested: null,
      rawSources: null, independentSources: null },
    action: "verify-source-independence", score: 40, appliedStrategyIds: [] });
  store.set("oddity-intelligence-vault-v1", JSON.stringify([
    { id: "v1", claim: "c", score: 52, checks: [], outcome: null,
      filedAt: "2026-12-22T00:00:00Z" }]));
  const payload = learning.exportState();
  assert.deepStrictEqual(payload.unified.includes, ["vault", "learning", "aci"]);
  assert.ok(payload.aci && payload.aci.kind === "apexvoidx-aci");
  // Fresh device: import adopts ACI (de-privileged/quarantined).
  store.clear();
  const res = learning.importState(structuredClone(payload));
  assert.strictEqual(res.added, 1);
  assert.strictEqual(res.adoptedAci, true);
  const restored = JSON.parse(store.get("apexvoidx.aci.v1"));
  assert.strictEqual(restored.quarantined, true);
  assert.strictEqual(restored.events.length, 1);
  // Second import never overwrites existing ACI memory.
  const res2 = learning.importState(structuredClone(payload));
  assert.strictEqual(res2.adoptedAci, false);
  // Tampered ACI hash refused (not adopted), vault import still safe.
  store.clear();
  const tampered = structuredClone(payload);
  tampered.aci.events[0].id = "evil";
  assert.strictEqual(learning.importState(tampered).adoptedAci, false);
  assert.strictEqual(store.has("apexvoidx.aci.v1"), false);
});
