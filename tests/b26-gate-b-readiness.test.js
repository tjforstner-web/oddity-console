"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/gate-b-readiness-b26.md"), "utf8");

// Due counts per date across all 58 eligible (54 workspace + 4 prior),
// as verified read-only 2026-12-27. Dates/counts only, no claim content.
const DUE = {
  "2027-01-05": 1, "2027-01-06": 1, "2027-01-18": 1, "2027-01-20": 1,
  "2027-01-22": 1, "2027-01-27": 2, "2027-01-28": 1, "2027-01-30": 1,
  "2027-01-31": 1, "2027-02-04": 1, "2027-02-08": 1, "2027-02-09": 1,
  "2027-02-15": 1, "2027-03-01": 1, "2027-03-13": 1, "2027-03-14": 1,
  "2027-03-15": 2, "2027-03-18": 2, "2027-03-31": 1, "2027-04-12": 1,
  "2027-04-18": 1, "2027-04-21": 1, "2027-04-25": 1, "2027-04-29": 2,
  "2027-05-02": 1, "2027-05-05": 1, "2027-05-07": 3, "2027-05-08": 1,
  "2027-05-09": 1, "2027-05-13": 2, "2027-05-16": 2, "2027-05-24": 1,
  "2027-05-31": 1, "2027-06-02": 2, "2027-06-03": 1, "2027-06-06": 2,
  "2027-06-07": 1, "2027-06-14": 1, "2027-06-20": 1, "2027-06-22": 1,
  "2027-06-23": 1, "2027-06-30": 7,
};
const dates = Object.keys(DUE).sort();
const cumBy = (d) => dates.filter((x) => x <= d)
  .reduce((a, x) => a + DUE[x], 0);
const nthDue = (n) => dates.find((d) => cumBy(d) >= n);

test("B26 calendar arithmetic: 58 total, monthly and cumulative", () => {
  assert.strictEqual(Object.values(DUE).reduce((a, b) => a + b, 0), 58);
  const monthly = {};
  for (const d of dates) monthly[d.slice(0, 7)] =
    (monthly[d.slice(0, 7)] || 0) + DUE[d];
  assert.deepStrictEqual(monthly, {
    "2027-01": 10, "2027-02": 4, "2027-03": 8,
    "2027-04": 6, "2027-05": 13, "2027-06": 17,
  });
  assert.deepStrictEqual(
    ["2027-01-31", "2027-02-28", "2027-03-31",
     "2027-04-30", "2027-05-31", "2027-06-30"].map(cumBy),
    [10, 14, 22, 28, 41, 58]);
  for (const d of dates) assert.ok(doc.includes(d), "doc lists " + d);
  assert.ok(doc.includes("10 + 4 + 8 + 6 + 13 + 17 = 58"));
  assert.ok(doc.includes("Jan 9, Feb 4, Mar 5, Apr 6, May 13, Jun 17 = 54"));
});

test("B26 gate20/gate50 buffers and earliest-resolution dates", () => {
  assert.strictEqual(58 - 20, 38);
  assert.strictEqual(58 - 50, 8);
  assert.strictEqual(54 - 50, 4);
  assert.strictEqual(nthDue(20), "2027-03-18");
  assert.strictEqual(cumBy("2027-03-15"), 19);
  assert.strictEqual(cumBy("2027-03-18"), 21);
  assert.strictEqual(nthDue(50), "2027-06-22");
  assert.strictEqual(cumBy("2027-06-20"), 49);
  assert.strictEqual(cumBy("2027-06-23"), 51);
  assert.strictEqual(cumBy("2027-06-30"), 58);
  for (const s of ["Resolved **0/20**", "Resolved **0/50**",
    "58 − 20 = 38", "58 − 50 = 8", "≤8 of 58", "≥9 voids",
    "2027-03-18", "2027-06-22", "2027-06-23", "2027-06-30"])
    assert.ok(doc.includes(s), "doc pins " + s);
});

test("B26 verified counts: cohort, queue, ledgers, resolved N=0", () => {
  assert.strictEqual(5 + 13 + 14 + 14 + 8, 54);
  assert.strictEqual(54 + 4, 58);
  assert.strictEqual(45 + 3, 48);
  assert.strictEqual(60 - 45, 15);
  assert.strictEqual(48 - 45, 3);
  for (const s of ["45/60 included, 3 excluded",
    "queue **54\ndraft-awaiting-Tyson**", "58 eligible locked",
    "resolved\nN=0**", "verifyLedger", "0 errors, 0 warnings",
    "3.8/5", "frozen grader is unchanged"])
    assert.ok(doc.includes(s), "doc pins " + JSON.stringify(s));
});

test("B26 cohort deadline, next checks, labeller blocker, no-action", () => {
  const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;
  assert.strictEqual(days("2026-12-27", "2027-02-15"), 50);
  assert.strictEqual(days("2026-12-27", "2027-01-05"), 9);
  for (const s of ["2027-02-15", "50 days", "not met, not yet missed",
    "2027-01-05", "2027-01-06T12:00:00Z", "2027-01-18T15:00:00Z",
    "Labellers unsecured — BLOCKED (owner)",
    "none were contacted in B26",
    "Not pushed, not deployed, nothing published",
    "Gate B NOT ready"])
    assert.ok(doc.includes(s), "doc pins " + s);
});
