"use strict";
/* Milestone A4: persisted/downloadable stewardship backup + import-restore.
   Round-trip is file-content based (export -> string -> parse/inspect ->
   owner-confirmed restore -> storage writes -> re-collect). No browser,
   no download, no live storage is claimed by these tests. */
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../site/assets/stewardship.js");
const A = require("../site/assets/atomic-store.js");
const NOW = "2026-12-27T01:51:14.000Z";
const ALLOWED = A.KNOWN_STORES;
const live = () => ({
  "apexvoidx.native-store.v1": [{ id: "n1", claim: "x" }],
  "apexvoidx-unknowns-register-v1": [{ id: "u1" }, { id: "u2" }],
});

function fakeStorage(seed) {
  const m = new Map(Object.entries(seed || {}));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    dump: () => Object.fromEntries(m),
  };
}

test("export produces downloadable JSON file content, honestly not persisted", () => {
  const f = S.exportBackupFile(live(), { now: NOW });
  assert.match(f.filename, /^apexvoidx-stewardship-backup-.*\.json$/);
  assert.equal(f.mimeType, "application/json");
  assert.equal(f.persisted, false);
  assert.match(f.note, /not persisted until downloaded/);
  assert.equal(f.totalRecords, 3);
  const parsed = JSON.parse(f.content);
  assert.equal(S.verifyBackup(parsed).ok, true);
  assert.deepEqual(f.storeNames, Object.keys(live()).sort());
});

test("restore-from-file round-trip: export, wipe/change live, owner-confirmed restore, re-collect matches", () => {
  const original = live();
  const file = S.exportBackupFile(original, { now: NOW });
  // Live storage now holds different (newer) data.
  const storage = fakeStorage({
    "apexvoidx.native-store.v1": JSON.stringify([{ id: "CHANGED" }]),
    "apexvoidx-unknowns-register-v1": JSON.stringify([]),
    "oddity-learning-v1": JSON.stringify([{ id: "untouched-by-backup" }]),
  });
  const preview = S.inspectBackupFile(file.content, { allowedStoreNames: ALLOWED });
  assert.equal(preview.verified, true);
  assert.equal(preview.createdAt, NOW);
  assert.equal(preview.totalRecords, 3);
  // Preview changed nothing.
  assert.match(storage.getItem("apexvoidx.native-store.v1"), /CHANGED/);

  const current = A.collectStores(storage).stores;
  const r = S.restoreBackupFile(file.content, current,
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  A.atomicWrite(storage, r.writes);
  const after = A.collectStores(storage);
  assert.deepEqual(after.stores["apexvoidx.native-store.v1"], original["apexvoidx.native-store.v1"]);
  assert.deepEqual(after.stores["apexvoidx-unknowns-register-v1"], original["apexvoidx-unknowns-register-v1"]);
  // Store absent from backup is left as-is, not deleted.
  assert.deepEqual(after.stores["oddity-learning-v1"], [{ id: "untouched-by-backup" }]);
  // Rollback snapshot restores the pre-overwrite state, itself as a file.
  assert.ok(r.rollbackFile && r.rollbackFile.persisted === false);
  const back = S.restoreBackupFile(r.rollbackFile.content, after.stores,
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  A.atomicWrite(storage, back.writes);
  assert.match(storage.getItem("apexvoidx.native-store.v1"), /CHANGED/);
});

test("overwrite refused without explicit owner confirmation", () => {
  const file = S.exportBackupFile(live(), { now: NOW });
  for (const opts of [{}, { ownerApproved: false }, { ownerApproved: "yes" }])
    assert.throws(() => S.restoreBackupFile(file.content, live(), opts),
      /owner confirmation/);
});

test("secret scan refusal on export and on import", () => {
  assert.throws(() => S.exportBackupFile({ x: [{ api_key: "abc" }] }, { now: NOW }),
    /secret-like/);
  assert.throws(() => S.exportBackupFile(
    { "apexvoidx.native-store.v1": [{ note: "bearer abcdefgh12345678" }] }, { now: NOW }),
    /secret-like/);
  // Hand-crafted file with valid hashes but a secret field: still refused.
  const stores = { "apexvoidx.native-store.v1": [{ token: "smuggled" }] };
  const forged = JSON.parse(S.exportBackupFile(live(), { now: NOW }).content);
  forged.stores = stores;
  // Recompute manifest/integrity via a clean backup of same shape is not
  // possible (export refuses), so refusal may come from hash or secret
  // scan; either way it must refuse and name a problem.
  assert.throws(() => S.parseBackupFile(JSON.stringify(forged)), /refused/);
  // Hash-valid forged file whose store holds a secret field: the secret
  // scan itself (not a hash mismatch) must refuse it. Hash/canonical
  // reimplemented here only to forge the fixture.
  const hash = (s) => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0"); };
  const canon = (v) => Array.isArray(v) ? "[" + v.map(canon).join(",") + "]"
    : v && typeof v === "object"
      ? "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}"
      : JSON.stringify(v);
  const secretStores = { "apexvoidx.native-store.v1": [{ api_key: "smuggled-value" }] };
  const manifest = { "apexvoidx.native-store.v1":
    { count: 1, hash: hash(canon(secretStores["apexvoidx.native-store.v1"])) } };
  const forgedValid = { version: S.VERSION, createdAt: NOW, manifest,
    stores: secretStores,
    integrity: hash(canon({ createdAt: NOW, manifest })) };
  assert.throws(() => S.parseBackupFile(JSON.stringify(forgedValid)), /secret-like/);
  assert.throws(() => S.restoreBackupFile(JSON.stringify(forgedValid), live(),
    { ownerApproved: true, allowedStoreNames: ALLOWED }), /secret-like/);
  // Secret smuggled as an extra top-level field: strict shape refuses.
  const extra = JSON.parse(S.exportBackupFile(live(), { now: NOW }).content);
  extra.api_key = "smuggled";
  assert.throws(() => S.parseBackupFile(JSON.stringify(extra)), /unexpected or missing fields/);
});

test("corrupt file refused: truncated, non-JSON, wrong shape/version, oversized, empty", () => {
  const file = S.exportBackupFile(live(), { now: NOW });
  assert.throws(() => S.parseBackupFile(file.content.slice(0, 40)), /corrupt JSON/);
  assert.throws(() => S.parseBackupFile("not json at all"), /corrupt JSON/);
  assert.throws(() => S.parseBackupFile("[]"), /top level/);
  assert.throws(() => S.parseBackupFile(""), /empty/);
  assert.throws(() => S.parseBackupFile(null), /empty or not text/);
  const wrongVersion = JSON.parse(file.content);
  wrongVersion.version = "stewardship-v999";
  assert.throws(() => S.parseBackupFile(JSON.stringify(wrongVersion)), /unknown backup version/);
  const missing = JSON.parse(file.content);
  delete missing.integrity;
  assert.throws(() => S.parseBackupFile(JSON.stringify(missing)), /unexpected or missing fields/);
  assert.throws(() => S.parseBackupFile(" ".repeat(S.MAX_BACKUP_FILE_CHARS + 1)), /limit/);
});

test("tampered file refused: store value, manifest, createdAt, count", () => {
  const file = S.exportBackupFile(live(), { now: NOW });
  const tamper = (fn) => {
    const b = JSON.parse(file.content); fn(b);
    assert.throws(() => S.restoreBackupFile(JSON.stringify(b), live(),
      { ownerApproved: true, allowedStoreNames: ALLOWED }), /refused/);
  };
  tamper((b) => { b.stores["apexvoidx.native-store.v1"][0].claim = "tampered"; });
  tamper((b) => { b.manifest["apexvoidx.native-store.v1"].hash = "0000000000000000"; });
  tamper((b) => { b.createdAt = "2020-01-01T00:00:00.000Z"; });
  tamper((b) => { b.manifest["apexvoidx-unknowns-register-v1"].count = 99; });
  tamper((b) => { delete b.stores["apexvoidx-unknowns-register-v1"]; });
  tamper((b) => { b.stores["apexvoidx-unknowns-register-v1"].push({ id: "injected" }); });
});

test("unknown store names and read-error placeholders refused; corrupt-raw restores raw bytes", () => {
  const evil = S.exportBackupFile({ "some-other-app-key": [{ id: 1 }] }, { now: NOW });
  assert.throws(() => S.inspectBackupFile(evil.content, { allowedStoreNames: ALLOWED }),
    /unknown store name/);
  assert.throws(() => S.restoreBackupFile(evil.content, live(),
    { ownerApproved: true, allowedStoreNames: ALLOWED }), /unknown store name/);

  const readErr = S.exportBackupFile(
    { "apexvoidx.native-store.v1": { __readError: "denied" } }, { now: NOW });
  assert.throws(() => S.restoreBackupFile(readErr.content, live(),
    { ownerApproved: true, allowedStoreNames: ALLOWED }), /read-error placeholder/);

  const corruptRaw = S.exportBackupFile(
    { "apexvoidx.native-store.v1": { __corruptRaw: "{not json" } }, { now: NOW });
  const r = S.restoreBackupFile(corruptRaw.content, live(),
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  assert.deepEqual(r.writes,
    [{ key: "apexvoidx.native-store.v1", value: "{not json" }]);
});

test("no rollback possible (secret-like live fields) refuses before overwrite; empty live restores with no rollback", () => {
  const file = S.exportBackupFile(live(), { now: NOW });
  assert.throws(() => S.restoreBackupFile(file.content,
    { "apexvoidx.native-store.v1": [{ password: "hunter2" }] },
    { ownerApproved: true, allowedStoreNames: ALLOWED }),
    /refused before overwrite.*secret-like/);
  const r = S.restoreBackupFile(file.content, {},
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  assert.equal(r.rollbackSnapshot, null);
  assert.equal(r.rollbackFile, null);
  assert.match(r.note, /no rollback snapshot/);
  assert.deepEqual(r.restored, live());
});

test("export of nothing refused; inputs not mutated; rating/spec honesty intact", () => {
  assert.throws(() => S.exportBackupFile({}, { now: NOW }), /nothing/);
  const s = live(); const before = JSON.stringify(s);
  S.exportBackupFile(s, { now: NOW });
  assert.equal(JSON.stringify(s), before);
  assert.equal(S.SPEC.ratingEffect, "none");
  assert.ok(S.SPEC.honestLimits.some((x) => /downloads and keeps/.test(x)));
});
