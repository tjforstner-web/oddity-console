"use strict";
const test = require("node:test"), assert = require("node:assert");
const ur = require("../site/assets/unknowns-register.js");
const NOW = "2026-12-26T22:45:00Z";

test("unknown opens with owner/resolution test and cannot close without evidence", () => {
  const e = ur.openUnknown({ unknown: "No counter-evidence search recorded",
    claimId: "claim-1", claim: "Value rose", resolutionTest: "Record a counter-search with passages",
    owner: "Tyson" }, [], { now: NOW });
  assert.strictEqual(e.status, "open");
  assert.throws(() => ur.transition([e], e.id, "resolved", { now: NOW }), /resolutionEvidence/);
  const closed = ur.transition([e], e.id, "resolved",
    { now: NOW, evidence: "Counter-search passages captured with provenance" });
  assert.strictEqual(closed[0].status, "resolved");
  assert.strictEqual(closed[0].history.length, 2);
});

test("assessment unknowns persist, dedupe, export/import round-trip", () => {
  const assessment = { claim: "Revenue rose 5% in 2026",
    missingEvidence: ["counter-evidence search", "second independent root"],
    abstainReasons: ["insufficient-evidence"] };
  const first = ur.fromAssessment(assessment, [], { now: NOW, owner: "Tyson" });
  assert.strictEqual(first.added.length, 3);
  const second = ur.fromAssessment(assessment, first.register, { now: NOW, owner: "Tyson" });
  assert.strictEqual(second.added.length, 0, "open duplicates must not re-open");
  const store = { data: {}, getItem(k) { return this.data[k] || null; },
    setItem(k, v) { this.data[k] = v; } };
  const adapter = ur.storageAdapter(store);
  adapter.save(first.register);
  assert.strictEqual(adapter.load().length, 3);
  assert.strictEqual(adapter.importJson(adapter.exportJson(first.register)).length, 3);
  assert.throws(() => adapter.importJson('{"register":[{"unknown":"x"}]}'), /invalid/);
  assert.deepStrictEqual(ur.summarize(first.register),
    { total: 3, open: 3, investigating: 0, resolved: 0, "accepted-risk": 0, invalid: 0 });
});

test("malformed stored Unknowns Register bytes are preserved and blocks further writes", () => {
  const key = "apexvoidx-unknowns-register-v1";
  const original = "{corrupt-unknowns-bytes";
  let writes = 0;
  const store = {
    getItem(k) { return k === key ? original : null; },
    setItem() { writes++; throw new Error("unexpected write"); }
  };
  const adapter = ur.storageAdapter(store);
  assert.throws(() => adapter.load(), /JSON is unreadable/);
  assert.throws(() => adapter.save([]), /save refused.*original bytes remain preserved/i);
  assert.strictEqual(store.getItem(key), original,
    "the exact unreadable source bytes must remain available for recovery");
  assert.strictEqual(writes, 0,
    "the adapter refuses every save after observing corrupt bytes");
});

test("Unknowns Register adapter refuses direct save before existing bytes are loaded", () => {
  const key = "apexvoidx-unknowns-register-v1";
  const original = "[]";
  let stored = original;
  let writes = 0;
  const storage = {
    getItem() { return stored; },
    setItem(_key, value) { writes++; stored = String(value); }
  };
  const adapter = ur.storageAdapter(storage);
  assert.throws(() => adapter.save([]), /until existing storage has been loaded/i);
  assert.strictEqual(stored, original);
  assert.strictEqual(writes, 0);
  assert.deepStrictEqual(adapter.load(), []);
  adapter.save([{ id: "valid-after-load" }]);
  assert.strictEqual(writes, 1);
});
