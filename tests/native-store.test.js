"use strict";
const test = require("node:test"), assert = require("node:assert");
const ns = require("../site/assets/native-store.js");
test("AVX-EXEC-01 offline-native: store restart retrieve provenance investigation outcome", () => {
  const backing = {};
  const storage = { getItem: k => backing[k] || null, setItem: (k, v) => { backing[k] = v; } };
  const adapter = ns.storageAdapter(storage);
  let record = ns.createRecord({ title: "Reservoir gauge check",
    claim: "Reservoir level rose 12 percent in March 2026",
    source: "agency gauge", locator: "table 1", evidenceRefs: ["passage:1"] },
    { now: "2026-12-26T23:00:00Z" });
  assert.strictEqual(record.aiUsed, false);
  assert.strictEqual(record.origin, "native-core");
  adapter.save([record]);
  // restart: fresh adapter over same backing store
  const restarted = ns.storageAdapter(storage);
  const loaded = restarted.load();
  assert.strictEqual(loaded.length, 1);
  assert.strictEqual(ns.retrieve(loaded, "reservoir")[0].provenance.source, "agency gauge");
  record = ns.addInvestigationStep(loaded[0], "Counter-search for gauge calibration record",
    { now: "2026-12-26T23:05:00Z" });
  record = ns.recordOutcome(record, { result: "supported",
    evidence: "Agency calibration certificate and gauge table agree", executedCheck: true },
    { now: "2026-12-26T23:10:00Z" });
  restarted.save([record]);
  const final = ns.storageAdapter(storage).load()[0];
  assert.strictEqual(final.outcome.result, "supported");
  assert.strictEqual(final.history.length, 3);
  assert.strictEqual(final.claim, "Reservoir level rose 12 percent in March 2026");
  // tamper refused on load/import/save
  const tampered = JSON.parse(JSON.stringify(final)); tampered.claim = "Changed claim text here";
  assert.strictEqual(ns.verifyRecord(tampered), false);
  assert.throws(() => restarted.save([tampered]), /integrity/);
  assert.throws(() => restarted.importJson(JSON.stringify([tampered])), /tampered/);
  assert.strictEqual(restarted.importJson(restarted.exportJson([final])).length, 1);
});
