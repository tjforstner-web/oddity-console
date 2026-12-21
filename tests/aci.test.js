/* ACI production tests — node --test tests/*.test.js (2026-12-21).
   Structural generalisation, compounding loop, fixed/sham arms,
   verified-only application, harmful reversal, policy-only invariant. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const aci = require("../site/assets/aci.js");

function memStore() {
  const m = new Map();
  const storage = { getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)) };
  const store = aci.createStore(storage); store.load(); return store;
}
const collapse = (subject) => ({ claim: "Repeated wire claim", subject,
  sourceTier: "reporting", corroboration: 3, rawSources: 4,
  independentSources: 1, counterSourceStatus: "absent-unrecorded" });

test("aci: fixed policy structural categories; routine needs positive structure", () => {
  assert.strictEqual(aci.fixedPolicy({ claim: "90% love it", sourceTier: "reporting",
    denominatorDefined: false }), "abstain-ungradeable");
  assert.strictEqual(aci.fixedPolicy({ claim: "x", sourceTier: "primary",
    corroboration: 2, rawSources: 2, independentSources: 2, flags: ["dated"] }), "routine");
  assert.strictEqual(aci.fixedPolicy({ claim: "something happened",
    sourceTier: "reporting", corroboration: 1 }), "verify-source-independence");
});

test("aci: lesson transfers across subjects/wording, not across structure", () => {
  const store = memStore();
  ["health", "crypto", "news"].forEach((subj, i) => {
    store.captureInvestigation({ id: "i" + i, context: collapse(subj), score: 85 });
    store.captureOutcome({ id: "i" + i, outcome: false, score: 85,
      neededAction: "require-counter-evidence" });
  });
  const unseen = aci.plan(collapse("other"), store.state);
  assert.strictEqual(unseen.action, "require-counter-evidence");
  assert.ok(unseen.lessons.length >= 1);
  const sound = aci.plan({ ...collapse("other"), rawSources: 3,
    independentSources: 3, counterSourceStatus: "present" }, store.state);
  assert.notStrictEqual(sound.action, "require-counter-evidence");
  assert.ok(!("score" in unseen) && !("published" in unseen));
});

test("aci: arms vs fixed/sham; verified-only apply; harmful revert", () => {
  const store = memStore();
  ["health", "crypto", "news"].forEach((subj, i) => {
    store.captureInvestigation({ id: "i" + i, context: collapse(subj), score: 85 });
    store.captureOutcome({ id: "i" + i, outcome: false, score: 85,
      neededAction: "require-counter-evidence" });
  });
  const cases = [];
  for (let i = 0; i < 10; i++) cases.push({ id: "c" + i, context: collapse("news"),
    neededAction: "require-counter-evidence" });
  for (let i = 0; i < 10; i++) cases.push({ id: "r" + i,
    context: { claim: "Count 42 in 2025-01-01", subject: "science",
      sourceTier: "primary", corroboration: 2, rawSources: 2,
      independentSources: 2, flags: ["dated"] }, neededAction: "routine" });
  const arms = aci.measureArms(cases, store.state);
  assert.ok(arms.aci > arms.fixed && arms.aci >= arms.sham);
  const dev = aci.developStrategies(store.state);
  const cand = dev.candidates.find((s) => s.action === "require-counter-evidence");
  assert.ok(cand && cand.status === "candidate");
  assert.strictEqual(aci.testAndApply(store, cand.id, cases.slice(0, 3)).strategy.status,
    "candidate"); // insufficient holdout applies nothing
  assert.strictEqual(aci.testAndApply(store, cand.id, cases).strategy.status, "applied");
  for (let i = 0; i < 2; i++) {
    const p = aci.plan(collapse("news"), store.state);
    store.captureInvestigation({ id: "h" + i, context: collapse("news"),
      action: p.action, score: 50, appliedStrategyIds: p.appliedStrategyIds });
    store.captureOutcome({ id: "h" + i, outcome: true, score: 50,
      neededAction: "routine" });
  }
  assert.strictEqual(store.state.strategies.find((s) => s.id === cand.id).status, "reverted");
  assert.ok(aci.verifyAudit(store.state));
});
