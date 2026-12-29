"use strict";
/* Milestone A11: CE assessment store (apexvoidx-ce-assessments-v1 +
   quarantine keys) in the stewardship backup inventory
   (atomic-store KNOWN_STORES / collectStores / backupAllowlist),
   the stewardship shape table, and restore round-trips.
   File-content based like A4: collect -> export -> inspect ->
   owner-confirmed restore -> atomicWrite -> re-collect / CE load.
   No browser, no download, no live storage is claimed. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const A = require("../site/assets/atomic-store.js");
const S = require("../site/assets/stewardship.js");
const CE = require("../site/assets/ce-assessment-store.js");
const ce = require("../site/assets/competitive-engine.js");

const NOW = "2026-12-27T02:00:00.000Z";
const KEY = "apexvoidx-ce-assessments-v1";
const Q1 = KEY + ".corrupt";
const ALLOWED = A.backupAllowlist();

function fakeStorage(seed) {
  const m = new Map(Object.entries(seed || {}));
  return {
    map: m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}
function evidence(id, passage, url) {
  return { id, passage, exactPassage: true, stance: "supporting",
    quality: "primary", source: "Example Filing Service", url,
    retrievedAt: "2026-12-26T12:00:00Z", locator: "paragraph 1",
    passageSha256: ce.passageHash(passage) };
}
const CLAIM = "Revenue rose 5% in 2026";
function seedCeStore(storage) {
  const ev = [evidence("ev1",
    "Company revenue rose 5% in 2026 according to the audited filing",
    "https://example.com/filing")];
  CE.saveAssessment(storage, ce.assess({ claim: CLAIM, evidence: ev },
    { now: "2026-12-27T01:00:00Z" }), { now: "2026-12-27T01:00:00Z" });
  CE.saveAssessment(storage, ce.assess({ claim: CLAIM, evidence: ev.concat(
    evidence("ev2",
      "Auditors reported revenue rose 5% in fiscal 2026 in the annual report",
      "https://other.example.net/report")) },
    { now: "2026-12-27T01:30:00Z" }), { now: "2026-12-27T01:30:00Z" });
}

test("A11 inventory: CE main + first quarantine key in KNOWN_STORES, shape table object", () => {
  assert.ok(A.KNOWN_STORES.includes(KEY));
  assert.ok(A.KNOWN_STORES.includes(Q1));
  assert.equal(new Set(A.KNOWN_STORES).size, A.KNOWN_STORES.length,
    "no duplicate inventory entries");
  assert.equal(A.KNOWN_STORES.length, 36); // Step 2 final fixes: + CLR sentinel + its .corrupt slot (34 after Step 2 ledger/pin .corrupt) (32 after Step 1 reconciled ACI .corrupt); A24/A23/A17 before that
  assert.equal(A.CE_ASSESSMENTS_KEY, KEY);
  assert.equal(CE.KEY, KEY, "inventory key matches the CE store's own key");
  assert.equal(CE.CORRUPT_KEY, Q1);
  assert.ok(S.EXPECTED_OBJECT_STORES.includes(KEY),
    "CE store is a state object in the shape table");
  assert.ok(!S.EXPECTED_ARRAY_STORES.includes(KEY));
});

test("A11 quarantine key pattern: exactly the keys the CE store can create", () => {
  const yes = [Q1, KEY + ".corrupt.2", KEY + ".corrupt.9",
    KEY + ".corrupt.10", KEY + ".corrupt.99", KEY + ".corrupt.100"];
  const no = [KEY, KEY + ".corrupt.0", KEY + ".corrupt.1",
    KEY + ".corrupt.101", KEY + ".corrupt.02", KEY + ".corrupt.2x",
    KEY + ".corrupt2", KEY + ".lease", "apexvoidx-ce-assessments-v2.corrupt",
    "", null, 42];
  for (const k of yes) {
    assert.equal(A.isCeQuarantineKey(k), true, k);
    assert.equal(S.isCeQuarantineKey(k), true, "stewardship agrees: " + k);
    assert.equal(A.isKnownStoreName(k), true, k);
  }
  for (const k of no) {
    assert.equal(A.isCeQuarantineKey(k), false, String(k));
    assert.equal(S.isCeQuarantineKey(k), false, "stewardship agrees: " + k);
  }
  assert.deepEqual(A.ceQuarantineKeys().length, 100);
  assert.equal(A.ceQuarantineKeys()[0], Q1);
  assert.equal(A.ceQuarantineKeys()[99], KEY + ".corrupt.100");
  // Allowlist: static inventory + every legitimate quarantine key.
  for (const k of yes) assert.ok(ALLOWED.includes(k), k);
  assert.ok(ALLOWED.includes(KEY));
  for (const k of [KEY + ".corrupt.1", KEY + ".corrupt.101"])
    assert.ok(!ALLOWED.includes(k), k + " never created, stays refused");
  assert.equal(new Set(ALLOWED).size, ALLOWED.length);
  assert.equal(ALLOWED.length, A.KNOWN_STORES.length + 1188); // CE + unknowns + prediction + platform + learning-experiment + three-role + native-store + ACI numbered quarantine (Step 2: +99 CLR sentinel .corrupt.2-.100 slots over Step 2 +1089)
  // UI must restore against the full allowlist, not the static list.
  const ui = fs.readFileSync(
    path.join(__dirname, "../site/assets/stewardship-ui.js"), "utf8");
  assert.match(ui, /backupAllowlist\(\)/);
  assert.ok(!/allowedStoreNames: window\.ApexAtomicStore\.KNOWN_STORES/.test(ui));
});

test("A11 collect: numbered quarantine keys discovered gap-tolerantly, bytes preserved", () => {
  const parseable = '{\n  "claims": {}, "schema": "tampered",  "version" : "x" }';
  const storage = fakeStorage({
    [KEY]: JSON.stringify(CE.emptyStore()),
    // Gap: .corrupt and .2-.4 absent, .5 present (manual deletion etc.)
    [KEY + ".corrupt.5"]: parseable,
    [KEY + ".corrupt.100"]: "{not json at all",
  });
  const c = A.collectStores(storage);
  assert.deepEqual(c.discoveredQuarantineKeys,
    [KEY + ".corrupt.5", KEY + ".corrupt.100"]);
  assert.ok(c.present.includes(KEY + ".corrupt.5"));
  assert.ok(c.corrupt.includes(KEY + ".corrupt.5"),
    "quarantine named corrupt even though its bytes parse as JSON");
  assert.ok(c.corrupt.includes(KEY + ".corrupt.100"));
  // Byte-for-byte, not re-serialized parsed JSON.
  assert.deepEqual(c.stores[KEY + ".corrupt.5"], { __corruptRaw: parseable });
  assert.deepEqual(c.stores[KEY + ".corrupt.100"],
    { __corruptRaw: "{not json at all" });
  // Absent quarantine slots are not missing stores; denominator grows
  // only by discovered keys.
  assert.ok(c.missing.includes(Q1));
  assert.ok(!c.missing.includes(KEY + ".corrupt.2"));
  assert.equal(c.coverage, "3/" + (A.KNOWN_STORES.length + 2));
  // Explicit key list is respected exactly: no discovery.
  const explicit = A.collectStores(storage, [KEY]);
  assert.deepEqual(explicit.present, [KEY]);
  assert.deepEqual(explicit.discoveredQuarantineKeys, []);
  assert.equal(explicit.coverage, "1/1");
  // No CE data at all: main + first quarantine reported missing.
  const empty = A.collectStores(fakeStorage());
  assert.ok(empty.missing.includes(KEY) && empty.missing.includes(Q1));
  assert.deepEqual(empty.discoveredQuarantineKeys, []);
  assert.equal(empty.coverage, "0/" + A.KNOWN_STORES.length);
});

test("A11 round-trip: CE store + quarantine survive export, change, owner restore, rollback", () => {
  const storage = fakeStorage();
  seedCeStore(storage);
  const originalRaw = storage.getItem(KEY);
  const originalList = CE.listClaims(storage);
  const q2Bytes = '{\n  "claims": {}, "schema": "tampered",  "version" : "x" }';
  storage.setItem(Q1, "{unparseable quarantined bytes");
  storage.setItem(KEY + ".corrupt.2", q2Bytes);

  const collected = A.collectStores(storage);
  assert.deepEqual(collected.discoveredQuarantineKeys, [KEY + ".corrupt.2"]);
  const file = S.exportBackupFile(collected.stores, { now: NOW });
  assert.ok(file.storeNames.includes(KEY));
  assert.ok(file.storeNames.includes(Q1));
  assert.ok(file.storeNames.includes(KEY + ".corrupt.2"));

  const preview = S.inspectBackupFile(file.content,
    { allowedStoreNames: ALLOWED, now: NOW });
  assert.equal(preview.internallyConsistent, true);
  const ceEntry = preview.stores.find((s) => s.name === KEY);
  assert.equal(ceEntry.shape, "object");
  assert.equal(ceEntry.corruptRaw, false);
  // Quarantine flagged for the owner; healthy CE store draws no warning.
  assert.ok(preview.warnings.some((w) =>
    w.includes(Q1) && /quarantine evidence/.test(w)));
  assert.ok(preview.warnings.some((w) =>
    w.includes(KEY + ".corrupt.2") && /quarantine evidence/.test(w)));
  assert.ok(!preview.warnings.some((w) =>
    w.startsWith("store " + KEY + " ")), preview.warnings.join("; "));

  // Live state moves on: another assessment, quarantine overwritten/deleted.
  CE.saveAssessment(storage,
    { claim: "Exports fell 2% in 2026", state: "contested", probability: 0.4 },
    { now: "2026-12-27T01:45:00Z" });
  const changedRaw = storage.getItem(KEY);
  storage.setItem(Q1, "different later bytes");
  storage.removeItem(KEY + ".corrupt.2");

  const current = A.collectStores(storage).stores;
  const r = S.restoreBackupFile(file.content, current,
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  A.atomicWrite(storage, r.writes);

  // CE store restored semantically identical and loadable by the CE
  // store itself (hash chain validates), history intact.
  assert.deepEqual(JSON.parse(storage.getItem(KEY)), JSON.parse(originalRaw));
  assert.deepEqual(CE.listClaims(storage), originalList);
  assert.equal(CE.historyFor(storage, CLAIM).length, 2);
  // Quarantine bytes restored exactly, incl. the deleted .2 key.
  assert.equal(storage.getItem(Q1), "{unparseable quarantined bytes");
  assert.equal(storage.getItem(KEY + ".corrupt.2"), q2Bytes);
  // Restored store is functional: appending continues the sequence.
  const appended = CE.saveAssessment(storage,
    { claim: CLAIM, state: "supported", probability: 0.8 },
    { now: "2026-12-27T01:50:00Z" });
  assert.equal(appended.seq, 3);

  // Rollback snapshot restores the pre-overwrite (changed) CE state.
  assert.ok(r.rollbackFile);
  const back = S.restoreBackupFile(r.rollbackFile.content,
    A.collectStores(storage).stores,
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  A.atomicWrite(storage, back.writes);
  assert.deepEqual(JSON.parse(storage.getItem(KEY)), JSON.parse(changedRaw));
  assert.equal(storage.getItem(Q1), "different later bytes");
  // A15: .corrupt.2 was absent live when the restore recreated it,
  // so the rollback snapshot records it absent and rolling back
  // REMOVES it (previously it was left behind — the A15 defect).
  assert.equal(storage.getItem(KEY + ".corrupt.2"), null);
});

test("A11 shape warnings: wrong CE shape flagged, valid CE store clean, quarantine any-shape", () => {
  const inspect = (stores) => S.inspectBackupFile(
    S.exportBackupFile(stores, { now: NOW }).content,
    { allowedStoreNames: ALLOWED, now: NOW });
  assert.deepEqual(inspect({ [KEY]: CE.emptyStore() }).warnings, []);
  assert.ok(inspect({ [KEY]: [{ id: 1 }] }).warnings
    .some((w) => /expected a state object/.test(w)));
  assert.ok(inspect({ [KEY]: "just-a-string" }).warnings
    .some((w) => /expected a state object/.test(w)));
  assert.ok(inspect({ [KEY]: { evil: 1 } }).warnings
    .some((w) => /does not look like a CE assessment store/.test(w) &&
      /quarantine and refuse/.test(w)));
  assert.ok(inspect({ [KEY]: { version: "v", schema: "other", claims: {} } })
    .warnings.some((w) => /does not look like a CE assessment store/.test(w)));
  // Quarantine holding parseable data (object or scalar) is flagged as
  // quarantine, never as an implausible known-store shape.
  for (const v of [{ tampered: true }, 123, "raw-string"]) {
    const w = inspect({ [KEY + ".corrupt.3"]: v }).warnings;
    assert.ok(w.some((x) => /CE assessment quarantine key/.test(x)), JSON.stringify(v));
    assert.ok(!w.some((x) => /implausible/.test(x)), JSON.stringify(v));
  }
});

test("A11 allowlist: legitimate quarantine accepted, never-created keys refused", () => {
  const okFile = S.exportBackupFile(
    { [KEY + ".corrupt.2"]: { __corruptRaw: "{bad" } }, { now: NOW });
  assert.equal(S.inspectBackupFile(okFile.content,
    { allowedStoreNames: ALLOWED, now: NOW }).internallyConsistent, true);
  // Static inventory alone does not cover .2: explicit allowlists stay
  // fail-closed, which is why the UI passes backupAllowlist().
  assert.throws(() => S.inspectBackupFile(okFile.content,
    { allowedStoreNames: A.KNOWN_STORES, now: NOW }), /unknown store name/);
  for (const bad of [KEY + ".corrupt.1", KEY + ".corrupt.101",
      KEY + ".corrupt.0"]) {
    const f = S.exportBackupFile({ [bad]: { __corruptRaw: "{bad" } },
      { now: NOW });
    assert.throws(() => S.inspectBackupFile(f.content,
      { allowedStoreNames: ALLOWED, now: NOW }), /unknown store name/, bad);
    assert.throws(() => S.restoreBackupFile(f.content, {},
      { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW }),
      /unknown store name/, bad);
  }
});

test("A11 corrupt main store round-trips raw; CE store then quarantines it", () => {
  const storage = fakeStorage({ [KEY]: "{broken main store" });
  const collected = A.collectStores(storage);
  assert.deepEqual(collected.stores[KEY], { __corruptRaw: "{broken main store" });
  const file = S.exportBackupFile(collected.stores, { now: NOW });
  const target = fakeStorage();
  const r = S.restoreBackupFile(file.content, {},
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  A.atomicWrite(target, r.writes);
  assert.equal(target.getItem(KEY), "{broken main store");
  // Preservation, not repair: CE load still refuses and quarantines.
  assert.throws(() => CE.loadStore(target),
    (e) => e.code === "CE_STORE_CORRUPT" && e.quarantineKey === Q1);
  assert.equal(target.getItem(Q1), "{broken main store");
  assert.equal(target.getItem(KEY), "{broken main store",
    "main key untouched by quarantine");
});

test("A11 fail-closed: secret in quarantine bytes and read-error slot refuse backup", () => {
  const secret = fakeStorage({ [Q1]: "token: abc123def456" });
  const collected = A.collectStores(secret);
  assert.throws(() => S.exportBackupFile(collected.stores, { now: NOW }),
    /secret-like/);
  // Read failure on a discovered quarantine slot is named, never
  // treated as absent, and makes the backup unrestorable-refused.
  const flaky = fakeStorage({ [KEY]: JSON.stringify(CE.emptyStore()) });
  const realGet = flaky.getItem;
  flaky.getItem = (k) => {
    if (k === KEY + ".corrupt.3") throw new Error("denied");
    return realGet(k);
  };
  const c = A.collectStores(flaky);
  assert.ok(c.present.includes(KEY + ".corrupt.3"));
  assert.ok(c.corrupt.some((x) => x.includes(".corrupt.3") && /read error/.test(x)));
  assert.throws(() => S.exportBackupFile(c.stores, { now: NOW }),
    /read-error placeholder/);
});

test("A11 auditor fix: PEM and unicode-escaped secrets in quarantine refuse backup", () => {
  const pem = fakeStorage({ [KEY + ".corrupt.8"]:
    "-----BEGIN RSA PRIVATE KEY-----\nMIIabc\n-----END RSA PRIVATE KEY-----" });
  assert.throws(() => S.exportBackupFile(A.collectStores(pem).stores, { now: NOW }),
    /secret-like/);
  const esc = fakeStorage({ [KEY + ".corrupt.9"]:
    '{"api\\u005fkey":"abc123"}' });
  assert.throws(() => S.exportBackupFile(A.collectStores(esc).stores, { now: NOW }),
    /secret-like/);
  const esc2 = fakeStorage({ [KEY + ".corrupt.10"]: "token\\u003a abc123" });
  assert.throws(() => S.exportBackupFile(A.collectStores(esc2).stores, { now: NOW }),
    /secret-like/);
});
