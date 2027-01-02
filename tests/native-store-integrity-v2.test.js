"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const ns = require("../site/assets/native-store.js");

function legacyHash(value) {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return ("0000000" + h.toString(16)).slice(-8);
}
function legacyRecord() {
  const record = ns.createRecord({
    title: "Legacy integrity record",
    claim: "Legacy claim is retained byte for byte during migration",
    source: "test source", locator: "test:1", evidenceRefs: ["evidence:1"]
  }, { now: "2026-12-30T10:00:00.000Z" });
  const oldCanonical = [
    record.id, record.title, record.claim, record.createdAt, record.origin,
    record.provenance.source, record.provenance.locator,
    record.provenance.capturedAt
  ].join("|");
  delete record.integrityVersion;
  delete record.integrityAlgorithm;
  record.integrity = legacyHash(oldCanonical);
  return record;
}

test("AVX-01/G-02: v2 integrity covers every material field and nested value", () => {
  let record = ns.createRecord({
    title: "Canonical integrity record",
    claim: "Every material record field must be covered by integrity.",
    source: "primary source", locator: "source:1", evidenceRefs: ["ev:1"]
  }, { now: "2026-12-30T10:00:00.000Z" });
  record = ns.addInvestigationStep(record, "Check the primary evidence passage",
    { now: "2026-12-30T10:01:00.000Z" });
  record = ns.recordOutcome(record, {
    result: "unresolved",
    evidence: "Conflicting evidence remains and requires further review",
    executedCheck: true
  }, { now: "2026-12-30T10:02:00.000Z" });
  assert.equal(record.integrityVersion, 2);
  assert.equal(record.integrityAlgorithm, "fnv1a-32-non-cryptographic");
  assert.equal(ns.verifyRecord(record), true);

  const mutations = [
    r => { r.id += "-tampered"; },
    r => { r.title += " tampered"; },
    r => { r.claim += " tampered"; },
    r => { r.createdAt = "2026-12-30T10:03:00.000Z"; },
    r => { r.origin = "forged-origin"; },
    r => { r.aiUsed = true; },
    r => { r.provenance.source += " tampered"; },
    r => { r.provenance.locator += " tampered"; },
    r => { r.provenance.capturedAt = "2026-12-30T10:03:00.000Z"; },
    r => { r.provenance.evidenceRefs[0] = "ev:forged"; },
    r => { r.investigation.status = "tampered-status"; },
    r => { r.investigation.steps[0].step += " tampered"; },
    r => { r.outcome.result = "supported"; },
    r => { r.outcome.evidence += " tampered"; },
    r => { r.outcome.recordedAt = "2026-12-30T10:03:00.000Z"; },
    r => { r.outcome.executedCheck = false; },
    r => { r.history[0].note += " tampered"; },
    r => { r.history.push({ at: "2026-12-30T10:03:00.000Z", event: "forged" }); },
    r => { r.integrityVersion = 1; },
    r => { r.integrityAlgorithm = "fnv1a-64"; }
  ];
  for (const mutate of mutations) {
    const altered = structuredClone(record);
    mutate(altered);
    assert.equal(ns.verifyRecord(altered), false, "mutation must invalidate integrity");
  }
});

test("AVX-01: legacy records remain readable until explicit migration", () => {
  const legacy = legacyRecord();
  assert.equal(ns.verifyRecord(legacy), true);
  const preview = ns.previewIntegrityMigration([legacy]);
  assert.equal(preview.migratableCount, 1);
  assert.equal(preview.invalidCount, 0);
  assert.equal(preview.requiresLegacyOwnerReview, true);
  assert.deepEqual(preview.legacyReviewRecords[0].unprotectedFields,
    ["provenance.evidenceRefs", "investigation", "outcome", "history"]);
  assert.equal(ns.verifyRecord(legacy), true, "preview must not mutate legacy input");
  assert.equal(legacy.integrityVersion, undefined);
});

test("AVX-01: migration requires explicit owner confirmation, is idempotent and reversible", () => {
  const legacy = legacyRecord();
  assert.throws(() => ns.applyIntegrityMigration([legacy], {
    ownerConfirmed: false, reviewedLegacyFields: true,
    reviewNote: "Review legacy data before migration"
  }), /local owner assertion.*not authenticated/i);
  assert.throws(() => ns.applyIntegrityMigration([legacy], {
    ownerConfirmed: true, reviewNote: "Review legacy data before migration"
  }), /review of legacy unprotected fields/i);
  const first = ns.applyIntegrityMigration([legacy], {
    ownerConfirmed: true, reviewedLegacyFields: true,
    reviewNote: "Owner inspected unprotected legacy evidence and approved explicit integrity format migration",
    now: "2026-12-30T11:00:00.000Z"
  });
  assert.equal(first.migratedRecords.length, 1);
  assert.equal(first.migratedRecords[0].integrityVersion, 2);
  assert.equal(first.ownerAssertionAttribution, "local-owner-assertion-not-authenticated");
  assert.equal(ns.verifyRecord(first.migratedRecords[0]), true);
  assert.deepEqual(first.originalRecords, [legacy]);
  const second = ns.applyIntegrityMigration(first.migratedRecords, {
    ownerConfirmed: true,
    reviewNote: "Repeated migration should be idempotent",
    now: "2026-12-30T11:01:00.000Z"
  });
  assert.equal(second.migratedCount, 0);
  assert.deepEqual(second.migratedRecords, first.migratedRecords);
  assert.deepEqual(ns.rollbackIntegrityMigration(first), [legacy]);
});

test("AVX-01: storage migration is preview-only until applied and rollback preserves exact legacy bytes", () => {
  const backing = {};
  const storage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) { backing[k] = String(v); },
    removeItem(k) { delete backing[k]; }
  };
  const legacy = legacyRecord();
  const originalRaw = JSON.stringify([legacy]);
  backing[ns.KEY] = originalRaw;
  const adapter = ns.storageAdapter(storage);
  const preview = adapter.previewIntegrityMigration();
  assert.equal(preview.migratableCount, 1);
  assert.equal(backing[ns.KEY], originalRaw, "preview must not write");
  assert.throws(() => adapter.applyIntegrityMigration({
    ownerConfirmed: false, reviewedLegacyFields: true,
    reviewNote: "No owner confirmation"
  }), /local owner assertion.*not authenticated/i);
  assert.throws(() => adapter.applyIntegrityMigration({
    ownerConfirmed: true, reviewNote: "Owner approved explicit migration after backup review"
  }), /review of legacy unprotected fields/i);
  const applied = adapter.applyIntegrityMigration({
    ownerConfirmed: true, reviewedLegacyFields: true,
    reviewNote: "Owner inspected unprotected legacy fields and approved explicit migration after backup review",
    now: "2026-12-30T12:00:00.000Z"
  });
  assert.equal(adapter.load()[0].integrityVersion, 2);
  assert.ok(applied.migrationId);
  assert.equal(adapter.rollbackIntegrityMigration(applied.migrationId).rolledBack, true);
  assert.equal(backing[ns.KEY], originalRaw, "rollback must restore exact original serialized bytes");
  assert.equal(adapter.load()[0].integrityVersion, undefined);
});


test("AVX-01/G-02: nested recovery-review metadata is covered by v2 integrity", () => {
  const record = ns.createRecord({
    title: "Recovery review integrity record",
    claim: "Owner review metadata must be covered by the same full-record integrity tag."
  }, { now: "2026-12-30T13:00:00.000Z" });
  const backing = {};
  const storage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) { backing[k] = String(v); },
    removeItem(k) { delete backing[k]; }
  };
  const prepared = ns.storageAdapter(storage).prepareRecoveryRecords([record], {
    ownerReviewed: true,
    reviewNote: "Owner reviewed preservation package and confirmed record integrity metadata.",
    now: "2026-12-30T13:01:00.000Z"
  });
  assert.equal(ns.verifyRecord(prepared.records[0]), true);
  const altered = structuredClone(prepared.records[0]);
  altered.recoveryReview.reviewNote += " tampered";
  assert.equal(ns.verifyRecord(altered), false);
});


function legacyRecordWithUnprotectedOutcome() {
  const record = legacyRecord();
  // v1 canonical() was calculated before this material field was appended.
  // The field therefore models a legacy record whose uncovered content was
  // changed without changing its historical integrity tag.
  record.outcome = {
    result: "unresolved",
    evidence: "Original outcome evidence retained in the legacy record",
    recordedAt: "2026-12-30T10:05:00.000Z",
    executedCheck: false
  };
  return record;
}

test("AVX-01 red-before: v1 accepts tampering in an uncovered outcome.evidence field", () => {
  const record = legacyRecordWithUnprotectedOutcome();
  assert.equal(ns.verifyRecord(record), true, "untampered legacy fixture must pass its v1 tag");
  record.outcome.evidence = "TAMPERED: replacement outcome evidence";
  assert.equal(ns.verifyRecord(record), true,
    "v1 canonical() omitted outcome.evidence, so the same tag still verifies");
});

test("AVX-01 fix-after: v2 rejects tampering in the same migrated outcome.evidence field", () => {
  const record = legacyRecordWithUnprotectedOutcome();
  assert.equal(ns.verifyRecord(record), true, "same legacy fixture must pass before migration");
  const migration = ns.applyIntegrityMigration([record], {
    ownerConfirmed: true,
    reviewedLegacyFields: true,
    reviewNote: "AVX-01 red-green demonstration: inspect legacy uncovered outcome evidence before v2 migration",
    now: "2026-12-30T14:00:00.000Z"
  });
  const migrated = migration.migratedRecords[0];
  assert.equal(migrated.integrityVersion, 2);
  assert.equal(ns.verifyRecord(migrated), true, "v2 migration must seal the same material field");
  migrated.outcome.evidence = "TAMPERED: replacement outcome evidence";
  assert.equal(ns.verifyRecord(migrated), false,
    "v2 canonicalV2() includes outcome.evidence and must reject the same tamper");
});


test("WP-03: Native Store migration is writer-gated and restores exact legacy bytes", async () => {
  const backing = {};
  const storage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) { backing[k] = String(v); },
    removeItem(k) { delete backing[k]; }
  };
  const legacy = legacyRecord();
  const originalRaw = JSON.stringify([legacy]);
  backing[ns.KEY] = originalRaw;
  const readerElection = {
    snapshot() { return { state:"reader" }; },
    withWriter() { return Promise.reject(Object.assign(new Error("tab is read-only"), { name:"ReadOnlyWriterError" })); }
  };
  const reader = ns.createWriterAdapter(storage, readerElection);
  assert.equal(reader.previewIntegrityMigration().migratableCount, 1);
  await assert.rejects(reader.applyIntegrityMigration({
    ownerConfirmed:true, reviewedLegacyFields:true,
    reviewNote:"Reader cannot perform this migration."
  }), /read-only/);
  assert.equal(backing[ns.KEY], originalRaw);
  const writerElection = {
    snapshot() { return { state:"writer" }; },
    withWriter(callback) { return Promise.resolve(callback()); }
  };
  const writer = ns.createWriterAdapter(storage, writerElection);
  const applied = await writer.applyIntegrityMigration({
    ownerConfirmed:true, reviewedLegacyFields:true,
    reviewNote:"Owner inspected the unprotected legacy fields and approved this explicit reversible migration.",
    now:"2026-12-30T15:00:00.000Z"
  });
  assert.equal(applied.applied, true);
  assert.equal(writer.load()[0].integrityVersion, 2);
  const rolled = await writer.rollbackIntegrityMigration(applied.migrationId);
  assert.equal(rolled.rolledBack, true);
  assert.equal(backing[ns.KEY], originalRaw);
  assert.equal(writer.load()[0].integrityVersion, undefined);
});


test("WP-03: Native Store migration preview never quarantines or mutates corrupt stored bytes", () => {
  const backing = {};
  const writes = [];
  const storage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) { writes.push([k,String(v)]); backing[k] = String(v); },
    removeItem(k) { writes.push([k,null]); delete backing[k]; }
  };
  const raw = "{ preserve this unreadable value byte for byte";
  backing[ns.KEY] = raw;
  const adapter = ns.storageAdapter(storage);
  assert.throws(() => adapter.previewIntegrityMigration(),
    /preview refused unreadable JSON.*original bytes were not changed/i);
  assert.equal(backing[ns.KEY], raw);
  assert.deepEqual(writes, [],
    "a migration preview must not write quarantine, lock, backup or canonical keys");

  const invalidRaw = JSON.stringify([{ id:"not-a-valid-native-record" }]);
  backing[ns.KEY] = invalidRaw;
  const preview = adapter.previewIntegrityMigration();
  assert.equal(preview.count, 1);
  assert.equal(preview.invalidCount, 1);
  assert.equal(preview.migratableCount, 0);
  assert.equal(backing[ns.KEY], invalidRaw);
  assert.deepEqual(writes, [],
    "invalid-record preview must report the problem without creating quarantine side effects");
});
