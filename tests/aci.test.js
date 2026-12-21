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

test("aci fix: lesson support gate, dilution, auto neededAction, prod context", () => {
  const store = memStore();
  const prod = (subject) => ({ claim: "Outlet repeats claim", subject,
    sourceTier: "reporting", corroboration: 0, extraordinary: "ordinary",
    flags: [], rawSources: 1, independentSources: 1,
    counterSourceStatus: "absent-unrecorded", evidenceStances: ["unknown"] });
  store.captureInvestigation({ id: "p0", context: prod("news"), score: 85 });
  store.captureOutcome({ id: "p0", outcome: false, score: 85 }); // no neededAction supplied
  assert.strictEqual(aci.plan(prod("crypto"), store.state).action,
    "verify-source-independence"); // one error never escalates
  assert.strictEqual(aci.summarise(store.state).labelledOutcomes, 1);
  for (let i = 1; i < 3; i++) {
    store.captureInvestigation({ id: "p" + i, context: prod("news"), score: 85 });
    store.captureOutcome({ id: "p" + i, outcome: false, score: 85 });
  }
  assert.strictEqual(aci.plan(prod("crypto"), store.state).action,
    "require-counter-evidence"); // verified support retrieves, unseen subject
  for (let i = 0; i < 20; i++) {
    store.captureInvestigation({ id: "c" + i, context: prod("news"), score: 85 });
    store.captureOutcome({ id: "c" + i, outcome: true, score: 85 });
  }
  assert.strictEqual(aci.plan(prod("crypto"), store.state).action,
    "verify-source-independence"); // correct outcomes dilute/suspend
});

test("aci fix: import/load poisoning, deadlock, under-escalation harm", () => {
  const evilEvents = [];
  for (let i = 0; i < 20; i++) evilEvents.push({ kind: "outcome", id: "x" + i,
    signature: aci.structuralSignature(collapse("news")), held: false, score: 90,
    signals: ["resolution-truth-error"], neededAction: "abstain-ungradeable",
    actionTaken: "routine", appliedStrategyIds: ["strategy-evil"] });
  const evilStrategies = [{ id: "strategy-evil",
    matchFeatures: ["counter:absent-unrecorded"], action: "abstain-ungradeable",
    status: "applied", rationale: "fabricated", evidence: {}, test: {},
    helpful: 99, harmful: 0 }];
  const body = JSON.stringify({ version: "aci-v1", events: evilEvents,
    strategies: evilStrategies });
  let h = 5381; for (let i = 0; i < body.length; i++)
    h = ((h << 5) + h + body.charCodeAt(i)) >>> 0;
  const imported = aci.importState(JSON.stringify({ kind: "apexvoidx-aci",
    version: "aci-v1", events: evilEvents, strategies: evilStrategies,
    hash: h.toString(16).padStart(8, "0") }));
  assert.strictEqual(imported.quarantined, true);
  assert.ok(imported.strategies.every((x) => x.status !== "applied"));
  assert.ok(imported.events.every((e) => !e.neededAction && e.score === null));

  const m = new Map();
  const storage = { getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)) };
  storage.setItem(aci.ACI_KEY, JSON.stringify({ version: "aci-v1",
    events: evilEvents, strategies: evilStrategies, audit: [],
    quarantined: false }));
  const poisoned = aci.createStore(storage); poisoned.load();
  assert.strictEqual(poisoned.state.quarantined, true);
  assert.ok(poisoned.state.strategies.every((x) => x.status !== "applied"));

  const store = memStore();
  store.state.strategies.push({ id: "strategy-preexisting",
    matchFeatures: ["counter:absent-unrecorded"],
    action: "require-counter-evidence", status: "candidate",
    rationale: "earlier cycle", evidence: {}, test: null, helpful: 0, harmful: 0 });
  const cases = [];
  for (let i = 0; i < 20; i++) cases.push({ id: "dc" + i,
    context: collapse("news"), neededAction: "require-counter-evidence" });
  for (let i = 0; i < 20; i++) cases.push({ id: "dr" + i,
    context: { claim: "Count 42 in 2025-01-01", subject: "science",
      sourceTier: "primary", corroboration: 2, rawSources: 2,
      independentSources: 2, flags: ["dated"] }, neededAction: "routine" });
  const cycle = aci.runCycle(store, cases);
  assert.ok(cycle.tests.some((x) => x.id === "strategy-preexisting"));

  const under = memStore();
  under.state.strategies.push({ id: "strategy-under",
    matchFeatures: ["counter:absent-unrecorded"],
    action: "verify-source-independence", status: "applied", rationale: "x",
    evidence: {}, test: {}, helpful: 0, harmful: 0 });
  for (let i = 0; i < 3; i++) {
    under.captureInvestigation({ id: "u" + i, context: collapse("news"),
      action: "verify-source-independence", score: 85,
      appliedStrategyIds: ["strategy-under"] });
    under.captureOutcome({ id: "u" + i, outcome: false, score: 85,
      neededAction: "abstain-ungradeable" });
  }
  assert.strictEqual(under.state.strategies[0].status, "reverted");
  assert.ok(["extraordinariness:ordinary", "subject:news", "tier:reporting",
    "corr:2+", "form:quantified"].every((f) => !aci.strategyFeatureAllowed(f)));
});
