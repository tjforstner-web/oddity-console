"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const doc = fs.readFileSync(path.join(root,
  "docs/prediction-lock-candidates-b23.md"), "utf8");

const rows = doc.split("\n")
  .map(l => l.match(/^\| (\d+) \| (.+) \| ([\d.]+) \| ([\d.]+) \| (\d{4}-\d{2}-\d{2}T[\d:]+Z) \| (\w+) \| (.+) \|$/))
  .filter(Boolean)
  .map(m => ({ n: +m[1], proposition: m[2], p: +m[3], comp: +m[4],
               deadline: m[5], domain: m[6], source: m[7] }));

test("B23 status pinned: 8 buffer locks, 58 eligible, N=0, rating frozen", () => {
  assert.match(doc, /\*\*8 additional predictions locked\*\*/);
  assert.match(doc, /\*\*58 eligible locked,\s+resolved N=0\*\*/);
  assert.match(doc, /58 locked\s+is not 58 resolved/);
  assert.match(doc, /absorb up to 8 voids/);
  assert.match(doc, /voids beyond 8 reopen the\s+shortfall/);
  assert.match(doc, /Rating remains \*\*3\.8\/5\*\*/);
  assert.match(doc, /Nothing here scores, resolves, publishes or deploys/);
  assert.match(doc, /verifyLedger` ok, 54 records, no errors\/warnings/);
  assert.match(doc, /prediction-ledger-b23-2026-12-27\.json/);
  assert.match(doc, /not committed; this doc is the committed audit trail/);
  assert.ok(!/gate50 (is )?(met|reached|achieved)/i.test(doc));
  assert.ok(!/4\.5\/5 (is )?(achieved|earned|awarded)/i.test(doc));
});

test("B23 table: exactly 8 locks, all deadlines Apr-Jun 2027", () => {
  assert.strictEqual(rows.length, 8);
  assert.deepStrictEqual(rows.map(r => r.n), [1, 2, 3, 4, 5, 6, 7, 8]);
  for (const r of rows) {
    assert.ok(r.deadline >= "2027-04-01" && r.deadline <= "2027-06-30T23:59:59Z",
      r.proposition + " deadline " + r.deadline);
  }
  const months = {};
  rows.forEach(r => { const k = r.deadline.slice(0, 7); months[k] = (months[k] || 0) + 1; });
  assert.deepStrictEqual(months, { "2027-04": 1, "2027-05": 4, "2027-06": 3 });
  assert.match(doc, /Apr 2027 deadlines: 1/);
  assert.match(doc, /May 2027 deadlines: 4/);
  assert.match(doc, /Jun 2027 deadlines: 3/);
});

test("B23 comparators anchored, anti-farming band, p below comparator", () => {
  for (const r of rows) {
    assert.ok(r.comp >= 0.11 && r.comp <= 0.80, r.proposition);
    assert.notStrictEqual(r.comp, 0.5, "never default 0.50: " + r.proposition);
    assert.ok(r.p < r.comp, "p below comparator: " + r.proposition);
    assert.ok(r.p >= 0.02 && r.p <= 0.98);
  }
  assert.match(doc, /never a default\s+0\.50/);
  assert.match(doc, /none is >=0\.90 or <=0\.10/);
  assert.match(doc, /Sabalenka had\s+moved 20% to 16%/);
  assert.match(doc, /not reused stale/);
});

test("B23 non-macro buffer, domain spread and correlation caps declared", () => {
  const domains = {};
  rows.forEach(r => { domains[r.domain] = (domains[r.domain] || 0) + 1; });
  assert.deepStrictEqual(domains, { health: 1, sports: 3, business: 1,
    politics: 1, culture: 1, technology: 1 });
  assert.ok(Object.keys(domains).length >= 6, "at least six domains");
  assert.ok(!("money" in domains) && !("economy" in domains),
    "zero macro domains in B23");
  assert.match(doc, /macro cluster in B23 is\s+0\/8/);
  assert.match(doc, /macro cluster is 11\/58 \(19\.0%\)/);
  assert.match(doc, /Sports is 3\/8 in B23 and 13\/58 cumulative\s+\(22\.4%\)/);
  assert.ok(13 / 58 <= 0.25, "cumulative sports share within 25% cap");
  assert.match(doc, /58 locked is not 58 independent bets/);
  assert.match(doc, /Scheffler PGA with the B20 Scheffler Masters lock/);
  assert.match(doc, /Gemini Krypton with the B22 GPT-7 and Claude 6 locks/);
});

test("B23 per-lock provenance complete for all 8", () => {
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
    assert.match(s, /retrievedAt 2026-12-27T09:50:00\.000Z/);
    assert.match(s, /https?:\/\/[^\s,]+/);
  }
  assert.match(doc, /exact search-index\s+excerpts retrieved 2026-12-27/);
  assert.match(doc, /excerpt-level\s+provenance is weaker than full-page capture/);
});

test("B23 hash chain endpoints pinned", () => {
  assert.match(doc,
    /prev head `3a393530648968216f6c6ef4e54da9b13905eaeb65916609228e925bbaa24b07`/);
  assert.match(doc,
    /new head\s+`19cbf15b4ca6bd70db88914c32e6b7f69d16b40adf26d5004436ff857e6189f1`/);
});

test("B23 rejected candidates and gate50 arithmetic honest", () => {
  assert.match(doc, /Blocked \/ rejected candidates \(not locked\)/);
  assert.match(doc, /Tyran Stokes NBA draft #1[\s\S]{0,300}outside the Apr-Jun window/);
  assert.match(doc, /already locked in B20;\s+duplicate propositions refused/);
  assert.match(doc, /B19 criteria\s+remain DRAFT/);
  assert.match(doc, /Resolved N\s+remains 0/);
  assert.match(doc, /does not move the 3\.8\/5 rating/);
});
