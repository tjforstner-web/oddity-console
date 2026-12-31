"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const api = require("../site/assets/single-writer-election.js");

function fakeLocks(mode) {
  let held = false;
  return {
    request(name, options, callback) {
      assert.equal(name, "avx:writer");
      assert.equal(options.mode, "exclusive");
      assert.equal(options.ifAvailable, true);
      if (mode === "unavailable") return Promise.resolve(callback(null));
      if (held) return Promise.resolve(callback(null));
      held = true;
      return Promise.resolve(callback({ name })).finally(() => { held = false; });
    }
  };
}

test("Design A uses the exact exclusive ifAvailable Web Lock name", async () => {
  const locks = fakeLocks("available");
  const election = api.createElection({ locks, navigator: {}, window: null });
  assert.equal(election.LOCK_NAME, "avx:writer");
  const state = await election.startAndWait();
  assert.equal(state.state, "writer");
  election.stop();
});

test("writer mutation is refused while initial election is pending", async () => {
  let resolveRequest;
  const locks = { request() {
    return new Promise(resolve => { resolveRequest = resolve; });
  }};
  const election = api.createElection({ locks, navigator: {}, window: null });
  election.start();
  assert.equal(election.snapshot().state, "pending");
  let called = false;
  await assert.rejects(election.withWriter(() => { called = true; }),
    { name: "WriterUnavailableError" });
  assert.equal(called, false);
  await new Promise(resolve => setImmediate(resolve));
  resolveRequest(false);
  election.stop();
});

test("reader write attempts return a typed refusal without invoking callback", async () => {
  const election = api.createElection({ locks: fakeLocks("unavailable"), navigator: {}, window: null });
  const state = await election.startAndWait();
  assert.equal(state.state, "reader");
  let called = false;
  await assert.rejects(election.withWriter(() => { called = true; }), { name: "ReadOnlyWriterError" });
  assert.equal(called, false);
  election.stop();
});

test("unsupported Web Locks fail closed with a typed error", async () => {
  const election = api.createElection({ locks: null, navigator: {}, window: null });
  const state = await election.startAndWait();
  assert.equal(state.state, "unsupported");
  await assert.rejects(election.withWriter(() => {}), { name: "WriterUnavailableError" });
  election.stop();
});

test("stop releases the lifetime lock and clears writer state", async () => {
  const locks = { request(name, options, callback) {
    return Promise.resolve(callback({ name }));
  }};
  const election = api.createElection({ locks, navigator: {}, window: null });
  const state = await election.startAndWait();
  assert.equal(state.state, "writer");
  election.stop();
  assert.equal(election.snapshot().state, "stopped");
});

test("browser smoke has no dangling reference to the deleted transaction coordinator", () => {
  const fs = require("node:fs");
  const smoke = fs.readFileSync(require("node:path").join(__dirname, "../scripts/browser-smoke.js"), "utf8");
  assert.doesNotMatch(smoke, /verifyStoreWriteCoordinatorPersistentProfile/);
});

test("offline shell pre-caches the Design A writer election module", () => {
  const fs = require("node:fs");
  const serviceWorker = fs.readFileSync(require("node:path").join(__dirname, "../site/sw.js"), "utf8");
  [
    "assets/single-writer-election.js",
    "assets/scanner-history-transfer.js",
    "assets/native-store.js",
    "assets/recovery-package.js",
    "assets/native-store-ui.js"
  ].forEach(asset => {
    assert.ok(serviceWorker.includes('"' + asset + '"'),
      asset + " must be available when the Intelligence workspace opens offline");
  });
});
