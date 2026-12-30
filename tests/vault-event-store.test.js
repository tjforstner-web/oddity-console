"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

global.ApexHODE = require("../site/assets/hode.js");
const VaultEventStore = require("../site/assets/vault-event-store.js");

class MemoryStorage {
  constructor(seed) {
    this.map = new Map(Object.entries(seed || {}));
    this.failKey = null;
  }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) {
    if (key === this.failKey) throw new Error("synthetic storage quota failure");
    this.map.set(key, String(value));
  }
  removeItem(key) { this.map.delete(key); }
}

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function record(id, outcome) {
  return {
    id, claim: "Claim " + id, score: 72, originalScore: 72,
    band: "Leaning true", checks: [], filedAt: "2026-12-29T12:00:00.000Z",
    outcome: outcome === undefined ? null : outcome,
    history: [{ type: "filed", at: "2026-12-29T12:00:00.000Z", score: 72 }]
  };
}

test("legacy Vault migration creates one honest baseline event and preserves history exactly", () => {
  const legacy = [
    record("legacy-a", true),
    record("legacy-b", false)
  ];
  legacy[0].history.push({ type: "outcome", at: "2026-12-28T12:00:00.000Z", to: true });
  const storage = new MemoryStorage({
    "oddity-intelligence-vault-v1": JSON.stringify(legacy)
  });
  const store = VaultEventStore.createStore(storage);
  const opened = store.ensure();
  assert.equal(opened.ok, true);
  assert.equal(opened.migrated, true);
  assert.deepEqual(store.query(), legacy);

  const events = store.events();
  assert.equal(events.length, 1, "migration does not fabricate per-record historical events");
  assert.equal(events[0].type, "vault.legacy-baseline-imported");
  assert.equal(events[0].payload.migration, "one-time-baseline-import");
  assert.equal(events[0].payload.historicalEventsFabricated, false);
  assert.equal(events[0].payload.legacyFiledAtPreserved, true);
  assert.deepEqual(store.replay().records, legacy);
  assert.equal(store.verify().ok, true);
});

test("Vault events append, replay and reconstruct claim, outcome and regrade projections", () => {
  const storage = new MemoryStorage();
  const store = VaultEventStore.createStore(storage);
  assert.equal(store.ensure().ok, true);
  const filed = record("new-claim");
  const claimEvent = store.append({
    type: "claim-filed", recordId: filed.id,
    at: "2026-12-29T12:01:00.000Z",
    idempotencyKey: "claim-filed:new-claim:v1",
    payload: { record: filed }
  });
  assert.equal(claimEvent.ok, true);
  assert.equal(claimEvent.record.id, "new-claim");

  const outcome = store.append({
    type: "outcome-recorded", recordId: filed.id,
    at: "2026-12-29T12:02:00.000Z",
    idempotencyKey: "outcome:new-claim:held",
    payload: { from: null, to: true, scoreAtMarking: 72,
      resolvedAt: "2026-12-29T12:02:00.000Z",
      system: "retrospective-vault-click" }
  });
  assert.equal(outcome.ok, true);
  assert.equal(outcome.record.outcome, true);
  assert.equal(outcome.record.history.at(-1).type, "outcome");

  const regrade = store.append({
    type: "regrade-recorded", recordId: filed.id,
    at: "2026-12-29T12:03:00.000Z",
    idempotencyKey: "regrade:new-claim:72-66",
    payload: { fromScore: 72, toScore: 66, band: "Leaning true",
      reason: "New contradictory evidence", system: "claim" }
  });
  assert.equal(regrade.ok, true);
  assert.equal(regrade.record.score, 72, "original grade remains immutable");
  assert.equal(regrade.record.originalScore, 72);
  assert.equal(regrade.record.currentScore, 66);
  assert.equal(regrade.record.history.at(-1).type, "regrade");

  const history = store.recordHistory("new-claim");
  assert.deepEqual(history.map(event => event.type),
    ["claim-filed", "outcome-recorded", "regrade-recorded"]);
  assert.equal(store.replay().records[0].currentScore, 66);
  assert.equal(store.verify().ok, true);
});

test("Vault event append is idempotent and duplicate event IDs cannot be introduced", () => {
  const storage = new MemoryStorage();
  const store = VaultEventStore.createStore(storage);
  store.ensure();
  const filed = record("idempotent");
  const spec = {
    type: "claim-filed", recordId: filed.id,
    at: "2026-12-29T12:10:00.000Z",
    idempotencyKey: "claim-filed:idempotent:v1",
    payload: { record: filed }
  };
  assert.equal(store.append(spec).appended, 1);
  assert.equal(store.append(spec).appended, 0);
  assert.equal(store.events({ type: "claim-filed" }).length, 1);
  assert.equal(store.query().length, 1);
  assert.equal(store.verify().ok, true);
});

test("Vault event chain detects payload, sequence and head tampering", () => {
  const storage = new MemoryStorage();
  const store = VaultEventStore.createStore(storage);
  store.ensure();
  const filed = record("tamper");
  store.append({
    type: "claim-filed", recordId: filed.id,
    payload: { record: filed }
  });
  const log = JSON.parse(storage.getItem(VaultEventStore.createStore(storage).EVENT_KEY));
  log.events[1].payload.record.claim = "tampered claim";
  storage.setItem("apexvoidx-vault-event-log-v1", JSON.stringify(log));
  assert.equal(store.verify().ok, false);
});

test("Vault event commit rolls back event log and projection on extra-write failure", () => {
  const storage = new MemoryStorage();
  const store = VaultEventStore.createStore(storage);
  store.ensure();
  const beforeLog = storage.getItem("apexvoidx-vault-event-log-v1");
  const beforeProjection = storage.getItem("oddity-intelligence-vault-v1");
  storage.failKey = "oddity-learning-v1";
  const result = store.append({
    type: "claim-filed", recordId: "atomic-failure",
    payload: { record: record("atomic-failure") }
  }, [{ key: "oddity-learning-v1", value: { weights: {} } }]);
  assert.equal(result.ok, false);
  storage.failKey = null;
  assert.equal(storage.getItem("apexvoidx-vault-event-log-v1"), beforeLog);
  assert.equal(storage.getItem("oddity-intelligence-vault-v1"), beforeProjection);
  assert.equal(store.query().length, 0);
});

test("Vault import events replay added records and changed existing-record snapshots", () => {
  const storage = new MemoryStorage({
    "oddity-intelligence-vault-v1": JSON.stringify([record("existing")])
  });
  const store = VaultEventStore.createStore(storage);
  store.ensure();
  const changed = clone(store.query()[0]);
  changed.history.push({ type: "import-conflict", at: "2026-12-29T12:30:00.000Z",
    resolution: "kept-existing-pending-owner-review" });
  const added = record("imported");
  const result = store.append({
    type: "vault.import-committed", recordId: "vault",
    at: "2026-12-29T12:31:00.000Z",
    idempotencyKey: "import:sample-batch-1",
    payload: { recordsAdded: [added], recordsUpdated: [changed],
      source: "vault-import", conflicts: 1 }
  });
  assert.equal(result.ok, true);
  assert.equal(store.query().length, 2);
  assert.equal(store.query()[0].id, "existing");
  assert.equal(store.query()[0].history.at(-1).type, "import-conflict");
  assert.equal(store.query()[1].id, "imported");
  assert.equal(store.verify().ok, true);
});

test("Vault event log corruption fails closed without rewriting the projection", () => {
  const legacy = [record("preserve-corrupt")];
  const storage = new MemoryStorage({
    "oddity-intelligence-vault-v1": JSON.stringify(legacy),
    "apexvoidx-vault-event-log-v1": "{bad-json"
  });
  const before = storage.getItem("oddity-intelligence-vault-v1");
  const store = VaultEventStore.createStore(storage);
  assert.equal(store.ensure().ok, false);
  assert.equal(storage.getItem("oddity-intelligence-vault-v1"), before);
});

test("valid-JSON Vault projection tampering is quarantined byte-for-byte before replay repair", () => {
  const storage = new MemoryStorage();
  const store = VaultEventStore.createStore(storage);
  assert.equal(store.ensure().ok, true);
  const filed = record("projection-tamper");
  assert.equal(store.append({
    type: "claim-filed", recordId: filed.id,
    payload: { record: filed }
  }).ok, true);

  const eventKey = "apexvoidx-vault-event-log-v1";
  const projectionKey = "oddity-intelligence-vault-v1";
  const eventLogBefore = storage.getItem(eventKey);
  const canonicalProjection = store.query();
  const tamperedProjection = clone(canonicalProjection);
  tamperedProjection[0].claim = "tampered but valid JSON projection";
  const tamperedRaw = JSON.stringify(tamperedProjection);
  storage.setItem(projectionKey, tamperedRaw);

  const repaired = store.ensure();
  assert.equal(repaired.ok, true);
  assert.equal(repaired.restoredProjection, true);
  assert.deepEqual(repaired.projection, canonicalProjection);
  assert.equal(storage.getItem(eventKey), eventLogBefore,
    "projection repair must never rewrite the canonical event journal");

  const archives = Array.from(storage.map.entries()).filter(([key]) =>
    key.startsWith(eventKey + ".projection-quarantine."));
  assert.equal(archives.length, 1);
  assert.equal(archives[0][1], tamperedRaw,
    "the exact mismatched projection bytes are retained before repair");
  assert.equal(storage.getItem(projectionKey), JSON.stringify(canonicalProjection));
  assert.equal(store.verify().ok, true);
});

test("projection quarantine preserves zero-length, BOM, CRLF, and trailing-newline storage strings exactly", () => {
  const fixtures = [
    ["zero-length", ""],
    ["BOM-prefixed", "\uFEFF[]"],
    ["CRLF-suffixed", JSON.stringify([record("crlf-projection")]) + "\r\n"],
    ["LF-suffixed", JSON.stringify([record("lf-projection")]) + "\n"]
  ];

  fixtures.forEach(([label, damagedRaw]) => {
    const storage = new MemoryStorage();
    const store = VaultEventStore.createStore(storage);
    assert.equal(store.ensure().ok, true);

    const eventKey = "apexvoidx-vault-event-log-v1";
    const projectionKey = "oddity-intelligence-vault-v1";
    const journalBefore = storage.getItem(eventKey);
    storage.setItem(projectionKey, damagedRaw);

    const repaired = store.ensure();
    assert.equal(repaired.ok, true, label + " fixture must be recoverable");
    assert.equal(repaired.restoredProjection, true);
    assert.equal(storage.getItem(eventKey), journalBefore,
      label + " fixture must not rewrite the canonical event journal");

    const archives = Array.from(storage.map.entries()).filter(([key]) =>
      key.startsWith(eventKey + ".projection-quarantine."));
    assert.equal(archives.length, 1, label + " fixture must create one quarantine archive");
    assert.equal(archives[0][1], damagedRaw,
      label + " fixture must preserve the exact JavaScript storage string");
    assert.deepEqual(store.query(), []);
    assert.equal(store.verify().ok, true);
  });
});

test("malformed and non-array Vault projections are quarantined before repair", () => {
  [
    "{malformed-projection-json",
    JSON.stringify({ not: "a Vault record array" })
  ].forEach((damagedRaw, index) => {
    const storage = new MemoryStorage();
    const store = VaultEventStore.createStore(storage);
    assert.equal(store.ensure().ok, true);
    storage.setItem("oddity-intelligence-vault-v1", damagedRaw);

    const repaired = store.ensure();
    assert.equal(repaired.ok, true);
    assert.equal(repaired.restoredProjection, true);
    const archives = Array.from(storage.map.entries()).filter(([key]) =>
      key.startsWith("apexvoidx-vault-event-log-v1.projection-quarantine."));
    assert.equal(archives.length, 1, "one damaged projection is archived");
    assert.equal(archives[0][1], damagedRaw);
    assert.deepEqual(store.query(), []);
    assert.equal(store.verify().ok, true);
  });
});

test("Vault projection repair fails closed when exact-byte quarantine cannot be written", () => {
  const storage = new MemoryStorage();
  const store = VaultEventStore.createStore(storage);
  assert.equal(store.ensure().ok, true);
  const damagedRaw = JSON.stringify([record("untrusted-projection")]);
  storage.setItem("oddity-intelligence-vault-v1", damagedRaw);

  const originalSetItem = storage.setItem.bind(storage);
  storage.setItem = function (key, value) {
    if (key.startsWith("apexvoidx-vault-event-log-v1.projection-quarantine."))
      throw new Error("synthetic quarantine quota failure");
    originalSetItem(key, value);
  };
  const refused = store.ensure();
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /could not be preserved/);
  assert.equal(storage.getItem("oddity-intelligence-vault-v1"), damagedRaw,
    "the mismatched projection remains untouched when quarantine fails");

  storage.setItem = originalSetItem;
  assert.equal(store.ensure().ok, true,
    "repair can proceed once exact-byte quarantine is available");
  assert.deepEqual(store.query(), []);
});

test("projection rebuild failure retains quarantine and journal for a safe retry", () => {
  const storage = new MemoryStorage();
  const store = VaultEventStore.createStore(storage);
  assert.equal(store.ensure().ok, true);

  const eventKey = "apexvoidx-vault-event-log-v1";
  const projectionKey = "oddity-intelligence-vault-v1";
  const journalBefore = storage.getItem(eventKey);
  const damagedRaw = JSON.stringify([record("projection-rebuild-failure")]);
  storage.setItem(projectionKey, damagedRaw);

  const originalSetItem = storage.setItem.bind(storage);
  storage.setItem = function (key, value) {
    if (key === projectionKey)
      throw new Error("synthetic projection rebuild failure");
    originalSetItem(key, value);
  };

  const refused = store.ensure();
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /projection rebuild could not be verified/i);
  assert.equal(storage.getItem(eventKey), journalBefore,
    "the canonical journal remains unchanged when projection rebuild fails");
  assert.equal(storage.getItem(projectionKey), damagedRaw,
    "the original projection remains present when the rebuild write is refused");

  let archives = Array.from(storage.map.entries()).filter(([key]) =>
    key.startsWith(eventKey + ".projection-quarantine."));
  assert.equal(archives.length, 1);
  assert.equal(archives[0][1], damagedRaw,
    "the exact quarantined projection remains available after rebuild failure");

  storage.setItem = originalSetItem;
  const retried = store.ensure();
  assert.equal(retried.ok, true,
    "repair succeeds when projection writes become available");
  assert.deepEqual(retried.projection, []);
  archives = Array.from(storage.map.entries()).filter(([key]) =>
    key.startsWith(eventKey + ".projection-quarantine."));
  assert.equal(archives.length, 1,
    "retry reuses the exact archive instead of creating or overwriting another");
  assert.equal(archives[0][1], damagedRaw);
  assert.equal(storage.getItem(eventKey), journalBefore);
  assert.equal(store.verify().ok, true);
});

test("Vault query and replay return detached copies", () => {
  const storage = new MemoryStorage();
  const store = VaultEventStore.createStore(storage);
  store.ensure();
  const item = record("detached");
  store.append({ type: "claim-filed", recordId: item.id, payload: { record: item } });
  const projected = store.query();
  projected[0].claim = "caller mutation";
  const events = store.events();
  events[1].payload.record.claim = "event mutation";
  assert.equal(store.query()[0].claim, "Claim detached");
  assert.equal(store.verify().ok, true);
});
