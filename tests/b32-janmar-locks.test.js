"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const doc = fs.readFileSync(path.join(root,
  "docs/prediction-lock-candidates-b32.md"), "utf8");

const rows = doc.split("\n")
  .map(l => l.match(/^\| (\d+) \| (.+) \| ([\d.]+) \| ([\d.]+) \| (\d{4}-\d{2}-\d{2}T[\d:]+Z) \| (\w+) \| (.+) \|$/))
  .filter(Boolean)
  .map(m => ({ n: +m[1], proposition: m[2], p: +m[3], comp: +m[4],
               deadline: m[5], domain: m[6], source: m[7] }));

test("B32 status pinned: 8 Jan-Mar locks, 66 eligible, N=0, rating frozen", () => {
  assert.match(doc, /\*\*8 additional predictions locked\*\*/);
  assert.match(doc, /verifyLedger` ok, 62 records, no errors\/warnings/);
  assert.match(doc, /66 eligible locked is not 66 resolved/);
  assert.match(doc, /Rating remains \*\*3\.8\/5\*\*/);
  assert.match(doc, /Nothing here scores, resolves, publishes or deploys/);
  assert.match(doc, /prediction-ledger-b32-2026-12-28\.json/);
  assert.match(doc, /not committed; this doc is the committed audit trail/);
  assert.match(doc, /Resolved N remains 0/);
  assert.ok(!/gate(20|50) (is )?(met|reached|achieved)/i.test(doc));
  assert.ok(!/4\.5\/5 (is )?(achieved|earned|awarded)/i.test(doc));
});

test("B32 table: exactly 8 locks, all deadlines 31 Jan-17 Mar 2027", () => {
  assert.strictEqual(rows.length, 8);
  assert.deepStrictEqual(rows.map(r => r.n), [1, 2, 3, 4, 5, 6, 7, 8]);
  for (const r of rows) {
    assert.ok(r.deadline >= "2027-01-06" && r.deadline <= "2027-03-17T23:59:59Z",
      r.proposition + " deadline " + r.deadline);
  }
  const months = {};
  rows.forEach(r => { const k = r.deadline.slice(0, 7); months[k] = (months[k] || 0) + 1; });
  assert.deepStrictEqual(months, { "2027-01": 1, "2027-02": 5, "2027-03": 2 });
});

test("B32 comparators anchored, anti-farming band, p meaningfully below", () => {
  for (const r of rows) {
    assert.ok(r.comp >= 0.11 && r.comp <= 0.80, r.proposition);
    assert.notStrictEqual(r.comp, 0.5, "never default 0.50: " + r.proposition);
    assert.ok(r.p < r.comp, "p below comparator: " + r.proposition);
    assert.ok(r.comp - r.p >= 0.04, "meaningful gap: " + r.proposition);
    assert.ok(r.p >= 0.02 && r.p <= 0.98);
  }
  assert.match(doc, /never a default\s+0\.50/);
  assert.match(doc, /none is >=0\.90 or <=0\.10/);
  assert.match(doc, /disclosed\s+midpoint rather than the friendlier number/);
});

test("B32 non-macro, domain spread and correlation caps declared", () => {
  const domains = {};
  rows.forEach(r => { domains[r.domain] = (domains[r.domain] || 0) + 1; });
  assert.deepStrictEqual(domains, { sports: 2, technology: 1, science: 1,
    business: 1, health: 1, culture: 1, politics: 1 });
  assert.ok(Object.keys(domains).length >= 7, "at least seven domains");
  assert.ok(!("money" in domains) && !("economy" in domains),
    "zero macro domains in B32");
  assert.match(doc, /macro cluster in B32 is\s+0\/8/);
  assert.match(doc, /macro\s+cluster is 11\/66 \(16\.7%\)/);
  assert.match(doc, /Sports is 2\/8 in B32 and 15\/66 cumulative \(22\.7%\)/);
  assert.ok(15 / 66 <= 0.25 && 11 / 66 <= 0.25, "shares within 25% cap");
  assert.match(doc, /66 locked is not 66\s+independent bets/);
  assert.match(doc, /49ers Super Bowl with\s+the Dec 26 NFC-wins-Super-Bowl lock/);
  assert.match(doc, /Nolan Best Director with\s+the B16 Odyssey Best Picture lock/);
});

test("B32 per-lock provenance complete for all 8", () => {
  const sections = doc.split(/^### pred-/m).slice(1);
  assert.strictEqual(sections.length, 8);
  for (const s of sections) {
    for (const k of ["Proposition:", "Comparator derivation:",
                     "Probability rationale:", "Resolution test:",
                     "Source of truth:", "Tie rule:", "Void rule:",
                     "Counter-search:", "Independence roots:",
                     "Record hash:", "Evidence:"]) {
      assert.ok(s.includes(k), k + " missing in " + s.slice(0, 60));
    }
    assert.match(s, /passageSha256 `[0-9a-f]{64}`/);
    assert.match(s, /retrievedAt 2026-12-28T05:34:00\.000Z/);
    assert.match(s, /https?:\/\/[^\s,]+/);
  }
  assert.match(doc, /exact search-index\s+excerpts retrieved 2026-12-28/);
  assert.match(doc, /excerpt-level provenance is weaker than\s+full-page capture/);
});

test("B32 hash chain endpoints pinned to B23 head", () => {
  assert.match(doc,
    /prev head `19cbf15b4ca6bd70db88914c32e6b7f69d16b40adf26d5004436ff857e6189f1`/);
  assert.match(doc,
    /new head\s+`611892916263d38c2a8ed808d5d0d88ee56cc4b2e519353588e10eba0984b2c0`/);
});

test("B32 corrected gate arithmetic pinned (B31 baseline + buffer)", () => {
  assert.match(doc, /\| Eligible locked total \| 58 \| \*\*66\*\* \|/);
  assert.match(doc, /\| Eligible supply due Jan–Jun 2027 \| 57 \| \*\*65\*\* \|/);
  assert.match(doc, /\| Supply due on\/before 2027-03-17 \| 20 \| \*\*28\*\* \|/);
  assert.match(doc, /\| gate20 void buffer in that window \| 0 \| \*\*8\*\* \|/);
  assert.match(doc, /\| gate50 void buffer \(Jan–Jun window\) \| 7 \| \*\*15\*\* \|/);
  assert.match(doc, /20 by 2027-03-13/);
  assert.match(doc, /gate50 earliest 50th due moves to 2027-06-02/);
  assert.match(doc, /Jan 10, Feb 9, Mar 10, Apr 6,\s+May 13, Jun 17 = 65/);
  assert.strictEqual(10 + 9 + 10 + 6 + 13 + 17, 65);
  assert.strictEqual(65 - 50, 15);
  assert.strictEqual(28 - 20, 8);
  assert.match(doc, /S1\/S3\/S4 comparator\/tie\/void rules remain an owner decision/);
  assert.match(doc, /nothing here backdates or transcribes rules for them/);
  assert.match(doc, /Gate A remains CONDITIONAL FAIL and Gate B FAIL\/BLOCKED/);
});

test("B32 rejected candidates honest", () => {
  assert.match(doc, /Blocked \/ rejected candidates \(not locked\)/);
  assert.match(doc, /Ulixacaltamide[\s\S]{0,200}rejected as\s+farming/);
  assert.match(doc, /already locked in B16; duplicate/);
  assert.match(doc, /B19 criteria remain DRAFT/);
  assert.match(doc, /does not move the 3\.8\/5 rating/);
});
