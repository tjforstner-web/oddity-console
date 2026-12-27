"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const doc = fs.readFileSync(path.join(root,
  "docs/prediction-lock-candidates-b20.md"), "utf8");
const register = fs.readFileSync(path.join(root,
  "docs/architecture/MILESTONE-REGISTER.md"), "utf8");

// Locked-predictions table rows: | # | proposition | p | comp | deadline | domain | source |
const rows = doc.split("\n")
  .map(l => l.match(/^\| (\d+) \| (.+) \| ([\d.]+) \| ([\d.]+) \| (\d{4}-\d{2}-\d{2}T[\d:]+Z) \| (\w+) \| (.+) \|$/))
  .filter(Boolean)
  .map(m => ({ n: +m[1], proposition: m[2], p: +m[3], comp: +m[4],
               deadline: m[5], domain: m[6], source: m[7] }));

test("B20 status pinned: 14 new locks, 36 eligible, N=0, rating frozen", () => {
  assert.match(doc, /\*\*14 additional predictions locked\*\*/);
  assert.match(doc, /\*\*36 eligible locked,\s+resolved N=0\*\*/);
  assert.match(doc, /36 locked is not 50 resolved/);
  assert.match(doc, /Rating remains\s+\*\*3\.8\/5\*\*/);
  assert.match(doc, /Nothing here scores, resolves, publishes or deploys/);
  assert.match(doc, /verifyLedger` ok, 32 records, no errors\/warnings/);
  assert.match(doc, /prediction-ledger-b20-2026-12-27\.json/);
  assert.match(doc, /not committed; this doc is the committed audit trail/);
  // No attainment claim
  assert.ok(!/gate50 (is )?(met|reached|achieved)/i.test(doc));
  assert.ok(!/4\.5\/5 (is )?(achieved|earned|awarded)/i.test(doc));
});

test("B20 table: exactly 14 locks, all deadlines Apr-Jun 2027", () => {
  assert.strictEqual(rows.length, 14);
  assert.deepStrictEqual(rows.map(r => r.n),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  for (const r of rows) {
    assert.ok(r.deadline >= "2027-04-01" && r.deadline <= "2027-06-30T23:59:59Z",
      r.proposition + " deadline " + r.deadline);
  }
  const months = {};
  rows.forEach(r => { const k = r.deadline.slice(0, 7); months[k] = (months[k] || 0) + 1; });
  assert.deepStrictEqual(months, { "2027-04": 4, "2027-05": 3, "2027-06": 7 });
  assert.match(doc, /Apr 2027 deadlines: 4/);
  assert.match(doc, /May 2027 deadlines: 3/);
  assert.match(doc, /Jun 2027 deadlines: 7/);
});

test("B20 comparators anchored, anti-farming band, p below comparator", () => {
  for (const r of rows) {
    assert.ok(r.comp >= 0.11 && r.comp <= 0.80, r.proposition);
    assert.notStrictEqual(r.comp, 0.5, "never default 0.50: " + r.proposition);
    assert.ok(r.p < r.comp, "p below comparator: " + r.proposition);
    assert.ok(r.p >= 0.02 && r.p <= 0.98);
  }
  assert.match(doc, /never a default 0\.50/);
  assert.match(doc, /none is >=0\.90 or <=0\.10/);
  assert.match(doc, /Le Pen winning the presidency \(~0\.86 model\)/);
});

test("B20 domain spread and correlation caps declared", () => {
  const domains = {};
  rows.forEach(r => { domains[r.domain] = (domains[r.domain] || 0) + 1; });
  assert.deepStrictEqual(domains, { politics: 2, sports: 4, economy: 1,
    money: 2, culture: 2, technology: 1, science: 2 });
  assert.ok(Object.keys(domains).length >= 6, "at least six domains");
  assert.match(doc, /macro cluster in B20 is\s+US GDP \+ ECB \+ Bank of Canada = 3\/14 \(21%/);
  assert.match(doc, /Cumulatively the macro cluster\s+is 11\/36 \(31%\)/);
  assert.match(doc, /remaining >=14 locks needed for gate50 must be\s+non-macro/);
  assert.match(doc, /36 locked is not\s+36 independent bets/);
  assert.match(doc, /Alcaraz\s+French Open with the B16 Alcaraz Australian Open lock/);
});

test("B20 per-lock provenance complete for all 14", () => {
  const sections = doc.split(/^### pred-/m).slice(1);
  assert.strictEqual(sections.length, 14);
  for (const s of sections) {
    for (const k of ["Proposition:", "Comparator derivation:",
                     "Probability rationale:", "Resolution test:",
                     "Source of truth:", "Tie rule:", "Void rule:",
                     "Counter-search:", "Independence roots:",
                     "Record hash:", "Evidence:"]) {
      assert.ok(s.includes(k), k + " missing in " + s.slice(0, 60));
    }
    assert.match(s, /passageSha256 `[0-9a-f]{64}`/);
    assert.match(s, /retrievedAt 2026-12-27T09:22:00\.000Z/);
    assert.match(s, /https?:\/\/[^\s,]+/);
  }
  assert.match(doc, /exact search-index\s+excerpts retrieved 2026-12-27/);
  assert.match(doc, /excerpt-level provenance is weaker than full-page\s+capture/);
});

test("B20 hash chain endpoints pinned", () => {
  assert.match(doc,
    /prev head `e3391af01fcc941fcea49cc81d58a61763e31e98f5ff925ac383b7e85fcf4241`/);
  assert.match(doc,
    /new head\s+`1d55806610ebb678d7768d9db8eba32cef2e5d7c942e3c20b51c276f366ed41b`/);
});

test("B20 rejected candidates and gate50 arithmetic honest", () => {
  assert.match(doc, /Blocked \/ rejected candidates \(not locked\)/);
  assert.match(doc, /NVIDIA Q1 FY28[\s\S]{0,200}correlation cap/);
  assert.match(doc, /Fed June 2027 decision[\s\S]{0,200}no honest single comparator/);
  assert.match(doc, /at\s+least 14 more locks \(plus void buffer\)/);
  assert.match(doc, /B19 criteria remain DRAFT/);
  assert.match(doc, /Resolved N remains 0/);
});

test("B20 register row: 36 eligible, N=0, rating frozen, B8 unchanged", () => {
  const b20 = register.split("\n").find(l => l.startsWith("| B20 |"));
  assert.ok(b20, "B20 row exists");
  assert.match(b20, /14 new locks Apr-Jun 2027/);
  assert.match(b20, /total eligible 36, resolved N=0/);
  assert.match(b20, /rating 3\.8\/5/);
  assert.match(b20, /no deploy\/publish\/resolution/);
  const b8 = register.split("\n").find(l => l.startsWith("| B8 |"));
  assert.ok(b8 && b8.includes("NOT STARTED"), "B8 unchanged");
});
