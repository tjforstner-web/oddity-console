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
/* Holdout cases must be distinct content: identical context under
   new ids is one case (content dedupe), so fixtures vary claim text. */
const distinct = (ctx, i) => ({ ...ctx, claim: ctx.claim + " variant " + i });

test("aci: fixed policy structural categories; routine needs positive structure", () => {
  assert.strictEqual(aci.fixedPolicy({ claim: "90% love it", sourceTier: "reporting",
    denominatorDefined: false }), "abstain-ungradeable");
  assert.strictEqual(aci.fixedPolicy({ claim: "x", sourceTier: "primary",
    corroboration: 2, rawSources: 2, independentSources: 2, flags: ["dated"] }), "routine");
  assert.strictEqual(aci.fixedPolicy({ claim: "something happened",
    sourceTier: "reporting", corroboration: 1 }), "verify-source-independence");
});

test("aci: caller-labelled support is retained but not promoted to verified guidance", () => {
  const store = memStore();
  ["health", "crypto", "news"].forEach((subj, i) => {
    store.captureInvestigation({ id: "i" + i, context: collapse(subj), score: 85 });
    store.captureOutcome({ id: "i" + i, outcome: false, score: 85,
      neededAction: "require-counter-evidence" });
  });
  const unseen = aci.plan(collapse("other"), store.state);
  assert.strictEqual(unseen.action, aci.fixedPolicy(collapse("other")));
  const supported = aci.deriveLessons(store.state.events);
  assert.strictEqual(supported.length, 0,
    "features common to every Scanner case cannot define a discriminating lesson");
  assert.strictEqual(unseen.lessons.length, 0);
  const sound = aci.plan({ ...collapse("other"), rawSources: 3,
    independentSources: 3, counterSourceStatus: "present" }, store.state);
  assert.notStrictEqual(sound.action, "require-counter-evidence");
  assert.ok(!("score" in unseen) && !("published" in unseen));
});

test("aci: arms vs fixed/sham; caller-labelled threshold cannot auto-apply", () => {
  const store = memStore();
  ["health", "crypto", "news"].forEach((subj, i) => {
    store.captureInvestigation({ id: "i" + i, context: collapse(subj), score: 85 });
    store.captureOutcome({ id: "i" + i, outcome: false, score: 85,
      neededAction: "require-counter-evidence" });
  });
  const cases = [];
  for (let i = 0; i < 10; i++) cases.push({ id: "c" + i,
    context: distinct(collapse("news"), i),
    neededAction: "require-counter-evidence" });
  for (let i = 0; i < 10; i++) cases.push({ id: "r" + i,
    context: { claim: "Count 42 in 2025-01-01 variant " + i, subject: "science",
      sourceTier: "primary", corroboration: 2, rawSources: 2,
      independentSources: 2, flags: ["dated"] }, neededAction: "routine" });
  const arms = aci.measureArms(cases, store.state);
  assert.strictEqual(arms.aci, arms.fixed,
    "without independently attested labels, ACI remains on the fixed policy");
  const dev = aci.developStrategies(store.state);
  const cand = dev.candidates.find((s) => s.action === "require-counter-evidence");
  assert.ok(cand && cand.status === "candidate");
  assert.strictEqual(aci.testAndApply(store, cand.id, cases.slice(0, 3)).strategy.status,
    "candidate"); // insufficient holdout applies nothing
  const threshold = aci.testAndApply(store, cand.id, cases);
  assert.strictEqual(threshold.test.verdict, "threshold-met-unverified");
  assert.strictEqual(threshold.test.evidenceStatus, "caller-supplied-unverified");
  assert.strictEqual(threshold.strategy.status, "candidate");
  for (let i = 0; i < 2; i++) {
    const p = aci.plan(collapse("news"), store.state);
    store.captureInvestigation({ id: "h" + i, context: collapse("news"),
      action: p.action, score: 50, appliedStrategyIds: p.appliedStrategyIds });
    store.captureOutcome({ id: "h" + i, outcome: true, score: 50,
      neededAction: "routine" });
  }
  assert.strictEqual(store.state.strategies.find((s) => s.id === cand.id).status, "candidate");
  assert.strictEqual(aci.plan(collapse("news"), store.state).appliedStrategyIds.length, 0);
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
    "verify-source-independence"); // caller-labelled support is not validated guidance
  for (let i = 0; i < 20; i++) {
    store.captureInvestigation({ id: "c" + i, context: prod("news"), score: 85 });
    store.captureOutcome({ id: "c" + i, outcome: true, score: 85 });
  }
  assert.strictEqual(aci.plan(prod("crypto"), store.state).action,
    "verify-source-independence"); // support changes do not bypass provenance gate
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
    context: distinct(collapse("news"), i), neededAction: "require-counter-evidence" });
  for (let i = 0; i < 20; i++) cases.push({ id: "dr" + i,
    context: { claim: "Count 42 in 2025-01-01 variant " + i, subject: "science",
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

test("aci fix2: counterfactual credit sustains effective strategy; denominator", () => {
  assert.strictEqual(aci.deriveNeededAction({ score: 85, held: true,
    baselineAction: "verify-source-independence",
    actionTaken: "require-counter-evidence" }), "require-counter-evidence");
  assert.strictEqual(aci.deriveNeededAction({ score: 85, held: false,
    baselineAction: "verify-source-independence",
    actionTaken: "abstain-ungradeable" }), null); // no stronger action: neutral
  assert.strictEqual(aci.deriveNeededAction({ score: 50, held: true,
    baselineAction: "routine", actionTaken: "routine" }), null);
  const prod = (subject) => ({ claim: "Outlet repeats claim", subject,
    sourceTier: "reporting", corroboration: 0, extraordinary: "ordinary",
    flags: [], rawSources: 1, independentSources: 1,
    counterSourceStatus: "absent-unrecorded", evidenceStances: ["unknown"],
    contested: false });
  const store = memStore();
  store.state.strategies.push({ id: "strategy-effective",
    matchFeatures: ["counter:absent-unrecorded"],
    action: "require-counter-evidence", status: "applied", rationale: "x",
    evidence: {}, test: {}, helpful: 0, harmful: 0, neutral: 0,
    mintedFromIds: [], testedOnIds: [], attempts: 1 });
  [["e0", true], ["e1", false], ["e2", true]].forEach(([id, held]) => {
    const p = aci.plan(prod("news"), store.state);
    store.captureInvestigation({ id, context: prod("news"), action: p.action,
      score: 85, appliedStrategyIds: p.appliedStrategyIds });
    store.captureOutcome({ id, outcome: held, score: 85 });
  });
  const s = store.state.strategies[0];
  assert.strictEqual(s.status, "applied"); // was helpful 0/harmful 2/reverted pre-fix2
  assert.strictEqual(s.helpful, 2);
  assert.strictEqual(s.harmful, 1);
  assert.ok(!aci.structuralSignature({ claim: "100% certain this works",
    sourceTier: "primary", corroboration: 2, rawSources: 2,
    independentSources: 2, flags: ["dated"] })
    .includes("structure:undefined-denominator"));
  assert.ok(aci.structuralSignature({ claim: "Sales rose 50%",
    sourceTier: "reporting" }).includes("structure:undefined-denominator"));
  assert.ok(/constants \(absent-unrecorded/.test(aci.summarise(store.state).note));
});

test("aci fix2: sham order-invariant; leakage excluded; rejected retests fresh", () => {
  const prod = { claim: "Outlet repeats claim", subject: "news",
    sourceTier: "reporting", corroboration: 0, flags: [], rawSources: 1,
    independentSources: 1, counterSourceStatus: "absent-unrecorded",
    evidenceStances: ["unknown"] };
  const routine = { claim: "Count 42 in 2025-01-01", subject: "science",
    sourceTier: "primary", corroboration: 2, rawSources: 2,
    independentSources: 2, flags: ["dated"] };
  const cases = [];
  for (let i = 0; i < 24; i++) cases.push({ id: "ca" + i,
    context: distinct(prod, i),
    neededAction: i < 22 ? "require-counter-evidence" : "verify-source-independence" });
  for (let i = 0; i < 24; i++) cases.push({ id: "rt" + i,
    context: distinct(routine, i), neededAction: "routine" });
  const interleaved = [];
  for (let i = 0; i < 24; i++) interleaved.push(cases[i], cases[24 + i]);
  const strat = { id: "s", matchFeatures: ["counter:absent-unrecorded"],
    action: "require-counter-evidence", status: "candidate",
    mintedFromIds: [], testedOnIds: [], attempts: 0 };
  const grouped = aci.evaluateStrategy(strat, cases, null);
  const mixed = aci.evaluateStrategy(strat, interleaved, null);
  assert.strictEqual(grouped.sham, mixed.sham);
  assert.strictEqual(grouped.verdict, mixed.verdict);
  assert.ok(aci.SHAM_SEEDS.every((seed) =>
    aci.shamDonorIndices(cases, seed).every((d, i) => d !== i)));

  const store = memStore();
  store.state.strategies.push({ id: "strategy-rej",
    matchFeatures: ["counter:absent-unrecorded"],
    action: "require-counter-evidence", status: "candidate", rationale: "x",
    evidence: {}, test: null, helpful: 0, harmful: 0, neutral: 0,
    mintedFromIds: ["ca0", "ca1", "ca2", "ca3", "ca4"],
    testedOnIds: [], attempts: 0 });
  const bad = [];
  for (let i = 0; i < 12; i++) bad.push({ id: "b" + i,
    context: distinct(prod, "bad" + i),
    neededAction: "verify-source-independence" });
  for (let i = 0; i < 12; i++) bad.push({ id: "br" + i,
    context: distinct(routine, "bad" + i), neededAction: "routine" });
  // Minting cases in the supplied holdout are excluded from the test.
  const leak = aci.evaluateStrategy(store.state.strategies[0],
    cases.slice(0, 5).concat(bad), null);
  assert.strictEqual(leak.excludedMintingCases, 5);
  assert.strictEqual(leak.n, 24);
  assert.strictEqual(aci.testAndApply(store, "strategy-rej", bad).strategy.status,
    "rejected");
  const same = aci.testAndApply(store, "strategy-rej", bad);
  assert.strictEqual(same.test.verdict, "insufficient-held-out-cases");
  assert.strictEqual(same.strategy.status, "rejected"); // no fresh cases: deferred
  const fresh = [];
  for (let i = 0; i < 20; i++) fresh.push({ id: "g" + i,
    context: distinct(prod, "fresh" + i),
    neededAction: "require-counter-evidence" });
  for (let i = 0; i < 20; i++) fresh.push({ id: "gr" + i,
    context: distinct(routine, "fresh" + i), neededAction: "routine" });
  const retest = aci.testAndApply(store, "strategy-rej", fresh.concat(bad));
  assert.strictEqual(retest.test.retest, true);
  assert.strictEqual(retest.test.excludedTestedCases, 24);
  assert.strictEqual(retest.test.verdict, "threshold-met-unverified");
  assert.strictEqual(retest.strategy.status, "candidate");
});

test("aci: corrupt state is byte-preserved, uniquely archived, and never overwritten", () => {
  const backing = new Map([[aci.ACI_KEY, "{not-json"]]);
  const storage = {
    getItem: key => backing.has(key) ? backing.get(key) : null,
    setItem: (key, value) => backing.set(key, String(value))
  };
  const raw = backing.get(aci.ACI_KEY);
  const store = aci.createStore(storage);
  store.load();
  assert.strictEqual(store.state.corrupt, true);
  assert.strictEqual(store.state.quarantined, true);
  assert.strictEqual(backing.get(aci.ACI_KEY), raw);
  assert.strictEqual(backing.get(aci.ACI_KEY + ".corrupt-backup"), raw);
  const event = store.captureInvestigation({ id: "corrupt-case",
    context: { claim: "A sufficiently long test claim", sourceTier: "reporting" } });
  assert.strictEqual(event.persisted, false);
  assert.strictEqual(backing.get(aci.ACI_KEY), raw);
  const second = aci.createStore(storage);
  second.load();
  assert.strictEqual(backing.get(aci.ACI_KEY + ".corrupt-backup.1"), raw);
});

test("aci: stale second tab cannot overwrite a newer loaded revision", () => {
  const backing = new Map();
  const storage = {
    getItem(key) { return backing.has(key) ? backing.get(key) : null; },
    setItem(key, value) { backing.set(key, String(value)); },
    removeItem(key) { backing.delete(key); }
  };
  const first = aci.createStore(storage), second = aci.createStore(storage);
  first.load(); second.load();
  const firstEvent = first.captureInvestigation({
    id: "writer-a", context: collapse("news"), action: "verify-source-independence"
  });
  assert.equal(firstEvent.persisted, true);
  const staleEvent = second.captureInvestigation({
    id: "writer-b", context: collapse("health"), action: "verify-source-independence"
  });
  assert.equal(staleEvent.persisted, false);
  assert.equal(second.state.writeConflict, true);
  const reopened = aci.createStore(storage); reopened.load();
  assert.deepEqual(reopened.state.events.filter(e => e.kind === "investigation").map(e => e.id),
    ["writer-a"]);
});

test("aci: features above 90% prevalence cannot define a lesson; exactly 90% may", () => {
  const events = [];
  for (let i = 0; i < 10; i++) {
    const signature = ["structure:common-to-all", "counter:absent-unrecorded"];
    if (i < 9) signature.push("flag:dated");
    events.push({ kind: "outcome", id: "prevalence-" + i,
      signals: ["resolution-truth-error", "counter-attempt-absent"],
      signature, neededAction: "require-counter-evidence",
      actionTaken: "routine" });
  }
  const lessons = aci.deriveLessons(events);
  assert.equal(lessons.length, 2,
    "two independent failure signals can yield two separate candidate lessons");
  assert.ok(lessons.every(lesson =>
    lesson.universalFeaturesExcluded.includes("structure:common-to-all")));
  assert.ok(lessons.every(lesson =>
    !lesson.features.includes("structure:common-to-all")));
  assert.ok(lessons.every(lesson => lesson.features.includes("flag:dated")),
    "a feature at exactly 90% prevalence remains available for scrutiny");
  assert.ok(lessons.every(lesson => lesson.supportThresholdMet === true));
  assert.ok(lessons.every(lesson => lesson.verified === false));
});

test("aci: summary exposes cumulative pruned-event count from audit", () => {
  const summary = aci.summarise({ events: [], strategies: [], audit: [
    { action: "prune", detail: "12 oldest events pruned at cap 5000" },
    { action: "outcome", detail: "x:held" },
    { action: "prune", detail: "3 oldest events pruned at cap 5000" }
  ] });
  assert.equal(summary.prunedEvents, 15);
  assert.equal(summary.lessonCandidates, 0);
  assert.equal(summary.lessons, 0);
});
