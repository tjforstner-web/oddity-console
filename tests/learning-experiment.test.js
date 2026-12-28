"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const le = require("../site/assets/learning-experiment.js");

/* Deterministic clock: each call advances one minute from a fixed
   base, so registration strictly precedes results recording. */
function clock(startIso) {
  let t = Date.parse(startIso || "2026-12-27T01:00:00Z");
  return () => { const v = new Date(t).toISOString(); t += 60000; return v; };
}
function heldOut(n) {
  return Array.from({ length: n }, (_, i) => "held-" + i);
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
    heldOutCaseIds: heldOut(10),
    trainingCaseIds: ["train-0", "train-1"],
    burnedCaseIds: ["burned-0"],
    successBar: { metric: "correct-cases", minCases: 8,
      minMarginVsFixed: 2, minMarginVsSham: 2 },
    multiplicity: { note: "single candidate, first attempt on this holdout",
      candidatesTested: 1, priorAttempts: 0 },
    dataKind: "real"
  }, over || {});
}
/* Rows for the 10 held-out cases with the given hit counts, arranged
   so candidate hits are a superset pattern only by count (the harness
   decides on counts, exactly as pre-registered). */
function rows(candidate, fixed, sham, extra) {
  return heldOut(10).map((caseId, i) => Object.assign({
    caseId,
    candidateCorrect: i < candidate,
    fixedCorrect: i < fixed,
    shamCorrect: i < sham
  }, extra || {}));
}

test("register before results: sealed record, hash verifies, ids not retained", () => {
  const h = le.createHarness({ now: clock() });
  const reg = h.registerExperiment(spec());
  assert.strictEqual(reg.status, "registered");
  assert.strictEqual(reg.heldOut.count, 10);
  assert.strictEqual(reg.heldOut.caseIdHashes.length, 10);
  assert.match(reg.heldOut.seal, /^[0-9a-f]{64}$/);
  assert.match(reg.registrationHash, /^[0-9a-f]{64}$/);
  assert.strictEqual(le.verifyRegistration(reg), true);
  const text = JSON.stringify(reg);
  for (const id of ["held-0", "held-9", "train-0", "burned-0"])
    assert.ok(!text.includes('"' + id + '"'), "plaintext case id sealed: " + id);
  assert.strictEqual(reg.effectiveBar.minMarginVsFixed, 2);
  assert.strictEqual(reg.effectiveBar.minMarginVsSham, 2);
  assert.strictEqual(reg.effectiveBar.multiplicityAdjustmentCases, 0);
  // Tampering with the bar breaks the registration hash.
  const tampered = JSON.parse(JSON.stringify(reg));
  tampered.successBar.minMarginVsFixed = 1;
  tampered.effectiveBar.minMarginVsFixed = 1;
  assert.strictEqual(le.verifyRegistration(tampered), false);
  assert.strictEqual(h.getExperiment("exp-1").status, "registered");
  assert.strictEqual(h.getExperiment("nope"), null);
});

test("results only for a registered experiment, recorded exactly once", () => {
  const h = le.createHarness({ now: clock() });
  assert.throws(() => h.recordResults("exp-1",
    { dataKind: "real", cases: rows(9, 5, 5) }), /never registered/);
  h.registerExperiment(spec());
  const d = h.recordResults("exp-1", { dataKind: "real", cases: rows(9, 5, 5) });
  // Hand-typed rows + caller-asserted dataKind "real" meet the bar on
  // supplied labels only: never verified improvement (C path 1).
  assert.strictEqual(d.decision, "retain-unverified-supplied-labels");
  assert.strictEqual(d.status, "caller-asserted-bar-met-unverified");
  assert.strictEqual(d.verifiedImprovement, false);
  assert.strictEqual(d.evidenceClass, "caller-asserted");
  assert.strictEqual(d.provenance, "unverified");
  assert.match(d.evidenceLabel, /CALLER-ASSERTED RESULTS/);
  assert.strictEqual(d.barMet, true);
  assert.strictEqual(d.syntheticLabel, null);
  assert.strictEqual(d.n, 10);
  assert.strictEqual(d.marginVsFixed, 4);
  assert.strictEqual(d.marginVsSham, 4);
  assert.throws(() => h.recordResults("exp-1",
    { dataKind: "real", cases: rows(10, 0, 0) }), /already has recorded results/);
  assert.strictEqual(h.getExperiment("exp-1").status, "decided");
  assert.strictEqual(h.getExperiment("exp-1").decision.decision,
    "retain-unverified-supplied-labels");
});

test("no post-hoc bar change: re-register, smuggled fields, mutation all fail", () => {
  const h = le.createHarness({ now: clock() });
  const reg = h.registerExperiment(spec());
  // Returned record is frozen; mutating it cannot reach the registry.
  assert.ok(Object.isFrozen(reg) && Object.isFrozen(reg.successBar));
  assert.throws(() => { reg.successBar.minMarginVsFixed = 0; }, TypeError);
  // Same id under a lowered bar / swapped holdout / relabelled kind.
  const lowered = spec({ successBar: { metric: "correct-cases", minCases: 8,
    minMarginVsFixed: 1, minMarginVsSham: 1 } });
  assert.throws(() => h.registerExperiment(lowered), /already registered/);
  assert.throws(() => h.registerExperiment(spec({ dataKind: "synthetic" })),
    /already registered/);
  // Results carrying their own bar/hypothesis are refused, not honoured,
  // and the refusal does not consume the experiment.
  assert.throws(() => h.recordResults("exp-1",
    { dataKind: "real", cases: rows(6, 5, 5),
      successBar: { minMarginVsFixed: 1 } }), /unrecognised field/);
  // Margin 1 vs both comparators is below the pre-registered bar of 2.
  const d = h.recordResults("exp-1", { dataKind: "real", cases: rows(6, 5, 5) });
  assert.strictEqual(d.decision, "reject");
  assert.strictEqual(d.status, "not-verified");
  assert.strictEqual(d.verifiedImprovement, false);
  assert.ok(d.reasons.some(r => /margin vs fixed/.test(r)));
  assert.ok(d.reasons.some(r => /margin vs sham/.test(r)));
});

test("retain-unverified requires beating fixed AND sham; exactly at the bar passes", () => {
  const cases = [
    // [candidate, fixed, sham, expected decision]
    [7, 5, 5, "retain-unverified-supplied-labels"], // exactly +2 / +2
    [9, 5, 8, "reject"],   // beats fixed, not sham
    [9, 8, 5, "reject"],   // beats sham, not fixed
    [10, 10, 0, "reject"], // ties fixed: zero margin never retains
    [5, 5, 5, "reject"]
  ];
  cases.forEach(([c, f, s, want], i) => {
    const h = le.createHarness({ now: clock() });
    h.registerExperiment(spec({ id: "exp-" + i }));
    const d = h.recordResults("exp-" + i,
      { dataKind: "real", cases: rows(c, f, s) });
    assert.strictEqual(d.decision, want, JSON.stringify(d));
    // Supplied labels never verify, even when the bar is met.
    assert.strictEqual(d.verifiedImprovement, false);
    assert.notStrictEqual(d.status, "verified-improvement");
  });
});

test("leakage refusal at registration; failed registration does not consume id", () => {
  const h = le.createHarness({ now: clock() });
  assert.throws(() => h.registerExperiment(spec({
    trainingCaseIds: ["train-0", "held-3"] })), /leakage refused/);
  assert.throws(() => h.registerExperiment(spec({
    burnedCaseIds: ["held-0"] })), /leakage refused/);
  assert.strictEqual(h.getExperiment("exp-1"), null);
  // Corrected spec registers cleanly under the same id.
  h.registerExperiment(spec());
  assert.strictEqual(h.getExperiment("exp-1").status, "registered");
});

test("leakage declared at results time invalidates permanently", () => {
  const h = le.createHarness({ now: clock() });
  h.registerExperiment(spec());
  assert.throws(() => h.recordResults("exp-1",
    { dataKind: "real", cases: rows(9, 5, 5),
      trainingCaseIds: ["held-2"] }), /invalidated/);
  const view = h.getExperiment("exp-1");
  assert.strictEqual(view.status, "invalidated");
  assert.match(view.invalidatedReason, /leakage/);
  // Cannot quietly re-present clean results under the same registration.
  assert.throws(() => h.recordResults("exp-1",
    { dataKind: "real", cases: rows(9, 5, 5) }), /invalidated/);
});

test("exact sealed coverage: partial, extra, duplicate, non-boolean refused", () => {
  const h = le.createHarness({ now: clock() });
  h.registerExperiment(spec());
  assert.throws(() => h.recordResults("exp-1",
    { dataKind: "real", cases: rows(9, 5, 5).slice(0, 9) }),
    /partial results/);
  const extra = rows(9, 5, 5);
  extra.push({ caseId: "held-99", candidateCorrect: true,
    fixedCorrect: false, shamCorrect: false });
  assert.throws(() => h.recordResults("exp-1",
    { dataKind: "real", cases: extra }), /not in the sealed held-out set/);
  const substituted = rows(9, 5, 5);
  substituted[9] = { caseId: "train-0", candidateCorrect: true,
    fixedCorrect: false, shamCorrect: false };
  assert.throws(() => h.recordResults("exp-1",
    { dataKind: "real", cases: substituted }), /not in the sealed held-out set/);
  const dup = rows(9, 5, 5); dup[9] = Object.assign({}, dup[0]);
  assert.throws(() => h.recordResults("exp-1",
    { dataKind: "real", cases: dup }), /duplicate result/);
  const truthy = rows(9, 5, 5); truthy[0].candidateCorrect = 1;
  assert.throws(() => h.recordResults("exp-1",
    { dataKind: "real", cases: truthy }), /must be boolean/);
  // None of the refusals consumed the experiment.
  assert.strictEqual(h.getExperiment("exp-1").status, "registered");
  const d = h.recordResults("exp-1", { dataKind: "real", cases: rows(9, 5, 5) });
  assert.strictEqual(d.decision, "retain-unverified-supplied-labels");
  assert.strictEqual(d.verifiedImprovement, false);
});

test("synthetic results are labelled and can never verify, however large", () => {
  // Registered synthetic, perfect score.
  let h = le.createHarness({ now: clock() });
  h.registerExperiment(spec({ dataKind: "synthetic" }));
  let d = h.recordResults("exp-1", { dataKind: "synthetic", cases: rows(10, 0, 0) });
  assert.strictEqual(d.decision, "reject");
  assert.strictEqual(d.status, "synthetic-bar-met-not-verified");
  assert.strictEqual(d.verifiedImprovement, false);
  assert.strictEqual(d.barMet, true);
  assert.match(d.syntheticLabel, /SYNTHETIC RESULTS/);

  // Registered real, results honestly downgraded to synthetic.
  h = le.createHarness({ now: clock() });
  h.registerExperiment(spec());
  d = h.recordResults("exp-1", { dataKind: "synthetic", cases: rows(10, 0, 0) });
  assert.strictEqual(d.dataKind, "synthetic");
  assert.strictEqual(d.verifiedImprovement, false);
  assert.strictEqual(d.decision, "reject");

  // One synthetic case contaminates an otherwise real recording.
  h = le.createHarness({ now: clock() });
  h.registerExperiment(spec());
  const mixedRows = rows(10, 0, 0);
  mixedRows[0].synthetic = true;
  d = h.recordResults("exp-1", { dataKind: "real", cases: mixedRows });
  assert.strictEqual(d.dataKind, "mixed");
  assert.strictEqual(d.status, "mixed-bar-met-not-verified");
  assert.strictEqual(d.verifiedImprovement, false);
  assert.match(d.syntheticLabel, /MIXED RESULTS/);

  // Registered mixed stays mixed even if results claim per-case real.
  h = le.createHarness({ now: clock() });
  h.registerExperiment(spec({ dataKind: "mixed" }));
  d = h.recordResults("exp-1", { dataKind: "mixed", cases: rows(10, 0, 0) });
  assert.strictEqual(d.dataKind, "mixed");
  assert.strictEqual(d.verifiedImprovement, false);
});

test("dataKind upgrade attempt invalidates; downgrade is labelled, not hidden", () => {
  const h = le.createHarness({ now: clock() });
  h.registerExperiment(spec({ dataKind: "synthetic" }));
  assert.throws(() => h.recordResults("exp-1",
    { dataKind: "real", cases: rows(10, 0, 0) }), /invalidated/);
  assert.strictEqual(h.getExperiment("exp-1").status, "invalidated");
});

test("multiplicity raises the effective margin and is frozen at registration", () => {
  // 4 candidates (log2 = 2) + 1 prior attempt => +3 on each margin.
  const bar = le.effectiveBar(
    { metric: "correct-cases", minCases: 8, minMarginVsFixed: 2, minMarginVsSham: 2 },
    { candidatesTested: 4, priorAttempts: 1 });
  assert.strictEqual(bar.multiplicityAdjustmentCases, 3);
  assert.strictEqual(bar.minMarginVsFixed, 5);
  assert.strictEqual(bar.minMarginVsSham, 5);

  const h = le.createHarness({ now: clock() });
  const reg = h.registerExperiment(spec({
    multiplicity: { note: "four candidates screened, one prior attempt",
      candidatesTested: 4, priorAttempts: 1 } }));
  assert.strictEqual(reg.effectiveBar.minMarginVsFixed, 5);
  // +4/+4 would pass the raw bar but not the multiplicity-adjusted bar.
  const d = h.recordResults("exp-1", { dataKind: "real", cases: rows(9, 5, 5) });
  assert.strictEqual(d.decision, "reject");
  assert.strictEqual(d.barMet, false);
  assert.ok(d.reasons.some(r => /below required 5/.test(r)));
});

test("registration validation: comparators, bar, declarations are mandatory", () => {
  const h = le.createHarness({ now: clock() });
  const bad = [
    [{ hypothesis: "short" }, /hypothesis/],
    [{ candidateId: "fixed-policy-v1" }, /differ from the frozen baseline/],
    [{ comparators: { fixed: spec().comparators.fixed } }, /sham/],
    [{ comparators: { fixed: spec().comparators.fixed,
        sham: { id: "fixed-policy-v1", description: "same as fixed arm",
          method: "derangement of some kind" } } }, /sham comparator must be distinct/],
    [{ comparators: { fixed: spec().comparators.fixed,
        sham: { id: "sham-x", description: "no method declared here" } } },
      /sham comparator method/],
    [{ successBar: { metric: "brier", minCases: 8,
        minMarginVsFixed: 2, minMarginVsSham: 2 } }, /correct-cases/],
    [{ successBar: { metric: "correct-cases", minCases: 8,
        minMarginVsFixed: 0, minMarginVsSham: 2 } }, /minMarginVsFixed/],
    [{ successBar: { metric: "correct-cases", minCases: 11,
        minMarginVsFixed: 2, minMarginVsSham: 2 } }, /unreachable/],
    [{ multiplicity: { note: "x", candidatesTested: 1, priorAttempts: 0 } },
      /multiplicity note/],
    [{ multiplicity: { note: "counts declared here", candidatesTested: 0,
        priorAttempts: 0 } }, /candidatesTested/],
    [{ dataKind: undefined }, /dataKind/],
    [{ heldOutCaseIds: [] }, /heldOutCaseIds/],
    [{ heldOutCaseIds: ["held-0", "held-0"] }, /duplicate case id/],
    [{ trainingCaseIds: undefined }, /trainingCaseIds/],
    [{ burnedCaseIds: undefined }, /burnedCaseIds/],
    [{ results: [] }, /unrecognised field/],
    [{ registeredAt: "2020-01-01T00:00:00Z" }, /unrecognised field/]
  ];
  bad.forEach(([over, pattern], i) => {
    assert.throws(() => h.registerExperiment(spec(
      Object.assign({ id: "bad-" + i }, over))), pattern, JSON.stringify(over));
  });
  assert.strictEqual(h.listExperiments().length, 0);
});

test("clock regression: results cannot predate registration", () => {
  const times = ["2026-12-27T02:00:00Z", "2026-12-27T01:00:00Z"];
  const h = le.createHarness({ now: () => times.shift() });
  h.registerExperiment(spec());
  assert.throws(() => h.recordResults("exp-1",
    { dataKind: "real", cases: rows(9, 5, 5) }), /clock regression/);
});

test("independent harnesses do not share registrations", () => {
  const a = le.createHarness({ now: clock() });
  const b = le.createHarness({ now: clock() });
  a.registerExperiment(spec());
  assert.throws(() => b.recordResults("exp-1",
    { dataKind: "real", cases: rows(9, 5, 5) }), /never registered/);
  assert.strictEqual(b.listExperiments().length, 0);
  assert.strictEqual(a.listExperiments().length, 1);
});

test("mechanism only: no storage, network, AI or publication surface", () => {
  const src = fs.readFileSync(
    __dirname + "/../site/assets/learning-experiment.js", "utf8");
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|localStorage|openai|anthropic/i.test(src));
  assert.deepStrictEqual(Object.keys(le).sort(),
    ["VERSION", "buildRegistration", "canonical", "caseIdHash",
     "createHarness", "effectiveBar", "verifyRegistration"]);
});
