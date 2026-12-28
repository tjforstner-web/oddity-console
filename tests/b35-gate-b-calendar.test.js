"use strict";
/* B35: Gate B readiness/calendar. Synthetic records only; the
 * 67-record fixture reuses deadline/check dates (counts/dates only,
 * no claim content) so the B32/B34 reconciliation numbers are
 * locked by test. Real ledger records stay workspace-only. */
const test = require("node:test"), assert = require("node:assert");
const fs = require("node:fs"), os = require("node:os"),
  path = require("node:path");
const { spawnSync } = require("node:child_process");
const { computeGateBCalendar, parseIsoStrict } =
  require("../tools/gate-b-calendar.js");

const AS_OF = "2026-12-28T05:48:00Z";
const SECRET = "SECRET-CLAIM-TEXT-b35";
const opts = { asOf: AS_OF, now: "2026-12-28T12:00:00Z" };

/* The 62 scorable deadlines, sorted (dates only, B31/B32 tranches
 * 5+13+14+14+8+8). */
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
function fixture67() {
  const records = SCORABLE_DEADLINES.map((deadline, i) => ({
    id: "scorable-" + i, proposition: SECRET + " " + i,
    deadline, lockedAt: "2026-12-27T00:00:00Z", status: "locked",
    category: "scorable",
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
function one(over) {
  return [Object.assign({ id: "r1", category: "scorable",
    deadline: "2027-02-01T00:00:00Z",
    lockedAt: "2026-12-27T00:00:00Z", status: "locked" }, over || {})];
}

test("67-record partition and resolved N=0 stated honestly", () => {
  const r = computeGateBCalendar(fixture67(), opts);
  assert.deepStrictEqual(r.partition, { total: 67, scorable: 62,
    refusedUndecided: 4, sourceIneligible: 1, ownerExcluded: 0,
    eligible: 66, sumsToTotal: true });
  assert.strictEqual(r.resolved.resolvedNScorable, 0);
  assert.strictEqual(r.scenarios.seedsExcludedOrRefused.resolvedN, 0);
  assert.strictEqual(
    r.scenarios.seedsOwnerDecidedCountable.resolvedN, 0);
  assert.ok(!JSON.stringify(r).includes(SECRET));
});

test("seeds excluded/refused: exact monthly, buffers 5/12, earliest 2027-03-13 / 2027-06-06", () => {
  const s = computeGateBCalendar(fixture67(), opts)
    .scenarios.seedsExcludedOrRefused;
  assert.deepStrictEqual(s.monthlyDue, { "2027-01": 10,
    "2027-02": 9, "2027-03": 7, "2027-04": 6, "2027-05": 13,
    "2027-06": 17 });
  assert.deepStrictEqual(s.cumulativeEffectiveSupply,
    { "2027-01": 10, "2027-02": 19, "2027-03": 26, "2027-04": 32,
      "2027-05": 45, "2027-06": 62 });
  assert.strictEqual(s.totalDueJanJun2027, 62);
  assert.strictEqual(s.dueOnOrBefore2027_03_17, 25);
  assert.strictEqual(s.gate20.voidBuffer, 5);
  assert.strictEqual(s.gate20.earliestNthDue,
    "2027-03-13T23:00:00.000Z");
  assert.strictEqual(s.gate50.voidBuffer, 12);
  assert.strictEqual(s.gate50.earliestNthDue,
    "2027-06-06T23:59:00.000Z");
  assert.strictEqual(s.hypothetical, false);
});

test("seeds owner-decided countable (hypothetical): monthly Feb10/Mar9 by deadline, buffers 8/15, earliest 20th due 2027-02-28 checkable 2027-03-01, 50th 2027-06-02", () => {
  const s = computeGateBCalendar(fixture67(), opts)
    .scenarios.seedsOwnerDecidedCountable;
  /* Deadline-month basis. B32 published Feb 9 / Mar 10, which is
   * S1 bucketed by its 2027-03-01 check month; B35 does not
   * reproduce that mix (see doc discrepancy section). */
  assert.deepStrictEqual(s.monthlyDue, { "2027-01": 10,
    "2027-02": 10, "2027-03": 9, "2027-04": 6, "2027-05": 13,
    "2027-06": 17 });
  assert.strictEqual(s.totalDueJanJun2027, 65);
  assert.strictEqual(s.dueOnOrBefore2027_03_17, 28);
  assert.strictEqual(s.gate20.voidBuffer, 8);
  assert.strictEqual(s.gate20.earliestNthDue,
    "2027-02-28T23:59:59.000Z");
  assert.strictEqual(s.gate20.earliestNthCheckable,
    "2027-03-01T17:59:20.000Z");
  assert.strictEqual(s.gate50.voidBuffer, 15);
  assert.strictEqual(s.gate50.earliestNthDue,
    "2027-06-02T23:59:00.000Z");
  assert.strictEqual(s.hypothetical, true);
  assert.strictEqual(s.refusedCounted, 4);
  assert.strictEqual(s.countableOutsideJanJun2027, 1); // Mission003
});

test("source-ineligible never counts, even resolved; owner-excluded never counts", () => {
  const records = fixture67();
  const uk = records.find((r) => r.id === "UK-warmest-2026");
  uk.status = "resolved"; uk.outcome = true;
  uk.resolvedAt = "2026-12-28T00:00:00Z";
  const r = computeGateBCalendar(records, opts);
  assert.strictEqual(r.resolved.resolvedNeverCountable, 1);
  assert.strictEqual(r.resolved.resolvedNScorable, 0);
  assert.strictEqual(
    r.scenarios.seedsOwnerDecidedCountable.monthlyDue["2027-01"], 10);
  const excluded = computeGateBCalendar(one(
    { category: "owner-excluded" }), opts);
  assert.strictEqual(excluded.partition.ownerExcluded, 1);
  assert.strictEqual(excluded.scenarios
    .seedsOwnerDecidedCountable.totalDueJanJun2027, 0);
});

test("void/tie never inflate supply or resolved N; resolved counts once", () => {
  const base = [
    { id: "a", category: "scorable", deadline: "2027-01-10T00:00:00Z",
      lockedAt: "2026-12-27T00:00:00Z", status: "resolved",
      outcome: true, resolvedAt: "2026-12-28T00:00:00Z" },
    { id: "b", category: "scorable", deadline: "2027-01-11T00:00:00Z",
      lockedAt: "2026-12-27T00:00:00Z", resolution: "void",
      resolvedAt: "2026-12-28T00:00:00Z" },
    { id: "c", category: "scorable", deadline: "2027-01-12T00:00:00Z",
      lockedAt: "2026-12-27T00:00:00Z", resolution: "tie",
      resolvedAt: "2026-12-28T00:00:00Z" },
    { id: "d", category: "scorable", deadline: "2027-01-13T00:00:00Z",
      lockedAt: "2026-12-27T00:00:00Z", status: "locked" },
  ];
  const r = computeGateBCalendar(base, opts);
  const s = r.scenarios.seedsExcludedOrRefused;
  assert.strictEqual(r.resolved.resolvedNScorable, 1);
  assert.strictEqual(r.resolved.voidTieNScorable, 2);
  assert.strictEqual(s.monthlyDue["2027-01"], 4);
  assert.strictEqual(s.monthlyEffectiveSupply["2027-01"], 2);
  assert.strictEqual(s.voidTieExcludedFromSupply, 2);
  assert.strictEqual(s.gate20.voidBuffer, 2 - 20);
  assert.strictEqual(s.gate20.shortfall, 18);
  assert.strictEqual(s.gate20.earliestNthDue, null);
});

test("undecided seed at/past deadline drops out of hypothetical scenario", () => {
  const later = { asOf: "2027-03-01T00:00:00Z",
    now: "2027-03-01T12:00:00Z" };
  const s = computeGateBCalendar(fixture67(), later)
    .scenarios.seedsOwnerDecidedCountable;
  assert.strictEqual(s.refusedExpiredNotCountable, 1); // S1
  assert.strictEqual(s.refusedCounted, 3);
  assert.strictEqual(s.monthlyDue["2027-02"], 9);
  assert.strictEqual(s.gate20.voidBuffer, 7);
});

test("classification derives from both ledger schemas, conflicts refused", () => {
  const ledgerShape = one({ category: undefined,
    comparatorProbability: 0.5, tieRule: "tie rule text",
    voidRule: "void rule text" });
  delete ledgerShape[0].category;
  assert.strictEqual(computeGateBCalendar(ledgerShape, opts)
    .partition.scorable, 1);
  assert.throws(() => computeGateBCalendar(one(
    { brierEligible: false }), opts), /conflicts/);
  assert.throws(() => computeGateBCalendar(one(
    { category: undefined, scorable: "yes" }), opts), /boolean/);
  const unknown = one({}); delete unknown[0].category;
  assert.throws(() => computeGateBCalendar(unknown, opts),
    /classification unknown/);
});

test("fail-closed: duplicates, malformed, impossible and bare-local dates", () => {
  assert.throws(() => computeGateBCalendar(
    [...one(), ...one()], opts), /duplicate record id/);
  assert.throws(() => computeGateBCalendar([], opts), /non-empty/);
  assert.throws(() => computeGateBCalendar(one(
    { deadline: "2027-02-30T00:00:00Z" }), opts), /malformed/);
  assert.throws(() => computeGateBCalendar(one(
    { deadline: "2027-02-01T00:00:00" }), opts), /malformed/);
  assert.throws(() => computeGateBCalendar(one(
    { deadline: "not-a-date" }), opts), /malformed/);
  assert.throws(() => computeGateBCalendar([null], opts),
    /must be an object/);
  assert.strictEqual(parseIsoStrict("2027-02-29T00:00:00Z"), null);
  assert.notStrictEqual(parseIsoStrict("2028-02-29T00:00:00Z"), null);
});

test("fail-closed: backdated asOf, future asOf, lock on/after deadline", () => {
  assert.throws(() => computeGateBCalendar(fixture67(),
    { asOf: "2026-12-26T00:00:00Z", now: opts.now }),
    /lockedAt is after asOf/);
  assert.throws(() => computeGateBCalendar(one(),
    { asOf: "2027-01-01T00:00:00Z", now: opts.now }),
    /future-dated/);
  assert.throws(() => computeGateBCalendar(one(
    { lockedAt: "2027-02-01T00:00:00Z" }), opts),
    /on\/after its deadline/);
  assert.throws(() => computeGateBCalendar(one(), {}), /asOf/);
});

test("fail-closed: resolution without resolvedAt, conflicts, future resolution", () => {
  assert.throws(() => computeGateBCalendar(one(
    { status: "resolved", outcome: true }), opts), /no resolvedAt/);
  assert.throws(() => computeGateBCalendar(one(
    { status: "locked", outcome: true,
      resolvedAt: "2026-12-28T00:00:00Z" }), opts), /conflicting/);
  assert.throws(() => computeGateBCalendar(one(
    { status: "resolved", outcome: false,
      resolvedAt: "2027-01-01T00:00:00Z" }), opts),
    /resolvedAt is after asOf/);
  assert.throws(() => computeGateBCalendar(one(
    { resolvedAt: "2026-12-28T00:00:00Z" }), opts),
    /unresolved record carries resolvedAt/);
});

test("deterministic: input order does not change the calendar", () => {
  const a = computeGateBCalendar(fixture67(), opts);
  const b = computeGateBCalendar(fixture67().reverse(), opts);
  assert.deepStrictEqual(a, b);
});

test("CLI: computes from a records file, refuses without --as-of, never prints claim text", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b35-"));
  const file = path.join(dir, "records.json");
  fs.writeFileSync(file, JSON.stringify({ records: fixture67() }));
  const tool = path.join(__dirname, "..", "tools",
    "gate-b-calendar.js");
  const ok = spawnSync(process.execPath,
    [tool, "--as-of", AS_OF, file], { encoding: "utf8" });
  assert.strictEqual(ok.status, 0, ok.stderr);
  const report = JSON.parse(ok.stdout);
  assert.strictEqual(report.partition.total, 67);
  assert.ok(!ok.stdout.includes(SECRET));
  const noAsOf = spawnSync(process.execPath, [tool, file],
    { encoding: "utf8" });
  assert.strictEqual(noAsOf.status, 1);
  assert.match(noAsOf.stderr, /--as-of/);
  const missing = spawnSync(process.execPath,
    [tool, "--as-of", AS_OF, path.join(dir, "nope.json")],
    { encoding: "utf8" });
  assert.strictEqual(missing.status, 1);
});
