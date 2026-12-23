/* Evidence foundation + integrity benchmark (2026-12-23).
   Scoring frozen: grader outputs must be unchanged; evidence state
   and priority never alter a score. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const store = new Map();
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const ef = require("../site/assets/evidence-foundation.js");
const grader = require("../site/assets/grader.js");
const learning = require("../site/assets/learning.js");
const meta = { subject: "science", source: "reporting", corroboration: 1, extraordinary: "ordinary", flags: [] };

test("benchmark: negated/conflicting claims distinguished in record, grader frozen disclosed", () => {
  const a = ef.createClaimRecord({ claim: "Water boils at 100C at sea level" });
  const b = ef.createClaimRecord({ claim: "Water does not boil at 100C at sea level" });
  assert.strictEqual(a.stance, "positive");
  assert.strictEqual(b.stance, "negative");
  // Frozen grader still content-blind — disclosed, not hidden:
  assert.strictEqual(grader.grade({ claim: a.originalClaim, ...meta }).score,
                     grader.grade({ claim: b.originalClaim, ...meta }).score);
});
test("benchmark: paraphrase atoms, compound split, unverifiable state", () => {
  const c = ef.createClaimRecord({ claim: "Rates rose 2% in 2026 and unemployment fell to 4%" });
  assert.ok(c.atoms.length >= 2);
  const u = ef.createClaimRecord({ claim: "Something secret will happen soon" });
  assert.strictEqual(u.evidenceState, "not-investigated");
  assert.ok(u.priority.total < c.priority.total);
});
test("benchmark: syndicated corroboration collapses to one independent root", () => {
  const r = ef.createClaimRecord({ claim: "X will exceed 5 by 2027",
    sources: [
      { id: "wire", url: "https://wire.example/a", stance: "supporting" },
      { id: "copy1", url: "https://a.example/a", syndicatedFrom: "wire", stance: "supporting" },
      { id: "copy2", url: "https://b.example/a", derivedFrom: "copy1", stance: "supporting" },
      { id: "same-url", url: "https://wire.example/a/", stance: "supporting" },
    ],
    investigation: { searched: true, query: "x", counterSearched: true, counterQuery: "x false" } });
  assert.strictEqual(r.independence.rawSourceCount, 4);
  assert.strictEqual(r.independence.independentBase, 1);
  assert.strictEqual(r.evidenceState, "supported");
  assert.strictEqual(ef.validateClaimRecord(r).ok, true);
});
test("benchmark: counter-evidence and no-support states distinct from not-investigated", () => {
  const contra = ef.createClaimRecord({ claim: "Y happened in 2026",
    sources: [{ id: "p", url: "https://p.example", stance: "contradicting" }],
    investigation: { searched: true, query: "y", counterSearched: true, counterQuery: "y" } });
  assert.strictEqual(contra.evidenceState, "investigated-contradictory");
  const none = ef.createClaimRecord({ claim: "Y happened in 2026",
    investigation: { searched: true, query: "y" } });
  assert.strictEqual(none.evidenceState, "investigated-no-support");
  const bare = ef.createClaimRecord({ claim: "Y happened in 2026",
    investigation: { searched: true } });
  assert.strictEqual(bare.evidenceState, "not-investigated"); // bare boolean is not a search
  const noCounter = ef.createClaimRecord({ claim: "Y happened in 2026",
    sources: [{ id: "p", url: "https://p.example", stance: "supporting" }],
    investigation: { searched: true, query: "y" } });
  assert.strictEqual(noCounter.evidenceState, "insufficient-evidence"); // no supported without counter-search
});
test("benchmark: ghost parent and duplicate source id warn, never silent independence", () => {
  const g = ef.independenceGraph([
    { id: "a", url: "https://a.example", derivedFrom: "ghost", stance: "supporting" },
    { id: "a", url: "https://a2.example", stance: "supporting" }]);
  assert.ok(g.warnings.length >= 2);
  assert.strictEqual(g.rawSourceCount, 1);
});
test("prioritization: specific falsifiable outranks vague sensational (F1 simulation)", () => {
  const ranked = ef.rankClaims([
    { claim: "Secret huge thing they will do soon" },
    { claim: "Central Bank raised rates 0.25% on 2026-12-01 and will exceed 5% by 2027", sourceUrl: "https://cb.example" },
    { claim: "Breaking secret insider claims massive move" }]);
  assert.match(ranked[0].item.claim, /Central Bank/);
});
test("three performance systems separated, never mixed", () => {
  assert.deepStrictEqual(Object.keys(ef.PERFORMANCE_SYSTEMS).sort(),
    ["claim", "operational", "retrospective"]);
  const cal = learning.calibration();
  assert.strictEqual(cal.kind, "vault-click-outcome-calibration");
  assert.strictEqual(cal.governedClaimBrier.n, 0);
});
test("integrity: fabricated Brier history never adopted; duplicate ids/keys rejected", () => {
  store.clear();
  const fab = { schemaVersion: 1, vault: [], learning: { weights: {}, resolved: 100, brierSum: 0, events: 100 } };
  assert.strictEqual(learning.importState(fab).adoptedLearning, false);
  const dup = { schemaVersion: 1, learning: null, vault: [
    { id: "d", claim: "x", score: 50, checks: [], outcome: null },
    { id: "d", claim: "y", score: 50, checks: [], outcome: null }] };
  assert.throws(() => learning.importState(dup), /duplicate entry ids/);
  const dupKey = { schemaVersion: 1, learning: null, vault: [
    { id: "k", claim: "x", score: 50, outcome: null,
      checks: [{ key: "corr:0", label: "a", points: 25 }, { key: "corr:0", label: "b", points: 25 }] }] };
  assert.throws(() => learning.importState(dupKey), /duplicate check keys/);
  const badSum = { schemaVersion: 1, learning: null, vault: [
    { id: "s", claim: "x", score: 50, outcome: null,
      checks: [{ key: "corr:0", label: "a", points: 999 }] }] };
  assert.throws(() => learning.importState(badSum), /structural integrity/);
});
test("integrity: import conflict explicit, existing kept, incoming preserved in history", () => {
  store.clear();
  learning.importState({ schemaVersion: 1, learning: null, vault: [
    { id: "c1", claim: "original", score: 60, checks: [], outcome: null, filedAt: "2026-12-01T00:00:00Z" }] });
  const res = learning.importState({ schemaVersion: 1, learning: null, vault: [
    { id: "c1", claim: "tampered", score: 90, checks: [], outcome: true, filedAt: "2026-12-02T00:00:00Z" }] });
  assert.strictEqual(res.conflicts.length, 1);
  const entry = learning.vault().find((e) => e.id === "c1");
  assert.strictEqual(entry.claim, "original");
  assert.ok(entry.history.some((h) => h.type === "import-conflict" && h.incoming.claim === "tampered"));
});
test("integrity: append-only outcome + regrade preserve original scored forecast", () => {
  store.clear();
  learning.importState({ schemaVersion: 1, learning: null, vault: [
    { id: "r1", claim: "x", score: 80, checks: [], outcome: null, filedAt: "2026-12-01T00:00:00Z" }] });
  learning.recordRegrade("r1", { score: 30, band: "Leaning false", reason: "new evidence" });
  let entry = learning.vault().find((e) => e.id === "r1");
  assert.strictEqual(entry.score, 80); // original forecast immutable
  assert.strictEqual(entry.currentScore, 30);
  learning.recordOutcome("r1", true);
  entry = learning.vault().find((e) => e.id === "r1");
  assert.ok(entry.history.some((h) => h.type === "regrade"));
  assert.ok(entry.history.some((h) => h.type === "outcome"));
  // click calibration recomputes from original score: (1-0.8)^2=0.04
  assert.strictEqual(learning.calibration().brier, 0.04);
});
test("rename sweep: no Brier-eligible label in production site", () => {
  const site = path.join(__dirname, "..", "site");
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  for (const f of walk(site).filter((f) => /\.(js|html)$/.test(f))) {
    assert.doesNotMatch(fs.readFileSync(f, "utf8"), /Brier-eligible/, f);
  }
});
test("scoring frozen: console no longer feeds click weights into grader", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "site/assets/console.js"), "utf8");
  assert.doesNotMatch(src, /adjustmentFor\(preliminary/);
  assert.match(src, /Scoring frozen/);
});
