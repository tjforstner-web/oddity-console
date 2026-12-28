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
  assert.match(ui, /adapter\.recover\(preparedRecoveryRecords, \{ exportConfirmationId:/);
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
    "owner-reviewed-native-store-v1-repair");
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


test("legacy native-store corruption marker is included in every recovery export", () => {
  const backing = {};
  const storage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) { backing[k] = String(v); },
    removeItem(k) { delete backing[k]; }
  };
  const adapter = ns.storageAdapter(storage);
  const marker = "{legacy corruption bytes}";
  backing[ns.KEY] = "[]";
  backing[ns.CORRUPT_KEY] = marker;
  const exported = adapter.exportRecoveryPackage();
  const pkg = JSON.parse(exported.json);
  assert.deepStrictEqual(pkg.corruptMarker, { key: ns.CORRUPT_KEY, raw: marker });
  assert.ok(pkg.quarantine.some(item => item.key === ns.CORRUPT_KEY && item.raw === marker));
  const inspected = adapter.inspectRecoveryPackage(pkg);
  assert.strictEqual(inspected.corruptMarkerRaw, marker);
});

test("native-store save refuses a silent storage drop", () => {
  const backing = {};
  let dropWrites = false;
  const storage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) { if (!dropWrites || k !== ns.KEY) backing[k] = String(v); }
  };
  const adapter = ns.storageAdapter(storage);
  const record = ns.createRecord({
    title: "Write verification test",
    claim: "Native Store must confirm every persisted record."
  }, { now: "2026-12-28T12:00:00Z" });
  dropWrites = true;
  assert.throws(() => adapter.save([record]), /read-back mismatch|could not be verified/i);
  assert.strictEqual(backing[ns.KEY], undefined);
});

test("legacy corruption marker requires reviewed recovery and clears only after confirmed export", () => {
  const backing = {};
  const storage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) { backing[k] = String(v); },
    removeItem(k) { delete backing[k]; }
  };
  const adapter = ns.storageAdapter(storage);
  const markerBytes = "{preserved legacy corruption}";
  backing[ns.KEY] = "[]";
  backing[ns.CORRUPT_KEY] = markerBytes;
  assert.equal(adapter.recoveryRequired(), true,
    "legacy corruption marker is a recovery condition even when current value parses");
  const pkg = adapter.exportRecoveryPackage();
  adapter.noteRecoveryExportStarted(pkg.id);
  adapter.confirmRecoveryExport(pkg.id);
  const result = adapter.startEmpty({
    exportConfirmationId: pkg.id, ownerConfirmedEmpty: true
  });
  assert.equal(result.startedEmpty, true);
  assert.equal(backing[ns.KEY], "[]");
  assert.equal(Object.prototype.hasOwnProperty.call(backing, ns.CORRUPT_KEY), false,
    "marker is cleared only after the exact external recovery snapshot was confirmed");
});

test("native-store refuses stale second-tab save after another adapter commits", () => {
  const backing = {};
  const storage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) { backing[k] = String(v); },
    removeItem(k) { delete backing[k]; }
  };
  const first = ns.storageAdapter(storage), second = ns.storageAdapter(storage);
  assert.deepEqual(first.load(), []);
  assert.deepEqual(second.load(), []);
  const a = ns.createRecord({ title: "First writer", claim: "First tab record." },
    { now: "2026-12-28T12:00:00Z" });
  const b = ns.createRecord({ title: "Second writer", claim: "Second tab record." },
    { now: "2026-12-28T12:00:01Z" });
  first.save([a]);
  assert.throws(() => second.save([b]), /changed since last load|concurrent write conflict/i);
  assert.deepEqual(ns.storageAdapter(storage).load().map(x => x.id), [a.id]);
});

test("native-store blocks ordinary loads while legacy corruption marker remains", () => {
  const backing = {};
  const storage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null; },
    setItem(k, v) { backing[k] = String(v); },
    removeItem(k) { delete backing[k]; }
  };
  const adapter = ns.storageAdapter(storage);
  backing[ns.KEY] = "[]";
  backing[ns.CORRUPT_KEY] = "{preserved legacy corruption}";
  assert.throws(() => adapter.load(), /legacy corruption marker requires recovery/i);
  assert.throws(() => adapter.save([]),
    /legacy corruption marker requires recovery|recovery required|already contains records/i);
  const pkg = JSON.parse(adapter.exportRecoveryPackage().json);
  assert.equal(pkg.corruptMarker.raw, "{preserved legacy corruption}");
});
