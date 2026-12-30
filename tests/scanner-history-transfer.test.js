"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const transfer = require("../site/assets/scanner-history-transfer.js");

function storage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); },
    map
  };
}
function entry(id, extra) {
  return Object.assign({
    id, scannedAt: "2026-12-29T10:00:00.000Z",
    mode: "log_lookup", query: "bounded search",
    summary: "Two matching status records.",
    resultCount: 2
  }, extra || {});
}

test("Scanner history transfer exports only the named validated history key", () => {
  const store = storage({
    [transfer.KEY]: JSON.stringify([entry("scan-1")]),
    "unrelated-private-key": "must-not-be-exported"
  });
  const exported = transfer.exportState(store);
  assert.deepEqual(exported, {schemaVersion: 1, history: [entry("scan-1")]});
  assert.equal(JSON.stringify(exported).includes("unrelated-private-key"), false);
});

test("Scanner history transfer merges exact duplicates and new IDs without overwriting local records", () => {
  const current = [entry("scan-local")];
  const result = transfer.merge(current, {
    schemaVersion: 1,
    history: [entry("scan-local"), entry("scan-imported")]
  });
  assert.equal(result.added, 1);
  assert.equal(result.duplicates, 1);
  assert.deepEqual(result.history.map(x => x.id), ["scan-local", "scan-imported"]);
});

test("Scanner history transfer refuses divergent duplicate IDs", () => {
  const current = [entry("scan-1")];
  assert.throws(() => transfer.merge(current, {
    schemaVersion: 1,
    history: [entry("scan-1", {summary: "different summary"})]
  }), /ID conflict/);
  assert.equal(current[0].summary, "Two matching status records.");
});

test("Scanner history transfer refuses overflow rather than silently truncating records", () => {
  const current = Array.from({length: transfer.LIMIT}, (_, i) => entry("current-" + i));
  assert.throws(() => transfer.merge(current, {
    schemaVersion: 1,
    history: [entry("one-more")]
  }), /exceed the 100-record retention limit/);
  assert.equal(current.length, 100);
});

test("Scanner history transfer import verifies exact persisted result", () => {
  const store = storage({[transfer.KEY]: JSON.stringify([entry("existing")])});
  const result = transfer.importState(store, {
    schemaVersion: 1, history: [entry("new")]
  });
  assert.equal(result.ok, true);
  assert.equal(result.added, 1);
  assert.deepEqual(JSON.parse(store.getItem(transfer.KEY)).map(x => x.id),
    ["existing", "new"]);
});

test("Scanner history transfer refuses corrupt current storage without overwriting it", () => {
  const original = "{not-json";
  const store = storage({[transfer.KEY]: original});
  assert.throws(() => transfer.importState(store, {
    schemaVersion: 1, history: [entry("new")]
  }), /unreadable/);
  assert.equal(store.getItem(transfer.KEY), original);
});
