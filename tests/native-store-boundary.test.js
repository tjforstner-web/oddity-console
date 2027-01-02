"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ns = require("../site/assets/native-store.js");

const root = path.resolve(__dirname, "..");
const site = path.join(root, "site");
function sourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return [".js", ".mjs", ".cjs", ".html", ".css", ".json"]
      .some(extension => entry.name.endsWith(extension)) ? [full] : [];
  });
}
function hasStorageMutation(source) {
  return ["storage.setItem(", "storage.removeItem(",
    "localStorage.setItem(", "localStorage.removeItem("]
    .some(token => source.includes(token));
}

test("Native Store canonical-key references are limited to its adapter and recovery validator", () => {
  const owners = sourceFiles(site).filter(file =>
    fs.readFileSync(file, "utf8").includes("apexvoidx.native-store.v1")
  ).map(file => path.relative(root, file).split(path.sep).join("/")).sort();

  assert.deepEqual(owners, [
    "site/assets/native-store.js",
    "site/assets/recovery-package.js",
    "site/assets/stewardship-ui.js"
  ], "new production references to the canonical Native Store key require an explicit boundary review");
});

test("all raw Native Store storage mutators remain private to the legacy adapter implementation", () => {
  const file = path.join(site, "assets", "native-store.js");
  const source = fs.readFileSync(file, "utf8");
  const legacyStart = source.indexOf("function legacyStorageAdapter(storage)");
  const writerStart = source.indexOf("function createWriterAdapter(storage, election)");
  const publicAdapterStart = source.indexOf("function storageAdapter(storage, election)");

  assert.ok(legacyStart >= 0 && writerStart > legacyStart && publicAdapterStart > writerStart,
    "expected legacy, writer-boundary, and public adapter sections");
  const writerBoundary = source.slice(writerStart, publicAdapterStart);
  const publicTail = source.slice(publicAdapterStart);

  assert.equal(hasStorageMutation(writerBoundary), false,
    "the browser writer wrapper must delegate writes only to the private legacy implementation");
  assert.equal(hasStorageMutation(publicTail), false,
    "the exported adapter selector must not introduce a second raw writer");
  assert.ok(source.slice(legacyStart, writerStart).includes("storage.setItem(KEY"),
    "the private legacy implementation should contain the actual canonical mutators");
  assert.ok(source.includes("Direct Native Store adapter access is disabled in browsers"),
    "the synchronous legacy adapter must remain blocked in browser contexts");
});

test("Native Store browser callers use the shared elected adapter and never mutate its key directly", () => {
  const ui = fs.readFileSync(path.join(site, "assets", "native-store-ui.js"), "utf8");
  const recovery = fs.readFileSync(path.join(site, "assets", "recovery-package.js"), "utf8");
  const stewardship = fs.readFileSync(path.join(site, "assets", "stewardship-ui.js"), "utf8");

  assert.ok(ui.includes("createWriterAdapter(localStorage, election)"));
  assert.ok(ui.includes("quarantineResult.quarantineFailed"));
  assert.equal(hasStorageMutation(ui), false);
  assert.ok(stewardship.includes("window.localStorage.getItem(k)"),
    "Stewardship is an explicitly inventoried read-only Native Store consumer");
  assert.equal(hasStorageMutation(stewardship), false,
    "Stewardship may inspect but must never mutate Native Store storage");
  for (const method of ["append", "quarantineStored", "recover", "startEmpty"]) {
    assert.ok(ui.includes("await adapter." + method + "("),
      "Native Store UI must await adapter." + method + "()");
  }

  assert.ok(recovery.includes(
    "createWriterAdapter(root.localStorage, root.ApexVoidXWriterElectionInstance)"));
  assert.match(recovery,/function runRecoveryAsWriter\(callback\)[\s\S]*?writerElection\.withRecoveryTransaction/);
  assert.match(recovery,/recoveryScope\.withWriter\(function \(\) \{[\s\S]*?nativeStoreAdapter\.mergeForRecovery\(records\)/);
  const rawWriteLines = recovery.split("\n").filter(line =>
    (line.includes(".setItem(") || line.includes(".removeItem(")) &&
    (line.includes("nativeStoreAdapter.KEY") || line.includes("apexvoidx.native-store.v1"))
  );
  assert.deepEqual(rawWriteLines, [],
    "Recovery Package must not write the Native Store canonical key outside its adapter");
});

test("Native Store save detects a silent write failure and preserves the exact prior bytes", () => {
  const backing = {};
  let suppressNextWrite = false;
  const storage = {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(backing, key) ? backing[key] : null;
    },
    setItem(key, value) {
      if (key === ns.KEY && suppressNextWrite) {
        suppressNextWrite = false;
        return;
      }
      backing[key] = String(value);
    },
    removeItem(key) { delete backing[key]; }
  };
  const adapter = ns.storageAdapter(storage);
  const existing = ns.createRecord({
    title: "Verified original record",
    claim: "Original record must survive a silent storage write failure"
  }, { now: "2026-12-30T20:00:00.000Z" });
  const replacement = ns.createRecord({
    title: "Replacement record",
    claim: "Replacement must not be reported saved when storage ignores the write"
  }, { now: "2026-12-30T20:01:00.000Z" });

  adapter.save([existing]);
  const before = storage.getItem(ns.KEY);
  suppressNextWrite = true;

  assert.throws(() => adapter.save([replacement]), error =>
    /Native Store save failed/.test(error.message) &&
    /original bytes were restored and verified/.test(error.message));
  assert.equal(storage.getItem(ns.KEY), before);
  assert.deepEqual(adapter.load(), [existing]);
});

test("Native Store quarantine verifies both archive and lock writes before reporting success", async () => {
  for (const blockedWrite of [ns.QUARANTINE_KEY, ns.KEY + ".quarantine-lock.v1"]) {
    const backing = {};
    const original = "{damaged Native Store bytes}";
    backing[ns.KEY] = original;
    const storage = {
      get length() { return Object.keys(backing).length; },
      key(index) { return Object.keys(backing)[index] || null; },
      getItem(key) {
        return Object.prototype.hasOwnProperty.call(backing, key) ? backing[key] : null;
      },
      setItem(key, value) {
        if (key === blockedWrite) return;
        backing[key] = String(value);
      },
      removeItem(key) { delete backing[key]; }
    };
    const election = {
      snapshot() { return { state: "writer" }; },
      withWriter(callback) { return Promise.resolve().then(callback); }
    };
    const adapter = ns.createWriterAdapter(storage, election);
    const result = await adapter.quarantineStored();

    assert.equal(result.quarantineFailed, true,
      "a missing or unverifiable archive/lock must never be reported as successful quarantine");
    assert.equal(result.quarantined, false);
    assert.equal(storage.getItem(ns.KEY), original,
      "the canonical damaged bytes remain the source of truth when quarantine is incomplete");
    assert.equal(storage.getItem(ns.KEY + ".quarantine-lock.v1"), null,
      "an unverified quarantine lock must not be reported as installed");
    if (blockedWrite === ns.QUARANTINE_KEY) {
      assert.equal(storage.getItem(ns.QUARANTINE_KEY), null,
        "the archive write must be read back and verified");
    } else {
      const archive = JSON.parse(storage.getItem(ns.QUARANTINE_KEY));
      assert.equal(archive.raw, original,
        "a verified archive remains available even when lock verification fails");
    }
    const valid = ns.createRecord({
      title: "Quarantine write refusal",
      claim: "No canonical mutation may proceed after quarantine verification fails"
    });
    await assert.rejects(adapter.save([valid]), /quarantine could not be written/i);
    assert.equal(storage.getItem(ns.KEY), original);
  }
});

test("Native Store recovery rolls back canonical bytes when quarantine-lock removal silently fails", async () => {
  const backing = {};
  const storage = {
    get length() { return Object.keys(backing).length; },
    key(index) { return Object.keys(backing)[index] || null; },
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(backing, key) ? backing[key] : null;
    },
    setItem(key, value) { backing[key] = String(value); },
    removeItem(key) {
      if (key !== ns.KEY + ".quarantine-lock.v1") delete backing[key];
    }
  };
  const election = {
    snapshot() { return { state: "writer" }; },
    withWriter(callback) { return Promise.resolve().then(callback); }
  };
  const adapter = ns.createWriterAdapter(storage, election);
  const source = ns.createRecord({
    title: "Recoverable source record",
    claim: "A healthy record is used to test recovery commit rollback"
  }, { now: "2026-12-30T21:00:00.000Z" });
  await adapter.save([source]);
  const damaged = "{damaged original Native Store bytes}";
  storage.setItem(ns.KEY, damaged);
  const quarantine = await adapter.quarantineStored();
  assert.equal(quarantine.quarantined, true);
  const lockBefore = storage.getItem(ns.KEY + ".quarantine-lock.v1");
  const archiveBefore = storage.getItem(ns.QUARANTINE_KEY);
  const recoveryExport = adapter.exportRecoveryPackage();
  adapter.noteRecoveryExportStarted(recoveryExport.id);
  adapter.confirmRecoveryExport(recoveryExport.id);

  await assert.rejects(adapter.recover([source], {
    exportConfirmationId: recoveryExport.id
  }), error =>
    /original canonical and quarantine-lock bytes were restored and verified/.test(error.message));
  assert.equal(storage.getItem(ns.KEY), damaged);
  assert.equal(storage.getItem(ns.KEY + ".quarantine-lock.v1"), lockBefore);
  assert.equal(storage.getItem(ns.QUARANTINE_KEY), archiveBefore);
});

test("Native Store start-empty rolls back canonical bytes when quarantine-lock removal silently fails", async () => {
  const backing = {};
  const storage = {
    get length() { return Object.keys(backing).length; },
    key(index) { return Object.keys(backing)[index] || null; },
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(backing, key) ? backing[key] : null;
    },
    setItem(key, value) { backing[key] = String(value); },
    removeItem(key) {
      if (key !== ns.KEY + ".quarantine-lock.v1") delete backing[key];
    }
  };
  const election = {
    snapshot() { return { state: "writer" }; },
    withWriter(callback) { return Promise.resolve().then(callback); }
  };
  const adapter = ns.createWriterAdapter(storage, election);
  const source = ns.createRecord({
    title: "Start-empty preservation record",
    claim: "The damaged source remains byte-for-byte available after refusal"
  }, { now: "2026-12-30T21:05:00.000Z" });
  await adapter.save([source]);
  const damaged = "{damaged bytes retained before start-empty}";
  storage.setItem(ns.KEY, damaged);
  assert.equal((await adapter.quarantineStored()).quarantined, true);
  const lockBefore = storage.getItem(ns.KEY + ".quarantine-lock.v1");
  const archiveBefore = storage.getItem(ns.QUARANTINE_KEY);
  const recoveryExport = adapter.exportRecoveryPackage();
  adapter.noteRecoveryExportStarted(recoveryExport.id);
  adapter.confirmRecoveryExport(recoveryExport.id);

  await assert.rejects(adapter.startEmpty({
    exportConfirmationId: recoveryExport.id,
    ownerConfirmedEmpty: true
  }), error =>
    /original canonical and quarantine-lock bytes were restored and verified/.test(error.message));
  assert.equal(storage.getItem(ns.KEY), damaged);
  assert.equal(storage.getItem(ns.KEY + ".quarantine-lock.v1"), lockBefore);
  assert.equal(storage.getItem(ns.QUARANTINE_KEY), archiveBefore);
});

test("existing Native Store quarantine lock is not trusted when its archive is missing", async () => {
  const backing = {};
  const canonical = "{current damaged Native Store bytes}";
  const lock = JSON.stringify({
    quarantineKey: ns.QUARANTINE_KEY,
    reason: "legacy lock marker",
    quarantinedAt: "2026-12-30T21:10:00.000Z"
  });
  backing[ns.KEY] = canonical;
  backing[ns.KEY + ".quarantine-lock.v1"] = lock;
  const storage = {
    get length() { return Object.keys(backing).length; },
    key(index) { return Object.keys(backing)[index] || null; },
    getItem(key) { return Object.prototype.hasOwnProperty.call(backing, key) ? backing[key] : null; },
    setItem(key, value) { backing[key] = String(value); },
    removeItem(key) { delete backing[key]; }
  };
  const election = {
    snapshot() { return { state: "writer" }; },
    withWriter(callback) { return Promise.resolve().then(callback); }
  };
  const adapter = ns.createWriterAdapter(storage, election);
  const before = JSON.stringify(backing);
  const result = await adapter.quarantineStored();

  assert.equal(result.quarantined, false);
  assert.equal(result.alreadyQuarantined, true);
  assert.equal(result.quarantineFailed, true);
  assert.equal(backing[ns.KEY], canonical);
  assert.equal(backing[ns.KEY + ".quarantine-lock.v1"], lock);
  assert.equal(JSON.stringify(backing), before,
    "unverifiable legacy quarantine metadata must not trigger automatic repair or mutation");
});

test("existing Native Store quarantine reports when archived bytes differ from current canonical bytes", async () => {
  const backing = {};
  const current = "{current bytes differ from archived bytes}";
  const archived = "{original preserved source bytes}";
  const archive = JSON.stringify({ version: 1, raw: archived, reason: "earlier corruption" });
  const lock = JSON.stringify({
    quarantineKey: ns.QUARANTINE_KEY,
    reason: "earlier corruption",
    quarantinedAt: "2026-12-30T21:11:00.000Z"
  });
  backing[ns.KEY] = current;
  backing[ns.QUARANTINE_KEY] = archive;
  backing[ns.KEY + ".quarantine-lock.v1"] = lock;
  const storage = {
    get length() { return Object.keys(backing).length; },
    key(index) { return Object.keys(backing)[index] || null; },
    getItem(key) { return Object.prototype.hasOwnProperty.call(backing, key) ? backing[key] : null; },
    setItem(key, value) { backing[key] = String(value); },
    removeItem(key) { delete backing[key]; }
  };
  const election = {
    snapshot() { return { state: "writer" }; },
    withWriter(callback) { return Promise.resolve().then(callback); }
  };
  const adapter = ns.createWriterAdapter(storage, election);
  const result = await adapter.quarantineStored();

  assert.equal(result.quarantined, true);
  assert.equal(result.alreadyQuarantined, true);
  assert.equal(result.originalBytesMatch, false);
  assert.equal(storage.getItem(ns.KEY), current);
  assert.equal(storage.getItem(ns.QUARANTINE_KEY), archive);
  assert.equal(storage.getItem(ns.KEY + ".quarantine-lock.v1"), lock);
});
