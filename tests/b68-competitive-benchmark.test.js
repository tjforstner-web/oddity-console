"use strict";
/* B68 synthetic/counts-only fixtures: comparator names are
 * labels only — no external data fetched, nobody contacted,
 * no real system ran. No real cohort or queue claim content
 * is read here (counts only: cohort 51/60 included, 3
 * excluded, queue 60, resolved N=0, labellers unsecured). */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const b68 = require("../tools/competitive-benchmark-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/competitive-benchmark-b68.md"), "utf8");
const clone = v => JSON.parse(JSON.stringify(v));

test("B68 simulate: all scenarios, honesty pins, determinism",
  () => {
    const out = b68.simulate();
    assert.strictEqual(out.synthetic, true);
    assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
    for (const k of ["verified", "superiorityProven",
        "independenceProven", "labellersSecured", "gatePass",
        "ratingChange"])
      assert.strictEqual(out[k], false, k + " pinned false");
    assert.match(out.notice, /SYNTHETIC/);
    assert.match(out.notice, /labels only/);
    assert.match(out.rating, /3\.8\/5 frozen/);
    assert.strictEqual(out.comparatorLabelsStatus,
      "labels-only-no-external-data");
    assert.deepStrictEqual(out.comparatorLabels,
      ["hermes", "letta", "perplexity", "elicit"]);
    assert.strictEqual(out.summary.allPassed, true,
      JSON.stringify(out.scenarios.filter(s => !s.pass)));
    assert.strictEqual(out.summary.total, 54);
    assert.deepStrictEqual(b68.simulate(), out);
    assert.ok(!/BARROW/.test(JSON.stringify(out)));
  });

test("B68 hand-verified fixture arithmetic", () => {
  /* Independent hand computation, not via the tool:
   * declared 66=60+6. Margins 48-39=9, 48-41=7, 48-40=8,
   * 48-38=10; min 7. Multiplicity floor(log2 4)+1=3;
   * required 3+3=6; 7>=6 vs every comparator.
   * Scoring 54+6=60, kappa 0.6806>=0.60. */
  assert.strictEqual(60 + 6, 66);
  assert.strictEqual(48 - 39, 9);
  assert.strictEqual(48 - 41, 7);
  assert.strictEqual(48 - 40, 8);
  assert.strictEqual(48 - 38, 10);
  assert.strictEqual(Math.min(9, 7, 8, 10), 7);
  assert.strictEqual(Math.floor(Math.log2(4)) + 1, 3);
  assert.strictEqual(54 + 6, 60);
  const out = b68.evaluate(b68.buildRecord({
    claimedOutcome: "apexvoidx-ahead-synthetic" }));
  assert.strictEqual(out.outcome, "apexvoidx-ahead-synthetic");
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  assert.strictEqual(out.superiorityProven, false);
  assert.strictEqual(out.ratingChange, false);
  assert.match(out.rating, /3\.8\/5 frozen/);
  assert.deepStrictEqual(out.margins,
    { hermes: 9, letta: 7, perplexity: 8, elicit: 10 });
  assert.strictEqual(out.minMargin, 7);
  assert.strictEqual(out.requiredMargin, 6);
  assert.deepStrictEqual(out.comparatorWinners, []);
  for (const k of b68.SECTIONS)
    assert.strictEqual(out.sections[k].status,
      "PASS-SYNTHETIC", k);
  for (const label of b68.ALL_LABELS)
    assert.strictEqual(out.systems[label].status,
      "PASS-SYNTHETIC", label);
});

test("B68 real state: BLOCKED with named blockers", () => {
  const out = b68.evaluate(b68.realStateRecord());
  assert.strictEqual(out.outcome, "blocked");
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  assert.deepStrictEqual(out.failedSections, []);
  for (const k of ["manifest", "scoring", "accounting",
      "anchoring", "apexvoidx", "hermes", "letta",
      "perplexity", "elicit"])
    assert.ok(out.blockedSections.indexOf(k) >= 0, k);
  const blockers = out.blockers.join(" ");
  assert.match(blockers, /no real head-to-head/);
  assert.match(blockers, /labellers\/scorers unsecured/);
  assert.match(out.realWorldBlockers.join(" "),
    /resolved N=0/);
  assert.match(out.realWorldBlockers.join(" "), /51\/60/);
  assert.strictEqual(out.minMargin, null);
});

test("B68 comparator wins and near-misses reported honestly",
  () => {
    const happy = b68.buildRecord({});
    const run = fn => {
      const r = clone(happy);
      fn(r);
      b68.resealAll(r);
      return b68.evaluate(r);
    };
    /* Comparator ahead by 1: named winner, honest outcome. */
    let out = run(r => {
      r.systems.find(s => s.label === "perplexity")
        .correctTasks = 49;
      r.accounting.claimedMinMargin = -1;
      r.claimedOutcome = "comparator-ahead-synthetic";
    });
    assert.strictEqual(out.outcome,
      "comparator-ahead-synthetic");
    assert.deepStrictEqual(out.comparatorWinners,
      ["perplexity"]);
    assert.strictEqual(out.margins.perplexity, -1);
    assert.match(out.outcomeReading, /reported honestly/);
    /* Claiming ahead anyway is a discrepancy, not a pass. */
    out = run(r => {
      r.systems.find(s => s.label === "perplexity")
        .correctTasks = 49;
      r.accounting.claimedMinMargin = -1;
      r.claimedOutcome = "apexvoidx-ahead-synthetic";
    });
    assert.strictEqual(out.verdict, "FAIL-DISCREPANCY");
    /* Min margin 5 vs required 6: strong margins elsewhere
     * never compensate. */
    out = run(r => {
      r.systems.find(s => s.label === "letta")
        .correctTasks = 43;
      r.accounting.claimedMinMargin = 5;
      r.claimedOutcome = "no-advancement-synthetic";
    });
    assert.strictEqual(out.outcome, "no-advancement-synthetic");
    assert.strictEqual(out.minMargin, 5);
    assert.strictEqual(out.requiredMargin, 6);
    /* Tie is not advancement. */
    out = run(r => {
      r.systems.find(s => s.label === "elicit")
        .correctTasks = 48;
      r.accounting.claimedMinMargin = 0;
      r.claimedOutcome = "no-advancement-synthetic";
    });
    assert.strictEqual(out.outcome, "no-advancement-synthetic");
    /* Multiplicity: floor(log2 64)+5=11, required 14 > 7. */
    out = run(r => {
      r.accounting.candidatesTested = 64;
      r.accounting.priorAttempts = 5;
      r.accounting.attemptIndex = 6;
      r.accounting.declaredAttempts = 6;
      r.claimedOutcome = "no-advancement-synthetic";
    });
    assert.strictEqual(out.requiredMargin, 14);
    assert.strictEqual(out.outcome, "no-advancement-synthetic");
    /* Dropping a comparator blocks, never advances. */
    out = run(r => {
      r.systems = r.systems.filter(s => s.label !== "elicit");
      r.claimedOutcome = "blocked";
    });
    assert.strictEqual(out.outcome, "blocked");
    assert.match(out.blockers.join(" "),
      /comparator set incomplete/);
  });

test("B68 identical task set/rubric and blind scoring enforced",
  () => {
    const happy = b68.buildRecord({});
    const cases = [
      [r => { r.systems.find(s => s.label === "letta")
          .taskSetHash = b68.hashOf("synthetic", "other"); },
        "letta", /identical task set/],
      [r => { r.systems.find(s => s.label === "hermes")
          .rubricHash = b68.hashOf("synthetic", "other"); },
        "hermes", /identical rubric/],
      [r => { r.scoring.blinded = false; },
        "scoring", /not blinded/],
      [r => { r.scoring.scorerKind = "same-model-agent"; },
        "scoring", /not independent/],
      [r => { r.manifest.declaredTasks = 65; },
        "manifest", /selective task exclusion/],
      [r => { r.accounting.tasksDroppedAfterResults = 1; },
        "accounting", /selective task exclusion/],
    ];
    for (const [fn, section, re] of cases) {
      const r = clone(happy);
      fn(r);
      b68.resealAll(r);
      const out = b68.evaluate(r);
      const sec = out.sections[section] || out.systems[section];
      assert.ok(sec.status === "FAIL" ||
        sec.status === "BLOCKED", section);
      assert.match(sec.reasons.join(" "), re);
      assert.notStrictEqual(out.outcome,
        "apexvoidx-ahead-synthetic");
    }
  });

test("B68 synthetic/mixed/operator-coded never countable", () => {
  const happy = b68.buildRecord({});
  for (const kind of ["synthetic", "mixed", "operator-coded",
      "counts-only"]) {
    const r = clone(happy);
    r.systems.find(s => s.label === "apexvoidx")
      .evidenceKind = kind;
    b68.resealAll(r);
    const out = b68.evaluate(r);
    assert.strictEqual(out.outcome, "blocked", kind);
    assert.strictEqual(out.systems.apexvoidx.status, "BLOCKED");
    assert.match(out.systems.apexvoidx.reasons.join(" "),
      /never countable/);
  }
});

test("B68 weakened bars / vocabulary / honesty refused resealed",
  () => {
    const happy = b68.buildRecord({});
    const cases = [
      [r => { r.bars.taskMin = 47; }, /weakened bar refused/],
      [r => { r.bars.marginMin = 2; }, /weakened bar refused/],
      [r => { r.bars.kappaFloor = 0.59; },
        /weakened bar refused/],
      [r => { r.bars.scorerMin = 1; }, /weakened bar refused/],
      [r => { r.bars.missingTaskMax = 1; },
        /weakened bar refused/],
      [r => { r.bars.droppedTaskMax = 1; },
        /weakened bar refused/],
      [r => { r.systems[0].output = "x"; },
        /content-bearing field/],
      [r => { r.manifest.prompt = "x"; },
        /content-bearing field/],
      [r => { r.superiorityProven = true; }, /honesty claim/],
      [r => { r.comparatorsContacted = true; },
        /honesty claim/],
      [r => { r.claimedOutcome = "superior"; },
        /vocabulary is capped/],
      [r => { r.comparatorLabelsStatus =
          "external-data-fetched"; }, /labels only/],
      [r => { r.synthetic = false; }, /non-synthetic/],
      [r => { r.systems[1].label = "unknown-label"; },
        /unknown system label/],
    ];
    for (const [fn, re] of cases) {
      const r = clone(happy);
      fn(r);
      b68.resealAll(r);
      assert.throws(() => b68.evaluate(r), re);
    }
    const tampered = clone(happy);
    tampered.systems[0].correctTasks = 60;
    assert.throws(() => b68.evaluate(tampered),
      /systemHash mismatch/);
  });

test("B68 CLI simulate exits 0; doc states real blocked state",
  () => {
    const res = spawnSync(process.execPath,
      [path.join(__dirname, "..", "tools",
        "competitive-benchmark-dry-run.js"), "simulate"],
      { encoding: "utf8" });
    assert.strictEqual(res.status, 0, res.stderr);
    const out = JSON.parse(res.stdout);
    assert.strictEqual(out.summary.allPassed, true);
    assert.strictEqual(out.summary.total, 54);
    assert.match(doc, /51\/60/);
    assert.match(doc, /resolved\s+N=0/);
    assert.match(doc, /SYNTHETIC-ONLY/);
    assert.match(doc, /3\.8\/5 frozen/);
    assert.match(doc, /labels only/);
    assert.match(doc, /no external data/);
    assert.ok(!/BARROW/.test(doc));
  });
