"use strict";
/* B33: seed-scoring guard + decision-pack pins.
 * Synthetic records only — real seed records stay workspace-only
 * and are never committed or read by this suite. */
const test = require("node:test"), assert = require("node:assert");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { spawnSync } = require("node:child_process");
const { guardScoring, assessRecord } = require("../tools/seed-scoring-guard.js");

const NOW = "2026-12-28T12:00:00Z";
const SECRET = "SECRET-CLAIM-TEXT-7q2m";
function seed(over) {
  /* Shape mirrors the resolution-ledger-v1 defect: no comparator,
   * no tie/void rules. */
  return Object.assign({
    id: "SYNTH-SEED-1",
    claim: SECRET + " event happens by the deadline",
    score: 44, brierEligible: true,
    gradedAt: "2026-12-17T17:48:07Z",
    dueAt: "2027-02-28T23:59:59Z",
    status: "pending", outcome: null,
  }, over || {});
}
function complete(over) {
  return Object.assign(seed(), {
    id: "SYNTH-COMPLETE-1",
    comparatorProbability: 0.5,
    tieRule: "tie=false at exactly the threshold value",
    voidRule: "void only if the source is discontinued (pre-registered)",
    deadline: "2027-02-28T23:59:59Z",
  }, over || {});
}
function decision(over) {
  return Object.assign({
    id: "SYNTH-SEED-1",
    option: "exclude",
    decidedBy: "owner",
    decidedAt: "2026-12-28T00:00:00Z",
    disclosure: "Prospective owner decision recorded 2026-12-28; " +
      "not part of the original Dec 17 lock",
  }, over || {});
}
const opts = { now: NOW };

test("seed lacking comparator/tie/void with no decision is refused, fields named", () => {
  const r = guardScoring([seed()], null, opts);
  assert.strictEqual(r.ok, false);
  assert.deepStrictEqual(r.scorable, []);
  assert.strictEqual(r.counts.refused, 1);
  assert.deepStrictEqual(r.refused[0].missing,
    ["comparatorProbability", "tieRule", "voidRule"]);
  assert.match(r.refused[0].errors[0], /no owner decision/);
  assert.ok(!JSON.stringify(r).includes(SECRET), "claim text never echoed");
});

test("complete locked record is scorable as-is, no decision needed", () => {
  const r = guardScoring([complete()], null, opts);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.scorable, ["SYNTH-COMPLETE-1"]);
  assert.strictEqual(r.records[0].basis, "locked-fields");
});

test("owner exclude decision accounts the seed but never makes it scorable", () => {
  const r = guardScoring([seed()], [decision()], opts);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.excluded, ["SYNTH-SEED-1"]);
  assert.deepStrictEqual(r.scorable, []);
  assert.strictEqual(r.records[0].brierScorable, false);
});

test("prospective comparator with derivation and rules is scorable, disclosed basis", () => {
  const r = guardScoring([seed()], [decision({
    option: "prospective-comparator",
    comparatorProbability: 0.31,
    comparatorDerivation: "Published base rate from the named external " +
      "dataset, retrieved 2026-12-28, midpoint of the two cited models",
    tieRule: "tie=false at exactly the threshold value",
    voidRule: "void only if the source is discontinued (pre-registered)",
  })], opts);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.scorable, ["SYNTH-SEED-1"]);
  assert.strictEqual(r.records[0].basis, "owner-decision-prospective-comparator");
  assert.strictEqual(r.records[0].effectiveComparator, 0.31);
});

test("prospective comparator without derivation or rules is refused", () => {
  const noDerivation = guardScoring([seed()], [decision({
    option: "prospective-comparator", comparatorProbability: 0.31,
    tieRule: "tie=false at exactly the threshold value",
    voidRule: "void only if the source is discontinued (pre-registered)",
  })], opts);
  assert.strictEqual(noDerivation.ok, false);
  assert.ok(noDerivation.refused[0].errors.some((e) => /comparatorDerivation/.test(e)));

  const noRules = guardScoring([seed()], [decision({
    option: "prospective-comparator", comparatorProbability: 0.31,
    comparatorDerivation: "Published base rate from the named external " +
      "dataset, retrieved 2026-12-28, midpoint of the two cited models",
  })], opts);
  assert.strictEqual(noRules.ok, false);
  assert.ok(noRules.refused[0].errors.some((e) => /tieRule/.test(e)));
  assert.ok(noRules.refused[0].errors.some((e) => /voidRule/.test(e)));
});

test("fixed-0.50 requires exactly 0.5 plus tie/void rules", () => {
  const okRun = guardScoring([seed()], [decision({
    option: "fixed-0.50",
    tieRule: "tie=false at exactly the threshold value",
    voidRule: "void only if the source is discontinued (pre-registered)",
  })], opts);
  assert.strictEqual(okRun.ok, true);
  assert.strictEqual(okRun.records[0].effectiveComparator, 0.5);

  const wrong = guardScoring([seed()], [decision({
    option: "fixed-0.50", comparatorProbability: 0.44,
    tieRule: "tie=false at exactly the threshold value",
    voidRule: "void only if the source is discontinued (pre-registered)",
  })], opts);
  assert.strictEqual(wrong.ok, false);
  assert.ok(wrong.refused[0].errors.some((e) => /exactly 0\.5/.test(e)));
});

test("decision on/after the deadline is refused (no reconstruction after resolution)", () => {
  for (const decidedAt of ["2027-02-28T23:59:59Z", "2027-03-01T00:00:00Z"]) {
    const r = guardScoring([seed()], [decision({ decidedAt })],
      { now: "2027-03-02T00:00:00Z" });
    assert.strictEqual(r.ok, false, decidedAt);
    assert.ok(r.refused[0].errors.some((e) => /on\/after the record deadline/.test(e)));
  }
});

test("future-dated, non-owner and undisclosed decisions are refused", () => {
  const future = guardScoring([seed()],
    [decision({ decidedAt: "2027-01-15T00:00:00Z" })], opts);
  assert.strictEqual(future.ok, false);
  assert.ok(future.refused[0].errors.some((e) => /future-dated/.test(e)));

  const agent = guardScoring([seed()],
    [decision({ decidedBy: "agent" })], opts);
  assert.strictEqual(agent.ok, false);
  assert.ok(agent.refused[0].errors.some((e) => /decidedBy/.test(e)));

  const silent = guardScoring([seed()],
    [decision({ disclosure: "ok" })], opts);
  assert.strictEqual(silent.ok, false);
  assert.ok(silent.refused[0].errors.some((e) => /disclosure/.test(e)));
});

test("decision targeting a complete record is refused (no override / post-hoc exclusion)", () => {
  const r = guardScoring([complete()],
    [decision({ id: "SYNTH-COMPLETE-1" })], opts);
  assert.strictEqual(r.ok, false);
  assert.ok(r.refused[0].errors.some((e) => /locked fields govern/.test(e)));
});

test("decision may fill missing fields only; overriding a carried field is refused", () => {
  const partial = seed({ tieRule: "tie=false at exactly the threshold value" });
  const override = guardScoring([partial], [decision({
    option: "prospective-comparator", comparatorProbability: 0.31,
    comparatorDerivation: "Published base rate from the named external " +
      "dataset, retrieved 2026-12-28, midpoint of the two cited models",
    tieRule: "tie=true instead, changed later",
    voidRule: "void only if the source is discontinued (pre-registered)",
  })], opts);
  assert.strictEqual(override.ok, false);
  assert.ok(override.refused[0].errors.some((e) => /override locked tieRule/.test(e)));

  const fillOnly = guardScoring([partial], [decision({
    option: "prospective-comparator", comparatorProbability: 0.31,
    comparatorDerivation: "Published base rate from the named external " +
      "dataset, retrieved 2026-12-28, midpoint of the two cited models",
    voidRule: "void only if the source is discontinued (pre-registered)",
  })], opts);
  assert.strictEqual(fillOnly.ok, true);
  assert.deepStrictEqual(fillOnly.records[0].missing,
    ["comparatorProbability", "voidRule"]);
});

test("out-of-band comparator counts as missing and cannot be papered over", () => {
  const bad = seed({ comparatorProbability: 0.995,
    tieRule: "tie=false at exactly the threshold value",
    voidRule: "void only if the source is discontinued (pre-registered)" });
  const bare = assessRecord(bad, undefined, opts);
  assert.deepStrictEqual(bare.missing, ["comparatorProbability"]);
  assert.strictEqual(bare.brierScorable, false);
  const papered = guardScoring([bad], [decision({
    option: "prospective-comparator", comparatorProbability: 0.31,
    comparatorDerivation: "Published base rate from the named external " +
      "dataset, retrieved 2026-12-28, midpoint of the two cited models",
  })], opts);
  assert.strictEqual(papered.ok, false);
  assert.ok(papered.refused[0].errors.some(
    (e) => /override locked comparatorProbability/.test(e)));
});

test("duplicate ids, duplicate decisions and unknown-id decisions fail closed", () => {
  const dupRecords = guardScoring([seed(), seed()], [decision()], opts);
  assert.strictEqual(dupRecords.ok, false);
  assert.ok(dupRecords.errors.some((e) => /duplicate record id/.test(e)));

  assert.throws(
    () => guardScoring([seed()], [decision(), decision()], opts),
    /duplicate decision/);

  const unknown = guardScoring([seed()],
    [decision(), decision({ id: "SYNTH-OTHER" })], opts);
  assert.strictEqual(unknown.ok, false);
  assert.ok(unknown.errors.some((e) => /unknown record id/.test(e)));

  assert.throws(() => guardScoring([], null, opts), /non-empty/);
  assert.throws(() => guardScoring([seed()], "exclude please", opts),
    /refused decisions/);
});

test("mixed set: complete + excluded + undecided seed is not ok until decided", () => {
  const records = [complete(), seed(),
    seed({ id: "SYNTH-SEED-2", dueAt: "2027-03-17T23:59:59Z" })];
  const partial = guardScoring(records, [decision()], opts);
  assert.strictEqual(partial.ok, false);
  assert.deepStrictEqual(partial.counts,
    { records: 3, scorable: 1, excluded: 1, ineligible: 0, refused: 1 });
  const full = guardScoring(records,
    [decision(), decision({ id: "SYNTH-SEED-2" })], opts);
  assert.strictEqual(full.ok, true);
  assert.deepStrictEqual(full.counts,
    { records: 3, scorable: 1, excluded: 2, ineligible: 0, refused: 0 });
});

test("CLI: exit 1 undecided, 0 with recorded exclude decision, claim never printed", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b33-"));
  const recordsFile = path.join(dir, "records.json");
  const decisionFile = path.join(dir, "decision.json");
  const junkFile = path.join(dir, "junk.json");
  /* predictions-array shape = resolution-ledger-v1; decision dates
   * are in the past relative to any run after 2026-12-28. */
  fs.writeFileSync(recordsFile, JSON.stringify({ predictions: [seed()] }));
  fs.writeFileSync(decisionFile, JSON.stringify({ decisions: [decision()] }));
  fs.writeFileSync(junkFile, "{not json");
  const tool = path.join(__dirname, "..", "tools", "seed-scoring-guard.js");

  const undecided = spawnSync(process.execPath, [tool, recordsFile],
    { encoding: "utf8" });
  assert.strictEqual(undecided.status, 1);
  assert.strictEqual(JSON.parse(undecided.stdout).ok, false);
  assert.ok(!undecided.stdout.includes(SECRET));

  const decided = spawnSync(process.execPath,
    [tool, "--decision", decisionFile, recordsFile], { encoding: "utf8" });
  assert.strictEqual(decided.status, 0);
  assert.deepStrictEqual(JSON.parse(decided.stdout).excluded, ["SYNTH-SEED-1"]);
  assert.ok(!decided.stdout.includes(SECRET));

  const junk = spawnSync(process.execPath, [tool, junkFile],
    { encoding: "utf8" });
  assert.strictEqual(junk.status, 1);
  assert.match(junk.stderr, /refused/);
  assert.strictEqual(junk.stdout, "");
});

test("B33 doc pins options, recommendation, decision form and deadlines", () => {
  const doc = fs.readFileSync(
    path.join(__dirname, "..", "docs", "seed-scoring-decision-b33.md"), "utf8");
  for (const needle of [
    "S1", "S3", "S4", "0.44", "0.49",
    "Exclude from Brier N", "Prospective comparator", "fixed 0.50",
    "recommended", "B33 DECISION: S1/S3/S4 = EXCLUDE | PROSPECTIVE | FIXED-0.50",
    "2027-02-28T23:59:59Z", "2027-03-17T23:59:59Z",
    "No backdated transcription", "Mission003",
    "3.8/5 frozen", "resolved N=0", "IMPLEMENTED-UNVERIFIED",
    "tools/seed-scoring-guard.js",
  ]) assert.ok(doc.includes(needle), "doc must mention " + needle);
});
