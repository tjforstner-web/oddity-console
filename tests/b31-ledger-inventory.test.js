"use strict";
/* B31: unified prediction-ledger inventory/reconciliation.
 * Synthetic ledgers only — real ledger records stay workspace-only
 * and are never committed or read by this suite. */
const test = require("node:test"), assert = require("node:assert");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { spawnSync } = require("node:child_process");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const { inventoryLedgers } = require("../tools/ledger-inventory.js");

const NOW = "2026-12-26T22:30:00Z";
const SECRET = "SECRET-PROPOSITION-TEXT-9f3k";
function draft(over) {
  const passage = "Primary source states the measured value and reporting date";
  return Object.assign({
    id: "pred-b31-1",
    proposition: SECRET + " measured value exceeds 10 by 2027-03-01",
    resolutionTest: "Official dataset value for 2027-02 exceeds 10; tie at exactly 10 counts false",
    sourceOfTruth: "Official dataset first release",
    deadline: "2027-03-01T00:00:00Z", timezone: "UTC",
    tieRule: "tie=false",
    voidRule: "void only if dataset discontinued before deadline (pre-registered)",
    subject: "science", probability: 0.7, comparatorProbability: 0.5,
    counterSearch: "Searched for contradicting primary measurements and corrections; none found",
    independenceRoots: ["official-dataset"], notAlreadyResolved: true,
    duplicateCheck: "passed",
    evidence: [{ passage, source: "Official dataset", url: "https://example.test/data",
      retrievedAt: "2026-12-26T12:00:00Z", locator: "table 1",
      passageSha256: ce.passageHash(passage) }],
  }, over || {});
}
function chain(n, prefix) {
  const recs = []; let prev = "GENESIS";
  for (let i = 0; i < n; i++) {
    const r = pl.lockPrediction(draft({
      id: prefix + "-" + i,
      proposition: SECRET + " value " + prefix + " exceeds " + (10 + i) + " by 2027-03-01",
      deadline: "2027-03-0" + (1 + i) + "T00:00:00Z",
    }), prev, { now: NOW });
    recs.push(r); prev = r.hash;
  }
  return recs;
}
function tmpFiles(map) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b31-"));
  const out = {};
  for (const [name, content] of Object.entries(map)) {
    out[name] = path.join(dir, name);
    fs.writeFileSync(out[name],
      typeof content === "string" ? content : JSON.stringify(content));
  }
  return out;
}

test("valid single chain: counts, head, ranges, unique eligible, resolved N=0", () => {
  const recs = chain(3, "a");
  const f = tmpFiles({ "one.json": { records: recs } });
  const r = inventoryLedgers([f["one.json"]]);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.totals.records, 3);
  assert.strictEqual(r.totals.uniqueEligible, 3);
  assert.strictEqual(r.totals.resolvedN, 0);
  assert.strictEqual(r.totals.chains, 1);
  assert.strictEqual(r.files[0].headPrefix, recs[2].hash.slice(0, 16));
  assert.strictEqual(r.files[0].anchor, "GENESIS");
  assert.strictEqual(r.files[0].deadline.earliest, "2027-03-01T00:00:00Z");
  assert.strictEqual(r.chains[0].verifyOk, true);
});

test("linked tranches: continuation resolved by head linkage, order-independent", () => {
  const recs = chain(5, "b");
  const f = tmpFiles({
    "first.json": { records: recs.slice(0, 2) },
    "second.json": { prevLedgerHead: recs[1].hash, records: recs.slice(2) },
  });
  const r = inventoryLedgers([f["second.json"], f["first.json"]]);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.totals.chains, 1);
  assert.strictEqual(r.totals.uniqueEligible, 5);
  assert.deepStrictEqual(r.linkage, [{ from: "first.json", to: "second.json", linked: true }]);
  assert.strictEqual(r.chains[0].verifyOk, true);
  assert.strictEqual(r.chains[0].headPrefix, recs[4].hash.slice(0, 16));
});

test("disjoint GENESIS chains: two chains, no linkage, still countable", () => {
  const f = tmpFiles({
    "x.json": { records: chain(2, "x") },
    "y.json": { records: chain(2, "y") },
  });
  const r = inventoryLedgers([f["x.json"], f["y.json"]]);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.totals.chains, 2);
  assert.deepStrictEqual(r.linkage, []);
  assert.strictEqual(r.totals.uniqueEligible, 4);
});

test("broken chain refused: tampered record fails, nothing countable", () => {
  const recs = chain(3, "c").map((r) => Object.assign({}, r));
  recs[1].probability = 0.99;
  const f = tmpFiles({ "bad.json": { records: recs } });
  const r = inventoryLedgers([f["bad.json"]]);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.totals.uniqueEligible, null);
  assert.strictEqual(r.totals.resolvedN, null);
  assert.ok(r.errors.some((e) => /hash mismatch/.test(e)));
  assert.strictEqual(r.totals.records, 3, "counts still reported, never zeroed");
});

test("tranche without predecessor refused, not treated as fresh chain", () => {
  const recs = chain(4, "d");
  const f = tmpFiles({ "tail.json": { prevLedgerHead: recs[1].hash, records: recs.slice(2) } });
  const r = inventoryLedgers([f["tail.json"]]);
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.some((e) => /no supplied predecessor/.test(e)));
  assert.strictEqual(r.totals.uniqueEligible, null);
});

test("prevLedgerHead mismatch refused", () => {
  const recs = chain(3, "e");
  const f = tmpFiles({
    "first.json": { records: recs.slice(0, 1) },
    "second.json": { prevLedgerHead: "0".repeat(64), records: recs.slice(1) },
  });
  const r = inventoryLedgers([f["first.json"], f["second.json"]]);
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.some((e) => /prevLedgerHead does not match/.test(e)));
});

test("duplicate prediction id across files detected, nothing countable", () => {
  const a = chain(2, "dup");
  const bRec = pl.lockPrediction(draft({ id: "dup-0",
    proposition: SECRET + " entirely different claim about rainfall totals" }),
    "GENESIS", { now: NOW });
  const f = tmpFiles({ "a.json": { records: a }, "b.json": { records: [bRec] } });
  const r = inventoryLedgers([f["a.json"], f["b.json"]]);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.duplicates.ids.length, 1);
  assert.strictEqual(r.duplicates.ids[0].key, "dup-0");
  assert.strictEqual(r.totals.uniqueIds, 2);
  assert.strictEqual(r.totals.uniqueEligible, null);
});

test("duplicate proposition under different ids detected by hash, text never echoed", () => {
  const a = chain(1, "p");
  const bRec = pl.lockPrediction(draft({ id: "p-other",
    proposition: a[0].proposition.toUpperCase() }), "GENESIS", { now: NOW });
  const f = tmpFiles({ "a.json": { records: a }, "b.json": { records: [bRec] } });
  const r = inventoryLedgers([f["a.json"], f["b.json"]]);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.duplicates.propositions.length, 1);
  assert.deepStrictEqual(r.duplicates.propositions[0].ids, ["p-0", "p-other"]);
  assert.ok(!JSON.stringify(r).includes(SECRET), "proposition text must never be echoed");
  assert.ok(!JSON.stringify(r).toLowerCase().includes(SECRET.toLowerCase()));
});

test("malformed, unreadable, empty and wrong-schema files throw (never zero)", () => {
  const f = tmpFiles({
    "junk.json": "{not json",
    "empty.json": { records: [] },
    "wrong.json": { predictions: [{ id: "S1" }] },
    "missing-field.json": { records: [{ id: "x" }] },
  });
  assert.throws(() => inventoryLedgers([f["junk.json"]]), /malformed JSON/);
  assert.throws(() => inventoryLedgers([f["empty.json"]]), /empty/);
  assert.throws(() => inventoryLedgers([f["wrong.json"]]), /no records array/);
  assert.throws(() => inventoryLedgers([f["missing-field.json"]]), /missing string field/);
  assert.throws(() => inventoryLedgers([path.join(os.tmpdir(), "b31-does-not-exist.json")]),
    /unreadable/);
  assert.throws(() => inventoryLedgers([]), /at least one/);
});

test("resolved N counts only via existing scoreResolved rules when map supplied", () => {
  const recs = chain(3, "r");
  const f = tmpFiles({ "one.json": { records: recs } });
  const resolutions = {};
  resolutions[recs[0].id] = { outcome: 1, executedCheck: true, recordHash: recs[0].hash,
    resolvedAt: "2027-03-05T00:00:00Z", checkSource: "Official dataset first release" };
  resolutions[recs[1].id] = { outcome: 0, executedCheck: false, recordHash: recs[1].hash,
    resolvedAt: "2027-03-05T00:00:00Z", checkSource: "Official dataset first release" };
  const r = inventoryLedgers([f["one.json"]],
    { resolutions, scoreOpts: { now: "2027-03-06T00:00:00Z" } });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.totals.resolvedN, 1, "unexecuted check must not count");
  assert.strictEqual(r.totals.resolutionsSupplied, true);
});

test("CLI: exit 0 on valid, 1 on broken/malformed, content never printed", () => {
  const good = chain(2, "cli");
  const bad = chain(2, "clibad").map((r) => Object.assign({}, r));
  bad[0].probability = 0.11;
  const f = tmpFiles({
    "good.json": { records: good },
    "bad.json": { records: bad },
    "junk.json": "nope",
  });
  const tool = path.join(__dirname, "..", "tools", "ledger-inventory.js");
  const okRun = spawnSync(process.execPath, [tool, f["good.json"]], { encoding: "utf8" });
  assert.strictEqual(okRun.status, 0);
  assert.strictEqual(JSON.parse(okRun.stdout).totals.uniqueEligible, 2);
  assert.ok(!okRun.stdout.includes(SECRET));
  const badRun = spawnSync(process.execPath, [tool, f["bad.json"]], { encoding: "utf8" });
  assert.strictEqual(badRun.status, 1);
  assert.strictEqual(JSON.parse(badRun.stdout).ok, false);
  assert.ok(!badRun.stdout.includes(SECRET));
  const junkRun = spawnSync(process.execPath, [tool, f["junk.json"]], { encoding: "utf8" });
  assert.strictEqual(junkRun.status, 1);
  assert.match(junkRun.stderr, /refused/);
  assert.strictEqual(junkRun.stdout, "");
});

test("B31 doc pins the reconciled counts and the 58-vs-54 accounting", () => {
  const doc = fs.readFileSync(
    path.join(__dirname, "..", "docs", "ledger-inventory-b31.md"), "utf8");
  for (const needle of [
    "54", "19cbf15b4ca6bd70", "resolved N=0", "brierEligible",
    "Mission003", "57", "gate50", "IMPLEMENTED-UNVERIFIED",
  ]) assert.ok(doc.includes(needle), "doc must mention " + needle);
});
