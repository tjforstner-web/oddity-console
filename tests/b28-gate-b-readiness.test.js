"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/gate-b-readiness-b28.md"), "utf8").replace(/\s+/g, " ");

// Counts from the 2026-12-27 scheduled-job reports (morning scan +
// cohort logger), as supplied for B28. Counts only, no claim content.
const B26 = { included: 45, excluded: 3, queue: 54, locked: 58, resolved: 0 };
const B28 = { included: 51, excluded: 3, queue: 60, locked: 58, resolved: 0 };
const TARGET = 60, MAX_N = 84, MINIMUM = 48, CAP_PER_DAY = 6, DS08 = 50;
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;

test("B28 deltas: cohort +6 included, queue 54->60, predictions flat", () => {
  assert.strictEqual(B28.included - B26.included, 6);
  assert.strictEqual(B28.excluded - B26.excluded, 0);
  assert.strictEqual(B28.included + B28.excluded, 54); // intake records
  assert.strictEqual(B28.queue - B26.queue, 6);
  assert.strictEqual(B28.locked, 58);
  assert.strictEqual(B28.resolved, 0);
  for (const s of ["51/60 included, 3 excluded", "54 → 60",
    "feeds **6/6**", "expiry archived **0**", "chain re-verified",
    "**0 unlogged**", "58 eligible locked, resolved N=0",
    "Gate B NOT ready", "3.8/5 frozen",
    "frozen grader is unchanged"])
    assert.ok(doc.includes(s), "doc pins " + s);
});

test("B28 cohort: 9 to target, 48-minimum met 50 days early", () => {
  assert.strictEqual(TARGET - B28.included, 9);
  assert.strictEqual(B28.included / TARGET, 0.85);
  assert.ok(B28.included >= MINIMUM);
  assert.strictEqual(B28.included - MINIMUM, 3);
  assert.strictEqual(days("2026-12-27", "2027-02-15"), 50);
  assert.strictEqual(MAX_N - TARGET, 24);
  for (const s of ["85% of target", "60 − 51 = 9",
    "48-case minimum is met", "51 − 48 = 3",
    "50 days before its deadline", "84 − 60 = 24"])
    assert.ok(doc.includes(s), "doc pins " + s);
});

test("B28 earliest-to-60: ceil(9/6)=2 scan days, 2026-12-29 bound", () => {
  const need = TARGET - B28.included;
  assert.strictEqual(Math.ceil(need / CAP_PER_DAY), 2);
  assert.strictEqual(B28.included + CAP_PER_DAY, 57); // best after 1 day
  assert.ok(B28.included + CAP_PER_DAY < TARGET);
  // Two full days intake <=12 records; >=9 included => <=3 exclusions,
  // and each day must contribute >=3 (2 + 6 = 8 < 9).
  assert.strictEqual(2 * CAP_PER_DAY - need, 3);
  assert.ok(2 + CAP_PER_DAY < need);
  assert.strictEqual(days("2026-12-27", "2026-12-29"), 2);
  for (const s of ["ceil(9/6) = **2 scan days minimum**",
    "51 → 57 at best", "**2026-12-29**", "at most **3 exclusions**",
    "not a commitment"])
    assert.ok(doc.includes(s), "doc pins " + s);
});

test("B28 stop-at-60 + blind extension check rule", () => {
  for (const s of ["intake stops when the 60th included case is recorded",
    "mid-batch if necessary",
    "counts-only blind extension check before unblinding",
    "must not be based on labels, results or arm performance",
    "is not automatic on reaching 60",
    "60 included is the final cohort N",
    "Continued queue drafts do not extend the cohort"])
    assert.ok(doc.includes(s), "doc pins " + s);
});

test("B28 queue 60 DS-08: 10 over, net -11 to clear, expiry offset 0", () => {
  assert.strictEqual(B28.queue - DS08, 10);
  assert.strictEqual(B26.queue - DS08, 4); // already escalated at B26
  assert.strictEqual(B28.queue - (DS08 - 1), 11); // net reduction to 49
  assert.strictEqual(B28.queue + 6, 66);
  for (const s of ["DS-08 escalates at **≥50**", "at **60 it is 10 over**",
    "60 − 50 = 10", "net reduction of **11**", "60 → 49",
    "expiry provided **zero offset**",
    "separate ledgers",
    "must therefore not be assumed when the cohort reaches 60",
    "human-publication gate is unchanged",
    "not 60 decisions"])
    assert.ok(doc.includes(s), "doc pins " + s);
});

test("B28 unchanged gates, labeller blocker, no-action limits", () => {
  assert.strictEqual(58 - 20, 38);
  assert.strictEqual(58 - 50, 8);
  assert.strictEqual(days("2026-12-27", "2027-01-05"), 9);
  for (const s of ["resolved **0/20** and **0/50**",
    "58 − 20 = 38", "58 − 50 = 8", "≤8 of 58",
    "2027-03-18", "2027-06-22", "2027-01-05",
    "Labellers unsecured — BLOCKED (owner)",
    "None were contacted in B28",
    "**Gate A** conditional fail (A6/A7/A8)",
    "queue and cohort claim content was not inspected in B28",
    "Not pushed, not deployed, nothing published"])
    assert.ok(doc.includes(s), "doc pins " + s);
});
