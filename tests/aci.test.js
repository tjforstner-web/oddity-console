/* ACI production tests — node --test tests/*.test.js (2026-12-21).
   Structural generalisation, compounding loop, fixed/sham arms,
   held-out-tested strategy application, harmful reversal,
   policy-only invariant. RSI Step 1 (2026-12-28): lessons are
   supportVerified CANDIDATES only — retrieved and labelled
   unvalidated, never escalating; universal (>90%) features mint
   no lessons; corrupt/version-refused stored bytes are preserved
   and capture refuses; writes are CAS/merge cross-tab-safe. */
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

test("aci: candidate lesson transfers across subjects, labelled unvalidated, never escalates", () => {
  const store = memStore();
  ["health", "crypto", "news"].forEach((subj, i) => {
    store.captureInvestigation({ id: "i" + i, context: collapse(subj), score: 85 });
    store.captureOutcome({ id: "i" + i, outcome: false, score: 85,
      neededAction: "require-counter-evidence" });
  });
  // Contrast outcomes: without them every collapse feature is
  // universal (>90%) in the retained record and mints no lesson.
  for (let i = 0; i < 3; i++) {
    const soundCtx = { claim: "Agency count 42 in 2025-01-01 case " + i,
      subject: "science", sourceTier: "primary", corroboration: 2,
      rawSources: 2, independentSources: 2,
      counterSourceStatus: "present", flags: ["dated"] };
    store.captureInvestigation({ id: "s" + i, context: soundCtx, score: 85 });
    store.captureOutcome({ id: "s" + i, outcome: true, score: 85 });
  }
  const unseen = aci.plan(collapse("other"), store.state);
  // Support-only lesson retrieved across subject/wording, but demoted
  // to candidate: no escalation, explicit unvalidated labelling.
  assert.strictEqual(unseen.action, unseen.baselineAction);
  assert.strictEqual(unseen.action, "verify-source-independence");
  assert.ok(unseen.lessons.length >= 1);
  assert.ok(unseen.lessons.every((L) => L.status === "candidate" &&
    L.supportVerified === true && L.heldOutValidated === false &&
    L.escalated === false && !("verified" in L)));
  assert.match(unseen.rationale, /retrieved but not escalating/);
  assert.match(unseen.rationale, /unvalidated candidate/);
  assert.ok(!/no retrieved lesson/.test(unseen.rationale),
    "attribution: rationale must not deny retrieved lessons");
  const sound = aci.plan({ ...collapse("other"), rawSources: 3,
    independentSources: 3, counterSourceStatus: "present" }, store.state);
  assert.notStrictEqual(sound.action, "require-counter-evidence");
  assert.ok(!("score" in unseen) && !("published" in unseen));
});

test("aci: arms vs fixed/sham; held-out-tested apply only; harmful revert", () => {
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
  // Candidate lessons do not escalate, so before any strategy is
  // applied the ACI arm is exactly the fixed policy (sham likewise);
  // escalation must be earned by the held-out strategy test below.
  assert.strictEqual(arms.aci, arms.fixed);
  assert.strictEqual(arms.sham, arms.fixed);
  assert.match(arms.lessonPolicy, /do not escalate/);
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
  // Three homogeneous errors: every structural feature is universal
  // (>90%) in the retained record, so no lesson is minted at all
  // and nothing escalates.
  assert.strictEqual(aci.deriveLessons(store.state.events).length, 0);
  assert.strictEqual(aci.summarise(store.state).lessons, 0);
  assert.strictEqual(aci.plan(prod("crypto"), store.state).action,
    "verify-source-independence");
  // Contrast outcomes make the prod structure discriminating: a
  // supportVerified candidate lesson is retrieved on an unseen
  // subject, labelled unvalidated, and still does not escalate.
  for (let i = 0; i < 3; i++) {
    const soundCtx = { claim: "Agency count 42 in 2025-01-01 case " + i,
      subject: "science", sourceTier: "primary", corroboration: 2,
      rawSources: 2, independentSources: 2,
      counterSourceStatus: "present", flags: ["dated"] };
    store.captureInvestigation({ id: "s" + i, context: soundCtx, score: 85 });
    store.captureOutcome({ id: "s" + i, outcome: true, score: 85 });
  }
  const candidatePlan = aci.plan(prod("crypto"), store.state);
  assert.ok(candidatePlan.lessons.length >= 1);
  assert.strictEqual(candidatePlan.action, "verify-source-independence");
  assert.match(candidatePlan.rationale, /unvalidated candidate/);
  for (let i = 0; i < 20; i++) {
    store.captureInvestigation({ id: "c" + i, context: prod("news"), score: 85 });
    store.captureOutcome({ id: "c" + i, outcome: true, score: 85 });
  }
  const diluted = aci.plan(prod("crypto"), store.state);
  assert.strictEqual(diluted.action,
    "verify-source-independence"); // correct outcomes dilute/suspend
  assert.strictEqual(diluted.lessons.length, 0);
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
  assert.strictEqual(retest.strategy.status, "applied");
});
