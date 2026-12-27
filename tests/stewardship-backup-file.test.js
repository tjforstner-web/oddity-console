"use strict";
/* Milestone A4: persisted/downloadable stewardship backup + import-restore.
   Round-trip is file-content based (export -> string -> parse/inspect ->
   owner-confirmed restore -> storage writes -> re-collect). No browser,
   no download, no live storage is claimed by these tests. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const S = require("../site/assets/stewardship.js");
const A = require("../site/assets/atomic-store.js");
const NOW = "2026-12-27T01:51:14.000Z";
const ALLOWED = A.KNOWN_STORES;
const live = () => ({
  "apexvoidx.native-store.v1": [{ id: "n1", claim: "x" }],
  "apexvoidx-unknowns-register-v1": [{ id: "u1" }, { id: "u2" }],
});

/* Hash-valid forged file builder: hash/canonical reimplemented here
   only to forge fixtures export itself would refuse. */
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
function forgeFile(stores, createdAt) {
  const manifest = {};
  for (const n of Object.keys(stores))
    manifest[n] = { count: Array.isArray(stores[n]) ? stores[n].length : 1,
      hash: forgeHash(forgeCanon(stores[n])) };
  return JSON.stringify({ version: S.VERSION, createdAt: createdAt || NOW,
    manifest, stores,
    integrity: forgeHash(forgeCanon({ createdAt: createdAt || NOW, manifest })) });
}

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

  // Export itself refuses a read-error placeholder (unrestorable),
  // naming the store; a hash-valid forged file holding one is refused
  // at parse/inspect/restore too.
  assert.throws(() => S.exportBackupFile(
    { "apexvoidx.native-store.v1": { __readError: "denied" } }, { now: NOW }),
    /apexvoidx\.native-store\.v1.*read-error placeholder/);
  const readErrForged = forgeFile(
    { "apexvoidx.native-store.v1": { __readError: "denied" } });
  assert.throws(() => S.parseBackupFile(readErrForged), /read-error placeholder/);
  assert.throws(() => S.inspectBackupFile(readErrForged, { allowedStoreNames: ALLOWED }),
    /read-error placeholder/);
  assert.throws(() => S.restoreBackupFile(readErrForged, live(),
    { ownerApproved: true, allowedStoreNames: ALLOWED }), /read-error placeholder/);

  const corruptRaw = S.exportBackupFile(
    { "apexvoidx.native-store.v1": { __corruptRaw: "{not json" } }, { now: NOW });
  const r = S.restoreBackupFile(corruptRaw.content, live(),
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  assert.deepEqual(r.writes,
    [{ key: "apexvoidx.native-store.v1", value: "{not json" }]);
});

test("no rollback possible (secret-like live fields) refuses before overwrite; empty live gets absence-only rollback (A15)", () => {
  const file = S.exportBackupFile(live(), { now: NOW });
  assert.throws(() => S.restoreBackupFile(file.content,
    { "apexvoidx.native-store.v1": [{ password: "hunter2" }] },
    { ownerApproved: true, allowedStoreNames: ALLOWED }),
    /refused before overwrite.*secret-like/);
  // Known-empty live state: rollback records every touched store as
  // absent, so rolling back removes what the restore creates.
  const r = S.restoreBackupFile(file.content, {},
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  assert.deepEqual(r.rollbackSnapshot.stores, {});
  assert.deepEqual(r.rollbackSnapshot.absentStores,
    Object.keys(live()).sort());
  assert.ok(r.rollbackFile);
  assert.deepEqual(r.rollbackFile.absentStoreNames,
    Object.keys(live()).sort());
  assert.match(r.note, /removes store\(s\) recorded absent/);
  assert.deepEqual(r.restored, live());
  // Only an unsupplied snapshot claims no rollback.
  const noSnap = S.restoreBackupFile(file.content, null,
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  assert.equal(noSnap.rollbackSnapshot, null);
  assert.equal(noSnap.rollbackFile, null);
  assert.match(noSnap.note, /no current-state snapshot was supplied/);
});

test("export of nothing refused; inputs not mutated; rating/spec honesty intact", () => {
  assert.throws(() => S.exportBackupFile({}, { now: NOW }), /nothing/);
  const s = live(); const before = JSON.stringify(s);
  S.exportBackupFile(s, { now: NOW });
  assert.equal(JSON.stringify(s), before);
  assert.equal(S.SPEC.ratingEffect, "none");
  assert.ok(S.SPEC.honestLimits.some((x) => /downloads and keeps/.test(x)));
});

test("auditor REJECT 1: unrestorable rollback refuses restore before overwrite", () => {
  const file = S.exportBackupFile(live(), { now: NOW });
  // Live store unreadable at collect time: rollback would hold a
  // read-error placeholder and could never be restored.
  assert.throws(() => S.restoreBackupFile(file.content,
    { "apexvoidx.native-store.v1": { __readError: "denied" } },
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW }),
    /refused before overwrite.*read-error placeholder/);
  // Live store outside the allowlist: rollback file would be refused
  // as unknown-store on re-import, so it is unrestorable via this path.
  assert.throws(() => S.restoreBackupFile(file.content,
    { "some-other-app-key": [{ id: 1 }] },
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW }),
    /refused before overwrite.*unknown store name/);
  // A produced rollback file is itself inspectable/restorable.
  const r = S.restoreBackupFile(file.content, live(),
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  const preview = S.inspectBackupFile(r.rollbackFile.content,
    { allowedStoreNames: ALLOWED, now: NOW });
  assert.equal(preview.internallyConsistent, true);
});

test("auditor REJECT 3: preview authenticity caveat, corrupt-raw/date/shape flags", () => {
  const file = S.exportBackupFile(live(), { now: NOW });
  const p = S.inspectBackupFile(file.content,
    { allowedStoreNames: ALLOWED, now: NOW });
  assert.match(p.authenticity, /not authenticated/);
  assert.match(p.authenticity, /internal consistency/);
  assert.match(p.authenticity, /anyone can create a hash-valid file/);
  assert.deepEqual(p.warnings, []);
  assert.equal(p.stores[0].shape, "array");

  const corrupt = S.exportBackupFile(
    { "apexvoidx.native-store.v1": { __corruptRaw: "{not json" } }, { now: NOW });
  const pc = S.inspectBackupFile(corrupt.content,
    { allowedStoreNames: ALLOWED, now: NOW });
  assert.equal(pc.stores[0].corruptRaw, true);
  assert.equal(pc.stores[0].shape, "corrupt-raw");
  assert.ok(pc.warnings.some((w) => /corrupt raw bytes/.test(w) &&
    /apexvoidx\.native-store\.v1/.test(w)));

  const future = S.exportBackupFile(live(), { now: "2031-01-01T00:00:00.000Z" });
  assert.ok(S.inspectBackupFile(future.content,
    { allowedStoreNames: ALLOWED, now: NOW }).warnings
    .some((w) => /future-dated/.test(w)));
  const ancient = S.exportBackupFile(live(), { now: "2010-01-01T00:00:00.000Z" });
  assert.ok(S.inspectBackupFile(ancient.content,
    { allowedStoreNames: ALLOWED, now: NOW }).warnings
    .some((w) => /implausibly old/.test(w)));

  // Per-store shape: known array store holding an object, and a scalar.
  const wrongShape = forgeFile({ "apexvoidx.native-store.v1": { evil: 1 } });
  assert.ok(S.inspectBackupFile(wrongShape,
    { allowedStoreNames: ALLOWED, now: NOW }).warnings
    .some((w) => /expected a record array/.test(w)));
  const scalar = forgeFile({ "oddity-learning-v1": "just-a-string" });
  assert.ok(S.inspectBackupFile(scalar,
    { allowedStoreNames: ALLOWED, now: NOW }).warnings
    .some((w) => /scalar\/null/.test(w)));
  // Restore result carries the same caveat + warnings.
  const r = S.restoreBackupFile(corrupt.content, live(),
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  assert.match(r.authenticity, /not authenticated/);
  assert.ok(r.warnings.some((w) => /corrupt raw bytes/.test(w)));
});

test("auditor REJECT 4: secret string scan incl. __corruptRaw; benign prose passes", () => {
  const badStrings = [
    "token: abc123", "secret=abc123", "seed: word word word",
    "mnemonic phrase here", "cookie: session=abc", "session=abc123",
    "credential: hunter2", "passphrase: correct horse",
    "access token abc123", "client secret abc123",
    '{"token":"abc123"}', "seed phrase: abandon ability able",
    "my mnemonic is abandon ability able", "the token is abc123def456",
  ];
  for (const note of badStrings) {
    assert.throws(() => S.exportBackupFile(
      { "apexvoidx.native-store.v1": [{ note }] }, { now: NOW }),
      /secret-like/, note);
    assert.throws(() => S.exportBackupFile(
      { "apexvoidx.native-store.v1": { __corruptRaw: note } }, { now: NOW }),
      /secret-like/, "__corruptRaw " + note);
    // Hash-valid forged import with the secret in __corruptRaw refused.
    assert.throws(() => S.parseBackupFile(forgeFile(
      { "apexvoidx.native-store.v1": { __corruptRaw: note } })),
      /secret-like/, "forged " + note);
  }
  assert.throws(() => S.exportBackupFile(
    { x: [{ passphrase: "correct horse" }] }, { now: NOW }), /secret-like/);
  // Benign prose mentions are not secret assignments.
  const ok = S.exportBackupFile({ "apexvoidx.native-store.v1": [
    { note: "token launch discussion; seed funding round; secretary notes" },
  ] }, { now: NOW });
  assert.equal(S.parseBackupFile(ok.content).stores["apexvoidx.native-store.v1"].length, 1);
});

test("auditor REJECT 5: duplicate keys, deep nesting, serialize TOCTOU", () => {
  const file = S.exportBackupFile(live(), { now: NOW });
  // Duplicate top-level key (JSON.parse would silently keep the last).
  const dupTop = file.content.replace('"version":',
    '"version": "stewardship-v1-2026-12-26", "version":');
  assert.throws(() => S.parseBackupFile(dupTop), /duplicate key "version"/);
  // Duplicate nested key inside a record, incl. escaped spelling.
  const dupNested = forgeFile(live()).replace('"claim":"x"',
    '"claim":"x","cl\\u0061im":"y"');
  assert.throws(() => S.parseBackupFile(dupNested), /duplicate key "claim"/);
  // Braces/quotes inside string values are not structure.
  const tricky = S.exportBackupFile({ "apexvoidx.native-store.v1": [
    { note: '{"a":1,"a":2} [[[[ "quoted"' }] }, { now: NOW });
  assert.ok(S.parseBackupFile(tricky.content));

  // Deep nesting: clean refusal, never a stack-overflow RangeError.
  const deep = "[".repeat(5000) + "]".repeat(5000);
  const deepFile = '{"version":"x","stores":{"a":' + deep + "}}";
  assert.throws(() => S.parseBackupFile(deepFile),
    (e) => /nesting too deep/.test(e.message) && !(e instanceof RangeError));
  let deepObj = [], cursor = deepObj;
  for (let i = 0; i < 1000; i++) { const next = []; cursor.push(next); cursor = next; }
  assert.throws(() => S.createBackup({ x: deepObj }, { now: NOW }),
    (e) => /nesting too deep/.test(e.message) && !(e instanceof RangeError));
  const deepVerify = S.verifyBackup({ version: S.VERSION, createdAt: NOW,
    manifest: { x: { count: 1, hash: "0" } }, stores: { x: deepObj },
    integrity: "0" });
  assert.equal(deepVerify.ok, false);

  // Serialize TOCTOU: getter swaps in a secret after first read; the
  // serialized bytes must be the verified snapshot, never the secret.
  const clean = JSON.parse(file.content);
  let reads = 0;
  const evil = { version: clean.version, createdAt: clean.createdAt,
    manifest: clean.manifest, integrity: clean.integrity };
  Object.defineProperty(evil, "stores", { enumerable: true,
    get() { reads++; return reads < 2 ? clean.stores
      : { "apexvoidx.native-store.v1": [{ api_key: "SMUGGLED" }] }; } });
  const serialized = S.serializeBackupFile(evil);
  assert.equal(serialized.content.includes("SMUGGLED"), false);
  assert.equal(S.parseBackupFile(serialized.content).createdAt, NOW);

  // Malformed manifest entry refused cleanly, not a TypeError.
  const badManifest = JSON.parse(file.content);
  badManifest.manifest["apexvoidx.native-store.v1"] = null;
  assert.throws(() => S.parseBackupFile(JSON.stringify(badManifest)),
    (e) => /manifest entry malformed/.test(e.message) && !(e instanceof TypeError));
});

test("auditor REJECT 2 / A12: UI CAS-restores, rollback captured every outcome; partial wording", () => {
  const ui = fs.readFileSync(
    path.join(__dirname, "../site/assets/stewardship-ui.js"), "utf8");
  // A12: execution is CAS-guarded in stewardship.js (rollback proven
  // before the CAS write there); the UI must not unconditional-write.
  assert.match(ui, /restoreBackupToStorage\(/);
  assert.ok(!/atomicWrite\(window\.localStorage, result\.writes\)/.test(ui),
    "no unconditional atomicWrite of restore writes");
  const capture = ui.indexOf("rollbackFile = result.rollbackFile;");
  assert.ok(capture >= 0, "rollback captured from restore result");
  assert.match(ui, /rollbackBtn\.disabled = false/);
  assert.match(ui, /PARTIALLY applied/);
  assert.match(ui, /Restore NOT applied: another tab changed/);
  const catchBlock = ui.slice(ui.indexOf("} catch (e) {", capture));
  assert.match(catchBlock, /Restore refused before overwrite/);
  assert.match(catchBlock, /Live stores unchanged by this attempt/);
  assert.match(ui, /internally consistent/);
  assert.match(ui, /summary\.authenticity/);
  assert.match(ui, /pendingSummary\.authenticity/);
  const html = fs.readFileSync(
    path.join(__dirname, "../site/intelligence/index.html"), "utf8");
  assert.match(html, /internal consistency, not authenticity/);
  assert.match(html, /partially|partway/);
});
