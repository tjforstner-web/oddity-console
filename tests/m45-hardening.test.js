"use strict";
/* AVX-M45 hardening: learning record integrity, CE abstain headline,
   cohort/kappa readiness honesty. Rating frozen; no scoring change. */
const test = require("node:test");
const assert = require("node:assert");
const store = new Map();
let failLearnWrite = false;
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => {
    if (failLearnWrite && k === "oddity-learning-v1") throw new Error("quota");
    store.set(k, String(v));
  },
  removeItem: (k) => store.delete(k),
};
const learning = require("../site/assets/learning.js");
const ce = require("../site/assets/competitive-engine.js");
const pl = require("../site/assets/prediction-ledger.js");

function entry(id, claim) {
  return { id, claim: claim || ("claim " + id), score: 80,
    checks: [
      { key: "base:technology", label: "Base rate for technology claims", points: 52, base: true },
      { key: "source:primary", label: "Primary evidence behind the claim", points: 22 },
      { key: "corr:1", label: "1 independent corroboration(s)", points: 6 }],
    outcome: null, filedAt: "2026-12-01T00:00:00Z" };
}
function seed(entries) {
  store.clear(); failLearnWrite = false;
  learning.importState({ schemaVersion: 1, learning: null, vault: entries });
}

test("learning: mark/unmark/re-mark is invertible, no cap drift", () => {
  seed([entry("a")]);
  learning.recordOutcome("a", true);
  const w1 = learning.calibration().weights;
  assert.ok(w1["source:primary"] > 0);
  learning.recordOutcome("a", null);
  assert.strictEqual(learning.calibration().weights["source:primary"], 0);
  assert.strictEqual(learning.calibration().resolved, 0);
  learning.recordOutcome("a", true);
  assert.deepStrictEqual(learning.calibration().weights, w1);
  // Re-marking same outcome does not double the lesson.
  learning.recordOutcome("a", true);
  assert.deepStrictEqual(learning.calibration().weights, w1);
  assert.strictEqual(learning.calibration().resolved, 1);
});

test("learning: duplicate semantic copies count once", () => {
  seed([entry("a", "same claim"), entry("b", "same claim")]);
  learning.recordOutcome("a", true);
  learning.recordOutcome("b", true);
  assert.strictEqual(learning.calibration().resolved, 1);
});

test("learning: failed second write rolls back vault (atomic)", () => {
  seed([entry("a")]);
  failLearnWrite = true;
  assert.strictEqual(learning.recordOutcome("a", true), null);
  failLearnWrite = false;
  const e = learning.vault().find((x) => x.id === "a");
  assert.strictEqual(e.outcome, null);
  assert.strictEqual(learning.calibration().resolved, 0);
});

test("learning: tampered stored weights are sanitized and deduped", () => {
  seed([entry("a")]);
  store.set("oddity-learning-v1", JSON.stringify({
    weights: { "source:primary": 999, "corr:1": "x" },
    resolved: 500, brierSum: 0, events: 3 }));
  const adj = learning.adjustmentFor([
    { key: "source:primary" }, { key: "source:primary" }, { key: "corr:1" }]);
  assert.strictEqual(adj.points, 12); // clamped to cap once, never 999x2
  assert.strictEqual(adj.taught.length, 1);
  // Marking recomputes counters/weights from the vault record,
  // discarding tampered stored values.
  learning.recordOutcome("a", true);
  assert.strictEqual(learning.calibration().resolved, 1);
  assert.ok(learning.calibration().weights["source:primary"] < 12);
});

test("CE: abstaining assessment has no headline probability", () => {
  const none = ce.assess({ claim: "Something happened" });
  assert.strictEqual(none.abstain, true);
  assert.strictEqual(none.headlineProbability, null);
  assert.strictEqual(none.probabilityKind, "uncalibrated-evidence-balance");
});

test("ledger: cohort counts validated, over-target flagged", () => {
  assert.strictEqual(pl.cohortReadiness({ included: -1 }).valid, false);
  assert.strictEqual(pl.cohortReadiness({ included: 45.5 }).valid, false);
  assert.strictEqual(pl.cohortReadiness({ included: "45" }).valid, false);
  const over = pl.cohortReadiness({ included: 61, excluded: 3 });
  assert.strictEqual(over.overTarget, true);
  assert.match(over.nextStep, /OVER TARGET/);
  assert.strictEqual(pl.cohortReadiness({ included: 45, excluded: 3 }).valid, true);
});

test("ledger: kappa small-n and single-category cannot overstate", () => {
  const small = pl.labellingAgreement([["t", "t"], ["f", "f"], ["t", "t"], ["f", "f"]]);
  assert.match(small.verdict, /insufficient sample/);
  const single = pl.labellingAgreement(Array.from({ length: 30 }, () => ["t", "t"]));
  assert.strictEqual(single.kappa, null);
  assert.match(single.verdict, /undefined/);
  assert.strictEqual(pl.labellingAgreement([["t"], "x"]).valid, false);
  const good = pl.labellingAgreement([
    ...Array.from({ length: 12 }, () => ["t", "t"]),
    ...Array.from({ length: 12 }, () => ["f", "f"]),
    ["t", "f"], ["f", "t"]]);
  assert.ok(good.kappa > 0.4);
  assert.match(good.verdict, /at or above/);
});

const aci = require("../site/assets/aci.js");
test("ACI: invalid-label padding cannot manufacture verified improvement", () => {
  const m = new Map();
  const store = aci.createStore({ getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, String(v)) });
  store.load();
  const collapse = (subject) => ({ claim: "Repeated wire claim", subject,
    sourceTier: "reporting", corroboration: 3, rawSources: 4,
    independentSources: 1, counterSourceStatus: "absent-unrecorded" });
  ["health", "crypto", "news"].forEach((subj, i) => {
    store.captureInvestigation({ id: "i" + i, context: collapse(subj), score: 85 });
    store.captureOutcome({ id: "i" + i, outcome: false, score: 85,
      neededAction: "require-counter-evidence" });
  });
  const cand = aci.developStrategies(store.state).candidates
    .find((s) => s.action === "require-counter-evidence");
  const cases = [];
  for (let i = 0; i < 2; i++) cases.push({ id: "v" + i,
    context: { ...collapse("news"), claim: "Repeated wire claim valid " + i },
    neededAction: "require-counter-evidence" });
  for (let i = 0; i < 8; i++) cases.push({ id: "x" + i,
    context: { ...collapse("news"), claim: "Repeated wire claim invalid " + i },
    neededAction: "bogus-label" });
  const res = aci.testAndApply(store, cand.id, cases);
  assert.strictEqual(res.test.n, 2);
  assert.strictEqual(res.test.excludedInvalidLabelCases, 8);
  assert.strictEqual(res.test.verdict, "insufficient-held-out-cases");
  assert.notStrictEqual(res.strategy.status, "applied");
  // Quarantine blocks testing/applying and runCycle entirely.
  store.state.quarantined = true;
  assert.throws(() => aci.testAndApply(store, cand.id, cases), /quarantined/);
  assert.strictEqual(aci.runCycle(store, cases).quarantined, true);
});

test("ledger: NaN probability, duplicate proposition, deep freeze", () => {
  const passage = "Primary source states the measured value and reporting date";
  const draft = (over) => Object.assign({ id: "p1",
    proposition: "Measured value exceeds 10 by 2027-03-01",
    resolutionTest: "Official dataset value exceeds 10; tie counts false",
    sourceOfTruth: "Official dataset first release",
    deadline: "2027-03-01T00:00:00Z", timezone: "UTC", tieRule: "tie=false",
    voidRule: "void only if dataset discontinued (pre-registered)",
    subject: "science", probability: 0.7, comparatorProbability: 0.5,
    counterSearch: "Searched for contradicting primary measurements; none",
    independenceRoots: ["official-dataset"], notAlreadyResolved: true,
    duplicateCheck: "passed",
    evidence: [{ passage, source: "Official dataset",
      url: "https://example.test/data", retrievedAt: "2026-12-26T12:00:00Z",
      locator: "table 1", passageSha256: ce.passageHash(passage) }] }, over || {});
  const NOW = "2026-12-26T22:30:00Z";
  assert.strictEqual(pl.validateDraft(draft({ probability: NaN }), { now: NOW }).ok, false);
  const d = draft();
  const a = pl.lockPrediction(d, "GENESIS", { now: NOW });
  d.evidence[0].passage = "mutated after locking, must not affect record";
  assert.strictEqual(a.evidence[0].passage, passage);
  assert.ok(Object.isFrozen(a.evidence) && Object.isFrozen(a.evidence[0]));
  const b = pl.lockPrediction(draft({ id: "p2" }), a.hash, { now: NOW });
  assert.strictEqual(pl.verifyLedger([a, b]).ok, false,
    "same proposition under new id must not verify toward gates");
});
