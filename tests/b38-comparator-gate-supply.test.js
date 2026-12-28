"use strict";
/* B38: comparator-gate-countable supply under B37 Option A.
 * Synthetic records only; the 67-record fixture reuses deadline/
 * check dates (counts/dates only, no claim content) and marks the
 * five B36-flagged deadlines, so the real-ledger scenario numbers
 * are locked by test. Real ledger records stay workspace-only. */
const test = require("node:test"), assert = require("node:assert");
const fs = require("node:fs"), os = require("node:os"),
  path = require("node:path");
const { spawnSync } = require("node:child_process");
const { computeComparatorGateSupply } =
  require("../tools/comparator-gate-supply.js");

const AS_OF = "2026-12-28T06:03:00Z";
const SECRET = "SECRET-CLAIM-TEXT-b38";
const opts = { asOf: AS_OF, now: "2026-12-28T12:00:00Z",
  expectedFlaggedCount: 5 };

/* The 62 scorable deadlines, sorted (dates only, as B35). The
 * five B36-flagged records are indices 1, 4, 5, 17, 25:
 * 2027-01-18, 2027-01-27 x2, 2027-02-15, 2027-03-31. */
const SCORABLE_DEADLINES = [
  "2027-01-06T12:00:00Z", "2027-01-18T15:00:00Z",
  "2027-01-20T08:00:00Z", "2027-01-22T06:00:00Z",
  "2027-01-27T15:00:00Z", "2027-01-27T20:00:00Z",
  "2027-01-28T14:00:00Z", "2027-01-30T23:59:00Z",
  "2027-01-31T12:00:00Z", "2027-01-31T23:59:00Z",
  "2027-02-01T23:59:00Z", "2027-02-01T23:59:00Z",
  "2027-02-04T13:00:00Z", "2027-02-07T23:59:00Z",
  "2027-02-08T05:00:00Z", "2027-02-09T04:30:00Z",
  "2027-02-11T23:59:00Z", "2027-02-15T05:00:00Z",
  "2027-02-15T23:59:00Z", "2027-03-13T23:00:00Z",
  "2027-03-14T23:59:00Z", "2027-03-15T04:00:00Z",
  "2027-03-15T23:59:00Z", "2027-03-15T23:59:00Z",
  "2027-03-17T23:59:00Z", "2027-03-31T23:59:00Z",
  "2027-04-12T04:00:00Z", "2027-04-18T23:59:00Z",
  "2027-04-21T23:59:00Z", "2027-04-25T23:59:00Z",
  "2027-04-29T13:00:00Z", "2027-04-29T14:00:00Z",
  "2027-05-02T23:59:00Z", "2027-05-05T23:59:00Z",
  "2027-05-07T23:59:00Z", "2027-05-07T23:59:00Z",
  "2027-05-07T23:59:00Z", "2027-05-08T23:59:00Z",
  "2027-05-09T23:59:00Z", "2027-05-13T23:59:00Z",
  "2027-05-13T23:59:00Z", "2027-05-16T04:00:00Z",
  "2027-05-16T04:00:00Z", "2027-05-24T23:59:00Z",
  "2027-05-31T23:59:00Z", "2027-06-02T15:00:00Z",
  "2027-06-02T23:59:00Z", "2027-06-03T23:59:00Z",
  "2027-06-06T04:00:00Z", "2027-06-06T23:59:00Z",
  "2027-06-07T04:00:00Z", "2027-06-14T23:59:00Z",
  "2027-06-20T23:59:00Z", "2027-06-22T04:00:00Z",
  "2027-06-23T23:59:00Z", "2027-06-30T04:00:00Z",
  "2027-06-30T23:59:00Z", "2027-06-30T23:59:00Z",
  "2027-06-30T23:59:00Z", "2027-06-30T23:59:00Z",
  "2027-06-30T23:59:00Z", "2027-06-30T23:59:00Z",
];
const FLAGGED_IDX = [1, 4, 5, 17, 25];
const FLAGGED_IDS = FLAGGED_IDX.map((i) => "scorable-" + i);
function fixture67() {
  const records = SCORABLE_DEADLINES.map((deadline, i) => ({
    id: "scorable-" + i, proposition: SECRET + " " + i,
    deadline, lockedAt: "2026-12-27T00:00:00Z", status: "locked",
    category: "scorable",
    comparatorProbability: FLAGGED_IDX.includes(i) ? 0.5 : 0.4,
    comparatorDocumented: !FLAGGED_IDX.includes(i),
  }));
  records.push(
    { id: "S1", claim: SECRET, brierEligible: true,
      gradedAt: "2026-12-17T17:48:07Z", dueAt: "2027-02-28T23:59:59Z",
      checkAt: "2027-03-01T17:59:20Z", status: "pending", outcome: null },
    { id: "S3", claim: SECRET, brierEligible: true,
      gradedAt: "2026-12-17T17:48:07Z", dueAt: "2027-03-17T23:59:59Z",
      checkAt: "2027-03-18T16:59:20Z", status: "pending", outcome: null },
    { id: "S4", claim: SECRET, brierEligible: true,
      gradedAt: "2026-12-17T17:48:07Z", dueAt: "2027-03-17T23:59:59Z",
      checkAt: "2027-03-18T16:59:20Z", status: "pending", outcome: null },
    { id: "Mission003", claim: SECRET, brierEligible: true,
      gradedAt: "2026-12-17T01:18:00Z", dueAt: "2028-02-29T23:59:59Z",
      checkAt: "2028-03-01T17:59:20Z", status: "pending", outcome: null },
    { id: "UK-warmest-2026", claim: SECRET, brierEligible: false,
      gradedAt: "2026-12-17T17:24:00Z", dueAt: "2027-01-31T23:59:59Z",
      checkAt: "2027-01-05T17:59:20Z", status: "pending", outcome: null },
  );
  return records;
}
function run(records, over) {
  return computeComparatorGateSupply(records,
    Object.assign({}, opts, { flaggedIds: FLAGGED_IDS }, over || {}));
}

test("refined partition 67 = 57 documented + 5 flagged + 1 ineligible + 4 seeds; resolved N=0", () => {
  const r = run(fixture67());
  assert.deepStrictEqual(r.partition, { total: 67, scorable: 62,
    scorableNotFlagged: 57, flaggedUndocumented050: 5,
    refusedUndecided: 4, sourceIneligible: 1, ownerExcluded: 0,
    eligible: 66, sumsToTotal: true });
  assert.deepStrictEqual(r.flagged.monthlyDueJanJun2027,
    { "2027-01": 3, "2027-02": 1, "2027-03": 1, "2027-04": 0,
      "2027-05": 0, "2027-06": 0 });
  assert.strictEqual(r.flagged.dueOnOrBefore2027_03_17, 4);
  assert.strictEqual(r.flagged.expiredAtAsOf, 0);
  assert.strictEqual(r.resolved.gateCountableResolvedNToday, 0);
  assert.ok(!JSON.stringify(r).includes(SECRET));
});

test("recommended (seeds excluded + flagged excluded): 57 supply, monthly 7/8/6/6/13/17, buffers 1/7, earliest 2027-03-15 / 2027-06-23", () => {
  const s = run(fixture67()).scenarios.seedsExcludedFlaggedExcluded;
  assert.strictEqual(s.hypothetical, false);
  assert.strictEqual(s.supplyBasis, "gate-countable");
  assert.deepStrictEqual(s.monthlyDue, { "2027-01": 7,
    "2027-02": 8, "2027-03": 6, "2027-04": 6, "2027-05": 13,
    "2027-06": 17 });
  assert.deepStrictEqual(s.cumulativeEffectiveSupply,
    { "2027-01": 7, "2027-02": 15, "2027-03": 21, "2027-04": 27,
      "2027-05": 40, "2027-06": 57 });
  assert.strictEqual(s.decomposition.countableTotal, 57);
  assert.strictEqual(s.decomposition.gateCountableTotal, 57);
  assert.strictEqual(s.effectiveSupplyOnOrBefore2027_03_17, 21);
  assert.strictEqual(s.gate20.voidBuffer, 1);
  assert.strictEqual(s.gate20.earliestNthDue,
    "2027-03-15T23:59:00.000Z");
  assert.strictEqual(s.gate50.voidBuffer, 7);
  assert.strictEqual(s.gate50.earliestNthDue,
    "2027-06-23T23:59:00.000Z");
  assert.strictEqual(s.resolvedN, 0);
});

test("strawman-counted (B37 C): B35 arithmetic restored but flagged earn no gate credit", () => {
  const s = run(fixture67()).scenarios.seedsExcludedFlaggedStrawman;
  assert.strictEqual(s.hypothetical, true);
  assert.strictEqual(s.supplyBasis,
    "strawman-inclusive-not-gate-countable");
  assert.deepStrictEqual(s.monthlyDue, { "2027-01": 10,
    "2027-02": 9, "2027-03": 7, "2027-04": 6, "2027-05": 13,
    "2027-06": 17 });
  assert.strictEqual(s.decomposition.countableTotal, 62);
  assert.strictEqual(s.decomposition.gateCountableTotal, 57);
  assert.strictEqual(s.decomposition.strawmanOnlyCounted, 5);
  assert.strictEqual(s.gate20.voidBuffer, 5);
  assert.strictEqual(s.gate50.voidBuffer, 12);
  assert.strictEqual(s.gate20.earliestNthDue,
    "2027-03-13T23:00:00.000Z");
  assert.strictEqual(s.gate50.earliestNthDue,
    "2027-06-06T23:59:00.000Z");
  assert.strictEqual(s.deltaVsRecommended.gate20VoidBuffer, 4);
  assert.strictEqual(s.deltaVsRecommended.gate50VoidBuffer, 5);
});

test("contemporaneous (B37 B): same arithmetic as strawman, gate-countable only if sidecar validates", () => {
  const r = run(fixture67());
  const b = r.scenarios.seedsExcludedFlaggedContemporaneous;
  const c = r.scenarios.seedsExcludedFlaggedStrawman;
  assert.strictEqual(b.hypothetical, true);
  assert.deepStrictEqual(b.monthlyDue, c.monthlyDue);
  assert.strictEqual(b.gate20.voidBuffer, c.gate20.voidBuffer);
  assert.strictEqual(b.decomposition.gateCountableTotal, 62);
  assert.strictEqual(b.decomposition.strawmanOnlyCounted, 0);
  assert.ok(b.conditions.join(" ").includes("sidecar"));
});

test("seeds countable + flagged excluded: 60 Jan-Jun, buffers 4/10, earliest 2027-03-15 / 2027-06-14", () => {
  const s = run(fixture67()).scenarios.seedsCountableFlaggedExcluded;
  assert.strictEqual(s.hypothetical, true);
  assert.deepStrictEqual(s.monthlyDue, { "2027-01": 7,
    "2027-02": 9, "2027-03": 8, "2027-04": 6, "2027-05": 13,
    "2027-06": 17 });
  assert.strictEqual(s.decomposition.countableTotal, 61);
  assert.strictEqual(s.effectiveSupplyJanJun2027, 60);
  assert.strictEqual(s.countableOutsideJanJun2027, 1);
  assert.strictEqual(s.gate20.voidBuffer, 4);
  assert.strictEqual(s.gate20.earliestNthDue,
    "2027-03-15T23:59:00.000Z");
  assert.strictEqual(s.gate50.voidBuffer, 10);
  assert.strictEqual(s.gate50.earliestNthDue,
    "2027-06-14T23:59:00.000Z");
});

test("maximum scenarios: seeds + flagged counted = 65 Jan-Jun, buffers 8/15; strawman portion still not gate credit", () => {
  const r = run(fixture67());
  for (const key of ["seedsCountableFlaggedStrawman",
      "seedsCountableFlaggedContemporaneous"]) {
    const s = r.scenarios[key];
    assert.strictEqual(s.effectiveSupplyJanJun2027, 65, key);
    assert.strictEqual(s.gate20.voidBuffer, 8, key);
    assert.strictEqual(s.gate50.voidBuffer, 15, key);
    assert.strictEqual(s.gate20.earliestNthDue,
      "2027-02-28T23:59:59.000Z", key);
    assert.strictEqual(s.gate20.earliestNthCheckable,
      "2027-03-01T17:59:20.000Z", key);
    assert.strictEqual(s.gate50.earliestNthDue,
      "2027-06-02T23:59:00.000Z", key);
  }
  assert.strictEqual(r.scenarios.seedsCountableFlaggedStrawman
    .decomposition.gateCountableTotal, 61);
  assert.strictEqual(r.scenarios.seedsCountableFlaggedContemporaneous
    .decomposition.gateCountableTotal, 66);
});

test("void/tie never inflate supply or N; resolved strawman earns no gate resolved N", () => {
  const base = { lockedAt: "2026-12-27T00:00:00Z",
    proposition: SECRET };
  const records = [
    Object.assign({}, base, { id: "doc", category: "scorable",
      deadline: "2027-01-10T00:00:00Z", status: "resolved",
      outcome: true, resolvedAt: "2026-12-28T00:00:00Z",
      comparatorProbability: 0.4, comparatorDocumented: true }),
    Object.assign({}, base, { id: "flag-resolved",
      category: "scorable", deadline: "2027-01-11T00:00:00Z",
      status: "resolved", outcome: false,
      resolvedAt: "2026-12-28T00:00:00Z",
      comparatorProbability: 0.5, comparatorDocumented: false }),
    Object.assign({}, base, { id: "flag-void",
      category: "scorable", deadline: "2027-01-12T00:00:00Z",
      resolution: "void", resolvedAt: "2026-12-28T00:00:00Z",
      comparatorProbability: 0.5, comparatorDocumented: false }),
    Object.assign({}, base, { id: "seed",
      category: "refused-undecided",
      deadline: "2027-01-13T00:00:00Z", status: "resolved",
      outcome: true, resolvedAt: "2026-12-28T00:00:00Z" }),
  ];
  const r = computeComparatorGateSupply(records,
    { asOf: AS_OF, now: opts.now,
      flaggedIds: ["flag-resolved", "flag-void"],
      expectedFlaggedCount: 2 });
  const s = r.scenarios;
  assert.strictEqual(s.seedsExcludedFlaggedExcluded.resolvedN, 1);
  assert.strictEqual(
    s.seedsExcludedFlaggedExcluded.effectiveSupplyJanJun2027, 1);
  assert.strictEqual(s.seedsExcludedFlaggedStrawman.resolvedN, 1);
  assert.strictEqual(s.seedsExcludedFlaggedStrawman
    .resolvedNArithmeticIncludingStrawman, 2);
  assert.strictEqual(
    s.seedsExcludedFlaggedStrawman.effectiveSupplyJanJun2027, 2);
  assert.strictEqual(
    s.seedsExcludedFlaggedStrawman.voidTieExcludedFromSupply, 1);
  assert.strictEqual(
    s.seedsExcludedFlaggedContemporaneous.resolvedN, 2);
  assert.strictEqual(s.seedsCountableFlaggedExcluded.resolvedN, 2);
  assert.strictEqual(s.seedsCountableFlaggedStrawman.resolvedN, 2);
  assert.strictEqual(
    s.seedsCountableFlaggedContemporaneous.resolvedN, 3);
  assert.strictEqual(r.flagged.voidTieN, 1);
  assert.ok(!JSON.stringify(r).includes(SECRET));
});

test("flagged record at/past deadline drops out of strawman/contemporaneous; exclusion unchanged", () => {
  const later = { asOf: "2027-02-01T00:00:00Z",
    now: "2027-02-01T12:00:00Z" };
  const r = run(fixture67(), later);
  assert.strictEqual(r.flagged.expiredAtAsOf, 3);
  assert.strictEqual(r.flagged.decidableAtAsOf, 2);
  assert.strictEqual(r.scenarios.seedsExcludedFlaggedExcluded
    .decomposition.countableTotal, 57);
  const straw = r.scenarios.seedsExcludedFlaggedStrawman;
  assert.strictEqual(straw.decomposition.flaggedCounted, 2);
  assert.strictEqual(straw.decomposition.countableTotal, 59);
  assert.strictEqual(straw.monthlyDue["2027-01"], 7);
  assert.strictEqual(straw.monthlyDue["2027-02"], 9);
  assert.strictEqual(straw.monthlyDue["2027-03"], 7);
});

test("source-ineligible and owner-excluded never count, even in maximum scenario", () => {
  const records = fixture67();
  records.push({ id: "owner-excluded-1", claim: SECRET,
    category: "owner-excluded", deadline: "2027-01-09T00:00:00Z",
    lockedAt: "2026-12-27T00:00:00Z", status: "resolved",
    outcome: true, resolvedAt: "2026-12-28T00:00:00Z" });
  const r = run(records);
  const max = r.scenarios.seedsCountableFlaggedContemporaneous;
  assert.strictEqual(max.decomposition.neverCountable, 2);
  assert.strictEqual(max.effectiveSupplyJanJun2027, 65);
  assert.strictEqual(max.resolvedN, 0);
  assert.strictEqual(r.resolved.resolvedNeverCountable, 1);
});

test("fail-closed: flagged set must be explicit, pinned, scorable and metadata-consistent", () => {
  assert.throws(() => computeComparatorGateSupply(fixture67(),
    { asOf: AS_OF, now: opts.now }), /flaggedIds/);
  assert.throws(() => run(fixture67(),
    { flaggedIds: [...FLAGGED_IDS, FLAGGED_IDS[0]] }),
    /duplicates|does not match/);
  assert.throws(() => run(fixture67(),
    { flaggedIds: FLAGGED_IDS.slice(0, 4) }), /does not match/);
  assert.throws(() => run(fixture67(), { expectedFlaggedCount: 4 }),
    /does not match/);
  assert.throws(() => run(fixture67(),
    { flaggedIds: [...FLAGGED_IDS.slice(0, 4), "nope"] }),
    /not among/);
  assert.throws(() => run(fixture67(),
    { flaggedIds: [...FLAGGED_IDS.slice(0, 4), "S1"] }),
    /not scorable/);
  assert.throws(() => run(fixture67(),
    { flaggedIds: [...FLAGGED_IDS.slice(0, 4),
      "UK-warmest-2026"] }), /not scorable/);
  const wrongProb = fixture67();
  wrongProb[FLAGGED_IDX[0]].comparatorProbability = 0.51;
  assert.throws(() => run(wrongProb), /not exactly 0\.50/);
  const documented = fixture67();
  documented[FLAGGED_IDX[0]].comparatorDocumented = true;
  assert.throws(() => run(documented), /stale/);
  const incomplete = fixture67();
  incomplete[0].comparatorProbability = 0.5;
  incomplete[0].comparatorDocumented = false;
  assert.throws(() => run(incomplete), /incomplete/);
});

test("fail-closed: B35 validation inherited (duplicates, malformed dates, future asOf)", () => {
  const dup = fixture67(); dup.push(Object.assign({}, dup[0]));
  assert.throws(() => run(dup), /duplicate record id/);
  const bad = fixture67(); bad[0].deadline = "2027-02-30T00:00:00Z";
  assert.throws(() => run(bad), /malformed/);
  assert.throws(() => run(fixture67(),
    { asOf: "2027-01-01T00:00:00Z" }), /future-dated/);
  assert.throws(() => run([], {}), /non-empty/);
});

test("deterministic and non-mutating: input/flagged order do not change the report", () => {
  const records = fixture67();
  const before = JSON.stringify(records);
  const a = run(records);
  const b = run(fixture67().reverse(),
    { flaggedIds: FLAGGED_IDS.slice().reverse() });
  assert.deepStrictEqual(a, b);
  assert.strictEqual(JSON.stringify(records), before);
});

test("CLI: computes with pinned flagged ids, refuses without --as-of/--expect-flagged, never prints claim text", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b38-"));
  const file = path.join(dir, "records.json");
  fs.writeFileSync(file, JSON.stringify({ records: fixture67() }));
  const tool = path.join(__dirname, "..", "tools",
    "comparator-gate-supply.js");
  const flaggedArgs = FLAGGED_IDS.flatMap((id) =>
    ["--flagged-id", id]);
  const ok = spawnSync(process.execPath,
    [tool, "--as-of", AS_OF, "--expect-flagged", "5",
      ...flaggedArgs, file], { encoding: "utf8" });
  assert.strictEqual(ok.status, 0, ok.stderr);
  const report = JSON.parse(ok.stdout);
  assert.strictEqual(report.partition.scorableNotFlagged, 57);
  assert.strictEqual(report.scenarios
    .seedsExcludedFlaggedExcluded.gate20.voidBuffer, 1);
  assert.ok(!ok.stdout.includes(SECRET));
  for (const args of [
    ["--expect-flagged", "5", ...flaggedArgs, file],
    ["--as-of", AS_OF, ...flaggedArgs, file],
    ["--as-of", AS_OF, "--expect-flagged", "4",
      ...flaggedArgs, file],
    ["--as-of", AS_OF, "--expect-flagged", "5", file],
  ]) {
    const refused = spawnSync(process.execPath, [tool, ...args],
      { encoding: "utf8" });
    assert.strictEqual(refused.status, 1, args.join(" "));
  }
});
