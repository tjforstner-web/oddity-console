/* A18: ACI import must not reset multiplicity accounting.
   Defect: importState zeroed attempts and cleared testedOnIds /
   testedContentHashes / testedClaimHashes, so an export/import cycle
   let the same hypothesis be retested on the same consumed holdout
   at the base margin, manufacturing a verified-improvement that the
   attempts-raised margin had already refused. */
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
/* Adopt an imported state the way production does: persist it, load
   it back, owner unquarantines. */
function adoptImported(imported) {
  const m = new Map([[aci.ACI_KEY, JSON.stringify(imported)]]);
  const storage = { getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)) };
  const store = aci.createStore(storage); store.load();
  assert.strictEqual(store.state.quarantined, true);
  store.unquarantine();
  return store;
}
const collapse = (tag) => ({ claim: "Repeated wire claim " + tag,
  subject: "news", sourceTier: "reporting", corroboration: 3,
  rawSources: 4, independentSources: 1,
  counterSourceStatus: "absent-unrecorded" });
const routine = (tag) => ({ claim: "Count 42 in 2025-01-01 " + tag,
  subject: "science", sourceTier: "primary", corroboration: 2,
  rawSources: 2, independentSources: 2, flags: ["dated"] });
/* a: strategy hits/fixed misses; b: fixed hits/strategy misses;
   c: both hit. (10,6,10) beats fixed by 4 and sham by 6: verified
   at the base margin (2), refused once prior attempts raise the
   required margin past 4. (10,0,10) is a strong fresh holdout. */
function cases(a, b, c, prefix) {
  const out = [];
  for (let i = 0; i < a; i++) out.push({ id: prefix + "a" + i,
    context: collapse(prefix + "a" + i),
    neededAction: "require-counter-evidence" });
  for (let i = 0; i < b; i++) out.push({ id: prefix + "b" + i,
    context: collapse(prefix + "b" + i),
    neededAction: "verify-source-independence" });
  for (let i = 0; i < c; i++) out.push({ id: prefix + "c" + i,
    context: routine(prefix + "c" + i), neededAction: "routine" });
  return out;
}
function candidateStore(id) {
  const store = memStore();
  store.state.strategies.push({ id: id || "strategy-hyp",
    matchFeatures: ["counter:absent-unrecorded"],
    action: "require-counter-evidence", status: "candidate",
    rationale: "x", evidence: {}, test: null, helpful: 0, harmful: 0,
    neutral: 0, mintedFromIds: ["mint-0"], mintedFromContentHashes: [],
    mintedFromClaimHashes: [], testedOnIds: [], testedContentHashes: [],
    testedClaimHashes: [], attempts: 0 });
  return store;
}
const strat = (state, id) =>
  state.strategies.find((s) => s.id === (id || "strategy-hyp"));
function rehash(exportObj) {
  const body = JSON.stringify({ version: "aci-v1",
    events: exportObj.events, strategies: exportObj.strategies });
  let h = 5381;
  for (let i = 0; i < body.length; i++)
    h = ((h << 5) + h + body.charCodeAt(i)) >>> 0;
  exportObj.hash = h.toString(16).padStart(8, "0");
  return JSON.stringify(exportObj);
}

test("a18: re-import does not reset attempts/tested; consumed holdout cannot manufacture verified-improvement", () => {
  const store = candidateStore();
  for (let r = 0; r < 3; r++) {
    const res = aci.testAndApply(store, "strategy-hyp",
      cases(0, 6, 6, "bad" + r));
    assert.strictEqual(res.strategy.status, "rejected");
  }
  assert.strictEqual(strat(store.state).attempts, 3);
  const marginal = cases(10, 6, 10, "marginal");
  const refused = aci.testAndApply(store, "strategy-hyp", marginal);
  assert.strictEqual(refused.test.verdict, "not-verified");
  assert.strictEqual(refused.test.requiredMargin, 5); // 2 + 3 attempts
  assert.strictEqual(refused.test.withStrategy - refused.test.fixed, 4);
  assert.strictEqual(strat(store.state).attempts, 4);
  const before = strat(store.state);

  const imported = aci.importState(aci.exportState(store.state));
  assert.strictEqual(imported.quarantined, true);
  const imp = strat(imported);
  assert.strictEqual(imp.status, "rejected");
  assert.strictEqual(imp.attempts, 4);
  assert.deepStrictEqual(new Set(imp.testedOnIds),
    new Set(before.testedOnIds));
  assert.deepStrictEqual(new Set(imp.testedContentHashes),
    new Set(before.testedContentHashes));
  assert.deepStrictEqual(new Set(imp.testedClaimHashes),
    new Set(before.testedClaimHashes));
  assert.ok(imp.mintedFromIds.includes("mint-0"));

  const restored = adoptImported(imported);
  // Same consumed holdout: nothing is fresh, no verdict is re-earned.
  const again = aci.testAndApply(restored, "strategy-hyp", marginal);
  assert.strictEqual(again.test.verdict, "insufficient-held-out-cases");
  assert.strictEqual(again.test.excludedTestedCases, marginal.length);
  assert.strictEqual(again.strategy.status, "rejected");
  assert.strictEqual(again.strategy.attempts, 4); // deferred consumes nothing
  // Renamed/restated copies of consumed cases are still consumed.
  const renamed = marginal.map((c, i) => ({ id: "renamed-" + i,
    context: { ...c.context, claim: c.context.claim + " — Reuters" },
    neededAction: c.neededAction }));
  const renamedRes = aci.testAndApply(restored, "strategy-hyp", renamed);
  assert.strictEqual(renamedRes.test.verdict, "insufficient-held-out-cases");
  // Genuinely fresh cases of the same marginal strength still face
  // the attempts-raised margin: import did not restore the base margin.
  const freshMarginal = aci.testAndApply(restored, "strategy-hyp",
    cases(10, 6, 10, "freshmarginal"));
  assert.strictEqual(freshMarginal.test.requiredMargin, 6); // 2 + 4
  assert.strictEqual(freshMarginal.test.verdict, "not-verified");
  assert.strictEqual(freshMarginal.strategy.status, "rejected");
});

test("a18: applied strategy demotes on import but keeps accounting; same holdout cannot re-earn applied", () => {
  const store = candidateStore();
  const strong = cases(10, 0, 10, "strong");
  assert.strictEqual(
    aci.testAndApply(store, "strategy-hyp", strong).strategy.status,
    "applied");
  const imported = aci.importState(aci.exportState(store.state));
  const imp = strat(imported);
  assert.strictEqual(imp.status, "candidate"); // de-privileged
  assert.strictEqual(imp.attempts, 1);
  assert.strictEqual(imp.testedOnIds.length, strong.length);
  assert.strictEqual(imp.testedContentHashes.length, strong.length);
  const restored = adoptImported(imported);
  const again = aci.testAndApply(restored, "strategy-hyp", strong);
  assert.strictEqual(again.test.verdict, "insufficient-held-out-cases");
  assert.strictEqual(again.strategy.status, "candidate");
  // Genuinely fresh strong evidence can still re-earn applied:
  // the fix is accounting preservation, not a permanent ban.
  const fresh = aci.testAndApply(restored, "strategy-hyp",
    cases(10, 0, 10, "strongfresh"));
  assert.strictEqual(fresh.test.requiredMargin, 3); // 2 + 1 prior attempt
  assert.strictEqual(fresh.strategy.status, "applied");
});

test("a18: edited counters cannot reclaim the base margin", () => {
  const store = candidateStore();
  aci.testAndApply(store, "strategy-hyp", cases(0, 6, 6, "editbad"));
  const exported = JSON.parse(aci.exportState(store.state));
  // Edit without rehashing: integrity check refuses.
  const tampered = structuredClone(exported);
  tampered.strategies[0].attempts = 0;
  tampered.strategies[0].testedOnIds = [];
  assert.throws(() => aci.importState(JSON.stringify(tampered)),
    /hash mismatch/);
  // Edit AND rehash (unkeyed hash: indistinguishable from genuine):
  // status/tested-set floor + unaudited-provenance floor bound the
  // reclaim to attempts >= 1, never the base margin, never applied.
  const rehashed = structuredClone(exported);
  rehashed.strategies[0].attempts = 0;
  rehashed.strategies[0].testedOnIds = [];
  rehashed.strategies[0].testedContentHashes = [];
  rehashed.strategies[0].testedClaimHashes = [];
  const imp = strat(aci.importState(rehash(rehashed)));
  assert.strictEqual(imp.status, "rejected");
  assert.strictEqual(imp.attempts, 1);
  // Malformed counters/sets: valid entries survive, invalid dropped,
  // one bad entry never wipes the tested set.
  const malformed = structuredClone(exported);
  const keptId = malformed.strategies[0].testedOnIds[0];
  const keptHash = malformed.strategies[0].testedContentHashes[0];
  malformed.strategies[0].attempts = "0";
  malformed.strategies[0].testedOnIds = [keptId, 42, null, keptId];
  malformed.strategies[0].testedContentHashes = [keptHash, "nope", 7];
  malformed.strategies[0].testedClaimHashes = "wiped";
  const imp2 = strat(aci.importState(rehash(malformed)));
  assert.deepStrictEqual(imp2.testedOnIds, [keptId]);
  assert.deepStrictEqual(imp2.testedContentHashes, [keptHash]);
  assert.deepStrictEqual(imp2.testedClaimHashes, []);
  assert.strictEqual(imp2.attempts, 1); // implied by status + tested set
  // Negative/fractional attempts likewise floor, never go below 1.
  for (const bad of [-5, 1.5, null]) {
    const e = structuredClone(exported);
    e.strategies[0].attempts = bad;
    assert.ok(strat(aci.importState(rehash(e))).attempts >= 1);
  }
});

test("a18: duplicate experiment records merge on import (same id and renamed hypothesis)", () => {
  const base = { matchFeatures: ["counter:absent-unrecorded"],
    action: "require-counter-evidence", rationale: "x", evidence: {},
    test: null, helpful: 0, harmful: 0, neutral: 0,
    mintedFromIds: [], mintedFromContentHashes: [],
    mintedFromClaimHashes: [] };
  const hashA = aci.caseContentHash(cases(1, 0, 0, "dupA")[0]);
  const hashB = aci.caseContentHash(cases(1, 0, 0, "dupB")[0]);
  const exported = { kind: "apexvoidx-aci", version: "aci-v1", events: [],
    strategies: [
      { ...base, id: "strategy-hyp", status: "candidate", attempts: 2,
        testedOnIds: ["dupAa0"], testedContentHashes: [hashA],
        testedClaimHashes: [] },
      { ...base, id: "strategy-hyp", status: "rejected", attempts: 3,
        testedOnIds: ["dupBa0"], testedContentHashes: [hashB],
        testedClaimHashes: [] },
      { ...base, id: "strategy-renamed-copy", status: "candidate",
        attempts: 1, testedOnIds: ["dupCa0"], testedContentHashes: [],
        testedClaimHashes: [] }] };
  const imported = aci.importState(rehash(exported));
  assert.strictEqual(imported.strategies.length, 1);
  const merged = imported.strategies[0];
  assert.strictEqual(merged.attempts, 6); // summed, not max/reset
  assert.strictEqual(merged.status, "rejected"); // most restrictive wins
  assert.deepStrictEqual(new Set(merged.testedOnIds),
    new Set(["dupAa0", "dupBa0", "dupCa0"]));
  assert.deepStrictEqual(new Set(merged.testedContentHashes),
    new Set([hashA, hashB]));
  // A reverted copy poisons the merged hypothesis: never retestable.
  const withReverted = structuredClone(exported);
  withReverted.strategies[2].status = "reverted";
  const imp2 = aci.importState(rehash(withReverted));
  assert.strictEqual(imp2.strategies.length, 1);
  assert.strictEqual(imp2.strategies[0].status, "reverted");
  const restored = adoptImported(imp2);
  assert.throws(() => aci.testAndApply(restored,
    imp2.strategies[0].id, cases(10, 0, 10, "revive")),
    /not candidate or rejected/);
});

test("a18: duplicate hypothesis already in state folds accounting; develop cannot re-mint it fresh", () => {
  const store = candidateStore();
  const consumed = cases(0, 6, 6, "foldbad");
  aci.testAndApply(store, "strategy-hyp", consumed); // rejected, attempts 1
  // A renamed duplicate record appears alongside (e.g. hand-restored).
  store.state.strategies.push({ id: "strategy-copy",
    matchFeatures: ["counter:absent-unrecorded"],
    action: "require-counter-evidence", status: "candidate",
    rationale: "copy", evidence: {}, test: null, helpful: 0, harmful: 0,
    neutral: 0, mintedFromIds: [], mintedFromContentHashes: [],
    mintedFromClaimHashes: [], testedOnIds: [], testedContentHashes: [],
    testedClaimHashes: [], attempts: 0 });
  // The copy cannot spend the consumed holdout or restart the margin.
  const copyRes = aci.testAndApply(store, "strategy-copy", consumed);
  assert.strictEqual(copyRes.test.verdict, "insufficient-held-out-cases");
  assert.strictEqual(copyRes.test.excludedTestedCases, consumed.length);
  assert.strictEqual(copyRes.test.priorAttempts, 1);
  assert.strictEqual(copyRes.test.requiredMargin, 3);
  // Fresh marginal cases face the folded margin through the copy too,
  // and the consumed accounting propagates back to the original.
  const marginal = aci.testAndApply(store, "strategy-copy",
    cases(10, 6, 10, "foldmarginal"));
  assert.strictEqual(marginal.test.verdict, "supplied-labels-bar-met-unverified");
  assert.strictEqual(strat(store.state).attempts, 2);
  assert.ok(strat(store.state).testedOnIds.includes("foldmarginala0"));

  // developStrategies must not mint a fresh canonical copy of an
  // imported/renamed hypothesis (that would reset attempts to 0).
  const dev = candidateStore("strategy-renamed");
  for (let i = 0; i < 3; i++) {
    dev.captureInvestigation({ id: "w" + i, context: collapse("w" + i),
      score: 85 });
    dev.captureOutcome({ id: "w" + i, outcome: false, score: 85,
      neededAction: "require-counter-evidence" });
  }
  const developed = aci.developStrategies(dev.state);
  assert.ok(!developed.candidates.some((s) =>
    s.matchFeatures.includes("counter:absent-unrecorded") &&
    s.action === "require-counter-evidence"));
  assert.strictEqual(dev.state.strategies.filter((s) =>
    s.matchFeatures.includes("counter:absent-unrecorded")).length, 1);
});

test("a18: honest re-import cycles are stable (no reset, no inflation)", () => {
  const store = candidateStore();
  aci.testAndApply(store, "strategy-hyp", cases(0, 6, 6, "cyclebad"));
  let state = store.state;
  for (let cycle = 0; cycle < 3; cycle++) {
    state = aci.importState(aci.exportState(state));
    assert.strictEqual(strat(state).attempts, 1);
    assert.strictEqual(strat(state).testedOnIds.length, 12);
    assert.strictEqual(strat(state).status, "rejected");
  }
  // Never-tested candidate: unaudited-provenance floor of 1 on first
  // import, then stable across further cycles.
  const fresh = candidateStore();
  let freshState = fresh.state;
  for (let cycle = 0; cycle < 3; cycle++) {
    freshState = aci.importState(aci.exportState(freshState));
    assert.strictEqual(strat(freshState).attempts, 1);
    assert.strictEqual(strat(freshState).status, "candidate");
  }
});
