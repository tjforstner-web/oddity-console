"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const api = require("../site/assets/transaction-wal.js");

function checksum(value) {
  return crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
function memoryStorage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(String(key), String(value)); },
    removeItem(key) { map.delete(String(key)); },
    map
  };
}
function makeWal(storage, maxBytes) {
  return api.createJournal({
    storage,
    key:"apexvoidx-test-wal",
    checksum,
    snapshotHash:checksum,
    validateSnapshot(snapshot) {
      assert.ok(Array.isArray(snapshot));
      for (const entry of snapshot) {
        assert.equal(typeof entry.key, "string");
        assert.ok(entry.raw === null || typeof entry.raw === "string");
      }
    },
    maxBytes
  });
}

test("WAL persists a checksummed prepared before-image and verifies exact read-back", () => {
  const storage = memoryStorage();
  const wal = makeWal(storage);
  const before = [{key:"store-a",raw:"before-a"},{key:"store-b",raw:null}];
  const prepared = wal.prepare(before,"tx-prepared-1",["store-a","store-b"]);
  assert.equal(prepared.state,"prepared");
  assert.equal(prepared.snapshotHash,checksum(before));
  assert.deepEqual(wal.read(),prepared);
  assert.equal(JSON.parse(storage.getItem("apexvoidx-test-wal")).checksum,prepared.checksum);
});

test("WAL commits only after a checksummed after-image is supplied", () => {
  const storage = memoryStorage();
  const wal = makeWal(storage);
  const prepared = wal.prepare([{key:"a",raw:"old"}],"tx-commit-1",["store-a","store-b"]);
  assert.throws(() => wal.commit(prepared,[{key:"a",raw:"new"}]),/every participant/);
  const firstAck = wal.acknowledge(prepared,"store-a");
  assert.deepEqual(firstAck.acknowledgedParticipants,["store-a"]);
  const allAck = wal.acknowledge(firstAck,"store-b");
  const committed = wal.commit(allAck,[{key:"a",raw:"new"}]);
  assert.equal(committed.state,"committed");
  assert.equal(committed.snapshot[0].raw,"old");
  assert.equal(committed.afterSnapshot[0].raw,"new");
  assert.equal(committed.afterSnapshotHash,checksum(committed.afterSnapshot));
  assert.deepEqual(wal.read(),committed);
  assert.throws(() => wal.commit(committed,[{key:"a",raw:"later"}]),/only a prepared/);
});

test("WAL refuses altered before-images, after-images, and checksums", () => {
  const storage = memoryStorage();
  const wal = makeWal(storage);
  let prepared = wal.prepare([{key:"a",raw:"old"}],"tx-tamper-1",["store-a"]);
  const changedBefore = JSON.parse(JSON.stringify(prepared));
  changedBefore.snapshot[0].raw = "forged";
  assert.throws(() => wal.validate(changedBefore),/before-image hash mismatch|checksum mismatch/);
  prepared = wal.acknowledge(prepared,"store-a");
  const committed = wal.commit(prepared,[{key:"a",raw:"new"}]);
  const changedAfter = JSON.parse(JSON.stringify(committed));
  changedAfter.afterSnapshot[0].raw = "forged";
  assert.throws(() => wal.validate(changedAfter),/after-image hash mismatch|checksum mismatch/);
  const changedChecksum = Object.assign({},committed,{checksum:"0".repeat(64)});
  assert.throws(() => wal.validate(changedChecksum),/checksum mismatch/);
});

test("WAL refuses a failed read-back and retains the durable journal for recovery", () => {
  const storage = memoryStorage();
  const baseGet = storage.getItem.bind(storage);
  let hideOnce = true;
  storage.getItem = key => {
    if (key === "apexvoidx-test-wal" && hideOnce) {
      hideOnce = false;
      return null;
    }
    return baseGet(key);
  };
  const wal = makeWal(storage);
  assert.throws(() => wal.prepare([{key:"a",raw:"before"}],"tx-readback-1",["store-a"]),/read-back verification failed/);
  assert.ok(baseGet("apexvoidx-test-wal"),"the WAL bytes remain present even though acknowledgement failed");
});

test("WAL enforces a byte limit before storing an oversized journal", () => {
  const storage = memoryStorage();
  const wal = makeWal(storage,80);
  assert.throws(() => wal.prepare([{key:"a",raw:"x".repeat(500)}],"tx-large-1",["store-a"]),/size limit/);
  assert.equal(storage.getItem("apexvoidx-test-wal"),null);
});

test("WAL clear verifies journal removal", () => {
  const storage = memoryStorage();
  const wal = makeWal(storage);
  wal.prepare([{key:"a",raw:"before"}],"tx-clear-1",["store-a"]);
  assert.equal(wal.clear(),true);
  assert.equal(wal.read(),null);
});

test("browser loader orders the WAL before recovery and route-caches it for offline recovery", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const loader = fs.readFileSync(path.join(__dirname,"../site/assets/intelligence-module-loader.js"),"utf8");
  const shell = fs.readFileSync(path.join(__dirname,"../site/sw.js"),"utf8");
  const offlineShell = fs.readFileSync(path.join(__dirname,"../site/assets/offline-shell.js"),"utf8");
  const walIndex = loader.indexOf('"transaction-wal.js"');
  const recoveryIndex = loader.indexOf('"recovery-package.js"');
  assert.ok(walIndex >= 0 && recoveryIndex > walIndex,
    "the WAL must be evaluated before Owner Recovery Package creates its journal adapter");
  assert.match(shell,/APEXVOIDX_CACHE_STATIC_RESOURCES/,
    "the active route can register its locally loaded assets for offline caching");
  assert.match(shell,/STATIC_EXTENSION/,
    "same-origin JavaScript assets are eligible for bounded route caching");
  assert.ok(offlineShell.includes('"script[src]"'),
    "the current document registers script resources, including dynamically appended route modules");
});
