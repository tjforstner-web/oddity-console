"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const le = require("../site/assets/learning-experiment.js");
const ce = require("../site/assets/competitive-engine.js");

/* B9: persistent pre-registration store. Mechanism only — these
   tests prove serialize/deserialize integrity, refusal of tampered
   or post-hoc-edited stores, results-once across reload, and that
   synthetic results still cannot verify after reload. They do not
   prove learning improved, and the hash is unkeyed: the documented
   rollback limit is tested as a limit, not hidden. */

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
function rows(candidate, fixed, sham, extra) {
  return heldOut(10).map((caseId, i) => Object.assign({
    caseId,
    candidateCorrect: i < candidate,
    fixedCorrect: i < fixed,
    shamCorrect: i < sham
  }, extra || {}));
}
function registeredHarness(over) {
  const h = le.createHarness({ now: clock() });
  h.registerExperiment(spec(over));
  return h;
}
function decidedHarness(over, resultKind, resultRows) {
  const h = registeredHarness(over);
  const decision = h.recordResults("exp-1",
    { dataKind: resultKind || "real", cases: resultRows || rows(9, 5, 5) });
  return { h, decision };
}
function reload(serialized, now) {
  return le.createHarness({ now: now || clock("2026-12-27T03:00:00Z"),
    serialized });
}

/* Attacker model: the hash formulas are public (unkeyed), so tests
   include editors who recompute the outer integrity hash, and even
   the registration hash, after editing. Refusal must come from the
   cross-checks, not from hoping the editor cannot hash. */
function resignStore(env) {
  delete env.integrityHash;
  env.integrityHash = ce.sha256Hex(
    le.VERSION + ":store:" + le.canonical(env));
  return JSON.stringify(env);
}
function resignRegistration(reg) {
  delete reg.registrationHash;
  reg.registrationHash = ce.sha256Hex(
    le.VERSION + ":registration:" + le.canonical(reg));
}
function tamper(serialized, mutate, resign) {
  const env = JSON.parse(serialized);
  mutate(env);
  return resign ? resignStore(env) : JSON.stringify(env);
}

test("round-trip: registered-only store reloads, then decides once", () => {
  const h = registeredHarness();
  const serialized = h.serialize();
  assert.strictEqual(typeof serialized, "string");
  assert.strictEqual(h.serialize(), serialized, "serialize is deterministic");
  const env = JSON.parse(serialized);
  assert.strictEqual(env.kind, "apexvoidx-learning-experiment-store");
  assert.strictEqual(env.version, le.VERSION);
  assert.match(env.integrityHash, /^[0-9a-f]{64}$/);
  assert.strictEqual(env.entries.length, 1);
  for (const id of ["held-0", "held-9", "train-0", "burned-0"])
    assert.ok(!serialized.includes('"' + id + '"'),
      "plaintext case id persisted: " + id);

  const h2 = reload(serialized);
  assert.strictEqual(h2.serialize(), serialized, "byte-stable round-trip");
  const view = h2.getExperiment("exp-1");
  assert.strictEqual(view.status, "registered");
  assert.strictEqual(view.registration.registrationHash,
    h.getExperiment("exp-1").registration.registrationHash);
  assert.strictEqual(le.verifyRegistration(view.registration), true);

  const d = h2.recordResults("exp-1", { dataKind: "real", cases: rows(9, 5, 5) });
  assert.strictEqual(d.decision, "retain-unverified-supplied-labels");
  assert.strictEqual(d.status, "caller-asserted-bar-met-unverified");
  assert.strictEqual(d.verifiedImprovement, false);
  const h3 = reload(h2.serialize());
  assert.strictEqual(h3.serialize(), h2.serialize());
  assert.deepStrictEqual(h3.getExperiment("exp-1").decision, d);
});

test("results-once and registration immutability survive reload", () => {
  const { h, decision } = decidedHarness();
  const h2 = reload(h.serialize());
  assert.strictEqual(h2.getExperiment("exp-1").status, "decided");
  assert.deepStrictEqual(h2.getExperiment("exp-1").decision, decision);
  assert.strictEqual(h2.getExperiment("exp-1").results.n, 10);
  // No re-roll after reload, however good the second recording is.
  assert.throws(() => h2.recordResults("exp-1",
    { dataKind: "real", cases: rows(10, 0, 0) }),
    /already has recorded results/);
  // No re-registration under a lowered bar or relabelled kind.
  assert.throws(() => h2.registerExperiment(spec({
    successBar: { metric: "correct-cases", minCases: 8,
      minMarginVsFixed: 1, minMarginVsSham: 1 } })), /already registered/);
  assert.throws(() => h2.registerExperiment(spec({ dataKind: "synthetic" })),
    /already registered/);
});

test("deserialize: empty harness only, atomic, count returned", () => {
  const { h } = decidedHarness();
  const serialized = h.serialize();
  const empty = le.createHarness({ now: clock() });
  assert.strictEqual(empty.deserialize(serialized), 1);
  assert.strictEqual(empty.getExperiment("exp-1").status, "decided");
  assert.throws(() => empty.deserialize(serialized),
    /only into an empty harness/);
  // A refused store leaves the receiving harness untouched and usable.
  const target = le.createHarness({ now: clock() });
  const bad = tamper(serialized, env => {
    env.entries[0].registration.successBar.minMarginVsFixed = 1;
  });
  assert.throws(() => target.deserialize(bad), /persisted store refused/);
  assert.strictEqual(target.listExperiments().length, 0);
  assert.strictEqual(target.deserialize(serialized), 1);
  // Tampered store at construction: no harness is handed back.
  assert.throws(() => reload(bad), /persisted store refused/);
  // A misspelled option cannot silently start an empty registry.
  assert.throws(() => le.createHarness({ serialised: serialized }),
    /unrecognised field/);
});

test("synthetic still cannot verify after reload, in every position", () => {
  // Registered synthetic, reloaded, then a perfect synthetic score.
  let h2 = reload(registeredHarness({ dataKind: "synthetic" }).serialize());
  let d = h2.recordResults("exp-1",
    { dataKind: "synthetic", cases: rows(10, 0, 0) });
  assert.strictEqual(d.decision, "reject");
  assert.strictEqual(d.status, "synthetic-bar-met-not-verified");
  assert.strictEqual(d.verifiedImprovement, false);
  assert.match(d.syntheticLabel, /SYNTHETIC RESULTS/);
  // That decision itself reloads still unverified, still spent.
  h2 = reload(h2.serialize());
  assert.strictEqual(h2.getExperiment("exp-1").decision.verifiedImprovement,
    false);
  assert.throws(() => h2.recordResults("exp-1",
    { dataKind: "synthetic", cases: rows(10, 0, 0) }),
    /already has recorded results/);

  // One synthetic case contaminating a real recording stays mixed.
  const mixedRows = rows(10, 0, 0);
  mixedRows[0].synthetic = true;
  const mixed = decidedHarness({}, "real", mixedRows);
  const mixedReloaded = reload(mixed.h.serialize());
  assert.strictEqual(
    mixedReloaded.getExperiment("exp-1").decision.status,
    "mixed-bar-met-not-verified");
  assert.strictEqual(
    mixedReloaded.getExperiment("exp-1").decision.verifiedImprovement,
    false);

  // DataKind upgrade attempted after reload invalidates, and the
  // invalidation itself persists across the next reload.
  const up = reload(registeredHarness({ dataKind: "synthetic" }).serialize());
  assert.throws(() => up.recordResults("exp-1",
    { dataKind: "real", cases: rows(10, 0, 0) }), /invalidated/);
  const upReloaded = reload(up.serialize());
  assert.strictEqual(upReloaded.getExperiment("exp-1").status, "invalidated");
  assert.match(upReloaded.getExperiment("exp-1").invalidatedReason,
    /dataKind upgrade/);
  assert.throws(() => upReloaded.recordResults("exp-1",
    { dataKind: "synthetic", cases: rows(10, 0, 0) }), /invalidated/);
});

test("leakage invalidation persists across reload", () => {
  const h = registeredHarness();
  assert.throws(() => h.recordResults("exp-1",
    { dataKind: "real", cases: rows(9, 5, 5),
      trainingCaseIds: ["held-2"] }), /invalidated/);
  const h2 = reload(h.serialize());
  assert.strictEqual(h2.getExperiment("exp-1").status, "invalidated");
  assert.match(h2.getExperiment("exp-1").invalidatedReason, /leakage/);
  assert.throws(() => h2.recordResults("exp-1",
    { dataKind: "real", cases: rows(9, 5, 5) }), /invalidated/);
  assert.throws(() => h2.registerExperiment(spec()), /already registered/);
});

test("naive tampering is refused whole (integrity hash mismatch)", () => {
  const { h } = decidedHarness();
  const serialized = h.serialize();
  const mutations = [
    ["lower the bar", env => {
      env.entries[0].registration.successBar.minMarginVsFixed = 1;
      env.entries[0].registration.effectiveBar.minMarginVsFixed = 1;
    }],
    ["rewrite the hypothesis", env => {
      env.entries[0].registration.hypothesis =
        "A hypothesis written after seeing the results";
    }],
    ["swap a sealed held-out hash", env => {
      env.entries[0].registration.heldOut.caseIdHashes[0] =
        env.entries[0].registration.training.caseIdHashes[0];
    }],
    ["backdate registration", env => {
      env.entries[0].registration.registeredAt = "2020-01-01T00:00:00.000Z";
    }],
    ["delete results and decision to re-roll", env => {
      env.entries[0].results = null;
      env.entries[0].decision = null;
    }],
    ["flip a recorded result row", env => {
      env.entries[0].results.cases[0].candidateCorrect =
        !env.entries[0].results.cases[0].candidateCorrect;
    }],
    ["flip the decision", env => {
      env.entries[0].decision.decision = "reject";
      env.entries[0].decision.verifiedImprovement = false;
    }],
    ["remove the entry", env => { env.entries = []; }],
    ["duplicate the entry", env => {
      env.entries.push(JSON.parse(JSON.stringify(env.entries[0])));
    }],
    ["smuggle a field", env => { env.entries[0].note = "trust me"; }]
  ];
  for (const [name, mutate] of mutations)
    assert.throws(() => reload(tamper(serialized, mutate)),
      /persisted store refused: integrity hash mismatch/, name);

  // Relabelling synthetic as real, and clearing an invalidation.
  const synth = decidedHarness({ dataKind: "synthetic" }, "synthetic",
    rows(10, 0, 0));
  assert.throws(() => reload(tamper(synth.h.serialize(), env => {
    env.entries[0].registration.dataKind = "real";
    env.entries[0].results.dataKind = "real";
    env.entries[0].results.effectiveDataKind = "real";
    env.entries[0].decision.dataKind = "real";
    env.entries[0].decision.status = "verified-improvement";
    env.entries[0].decision.verifiedImprovement = true;
  })), /integrity hash mismatch/);
  const invalid = registeredHarness();
  assert.throws(() => invalid.recordResults("exp-1",
    { dataKind: "real", cases: rows(9, 5, 5),
      burnedCaseIds: ["held-1"] }), /invalidated/);
  assert.throws(() => reload(tamper(invalid.serialize(), env => {
    env.entries[0].invalidated = null;
  })), /integrity hash mismatch/);
});

test("recomputing the outer hash does not save an edited store", () => {
  const { h } = decidedHarness();
  const serialized = h.serialize();
  const cases = [
    ["lowered bar breaks the registration hash", env => {
      env.entries[0].registration.successBar.minMarginVsFixed = 1;
      env.entries[0].registration.effectiveBar.minMarginVsFixed = 1;
    }, /registration hash mismatch/],
    ["flipped result row breaks the results hash", env => {
      env.entries[0].results.cases[0].candidateCorrect =
        !env.entries[0].results.cases[0].candidateCorrect;
    }, /results hash mismatch/],
    ["decision deleted, results kept", env => {
      env.entries[0].decision = null;
    }, /results without a decision/],
    ["results deleted, decision kept", env => {
      env.entries[0].results = null;
    }, /decision without results/],
    ["unknown entry field", env => { env.entries[0].extra = 1; },
      /unrecognised field/],
    ["unknown registration field", env => {
      env.entries[0].registration.extra = 1;
    }, /unrecognised field/],
    ["unknown results field", env => {
      env.entries[0].results.extra = 1;
    }, /unrecognised field/],
    ["duplicate experiment id", env => {
      env.entries.push(JSON.parse(JSON.stringify(env.entries[0])));
    }, /duplicate experiment id/],
    ["invalidated and decided at once", env => {
      env.entries[0].invalidated = "edited in afterwards";
    }, /both invalidated and decided/]
  ];
  for (const [name, mutate, pattern] of cases)
    assert.throws(() => reload(tamper(serialized, mutate, true)),
      pattern, name);

  // Synthetic decision flipped to verified, outer hash recomputed:
  // the decision is recomputed from registration + rows on load.
  const synth = decidedHarness({ dataKind: "synthetic" }, "synthetic",
    rows(10, 0, 0));
  assert.throws(() => reload(tamper(synth.h.serialize(), env => {
    env.entries[0].decision.decision = "retain";
    env.entries[0].decision.status = "verified-improvement";
    env.entries[0].decision.verifiedImprovement = true;
    env.entries[0].decision.dataKind = "real";
    env.entries[0].decision.syntheticLabel = null;
  }, true)), /decision recomputed/);
  // Relabelling only the effective kind is caught before that.
  assert.throws(() => reload(tamper(synth.h.serialize(), env => {
    env.entries[0].results.effectiveDataKind = "real";
  }, true)), /effectiveDataKind/);
});

test("recomputing registration + outer hashes still fails cross-checks", () => {
  const { h } = decidedHarness();
  const serialized = h.serialize();
  const resignBoth = mutate => tamper(serialized, env => {
    mutate(env);
    resignRegistration(env.entries[0].registration);
  }, true);

  // Bar lowered consistently in successBar and effectiveBar: the
  // stored decision still carries the original bar/rule, so the
  // recomputed decision no longer matches it.
  assert.throws(() => reload(resignBoth(env => {
    env.entries[0].registration.successBar.minMarginVsFixed = 1;
    env.entries[0].registration.successBar.minMarginVsSham = 1;
    env.entries[0].registration.effectiveBar.minMarginVsFixed = 1;
    env.entries[0].registration.effectiveBar.minMarginVsSham = 1;
  })), /persisted store refused/);

  // Effective bar lowered alone, on a registered-only store where no
  // decision exists to disagree: successBar + multiplicity recompute
  // refuses it.
  const regOnly = registeredHarness().serialize();
  assert.throws(() => reload(tamper(regOnly, env => {
    env.entries[0].registration.effectiveBar.minMarginVsFixed = 1;
    resignRegistration(env.entries[0].registration);
  }, true)), /effectiveBar does not match/);

  // Leakage edited into the sealed sets, seal and hashes recomputed.
  assert.throws(() => reload(tamper(regOnly, env => {
    const reg = env.entries[0].registration;
    reg.training.caseIdHashes = [reg.heldOut.caseIdHashes[0]];
    reg.training.count = 1;
    reg.training.seal = ce.sha256Hex(
      le.VERSION + ":seal:" + le.canonical(reg.training.caseIdHashes));
    resignRegistration(reg);
  }, true)), /leaks training\/burned/);

  // Synthetic registration relabelled real, hashes recomputed: the
  // results hash was sealed over the original registration hash.
  const synth = decidedHarness({ dataKind: "synthetic" }, "synthetic",
    rows(10, 0, 0));
  assert.throws(() => reload(tamper(synth.h.serialize(), env => {
    env.entries[0].registration.dataKind = "real";
    resignRegistration(env.entries[0].registration);
  }, true)), /results hash mismatch/);
});

test("corrupt or foreign stores are refused, never partially loaded", () => {
  const { h } = decidedHarness();
  const serialized = h.serialize();
  for (const bad of ["", "not json", "[]", "{}", "null", "42",
      serialized.slice(0, serialized.length - 20)])
    assert.throws(() => reload(bad), /persisted store refused/,
      JSON.stringify(bad).slice(0, 40));
  for (const bad of [null, 42, {}, []])
    assert.throws(() => reload(bad), /persisted store refused/);
  assert.throws(() => reload(tamper(serialized, env => {
    env.kind = "some-other-store";
  }, true)), /wrong kind\/version/);
  assert.throws(() => reload(tamper(serialized, env => {
    env.version = "learning-experiment-v999";
  }, true)), /wrong kind\/version/);
  assert.throws(() => reload(tamper(serialized, env => {
    delete env.integrityHash;
  })), /missing field 'integrityHash'/);
  assert.throws(() => reload(tamper(serialized, env => {
    env.entries = { "exp-1": env.entries[0] };
  }, true)), /entries list is out of range/);
});

test("empty and multi-experiment stores round-trip; registry stays live", () => {
  const empty = le.createHarness({ now: clock() });
  const emptyReloaded = reload(empty.serialize());
  assert.strictEqual(emptyReloaded.listExperiments().length, 0);
  assert.strictEqual(emptyReloaded.serialize(), empty.serialize());

  const h = le.createHarness({ now: clock() });
  h.registerExperiment(spec({ id: "exp-a" }));
  h.recordResults("exp-a", { dataKind: "real", cases: rows(9, 5, 5) });
  h.registerExperiment(spec({ id: "exp-b", dataKind: "synthetic" }));
  h.registerExperiment(spec({ id: "exp-c" }));
  assert.throws(() => h.recordResults("exp-c",
    { dataKind: "real", cases: rows(9, 5, 5),
      trainingCaseIds: ["held-0"] }), /invalidated/);

  const h2 = reload(h.serialize());
  assert.deepStrictEqual(
    h2.listExperiments().map(e => [e.registration.id, e.status]),
    [["exp-a", "decided"], ["exp-b", "registered"],
     ["exp-c", "invalidated"]]);
  // New registrations still work after reload and persist in turn.
  h2.registerExperiment(spec({ id: "exp-d" }));
  const h3 = reload(h2.serialize());
  assert.strictEqual(h3.listExperiments().length, 4);
  assert.strictEqual(h3.serialize(), h2.serialize());
  assert.throws(() => h3.recordResults("exp-a",
    { dataKind: "real", cases: rows(10, 0, 0) }),
    /already has recorded results/);
});

test("clock regression is still refused after reload, without consuming", () => {
  const serialized = registeredHarness().serialize();
  const times = ["2026-12-27T00:00:00Z", "2026-12-27T03:00:00Z"];
  const h2 = reload(serialized, () => times.shift());
  assert.throws(() => h2.recordResults("exp-1",
    { dataKind: "real", cases: rows(9, 5, 5) }), /clock regression/);
  const d = h2.recordResults("exp-1", { dataKind: "real", cases: rows(9, 5, 5) });
  assert.strictEqual(d.decision, "retain-unverified-supplied-labels");
});

test("documented limit: rollback to an earlier snapshot needs an anchor", () => {
  /* The integrity hash is unkeyed and this module keeps no external
     anchor, so reloading the pre-results bytes presents a
     registered experiment again. That is exactly why the header
     requires anchoring the hash somewhere auditable before results
     exist; this test pins the limit so it cannot be overclaimed.
     Results-once holds for reloads of the latest store (above). */
  const h = registeredHarness();
  const preResults = h.serialize();
  h.recordResults("exp-1", { dataKind: "real", cases: rows(5, 5, 5) });
  const rolledBack = reload(preResults);
  assert.strictEqual(rolledBack.getExperiment("exp-1").status, "registered");
});

test("mechanism only: no storage, network, AI or publication surface", () => {
  const src = fs.readFileSync(
    __dirname + "/../site/assets/learning-experiment.js", "utf8");
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|localStorage|openai|anthropic/i
    .test(src));
  assert.deepStrictEqual(Object.keys(le).sort(),
    ["VERSION", "buildRegistration", "canonical", "caseIdHash",
     "createHarness", "effectiveBar", "verifyRegistration"]);
  const h = le.createHarness({ now: clock() });
  assert.deepStrictEqual(Object.keys(h).sort(),
    ["deserialize", "getExperiment", "listExperiments",
     "recordResults", "registerExperiment", "serialize"]);
});
