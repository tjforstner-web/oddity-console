"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const doc = fs.readFileSync(path.join(root,
  "docs/prediction-resolution-readiness.md"), "utf8");
const b16 = fs.readFileSync(path.join(root,
  "docs/prediction-lock-candidates-b16.md"), "utf8");

// Schedule table rows: | n | date | origin | proposition | source |
function rows() {
  return doc.split("\n")
    .map(l => l.match(/^\| (\d+) \| (?:by )?(\d{4}-\d{2}-\d{2}) \| (P|D26|B16) \| (.+) \| (.+) \|$/))
    .filter(Boolean)
    .map(m => ({ n: +m[1], date: m[2], origin: m[3],
      proposition: m[4], source: m[5] }));
}

test("B18 packet: 22 eligible locked, resolved N=0, rating unchanged", () => {
  assert.ok(doc.includes("22 eligible locked predictions, resolved N=0"));
  assert.ok(doc.includes("4 + 5 + 13 = 22"));
  assert.ok(doc.includes("Rating remains 3.8/5"));
  assert.ok(!doc.includes("9 eligible locked"),
    "stale B15 count must not survive");
  assert.match(doc, /Nothing in this\s+packet resolves, scores, publishes, or excludes/);
});

test("B18 schedule table has exactly 22 chronological rows, origins 4/5/13", () => {
  const r = rows();
  assert.equal(r.length, 22);
  assert.deepEqual(r.map(x => x.n),
    Array.from({ length: 22 }, (_, i) => i + 1));
  const dates = r.map(x => x.date);
  assert.deepEqual(dates, [...dates].sort(), "chronological");
  assert.equal(r.filter(x => x.origin === "P").length, 4);
  assert.equal(r.filter(x => x.origin === "D26").length, 5);
  assert.equal(r.filter(x => x.origin === "B16").length, 13);
  // Monthly counts Jan 10 / Feb 4 / Mar 8
  assert.equal(r.filter(x => x.date.startsWith("2027-01")).length, 10);
  assert.equal(r.filter(x => x.date.startsWith("2027-02")).length, 4);
  assert.equal(r.filter(x => x.date.startsWith("2027-03")).length, 8);
  assert.ok(doc.includes("January 10, February 4, March 8"));
  for (const x of r) assert.ok(x.source.trim().length > 3, x.n);
});

test("B18 gate20 arithmetic: 20th resolution earliest 2027-03-18, buffer 2", () => {
  const r = rows();
  assert.equal(r[18].date, "2027-03-15"); // 19th due
  assert.equal(r[19].date, "2027-03-18"); // 20th due
  assert.ok(doc.includes("19 by\n2027-03-15") || doc.includes("19 by"));
  assert.ok(doc.includes("buffer is\nexactly 2 voids/ties") ||
    doc.includes("exactly 2 voids/ties"));
  assert.match(doc, /third void\/tie makes gate20\s+unreachable/);
});

test("B18 every B16 lock appears with its B16 deadline date", () => {
  // B16 summary table deadlines (date part) must all be in the schedule
  const deadlines = [...b16.matchAll(/\| (2027-\d{2}-\d{2})T[\d:]+Z \|/g)]
    .map(m => m[1]);
  assert.equal(deadlines.length, 13, "13 B16 deadlines parsed");
  const sched = rows().filter(x => x.origin === "B16").map(x => x.date);
  assert.deepEqual([...sched].sort(), [...deadlines].sort());
  for (const name of ["Eurostat", "INEC", "ONS", "Bank of Japan", "BEA",
    "Australian Open", "Bank of England", "Recording Academy",
    "Reserve Bank of Australia", "NVIDIA", "Estonia National Electoral",
    "Six Nations", "Academy official"])
    assert.ok(doc.includes(name), name);
});

test("B18 prior + Dec 26 locks retained with sources", () => {
  for (const s of ["2027-01-05", "UK warmest 2026", "2027-01-18",
    "Statistics Canada", "2027-01-27", "Bank of Canada",
    "Federal Reserve", "2027-02-14", "Super Bowl LXI", "2027-03-01",
    "BTC", "2027-03-18", "MetaMask", "MH370", "2027-03-31",
    "Copernicus"])
    assert.ok(doc.includes(s), s);
});

test("B18 correlation caveat: clusters named, no independence claim", () => {
  assert.ok(doc.includes("22 locked is not 22 independent bets"));
  assert.match(doc, /effective independent sample is smaller than 22/);
  for (const s of ["UK inflation", "Global energy/inflation factor",
    "five central-bank", "8 of 22 in one macro cluster", "US macro",
    "Awards sentiment", "idiosyncratic"])
    assert.ok(doc.includes(s), s);
  assert.match(doc, /no independence or significance claim/);
});

test("B18 no selective exclusion rules pinned", () => {
  assert.ok(doc.includes("No selective exclusion"));
  for (const s of ["Counts must sum to 22",
    "never a void reason", "unresolved-due",
    "never count\n  toward resolved N",
    "never dropped for being overdue",
    "No post-hoc redefinition",
    "cannot backfill voids"])
    assert.ok(doc.includes(s), s);
});

test("B18 executed-check procedure pinned", () => {
  for (const s of ["verifyLedger", "hash match",
    "Fetch the source of truth directly", "retrievedAt",
    "SHA-256 of the passage", "Duplicate\n   overwrite is refused",
    "operator\n   self-attested unless independently reproduced",
    "Same-model agreement is not corroboration", "unanchored",
    "comparator locked at prediction time",
    "Nothing auto-publishes"])
    assert.ok(doc.includes(s), s);
  assert.match(doc, /scheduled date without an executed check is never/);
});
