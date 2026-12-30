"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const api = require("../site/assets/store-write-coordinator.js");

function memoryStorage(seed) {
  const values = new Map(Object.entries(seed || {}));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
    snapshot() { return Object.fromEntries(values); }
  };
}
function serialLocks() {
  let tail = Promise.resolve();
  let active = 0;
  let maximum = 0;
  const modes = [];
  return {
    maximumActive() { return maximum; },
    modes() { return modes.slice(); },
    request(name, options, callback) {
      assert.equal(name, api.LOCK_NAME);
      assert.ok(options && (options.mode === "exclusive" || options.mode === "shared"));
      assert.ok(options.signal, "every lock request must carry a timeout signal");
      modes.push(options.mode);
      const previous = tail;
      let release;
      tail = new Promise(resolve => { release = resolve; });
      return previous.then(async () => {
        active++;
        maximum = Math.max(maximum, active);
        try { return await callback({ name, mode: options.mode }); }
        finally { active--; release(); }
      });
    }
  };
}
function coordinator(storage, locks) {
  return api.createCoordinator({ storage, locks, AbortSignal, timeoutMs: 2000 });
}

test("WP-03 deterministic same-record interleaving preserves both updates", async () => {
  const storage = memoryStorage({ "native.records": JSON.stringify([{ id: "same", count: 0 }]) });
  const locks = serialLocks();
  const first = coordinator(storage, locks);
  const second = coordinator(storage, locks);
  async function increment(writer) {
    return writer.transact(["native-store"], async tx => {
      const records = JSON.parse(tx.get("native-store", "native.records"));
      await Promise.resolve(); // deterministic yield after the protected read
      records[0].count += 1;
      tx.set("native-store", "native.records", JSON.stringify(records));
    });
  }
  await Promise.all([increment(first), increment(second)]);
  const records = JSON.parse((await first.read("native-store", tx => tx.get("native.records"))));
  assert.equal(records[0].count, 2);
  assert.equal(locks.maximumActive(), 1, "exclusive transactions must not overlap");
});

test("WP-03 deterministic distinct-record interleaving preserves both appends", async () => {
  const storage = memoryStorage({ "native.records": "[]" });
  const locks = serialLocks();
  const writers = [coordinator(storage, locks), coordinator(storage, locks)];
  await Promise.all(writers.map((writer, index) => writer.transact(["native-store"], async tx => {
    const records = JSON.parse(tx.get("native-store", "native.records"));
    await Promise.resolve();
    records.push({ id: index === 0 ? "record-a" : "record-b" });
    tx.set("native-store", "native.records", JSON.stringify(records));
  })));
  const records = JSON.parse(await writers[0].read("native-store", tx => tx.get("native.records")));
  assert.deepEqual(records.map(record => record.id).sort(), ["record-a", "record-b"]);
});

test("WP-03 partial multi-store failure leaves a WAL and next open rolls forward", async () => {
  let failB = true;
  const storage = {
    values: new Map([["vault.key", "old-vault"], ["alk.key", "old-alk"]]),
    getItem(key) { return this.values.has(key) ? this.values.get(key) : null; },
    setItem(key, value) {
      if (key === "alk.key" && failB) { failB = false; throw new Error("synthetic failure between store A and store B"); }
      this.values.set(key, String(value));
    },
    removeItem(key) { this.values.delete(key); }
  };
  const locks = serialLocks();
  const writer = coordinator(storage, locks);
  await assert.rejects(writer.transact(["vault", "alk"], tx => {
    tx.set("vault", "vault.key", "new-vault");
    tx.set("alk", "alk.key", "new-alk");
  }), /synthetic failure between store A and store B/);
  assert.equal(storage.getItem("vault.key"), "new-vault");
  assert.equal(storage.getItem("alk.key"), "old-alk");
  assert.ok(storage.getItem(api.JOURNAL_KEY), "write-ahead journal must remain after partial application");
  const recovered = await writer.read("vault", tx => ({
    vault: tx.get("vault.key"), alk: storage.getItem("alk.key")
  }));
  assert.deepEqual(recovered, { vault: "new-vault", alk: "new-alk" });
  assert.equal(storage.getItem(api.JOURNAL_KEY), null);
});

test("WP-03 restart recovery replays a partial multi-store transaction on next coordinator open", async () => {
  let failB = true;
  const storage = {
    values: new Map([["store.a", "before-a"], ["store.b", "before-b"]]),
    getItem(key) { return this.values.has(key) ? this.values.get(key) : null; },
    setItem(key, value) {
      if (key === "store.b" && failB) { failB = false; throw new Error("restart injection"); }
      this.values.set(key, String(value));
    },
    removeItem(key) { this.values.delete(key); }
  };
  const locks = serialLocks();
  const firstSession = coordinator(storage, locks);
  await assert.rejects(firstSession.transact(["a", "b"], tx => {
    tx.set("a", "store.a", "after-a");
    tx.set("b", "store.b", "after-b");
  }), /restart injection/);
  const restartedSession = coordinator(storage, locks);
  const snapshot = await restartedSession.read("a", tx => ({
    a: tx.get("store.a"), b: storage.getItem("store.b")
  }));
  assert.deepEqual(snapshot, { a: "after-a", b: "after-b" });
  assert.equal(storage.getItem(api.JOURNAL_KEY), null);
});

test("WP-03 journal divergence fails closed without overwriting unrelated bytes", async () => {
  const journal = JSON.stringify({
    format: "apexvoidx-store-write-journal-v1", version: 1,
    storeNames: ["native-store"], createdAt: "2026-12-30T00:00:00.000Z",
    operations: [{ storeName: "native-store", key: "native.records", before: "before", after: "after" }]
  });
  const storage = memoryStorage({ "native.records": "unrelated", [api.JOURNAL_KEY]: journal });
  const writer = coordinator(storage, serialLocks());
  await assert.rejects(writer.read("native-store", tx => tx.get("native.records")), /divergent key/);
  assert.equal(storage.getItem("native.records"), "unrelated");
  assert.equal(storage.getItem(api.JOURNAL_KEY), journal);
});

test("WP-03 missing Web Locks fails closed rather than falling back to an unsafe lease", async () => {
  const writer = api.createCoordinator({ storage: memoryStorage(), locks: null, AbortSignal });
  await assert.rejects(writer.transact(["native-store"], tx => {
    tx.set("native-store", "native.records", "[]");
  }), /Web Locks API is unavailable/);
});

test("WP-03 staged reads see transaction writes and a key cannot be assigned to two stores", async () => {
  const storage = memoryStorage({ "shared.key": "before" });
  const writer = coordinator(storage, serialLocks());
  await assert.rejects(writer.transact(["vault", "alk"], tx => {
    tx.set("vault", "shared.key", "after");
    assert.equal(tx.get("vault", "shared.key"), "after");
    tx.set("alk", "shared.key", "conflicting-owner");
  }), /cannot belong to two declared stores/);
  assert.equal(storage.getItem("shared.key"), "before", "callback rejection must not write staged data");
  assert.equal(storage.getItem(api.JOURNAL_KEY), null);
});

test("WP-03 normal reads use shared mode and writes use exclusive mode", async () => {
  const locks = serialLocks();
  const writer = coordinator(memoryStorage({ "read.key": "value" }), locks);
  assert.equal(await writer.read("test-store", tx => tx.get("read.key")), "value");
  assert.deepEqual(locks.modes(), ["shared"], "normal reads must not take an exclusive lock");
  await writer.transact(["test-store"], tx => tx.set("test-store", "read.key", "next"));
  assert.deepEqual(locks.modes(), ["shared", "exclusive"]);
});
