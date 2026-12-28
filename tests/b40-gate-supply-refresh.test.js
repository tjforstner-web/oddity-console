"use strict";
/* B40: comparator-gate supply + Gate B calendar refresh after B39
 * (7 Jan-Mar 2027 locks). Synthetic records only; the 74-record
 * fixture reuses deadline/check dates (counts/dates only, no claim
 * content): 62 pre-B39 scorable + 7 B39 scorable + 4 refused-
 * undecided seeds + 1 source-ineligible. The five B36-flagged
 * deadlines are unchanged. Real ledger records stay workspace-only.
 * B35/B38 numbers are superseded history, annotated in their docs;
 * this file locks the current-facing post-B39 numbers. */
const test = require("node:test"), assert = require("node:assert");
const fs = require("node:fs"), path = require("node:path");
const { computeGateBCalendar, assertPartitionArithmetic,
  assertScenarioArithmetic } = require("../tools/gate-b-calendar.js");
const { computeComparatorGateSupply, assertSupplyArithmetic } =
  require("../tools/comparator-gate-supply.js");

const AS_OF = "2026-12-28T06:30:00Z";
const NOW = "2026-12-28T12:00:00Z";
const SECRET = "SECRET-CLAIM-TEXT-b40";
const calOpts = { asOf: AS_OF, now: NOW };

const PRE_B39_DEADLINES = [
  "2027-01-06T12:00:00Z", "2027-01-18T15:00:00Z", "2027-01-20T08:00:00Z",
  "2027-01-22T06:00:00Z", "2027-01-27T15:00:00Z", "2027-01-27T20:00:00Z",
  "2027-01-28T14:00:00Z", "2027-01-30T23:59:00Z", "2027-01-31T12:00:00Z",
  "2027-01-31T23:59:00Z", "2027-02-01T23:59:00Z", "2027-02-01T23:59:00Z",
  "2027-02-04T13:00:00Z", "2027-02-07T23:59:00Z", "2027-02-08T05:00:00Z",
  "2027-02-09T04:30:00Z", "2027-02-11T23:59:00Z", "2027-02-15T05:00:00Z",
  "2027-02-15T23:59:00Z", "2027-03-13T23:00:00Z", "2027-03-14T23:59:00Z",
  "2027-03-15T04:00:00Z", "2027-03-15T23:59:00Z", "2027-03-15T23:59:00Z",
  "2027-03-17T23:59:00Z", "2027-03-31T23:59:00Z", "2027-04-12T04:00:00Z",
  "2027-04-18T23:59:00Z", "2027-04-21T23:59:00Z", "2027-04-25T23:59:00Z",
  "2027-04-29T13:00:00Z", "2027-04-29T14:00:00Z", "2027-05-02T23:59:00Z",
  "2027-05-05T23:59:00Z", "2027-05-07T23:59:00Z", "2027-05-07T23:59:00Z",
  "2027-05-07T23:59:00Z", "2027-05-08T23:59:00Z", "2027-05-09T23:59:00Z",
  "2027-05-13T23:59:00Z", "2027-05-13T23:59:00Z", "2027-05-16T04:00:00Z",
  "2027-05-16T04:00:00Z", "2027-05-24T23:59:00Z", "2027-05-31T23:59:00Z",
  "2027-06-02T15:00:00Z", "2027-06-02T23:59:00Z", "2027-06-03T23:59:00Z",
  "2027-06-06T04:00:00Z", "2027-06-06T23:59:00Z", "2027-06-07T04:00:00Z",
  "2027-06-14T23:59:00Z", "2027-06-20T23:59:00Z", "2027-06-22T04:00:00Z",
  "2027-06-23T23:59:00Z", "2027-06-30T04:00:00Z", "2027-06-30T23:59:00Z",
  "2027-06-30T23:59:00Z", "2027-06-30T23:59:00Z", "2027-06-30T23:59:00Z",
  "2027-06-30T23:59:00Z", "2027-06-30T23:59:00Z",
];
const B39_DEADLINES = [
  "2027-02-01T23:59:00Z", "2027-02-08T23:59:00Z",
  "2027-03-01T23:59:00Z", "2027-03-01T23:59:00Z",
  "2027-03-14T23:59:00Z", "2027-03-17T23:59:00Z",
  "2027-03-17T23:59:00Z",
];
const FLAGGED_IDX = [1, 4, 5, 17, 25];
const FLAGGED_IDS = FLAGGED_IDX.map((i) => "scorable-" + i);
function fixture74() {
  const records = PRE_B39_DEADLINES.map((deadline, i) => ({
    id: "scorable-" + i, proposition: SECRET + " " + i,
    deadline, lockedAt: "2026-12-27T00:00:00Z", status: "locked",
    category: "scorable",
    comparatorProbability: FLAGGED_IDX.includes(i) ? 0.5 : 0.4,
    comparatorDocumented: !FLAGGED_IDX.includes(i),
  }));
  B39_DEADLINES.forEach((deadline, i) => records.push({
    id: "b39-" + i, proposition: SECRET + " b39 " + i,
    deadline, lockedAt: "2026-12-28T06:10:49Z", status: "locked",
    category: "scorable", comparatorProbability: 0.4,
    comparatorDocumented: true,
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
function supply(records) {
  return computeComparatorGateSupply(records || fixture74(),
    Object.assign({}, calOpts,
      { flaggedIds: FLAGGED_IDS, expectedFlaggedCount: 5 }));
}
const monthly = (a) => ({ "2027-01": a[0], "2027-02": a[1],
  "2027-03": a[2], "2027-04": a[3], "2027-05": a[4],
  "2027-06": a[5] });

test("post-B39 partition: 74 = 69 scorable (64 documented + 5 flagged) + 4 seeds + 1 ineligible; eligible 73; resolved N=0", () => {
  const cal = computeGateBCalendar(fixture74(), calOpts);
  assert.deepStrictEqual(cal.partition, { total: 74, scorable: 69,
    refusedUndecided: 4, sourceIneligible: 1, ownerExcluded: 0,
    eligible: 73, sumsToTotal: true });
  const sup = supply();
  assert.deepStrictEqual(sup.partition, { total: 74, scorable: 69,
    scorableNotFlagged: 64, flaggedUndocumented050: 5,
    refusedUndecided: 4, sourceIneligible: 1, ownerExcluded: 0,
    eligible: 73, sumsToTotal: true });
  assert.strictEqual(cal.resolved.resolvedNScorable, 0);
  assert.strictEqual(sup.resolved.gateCountableResolvedNToday, 0);
  assert.ok(!JSON.stringify(cal).includes(SECRET));
  assert.ok(!JSON.stringify(sup).includes(SECRET));
});

test("Gate B calendar post-B39: seeds excluded 69 supply buffers 12/19; seeds countable (hyp.) 72 buffers 15/22", () => {
  const cal = computeGateBCalendar(fixture74(), calOpts);
  const a = cal.scenarios.seedsExcludedOrRefused;
  assert.deepStrictEqual(a.monthlyDue, monthly([10, 11, 12, 6, 13, 17]));
  assert.deepStrictEqual(a.cumulativeEffectiveSupply,
    monthly([10, 21, 33, 39, 52, 69]));
  assert.strictEqual(a.effectiveSupplyOnOrBefore2027_03_17, 32);
  assert.strictEqual(a.gate20.voidBuffer, 12);
  assert.strictEqual(a.gate20.earliestNthDue, "2027-02-15T05:00:00.000Z");
  assert.strictEqual(a.gate50.voidBuffer, 19);
  assert.strictEqual(a.gate50.earliestNthDue, "2027-05-16T04:00:00.000Z");
  assert.strictEqual(a.resolvedN, 0);
  const b = cal.scenarios.seedsOwnerDecidedCountable;
  assert.strictEqual(b.hypothetical, true);
  assert.deepStrictEqual(b.monthlyDue, monthly([10, 12, 14, 6, 13, 17]));
  assert.deepStrictEqual(b.cumulativeEffectiveSupply,
    monthly([10, 22, 36, 42, 55, 72]));
  assert.strictEqual(b.effectiveSupplyOnOrBefore2027_03_17, 35);
  assert.strictEqual(b.gate20.voidBuffer, 15);
  assert.strictEqual(b.gate50.voidBuffer, 22);
  assert.strictEqual(b.gate50.earliestNthDue, "2027-05-13T23:59:00.000Z");
  assert.strictEqual(b.countableOutsideJanJun2027, 1);
});

test("Option A current-facing: 64 supply, monthly 7/10/11/6/13/17, 28 by 2027-03-17, buffers 8/14, earliest 2027-03-13 / 2027-06-03", () => {
  const s = supply().scenarios.seedsExcludedFlaggedExcluded;
  assert.strictEqual(s.hypothetical, false);
  assert.deepStrictEqual(s.monthlyDue, monthly([7, 10, 11, 6, 13, 17]));
  assert.deepStrictEqual(s.cumulativeEffectiveSupply,
    monthly([7, 17, 28, 34, 47, 64]));
  assert.strictEqual(s.decomposition.countableTotal, 64);
  assert.strictEqual(s.decomposition.gateCountableTotal, 64);
  assert.strictEqual(s.effectiveSupplyOnOrBefore2027_03_17, 28);
  assert.strictEqual(s.gate20.voidBuffer, 8);
  assert.strictEqual(s.gate20.earliestNthDue, "2027-03-13T23:00:00.000Z");
  assert.strictEqual(s.gate50.voidBuffer, 14);
  assert.strictEqual(s.gate50.earliestNthDue, "2027-06-03T23:59:00.000Z");
  assert.strictEqual(s.resolvedN, 0);
});

test("all six supply scenarios post-B39: exact monthly, supply, buffers, earliest, gate-countable totals", () => {
  const sc = supply().scenarios;
  const expect = {
    seedsExcludedFlaggedExcluded:
      { m: [7, 10, 11, 6, 13, 17], eff: 64, le: 28, b20: 8, b50: 14,
        e20: "2027-03-13T23:00:00.000Z", e50: "2027-06-03T23:59:00.000Z",
        countable: 64, gate: 64 },
    seedsExcludedFlaggedStrawman:
      { m: [10, 11, 12, 6, 13, 17], eff: 69, le: 32, b20: 12, b50: 19,
        e20: "2027-02-15T05:00:00.000Z", e50: "2027-05-16T04:00:00.000Z",
        countable: 69, gate: 64 },
    seedsExcludedFlaggedContemporaneous:
      { m: [10, 11, 12, 6, 13, 17], eff: 69, le: 32, b20: 12, b50: 19,
        e20: "2027-02-15T05:00:00.000Z", e50: "2027-05-16T04:00:00.000Z",
        countable: 69, gate: 69 },
    seedsCountableFlaggedExcluded:
      { m: [7, 11, 13, 6, 13, 17], eff: 67, le: 31, b20: 11, b50: 17,
        e20: "2027-03-01T23:59:00.000Z", e50: "2027-05-31T23:59:00.000Z",
        countable: 68, gate: 68 },
    seedsCountableFlaggedStrawman:
      { m: [10, 12, 14, 6, 13, 17], eff: 72, le: 35, b20: 15, b50: 22,
        e20: "2027-02-15T05:00:00.000Z", e50: "2027-05-13T23:59:00.000Z",
        countable: 73, gate: 68 },
    seedsCountableFlaggedContemporaneous:
      { m: [10, 12, 14, 6, 13, 17], eff: 72, le: 35, b20: 15, b50: 22,
        e20: "2027-02-15T05:00:00.000Z", e50: "2027-05-13T23:59:00.000Z",
        countable: 73, gate: 73 },
  };
  for (const [key, e] of Object.entries(expect)) {
    const s = sc[key];
    assert.deepStrictEqual(s.monthlyDue, monthly(e.m), key);
    assert.strictEqual(s.effectiveSupplyJanJun2027, e.eff, key);
    assert.strictEqual(s.effectiveSupplyOnOrBefore2027_03_17, e.le, key);
    assert.strictEqual(s.gate20.voidBuffer, e.b20, key);
    assert.strictEqual(s.gate50.voidBuffer, e.b50, key);
    assert.strictEqual(s.gate20.earliestNthDue, e.e20, key);
    assert.strictEqual(s.gate50.earliestNthDue, e.e50, key);
    assert.strictEqual(s.decomposition.countableTotal, e.countable, key);
    assert.strictEqual(s.decomposition.gateCountableTotal, e.gate, key);
    assert.strictEqual(s.resolvedN, 0, key);
  }
  /* Only the recommended scenario is non-hypothetical; no owner
   * decision is recorded by accounting. */
  assert.strictEqual(
    Object.values(sc).filter((s) => !s.hypothetical).length, 1);
});

test("cross-tool reconciliation: strawman rows reproduce calendar seed scenarios; credit still differs", () => {
  const cal = computeGateBCalendar(fixture74(), calOpts).scenarios;
  const sup = supply().scenarios;
  const pairs = [
    [sup.seedsExcludedFlaggedStrawman, cal.seedsExcludedOrRefused],
    [sup.seedsCountableFlaggedStrawman,
      cal.seedsOwnerDecidedCountable],
  ];
  for (const [mine, theirs] of pairs) {
    assert.deepStrictEqual(mine.monthlyDue, theirs.monthlyDue);
    assert.strictEqual(mine.effectiveSupplyJanJun2027,
      theirs.effectiveSupplyJanJun2027);
    assert.strictEqual(mine.gate20.voidBuffer, theirs.gate20.voidBuffer);
    assert.strictEqual(mine.gate50.voidBuffer, theirs.gate50.voidBuffer);
    assert.strictEqual(mine.supplyBasis,
      "strawman-inclusive-not-gate-countable");
    assert.ok(mine.decomposition.gateCountableTotal <
      mine.decomposition.countableTotal);
  }
});

test("voids never inflate supply or N; locked is not resolved", () => {
  const records = fixture74();
  const b39 = records.find((r) => r.id === "b39-0");
  b39.resolution = "void"; delete b39.status;
  b39.resolvedAt = "2026-12-28T06:20:00Z";
  const s = supply(records).scenarios.seedsExcludedFlaggedExcluded;
  assert.strictEqual(s.monthlyDue["2027-02"], 10);
  assert.strictEqual(s.monthlyEffectiveSupply["2027-02"], 9);
  assert.strictEqual(s.effectiveSupplyJanJun2027, 63);
  assert.strictEqual(s.effectiveSupplyOnOrBefore2027_03_17, 27);
  assert.strictEqual(s.gate20.voidBuffer, 7);
  assert.strictEqual(s.gate50.voidBuffer, 13);
  assert.strictEqual(s.voidTieExcludedFromSupply, 1);
  assert.strictEqual(s.resolvedN, 0);
  const cal = computeGateBCalendar(records, calOpts);
  assert.strictEqual(cal.resolved.resolvedNScorable, 0);
  assert.strictEqual(cal.resolved.voidTieNScorable, 1);
});

test("fail-closed: inconsistent partition/scenario/decomposition arithmetic is refused", () => {
  assert.throws(() => assertPartitionArithmetic({ total: 74,
    scorable: 69, refusedUndecided: 4, sourceIneligible: 1,
    ownerExcluded: 1, eligible: 73 }), /does not sum to total/);
  assert.throws(() => assertPartitionArithmetic({ total: 74,
    scorable: 69, refusedUndecided: 4, sourceIneligible: 1,
    ownerExcluded: 0, eligible: 74 }), /eligible does not equal/);
  const cal = computeGateBCalendar(fixture74(), calOpts);
  const tampered = JSON.parse(JSON.stringify(
    cal.scenarios.seedsExcludedOrRefused));
  tampered.gate20.voidBuffer = 99;
  assert.throws(() => assertScenarioArithmetic(tampered),
    /buffer arithmetic inconsistent/);
  const tampered2 = JSON.parse(JSON.stringify(
    cal.scenarios.seedsExcludedOrRefused));
  tampered2.monthlyDue["2027-01"] += 1;
  assert.throws(() => assertScenarioArithmetic(tampered2),
    /monthlyDue does not sum/);
  const sup = supply();
  const badScenarios = JSON.parse(JSON.stringify(sup.scenarios));
  badScenarios.seedsExcludedFlaggedExcluded
    .decomposition.flaggedCounted = 5;
  assert.throws(() => assertSupplyArithmetic(sup.partition,
    badScenarios), /decomposition does not sum|flagged/);
  const badPartition = Object.assign({}, sup.partition,
    { scorableNotFlagged: 63 });
  assert.throws(() => assertSupplyArithmetic(badPartition,
    sup.scenarios), /refined partition inconsistent/);
  /* Untouched reports pass their own invariants. */
  assert.strictEqual(assertSupplyArithmetic(sup.partition,
    sup.scenarios), true);
});

test("docs: B35/B38 numbers annotated superseded, B40 doc carries current numbers and undecided owner decisions", () => {
  const read = (f) => fs.readFileSync(
    path.join(__dirname, "..", "docs", f), "utf8");
  for (const f of ["gate-b-calendar-b35.md",
      "comparator-gate-supply-b38.md"]) {
    const doc = read(f);
    assert.ok(doc.includes("SUPERSEDED"), f);
    assert.ok(doc.includes("gate-supply-refresh-b40.md"), f);
  }
  const b40 = read("gate-supply-refresh-b40.md");
  for (const needle of ["74 = 64", "eligible 73", "resolved N=0",
      "buffer **8**", "buffer **14**", "2027-03-13", "2027-06-03",
      "3.8/5", "UNVERIFIED", "remain Tyson's",
      "locked is not resolved"])
    assert.ok(b40.includes(needle), needle);
});

test("deterministic and non-mutating at post-B39 scale", () => {
  const records = fixture74();
  const before = JSON.stringify(records);
  assert.deepStrictEqual(supply(records), supply(fixture74().reverse()));
  assert.strictEqual(JSON.stringify(records), before);
});
