"use strict";

const assert = require("node:assert/strict");
const diagnostics = require("../site/assets/local-diagnostics.js");
const test = require("node:test");

class MemoryStorage {
  constructor(entries = {}) {
    this.map = new Map(Object.entries(entries));
    this.writes = 0;
    this.removals = 0;
    this.reads = [];
  }
  get length() { return this.map.size; }
  key(index) { return Array.from(this.map.keys())[index] ?? null; }
  getItem(key) {
    this.reads.push(key);
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.writes++;
    this.map.set(String(key), String(value));
  }
  removeItem(key) {
    this.removals++;
    this.map.delete(key);
  }
}

const SECRET = "PRIVATE-CLAIM-AND-CREDENTIAL-MUST-NEVER-LEAK";
const KEYS = {
  alk: "apexvoidx-learning-kernel-v2",
  alkQuarantine: "apexvoidx-learning-kernel-v2-quarantine",
  native: "apexvoidx.native-store.v1",
  nativeQuarantine: "apexvoidx.native-store.v1.quarantine.v1",
  nativeLock: "apexvoidx.native-store.v1.quarantine-lock.v1",
  vaultLog: "apexvoidx-vault-event-log-v1",
  vaultProjection: "oddity-intelligence-vault-v1",
  vaultQuarantinePrefix: "apexvoidx-vault-event-log-v1.projection-quarantine.",
  clr: "apexvoidx-clr-ledger-v1",
  clrQuarantine: "apexvoidx-clr-ledger-v1-quarantine",
  clrPendingQuarantine: "apexvoidx-clr-ledger-v1-pending-quarantine",
  queue: "apexvoidx-experience-bridge-v1",
  queueQuarantine: "apexvoidx-experience-bridge-v1-quarantine"
};

function stable(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  return "{" + Object.keys(value).sort().map(key =>
    JSON.stringify(key) + ":" + stable(value[key])).join(",") + "}";
}
function fnv1a(value) {
  let h = 0x811c9dc5;
  for (const ch of String(value)) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return ("0000000" + h.toString(16)).slice(-8);
}
function nativeRecord() {
  const record = {
    id: "synthetic-record",
    title: SECRET,
    claim: SECRET,
    createdAt: "2026-12-30T12:00:00.000Z",
    origin: "native-core",
    aiUsed: false,
    provenance: {
      source: SECRET,
      locator: SECRET,
      capturedAt: "2026-12-30T12:00:00.000Z"
    }
  };
  const p = record.provenance;
  record.integrity = fnv1a([
    record.id, record.title, record.claim, record.createdAt,
    record.origin, p.source, p.locator, p.capturedAt
  ].join("|"));
  return record;
}
function mockHode() {
  return { sha256Hex: value => "sha256-test:" + value.length + ":" + fnv1a(value) };
}
function validVaultLog(hode) {
  const event = {
    schema: "apexvoidx-vault-event",
    seq: 1,
    id: "vlt-00000001-test",
    type: "vault.initialized",
    recordId: null,
    at: "2026-12-30T12:00:00.000Z",
    payload: { private: SECRET },
    previousHash: "genesis",
    idempotencyKey: "synthetic-init"
  };
  event.hash = hode.sha256Hex(stable(event));
  return {
    schema: "apexvoidx-vault-event-log",
    version: 1,
    createdAt: "2026-12-30T12:00:00.000Z",
    events: [event],
    length: 1,
    head: event.hash
  };
}
function helpers() {
  return {
    hode: mockHode(),
    learningKernel: {
      createKernel() {
        return { verifyExport(state) {
          return { ok: state && state.version === "alk-v2" &&
            Array.isArray(state.events) && state.length === state.events.length };
        } };
      }
    },
    resilience: {
      createLedger() {
        return { importState(state) {
          return { ok: state && state.version === "clr-v1" &&
            Array.isArray(state.events) && state.length === state.events.length };
        } };
      }
    }
  };
}



test("privacy: report includes counts and state, never private record values", () => {
  const h = helpers();
  const alk = {
    version: "alk-v2", length: 1, head: "test-head",
    events: [{
      seq: 1, at: "2026-12-30T12:00:00.000Z", category: "bug",
      outcome: "failure", title: SECRET, detail: SECRET,
      component: "test", tags: [SECRET]
    }]
  };
  const clr = {
    version: "clr-v1", length: 1, head: "clr-head",
    events: [{ title: SECRET, detail: SECRET, category: "bug" }],
    lessons: { private: { title: SECRET, prevention: SECRET } }
  };
  const queue = { version: "seb-v2", events: [{ detail: SECRET }] };
  const storage = new MemoryStorage({
    [KEYS.alk]: JSON.stringify(alk),
    [KEYS.native]: JSON.stringify([nativeRecord()]),
    [KEYS.vaultLog]: JSON.stringify(validVaultLog(h.hode)),
    [KEYS.vaultProjection]: JSON.stringify([{ id: "private", claim: SECRET }]),
    [KEYS.clr]: JSON.stringify(clr),
    [KEYS.queue]: JSON.stringify(queue),
    [KEYS.nativeQuarantine]: JSON.stringify({ raw: SECRET }),
    [KEYS.vaultQuarantinePrefix + "20261230120000"]: SECRET
  });
  const report = diagnostics.createReport({
    storage, ...h, now: () => "2026-12-30T16:00:00.000Z"
  });
  const serialized = JSON.stringify(report);
  assert.equal(serialized.includes(SECRET), false);
  assert.equal(report.schema, "apexvoidx-local-diagnostics");
  assert.equal(report.app.releaseState, "unreleased-candidate");
  assert.equal(report.privacy.rawRecordsIncluded, false);
  assert.equal(report.privacy.claimOrEvidenceTextIncluded, false);
  assert.equal(report.privacy.credentialsOrStorageBytesIncluded, false);
  assert.equal(report.stores.learningKernel.eventCount, 1);
  assert.equal(report.stores.learningKernel.chain, "valid");
  assert.equal(report.stores.nativeStore.recordCount, 1);
  assert.equal(report.stores.nativeStore.integrityValidCount, 1);
  assert.equal(report.stores.vaultJournal.eventCount, 1);
  assert.equal(report.stores.vaultJournal.chain, "valid");
  assert.equal(report.stores.vaultJournal.projectionRecordCount, 1);
  assert.equal(report.stores.vaultJournal.projectionComparison, "not-run-read-only");
  assert.equal(report.stores.operationalLedger.eventCount, 1);
  assert.equal(report.stores.operationalLedger.lessonCount, 1);
  assert.equal(report.stores.experienceQueue.pendingEventCount, 1);
  assert.equal(report.lastLocalOperation.category, "bug");
  assert.equal(report.lastLocalOperation.outcome, "failure");
  assert.equal(report.stores.nativeStore.quarantineCount, 1);
  assert.equal(report.stores.vaultJournal.quarantineCount, 1);
});

test("tampered free-form store metadata is never echoed into the report", () => {
  const h = helpers();
  const alk = {
    version: SECRET, length: 1, head: SECRET,
    events: [{
      seq: 1, at: SECRET, category: SECRET, outcome: SECRET,
      title: SECRET, detail: SECRET, component: SECRET, tags: [SECRET]
    }]
  };
  const clr = {
    version: SECRET, length: 0, head: SECRET, events: [], lessons: {}
  };
  const queue = { version: SECRET, events: [{ detail: SECRET }] };
  const vault = {
    schema: SECRET, version: 1, length: 0, head: SECRET, events: []
  };
  const storage = new MemoryStorage({
    [KEYS.alk]: JSON.stringify(alk),
    [KEYS.native]: JSON.stringify([]),
    [KEYS.vaultLog]: JSON.stringify(vault),
    [KEYS.clr]: JSON.stringify(clr),
    [KEYS.queue]: JSON.stringify(queue)
  });
  const report = diagnostics.createReport({ storage, ...h });
  const serialized = JSON.stringify(report);
  assert.equal(serialized.includes(SECRET), false);
  assert.equal(report.lastLocalOperation.state, "not-available");
  assert.equal(report.stores.learningKernel.schemaVersion, "unknown");
  assert.equal(report.stores.operationalLedger.schemaVersion, "unknown");
  assert.equal(report.stores.experienceQueue.schemaVersion, "unknown");
});

test("read-only: generation performs no writes, removals, or key mutations", () => {
  const h = helpers();
  const initial = {
    [KEYS.alk]: JSON.stringify({
      version: "alk-v2", length: 0, head: "genesis", events: []
    }),
    [KEYS.native]: "not-json-" + SECRET,
    [KEYS.vaultLog]: "{broken-" + SECRET,
    [KEYS.clr]: JSON.stringify({
      version: "clr-v1", length: 0, head: "genesis", events: [], lessons: {}
    })
  };
  const storage = new MemoryStorage(initial);
  const before = Array.from(storage.map.entries());
  const report = diagnostics.createReport({ storage, ...h });
  assert.equal(report.storage.writeCapability, "not tested; diagnostics are read-only");
  assert.equal(storage.writes, 0);
  assert.equal(storage.removals, 0);
  assert.deepEqual(Array.from(storage.map.entries()), before);
  assert.equal(JSON.stringify(report).includes(SECRET), false);
  assert.ok(storage.reads.length > 0);
});

test("corrupt or unavailable stores are reported with normalized states only", () => {
  const h = helpers();
  const storage = new MemoryStorage({
    [KEYS.alk]: "{private=" + SECRET,
    [KEYS.native]: JSON.stringify([{ title: SECRET, integrity: "bad" }]),
    [KEYS.clr]: JSON.stringify({ version: "wrong", events: [], lessons: {}, length: 0 })
  });
  const report = diagnostics.createReport({ storage, ...h });
  assert.equal(report.stores.learningKernel.state, "invalid-json");
  assert.equal(report.stores.learningKernel.chain, "not-verified");
  assert.equal(report.stores.nativeStore.integrityInvalidCount, 1);
  assert.equal(report.stores.operationalLedger.chain, "invalid");
  assert.equal(JSON.stringify(report).includes(SECRET), false);

  const blocked = {
    getItem() { throw new Error("private message " + SECRET); }
  };
  const partial = diagnostics.createReport({ storage: blocked, ...h });
  assert.equal(partial.stores.learningKernel.state, "unavailable");
  assert.equal(JSON.stringify(partial).includes(SECRET), false);
});

test("quota estimate is numeric metadata only and failure is normalized", async () => {
  const report = diagnostics.createReport({ storage: new MemoryStorage(), ...helpers() });
  await diagnostics.addQuotaEstimate(report, {
    estimate: async () => ({ usage: 1234, quota: 9876, privateField: SECRET })
  });
  assert.deepEqual(report.storage.quota, {
    state: "available", usageBytes: 1234, quotaBytes: 9876
  });
  assert.equal(JSON.stringify(report).includes(SECRET), false);

  await diagnostics.addQuotaEstimate(report, {
    estimate: async () => { throw new Error(SECRET); }
  });
  assert.deepEqual(report.storage.quota, { state: "unavailable" });
});

test("missing local storage produces a truthful partial report", () => {
  const report = diagnostics.createReport({ storage: null });
  assert.equal(report.storage.localStorage, "unavailable");
  assert.equal(report.verification.localChecks, "partial");
  assert.equal(report.privacy.networkRequests, false);
});

