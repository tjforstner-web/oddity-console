"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const api = require("../site/assets/single-writer-election.js");

function fakeLocks(mode) {
  let held = false, release;
  return {
    request(name, options, callback) {
      assert.equal(name, "avx:writer");
      assert.equal(options.mode, "exclusive");
      assert.equal(options.ifAvailable, true);
      if (mode === "unavailable") return Promise.resolve(callback(null));
      if (held) return Promise.resolve(callback(null));
      held = true;
      return Promise.resolve(callback({ name })).finally(() => { held = false; });
    },
    take() { held = true; },
    release() { held = false; }
  };
}

test("Design A uses the exact exclusive ifAvailable Web Lock name", async () => {
  const locks = fakeLocks("available");
  const election = api.createElection({ locks, navigator: {}, window: null });
  assert.equal(election.LOCK_NAME, "avx:writer");
  election.start();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(election.snapshot().state, "writer");
  election.stop();
});

test("reader write attempts return a typed refusal without invoking callback", async () => {
  const election = api.createElection({ locks: fakeLocks("unavailable"), navigator: {}, window: null });
  election.start();
  await new Promise(resolve => setImmediate(resolve));
  let called = false;
  await assert.rejects(election.withWriter(() => { called = true; }), { name: "ReadOnlyWriterError" });
  assert.equal(called, false);
  election.stop();
});

test("unsupported Web Locks fail closed with a typed error", async () => {
  const election = api.createElection({ locks: null, navigator: {}, window: null });
  election.start();
  assert.equal(election.snapshot().state, "unsupported");
  await assert.rejects(election.withWriter(() => {}), { name: "WriterUnavailableError" });
  election.stop();
});

test("stop releases the lifetime lock and clears writer state", async () => {
  let holdResolve;
  const locks = { request(name, options, callback) {
    return Promise.resolve(callback({ name }));
  }};
  const election = api.createElection({ locks, navigator: {}, window: null });
  election.start();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(election.snapshot().state, "writer");
  election.stop();
  assert.equal(election.snapshot().state, "stopped");
});
