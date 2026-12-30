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


test("AVX-09/G-06: outcome without source references remains owner-reported", () => {
  const record = ns.createRecord({
    title: "Outcome provenance missing references",
    claim: "An outcome assertion without traceable references must remain owner-reported."
  }, { now: "2026-12-29T12:00:00.000Z" });
  const outcome = ns.recordOutcome(record, {
    result: "supported",
    evidence: "Owner recorded that the cited event appears to support this claim.",
    executedCheck: true
  }, { now: "2026-12-30T12:00:00.000Z" }).outcome;
  assert.equal(outcome.attribution, "owner-reported");
  assert.equal(outcome.evidenceReferenceStatus, "none");
  assert.deepEqual(outcome.evidenceReferences, []);
  assert.equal(outcome.executionStatus, "owner-asserted-execution");
  assert.equal(outcome.independentlyExecuted, false);
  assert.equal(outcome.verificationStatus, "not-independently-verified");
  assert.equal(ns.verifyRecord(ns.recordOutcome(record, {
    result: "supported",
    evidence: "A separately recorded outcome remains readable after integrity resealing."
  }, { now: "2026-12-30T12:00:00.000Z" })), true);
});

test("AVX-09/G-06: traceable references retain source, capture time, stance and unverified status separately", () => {
  const record = ns.createRecord({
    title: "Outcome provenance source references",
    claim: "Evidence references must remain separate from owner-entered outcome assertions."
  }, { now: "2026-12-29T12:00:00.000Z" });
  const next = ns.recordOutcome(record, {
    result: "supported",
    evidence: "Owner believes the source records a supporting observation.",
    executedCheck: true,
    evidenceRefs: [{
      reference: "https://example.org/report/one",
      source: "Example archive",
      capturedAt: "2026-12-30T10:00:00.000Z",
      stance: "supports",
      verificationStatus: "independently-verified"
    }]
  }, { now: "2026-12-30T12:00:00.000Z" });
  assert.equal(next.outcome.attribution, "owner-reported");
  assert.equal(next.outcome.evidenceReferenceStatus, "owner-supplied-unverified");
  assert.deepEqual(next.outcome.evidenceReferences, [{
    reference: "https://example.org/report/one",
    source: "Example archive",
    capturedAt: "2026-12-30T10:00:00.000Z",
    stance: "supports",
    freshness: "within-configured-age",
    verificationStatus: "owner-supplied-unverified"
  }]);
  assert.equal(next.outcome.verificationStatus, "not-independently-verified");
  assert.equal(next.outcome.executionStatus, "owner-asserted-execution");
  assert.equal(next.outcome.independentlyExecuted, false);
});

test("AVX-09/G-06: malformed, duplicate and future evidence references are refused", () => {
  const record = ns.createRecord({
    title: "Outcome provenance invalid references",
    claim: "Malformed source pointers must not be presented as traceable evidence."
  }, { now: "2026-12-29T12:00:00.000Z" });
  const outcome = {
    result: "unresolved",
    evidence: "Owner recorded that source pointers could not be confirmed."
  };
  assert.throws(() => ns.recordOutcome(record, Object.assign({}, outcome, {
    evidenceRefs: [{ reference: "javascript:alert(1)", source: "Bad", capturedAt: "2026-12-30T10:00:00Z", stance: "unclear" }]
  }), { now: "2026-12-30T12:00:00Z" }), /invalid reference URI or ID/);
  assert.throws(() => ns.recordOutcome(record, Object.assign({}, outcome, {
    evidenceRefs: [{ reference: "https://example.org/a", source: "", capturedAt: "2026-12-30T10:00:00Z", stance: "unclear" }]
  }), { now: "2026-12-30T12:00:00Z" }), /requires a source label/);
  assert.throws(() => ns.recordOutcome(record, Object.assign({}, outcome, {
    evidenceRefs: [{ reference: "https://example.org/a", source: "Example", capturedAt: "not-a-date", stance: "unclear" }]
  }), { now: "2026-12-30T12:00:00Z" }), /ISO 8601/);
  assert.throws(() => ns.recordOutcome(record, Object.assign({}, outcome, {
    evidenceRefs: [{ reference: "https://example.org/a", source: "Example", capturedAt: "2026-12-31T10:00:00Z", stance: "unclear" }]
  }), { now: "2026-12-30T12:00:00Z" }), /future-dated/);
  assert.throws(() => ns.recordOutcome(record, Object.assign({}, outcome, {
    evidenceRefs: [
      { reference: "evidence:ref-1", source: "Example", capturedAt: "2026-12-30T10:00:00Z", stance: "supports" },
      { reference: "evidence:ref-1", source: "Example", capturedAt: "2026-12-30T10:00:00Z", stance: "contradicts" }
    ]
  }), { now: "2026-12-30T12:00:00Z" }), /duplicate outcome evidence reference/);
});

test("AVX-09/G-06: stale and conflicting references are preserved and explicitly labelled", () => {
  const record = ns.createRecord({
    title: "Outcome provenance stale and conflicting refs",
    claim: "Stale and conflicting evidence must remain visible instead of being silently discarded."
  }, { now: "2026-12-29T12:00:00.000Z" });
  const next = ns.recordOutcome(record, {
    result: "unresolved",
    evidence: "Owner recorded mixed source material and could not resolve the disagreement.",
    evidenceRefs: [
      { reference: "https://example.org/old", source: "Older archive", capturedAt: "2025-12-29T10:00:00Z", stance: "supports" },
      { reference: "vault:contradictory-record-2", source: "Contradictory record", capturedAt: "2026-12-30T10:00:00Z", stance: "contradicts" }
    ]
  }, { now: "2026-12-30T12:00:00Z" });
  assert.equal(next.outcome.evidenceReferenceStatus, "conflicting-and-stale");
  assert.equal(next.outcome.evidenceReferences.length, 2);
  assert.equal(next.outcome.evidenceReferences[0].freshness, "stale");
  assert.equal(next.outcome.evidenceReferences[1].freshness, "within-configured-age");
  assert.ok(next.outcome.evidenceReferences.every(ref =>
    ref.verificationStatus === "owner-supplied-unverified"));
  assert.equal(next.outcome.attribution, "owner-reported");
  assert.equal(next.outcome.result, "unresolved",
    "the owner assertion is not overwritten to manufacture agreement");
});
