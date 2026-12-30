"use strict";
const test = require("node:test"), assert = require("node:assert");
const ns = require("../site/assets/native-store.js");
test("AVX-EXEC-01 offline-native: store restart retrieve provenance investigation outcome", () => {
  const backing = {};
  const storage = { getItem: k => backing[k] || null, setItem: (k, v) => { backing[k] = v; } };
  const adapter = ns.storageAdapter(storage);
  let record = ns.createRecord({ title: "Reservoir gauge check",
    claim: "Reservoir level rose 12 percent in March 2026",
    source: "agency gauge", locator: "table 1", evidenceRefs: ["passage:1"] },
    { now: "2026-12-26T23:00:00Z" });
  assert.strictEqual(record.aiUsed, false);
  assert.strictEqual(record.origin, "native-core");
  adapter.save([record]);
  // restart: fresh adapter over same backing store
  const restarted = ns.storageAdapter(storage);
  const loaded = restarted.load();
  assert.strictEqual(loaded.length, 1);
  assert.strictEqual(ns.retrieve(loaded, "reservoir")[0].provenance.source, "agency gauge");
  record = ns.addInvestigationStep(loaded[0], "Counter-search for gauge calibration record",
    { now: "2026-12-26T23:05:00Z" });
  record = ns.recordOutcome(record, { result: "supported",
    evidence: "Agency calibration certificate and gauge table agree", executedCheck: true },
    { now: "2026-12-26T23:10:00Z" });
  restarted.save([record]);
  const final = ns.storageAdapter(storage).load()[0];
  assert.strictEqual(final.outcome.result, "supported");
  assert.strictEqual(final.history.length, 3);
  assert.strictEqual(final.claim, "Reservoir level rose 12 percent in March 2026");
  // tamper refused on load/import/save
  const tampered = JSON.parse(JSON.stringify(final)); tampered.claim = "Changed claim text here";
  assert.strictEqual(ns.verifyRecord(tampered), false);
  assert.throws(() => restarted.save([tampered]), /integrity/);
  assert.throws(() => restarted.importJson(JSON.stringify([tampered])), /tampered/);
  assert.strictEqual(restarted.importJson(restarted.exportJson([final])).length, 1);
});

test("damaged native-store records are quarantined and cannot be erased by a later save", () => {
  const backing = {};
  const storage = {
    getItem: k => Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null,
    setItem: (k, v) => { backing[k] = String(v); }
  };
  const adapter = ns.storageAdapter(storage);
  const first = ns.createRecord({
    title: "First preservation check",
    claim: "First independent record remains present"
  }, { now: "2026-12-27T10:00:00Z" });
  const second = ns.createRecord({
    title: "Second preservation check",
    claim: "Second independent record remains present"
  }, { now: "2026-12-27T10:01:00Z" });

  adapter.save([first, second]);
  const stored = JSON.parse(backing[ns.KEY]);
  stored[1].claim = "Altered record should not be silently discarded";
  backing[ns.KEY] = JSON.stringify(stored);
  const damagedBytes = backing[ns.KEY];

  assert.throws(() => adapter.load(), /quarantin|corrupt|integrity/i,
    "load must report corruption instead of returning a filtered subset");
  assert.strictEqual(backing[ns.KEY], damagedBytes,
    "the authoritative damaged bytes must remain untouched");
  assert.ok(backing[ns.QUARANTINE_KEY],
    "the original damaged bytes must also be retained in quarantine");
  assert.strictEqual(JSON.parse(backing[ns.QUARANTINE_KEY]).raw, damagedBytes,
    "quarantine must preserve the exact original bytes");

  assert.throws(() => adapter.save([first]), /quarantin|corrupt|integrity/i,
    "a subsequent save must be blocked until recovery");
  assert.strictEqual(backing[ns.KEY], damagedBytes,
    "a save must not erase the damaged record");
});

test("native-store recovery requires verified replacement and keeps the quarantined original", () => {
  const backing = {};
  const storage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) { backing[k] = String(v); },
    removeItem(k) { delete backing[k]; }
  };
  const adapter = ns.storageAdapter(storage);
  const original = ns.createRecord({ title: "Recovery source record",
    claim: "Original source record survives corruption" }, { now: "2026-12-27T11:00:00Z" });
  const recovered = ns.createRecord({ title: "Recovered second record",
    claim: "Second record restored from owner verified backup" }, { now: "2026-12-27T11:01:00Z" });
  adapter.save([original]);
  backing[ns.KEY] = "{ damaged";
  const damagedBytes = backing[ns.KEY];
  assert.throws(() => adapter.load(), /quarantin|corrupt/i);
  const archiveBytes = backing[ns.QUARANTINE_KEY];
  const recoveryExport = adapter.exportRecoveryPackage();
  assert.throws(() => adapter.confirmRecoveryExport(recoveryExport.id), /downloaded before it can be confirmed/i);
  adapter.noteRecoveryExportStarted(recoveryExport.id);
  adapter.confirmRecoveryExport(recoveryExport.id);

  assert.throws(() => adapter.recover([{ id: "invalid" }],
    { exportConfirmationId: recoveryExport.id }), /recovery records.*integrity/i);
  assert.strictEqual(backing[ns.KEY], damagedBytes, "invalid recovery data must not replace the source");
  assert.strictEqual(backing[ns.QUARANTINE_KEY], archiveBytes, "quarantine must remain intact");

  adapter.recover([original, recovered], { exportConfirmationId: recoveryExport.id });
  assert.strictEqual(backing[ns.KEY], JSON.stringify([original, recovered]));
  assert.strictEqual(backing[ns.QUARANTINE_KEY], archiveBytes,
    "successful recovery must retain the original damaged bytes as an archive");
  assert.strictEqual(adapter.load().length, 2);
});

test("native-store preserves damaged source bytes when quota prevents quarantine copy", () => {
  const backing = {};
  let quotaBlocksQuarantine = false;
  const storage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) {
      if (quotaBlocksQuarantine && k.indexOf(ns.QUARANTINE_KEY) === 0)
        throw new Error("QuotaExceededError");
      backing[k] = String(v);
    }
  };
  const adapter = ns.storageAdapter(storage);
  const first = ns.createRecord({ title: "Quota preservation record",
    claim: "A failed quarantine copy must not destroy source bytes" },
    { now: "2026-12-27T12:00:00Z" });
  adapter.save([first]);
  backing[ns.KEY] = "{ damaged but still original";
  const damagedBytes = backing[ns.KEY];
  quotaBlocksQuarantine = true;

  assert.throws(() => adapter.load(), /original bytes remain in place|corruption detected/i);
  assert.strictEqual(backing[ns.KEY], damagedBytes);
  assert.throws(() => adapter.save([first]), /original bytes remain in place|corruption detected/i);
  assert.strictEqual(backing[ns.KEY], damagedBytes,
    "a failed quarantine attempt must never fall through to a destructive save");
});

test("locked Native Store recovery export preserves original bytes and every quarantine archive", () => {
  const backing = {};
  const storage = {
    get length() { return Object.keys(backing).length; },
    key(i) { return Object.keys(backing)[i] || null; },
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) { backing[k] = String(v); },
    removeItem(k) { delete backing[k]; }
  };
  const adapter = ns.storageAdapter(storage);
  const first = ns.createRecord({ title: "Export preservation one",
    claim: "First record will be preserved exactly" }, { now: "2026-12-27T13:00:00Z" });
  const second = ns.createRecord({ title: "Export preservation two",
    claim: "Second record will be preserved exactly" }, { now: "2026-12-27T13:01:00Z" });
  adapter.save([first, second]);
  const parsed = JSON.parse(backing[ns.KEY]);
  parsed[1].claim = "Tampered record remains in the exported raw value";
  backing[ns.KEY] = JSON.stringify(parsed);
  const originalRaw = backing[ns.KEY];
  backing[ns.QUARANTINE_KEY] = "pre-existing quarantine archive A";
  backing[ns.QUARANTINE_KEY + ".1"] = "pre-existing quarantine archive B";

  assert.throws(() => adapter.load(), /quarantin|corrupt/i);
  assert.ok(backing[ns.QUARANTINE_KEY + ".2"], "new archive should be allocated without overwriting earlier archives");
  const generatedArchive = backing[ns.QUARANTINE_KEY + ".2"];
  const lockRaw = backing[ns.KEY + ".quarantine-lock.v1"];
  const recoveryExport = adapter.exportRecoveryPackage();
  assert.throws(() => adapter.confirmRecoveryExport(recoveryExport.id), /downloaded before it can be confirmed/i);
  const pkg = JSON.parse(recoveryExport.json);

  assert.strictEqual(pkg.format, "apexvoidx-native-store-recovery-v1");
  assert.strictEqual(pkg.original.key, ns.KEY);
  assert.strictEqual(pkg.original.raw, originalRaw, "raw original storage value must be exact");
  assert.strictEqual(pkg.lock.raw, lockRaw, "lock state must be included");
  assert.deepStrictEqual(pkg.quarantine.map(x => x.key).sort(), [
    ns.QUARANTINE_KEY, ns.QUARANTINE_KEY + ".1",
    ns.QUARANTINE_KEY + ".2"
  ].sort());
  assert.strictEqual(pkg.quarantine.find(x => x.key === ns.QUARANTINE_KEY).raw,
    "pre-existing quarantine archive A");
  assert.strictEqual(pkg.quarantine.find(x => x.key === ns.QUARANTINE_KEY + ".1").raw,
    "pre-existing quarantine archive B");
  assert.strictEqual(pkg.quarantine.find(x => x.key === ns.QUARANTINE_KEY + ".2").raw,
    generatedArchive);
  assert.strictEqual(backing[ns.KEY], originalRaw, "export must not alter the authoritative value");
});

test("recovery after quarantine quota failure requires exported copy and explicit confirmation", () => {
  const backing = {};
  let quotaBlocksQuarantine = false;
  const storage = {
    get length() { return Object.keys(backing).length; },
    key(i) { return Object.keys(backing)[i] || null; },
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) {
      if (quotaBlocksQuarantine && k.indexOf(ns.QUARANTINE_KEY) === 0)
        throw new Error("QuotaExceededError");
      backing[k] = String(v);
    },
    removeItem(k) { delete backing[k]; }
  };
  const adapter = ns.storageAdapter(storage);
  const damagedRecord = ns.createRecord({ title: "No quarantine capacity",
    claim: "A trusted backup should restore the original record" },
    { now: "2026-12-27T14:00:00Z" });
  const trustedBackup = ns.createRecord({ title: "Trusted external backup",
    claim: "Trusted external backup includes verified replacement" },
    { now: "2026-12-27T14:01:00Z" });
  adapter.save([damagedRecord]);
  backing[ns.KEY] = "{ damaged without quarantine";
  const originalRaw = backing[ns.KEY];
  quotaBlocksQuarantine = true;

  assert.throws(() => adapter.load(), /original bytes remain in place|corruption detected/i);
  assert.strictEqual(backing[ns.KEY], originalRaw);
  assert.strictEqual(backing[ns.KEY + ".quarantine-lock.v1"], undefined);
  assert.strictEqual(Object.keys(backing).some(k => k.indexOf(ns.QUARANTINE_KEY) === 0), false);

  assert.throws(() => adapter.recover([trustedBackup]),
    /download the original bytes.*explicitly confirm/i,
    "recovery must be blocked until the original is exported and confirmed");
  assert.strictEqual(backing[ns.KEY], originalRaw, "refused recovery must leave original bytes untouched");

  const staleExport = adapter.exportRecoveryPackage();
  adapter.noteRecoveryExportStarted(staleExport.id);
  backing[ns.KEY] = originalRaw + " changed";
  assert.throws(() => adapter.confirmRecoveryExport(staleExport.id), /changed after export/i,
    "confirmation must be refused when stored bytes changed after export");
  assert.strictEqual(backing[ns.KEY], originalRaw + " changed");

  // Recreate the exact damaged state and export a fresh recovery copy.
  backing[ns.KEY] = originalRaw;
  const recoveryExport = adapter.exportRecoveryPackage();
  const pkg = JSON.parse(recoveryExport.json);
  assert.strictEqual(pkg.original.raw, originalRaw);
  assert.deepStrictEqual(pkg.quarantine, []);
  adapter.noteRecoveryExportStarted(recoveryExport.id);
  adapter.confirmRecoveryExport(recoveryExport.id);

  assert.strictEqual(backing[ns.KEY], originalRaw,
    "confirming the export still must not overwrite the original");
  assert.throws(() => adapter.recover([trustedBackup]),
    /download the original bytes.*explicitly confirm/i,
    "recovery must require the exact confirmation token");
  assert.strictEqual(backing[ns.KEY], originalRaw);

  adapter.recover([trustedBackup], { exportConfirmationId: recoveryExport.id });
  assert.deepStrictEqual(JSON.parse(backing[ns.KEY]), [trustedBackup]);
  assert.strictEqual(adapter.load().length, 1);
});

test("Native Store recovery controls are present and wired to export, confirmation and restore", () => {
  const fs = require("node:fs");
  const html = fs.readFileSync(require("node:path").join(__dirname,
    "../site/intelligence/index.html"), "utf8");
  const ui = fs.readFileSync(require("node:path").join(__dirname,
    "../site/assets/native-store-ui.js"), "utf8");
  [
    "native-store-recovery-export", "native-store-recovery-confirm",
    "native-store-recovery-import", "native-store-recovery-pick", "native-store-recovery-run", "native-store-recovery-start-empty", "native-store-backup-reminder"
  ].forEach(id => assert.match(html, new RegExp('id="' + id + '"')));
  assert.match(ui, /exportRecoveryPackage/);
  assert.match(ui, /noteRecoveryExportStarted/);
  assert.match(ui, /confirmRecoveryExport/);
  assert.match(ui, /window\.confirm/);
  assert.match(html, /native-store-recovery-records/);
  assert.match(html, /native-store-recovery-reviewed/);
  assert.match(ui, /inspectRecoveryPackage/);
  assert.match(ui, /prepareRecoveryRecords/);
  assert.match(ui, /Restore /);
  assert.match(ui, /records added after this backup/);
  assert.match(ui, /adapter\.startEmpty/);
  assert.match(ui, /Start the Native Store empty with 0 records/);
  assert.match(html, /records added afterwards/);
  assert.match(html, /Browser storage is local to this origin and is not a backup/);
  assert.match(ui, /adapter\.writeExclusive\(function \(\) \{[\s\S]*?adapter\.recover\(preparedRecoveryRecords, \{/);
});

test("a preservation package can be used to repair and restore without an earlier healthy backup", () => {
  const backing = {};
  const storage = {
    get length() { return Object.keys(backing).length; },
    key(i) { return Object.keys(backing)[i] || null; },
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) { backing[k] = String(v); },
    removeItem(k) { delete backing[k]; }
  };
  const adapter = ns.storageAdapter(storage);
  const first = ns.createRecord({ title: "Original record alpha",
    claim: "The original verified claim text is preserved here" },
    { now: "2026-12-27T15:00:00Z" });
  const second = ns.createRecord({ title: "Original record beta",
    claim: "Another independent original claim remains in the record" },
    { now: "2026-12-27T15:01:00Z" });
  adapter.save([first, second]);

  const damaged = JSON.parse(backing[ns.KEY]);
  damaged[0].claim = "Altered record content requiring owner review and repair";
  backing[ns.KEY] = JSON.stringify(damaged);
  const damagedBytes = backing[ns.KEY];
  assert.throws(() => adapter.load(), /quarantin|corrupt/i);

  const recoveryExport = adapter.exportRecoveryPackage();
  adapter.noteRecoveryExportStarted(recoveryExport.id);
  adapter.confirmRecoveryExport(recoveryExport.id);
  const packageData = JSON.parse(recoveryExport.json);
  const inspected = adapter.inspectRecoveryPackage(packageData);

  assert.strictEqual(inspected.count, 2);
  assert.strictEqual(inspected.verifiedCount, 1);
  assert.deepStrictEqual(inspected.invalidRecords.map(x => x.index), [0]);
  assert.strictEqual(inspected.originalRaw, damagedBytes);
  assert.strictEqual(inspected.quarantineCount, 1);

  assert.throws(() => adapter.prepareRecoveryRecords(inspected.records, {
    ownerReviewed: false, reviewNote: "Not independently reviewed"
  }), /explicit owner review/i);
  assert.throws(() => adapter.prepareRecoveryRecords(inspected.records, {
    ownerReviewed: true, reviewNote: "short"
  }), /substantive note/i);
  const prepared = adapter.prepareRecoveryRecords(inspected.records, {
    ownerReviewed: true,
    reviewNote: "Owner independently reviewed the record against the primary source and confirms its displayed content.",
    now: "2026-12-27T15:30:00Z"
  });
  assert.strictEqual(prepared.count, 2);
  assert.strictEqual(prepared.repairedCount, 1);
  assert.strictEqual(prepared.records[0].claim, damaged[0].claim,
    "owner-approved displayed values are preserved; no claim text is silently discarded");
  assert.strictEqual(prepared.records[0].recoveryReview.method,
    "owner-reviewed-native-store-v2-repair");
  assert.strictEqual(ns.verifyRecord(prepared.records[0]), true);
  assert.strictEqual(ns.verifyRecord(prepared.records[1]), true);

  adapter.recover(prepared.records, { exportConfirmationId: recoveryExport.id });
  const restored = adapter.load();
  assert.strictEqual(restored.length, 2);
  assert.strictEqual(restored[0].claim, damaged[0].claim);
  assert.strictEqual(restored[0].recoveryReview.reviewNote,
    "Owner independently reviewed the record against the primary source and confirms its displayed content.");
  assert.strictEqual(backing[ns.QUARANTINE_KEY] !== undefined, true,
    "the original quarantine archive remains available after package-based recovery");
});

test("Native Store refuses an empty recovery payload, including a valid JSON [] file", () => {
  const backing = {};
  const storage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) { backing[k] = String(v); },
    removeItem(k) { delete backing[k]; }
  };
  const adapter = ns.storageAdapter(storage);
  backing[ns.KEY] = "{damaged original";
  assert.throws(() => adapter.load(), /corrupt/i);
  const recoveryExport = adapter.exportRecoveryPackage();
  adapter.noteRecoveryExportStarted(recoveryExport.id);
  adapter.confirmRecoveryExport(recoveryExport.id);
  assert.throws(() => adapter.recover([], {
    exportConfirmationId: recoveryExport.id
  }), /empty recovery is blocked/i);
  assert.strictEqual(backing[ns.KEY], "{damaged original",
    "an empty restore cannot replace the original damaged value");
});


test("start-empty is available only after recovery export download and explicit confirmation", () => {
  const backing = {};
  const storage = {
    get length() { return Object.keys(backing).length; },
    key(i) { return Object.keys(backing)[i] || null; },
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) { backing[k] = String(v); },
    removeItem(k) { delete backing[k]; }
  };
  const adapter = ns.storageAdapter(storage);
  backing[ns.KEY] = "{original damaged bytes";
  const original = backing[ns.KEY];

  assert.strictEqual(adapter.recoveryRequired(), true);
  assert.throws(() => adapter.startEmpty({ ownerConfirmedEmpty: true }),
    /download and explicitly confirm/i);
  assert.strictEqual(backing[ns.KEY], original,
    "empty start without export must leave damaged bytes untouched");

  const recoveryExport = adapter.exportRecoveryPackage();
  adapter.noteRecoveryExportStarted(recoveryExport.id);
  assert.throws(() => adapter.startEmpty({
    exportConfirmationId: recoveryExport.id, ownerConfirmedEmpty: true
  }), /download and explicitly confirm/i);
  adapter.confirmRecoveryExport(recoveryExport.id);

  assert.throws(() => adapter.startEmpty({
    exportConfirmationId: recoveryExport.id, ownerConfirmedEmpty: false
  }), /explicit owner confirmation/i);
  assert.strictEqual(backing[ns.KEY], original,
    "missing owner confirmation must not overwrite original bytes");

  const packageData = JSON.parse(recoveryExport.json);
  assert.strictEqual(packageData.original.raw, original,
    "the confirmed external recovery package carries the exact damaged value");
  const started = adapter.startEmpty({
    exportConfirmationId: recoveryExport.id,
    ownerConfirmedEmpty: true
  });
  assert.deepStrictEqual(started, { records: [], count: 0, startedEmpty: true });
  assert.strictEqual(backing[ns.KEY], "[]");
  assert.deepStrictEqual(adapter.load(), []);
  assert.strictEqual(adapter.recoveryRequired(), false);
});

test("start-empty restores exact active bytes and quarantine lock when lock removal fails", () => {
  const lockKey = ns.KEY + ".quarantine-lock.v1";
  const backing = {
    [ns.KEY]: "{damaged active bytes",
    [lockKey]: JSON.stringify({ reason: "synthetic corruption", quarantinedAt: "2026-12-30T00:00:00Z" }),
    [ns.QUARANTINE_KEY]: JSON.stringify({ raw: "{damaged active bytes", reason: "synthetic corruption" })
  };
  let failLockRemoval = true;
  const storage = {
    getItem(key) { return Object.prototype.hasOwnProperty.call(backing, key) ? backing[key] : null; },
    setItem(key, value) { backing[key] = String(value); },
    removeItem(key) {
      if (key === lockKey && failLockRemoval) {
        failLockRemoval = false;
        throw new Error("synthetic lock removal failure");
      }
      delete backing[key];
    }
  };
  const adapter = ns.storageAdapter(storage);
  const original = backing[ns.KEY], lock = backing[lockKey];
  const exported = adapter.exportRecoveryPackage();
  adapter.noteRecoveryExportStarted(exported.id);
  adapter.confirmRecoveryExport(exported.id);
  assert.throws(() => adapter.startEmpty({
    exportConfirmationId: exported.id, ownerConfirmedEmpty: true
  }), /exact pre-start active bytes and quarantine lock were restored and verified/i);
  assert.strictEqual(backing[ns.KEY], original);
  assert.strictEqual(backing[lockKey], lock);
  assert.ok(backing[ns.QUARANTINE_KEY]);
});

test("recovery restores exact damaged bytes and quarantine lock when lock removal fails", () => {
  const lockKey = ns.KEY + ".quarantine-lock.v1";
  const backing = {
    [ns.KEY]: "{damaged recovery bytes",
    [lockKey]: JSON.stringify({ reason: "synthetic corruption", quarantinedAt: "2026-12-30T00:00:00Z" }),
    [ns.QUARANTINE_KEY]: JSON.stringify({ raw: "{damaged recovery bytes", reason: "synthetic corruption" })
  };
  let failLockRemoval = true;
  const storage = {
    getItem(key) { return Object.prototype.hasOwnProperty.call(backing, key) ? backing[key] : null; },
    setItem(key, value) { backing[key] = String(value); },
    removeItem(key) {
      if (key === lockKey && failLockRemoval) {
        failLockRemoval = false;
        throw new Error("synthetic lock removal failure");
      }
      delete backing[key];
    }
  };
  const adapter = ns.storageAdapter(storage);
  const original = backing[ns.KEY], lock = backing[lockKey];
  const record = ns.createRecord({
    title: "Reviewed recovery candidate",
    claim: "A valid backup record can be written only after explicit export confirmation."
  }, { now: "2026-12-30T14:00:00.000Z" });
  const exported = adapter.exportRecoveryPackage();
  adapter.noteRecoveryExportStarted(exported.id);
  adapter.confirmRecoveryExport(exported.id);
  assert.throws(() => adapter.recover([record], {
    exportConfirmationId: exported.id
  }), /exact pre-recovery active bytes and quarantine lock were restored and verified/i);
  assert.strictEqual(backing[ns.KEY], original);
  assert.strictEqual(backing[lockKey], lock);
  assert.ok(backing[ns.QUARANTINE_KEY]);
});

test("start-empty preserves any existing quarantine archive and refuses healthy stores", () => {
  const backing = {};
  const storage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) { backing[k] = String(v); },
    removeItem(k) { delete backing[k]; }
  };
  const adapter = ns.storageAdapter(storage);
  const validRecord = ns.createRecord({
    title: "Healthy store entry",
    claim: "This record must remain when the store is healthy"
  }, { now: "2026-12-27T16:00:00Z" });
  adapter.save([validRecord]);
  const healthyExport = adapter.exportRecoveryPackage();
  adapter.noteRecoveryExportStarted(healthyExport.id);
  adapter.confirmRecoveryExport(healthyExport.id);
  assert.throws(() => adapter.startEmpty({
    exportConfirmationId: healthyExport.id, ownerConfirmedEmpty: true
  }), /only while the Native Store is damaged or quarantined/i);
  assert.strictEqual(adapter.load().length, 1,
    "start-empty cannot be used as an ordinary clear-store control");

  backing[ns.KEY] = "{damaged";
  assert.throws(() => adapter.load(), /corrupt/i);
  const damagedExport = adapter.exportRecoveryPackage();
  adapter.noteRecoveryExportStarted(damagedExport.id);
  adapter.confirmRecoveryExport(damagedExport.id);
  const result = adapter.startEmpty({
    exportConfirmationId: damagedExport.id, ownerConfirmedEmpty: true
  });
  assert.strictEqual(result.count, 0);
  assert.strictEqual(backing[ns.QUARANTINE_KEY] !== undefined, true,
    "existing quarantine is retained when starting empty");
});


test("Native Store portable merge is append-only and rejects divergent duplicate IDs", () => {
  const backing = {};
  const storage = {
    getItem: key => Object.prototype.hasOwnProperty.call(backing, key) ? backing[key] : null,
    setItem: (key, value) => { backing[key] = String(value); },
    removeItem: key => { delete backing[key]; }
  };
  const adapter = ns.storageAdapter(storage);
  const first = ns.createRecord({title:"Existing backup investigation",
    claim:"Existing local record must remain unchanged."},
    {now:"2026-12-29T10:00:00.000Z"});
  const imported = ns.createRecord({title:"Incoming backup investigation",
    claim:"New portable record should be appended."},
    {now:"2026-12-29T10:01:00.000Z"});
  adapter.save([first]);
  const result = adapter.merge([first, imported]);
  assert.equal(result.added, 1);
  assert.equal(result.duplicates, 1);
  assert.equal(result.total, 2);
  assert.deepEqual(adapter.load().map(record => record.id), [first.id, imported.id]);

  const beforeConflict = backing[ns.KEY];
  const divergent = ns.addInvestigationStep(first,
    "A different independently recorded investigation step",
    {now:"2026-12-29T10:02:00.000Z"});
  assert.equal(ns.verifyRecord(divergent), true,
    "conflict fixture must still pass native integrity validation");
  assert.throws(() => adapter.merge([divergent]), /ID conflict/);
  assert.equal(backing[ns.KEY], beforeConflict,
    "a same-ID divergent import must not overwrite or partially mutate the store");
});


test("Native Store verification is total for malformed records and nested provenance", () => {
  const valid = ns.createRecord({
    title: "Malformed provenance guard",
    claim: "Verifier must reject malformed nested provenance without throwing."
  }, { now: "2026-12-30T00:00:00.000Z" });
  const missing = { ...valid }; delete missing.provenance;
  const malformed = [
    null,
    undefined,
    "not a record",
    [],
    {},
    { ...valid, provenance: null },
    { ...valid, provenance: "not-an-object" },
    { ...valid, provenance: [] },
    missing
  ];
  malformed.forEach(value => {
    assert.doesNotThrow(() => ns.verifyRecord(value));
    assert.strictEqual(ns.verifyRecord(value), false);
  });

  const throwingGetter = { ...valid };
  Object.defineProperty(throwingGetter, "provenance", {
    enumerable: true,
    get() { throw new Error("hostile getter"); }
  });
  assert.doesNotThrow(() => ns.verifyRecord(throwingGetter));
  assert.strictEqual(ns.verifyRecord(throwingGetter), false);
});

test("malformed nested provenance is quarantined and recovery inspection reports it safely", () => {
  const valid = ns.createRecord({
    title: "Recovery inspection malformed record",
    claim: "A nested missing provenance object must be safely quarantined."
  }, { now: "2026-12-30T00:01:00.000Z" });
  const malformed = { ...valid, provenance: null };
  const originalRaw = JSON.stringify([malformed]);
  const backing = { [ns.KEY]: originalRaw };
  const storage = {
    getItem(key) { return Object.prototype.hasOwnProperty.call(backing, key) ? backing[key] : null; },
    setItem(key, value) { backing[key] = String(value); }
  };
  const adapter = ns.storageAdapter(storage);

  assert.throws(() => adapter.load(), /corruption detected/i);
  assert.strictEqual(backing[ns.KEY], originalRaw,
    "quarantine must preserve the exact authoritative source string");
  assert.ok(backing[ns.QUARANTINE_KEY],
    "a malformed record should be archived, not crash the verifier");

  const inspected = adapter.inspectRecoveryPackage({
    format: "apexvoidx-native-store-recovery-v1",
    original: { key: ns.KEY, raw: originalRaw },
    quarantine: []
  });
  assert.strictEqual(inspected.count, 1);
  assert.strictEqual(inspected.verifiedCount, 0);
  assert.deepStrictEqual(inspected.invalidRecords.map(item => item.index), [0]);
});
 

test("Native Store SHA-256 implementation matches standard vectors and UTF-8", () => {
  const crypto = require("node:crypto");
  assert.strictEqual(ns.sha256("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  const unicode = "ApexVoidX — evidence 📦";
  assert.strictEqual(ns.sha256(unicode),
    crypto.createHash("sha256").update(unicode, "utf8").digest("hex"));
});

test("Native Store v2 integrity covers full record and nested history", () => {
  const record = ns.createRecord({
    title: "Full record integrity test",
    claim: "Every mutable record field must be covered by the v2 digest.",
    evidenceRefs: ["source:alpha"]
  }, { now: "2026-12-30T00:10:00.000Z" });
  assert.strictEqual(record.integrityVersion, 2);
  assert.match(record.integrity, /^[0-9a-f]{64}$/);
  assert.strictEqual(ns.verifyRecord(record), true);

  const withStep = ns.addInvestigationStep(record,
    "Independent cross-check of source archive", { now: "2026-12-30T00:11:00.000Z" });
  assert.strictEqual(ns.verifyRecord(withStep), true);
  const changes = [
    value => value.provenance.evidenceRefs.push("source:forged"),
    value => { value.investigation.steps[0].step = "tampered step"; },
    value => { value.history[0].note = "tampered history"; },
    value => { value.outcome = { result: "supported", evidence: "forged evidence" }; },
    value => { value.title = "rewritten title"; }
  ];
  changes.forEach(change => {
    const copy = JSON.parse(JSON.stringify(withStep));
    change(copy);
    assert.strictEqual(ns.verifyRecord(copy), false);
  });
});

test("Native Store verifies legacy v1 records without silently migrating them", () => {
  const v2 = ns.createRecord({
    title: "Legacy compatibility fixture",
    claim: "Older v1 records remain verifiable until explicit migration."
  }, { now: "2026-12-30T00:20:00.000Z" });
  const legacy = JSON.parse(JSON.stringify(v2));
  delete legacy.integrityVersion;
  legacy.integrity = ns.hash([
    legacy.id, legacy.title, legacy.claim, legacy.createdAt, legacy.origin,
    legacy.provenance.source, legacy.provenance.locator,
    legacy.provenance.capturedAt
  ].join("|"));
  assert.strictEqual(ns.verifyRecord(legacy), true);
  const backing = {};
  const storage = {
    getItem(key) { return Object.prototype.hasOwnProperty.call(backing, key) ? backing[key] : null; },
    setItem(key, value) { backing[key] = String(value); }
  };
  const adapter = ns.storageAdapter(storage);
  adapter.save([legacy]);
  const before = backing[ns.KEY];
  assert.strictEqual(adapter.load()[0].integrityVersion, undefined);
  assert.strictEqual(backing[ns.KEY], before,
    "ordinary load must not silently migrate legacy records");
});

test("Native Store v2 migration requires an exact confirmed export and verifies every record", () => {
  const base = ns.createRecord({
    title: "Explicit v2 migration",
    claim: "Migration only occurs after the current state is preserved externally."
  }, { now: "2026-12-30T00:30:00.000Z" });
  const legacy = JSON.parse(JSON.stringify(base));
  delete legacy.integrityVersion;
  legacy.integrity = ns.hash([
    legacy.id, legacy.title, legacy.claim, legacy.createdAt, legacy.origin,
    legacy.provenance.source, legacy.provenance.locator,
    legacy.provenance.capturedAt
  ].join("|"));
  const backing = {};
  const storage = {
    getItem(key) { return Object.prototype.hasOwnProperty.call(backing, key) ? backing[key] : null; },
    setItem(key, value) { backing[key] = String(value); },
    removeItem(key) { delete backing[key]; }
  };
  const adapter = ns.storageAdapter(storage);
  adapter.save([legacy]);
  const originalRaw = backing[ns.KEY];
  assert.throws(() => adapter.migrateIntegrityV2({}), /download and explicitly confirm/i);
  assert.strictEqual(backing[ns.KEY], originalRaw);

  const exported = adapter.exportRecoveryPackage();
  assert.strictEqual(JSON.parse(exported.json).original.raw, originalRaw);
  adapter.noteRecoveryExportStarted(exported.id);
  adapter.confirmRecoveryExport(exported.id);
  const result = adapter.migrateIntegrityV2({ exportConfirmationId: exported.id });
  assert.deepStrictEqual(result, { migrated: 1, alreadyV2: 0, total: 1 });
  const stored = adapter.load();
  assert.strictEqual(stored.length, 1);
  assert.strictEqual(stored[0].integrityVersion, 2);
  assert.match(stored[0].integrity, /^[0-9a-f]{64}$/);
  assert.strictEqual(ns.verifyRecord(stored[0]), true);
  assert.strictEqual(JSON.parse(exported.json).original.raw, originalRaw,
    "the external recovery package retains the exact pre-migration string");
});

test("Native Store v2 migration rolls back exact legacy bytes after a failed write", () => {
  const base = ns.createRecord({
    title: "v2 rollback verification",
    claim: "A failed upgrade must retain the exact legacy value."
  }, { now: "2026-12-30T00:40:00.000Z" });
  const legacy = JSON.parse(JSON.stringify(base));
  delete legacy.integrityVersion;
  legacy.integrity = ns.hash([
    legacy.id, legacy.title, legacy.claim, legacy.createdAt, legacy.origin,
    legacy.provenance.source, legacy.provenance.locator,
    legacy.provenance.capturedAt
  ].join("|"));
  const backing = {};
  let rejectV2 = true;
  const storage = {
    getItem(key) { return Object.prototype.hasOwnProperty.call(backing, key) ? backing[key] : null; },
    setItem(key, value) {
      if (key === ns.KEY && rejectV2 && String(value).includes('"integrityVersion":2'))
        throw new Error("synthetic write failure");
      backing[key] = String(value);
    },
    removeItem(key) { delete backing[key]; }
  };
  const adapter = ns.storageAdapter(storage);
  adapter.save([legacy]);
  const originalRaw = backing[ns.KEY];
  const exported = adapter.exportRecoveryPackage();
  adapter.noteRecoveryExportStarted(exported.id);
  adapter.confirmRecoveryExport(exported.id);
  assert.throws(() => adapter.migrateIntegrityV2({
    exportConfirmationId: exported.id
  }), /exact pre-migration bytes were restored and verified/i);
  assert.strictEqual(backing[ns.KEY], originalRaw);
  assert.strictEqual(ns.verifyRecord(JSON.parse(backing[ns.KEY])[0]), true);
});


test("Native Store requires strict timezone-qualified timestamps for new events", () => {
  const input = {
    title: "Timestamp validation",
    claim: "Native Store timestamps must be valid calendar dates and include timezone."
  };
  const invalid = [
    "", "not-a-date", "2026-12-30", "2026-02-30T10:00:00Z",
    "2026-12-30T25:00:00Z", "2026-12-30T10:61:00Z",
    "2026-12-30T10:00:61Z", "2026-12-30T10:00:00",
    "2026-12-30T10:00:00+25:00"
  ];
  invalid.forEach(value => {
    assert.throws(() => ns.createRecord(input, { now: value }),
      /valid RFC 3339 timestamp/i, "invalid createdAt should be rejected: " + value);
  });
  const record = ns.createRecord(input, { now: "2026-12-30T10:00:00.000Z" });
  invalid.forEach(value => {
    assert.throws(() => ns.addInvestigationStep(record,
      "A validly substantive investigation step", { now: value }),
    /timestamp/i, "invalid step time should be rejected: " + value);
    assert.throws(() => ns.recordOutcome(record, {
      result: "unresolved",
      evidence: "A substantive evidence note for this timestamp test"
    }, { now: value }), /timestamp/i,
    "invalid outcome time should be rejected: " + value);
  });
  assert.doesNotThrow(() => ns.addInvestigationStep(record,
    "A validly substantive investigation step", { now: "2026-12-30T10:01:00+00:00" }));
});

test("Native Store outcome corrections preserve prior evidence in append-only history", () => {
  const record = ns.createRecord({
    title: "Append-only outcome history",
    claim: "Corrected conclusions retain the earlier result and its evidence."
  }, { now: "2026-12-30T11:00:00.000Z" });
  const first = ns.recordOutcome(record, {
    result: "supported",
    evidence: "Initial source excerpt supports the stated conclusion.",
    executedCheck: true
  }, { now: "2026-12-30T11:05:00.000Z" });
  assert.strictEqual(first.outcomes.length, 1);
  const firstOutcomeSnapshot = JSON.parse(JSON.stringify(first.outcomes[0]));
  const priorHistory = JSON.parse(JSON.stringify(first.history));

  assert.throws(() => ns.recordOutcome(first, {
    result: "contradicted",
    evidence: "A newer independent source contradicts the earlier conclusion."
  }, { now: "2026-12-30T11:10:00.000Z" }), /correctionReason/i);

  const corrected = ns.recordOutcome(first, {
    result: "contradicted",
    evidence: "A newer independent source contradicts the earlier conclusion.",
    correctionReason: "Newly obtained primary evidence supersedes the initial source."
  }, { now: "2026-12-30T11:10:00.000Z" });
  assert.strictEqual(corrected.outcomes.length, 2);
  assert.deepStrictEqual(corrected.outcomes[0], firstOutcomeSnapshot);
  assert.strictEqual(corrected.outcome.result, "contradicted");
  assert.strictEqual(corrected.history.length, priorHistory.length + 1);
  assert.deepStrictEqual(corrected.history.slice(0, priorHistory.length), priorHistory);
  const event = corrected.history[corrected.history.length - 1];
  assert.strictEqual(event.event, "outcome-correction");
  assert.deepStrictEqual(event.previousOutcome, firstOutcomeSnapshot);
  assert.match(event.correctionReason, /primary evidence/i);
  assert.strictEqual(ns.verifyRecord(corrected), true);

  const tampered = JSON.parse(JSON.stringify(corrected));
  tampered.outcomes[0].evidence = "silently rewritten original evidence";
  assert.strictEqual(ns.verifyRecord(tampered), false);
});


test("Native Store save cannot delete records or rewrite immutable/append-only history", () => {
  const backing = {};
  const storage = {
    getItem(key) { return Object.prototype.hasOwnProperty.call(backing, key) ? backing[key] : null; },
    setItem(key, value) { backing[key] = String(value); }
  };
  const adapter = ns.storageAdapter(storage);
  const first = ns.createRecord({
    title: "Append-only save protection one",
    claim: "Existing investigation records cannot silently disappear."
  }, { now: "2026-12-30T12:00:00.000Z" });
  const second = ns.createRecord({
    title: "Append-only save protection two",
    claim: "Existing record history must be preserved across writes."
  }, { now: "2026-12-30T12:01:00.000Z" });
  adapter.save([first, second]);
  const before = backing[ns.KEY];

  assert.throws(() => adapter.save([first]),
    /cannot be deleted or silently omitted/i);
  assert.strictEqual(backing[ns.KEY], before);

  const shortened = ns.addInvestigationStep(first,
    "First evidence review step", { now: "2026-12-30T12:02:00.000Z" });
  const corruptHistory = JSON.parse(JSON.stringify(shortened));
  corruptHistory.history[0].note = "rewritten initial event";
  corruptHistory.integrity = ns.sha256(ns.sha256 ? "not used" : "bad");
  // Re-sealing is intentionally not exposed as a public bypass; the v2 check still refuses it.
  assert.throws(() => adapter.save([corruptHistory, second]),
    /integrity/i);
  assert.strictEqual(backing[ns.KEY], before);

  const validExtension = ns.addInvestigationStep(first,
    "Verified append-only investigation step", { now: "2026-12-30T12:03:00.000Z" });
  assert.doesNotThrow(() => adapter.save([validExtension, second]));
  assert.strictEqual(adapter.load().length, 2);
});

test("Native Store save restores exact prior value after a partial synthetic quota write", () => {
  const backing = {};
  let failAfterMutation = false;
  let before = null;
  const storage = {
    getItem(key) { return Object.prototype.hasOwnProperty.call(backing, key) ? backing[key] : null; },
    setItem(key, value) {
      const next = String(value);
      const isRollback = key === ns.KEY && before !== null && next === before;
      backing[key] = next;
      if (failAfterMutation && key === ns.KEY && !isRollback) {
        failAfterMutation = false;
        throw new Error("QuotaExceededError");
      }
    },
    removeItem(key) { delete backing[key]; }
  };
  const adapter = ns.storageAdapter(storage);
  const record = ns.createRecord({
    title: "Quota rollback exact bytes",
    claim: "A failed local storage write must restore its prior exact string."
  }, { now: "2026-12-30T12:10:00.000Z" });
  adapter.save([record]);
  before = backing[ns.KEY];
  failAfterMutation = true;
  const newer = ns.createRecord({
    title: "Quota rollback appended record",
    claim: "This second record will trigger the synthetic quota failure."
  }, { now: "2026-12-30T12:11:00.000Z" });
  assert.throws(() => adapter.save([record, newer]),
    /exact pre-write bytes were restored and verified/i);
  assert.strictEqual(backing[ns.KEY], before);
});

test("Native Store refuses writes outside the Web Locks writer and serializes multiple callers", async () => {
  const storage = { getItem() { return null; }, setItem() {} };
  const calls = [];
  let active = 0, maxActive = 0;
  const locks = {
    request(name, options, callback) {
      calls.push({ name, options });
      const previous = gate;
      let release;
      gate = new Promise(resolve => { release = resolve; });
      return previous.then(async () => {
        active++; maxActive = Math.max(maxActive, active);
        try { return await callback(); }
        finally { active--; release(); }
      });
    }
  };
  let gate = Promise.resolve();
  const fakeRoot = {
    navigator: { locks },
    window: null
  };
  fakeRoot.window = fakeRoot;
  const source = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "../site/assets/native-store.js"), "utf8");
  const vm = require("node:vm");
  const sandbox = { module: { exports: {} }, globalThis: null,
    Math, Date, JSON, Object, Array, String, Number, Map, Promise, isFinite,
    setTimeout, clearTimeout, Error, RegExp };
  sandbox.window = fakeRoot;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(source.replace(
    "})(typeof window !== \"undefined\" ? window : globalThis);",
    "})(window);"), sandbox);
  const browserNs = sandbox.window.ApexNativeStore;
  const browserAdapter = browserNs.storageAdapter(storage);
  assert.throws(() => browserAdapter.save([]), /exclusive writer lock/i);
  const order = [];
  await Promise.all([
    browserAdapter.writeExclusive(() => {
      order.push("first-start");
      order.push("first-end");
    }),
    browserAdapter.writeExclusive(() => {
      order.push("second-start");
      order.push("second-end");
    })
  ]);
  assert.strictEqual(maxActive, 1);
  assert.deepStrictEqual(calls.map(c => c.options.mode), ["exclusive", "exclusive"]);
  assert.deepStrictEqual(order, ["first-start", "first-end", "second-start", "second-end"]);
  await assert.rejects(
    browserAdapter.writeExclusive(async () => "late result"),
    /writer callbacks must be synchronous/i,
    "async writer callbacks must be rejected so a global lock flag cannot leak across awaits"
  );
});

test("Native Store quarantine archive-slot exhaustion leaves the original bytes untouched", () => {
  const backing = {};
  backing[ns.KEY] = "{ damaged exact source";
  for (let i = 0; i < 1000; i++)
    backing[i === 0 ? ns.QUARANTINE_KEY : ns.QUARANTINE_KEY + "." + i] = "occupied-" + i;
  const storage = {
    getItem(key) { return Object.prototype.hasOwnProperty.call(backing, key) ? backing[key] : null; },
    setItem(key, value) { backing[key] = String(value); }
  };
  const adapter = ns.storageAdapter(storage);
  assert.throws(() => adapter.load(), /original bytes remain in place|corruption detected/i);
  assert.strictEqual(backing[ns.KEY], "{ damaged exact source");
  assert.strictEqual(Object.keys(backing).filter(key =>
    key === ns.QUARANTINE_KEY || key.indexOf(ns.QUARANTINE_KEY + ".") === 0).length, 1000);
});


test("Native Store refuses backdated investigation steps, outcomes and corrections", () => {
  const record=ns.createRecord({title:"Chronological event boundary",claim:"New events must never be inserted before the latest recorded event."},{now:"2026-12-30T12:00:00Z"});
  const step=ns.addInvestigationStep(record,"First chronological evidence review",{now:"2026-12-30T12:05:00Z"});
  assert.throws(()=>ns.addInvestigationStep(step,"Backdated investigation evidence",{now:"2026-12-30T12:04:59Z"}),/cannot predate the latest recorded event/i);
  assert.throws(()=>ns.recordOutcome(step,{result:"supported",evidence:"A substantive evidence note for chronological outcome testing"},{now:"2026-12-30T12:04:59Z"}),/cannot predate the latest recorded event/i);
  const first=ns.recordOutcome(step,{result:"supported",evidence:"Initial source evidence supports the provisional conclusion."},{now:"2026-12-30T12:06:00Z"});
  assert.throws(()=>ns.recordOutcome(first,{result:"contradicted",evidence:"Later obtained independent evidence contradicts the first result.",correctionReason:"A primary source was discovered after the first assessment."},{now:"2026-12-30T12:05:59Z"}),/cannot predate the latest recorded event/i);
  const corrected=ns.recordOutcome(first,{result:"contradicted",evidence:"Later obtained independent evidence contradicts the first result.",correctionReason:"A primary source was discovered after the first assessment."},{now:"2026-12-30T12:07:00Z"});
  assert.equal(corrected.outcomes.length,2);assert.equal(ns.verifyRecord(corrected),true);
});

test("owner-reviewed recovery upgrades weak legacy records to full-record v2 and records uncertainty", () => {
  const source=ns.createRecord({title:"Legacy integrity migration challenge",claim:"Legacy fields omitted by v1 must not be treated as fully authenticated."},{now:"2026-12-30T13:00:00Z"});
  const legacy=JSON.parse(JSON.stringify(source));delete legacy.integrityVersion;
  legacy.integrity=ns.hash([legacy.id,legacy.title,legacy.claim,legacy.createdAt,legacy.origin,legacy.provenance.source,legacy.provenance.locator,legacy.provenance.capturedAt].join("|"));
  const altered=JSON.parse(JSON.stringify(legacy));altered.history[0].note="changed without changing the v1 partial digest";
  assert.equal(ns.verifyRecord(altered),true,"v1 digest excludes the mutable history payload");
  const adapter=ns.storageAdapter({getItem(){return null;},setItem(){},removeItem(){}});
  const prepared=adapter.prepareRecoveryRecords([altered],{ownerReviewed:true,reviewNote:"Reviewed the source and explicitly accepted uncertainty in the legacy history.",now:"2026-12-30T13:10:00Z"});
  assert.equal(prepared.records[0].integrityVersion,2);assert.equal(prepared.records[0].recoveryReview.sourceIntegrityVersion,1);
  assert.equal(prepared.records[0].recoveryReview.integrityValidBeforePreparation,null,
    "a matching partial v1 checksum must not be represented as full integrity validation");
  assert.equal(prepared.records[0].recoveryReview.legacyDigestMatchedBeforePreparation,true);
  assert.match(prepared.records[0].recoveryReview.legacyCoverage,/prior tampering status unknown/i);
  assert.equal(ns.verifyRecord(prepared.records[0]),true);
  const tampered=JSON.parse(JSON.stringify(prepared.records[0]));tampered.recoveryReview.reviewNote="rewritten";assert.equal(ns.verifyRecord(tampered),false);
  assert.throws(()=>adapter.prepareRecoveryRecords([legacy],{ownerReviewed:true,reviewNote:"Reviewed source evidence and accepted residual uncertainty.",now:"2026-02-30T12:00:00Z"}),/valid RFC 3339/i);
  const future=JSON.parse(JSON.stringify(source));future.integrityVersion=99;
  assert.throws(()=>adapter.prepareRecoveryRecords([future],{ownerReviewed:true,reviewNote:"Unsupported future format remains preserved.",now:"2026-12-30T13:10:00Z"}),/unsupported integrity version/i);
});
