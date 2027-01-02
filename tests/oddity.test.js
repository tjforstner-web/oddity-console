/* Oddity Console automated tests — node --test tests/*.test.js
   No dependencies. Covers grader clamp/sums/bands and the learning
   engine weight update, reversal, reset, Brier, export/import. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");

// Minimal localStorage shim before loading the learning engine.
const store = new Map();
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const grader = require("../site/assets/grader.js");
const aci = require("../site/assets/aci.js");
global.ApexACI = aci;
const learning = require("../site/assets/learning.js");

function sumChecks(checks) {
  return checks.reduce((acc, c) => acc + c.points, 0);
}

test("grader: check contributions sum to the score", () => {
  const cases = [
    { claim: "Water is wet", subject: "science", source: "primary", corroboration: 3, extraordinary: "ordinary", flags: ["dated", "falsifiable"] },
    { claim: "URGENT: I was briefed, can't give details, act now", subject: "crypto", source: "social", corroboration: 0, extraordinary: "surprising", flags: ["selling"] },
    { claim: "A thing happened", subject: "other", source: "anonymous", corroboration: 1, extraordinary: "extraordinary", flags: ["impersonation", "recycled"] },
  ];
  for (const input of cases) {
    const r = grader.grade(input, null);
    assert.strictEqual(sumChecks(r.checks), r.score, JSON.stringify(input));
  }
});

test("grader: score clamped to 2..98, never certainty", () => {
  const high = grader.grade({ claim: "x", subject: "science", source: "primary", corroboration: 3, extraordinary: "ordinary", flags: ["dated", "falsifiable"] }, null);
  assert.ok(high.score <= 98);
  const low = grader.grade({ claim: "urgent secret briefed", subject: "crypto", source: "anonymous", corroboration: 0, extraordinary: "extraordinary", flags: ["urgency", "impersonation", "recycled", "selling"] }, null);
  assert.strictEqual(low.score, 2);
  assert.strictEqual(sumChecks(low.checks), 2);
});

test("grader: AshCrypto-style claim grades low; bands correct", () => {
  const r = grader.grade({ claim: "Do not ignore this. I was briefed. It is urgent to accumulate Bitcoin", subject: "money", source: "social", corroboration: 0, extraordinary: "surprising", flags: ["selling"] }, null);
  assert.ok(r.score <= 20, "score " + r.score);
  assert.strictEqual(grader.band(85), "Likely true");
  assert.strictEqual(grader.band(60), "Unresolved");
  assert.strictEqual(grader.band(20), "Likely false");
});

test("grader: learned adjustment is cited and summed", () => {
  const r = grader.grade({ claim: "x", subject: "news", source: "reporting", corroboration: 2, extraordinary: "ordinary", flags: [] },
    { points: 5, taught: ["source:reporting +5.0"], resolved: 3 });
  assert.ok(r.checks.some((c) => c.key === "learned"));
  assert.strictEqual(sumChecks(r.checks), r.score);
});

function seedVault(entries) {
  /* Test fixtures replace the legacy Vault read model, so reset the event
     journal too. Its next open will perform the same one-time, history-honest
     baseline import that a real upgraded browser performs. */
  store.delete("apexvoidx-vault-event-log-v1");
  store.set("oddity-intelligence-vault-v1", JSON.stringify(entries));
  store.delete("oddity-learning-v1");
}

test("learning: outcome updates weights and Brier; flip reverses; reset zeroes", () => {
  seedVault([{ id: "a", claim: "c", score: 20, band: "Likely false", outcome: null,
    checks: [{ key: "base:technology", label: "Base rate for technology claims", points: 52, base: true },
             { key: "source:anonymous", label: "Anonymous or unknown sourcing", points: -14 },
             { key: "corr:0", label: "No independent corroboration", points: -8 },
             { key: "flag:urgency", label: "Urgency pressure present", points: -10 }] }]);
  learning.recordOutcome("a", true); // graded 20, held: error +0.8
  let cal = learning.calibration();
  assert.strictEqual(cal.resolved, 1);
  assert.strictEqual(cal.brier, 0.64);
  assert.strictEqual(cal.weights["flag:urgency"], 3.2);
  assert.strictEqual(cal.weights["base:technology"], undefined); // base never taught

  learning.recordOutcome("a", false); // flip: reverse, then error -0.2
  cal = learning.calibration();
  assert.strictEqual(cal.resolved, 1);
  assert.strictEqual(cal.brier, 0.04);
  assert.strictEqual(cal.weights["flag:urgency"], -0.8);

  learning.recordOutcome("a", null); // reset
  cal = learning.calibration();
  assert.strictEqual(cal.resolved, 0);
  assert.strictEqual(cal.brier, null);
  assert.strictEqual(cal.weights["flag:urgency"], 0);
});

test("learning: adjustment caps and cites taught checks", () => {
  seedVault([]);
  store.set("oddity-learning-v1", JSON.stringify({
    weights: { "flag:urgency": 12, secrecy: 12, "source:social": 12 },
    resolved: 9, brierSum: 1, events: 9 }));
  const adj = learning.adjustmentFor([
    { key: "flag:urgency" }, { key: "secrecy" }, { key: "source:social" },
    { key: "base:money", base: true }]);
  assert.strictEqual(adj.points, 15); // TOTAL_CAP
  assert.strictEqual(adj.taught.length, 3);
});

test("learning: vault export/import round-trip merges, validates", () => {
  seedVault([{ id: "x", claim: "one", score: 60, checks: [{"key": "base:technology", "label": "Base rate for technology claims", "points": 52, "base": true}, {"key": "source:expert", "label": "Expert/institutional consensus behind it", "points": 16}, {"key": "corr:0", "label": "No independent corroboration", "points": -8}], filedAt: "2026-12-14T00:00:00Z", outcome: null }]);
  const payload = learning.exportState();
  seedVault([{ id: "y", claim: "two", score: 40, checks: [{"key": "base:science", "label": "Base rate for science claims", "points": 55, "base": true}, {"key": "source:anonymous", "label": "Anonymous or unknown sourcing", "points": -14}, {"key": "corr:0", "label": "No independent corroboration", "points": -8}, {"key": "flag:dated", "label": "Dated and checkable specifics", "points": 7}], filedAt: "2026-12-13T00:00:00Z", outcome: null }]);
  const res = learning.importState(payload);
  assert.strictEqual(res.added, 1);
  assert.strictEqual(res.total, 2);
  assert.throws(() => learning.importState({ schemaVersion: 1, vault: [{ id: 1 }] }));
  assert.throws(() => learning.importState({ schemaVersion: 99, vault: [] }));
});

test("schema v2 public data: published only, no drafts shipped", () => {
  const data = require("../site/data/intelligence-signals.json");
  assert.strictEqual(data.schemaVersion, 2);
  assert.deepStrictEqual(data.signals.map((s) => s.id),
    ["sig-001", "sig-002", "sig-003"]);
  for (const s of data.signals) {
    assert.strictEqual(s.published, true, s.id);
    assert.ok(s.signalStrength != null || s.evidenceGrade != null, s.id);
  }
});

test("status log: 14 records, sortable newest-first, unique ids", () => {
  const log = require("../site/data/status-log.json");
  assert.strictEqual(log.entries.length, 14);
  assert.strictEqual(new Set(log.entries.map((e) => e.id)).size, 14);
  const sorted = log.entries.slice().sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  assert.strictEqual(sorted[0].title, "Reply to @SpaceX");
});

test("AVX-003 vault: import beyond 500 loses nothing; verified export", () => {
  const mk = (i) => ({ id: "v" + i, claim: "claim " + i, subject: "product",
    score: 50, band: "Unresolved", checks: [{"key": "base:product", "label": "Base rate for product claims", "points": 50, "base": true}, {"key": "source:social", "label": "Only a social post behind it", "points": -6}, {"key": "corr:1", "label": "1 independent corroboration(s)", "points": 6}], filedAt: "2026-01-01T00:00:00Z", outcome: null });
  const payload = { schemaVersion: 1, vault: Array.from({length: 505}, (_, i) => mk(i)), learning: null };
  const res = learning.importState(payload);
  assert.strictEqual(res.added, 505); assert.ok(res.total >= 505); // no silent truncation at 500
  const exp = learning.exportVerified();
  assert.strictEqual(exp.verified, true);
  assert.strictEqual(exp.count, learning.vault().length);
  assert.ok(exp.checksum.length > 0);
  assert.strictEqual(exp.capacityWarning, true);
  // export never mutates original
  const before = learning.vault().length;
  learning.exportVerified();
  assert.strictEqual(learning.vault().length, before);
});


test("learning: owner-marked vault outcomes close and retract the ACI loop", () => {
  store.delete("apexvoidx.aci.v1");
  const input = { claim: "A measured rainfall threshold will be exceeded by 2027",
    subject: "science", source: "reporting", corroboration: 0,
    extraordinary: "ordinary", flags: [] };
  const grade = grader.grade(input, null);
  const id = "loop-case-aci-1";
  const entry = { id, claim: input.claim, subject: input.subject,
    score: grade.score, band: grade.band, checks: grade.checks,
    filedAt: new Date().toISOString(), outcome: null,
    originalScore: grade.score, history: [] };
  seedVault([entry]);

  const first = aci.createStore(localStorage); first.load();
  first.captureInvestigation({ id, score: grade.score,
    action: "verify-source-independence",
    context: { claim: input.claim, subject: input.subject,
      sourceTier: input.source, corroboration: input.corroboration,
      extraordinary: input.extraordinary, flags: input.flags,
      counterSourceStatus: "absent-unrecorded",
      evidenceStances: ["unknown"] } });

  assert.ok(learning.recordOutcome(id, true));
  let reloaded = aci.createStore(localStorage); reloaded.load();
  let outcome = reloaded.state.events.find(e => e.kind === "outcome" && e.id === id);
  assert.ok(outcome);
  assert.strictEqual(outcome.held, true);

  assert.ok(learning.recordOutcome(id, false));
  reloaded = aci.createStore(localStorage); reloaded.load();
  outcome = reloaded.state.events.find(e => e.kind === "outcome" && e.id === id);
  assert.strictEqual(outcome.held, false, "a corrected outcome replaces the earlier label");

  assert.ok(learning.recordOutcome(id, null));
  reloaded = aci.createStore(localStorage); reloaded.load();
  assert.ok(!reloaded.state.events.some(e => e.kind === "outcome" && e.id === id),
    "clearing the vault outcome retracts the ACI learning event");
});

test("learning: malformed projection remains intact and blocks outcome adoption", () => {
  seedVault([{ id: "corrupt-learning-a", claim: "test", score: 40,
    band: "Unresolved", outcome: null, checks: [
      { key: "base:technology", label: "Base rate for technology claims", points: 52, base: true },
      { key: "source:anonymous", label: "Anonymous or unknown sourcing", points: -12 }
    ] }]);
  const original = "{malformed-learning-projection-bytes";
  store.set("oddity-learning-v1", original);

  const adjustment = learning.adjustmentFor([{ key: "source:anonymous" }]);
  assert.strictEqual(adjustment.learningAvailable, false);
  assert.match(adjustment.reason, /JSON is unreadable/);
  const calibration = learning.calibration();
  assert.strictEqual(calibration.learningAvailable, false);
  assert.strictEqual(calibration.resolved, null);
  assert.match(calibration.reason, /JSON is unreadable/);

  assert.strictEqual(learning.recordOutcome("corrupt-learning-a", true), null,
    "an outcome must not be committed when the learning projection cannot be read");
  assert.strictEqual(store.get("oddity-learning-v1"), original,
    "the exact malformed learning bytes remain untouched");
});
