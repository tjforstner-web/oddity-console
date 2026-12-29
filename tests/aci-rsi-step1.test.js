/* RSI Step 1 (Tyson approved 2026-12-28; Step 2 Lesson Loop NOT
   approved) — §6A items touching aci.js:
   (1) lesson verified -> supportVerified, candidate only;
   (2) support-only lessons never escalate, universal-feature
       guard (>90%) inside deriveLessons;
   (3) attribution: rationale states retrieved-but-not-escalating;
   (8) holdout distinctness by claim hash, leakage exclusion stays;
   (9) visible prune count in summary;
   persistence: corrupt != empty, numbered byte-exact quarantine,
   capture refused while corrupt, unknown/newer schema refused,
   CAS/merge cross-tab-safe writer.
   Rating remains 3.8/5; nothing here claims learning improvement. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const aci = require("../site/assets/aci.js");

function memStorage(seed) {
  const m = new Map(seed || []);
  return { getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k), _map: m };
}
function memStore(storage) {
  const store = aci.createStore(storage || memStorage());
  store.load(); return store;
}
const prod = (i) => ({ claim: "Outlet repeats homogeneous claim number " + i + " today",
  subject: "news", sourceTier: "reporting", corroboration: 0,
  extraordinary: "ordinary", flags: [], rawSources: 1,
  independentSources: 1, counterSourceStatus: "absent-unrecorded",
  evidenceStances: ["unknown"] });
const collapse = (claim) => ({ claim, subject: "news",
  sourceTier: "reporting", corroboration: 3, rawSources: 4,
  independentSources: 1, counterSourceStatus: "absent-unrecorded",
  evidenceStances: ["unknown"] });
const sound = (claim) => ({ claim, subject: "science",
  sourceTier: "primary", corroboration: 2, rawSources: 2,
  independentSources: 2, counterSourceStatus: "present",
  flags: ["dated"] });

test("rsi-step1 agent-A repro: 40 homogeneous cases mint no escalating lesson, holdout not starved", () => {
  const store = memStore();
  for (let i = 0; i < 40; i++) {
    store.captureInvestigation({ id: "h" + i, context: prod(i), score: 85 });
    store.captureOutcome({ id: "h" + i, outcome: false, score: 85 });
  }
  // Constant features (stance-unknown, counter-absent, corr:0, tier,
  // form) are universal in this record: no lesson is minted from them.
  const lessons = aci.deriveLessons(store.state.events);
  assert.strictEqual(lessons.filter((L) => L.supportVerified).length, 0);
  assert.strictEqual(lessons.length, 0);
  const plan = aci.plan(prod(999), store.state);
  assert.strictEqual(plan.action, plan.baselineAction);
  assert.strictEqual(plan.lessons.length, 0);
  assert.strictEqual(aci.summarise(store.state).lessons, 0);
  assert.strictEqual(aci.summarise(store.state).heldOutValidatedLessons, 0);
  // Distinct claim hashes with the same signature+label count as
  // distinct cases: the fresh holdout reaches the test minimum
  // instead of starving (pre-fix: 1 fresh case, deferred forever).
  const cycle = aci.runCycle(store);
  assert.strictEqual(cycle.deferred.length, 0, JSON.stringify(cycle.deferred));
  assert.ok(cycle.tests.length >= 1);
  assert.ok(cycle.tests[0].test.n >= aci.SPEC.testMinCases,
    JSON.stringify(cycle.tests[0].test));
  // The strategy earns nothing on this evidence and is not applied;
  // the plan still does not escalate.
  assert.notStrictEqual(cycle.tests[0].status, "applied");
  assert.strictEqual(aci.plan(prod(1000), store.state).action,
    "verify-source-independence");
});

test("rsi-step1: universal features excluded from lesson structure, discriminating features remain", () => {
  const store = memStore();
  for (let i = 0; i < 10; i++) {
    store.captureInvestigation({ id: "e" + i,
      context: collapse("Collapse error claim " + i + " today"), score: 85 });
    store.captureOutcome({ id: "e" + i, outcome: false, score: 85,
      neededAction: "require-counter-evidence" });
    // Contrast cases share the Scanner constants (counter absent,
    // stance unknown) but are structurally sound and correct.
    const c = Object.assign(sound("Sound correct claim " + i + " in 2025-01-01"),
      { counterSourceStatus: "absent-unrecorded", evidenceStances: ["unknown"] });
    store.captureInvestigation({ id: "c" + i, context: c, score: 85 });
    store.captureOutcome({ id: "c" + i, outcome: true, score: 85 });
  }
  const lessons = aci.deriveLessons(store.state.events)
    .filter((L) => L.supportVerified);
  assert.ok(lessons.length >= 1);
  for (const L of lessons) {
    assert.strictEqual(L.status, "candidate");
    assert.strictEqual(L.heldOutValidated, false);
    assert.ok(!("verified" in L), "no overclaiming verified field");
    assert.ok(!L.features.includes("counter:absent-unrecorded"));
    assert.ok(!L.features.includes("structure:stance-unknown"));
    assert.ok(L.excludedUniversalFeatures.includes("counter:absent-unrecorded"));
    assert.ok(L.excludedUniversalFeatures.includes("structure:stance-unknown"));
  }
  assert.ok(lessons.some((L) =>
    L.features.includes("structure:corroboration-collapse")));
  const plan = aci.plan(collapse("Unseen collapse claim today"), store.state);
  assert.strictEqual(plan.action, plan.baselineAction);
  assert.match(plan.rationale, /retrieved but not escalating/);
});

test("rsi-step1: legacy verified lesson reads as candidate; fabricated held-out booleans never escalate", () => {
  const sig = aci.structuralSignature(collapse("Any collapse claim today"));
  const legacy = { id: "lesson-legacy", signal: "corroboration-collapse",
    action: "require-counter-evidence", support: 9, diluting: 0,
    verified: true,
    features: ["structure:corroboration-collapse",
      "structure:single-origin-relay", "counter:absent-unrecorded"] };
  const retrieved = aci.retrieveLessons(sig, [legacy]);
  assert.strictEqual(retrieved.length, 1);
  assert.strictEqual(retrieved[0].lesson.supportVerified, true);
  assert.strictEqual(retrieved[0].lesson.status, "candidate");
  assert.strictEqual(retrieved[0].lesson.heldOutValidated, false);
  assert.ok(!("verified" in retrieved[0].lesson));
  const plan = aci.planWithRetrieved(collapse("Any collapse claim today"),
    retrieved, []);
  assert.strictEqual(plan.action, plan.baselineAction);
  assert.match(plan.rationale, /unvalidated candidate/);
  // Adversarial (review finding): no held-out lesson producer with
  // provenance exists in Step 1, so caller/stored booleans are not
  // evidence. A fabricated lesson asserting supportVerified +
  // heldOutValidated must not relabel as validated or escalate —
  // via retrieveLessons, and via planWithRetrieved directly.
  const fabricated = Object.assign({}, legacy,
    { verified: undefined, supportVerified: true, heldOutValidated: true,
      status: "validated" });
  const retrieved2 = aci.retrieveLessons(sig, [fabricated]);
  assert.strictEqual(retrieved2.length, 1);
  assert.strictEqual(retrieved2[0].lesson.heldOutValidated, false);
  assert.strictEqual(retrieved2[0].lesson.status, "candidate");
  const plan2 = aci.planWithRetrieved(collapse("Any collapse claim today"),
    retrieved2, []);
  assert.strictEqual(plan2.action, plan2.baselineAction);
  assert.strictEqual(plan2.lessons[0].escalated, false);
  assert.strictEqual(plan2.lessons[0].heldOutValidated, false);
  assert.strictEqual(plan2.lessons[0].status, "candidate");
  assert.match(plan2.rationale, /unvalidated candidate/);
  assert.ok(!/held-out validated lesson/.test(plan2.rationale));
  const direct = aci.planWithRetrieved(collapse("Any collapse claim today"),
    [{ lesson: fabricated, shared: fabricated.features, similarity: 1 }], []);
  assert.strictEqual(direct.action, direct.baselineAction);
  assert.strictEqual(direct.lessons[0].escalated, false);
  assert.strictEqual(direct.lessons[0].status, "candidate");
});

test("rsi-step1 attribution: applied strategy escalates, candidate lesson still named not-escalating", () => {
  const store = memStore();
  for (let i = 0; i < 6; i++) {
    store.captureInvestigation({ id: "e" + i,
      context: collapse("Collapse error claim " + i + " today"), score: 85 });
    store.captureOutcome({ id: "e" + i, outcome: false, score: 85,
      neededAction: "require-counter-evidence" });
    store.captureInvestigation({ id: "c" + i,
      context: sound("Sound correct claim " + i + " in 2025-01-01"), score: 85 });
    store.captureOutcome({ id: "c" + i, outcome: true, score: 85 });
  }
  store.state.strategies.push({ id: "strategy-applied-x",
    matchFeatures: ["structure:corroboration-collapse"],
    action: "require-counter-evidence", status: "applied",
    rationale: "x", evidence: {}, test: {}, helpful: 0, harmful: 0,
    neutral: 0, mintedFromIds: [], testedOnIds: [], attempts: 1 });
  const plan = aci.plan(collapse("Unseen collapse claim today"), store.state);
  assert.strictEqual(plan.action, "require-counter-evidence");
  assert.deepStrictEqual(plan.appliedStrategyIds, ["strategy-applied-x"]);
  assert.match(plan.rationale, /Escalated from .* by strategy-applied-x/);
  assert.match(plan.rationale, /retrieved but not escalating/);
  assert.ok(!/no retrieved lesson/.test(plan.rationale));
});

test("rsi-step1 holdout distinctness: distinct claims distinct, restated claim once, leakage excluded", () => {
  const strat = { id: "s-distinct",
    matchFeatures: ["structure:corroboration-collapse"],
    action: "require-counter-evidence", status: "candidate",
    mintedFromIds: [], mintedFromContentHashes: [],
    mintedFromClaimHashes: [], testedOnIds: [],
    testedContentHashes: [], testedClaimHashes: [], attempts: 0 };
  // Same signature + same label, distinct claims: all distinct.
  const distinct = [];
  for (let i = 0; i < 12; i++) distinct.push({ id: "d" + i,
    context: collapse("Distinct collapse claim " + i + " today"),
    neededAction: "require-counter-evidence" });
  assert.strictEqual(aci.dedupeCases(distinct).cases.length, 12);
  assert.strictEqual(aci.freshHoldoutCases(strat, distinct, null).fresh.length, 12);
  // Restated copies of one claim (suffix, context tweak, label flip,
  // fabricated carried claim hashes) are one case.
  const base = collapse("One repeated collapse claim today");
  const copies = [
    { id: "k0", context: base, neededAction: "require-counter-evidence" },
    { id: "k1", context: Object.assign({}, base,
        { claim: base.claim + " — Reuters", corroboration: 9 }),
      neededAction: "require-counter-evidence" },
    { id: "k2", context: Object.assign({}, base, { rawSources: 99 }),
      neededAction: "routine" },
    { id: "k3", context: base, neededAction: "require-counter-evidence",
      claimHash: "0123456789abcdef" },
    { id: "k4", context: base, neededAction: "require-counter-evidence",
      claimHash: "fedcba9876543210" }];
  assert.strictEqual(aci.dedupeCases(copies).cases.length, 1);
  assert.strictEqual(aci.evaluateStrategy(strat, copies, null).n, 1);
  // Rebuilt-from-state shape: structural context (claimForm, no claim
  // text) + carried claim hash. Distinct hashes are distinct cases.
  const rebuilt = [];
  for (let i = 0; i < 10; i++) rebuilt.push({ id: "r" + i,
    neededAction: "require-counter-evidence",
    claimHash: aci.caseClaimHash({ context: collapse("Retained claim " + i + " today") }),
    contentHash: null,
    context: { subject: "news", sourceTier: "reporting", corroboration: 3,
      rawSources: 4, independentSources: 1,
      counterSourceStatus: "absent-unrecorded",
      evidenceStances: ["unknown"], claimForm: ["quantified"] } });
  assert.strictEqual(aci.dedupeCases(rebuilt).cases.length, 10);
  assert.strictEqual(aci.freshHoldoutCases(strat, rebuilt, null).fresh.length, 10);
  // Leakage stays excluded by claim hash: minting claim restated,
  // context-tweaked and label-flipped is not fresh.
  const minting = Object.assign({}, strat, {
    mintedFromClaimHashes: [aci.caseClaimHash({ context: base })] });
  const leak = aci.freshHoldoutCases(minting, copies.concat(distinct), null);
  assert.strictEqual(leak.excludedMinting, copies.length);
  assert.strictEqual(leak.fresh.length, 12);
});

test("rsi-step1 persistence: corrupt bytes preserved, numbered quarantine, capture refused", () => {
  const corrupt = "{not json at all";
  const storage = memStorage([[aci.ACI_KEY, corrupt]]);
  const store = aci.createStore(storage); store.load();
  assert.strictEqual(store.corrupt.status, "corrupt");
  assert.strictEqual(store.state.quarantined, true);
  assert.strictEqual(store.state.corrupt.status, "corrupt");
  // Main bytes untouched; byte-exact copy in first numbered slot.
  assert.strictEqual(storage._map.get(aci.ACI_KEY), corrupt);
  assert.strictEqual(storage._map.get(aci.ACI_KEY + ".corrupt"), corrupt);
  // Corrupt is distinguished from empty in summary/plan.
  const sum = aci.summarise(store.state);
  assert.strictEqual(sum.investigations, 0);
  assert.strictEqual(sum.corrupt.status, "corrupt");
  assert.match(aci.plan(prod(1), store.state).reason, /corrupt/);
  assert.strictEqual(aci.plan(prod(1), store.state).action,
    "verify-source-independence");
  // Capture/persist/unquarantine/export all refuse; bytes preserved.
  assert.throws(() => store.captureInvestigation(
    { id: "x1", context: prod(1), score: 50 }), /capture refused/);
  assert.throws(() => store.captureOutcome(
    { id: "x1", outcome: true, score: 50 }), /capture refused/);
  assert.strictEqual(store.persist(), false);
  assert.throws(() => store.unquarantine(), /capture refused|preserved/);
  assert.throws(() => aci.exportState(store.state), /export refused/);
  assert.strictEqual(storage._map.get(aci.ACI_KEY), corrupt);
  // Reloading the same corrupt bytes reuses the same slot (no growth).
  const again = aci.createStore(storage); again.load();
  assert.strictEqual(again.corrupt.quarantineKey, aci.ACI_KEY + ".corrupt");
  assert.ok(!storage._map.has(aci.ACI_KEY + ".corrupt.2"));
  // Different corrupt bytes claim the next numbered slot; the first
  // quarantine copy is never overwritten.
  const corrupt2 = "{\"version\":\"aci-v1\",\"events\":\"nope\"}";
  storage._map.set(aci.ACI_KEY, corrupt2);
  const third = aci.createStore(storage); third.load();
  assert.strictEqual(third.corrupt.quarantineKey, aci.ACI_KEY + ".corrupt.2");
  assert.strictEqual(storage._map.get(aci.ACI_KEY + ".corrupt"), corrupt);
  assert.strictEqual(storage._map.get(aci.ACI_KEY + ".corrupt.2"), corrupt2);
  assert.strictEqual(storage._map.get(aci.ACI_KEY), corrupt2);
  // Empty is not corrupt.
  const empty = memStore();
  assert.strictEqual(empty.corrupt, null);
  assert.strictEqual(empty.loadReport.status, "empty");
  assert.strictEqual(aci.summarise(empty.state).corrupt, null);
});

test("rsi-step1 persistence: unknown/newer schema refused whole and quarantined", () => {
  for (const version of ["aci-v2", "aci-v99", "something-else", undefined]) {
    const raw = JSON.stringify({ version, events: [], strategies: [],
      audit: [], quarantined: false });
    const storage = memStorage([[aci.ACI_KEY, raw]]);
    const store = aci.createStore(storage); store.load();
    assert.strictEqual(store.corrupt.status, "version-refused", String(version));
    assert.strictEqual(storage._map.get(aci.ACI_KEY), raw);
    assert.strictEqual(storage._map.get(aci.ACI_KEY + ".corrupt"), raw);
    assert.throws(() => store.captureInvestigation(
      { id: "x", context: prod(1), score: 50 }), /refused/);
  }
  // Import path refuses unknown/newer schema too.
  const exported = JSON.parse(aci.exportState(memStore().state));
  exported.version = "aci-v2";
  assert.throws(() => aci.importState(JSON.stringify(exported)),
    /schema refused/);
});

test("rsi-step1 persistence: audit tamper and unaudited applied state are corrupt, not overwritten", () => {
  const storage = memStorage();
  const store = memStore(storage);
  store.captureInvestigation({ id: "a1", context: prod(1), score: 85 });
  store.captureOutcome({ id: "a1", outcome: false, score: 85 });
  const good = storage._map.get(aci.ACI_KEY);
  const tampered = JSON.parse(good);
  tampered.audit[0].detail = "a1:held";
  const raw = JSON.stringify(tampered);
  storage._map.set(aci.ACI_KEY, raw);
  const reloaded = aci.createStore(storage); reloaded.load();
  assert.strictEqual(reloaded.corrupt.reason, "audit-chain-invalid");
  assert.strictEqual(storage._map.get(aci.ACI_KEY), raw);
  assert.strictEqual(storage._map.get(aci.ACI_KEY + ".corrupt"), raw);
});

test("rsi-step1 persistence: dropped invalid records quarantined before overwrite", () => {
  const storage = memStorage();
  const store = memStore(storage);
  store.captureInvestigation({ id: "a1", context: prod(1), score: 85 });
  const parsed = JSON.parse(storage._map.get(aci.ACI_KEY));
  parsed.events.push({ kind: "outcome", id: "bad", signature: ["bogus:feature"] });
  const raw = JSON.stringify(parsed);
  storage._map.set(aci.ACI_KEY, raw);
  const reloaded = aci.createStore(storage); reloaded.load();
  assert.strictEqual(reloaded.corrupt, null);
  assert.strictEqual(reloaded.loadReport.droppedEvents, 1);
  assert.strictEqual(storage._map.get(aci.ACI_KEY + ".corrupt"), raw,
    "original bytes quarantined byte-exact before any overwrite");
  const ev = reloaded.captureInvestigation(
    { id: "a2", context: prod(2), score: 85 });
  assert.strictEqual(ev.persisted, true);
  assert.strictEqual(storage._map.get(aci.ACI_KEY + ".corrupt"), raw);
  const after = aci.createStore(storage); after.load();
  assert.strictEqual(after.state.events.length, 2);
  assert.ok(aci.verifyAudit(after.state));
});

test("rsi-step1 persistence: cross-tab captures merge, neither tab loses records", () => {
  const storage = memStorage();
  const tabA = memStore(storage);
  const tabB = memStore(storage);
  tabA.captureInvestigation({ id: "a1", context: prod(1), score: 85 });
  tabA.captureOutcome({ id: "a1", outcome: false, score: 85 });
  // Tab B still holds the empty baseline; its capture must merge
  // with tab A's records instead of clobbering them.
  const ev = tabB.captureInvestigation({ id: "b1", context: prod(2), score: 85 });
  assert.strictEqual(ev.persisted, true);
  tabB.captureOutcome({ id: "b1", outcome: true, score: 85 });
  const check = memStore(storage);
  assert.deepStrictEqual(
    check.state.events.map((e) => e.kind + ":" + e.id).sort(),
    ["investigation:a1", "investigation:b1", "outcome:a1", "outcome:b1"]);
  assert.ok(aci.verifyAudit(check.state));
  // Both tabs flip the same outcome differently: one record remains,
  // the conflict is audited, the chain still verifies.
  const tabC = memStore(storage);
  const tabD = memStore(storage);
  tabC.captureOutcome({ id: "a1", outcome: true, score: 85 });
  tabD.captureOutcome({ id: "a1", outcome: false, score: 85 });
  const check2 = memStore(storage);
  assert.strictEqual(check2.state.events
    .filter((e) => e.kind === "outcome" && e.id === "a1").length, 1);
  assert.ok(check2.state.audit.some((a) => a.action === "merge-conflict"));
  assert.ok(aci.verifyAudit(check2.state));
});

test("rsi-step1 persistence: rival corrupt bytes during persist are preserved, local state kept", () => {
  const storage = memStorage();
  const store = memStore(storage);
  store.captureInvestigation({ id: "a1", context: prod(1), score: 85 });
  storage._map.set(aci.ACI_KEY, "{rival corrupt");
  const ev = store.captureInvestigation({ id: "a2", context: prod(2), score: 85 });
  assert.strictEqual(ev.persisted, false);
  assert.strictEqual(store.lastPersist.corrupt, true);
  assert.strictEqual(storage._map.get(aci.ACI_KEY), "{rival corrupt");
  assert.strictEqual(storage._map.get(aci.ACI_KEY + ".corrupt"),
    "{rival corrupt");
  assert.ok(store.state.events.some((e) => e.id === "a2"),
    "local capture retained in memory, not silently dropped");
});

test("rsi-step1 persistence: CAS via atomic-store when loaded, fallback otherwise", () => {
  const atomic = require("../site/assets/atomic-store.js");
  const storage = memStorage();
  const store = aci.createStore(storage, null, { atomicStore: atomic });
  store.load();
  const ev = store.captureInvestigation({ id: "a1", context: prod(1), score: 85 });
  assert.strictEqual(ev.persisted, true);
  assert.strictEqual(store.lastPersist.viaCas, true);
  // Cross-tab merge also works through the CAS path.
  const other = aci.createStore(storage, null, { atomicStore: atomic });
  other.load();
  store.captureInvestigation({ id: "a2", context: prod(2), score: 85 });
  other.captureInvestigation({ id: "b1", context: prod(3), score: 85 });
  const check = memStore(storage);
  assert.deepStrictEqual(check.state.events.map((e) => e.id).sort(),
    ["a1", "a2", "b1"]);
  assert.ok(aci.verifyAudit(check.state));
  // No atomic-store (scanner page today): check-write-readback
  // fallback still persists and reports viaCas false. (Requiring
  // atomic-store above registered it globally, as the intelligence
  // page script order does; remove it to model the scanner page.)
  delete globalThis.ApexAtomicStore;
  const plain = memStore();
  plain.captureInvestigation({ id: "p1", context: prod(1), score: 85 });
  assert.strictEqual(plain.lastPersist.viaCas, false);
});

test("rsi-step1: prune count visible in summary and survives reload", () => {
  const storage = memStorage();
  const store = memStore(storage);
  for (let i = 0; i < aci.SPEC.maxEvents + 3; i++)
    store.state.events.push({ kind: "investigation", id: "bulk-" + i,
      signature: ["tier:reporting"], contextHash: null, claimHash: null,
      action: "verify-source-independence",
      baselineAction: "verify-source-independence", score: null,
      appliedStrategyIds: [], at: null });
  store.captureInvestigation({ id: "new", context: prod(1), score: 85 });
  assert.strictEqual(store.state.events.length, aci.SPEC.maxEvents);
  const sum = aci.summarise(store.state);
  assert.ok(sum.prunedEvents >= 4, JSON.stringify(sum.prunedEvents));
  assert.ok(store.state.audit.some((a) => a.action === "prune"));
  const reloaded = memStore(storage);
  assert.strictEqual(aci.summarise(reloaded.state).prunedEvents,
    sum.prunedEvents);
});
