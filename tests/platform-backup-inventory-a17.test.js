"use strict";
/* Milestone A17: platform store (apexvoidx-platform-v1 + quarantine
   keys) in the stewardship backup inventory (atomic-store
   KNOWN_STORES / collectStores / backupAllowlist), the stewardship
   shape table, and restore round-trips. Corrupt platform bytes are
   quarantined byte-for-byte by platform-flow (CAS-claimed
   .corrupt / .corrupt.2-.100, never overwriting prior quarantine)
   and refused, on load and on the write path. File-content based
   like A11: collect -> export -> inspect -> owner-confirmed CAS
   restore -> re-collect / platform load / rollback. No browser,
   no download, no live storage is claimed. */
const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("../site/assets/atomic-store.js");
const S = require("../site/assets/stewardship.js");
const PF = require("../site/assets/platform-flow.js");
const adapters = require("../site/assets/domain-adapters.js");

const NOW = "2026-12-27T03:00:00.000Z";
const KEY = "apexvoidx-platform-v1";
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
const ECON_INPUT = { indicator: "cpi-inflation", comparator: "at-or-below",
  threshold: 2.4, period: "December 2026",
  jurisdiction: "Canada (hypothetical fixture)",
  deadline: "2027-01-20T13:30:00.000Z" };
function seedPlatform(storage) {
  const platform = PF.createPlatform({ storage, now: NOW });
  const intake = platform.intakeClaim("economics-official-statistics",
    ECON_INPUT, { id: "agent-1", kind: "agent" },
    { now: NOW, origin: "synthetic-fixture" });
  return intake.claim;
}
function validEmptyState() {
  return { schemaVersion: "apexvoidx.core.v1",
    version: "platform-flow-v1-2026-12-27",
    claims: [], evidence: [], assessments: [], reviews: [] };
}

test("A17 inventory: platform main + first quarantine in KNOWN_STORES, shape object", () => {
  assert.ok(A.KNOWN_STORES.includes(KEY));
  assert.ok(A.KNOWN_STORES.includes(Q1));
  assert.equal(new Set(A.KNOWN_STORES).size, A.KNOWN_STORES.length,
    "no duplicate inventory entries");
  assert.equal(A.KNOWN_STORES.length, 36); // Step 2 final fixes: + CLR sentinel + its .corrupt slot (34 after Step 2 ledger/pin .corrupt) (32 after Step 1 reconciled ACI .corrupt); A24 three-role before that
  assert.equal(A.PLATFORM_KEY, KEY);
  assert.equal(PF.PLATFORM_KEY, KEY,
    "inventory key matches the platform flow's own key");
  assert.equal(PF.CORRUPT_KEY, Q1);
  assert.ok(S.EXPECTED_OBJECT_STORES.includes(KEY),
    "platform store is a state object in the shape table");
  assert.ok(!S.EXPECTED_ARRAY_STORES.includes(KEY));
});

test("A17 quarantine key pattern: exactly the keys platform-flow can create", () => {
  const yes = [Q1, KEY + ".corrupt.2", KEY + ".corrupt.9",
    KEY + ".corrupt.10", KEY + ".corrupt.99", KEY + ".corrupt.100"];
  const no = [KEY, KEY + ".corrupt.0", KEY + ".corrupt.1",
    KEY + ".corrupt.101", KEY + ".corrupt.02", KEY + ".corrupt.2x",
    KEY + ".corrupt2", KEY + ".lease", "apexvoidx-platform-v2.corrupt",
    "", null, 42];
  for (const k of yes) {
    assert.equal(A.isPlatformQuarantineKey(k), true, k);
    assert.equal(S.isPlatformQuarantineKey(k), true, "stewardship agrees: " + k);
    assert.equal(A.isQuarantineKey(k), true, k);
    assert.equal(S.isQuarantineKey(k), true, k);
    assert.equal(A.isKnownStoreName(k), true, k);
    assert.ok(ALLOWED.includes(k), k);
  }
  for (const k of no) {
    assert.equal(A.isPlatformQuarantineKey(k), false, String(k));
    assert.equal(S.isPlatformQuarantineKey(k), false, "stewardship agrees: " + k);
  }
  assert.ok(ALLOWED.includes(KEY));
  for (const k of [KEY + ".corrupt.1", KEY + ".corrupt.101"])
    assert.ok(!ALLOWED.includes(k), k + " never created, stays refused");
  assert.equal(A.platformQuarantineKeys().length, 100);
  assert.equal(A.platformQuarantineKeys()[0], Q1);
  assert.equal(A.platformQuarantineKeys()[99], KEY + ".corrupt.100");
  assert.equal(new Set(ALLOWED).size, ALLOWED.length);
  assert.equal(ALLOWED.length, A.KNOWN_STORES.length + 1188); // Step 2: +99 CLR sentinel .corrupt.2-.100 slots over Step 2 +1089
});

test("A17 producer: corrupt platform bytes quarantined byte-for-byte, never overwritten", () => {
  const storage = fakeStorage({ [KEY]: "{broken platform bytes" });
  assert.throws(() => PF.loadPlatformState(storage),
    (e) => e.code === "PLATFORM_CORRUPT" && e.quarantineKey === Q1 &&
      /quarantined at apexvoidx-platform-v1\.corrupt/.test(e.message));
  assert.equal(storage.getItem(Q1), "{broken platform bytes");
  assert.equal(storage.getItem(KEY), "{broken platform bytes",
    "main key untouched by quarantine");
  // Same bytes again: same slot, no duplicate claim.
  assert.throws(() => PF.loadPlatformState(storage),
    (e) => e.quarantineKey === Q1);
  // A second, different corruption suffixes; prior quarantine preserved.
  const wrongShape = '{\n  "schemaVersion": "apexvoidx.core.v99", "claims": [] }';
  storage.setItem(KEY, wrongShape);
  assert.throws(() => PF.loadPlatformState(storage),
    (e) => e.code === "PLATFORM_CORRUPT" &&
      e.quarantineKey === KEY + ".corrupt.2" &&
      /unexpected shape\/schema/.test(e.message));
  assert.equal(storage.getItem(Q1), "{broken platform bytes");
  assert.equal(storage.getItem(KEY + ".corrupt.2"), wrongShape);
  assert.equal(storage.getItem(KEY), wrongShape);
  // Parseable but shape-wrong (missing arrays) also quarantines.
  storage.setItem(KEY, JSON.stringify({ schemaVersion: "apexvoidx.core.v1",
    claims: [] }));
  assert.throws(() => PF.loadPlatformState(storage),
    (e) => e.quarantineKey === KEY + ".corrupt.3");
});

test("A17 producer: write path quarantines + refuses; quarantine failure is honest", () => {
  // Intake onto a corrupt store: quarantined, refused, no overwrite.
  const storage = fakeStorage({ [KEY]: "not json at all" });
  const platform = PF.createPlatform({ storage, now: NOW });
  assert.throws(() => platform.intakeClaim("economics-official-statistics",
      ECON_INPUT, { id: "agent-1", kind: "agent" },
      { now: NOW, origin: "synthetic-fixture" }),
    (e) => e.code === "PLATFORM_CORRUPT" && e.quarantineKey === Q1);
  assert.equal(storage.getItem(KEY), "not json at all");
  assert.equal(storage.getItem(Q1), "not json at all");
  // Quarantine write itself fails: wording says failed, never quarantined.
  const failing = fakeStorage({ [KEY]: "{broken" });
  const realSet = failing.setItem;
  failing.setItem = (k, v) => {
    if (k.startsWith(Q1)) throw new Error("quota exceeded");
    return realSet(k, v);
  };
  assert.throws(() => PF.loadPlatformState(failing), (e) =>
    e.code === "PLATFORM_CORRUPT" && e.quarantineKey === null &&
    /quarantine failed/.test(e.message) &&
    !/quarantined at/.test(e.message));
  assert.equal(failing.getItem(KEY), "{broken", "main untouched");
  assert.equal(failing.getItem(Q1), null, "no false quarantine bytes");
});

test("A17 collect: numbered quarantine discovered gap-tolerantly, bytes preserved", () => {
  const parseable = '{\n  "claims": [], "schemaVersion": "tampered" }';
  const storage = fakeStorage({
    [KEY]: JSON.stringify(validEmptyState()),
    [KEY + ".corrupt.5"]: parseable,
    [KEY + ".corrupt.100"]: "{not json at all",
  });
  const c = A.collectStores(storage);
  assert.deepEqual(c.discoveredQuarantineKeys,
    [KEY + ".corrupt.5", KEY + ".corrupt.100"]);
  assert.ok(c.present.includes(KEY) && c.present.includes(KEY + ".corrupt.5"));
  assert.ok(c.corrupt.includes(KEY + ".corrupt.5"),
    "quarantine named corrupt even though its bytes parse as JSON");
  assert.deepEqual(c.stores[KEY + ".corrupt.5"], { __corruptRaw: parseable });
  assert.deepEqual(c.stores[KEY + ".corrupt.100"],
    { __corruptRaw: "{not json at all" });
  assert.ok(c.missing.includes(Q1));
  assert.ok(!c.missing.includes(KEY + ".corrupt.2"),
    "absent numbered slots are not missing stores");
  assert.equal(c.coverage, "3/" + (A.KNOWN_STORES.length + 2));
  const empty = A.collectStores(fakeStorage());
  assert.ok(empty.missing.includes(KEY) && empty.missing.includes(Q1));
  assert.equal(empty.coverage, "0/" + A.KNOWN_STORES.length);
});

test("A17 round-trip: platform + quarantine survive export, change, CAS restore, rollback", () => {
  const storage = fakeStorage();
  const claim = seedPlatform(storage);
  const originalRaw = storage.getItem(KEY);
  const q2Bytes = '{\n  "claims": [], "schemaVersion": "tampered" }';
  storage.setItem(Q1, "{unparseable quarantined bytes");
  storage.setItem(KEY + ".corrupt.2", q2Bytes);

  const collected = A.collectStores(storage);
  const file = S.exportBackupFile(collected.stores, { now: NOW });
  for (const k of [KEY, Q1, KEY + ".corrupt.2"])
    assert.ok(file.storeNames.includes(k), k);

  const preview = S.inspectBackupFile(file.content,
    { allowedStoreNames: ALLOWED, now: NOW });
  assert.equal(preview.internallyConsistent, true);
  const entry = preview.stores.find((s) => s.name === KEY);
  assert.equal(entry.shape, "object");
  assert.equal(entry.corruptRaw, false);
  assert.ok(preview.warnings.some((w) =>
    w.includes(Q1) && /platform quarantine evidence/.test(w)));
  assert.ok(preview.warnings.some((w) =>
    w.includes(KEY + ".corrupt.2") && /platform quarantine evidence/.test(w)));
  assert.ok(!preview.warnings.some((w) =>
    w.startsWith("store " + KEY + " ")),
    "healthy platform store draws no warning: " + preview.warnings.join("; "));

  // Live state moves on: platform emptied, quarantine changed/deleted.
  storage.setItem(KEY, JSON.stringify(validEmptyState()));
  const changedRaw = storage.getItem(KEY);
  storage.setItem(Q1, "different later bytes");
  storage.removeItem(KEY + ".corrupt.2");

  const r = S.restoreBackupToStorage(storage, file.content,
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  assert.equal(r.status, "restored", r.note);
  assert.deepEqual(JSON.parse(storage.getItem(KEY)), JSON.parse(originalRaw));
  const restored = PF.loadPlatformState(storage);
  assert.equal(restored.claims.length, 1);
  assert.equal(restored.claims[0].id, claim.id);
  assert.equal(storage.getItem(Q1), "{unparseable quarantined bytes");
  assert.equal(storage.getItem(KEY + ".corrupt.2"), q2Bytes);

  // Rollback restores the pre-overwrite state; the .2 slot the
  // restore recreated is removed again (A15 absence).
  assert.ok(r.rollbackFile);
  const back = S.restoreBackupToStorage(storage, r.rollbackFile.content,
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  assert.equal(back.status, "restored", back.note);
  assert.equal(storage.getItem(KEY), changedRaw);
  assert.equal(storage.getItem(Q1), "different later bytes");
  assert.equal(storage.getItem(KEY + ".corrupt.2"), null);
});

test("A17 shape warnings: wrong platform shape flagged, valid clean, quarantine any-shape", () => {
  const inspect = (stores) => S.inspectBackupFile(
    S.exportBackupFile(stores, { now: NOW }).content,
    { allowedStoreNames: ALLOWED, now: NOW });
  assert.deepEqual(inspect({ [KEY]: validEmptyState() }).warnings, []);
  assert.ok(inspect({ [KEY]: [{ id: 1 }] }).warnings
    .some((w) => /expected a state object/.test(w)));
  assert.ok(inspect({ [KEY]: "just-a-string" }).warnings
    .some((w) => /expected a state object/.test(w)));
  assert.ok(inspect({ [KEY]: { evil: 1 } }).warnings
    .some((w) => /does not look like a platform store/.test(w) &&
      /quarantine and refuse/.test(w)));
  assert.ok(inspect({ [KEY]: { schemaVersion: "apexvoidx.core.v1",
      claims: [], evidence: [], assessments: [] } }).warnings
    .some((w) => /does not look like a platform store/.test(w)),
    "missing reviews array flagged");
  for (const v of [{ tampered: true }, 123, "raw-string"]) {
    const w = inspect({ [KEY + ".corrupt.3"]: v }).warnings;
    assert.ok(w.some((x) => /platform quarantine key/.test(x)), JSON.stringify(v));
    assert.ok(!w.some((x) => /implausible/.test(x)), JSON.stringify(v));
  }
});

test("A17 allowlist: legitimate quarantine accepted, never-created keys refused", () => {
  const okFile = S.exportBackupFile(
    { [KEY + ".corrupt.2"]: { __corruptRaw: "{bad" } }, { now: NOW });
  assert.equal(S.inspectBackupFile(okFile.content,
    { allowedStoreNames: ALLOWED, now: NOW }).internallyConsistent, true);
  assert.throws(() => S.inspectBackupFile(okFile.content,
    { allowedStoreNames: A.KNOWN_STORES, now: NOW }), /unknown store name/,
    "static inventory alone does not cover .2");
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
  // Recorded absence of the platform key deletes on restore (A15),
  // and only because the key is allowlisted.
  const storage = fakeStorage({ [KEY]: JSON.stringify(validEmptyState()) });
  const absentFile = S.serializeBackupFile(
    S.createBackup({}, { now: NOW, absentStores: [KEY] }));
  const preview = S.inspectBackupFile(absentFile.content,
    { allowedStoreNames: ALLOWED, now: NOW });
  assert.ok(preview.warnings.some((w) =>
    w.includes(KEY) && /DELETES live/.test(w)));
  const r = S.restoreBackupToStorage(storage, absentFile.content,
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  assert.equal(r.status, "restored", r.note);
  assert.equal(storage.getItem(KEY), null);
});

test("A17 corrupt main store round-trips raw; platform flow then quarantines it", () => {
  const storage = fakeStorage({ [KEY]: "{broken main store" });
  const collected = A.collectStores(storage);
  assert.deepEqual(collected.stores[KEY], { __corruptRaw: "{broken main store" });
  const file = S.exportBackupFile(collected.stores, { now: NOW });
  const target = fakeStorage();
  const r = S.restoreBackupToStorage(target, file.content,
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  assert.equal(r.status, "restored", r.note);
  assert.equal(target.getItem(KEY), "{broken main store");
  // Preservation, not repair: platform load still refuses + quarantines.
  assert.throws(() => PF.loadPlatformState(target),
    (e) => e.code === "PLATFORM_CORRUPT" && e.quarantineKey === Q1);
  assert.equal(target.getItem(Q1), "{broken main store");
  assert.equal(target.getItem(KEY), "{broken main store");
});

test("A17 fail-closed: secrets in platform/quarantine and read-error slot refuse backup", () => {
  const secretMain = fakeStorage({ [KEY]: JSON.stringify(
    Object.assign(validEmptyState(), { apiKey: "abc123def456" })) });
  assert.throws(() =>
    S.exportBackupFile(A.collectStores(secretMain).stores, { now: NOW }),
    /secret-like/);
  const secretQ = fakeStorage({ [Q1]: "token: abc123def456" });
  assert.throws(() =>
    S.exportBackupFile(A.collectStores(secretQ).stores, { now: NOW }),
    /secret-like/);
  const pem = fakeStorage({ [KEY + ".corrupt.8"]:
    "-----BEGIN RSA PRIVATE KEY-----\nMIIabc\n-----END RSA PRIVATE KEY-----" });
  assert.throws(() =>
    S.exportBackupFile(A.collectStores(pem).stores, { now: NOW }),
    /secret-like/);
  const esc = fakeStorage({ [KEY + ".corrupt.9"]:
    '{"api\\u005fkey":"abc123"}' });
  assert.throws(() =>
    S.exportBackupFile(A.collectStores(esc).stores, { now: NOW }),
    /secret-like/);
  // Read failure on a discovered quarantine slot is named, never
  // treated as absent, and makes the backup refused.
  const flaky = fakeStorage({ [KEY]: JSON.stringify(validEmptyState()) });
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
  // Sanity: adapter fixture claim used above is synthetic-labelled.
  const fixture = adapters.getAdapter("economics-official-statistics")
    .fixtures({ now: NOW });
  assert.equal(fixture.claim.provenance.synthetic, true);
});
