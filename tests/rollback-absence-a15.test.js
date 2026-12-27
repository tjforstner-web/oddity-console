"use strict";
/* Milestone A15: rollback absence representation.
   Restore-then-rollback must REMOVE stores that were absent before
   the restore (previously they were left behind), old (pre-A15)
   backups must still parse/restore, and the CAS restore path must
   guard recorded-absent deletions like any other touched key.
   File/storage based; no browser or download is claimed. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const S = require("../site/assets/stewardship.js");
const A = require("../site/assets/atomic-store.js");

const NOW = "2026-12-27T03:00:00.000Z";
const NATIVE = "apexvoidx.native-store.v1";
const UNKNOWNS = "apexvoidx-unknowns-register-v1";
const LEARNING = "oddity-learning-v1";
const CE_Q2 = "apexvoidx-ce-assessments-v1.corrupt.2";
const ALLOWED = A.backupAllowlist();
const OPTS = () => ({ ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
const BACKUP = () => ({ [NATIVE]: [{ id: "backup-native" }],
  [UNKNOWNS]: [{ id: "backup-unknown" }] });

function storage(map, hooks) {
  hooks = hooks || {};
  return {
    getItem(k) {
      const v = map.has(k) ? map.get(k) : null;
      if (hooks.afterGet) hooks.afterGet(k);
      return v;
    },
    setItem(k, v) { map.set(k, String(v)); if (hooks.afterSet) hooks.afterSet(k); },
    removeItem(k) { map.delete(k); if (hooks.afterRemove) hooks.afterRemove(k); },
  };
}
const plain = (map) => storage(map);

/* Hash-valid forged file builder (hash/canonical reimplemented only
   to forge fixtures export itself would refuse). absentStores, when
   given, goes inside the integrity tag exactly as A15 specifies. */
const forgeHash = (s) => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0"); };
const forgeCanon = (v) => Array.isArray(v) ? "[" + v.map(forgeCanon).join(",") + "]"
  : v && typeof v === "object"
    ? "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + forgeCanon(v[k])).join(",") + "}"
    : JSON.stringify(v);
function forgeFile(stores, absentStores) {
  const manifest = {};
  for (const n of Object.keys(stores))
    manifest[n] = { count: Array.isArray(stores[n]) ? stores[n].length : 1,
      hash: forgeHash(forgeCanon(stores[n])) };
  const backup = { version: S.VERSION, createdAt: NOW, manifest, stores };
  const tagInput = { createdAt: NOW, manifest };
  if (absentStores !== undefined) {
    backup.absentStores = absentStores;
    tagInput.absentStores = absentStores;
  }
  backup.integrity = forgeHash(forgeCanon(tagInput));
  return JSON.stringify(backup);
}

test("A15 format: no-absence backup is the exact pre-A15 shape; absences sorted/verified", () => {
  const plainFile = S.exportBackupFile(BACKUP(), { now: NOW });
  const parsed = JSON.parse(plainFile.content);
  assert.deepEqual(Object.keys(parsed).sort(),
    ["createdAt", "integrity", "manifest", "stores", "version"],
    "ordinary backup gains no new field");
  assert.equal(parsed.integrity, forgeHash(forgeCanon(
    { createdAt: NOW, manifest: parsed.manifest })),
    "no-absence integrity tag is the pre-A15 tag");
  assert.deepEqual(plainFile.absentStoreNames, []);
  assert.deepEqual(S.inspectBackupFile(plainFile.content,
    { allowedStoreNames: ALLOWED, now: NOW }).absentStores, []);

  const b = S.createBackup({ [NATIVE]: [{ id: 1 }] },
    { now: NOW, absentStores: [UNKNOWNS, LEARNING] });
  assert.deepEqual(b.absentStores, [UNKNOWNS, LEARNING], "sorted");
  assert.equal(S.verifyBackup(b).ok, true);
  const t = S.testRestore(b);
  assert.equal(t.ok, true);
  assert.deepEqual(t.absentStores, [UNKNOWNS, LEARNING]);

  // Absence-only backup (rollback onto empty live state) is valid.
  const only = S.exportBackupFile({}, { now: NOW, absentStores: [UNKNOWNS] });
  assert.deepEqual(only.storeNames, []);
  assert.deepEqual(only.absentStoreNames, [UNKNOWNS]);
  assert.equal(only.totalRecords, 0);
  const preview = S.inspectBackupFile(only.content,
    { allowedStoreNames: ALLOWED, now: NOW });
  assert.deepEqual(preview.absentStores, [UNKNOWNS]);
  assert.ok(preview.warnings.some((w) =>
    w.includes(UNKNOWNS) && /recorded absent/.test(w) && /DELETES/.test(w)),
    JSON.stringify(preview.warnings));

  // Invalid absence lists refuse at creation.
  assert.throws(() => S.createBackup({}, { now: NOW }), /nothing/);
  assert.throws(() => S.createBackup(BACKUP(),
    { absentStores: [NATIVE] }), /both present and absent/);
  assert.throws(() => S.createBackup(BACKUP(),
    { absentStores: [LEARNING, LEARNING] }), /duplicate/);
  assert.throws(() => S.createBackup(BACKUP(),
    { absentStores: [""] }), /non-empty store names/);
  assert.throws(() => S.createBackup(BACKUP(),
    { absentStores: [42] }), /non-empty store names/);
  assert.throws(() => S.createBackup(BACKUP(),
    { absentStores: LEARNING }), /must be an array/);
  // "__proto__" as an absent name is a real entry, not pollution.
  const proto = S.createBackup({ [NATIVE]: [{ id: 1 }] },
    { now: NOW, absentStores: ["__proto__"] });
  assert.equal(S.verifyBackup(proto).ok, true);
  assert.deepEqual(S.restoreWrites({ [NATIVE]: [] },
    { absentStores: ["__proto__"] })[0],
    { key: "__proto__", value: null });
  // Corruption check understands recorded absence.
  assert.equal(S.detectCorruption({}, {}, [UNKNOWNS]).ok, true);
  assert.equal(S.detectCorruption({ [UNKNOWNS]: [] }, {}, [UNKNOWNS]).ok, false);
  assert.equal(S.detectCorruption({}, {}).ok, false);
});

test("A15 old backups parse/inspect/restore; their rollback records absence", () => {
  const oldContent = forgeFile(BACKUP()); // pre-A15 five-field file
  const parsed = S.parseBackupFile(oldContent);
  assert.equal("absentStores" in parsed, false);
  const preview = S.inspectBackupFile(oldContent,
    { allowedStoreNames: ALLOWED, now: NOW });
  assert.deepEqual(preview.absentStores, []);
  assert.deepEqual(preview.warnings, []);

  // Live: native present, unknowns absent. Old backup restores both;
  // the (new-format) rollback must remove unknowns again.
  const map = new Map([[NATIVE, JSON.stringify([{ id: "live" }])]]);
  const r = S.restoreBackupToStorage(plain(map), oldContent, OPTS());
  assert.equal(r.status, "restored");
  assert.deepEqual(r.absentStores, []);
  assert.ok(map.has(UNKNOWNS));
  assert.deepEqual(JSON.parse(r.rollbackFile.content).absentStores, [UNKNOWNS]);
  const back = S.restoreBackupToStorage(plain(map), r.rollbackFile.content, OPTS());
  assert.equal(back.status, "restored");
  assert.equal(map.has(UNKNOWNS), false, "created store removed by rollback");
  assert.deepEqual(JSON.parse(map.get(NATIVE)), [{ id: "live" }]);
});

test("A15 restore-then-rollback removes previously absent keys (plan + atomicWrite)", () => {
  const file = S.exportBackupFile(BACKUP(), { now: NOW });
  const map = new Map([
    [NATIVE, JSON.stringify([{ id: "live-native" }])],
    [LEARNING, JSON.stringify([{ id: "untouched" }])],
  ]);
  const st = plain(map);
  const r = S.restoreBackupFile(file.content, A.collectStores(st).stores, OPTS());
  A.atomicWrite(st, r.writes);
  assert.ok(map.has(UNKNOWNS), "restore created the absent store");
  const back = S.restoreBackupFile(r.rollbackFile.content,
    A.collectStores(st).stores, OPTS());
  assert.ok(back.writes.some((w) => w.key === UNKNOWNS && w.value === null),
    "rollback plan carries a delete write");
  A.atomicWrite(st, back.writes);
  assert.equal(map.get(UNKNOWNS), undefined, "removed, not emptied");
  assert.deepEqual(JSON.parse(map.get(NATIVE)), [{ id: "live-native" }]);
  assert.deepEqual(JSON.parse(map.get(LEARNING)), [{ id: "untouched" }]);
  // Rollback-of-rollback redoes the restore, recreating unknowns.
  const redo = S.restoreBackupFile(back.rollbackFile.content,
    A.collectStores(st).stores, OPTS());
  A.atomicWrite(st, redo.writes);
  assert.deepEqual(JSON.parse(map.get(UNKNOWNS)), [{ id: "backup-unknown" }]);
  assert.deepEqual(JSON.parse(map.get(NATIVE)), [{ id: "backup-native" }]);
});

test("A15 CAS: empty live restore, absence-only rollback deletes everything created", () => {
  const file = S.exportBackupFile(BACKUP(), { now: NOW });
  const map = new Map();
  const r = S.restoreBackupToStorage(plain(map), file.content, OPTS());
  assert.equal(r.status, "restored");
  assert.equal(map.size, 2);
  assert.ok(r.rollbackFile, "rollback exists even though live was empty");
  assert.deepEqual(r.rollbackFile.storeNames, []);
  assert.deepEqual(r.rollbackFile.absentStoreNames, [UNKNOWNS, NATIVE].sort());
  const back = S.restoreBackupToStorage(plain(map), r.rollbackFile.content, OPTS());
  assert.equal(back.status, "restored");
  assert.deepEqual(back.landedKeys.slice().sort(), [UNKNOWNS, NATIVE].sort());
  assert.equal(map.size, 0, "every created key removed");
});

test("A15 CAS: recorded-absent deletes present, noops absent, leaves unlisted alone", () => {
  const file = S.exportBackupFile({ [NATIVE]: [{ id: "b" }] },
    { now: NOW, absentStores: [UNKNOWNS, LEARNING] });
  const map = new Map([
    [NATIVE, JSON.stringify([{ id: "live" }])],
    [UNKNOWNS, JSON.stringify([{ id: "delete-me" }])],
    ["oddity-intelligence-vault-v1", JSON.stringify([{ id: "unlisted" }])],
  ]);
  const r = S.restoreBackupToStorage(plain(map), file.content, OPTS());
  assert.equal(r.status, "restored");
  assert.equal(map.has(UNKNOWNS), false);
  assert.equal(map.has(LEARNING), false, "already absent: noop delete");
  assert.deepEqual(JSON.parse(map.get("oddity-intelligence-vault-v1")),
    [{ id: "unlisted" }], "unlisted store left as-is");
  // Its rollback recreates the deleted store with pre-restore bytes.
  const back = S.restoreBackupToStorage(plain(map), r.rollbackFile.content, OPTS());
  assert.equal(back.status, "restored");
  assert.deepEqual(JSON.parse(map.get(UNKNOWNS)), [{ id: "delete-me" }]);
});

test("A15 tamper: stripping/adding/editing absences and malformed lists refused", () => {
  const withAbsent = S.exportBackupFile({ [NATIVE]: [{ id: 1 }] },
    { now: NOW, absentStores: [UNKNOWNS] }).content;
  const strip = JSON.parse(withAbsent); delete strip.absentStores;
  assert.throws(() => S.parseBackupFile(JSON.stringify(strip)),
    /integrity tag mismatch/, "stripping absences breaks the tag");
  const rename = JSON.parse(withAbsent); rename.absentStores = [LEARNING];
  assert.throws(() => S.parseBackupFile(JSON.stringify(rename)),
    /integrity tag mismatch/);
  const old = JSON.parse(forgeFile(BACKUP()));
  old.absentStores = [LEARNING];
  assert.throws(() => S.parseBackupFile(JSON.stringify(old)),
    /integrity tag mismatch/, "adding absences to an old backup breaks the tag");
  const extra = JSON.parse(withAbsent); extra.surprise = 1;
  assert.throws(() => S.parseBackupFile(JSON.stringify(extra)),
    /unexpected or missing fields/);
  const dupKey = withAbsent.replace('"absentStores":',
    '"absentStores": [], "absentStores":');
  assert.throws(() => S.parseBackupFile(dupKey),
    /duplicate key "absentStores"/);
  // Hash-valid but malformed absence lists: verification itself refuses.
  for (const [absent, re] of [
    [[NATIVE], /both present and absent/],
    [[LEARNING, LEARNING], /duplicate/],
    [[LEARNING, UNKNOWNS], /not sorted/],
    [[], /non-empty array/],
    [[""], /not a store name/],
    [[42], /not a store name/],
    [LEARNING, /non-empty array/],
  ]) {
    assert.throws(() => S.parseBackupFile(
      forgeFile({ [NATIVE]: [{ id: 1 }] }, absent)), re, JSON.stringify(absent));
  }
  // Unknown recorded-absent name: never delete outside the allowlist.
  const evil = S.exportBackupFile({ [NATIVE]: [{ id: 1 }] },
    { now: NOW, absentStores: ["some-other-app-key"] });
  assert.throws(() => S.inspectBackupFile(evil.content,
    { allowedStoreNames: ALLOWED, now: NOW }), /unknown store name/);
  const map = new Map([["some-other-app-key", "keep"],
    [NATIVE, JSON.stringify([{ id: "live" }])]]);
  assert.throws(() => S.restoreBackupToStorage(plain(map), evil.content, OPTS()),
    /unknown store name/);
  assert.equal(map.get("some-other-app-key"), "keep");
  assert.deepEqual(JSON.parse(map.get(NATIVE)), [{ id: "live" }],
    "nothing overwritten on refusal");
});

test("A15 CAS rival on slated deletion: conflict-refused, rival preserved", () => {
  const file = S.exportBackupFile({ [NATIVE]: [{ id: "b" }] },
    { now: NOW, absentStores: [UNKNOWNS] });
  // Rival modifies the store slated for deletion after the snapshot.
  const map = new Map([[NATIVE, JSON.stringify([{ id: "live" }])],
    [UNKNOWNS, JSON.stringify([{ id: "live-unknown" }])]]);
  let fired = false;
  const st = storage(map, { afterGet(k) {
    if (k === UNKNOWNS && !fired) {
      fired = true;
      map.set(UNKNOWNS, JSON.stringify([{ id: "rival" }]));
    }
  } });
  const r = S.restoreBackupToStorage(st, file.content, OPTS());
  assert.equal(r.status, "conflict-refused");
  assert.ok(r.conflictKeys.includes(UNKNOWNS));
  assert.deepEqual(JSON.parse(map.get(UNKNOWNS)), [{ id: "rival" }],
    "rival bytes not deleted");
  assert.deepEqual(JSON.parse(map.get(NATIVE)), [{ id: "live" }],
    "whole restore refused, nothing overwritten");

  // Rival creates an already-absent slated store after the snapshot.
  const map2 = new Map([[NATIVE, JSON.stringify([{ id: "live" }])]]);
  let fired2 = false;
  const st2 = storage(map2, { afterGet(k) {
    if (k === UNKNOWNS && !fired2) {
      fired2 = true;
      map2.set(UNKNOWNS, JSON.stringify([{ id: "rival-created" }]));
    }
  } });
  const r2 = S.restoreBackupToStorage(st2, file.content, OPTS());
  assert.equal(r2.status, "conflict-refused");
  assert.deepEqual(JSON.parse(map2.get(UNKNOWNS)), [{ id: "rival-created" }]);
  assert.deepEqual(JSON.parse(map2.get(NATIVE)), [{ id: "live" }]);
});

test("A15 CAS mid-batch rival recreates deleted store: partial, rival preserved", () => {
  const file = S.exportBackupFile({ [NATIVE]: [{ id: "b" }] },
    { now: NOW, absentStores: [UNKNOWNS] });
  const map = new Map([[NATIVE, JSON.stringify([{ id: "live" }])],
    [UNKNOWNS, JSON.stringify([{ id: "live-unknown" }])]]);
  // Deletes sort before the native write; rival recreates unknowns
  // while native is being written, after the delete verified.
  const st = storage(map, { afterSet(k) {
    if (k === NATIVE)
      map.set(UNKNOWNS, JSON.stringify([{ id: "rival-recreated" }]));
  } });
  const r = S.restoreBackupToStorage(st, file.content, OPTS());
  assert.equal(r.status, "partial");
  assert.deepEqual(r.landedKeys, [NATIVE]);
  assert.deepEqual(r.rivalKeys, [UNKNOWNS]);
  assert.deepEqual(JSON.parse(map.get(UNKNOWNS)), [{ id: "rival-recreated" }]);
  assert.ok(r.rollbackFile);
});

test("A15 CAS own-landed: backup state (incl. deletion) already in place", () => {
  const file = S.exportBackupFile({ [NATIVE]: [{ id: "b" }] },
    { now: NOW, absentStores: [UNKNOWNS] });
  const map = new Map([[NATIVE, JSON.stringify([{ id: "live" }])],
    [UNKNOWNS, JSON.stringify([{ id: "live-unknown" }])]]);
  let fired = false;
  const st = storage(map, { afterGet(k) {
    if (k === UNKNOWNS && !fired) {
      fired = true; // another tab applied the same restore first
      map.set(NATIVE, JSON.stringify([{ id: "b" }]));
      map.delete(UNKNOWNS);
    }
  } });
  const r = S.restoreBackupToStorage(st, file.content, OPTS());
  assert.equal(r.status, "own-landed");
  assert.equal(r.ok, true);
  assert.equal(map.has(UNKNOWNS), false);
});

test("A15 delete-unsupported refuses pre-write; already-absent noop needs no delete", () => {
  const file = S.exportBackupFile({ [NATIVE]: [{ id: "b" }] },
    { now: NOW, absentStores: [UNKNOWNS] });
  const map = new Map([[NATIVE, JSON.stringify([{ id: "live" }])],
    [UNKNOWNS, JSON.stringify([{ id: "live-unknown" }])]]);
  const noDelete = { getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)) };
  assert.throws(() => S.restoreBackupToStorage(noDelete, file.content, OPTS()),
    /refused before overwrite:.*recorded absent.*cannot delete/);
  assert.deepEqual(JSON.parse(map.get(NATIVE)), [{ id: "live" }]);
  assert.ok(map.has(UNKNOWNS), "nothing overwritten or deleted");
  map.delete(UNKNOWNS);
  const r = S.restoreBackupToStorage(noDelete, file.content, OPTS());
  assert.equal(r.status, "restored", "noop absence restores without removeItem");
});

test("A15 present-but-empty touched store rolls back byte-exactly, not deleted", () => {
  const file = S.exportBackupFile(BACKUP(), { now: NOW });
  const map = new Map([[NATIVE, ""]]); // key exists, empty bytes
  const r = S.restoreBackupToStorage(plain(map), file.content, OPTS());
  assert.equal(r.status, "restored");
  assert.deepEqual(JSON.parse(r.rollbackFile.content).absentStores, [UNKNOWNS],
    "empty native is present in rollback, not recorded absent");
  const back = S.restoreBackupToStorage(plain(map), r.rollbackFile.content, OPTS());
  assert.equal(back.status, "restored");
  assert.equal(map.get(NATIVE), "", "empty bytes restored exactly");
  assert.equal(map.has(UNKNOWNS), false);

  // And the mirror: recorded-absent store present-but-empty is
  // deleted, and its rollback recreates the empty bytes.
  const del = S.exportBackupFile({ [NATIVE]: [{ id: "b" }] },
    { now: NOW, absentStores: [UNKNOWNS] });
  const map2 = new Map([[NATIVE, JSON.stringify([{ id: "live" }])],
    [UNKNOWNS, ""]]);
  const r2 = S.restoreBackupToStorage(plain(map2), del.content, OPTS());
  assert.equal(r2.status, "restored");
  assert.equal(map2.has(UNKNOWNS), false);
  const back2 = S.restoreBackupToStorage(plain(map2), r2.rollbackFile.content, OPTS());
  assert.equal(back2.status, "restored");
  assert.equal(map2.get(UNKNOWNS), "");
});

test("A15 unreadable recorded-absent store refuses pre-write", () => {
  const file = S.exportBackupFile({ [NATIVE]: [{ id: "b" }] },
    { now: NOW, absentStores: [UNKNOWNS] });
  const map = new Map([[NATIVE, JSON.stringify([{ id: "live" }])]]);
  const unreadable = {
    getItem(k) {
      if (k === UNKNOWNS) throw new Error("storage read exploded");
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
  };
  assert.throws(() => S.restoreBackupToStorage(unreadable, file.content, OPTS()),
    /refused before overwrite: live store\(s\).*could not be read/);
  assert.deepEqual(JSON.parse(map.get(NATIVE)), [{ id: "live" }]);
});

test("A15 quarantine slot created by restore is removed by rollback (CAS)", () => {
  const qBytes = '{  "tampered" : true }';
  const file = S.exportBackupFile(
    { [CE_Q2]: { __corruptRaw: qBytes } }, { now: NOW });
  const map = new Map();
  const r = S.restoreBackupToStorage(plain(map), file.content, OPTS());
  assert.equal(r.status, "restored");
  assert.equal(map.get(CE_Q2), qBytes);
  const back = S.restoreBackupToStorage(plain(map), r.rollbackFile.content, OPTS());
  assert.equal(back.status, "restored");
  assert.equal(map.has(CE_Q2), false);
});

test("A15 restoreWrites delete merge; caller opts cannot inject deletions", () => {
  assert.deepEqual(
    S.restoreWrites({ [NATIVE]: [{ id: 1 }] },
      { allowedStoreNames: ALLOWED, absentStores: [UNKNOWNS] }),
    [{ key: UNKNOWNS, value: null },
     { key: NATIVE, value: JSON.stringify([{ id: 1 }]) }]);
  assert.throws(() => S.restoreWrites({ [NATIVE]: [] },
    { absentStores: [NATIVE] }), /both present and absent/);
  // absentStores in restore opts is not a deletion channel: only the
  // backup file itself records absences.
  const file = S.exportBackupFile(BACKUP(), { now: NOW });
  const r = S.restoreBackupFile(file.content, {},
    { ...OPTS(), absentStores: [LEARNING] });
  assert.ok(!r.writes.some((w) => w.key === LEARNING));
  assert.deepEqual(r.absentStores, []);
});

test("A15 getter TOCTOU: absent list snapshotted once at create/serialize", () => {
  const evilAbsent = [];
  let reads = 0;
  Object.defineProperty(evilAbsent, "0", { enumerable: true,
    get() { reads++; return reads < 2 ? UNKNOWNS : LEARNING; } });
  evilAbsent.length = 1;
  const b = S.createBackup({ [NATIVE]: [{ id: 1 }] },
    { now: NOW, absentStores: evilAbsent });
  assert.deepEqual(b.absentStores, [UNKNOWNS]);
  assert.equal(S.verifyBackup(b).ok, true);

  const clean = S.createBackup({ [NATIVE]: [{ id: 1 }] },
    { now: NOW, absentStores: [UNKNOWNS] });
  let absentReads = 0;
  const evil = { version: clean.version, createdAt: clean.createdAt,
    manifest: clean.manifest, stores: clean.stores,
    integrity: clean.integrity };
  Object.defineProperty(evil, "absentStores", { enumerable: true,
    get() { absentReads++; return absentReads < 2 ? [UNKNOWNS] : [LEARNING]; } });
  const serialized = S.serializeBackupFile(evil);
  assert.deepEqual(JSON.parse(serialized.content).absentStores, [UNKNOWNS],
    "serialized bytes are the verified snapshot");
});

test("A15 UI: preview/confirm name deletions; confirm removes recorded-absent store", async () => {
  const map = new Map([[NATIVE, JSON.stringify([{ id: "live" }])],
    [UNKNOWNS, JSON.stringify([{ id: "delete-me" }])]]);
  const els = {};
  for (const id of ["stewardship-output", "stewardship-check",
      "stewardship-download", "stewardship-import-file",
      "stewardship-restore-confirm", "stewardship-rollback-download"]) {
    els[id] = { id, value: "", textContent: "",
      disabled: id.endsWith("confirm") || id.endsWith("rollback-download"),
      files: [], listeners: {},
      addEventListener(type, fn) { this.listeners[type] = fn; },
      dispatch(type) { if (this.listeners[type]) this.listeners[type](); } };
  }
  let confirmText = "";
  const sandbox = { console, localStorage: plain(map),
    document: { readyState: "complete",
      getElementById: (id) => els[id] || null,
      createElement: () => ({ click() {}, remove() {} }),
      body: { appendChild() {} } },
    confirm: (msg) => { confirmText = msg; return true; } };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const name of ["atomic-store.js", "stewardship.js", "stewardship-ui.js"]) {
    vm.runInContext(fs.readFileSync(
      path.join(__dirname, "../site/assets", name), "utf8"), sandbox,
      { filename: name });
  }
  const file = S.exportBackupFile({ [NATIVE]: [{ id: "b" }] },
    { now: NOW, absentStores: [UNKNOWNS] });
  els["stewardship-import-file"].files = [{
    size: file.content.length, text: async () => file.content }];
  els["stewardship-import-file"].dispatch("change");
  await new Promise((r) => setImmediate(r));
  assert.match(els["stewardship-output"].textContent,
    new RegExp("Recorded absent — restoring DELETES these live stores" +
      " if present: " + UNKNOWNS.replace(/-/g, "\\-")));
  assert.ok(map.has(UNKNOWNS), "preview changed nothing");
  els["stewardship-restore-confirm"].dispatch("click");
  assert.match(confirmText, /DELETES these live stores/);
  assert.match(els["stewardship-output"].textContent, /Restore complete/);
  assert.match(els["stewardship-output"].textContent,
    /removed recorded-absent/);
  assert.equal(map.has(UNKNOWNS), false);
  assert.equal(els["stewardship-rollback-download"].disabled, false);
});
