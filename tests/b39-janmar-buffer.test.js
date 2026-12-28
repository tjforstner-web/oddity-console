"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const doc = fs.readFileSync(path.join(root,
  "docs/prediction-lock-candidates-b39.md"), "utf8");

const rows = doc.split("\n")
  .map(l => l.match(/^\| (\d+) \| (.+) \| ([\d.]+) \| ([\d.]+) \| (\d{4}-\d{2}-\d{2}T[\d:]+Z) \| (\w+) \| (.+) \|$/))
  .filter(Boolean)
  .map(m => ({ n: +m[1], proposition: m[2], p: +m[3], comp: +m[4],
               deadline: m[5], domain: m[6], source: m[7] }));

test("B39 status pinned: 7 Jan-Mar locks, 73 eligible, N=0, rating frozen", () => {
  assert.match(doc, /\*\*7 additional predictions locked\*\*/);
  assert.match(doc, /verifyLedger` ok, 69 records, no errors\/warnings, 0 duplicate/);
  assert.match(doc, /73 eligible locked is not 73 resolved/);
  assert.match(doc, /Rating remains \*\*3\.8\/5\*\*/);
  assert.match(doc, /Nothing here scores, resolves, publishes or deploys/);
  assert.match(doc, /prediction-ledger-b39-2026-12-28\.json/);
  assert.match(doc, /not committed; this doc is the committed audit trail/);
  assert.match(doc, /Resolved N remains 0/);
  assert.match(doc, /Same-model\s+locking is not independent verification/);
  assert.ok(!/gate(20|50) (is )?(met|reached|achieved)/i.test(doc));
  assert.ok(!/4\.5\/5 (is )?(achieved|earned|awarded)/i.test(doc));
});

test("B39 table: exactly 7 locks, all deadlines 1 Feb-17 Mar 2027", () => {
  assert.strictEqual(rows.length, 7);
  assert.deepStrictEqual(rows.map(r => r.n), [1, 2, 3, 4, 5, 6, 7]);
  for (const r of rows) {
    assert.ok(r.deadline >= "2027-01-31" && r.deadline <= "2027-03-17T23:59:59Z",
      r.proposition + " deadline " + r.deadline);
  }
  const months = {};
  rows.forEach(r => { const k = r.deadline.slice(0, 7); months[k] = (months[k] || 0) + 1; });
  assert.deepStrictEqual(months, { "2027-02": 2, "2027-03": 5 });
});

test("B39 comparators anchored, anti-farming band, p meaningfully below", () => {
  for (const r of rows) {
    assert.ok(r.comp >= 0.11 && r.comp <= 0.80, r.proposition);
    assert.notStrictEqual(r.comp, 0.5, "never default 0.50: " + r.proposition);
    assert.ok(r.p < r.comp, "p below comparator: " + r.proposition);
    const gap = r.comp - r.p;
    assert.ok(gap >= 0.04 && gap <= 0.09, "gap 0.04-0.09: " + r.proposition);
    assert.ok(r.p >= 0.02 && r.p <= 0.98);
  }
  assert.match(doc, /never a default\s+0\.50/);
  assert.match(doc, /none is >=0\.90 or <=0\.10/);
  assert.match(doc, /disclosed\s+midpoint rather than the friendlier number/);
});

test("B39 non-macro, domain spread and correlation caps declared", () => {
  const domains = {};
  rows.forEach(r => { domains[r.domain] = (domains[r.domain] || 0) + 1; });
  assert.deepStrictEqual(domains, { business: 1, culture: 1, technology: 1,
    science: 1, sports: 1, health: 1, politics: 1 });
  assert.ok(Object.keys(domains).length >= 7, "at least seven domains");
  assert.ok(!("money" in domains) && !("economy" in domains),
    "zero macro domains in B39");
  assert.match(doc, /macro cluster in B39 is\s+0\/7/);
  assert.match(doc, /macro\s+cluster is 11\/73 \(15\.1%\)/);
  assert.match(doc, /Sports is 1\/7 in B39 and 16\/73 cumulative \(21\.9%\)/);
  assert.ok(16 / 73 <= 0.25 && 11 / 73 <= 0.25, "shares within 25% cap");
  assert.match(doc, /73 locked is not 73\s+independent bets/);
  assert.match(doc, /Ireland Six Nations with the B16 France Six Nations lock/);
  assert.match(doc, /RAYE Record of the Year with the B16 ROSALÍA Album of the Year\s+lock/);
});

test("B39 per-lock provenance complete for all 7", () => {
  const sections = doc.split(/^### pred-/m).slice(1);
  assert.strictEqual(sections.length, 7);
  for (const s of sections) {
    for (const k of ["Proposition:", "Comparator derivation:",
                     "Probability rationale:", "Resolution test:",
                     "Source of truth:", "Tie rule:", "Void rule:",
                     "Counter-search:", "Independence roots:",
                     "Record hash:", "Evidence:"]) {
      assert.ok(s.includes(k), k + " missing in " + s.slice(0, 60));
    }
    assert.match(s, /passageSha256 `[0-9a-f]{64}`/);
    assert.match(s, /retrievedAt 2026-12-28T06:10:00\.000Z/);
    assert.match(s, /https?:\/\/[^\s,]+/);
  }
  assert.match(doc, /exact search-index\s+excerpts retrieved 2026-12-28/);
  assert.match(doc, /excerpt-level provenance is weaker than\s+full-page capture/);
});

test("B39 hash chain endpoints pinned to B32 head", () => {
  assert.match(doc,
    /prev head `611892916263d38c2a8ed808d5d0d88ee56cc4b2e519353588e10eba0984b2c0`/);
  assert.match(doc,
    /new head\s+`9d99deccf09025dd0a0b02fa4e44c06977bbe2af8e66fa7902ad3e8dbf95d2d3`/);
});

test("B39 gate arithmetic pinned (B38 Option A baseline + buffer)", () => {
  assert.match(doc, /\| Eligible locked total \| 66 \| \*\*73\*\* \|/);
  assert.match(doc, /\| Effective supply due Jan–Jun 2027 \| 57 \| \*\*64\*\* \|/);
  assert.match(doc, /\| Effective supply due on\/before 2027-03-17 \| 21 \| \*\*28\*\* \|/);
  assert.match(doc, /\| gate20 void buffer in that window \| 1 \| \*\*8\*\* \|/);
  assert.match(doc, /\| gate50 void buffer \(Jan–Jun window\) \| 7 \| \*\*14\*\* \|/);
  assert.match(doc, /gate20 earliest possible 20th due \| 2027-03-15 \| \*\*2027-03-13\*\*/);
  assert.match(doc, /gate50 earliest possible 50th due \| 2027-06-23 \| \*\*2027-06-03\*\*/);
  assert.match(doc, /Jan 7, Feb 10, Mar 11, Apr 6,\s+May 13, Jun 17 = 64/);
  assert.strictEqual(7 + 10 + 11 + 6 + 13 + 17, 64);
  assert.strictEqual(64 - 50, 14);
  assert.strictEqual(28 - 20, 8);
  assert.match(doc, /B37 Option A decision remains Tyson's and unrecorded/);
  assert.match(doc, /Gate A remains CONDITIONAL FAIL and Gate B FAIL\/BLOCKED/);
});

test("B39 rejected candidates honest", () => {
  assert.match(doc, /Blocked \/ rejected candidates \(not locked\)/);
  assert.match(doc, /Julianne Moore[\s\S]{0,200}rejected as farming/);
  assert.match(doc, /already locked in B16;\s+duplicate/);
  assert.match(doc, /B19 criteria remain DRAFT/);
  assert.match(doc, /does not move the 3\.8\/5 rating/);
});
