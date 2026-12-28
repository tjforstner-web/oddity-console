"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const storageLease = require("../site/assets/storage-lease.js");

function memoryStorage() {
  const data = new Map();
  return {
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); },
    data
  };
}

test("storage lease is confirmed, released and reusable", () => {
  const storage = memoryStorage();
  const lease = storageLease.createLease(storage, "store.write-lease",
    { ownerId: "tab-a", now: () => 1000 });
  const result = lease.withLease(() => "committed");
  assert.equal(result.ok, true);
  assert.equal(result.value, "committed");
  assert.equal(result.leaseReleased, true);
  assert.equal(storage.getItem("store.write-lease"), null);
  assert.equal(lease.withLease(() => true).ok, true);
});

test("storage lease blocks a second writer while the first holds it", () => {
  const storage = memoryStorage();
  const first = storageLease.createLease(storage, "store.write-lease",
    { ownerId: "tab-a", now: () => 1000 });
  const second = storageLease.createLease(storage, "store.write-lease",
    { ownerId: "tab-b", now: () => 1000 });
  let nested;
  const outer = first.withLease(() => {
    nested = second.withLease(() => "must-not-run");
    return "first-writer";
  });
  assert.equal(outer.ok, true);
  assert.equal(nested.ok, false);
  assert.match(nested.reason, /another tab holds/i);
});

test("corrupt writer lease fails closed instead of being replaced", () => {
  const storage = memoryStorage();
  storage.setItem("store.write-lease", "{broken");
  const lease = storageLease.createLease(storage, "store.write-lease");
  const result = lease.withLease(() => "must-not-run");
  assert.equal(result.ok, false);
  assert.match(result.reason, /corrupt/i);
  assert.equal(storage.getItem("store.write-lease"), "{broken");
});
