"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");

const engines = [
  {
    name: "ODI",
    api: require("../site/assets/beyond-frontier.js"),
    key: "apexvoidx.odi.v1",
    append(mem) { return mem.append("evidence", { marker: "durability-test" }, { source: "unit-test" }); },
    all(mem) { return mem.query(); }
  },
  {
    name: "ACS",
    api: require("../site/assets/superstructure.js"),
    key: "apexvoidx-acs-memory-v1",
    append(mem, api) { return mem.append(api.SPEC.memoryPartitions[0], "durability-test", { marker: true }, { source: "unit-test" }); },
    all(mem) { return mem.all(); }
  },
  {
    name: "IME",
    api: require("../site/assets/multiplication.js"),
    key: "apexvoidx-ime-memory-v1",
    append(mem, api) { return mem.append(api.SPEC.memoryPartitions[0], "durability-test", { marker: true }, { source: "unit-test" }); },
    all(mem) { return mem.all(); }
  },
  {
    name: "PEL",
    api: require("../site/assets/possibility.js"),
    key: "apexvoidx-pel-memory-v1",
    append(mem, api) { return mem.append(api.SPEC.memoryPartitions[0], "durability-test", { marker: true }, { source: "unit-test" }); },
    all(mem) { return mem.all(); }
  }
];

function storageWith(initial, failWrite) {
  let raw = initial === undefined ? null : initial;
  let writes = 0;
  let shouldFail = !!failWrite;
  return {
    getItem() { return raw; },
    setItem(_key, value) {
      writes++;
      if (shouldFail) throw new DOMException("synthetic quota failure", "QuotaExceededError");
      raw = String(value);
    },
    setFail(value) { shouldFail = !!value; },
    removeItem() { raw = null; },
    snapshot() { return { raw, writes }; }
  };
}

for (const engine of engines) {
  test(engine.name + ": corrupt stored bytes block append and import without writing", () => {
    const original = "{corrupt-" + engine.name.toLowerCase() + "-memory-bytes";
    const storage = storageWith(original, false);
    const memory = engine.api.createMemory(storage);
    const loaded = memory.load();
    assert.ok(loaded.error, "corrupt fixture must be rejected");
    assert.throws(() => engine.append(memory, engine.api), /mutation refused/i);
    assert.throws(() => memory.importState(memory.exportState()), /mutation refused/i);
    assert.deepStrictEqual(engine.all(memory), [],
      "failed load retains the original empty in-memory chain");
    assert.deepStrictEqual(storage.snapshot(), { raw: original, writes: 0 },
      "the exact malformed storage value is preserved and no write is attempted");
  });


  test(engine.name + ": existing bytes cannot be overwritten before load", () => {
    const original = "{existing-" + engine.name.toLowerCase() + "-raw-bytes";
    const storage = storageWith(original, false);
    const memory = engine.api.createMemory(storage);
    assert.throws(() => engine.append(memory, engine.api), /write failed/i);
    assert.deepStrictEqual(engine.all(memory), [],
      "a pre-load mutation is rolled back in memory");
    assert.deepStrictEqual(storage.snapshot(), { raw: original, writes: 0 },
      "a storage-backed memory API cannot replace existing bytes before load");
  });

  test(engine.name + ": successful storage writes are read-back verified", () => {
    const storage = storageWith(null, false);
    const memory = engine.api.createMemory(storage);
    assert.strictEqual(memory.load().loaded, 0);
    const record = engine.append(memory, engine.api);
    const snapshot = storage.snapshot();
    assert.ok(record && record.hash, "append returns a record only after persistence succeeds");
    assert.strictEqual(snapshot.writes, 1);
    assert.ok(snapshot.raw, "successful append writes a durable serialized array");
    assert.strictEqual(JSON.parse(snapshot.raw).length, 1);
    assert.strictEqual(engine.all(memory).length, 1);
    assert.strictEqual(memory.verify().ok, true);
  });

  test(engine.name + ": failed import persistence restores bytes and memory", () => {
    const source = engine.api.createMemory(null);
    engine.append(source, engine.api);
    const incoming = source.exportState();
    const storage = storageWith("[]", true);
    const target = engine.api.createMemory(storage);
    assert.strictEqual(target.load().loaded, 0);
    assert.throws(() => target.importState(incoming), /write failed/i);
    assert.deepStrictEqual(engine.all(target), [],
      "failed import must restore the prior in-memory chain");
    assert.deepStrictEqual(storage.snapshot(), { raw: "[]", writes: 1 },
      "failed import leaves exact target storage bytes unchanged");
    assert.strictEqual(target.verify().ok, true);
  });

  test(engine.name + ": failed append persistence restores the in-memory chain", () => {
    const storage = storageWith(null, true);
    const memory = engine.api.createMemory(storage);
    assert.strictEqual(memory.load().loaded, 0);
    assert.throws(() => engine.append(memory, engine.api), /write failed/i);
    assert.deepStrictEqual(engine.all(memory), [],
      "the uncommitted record is removed from the in-memory chain");
    assert.deepStrictEqual(storage.snapshot(), { raw: null, writes: 1 },
      "quota failure does not produce a durable or success-shaped record");
    assert.strictEqual(memory.verify().ok, true,
      "the original in-memory chain remains valid after failed persistence");
  });
}
