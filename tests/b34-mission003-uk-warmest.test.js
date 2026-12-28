"use strict";
/* B34: Mission003 / UK-warmest-2026 seed-scoring completeness.
 * Synthetic records only, shaped like the B31 rows (ids/dates/flag);
 * real ledger records stay workspace-only and are never read here. */
const test = require("node:test"), assert = require("node:assert");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { spawnSync } = require("node:child_process");
const { guardScoring, eligibilityOf } =
  require("../tools/seed-scoring-guard.js");

const NOW = "2026-12-28T12:00:00Z";
const SECRET = "SECRET-CLAIM-TEXT-b34";
const opts = { now: NOW };
function mission003(over) {
  return Object.assign({
    id: "Mission003", claim: SECRET + " mission proposition",
    brierEligible: true, gradedAt: "2026-12-17T01:18:00Z",
    dueAt: "2028-02-29T23:59:59Z", status: "pending", outcome: null,
  }, over || {});
}
function ukWarmest(over) {
  return Object.assign({
    id: "UK-warmest-2026", claim: SECRET + " uk proposition",
    brierEligible: false, gradedAt: "2026-12-17T17:24:00Z",
    dueAt: "2027-01-31T23:59:59Z", status: "pending", outcome: null,
  }, over || {});
}
function seed(id, dueAt) {
  return { id, claim: SECRET + " seed", brierEligible: true,
    gradedAt: "2026-12-17T17:48:07Z", dueAt,
    status: "pending", outcome: null };
}
function completeLedger(id) {
  /* Prediction-ledger schema shape: complete locked fields, no
   * brierEligible flag. */
  return { id, proposition: SECRET + " ledger proposition",
    comparatorProbability: 0.5,
    tieRule: "tie=false at exactly the threshold value",
    voidRule: "void only if the source is discontinued (pre-registered)",
    deadline: "2027-06-30T23:59:59Z", status: "locked" };
}
function decision(id, over) {
  return Object.assign({
    id, option: "exclude", decidedBy: "owner",
    decidedAt: "2026-12-28T00:00:00Z",
    disclosure: "Prospective owner decision recorded 2026-12-28; " +
      "not part of the original Dec 17 lock",
  }, over || {});
}

test("Mission003 eligible but missing fields: refused-undecided, 2028 deadline shown", () => {
  const r = guardScoring([mission003()], null, opts);
  assert.strictEqual(r.ok, false);
  assert.deepStrictEqual(r.counts,
    { records: 1, scorable: 0, excluded: 0, ineligible: 0, refused: 1 });
  assert.strictEqual(r.records[0].eligibility, "eligible");
  assert.strictEqual(r.records[0].category, "refused");
  assert.strictEqual(r.records[0].deadline, "2028-02-29T23:59:59Z");
  assert.deepStrictEqual(r.refused[0].missing,
    ["comparatorProbability", "tieRule", "voidRule"]);
  assert.strictEqual(r.gateAccounting.eligible, 1);
  assert.strictEqual(r.gateAccounting.gateCountableNow, 0);
  assert.strictEqual(r.gateAccounting.gateCountableMaxAfterOwnerDecision, 1);
  assert.ok(!JSON.stringify(r).includes(SECRET));
});

test("UK-warmest-2026 brierEligible:false is accounted source-ineligible, no decision needed", () => {
  const r = guardScoring([ukWarmest()], null, opts);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.ineligible, ["UK-warmest-2026"]);
  assert.deepStrictEqual(r.scorable, []);
  assert.deepStrictEqual(r.excluded, []);
  assert.strictEqual(r.records[0].basis, "source-ineligible");
  assert.strictEqual(r.records[0].category, "source-ineligible");
  assert.strictEqual(r.records[0].brierScorable, false);
  assert.strictEqual(r.gateAccounting.ineligible, 1);
  assert.strictEqual(r.gateAccounting.neverGateCountable, 1);
  assert.strictEqual(r.gateAccounting.gateCountableMaxAfterOwnerDecision, 0);
  assert.ok(!JSON.stringify(r).includes(SECRET));
});

test("UK-warmest-2026 with complete fields is still never scorable", () => {
  const complete = ukWarmest({
    comparatorProbability: 0.5,
    tieRule: "tie=false at exactly the threshold value",
    voidRule: "void only if the source is discontinued (pre-registered)",
  });
  const r = guardScoring([complete], null, opts);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.scorable, []);
  assert.deepStrictEqual(r.ineligible, ["UK-warmest-2026"]);
  assert.strictEqual(r.gateAccounting.gateCountableNow, 0);
});

test("any owner decision targeting UK-warmest-2026 is refused", () => {
  for (const d of [
    decision("UK-warmest-2026"),
    decision("UK-warmest-2026", {
      option: "prospective-comparator", comparatorProbability: 0.31,
      comparatorDerivation: "Published base rate from the named external " +
        "dataset, retrieved 2026-12-28, midpoint of the two cited models",
      tieRule: "tie=false at exactly the threshold value",
      voidRule: "void only if the source is discontinued (pre-registered)",
    }),
    decision("UK-warmest-2026", { brierEligible: true }),
  ]) {
    const r = guardScoring([ukWarmest()], [d], opts);
    assert.strictEqual(r.ok, false, d.option);
    assert.deepStrictEqual(r.scorable, []);
    assert.ok(r.refused[0].errors.some((e) => /brierEligible:false/.test(e)));
  }
});

test("Mission003 owner exclude accounts it; prospective before 2028 deadline is scorable", () => {
  const excluded = guardScoring([mission003()],
    [decision("Mission003")], opts);
  assert.strictEqual(excluded.ok, true);
  assert.deepStrictEqual(excluded.excluded, ["Mission003"]);
  assert.strictEqual(excluded.gateAccounting.neverGateCountable, 1);

  const prospective = guardScoring([mission003()],
    [decision("Mission003", {
      option: "prospective-comparator", comparatorProbability: 0.31,
      comparatorDerivation: "Published base rate from the named external " +
        "dataset, retrieved 2026-12-28, midpoint of the two cited models",
      tieRule: "tie=false at exactly the threshold value",
      voidRule: "void only if the source is discontinued (pre-registered)",
    })], opts);
  assert.strictEqual(prospective.ok, true);
  assert.deepStrictEqual(prospective.scorable, ["Mission003"]);
  assert.strictEqual(prospective.records[0].basis,
    "owner-decision-prospective-comparator");

  const late = guardScoring([mission003()],
    [decision("Mission003", { decidedAt: "2028-02-29T23:59:59Z" })],
    { now: "2028-03-01T00:00:00Z" });
  assert.strictEqual(late.ok, false);
  assert.ok(late.refused[0].errors.some(
    (e) => /on\/after the record deadline/.test(e)));
});

test("a B33 decision for a seed does not cover Mission003", () => {
  const r = guardScoring(
    [seed("S1", "2027-02-28T23:59:59Z"), mission003(), ukWarmest()],
    [decision("S1")], opts);
  assert.strictEqual(r.ok, false);
  assert.deepStrictEqual(r.excluded, ["S1"]);
  assert.deepStrictEqual(r.ineligible, ["UK-warmest-2026"]);
  assert.deepStrictEqual(r.refused.map((x) => x.id), ["Mission003"]);
});

test("decision setting brierEligible is refused (eligibility cannot flip)", () => {
  const r = guardScoring([mission003()],
    [decision("Mission003", { brierEligible: false })], opts);
  assert.strictEqual(r.ok, false);
  assert.ok(r.refused[0].errors.some(
    (e) => /must not set brierEligible/.test(e)));
});

test("unknown eligibility fails closed; complete flagless ledger record is eligible", () => {
  const flaglessIncomplete = seed("SYNTH-FLAGLESS", "2027-03-17T23:59:59Z");
  delete flaglessIncomplete.brierEligible;
  assert.strictEqual(eligibilityOf(flaglessIncomplete), "unknown");
  for (const decisions of [null, [decision("SYNTH-FLAGLESS")]]) {
    const r = guardScoring([flaglessIncomplete], decisions, opts);
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.records[0].eligibility, "unknown");
    assert.ok(r.refused[0].errors.some((e) => /eligibility unknown/.test(e)));
    assert.strictEqual(r.gateAccounting.eligibilityUnknown, 1);
    assert.strictEqual(r.gateAccounting.gateCountableMaxAfterOwnerDecision, 0);
  }

  const malformed = mission003({ brierEligible: "true" });
  assert.strictEqual(eligibilityOf(malformed), "unknown");
  assert.strictEqual(guardScoring([malformed], null, opts).ok, false);

  const ledger = completeLedger("SYNTH-LEDGER-1");
  assert.strictEqual(eligibilityOf(ledger), "eligible");
  const okRun = guardScoring([ledger], null, opts);
  assert.strictEqual(okRun.ok, true);
  assert.deepStrictEqual(okRun.scorable, ["SYNTH-LEDGER-1"]);
});

test("full 67-record analogue partitions exactly: 62 + 0 + 1 + 4, eligible 66", () => {
  const records = [
    ...Array.from({ length: 62 }, (_, i) => completeLedger("SYNTH-LEDGER-" + i)),
    seed("S1", "2027-02-28T23:59:59Z"),
    seed("S3", "2027-03-17T23:59:59Z"),
    seed("S4", "2027-03-17T23:59:59Z"),
    mission003(), ukWarmest(),
  ];
  const r = guardScoring(records, null, opts);
  assert.strictEqual(r.ok, false);
  assert.deepStrictEqual(r.counts, { records: 67, scorable: 62,
    excluded: 0, ineligible: 1, refused: 4 });
  assert.deepStrictEqual(r.refused.map((x) => x.id),
    ["S1", "S3", "S4", "Mission003"]);
  assert.deepStrictEqual(r.ineligible, ["UK-warmest-2026"]);
  assert.strictEqual(r.gateAccounting.eligible, 66);
  assert.strictEqual(r.gateAccounting.ineligible, 1);
  assert.strictEqual(r.gateAccounting.eligibilityUnknown, 0);
  assert.strictEqual(r.gateAccounting.gateCountableNow, 62);
  /* Upper bound only, deadline-agnostic: Jan-Jun 2027 max is 65
   * because Mission003 is due 2028 (doc section 4). */
  assert.strictEqual(r.gateAccounting.gateCountableMaxAfterOwnerDecision, 66);
  assert.deepStrictEqual(r.gateAccounting.partition, { scorable: 62,
    ownerExcluded: 0, sourceIneligible: 1, refused: 4, total: 67,
    sumsToRecords: true });
  assert.ok(!JSON.stringify(r).includes(SECRET));

  const decided = guardScoring(records,
    ["S1", "S3", "S4", "Mission003"].map((id) => decision(id)), opts);
  assert.strictEqual(decided.ok, true);
  assert.deepStrictEqual(decided.counts, { records: 67, scorable: 62,
    excluded: 4, ineligible: 1, refused: 0 });
  assert.strictEqual(decided.gateAccounting.gateCountableNow, 62);
  assert.strictEqual(decided.gateAccounting.neverGateCountable, 5);
});

test("CLI: UK alone exits 0 accounted; UK+Mission003 exits 1; claim never printed", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b34-"));
  const ukFile = path.join(dir, "uk.json");
  const bothFile = path.join(dir, "both.json");
  fs.writeFileSync(ukFile, JSON.stringify({ predictions: [ukWarmest()] }));
  fs.writeFileSync(bothFile,
    JSON.stringify({ predictions: [ukWarmest(), mission003()] }));
  const tool = path.join(__dirname, "..", "tools", "seed-scoring-guard.js");

  const ukOnly = spawnSync(process.execPath, [tool, ukFile],
    { encoding: "utf8" });
  assert.strictEqual(ukOnly.status, 0);
  assert.deepStrictEqual(JSON.parse(ukOnly.stdout).ineligible,
    ["UK-warmest-2026"]);
  assert.ok(!ukOnly.stdout.includes(SECRET));

  const both = spawnSync(process.execPath, [tool, bothFile],
    { encoding: "utf8" });
  assert.strictEqual(both.status, 1);
  const report = JSON.parse(both.stdout);
  assert.deepStrictEqual(report.ineligible, ["UK-warmest-2026"]);
  assert.deepStrictEqual(report.refused.map((x) => x.id), ["Mission003"]);
  assert.ok(!both.stdout.includes(SECRET));
});

test("B34 doc pins accounting, arithmetic, decision form and limits", () => {
  const doc = fs.readFileSync(path.join(__dirname, "..", "docs",
    "mission003-uk-warmest-accounting-b34.md"), "utf8");
  for (const needle of [
    "Mission003", "UK-warmest-2026", "brierEligible:false",
    "2028-02-29T23:59:59Z", "2027-01-05",
    "66 eligible locked", "resolved N=0", "3.8/5 frozen",
    "51/60", "IMPLEMENTED-UNVERIFIED",
    "67 = 62 scorable + 0 owner-excluded + 1 source-ineligible (UK) + 4 refused-undecided",
    "gateCountableNow", "neverGateCountable",
    "B34 DECISION: Mission003 = EXCLUDE | PROSPECTIVE | FIXED-0.50",
    "No owner decision is made", "no comparator or rule is",
    "backdated", "tools/seed-scoring-guard.js",
  ]) assert.ok(doc.includes(needle), "doc must mention " + needle);

  const b33 = fs.readFileSync(path.join(__dirname, "..", "docs",
    "seed-scoring-decision-b33.md"), "utf8");
  assert.ok(b33.includes("mission003-uk-warmest-accounting-b34.md"),
    "B33 doc must point at B34 accounting");
});
