"use strict";
/* B41 prediction cluster/concentration audit: synthetic metadata
 * fixtures only, hand-checked HHI arithmetic. No real ledger data,
 * no proposition text asserted anywhere except its absence. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { computeClusterAudit, assertClusterArithmetic, concentration } =
  require("../tools/prediction-cluster-audit.js");

const AS_OF = "2026-12-28T06:30:00Z";
let seq = 0;
function rec(over) {
  seq += 1;
  return Object.assign({
    id: "syn-" + seq,
    proposition: "SECRET-TEXT-" + seq,
    subject: "sports",
    deadline: "2027-02-15T00:00:00Z",
    lockedAt: "2026-12-27T00:00:00Z",
    status: "locked",
    comparatorProbability: 0.4,
    comparatorDocumented: true,
    tieRule: "tie text", voidRule: "void text",
  }, over || {});
}
function run(records, over) {
  return computeClusterAudit(records, Object.assign(
    { asOf: AS_OF, flaggedIds: [], expectedFlaggedCount: 0 }, over || {}));
}

test("HHI/effective-N hand-checked: 4/2/2 of 8", () => {
  // shares 1/2,1/4,1/4 -> HHI 1/4+1/16+1/16 = 0.375; 1/HHI = 2.666667
  const c = concentration({ sports: 4, money: 2, science: 2 });
  assert.equal(c.total, 8);
  assert.equal(c.hhi, 0.375);
  assert.equal(c.effectiveNumber, 2.666667);
  assert.equal(c.largest, "sports");
  assert.equal(c.largestShare, 0.5);
  // uniform 4x1: HHI 4*(1/4)^2=0.25, effective 4; single: HHI 1, eff 1
  assert.equal(concentration({ a: 1, b: 1, c: 1, d: 1 }).hhi, 0.25);
  assert.equal(concentration({ a: 1, b: 1, c: 1, d: 1 })
    .effectiveNumber, 4);
  assert.equal(concentration({ a: 5 }).hhi, 1);
  assert.equal(concentration({}).hhi, null);
});

test("documented + Option A sets: flagged/seeds/void/outside excluded", () => {
  seq = 0;
  const flagged = rec({ comparatorProbability: 0.5,
    comparatorDocumented: false, subject: "money" });
  const records = [
    flagged,
    rec({ subject: "sports" }), rec({ subject: "sports" }),
    rec({ subject: "sports", deadline: "2027-03-15T00:00:00Z" }),
    rec({ subject: "sports", deadline: "2027-03-16T00:00:00Z" }),
    rec({ subject: "money", deadline: "2027-03-20T00:00:00Z" }),
    rec({ subject: "money", deadline: "2027-04-01T00:00:00Z" }),
    rec({ subject: "science", deadline: "2027-04-02T00:00:00Z" }),
    rec({ subject: "science", deadline: "2027-08-01T00:00:00Z" }),
    rec({ subject: "science", status: "void",
      resolvedAt: "2026-12-28T00:00:00Z",
      deadline: "2027-05-01T00:00:00Z" }),
    rec({ category: "refused-undecided", eligible: true,
      scorable: false, comparatorProbability: undefined,
      comparatorDocumented: undefined, tieRule: undefined,
      voidRule: undefined }),
    rec({ category: "source-ineligible", brierEligible: false,
      comparatorProbability: undefined,
      comparatorDocumented: undefined, tieRule: undefined,
      voidRule: undefined }),
  ];
  const r = run(records, { flaggedIds: [flagged.id],
    expectedFlaggedCount: 1 });
  assert.deepEqual(r.partition, { total: 12, scorable: 10,
    documentedScorable: 9, flaggedUndocumented050: 1,
    refusedUndecided: 1, sourceIneligible: 1, ownerExcluded: 0,
    eligible: 11 });
  const doc = r.sets.documentedScorable;
  assert.equal(doc.total, 9); // includes Aug + void records
  assert.equal(doc.voidTieN, 1);
  assert.equal(doc.resolvedN, 0);
  assert.deepEqual(doc.bySubjectDomain.counts,
    { sports: 4, science: 3, money: 2 });
  const opt = r.sets.optionASupply;
  assert.equal(opt.total, 7); // 9 - outside-window - void-in-window
  assert.deepEqual(r.optionAExclusions,
    { documentedOutsideJanJun2027: 1, documentedVoidTieInWindow: 1 });
  assert.deepEqual(opt.byDueMonth.counts,
    { "2027-03": 3, "2027-02": 2, "2027-04": 2 });
  assert.equal(r.resolvedN, 0);
});

test("unknown cluster/correlation/macro reported, never inferred", () => {
  seq = 100;
  const r = run([rec({}), rec({ subject: "money" })]);
  const s = r.sets.documentedScorable;
  assert.equal(s.declaredCluster.status, "unknown");
  assert.equal(s.declaredCluster.concentration, null);
  assert.equal(s.declaredCorrelation.status, "unknown");
  assert.equal(s.declaredCorrelation.declaredLinkCount, null);
  assert.equal(s.declaredCorrelation.components, null);
  assert.equal(s.capShares.macroShare, null);
  assert.match(s.capShares.macroStatus, /unknown-from-metadata/);
  assert.equal(s.capShares.sportsSubjectShare, 0.5);
  assert.equal(s.capShares.caps.status, "proposed-not-approved");
  assert.match(JSON.stringify(r.notes),
    /do NOT establish independence/);
});

test("declared links: components, dedupe, partial coverage", () => {
  seq = 200;
  const a = rec({}), b = rec({}), c = rec({}), d = rec({});
  a.correlationLinks = [b.id, b.id];
  b.correlationLinks = [a.id, c.id];
  c.correlationLinks = [];
  // d carries no link field: partial-unknown, still a component
  const s = run([a, b, c, d]).sets.documentedScorable;
  assert.equal(s.declaredCorrelation.status, "partial-unknown");
  assert.equal(s.declaredCorrelation.declaredLinkCount, 2);
  assert.equal(s.declaredCorrelation.components, 2);
  assert.deepEqual(s.declaredCorrelation.componentSizes, [3, 1]);
  assert.equal(s.declaredCorrelation.isolatedRecords, 1);
  assert.equal(s.declaredCorrelation.largestComponentShare, 0.75);
});

test("declared cluster complete vs partial; unknown subject bucket", () => {
  seq = 300;
  const full = run([
    rec({ correlationCluster: "alpha" }),
    rec({ correlationCluster: "alpha" }),
    rec({ clusterId: "beta", subject: undefined }),
  ]).sets.documentedScorable;
  assert.equal(full.declaredCluster.status, "declared");
  // shares 2/3,1/3 -> HHI 5/9 = 0.555556, effective 1.8
  assert.equal(full.declaredCluster.concentration.hhi, 0.555556);
  assert.equal(full.declaredCluster.concentration.effectiveNumber, 1.8);
  assert.equal(full.unknownSubjectDomain, 1);
  assert.equal(full.bySubjectDomain.counts["(unknown)"], 1);
  const partial = run([
    rec({ correlationCluster: "alpha" }), rec({}),
  ]).sets.documentedScorable;
  assert.equal(partial.declaredCluster.status, "partial-unknown");
  assert.equal(partial.declaredCluster.concentration, null);
});

test("counts-only pin: no proposition/rule text in output", () => {
  seq = 400;
  const r = run([rec({}), rec({ subject: "money" })]);
  const out = JSON.stringify(r);
  assert.ok(!out.includes("SECRET-TEXT"));
  assert.ok(!out.includes("tie text") && !out.includes("void text"));
});

test("fail-closed: inconsistent arithmetic refused", () => {
  seq = 500;
  const good = run([rec({}), rec({ subject: "money" })]);
  const tamper = (fn) => {
    const copy = JSON.parse(JSON.stringify(good));
    fn(copy);
    assert.throws(() => assertClusterArithmetic(copy),
      /prediction-cluster-audit refused/);
  };
  tamper((c) => { c.partition.total += 1; });
  tamper((c) => { c.sets.documentedScorable.bySubjectDomain
    .counts.sports += 1; });
  tamper((c) => { c.sets.documentedScorable.byDueMonth.hhi = 0.01; });
  tamper((c) => { c.sets.optionASupply.total =
    c.sets.documentedScorable.total + 1; });
});

test("fail-closed: bad flagged set, links, labels, duplicates", () => {
  seq = 600;
  assert.throws(() => run([rec({})],
    { flaggedIds: ["nope"], expectedFlaggedCount: 1 }), /refused/);
  assert.throws(() => run([rec({ comparatorProbability: 0.5,
    comparatorDocumented: false })]), /flagged set incomplete/);
  const a = rec({}); a.correlationLinks = ["ghost-id"];
  assert.throws(() => run([a]), /unknown id/);
  const b = rec({}); b.correlationLinks = [b.id];
  assert.throws(() => run([b]), /self correlation link/);
  assert.throws(() => run([rec({ subject: "sports",
    domain: "money" })]), /conflicting subject\/domain/);
  const dup = rec({});
  assert.throws(() => run([dup, dup]), /refused/);
  assert.throws(() => computeClusterAudit([rec({})],
    { asOf: AS_OF }), /flaggedIds/);
});

test("determinism and non-mutation", () => {
  seq = 700;
  const records = [rec({}), rec({ subject: "money" }),
    rec({ subject: "science", deadline: "2027-06-01T00:00:00Z" })];
  const before = JSON.stringify(records);
  const r1 = run(records), r2 = run(records);
  assert.deepEqual(r1, r2);
  assert.equal(JSON.stringify(records), before);
});
