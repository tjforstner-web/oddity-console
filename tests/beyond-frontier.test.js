/* Beyond-Frontier / ODI tests — node --test tests/*.test.js (2026-12-22).
   Six demanding synthetic benchmarks with frozen baselines and
   held-out unseen variants: ground-truth rules, labels and baseline
   definitions are fixed in this file before any run; training and
   held-out inputs come from different seeds, and held-out worlds use
   renamed features / different rule instances. Numbers are logged
   for the report. Synthetic only: demonstratedOnRealRecords false.
   Also: promotion gate, evolution archive, memory chain integrity,
   and the advisory/policy-only invariant (no score, confidence or
   publication effect; input never mutated). */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const odi = require("../site/assets/beyond-frontier.js");

function genObs(rule, features, n, seed, opts = {}) {
  const rand = odi.rng(seed);
  const obs = [];
  for (let i = 0; i < n; i++) {
    const f = {};
    for (const name of features) {
      f[name] = opts.numeric && opts.numeric.includes(name)
        ? Math.floor(rand() * 10) : (rand() < 0.5 ? 0 : 1);
    }
    if (opts.fix) Object.assign(f, opts.fix);
    if (opts.rare) f[opts.rare.feature] = rand() < opts.rare.p ? 1 : 0;
    let y = rule(f);
    if (opts.noise && rand() < opts.noise) y = 1 - y;
    obs.push({ features: f, outcome: y });
  }
  return obs;
}
function accuracyOf(models, obs) {
  let ok = 0;
  for (const o of obs)
    if (odi.predict(models, o.features).prediction === o.outcome) ok++;
  return ok / obs.length;
}
const F6 = ["a", "b", "c", "d", "e", "f"];

/* T1 — unfamiliar world: infer hidden rules never seen in training
   form; held-out inputs from a different seed, one world renamed. */
test("T1 unfamiliar-world: synthesis recovers hidden rules, predicts unseen", () => {
  const worlds = [
    { name: "parity3", features: F6, rule: (f) => f.a ^ f.b ^ f.c },
    { name: "xor-and", features: F6, rule: (f) => (f.a ^ f.b) & f.c },
    { name: "and-or", features: F6, rule: (f) => (f.a | f.b) & (1 - f.c) },
    { name: "threshold-and", features: ["x", "a", "b", "c"],
      numeric: ["x"], rule: (f) => (f.x > 5 && f.a) ? 1 : 0 },
    { name: "renamed-parity", features: ["p", "q", "r", "s", "t"],
      rule: (f) => f.p ^ f.q ^ f.r ^ f.s },
  ];
  const results = [];
  worlds.forEach((w, i) => {
    const train = genObs(w.rule, w.features, 80, 1000 + i, { numeric: w.numeric });
    const heldOut = genObs(w.rule, w.features, 200, 9000 + i, { numeric: w.numeric });
    const { models, candidatesConsidered } = odi.synthesize(train, { topK: 5 });
    const acc = accuracyOf(models, heldOut);
    results.push(`${w.name}=${acc.toFixed(3)} (${models[0].description})`);
    assert.ok(candidatesConsidered > 100, "real search space");
    assert.ok(acc >= 0.95, `${w.name} held-out accuracy ${acc}`);
  });
  // Noisy variant: 5% label noise, held-out clean.
  const rule = (f) => (f.a ^ f.b) & f.c;
  const train = genObs(rule, F6, 160, 4242, { noise: 0.05 });
  const heldOut = genObs(rule, F6, 200, 777);
  const acc = accuracyOf(odi.synthesize(train).models, heldOut);
  results.push(`noisy-xor-and=${acc.toFixed(3)}`);
  assert.ok(acc >= 0.9, `noisy held-out accuracy ${acc}`);
  console.log("T1 held-out accuracies:", results.join(" "));
});

/* T2 — novel problem: invent a worthwhile question. Ground truth:
   one unexplored interacting pair whose members carry residual
   anomaly. Frozen baselines: fixed pair order and seeded random. */
test("T2 novel-problem: invented questions find the worthwhile pair", () => {
  let odiTop3 = 0, fixedTop3 = 0, randomTop3 = 0;
  const trials = 40;
  for (let t = 0; t < trials; t++) {
    const rand = odi.rng(500 + t);
    const names = ["v0", "v1", "v2", "v3", "v4", "v5", "v6", "v7"];
    const truePair = [names[Math.floor(rand() * 8)], names[Math.floor(rand() * 8)]];
    if (truePair[0] === truePair[1]) truePair[1] = names[(names.indexOf(truePair[0]) + 3) % 8];
    const variables = names.map((name) => ({
      name,
      anomaly: truePair.includes(name) ? 0.75 + rand() * 0.25 : rand() * 0.45,
      impact: 0.4 + rand() * 0.4, cost: 0.3 + rand() * 0.4,
    }));
    const allPairs = [];
    for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++)
      allPairs.push([names[i], names[j]].sort().join("|"));
    const trueKey = truePair.slice().sort().join("|");
    const explored = allPairs.filter((p) => p !== trueKey && rand() < 0.4);
    const { questions } = odi.inventQuestions({ variables, exploredPairs: explored });
    if (questions.slice(0, 3).some((q) => q.id === "q:" + trueKey)) odiTop3++;
    if (allPairs.slice(0, 3).includes(trueKey)) fixedTop3++;
    const shuffled = allPairs.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    if (shuffled.slice(0, 3).includes(trueKey)) randomTop3++;
  }
  console.log(`T2 top-3 hit rate over ${trials}: ODI ${odiTop3}/${trials}, ` +
    `fixed-order ${fixedTop3}/${trials}, random ${randomTop3}/${trials}`);
  assert.ok(odiTop3 >= trials * 0.8, `ODI top3 ${odiTop3}`);
  assert.ok(odiTop3 > fixedTop3 && odiTop3 > randomTop3);
});

/* T3 — model invention beats frozen baselines (majority class and
   best single literal, both defined here, frozen) on held-out data. */
test("T3 model-invention: synthesized model beats frozen baselines held-out", () => {
  const rule = (f) => f.a ^ f.b ^ f.c;
  const train = genObs(rule, F6, 80, 31337);
  const heldOut = genObs(rule, F6, 300, 27182);
  const majority = train.filter((o) => o.outcome).length > train.length / 2 ? 1 : 0;
  const majorityAcc = heldOut.filter((o) => o.outcome === majority).length / heldOut.length;
  let bestLiteral = null, bestLiteralTrain = -1;
  for (const name of F6) for (const neg of [0, 1]) {
    const acc = train.filter((o) => (o.features[name] ^ neg) === o.outcome).length;
    if (acc > bestLiteralTrain) { bestLiteralTrain = acc; bestLiteral = { name, neg }; }
  }
  const literalAcc = heldOut.filter((o) =>
    (o.features[bestLiteral.name] ^ bestLiteral.neg) === o.outcome).length / heldOut.length;
  const { models } = odi.synthesize(train);
  const odiAcc = accuracyOf(models, heldOut);
  console.log(`T3 held-out: ODI ${odiAcc.toFixed(3)} vs majority ` +
    `${majorityAcc.toFixed(3)} vs best-literal ${literalAcc.toFixed(3)} ` +
    `(invented: ${models[0].description})`);
  assert.ok(odiAcc >= 0.95);
  assert.ok(odiAcc > majorityAcc + 0.3 && odiAcc > literalAcc + 0.3);
});

/* T4 — blind-spot discovery: planted omissions, precision/recall vs
   a frozen counter-evidence-only baseline; held-out omission pattern. */
test("T4 blind-spot: finds planted omissions beyond the frozen baseline", () => {
  function record(id, present) {
    const r = { id, evidence: [{ url: "https://x.example", stance: "supporting" }] };
    if (present.includes("counter-evidence")) r.counterAttempted = true;
    if (present.includes("base-rate")) r.baseRate = 0.1;
    if (present.includes("source-independence")) r.independenceAssessed = true;
    if (present.includes("alternative-explanation")) r.alternatives = ["other"];
    if (present.includes("resolution-criteria")) r.resolutionCriteria = "by date D";
    if (present.includes("temporal-scope")) r.deadline = "2027-01-01";
    if (present.includes("selection-effect")) r.selectionConsidered = true;
    if (!present.includes("provenance")) r.evidence = [{ stance: "supporting" }];
    return r;
  }
  const ALL = odi.BLIND_SPOT_KEYS;
  const patterns = [
    ALL.filter((k) => !["counter-evidence", "base-rate"].includes(k)),
    ALL.filter((k) => !["alternative-explanation", "selection-effect", "provenance"].includes(k)),
    ALL.slice(), // complete record: no omissions
    [], // everything missing (held-out pattern)
    ALL.filter((k) => k !== "temporal-scope"),
  ];
  const records = patterns.map((p, i) => record("r" + i, p));
  const truth = patterns.map((p) => ALL.filter((k) => !p.includes(k)));
  const { perRecord } = odi.blindSpots(records);
  let tp = 0, fp = 0, fn = 0, baseTp = 0, baseFn = 0;
  perRecord.forEach((p, i) => {
    for (const k of p.missing) truth[i].includes(k) ? tp++ : fp++;
    for (const k of truth[i]) if (!p.missing.includes(k)) fn++;
    // Frozen baseline: only ever flags counter-evidence.
    if (truth[i].includes("counter-evidence")) baseTp++;
    baseFn += truth[i].filter((k) => k !== "counter-evidence").length;
  });
  const precision = tp / (tp + fp), recall = tp / (tp + fn);
  const baseRecall = baseTp / (baseTp + baseFn);
  console.log(`T4 omissions: ODI precision ${precision.toFixed(3)} recall ` +
    `${recall.toFixed(3)} (${tp} found) vs counter-only baseline recall ${baseRecall.toFixed(3)}`);
  assert.strictEqual(precision, 1);
  assert.strictEqual(recall, 1);
  assert.ok(recall > baseRecall);
});

/* T5 — experimental efficiency: EIG-chosen experiments identify the
   true model in fewer steps than random and fixed-order baselines. */
test("T5 experimental-efficiency: EIG beats random and fixed order", () => {
  const programs = [
    { op: "parity", names: ["a", "b", "c"] },                    // true
    { op: "and", args: [{ op: "feature", name: "a" }, { op: "feature", name: "b" }] },
    { op: "or", args: [{ op: "feature", name: "a" }, { op: "feature", name: "c" }] },
    { op: "xor", args: [{ op: "feature", name: "a" }, { op: "feature", name: "b" }] },
    { op: "feature", name: "a" },
    { op: "and", args: [{ op: "xor", args: [{ op: "feature", name: "a" },
      { op: "feature", name: "b" }] }, { op: "feature", name: "c" }] },
  ];
  const trueRule = (f) => f.a ^ f.b ^ f.c;
  function run(strategy, seed) {
    const rand = odi.rng(seed);
    let models = programs.map((p) => ({ program: p,
      description: odi.describeProgram(p), weight: 1 / programs.length }));
    const pool = [];
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++)
      for (let c = 0; c < 2; c++) for (let d = 0; d < 2; d++)
        pool.push({ input: { a, b, c, d } });
    for (let step = 1; step <= 30; step++) {
      let idx;
      if (strategy === "eig") idx = odi.chooseExperiment(models, pool).chosen.index;
      else if (strategy === "random") idx = Math.floor(rand() * pool.length);
      else idx = 0; // fixed order
      const input = pool.splice(idx, 1)[0].input;
      const y = trueRule(input);
      // Bayesian update, 0.95/0.05 likelihood (harness, frozen).
      models = models.map((m) => ({ ...m,
        weight: m.weight * (odi.evalProgram(m.program, input) === y ? 0.95 : 0.05) }));
      const total = models.reduce((s, m) => s + m.weight, 0);
      models.forEach((m) => { m.weight /= total; });
      if (models[0].weight > 0.9) return step;
      if (!pool.length) break;
    }
    return 31;
  }
  const trials = 30;
  const mean = (s) => Array.from({ length: trials }, (_, i) => run(s, 800 + i))
    .reduce((a, b) => a + b, 0) / trials;
  const eig = mean("eig"), random = mean("random"), fixed = mean("fixed");
  console.log(`T5 mean experiments to identify true model over ${trials}: ` +
    `EIG ${eig.toFixed(2)} vs random ${random.toFixed(2)} vs fixed ${fixed.toFixed(2)}`);
  assert.ok(eig < random, `EIG ${eig} vs random ${random}`);
  assert.ok(eig < fixed, `EIG ${eig} vs fixed ${fixed}`);
});

/* T6 — compounding generalization: a rule shape learned on task 1
   (stored in shared memory) transfers to unseen renamed tasks where
   small ambiguous samples would otherwise pick a simpler wrong model.
   Frozen baseline: same synthesis with no memory. */
test("T6 compounding: memory shape prior transfers to unseen tasks", () => {
  const memory = odi.createMemory(null);
  const rule1 = (f) => (f.a ^ f.b) & f.c;
  odi.synthesize(genObs(rule1, F6, 80, 111), { memory });
  assert.ok(memory.query("world-model").length >= 1);
  let withMem = 0, without = 0;
  const tasks = [
    { features: ["p", "q", "r", "s"], rule: (f) => (f.p ^ f.q) & f.r, rare: { feature: "q", p: 0.15 } },
    { features: ["m", "n", "o", "u"], rule: (f) => (f.m ^ f.n) & f.o, rare: { feature: "n", p: 0.15 } },
    { features: ["w", "x", "y", "z"], rule: (f) => (f.w ^ f.x) & f.y, rare: { feature: "x", p: 0.15 } },
    { features: ["g", "h", "i", "j"], rule: (f) => (f.g ^ f.h) & f.i, rare: { feature: "h", p: 0.15 } },
  ];
  tasks.forEach((t, i) => {
    // Ambiguous training slice: second XOR input rarely varies, so a
    // simpler conjunction nearly fits training but fails unseen; the
    // remembered shape prior is what tips synthesis to the true form.
    const train = genObs(t.rule, t.features, 60, 2000 + i, { rare: t.rare });
    const heldOut = genObs(t.rule, t.features, 200, 6000 + i);
    withMem += accuracyOf(odi.synthesize(train, { memory }).models, heldOut);
    without += accuracyOf(odi.synthesize(train).models, heldOut);
  });
  withMem /= tasks.length; without /= tasks.length;
  console.log(`T6 unseen-task held-out accuracy: with memory ${withMem.toFixed(3)} ` +
    `vs no-memory baseline ${without.toFixed(3)}`);
  assert.ok(withMem >= 0.9, `with memory ${withMem}`);
  assert.ok(withMem > without + 0.05, `compounding gap ${withMem - without}`);
});

test("odi: revise rejects refuted models, retains competitors", () => {
  const train = genObs((f) => (f.a ^ f.b) & f.c, F6, 80, 99);
  const { models } = odi.synthesize(train, { topK: 5 });
  const flipped = genObs((f) => 1 - ((f.a ^ f.b) & f.c), F6, 40, 100);
  const revised = odi.revise(models, flipped);
  assert.ok(revised.rejected >= 1, "refuted model rejected in the open");
  assert.strictEqual(revised.scoreEffect, "none");
  const sim = odi.simulate(models, [{ a: 1, b: 0, c: 1 }, { a: 0, b: 0, c: 1 }]);
  assert.strictEqual(sim[0].prediction, 1);
  assert.strictEqual(sim[1].prediction, 0);
});

test("odi: evolution improves on frozen baseline; archive retained", () => {
  // Fitness landscape (frozen): reward infoGain/falsification emphasis,
  // penalise cost emphasis — an investigative-policy preference.
  const evaluate = (g) => -(Math.pow(g.infoGain - 2.2, 2) +
    Math.pow(g.falsification - 1.8, 2) + Math.pow(g.cost - 0.4, 2) +
    Math.pow(g.impact - 1.0, 2));
  const { best, archive, baselineFitness } =
    odi.evolve({ seed: 7, populationSize: 12, generations: 10, evaluate });
  console.log(`evolution: best fitness ${best.fitness.toFixed(3)} vs frozen ` +
    `baseline genome ${baselineFitness.toFixed(3)}, archive ${archive.length}`);
  assert.ok(best.fitness > baselineFitness);
  assert.strictEqual(archive.length, 120);
  // Deterministic: same seed, same result.
  const again = odi.evolve({ seed: 7, populationSize: 12, generations: 10, evaluate });
  assert.strictEqual(again.best.fitness, best.fitness);
});

test("odi: promotion gate — no held-out evidence, no promotion", () => {
  const skill = { id: "skill:x", name: "a -> b", status: "candidate",
    mintedFromIds: ["m1", "m2"] };
  assert.strictEqual(odi.promote(skill, null).status, "candidate");
  assert.strictEqual(odi.promote(skill,
    { heldOut: false, n: 50, beatsBaseline: true, caseIds: ["h1"] }).status,
    "candidate");
  assert.strictEqual(odi.promote(skill,
    { heldOut: true, n: 4, beatsBaseline: true, caseIds: ["h1"] }).status,
    "candidate");
  assert.strictEqual(odi.promote(skill,
    { heldOut: true, n: 20, beatsBaseline: false, caseIds: ["h1"] }).status,
    "candidate");
  const overlap = odi.promote(skill,
    { heldOut: true, n: 20, beatsBaseline: true, caseIds: ["m1", "h2"] });
  assert.strictEqual(overlap.status, "candidate");
  assert.ok(overlap.promotion.reasons.join(" ").includes("overlap"));
  // Asserted n contradicting recorded ids does not promote (verifier
  // probe 2026-12-22: n=999 with one case id previously promoted).
  const H8 = ["h1", "h2", "h3", "h4", "h5", "h6", "h7", "h8"];
  assert.strictEqual(odi.promote(skill,
    { heldOut: true, n: 999, beatsBaseline: true, heldOutScore: 0.9,
      baselineScore: 0.5, caseIds: ["h1"] }).status, "candidate");
  assert.strictEqual(odi.promote(skill,
    { heldOut: true, n: 8, beatsBaseline: true, heldOutScore: 0.9,
      baselineScore: 0.5, caseIds: Array(8).fill("h1") }).status, "candidate",
    "duplicate case ids do not count toward n");
  assert.strictEqual(odi.promote(skill,
    { heldOut: true, n: 8, beatsBaseline: true, caseIds: H8 }).status,
    "candidate", "scores must be recorded, not just asserted");
  assert.strictEqual(odi.promote(skill,
    { heldOut: true, n: 8, beatsBaseline: true, heldOutScore: 0.4,
      baselineScore: 0.5, caseIds: H8 }).status, "candidate",
    "recorded held-out score must beat recorded baseline score");
  assert.strictEqual(odi.promote(
    { id: "skill:y", status: "candidate" },
    { heldOut: true, n: 8, beatsBaseline: true, heldOutScore: 0.9,
      baselineScore: 0.5, caseIds: H8 }).status, "candidate",
    "no minting ids recorded: disjointness unprovable, no promotion");
  const ok = odi.promote(skill,
    { heldOut: true, n: 8, beatsBaseline: true, heldOutScore: 0.9,
      baselineScore: 0.5, caseIds: H8 });
  assert.strictEqual(ok.status, "promoted");
  // Skills mined from traces start as candidates, always; minting trace
  // ids are recorded so disjointness can be proven at promotion time.
  const traces = Array.from({ length: 3 }, (_, i) =>
    ({ id: "t" + i, actions: ["seek-counter", "check-independence", "grade"],
      success: true }));
  const { skills } = odi.expandSkills(traces);
  assert.ok(skills.length >= 1 && skills.every((s) => s.status === "candidate"));
  assert.deepStrictEqual(skills[0].mintedFromIds, ["t0", "t1", "t2"]);
  assert.strictEqual(odi.promote(skills[0],
    { heldOut: true, n: 8, beatsBaseline: true, heldOutScore: 0.9,
      baselineScore: 0.5, caseIds: H8 }).status, "promoted");
});

test("odi: memory chain verifies; tampered import refused fail-closed", () => {
  const mem = odi.createMemory(null);
  mem.append("world-model", { shape: "and(xor(feature,feature),feature)" });
  mem.append("invented-questions", { top: ["q:a|b"] });
  assert.deepStrictEqual(mem.verify(), { ok: true, count: 2 });
  const exported = mem.exportState();
  const mem2 = odi.createMemory(null);
  assert.strictEqual(mem2.importState(exported).imported, 2);
  const tampered = exported.replace("q:a|b", "q:evil");
  assert.throws(() => mem2.importState(tampered), /chain broken/);
  assert.strictEqual(mem2.query().length, 2, "nothing adopted on failure");
});

test("odi: advise is read-only advisory; policy-only invariant holds", () => {
  const records = [
    { id: "r1", subject: "crypto", score: 85, outcome: null,
      evidence: [{ url: "https://x.example", stance: "supporting" }] },
    { id: "r2", subject: "science", score: 40, outcome: true,
      counterAttempted: true, baseRate: 0.2,
      evidence: [{ url: "https://y.example", stance: "contradicting" }] },
  ];
  const snapshot = JSON.stringify(records);
  const out = odi.advise({ records, aciSummary: {}, hodeDiscovery: {} });
  assert.strictEqual(JSON.stringify(records), snapshot, "input not mutated");
  assert.strictEqual(out.scoreEffect, "none");
  assert.strictEqual(out.confidenceEffect, "none");
  assert.strictEqual(out.publicationEffect, "none");
  assert.strictEqual(out.demonstratedOnRealRecords, false);
  assert.ok(out.questions.length > 0);
  assert.ok(out.blindSpots.some((b) => b.missingIn > 0));
  assert.strictEqual(odi.SPEC.demonstratedOnRealRecords, false);
  const hyps = odi.expandHypotheses({ cause: "X", effect: "Y" });
  assert.ok(hyps.length >= 8 &&
    hyps.every((h) => h.falsificationTest.wouldRefuteIf));
});
