"use strict";
/* Milestone A23: learning-experiment store
   (apexvoidx-learning-experiment-store-v1 + quarantine keys) in the
   stewardship backup inventory (atomic-store KNOWN_STORES /
   collectStores / backupAllowlist), the stewardship shape table,
   and restore round-trips, following the A11/A17 pattern.
   Honest limit: evaluation-ui.js refuses a corrupt store whole and
   leaves it untouched — nothing currently PRODUCES .corrupt bytes
   for this key. The quarantine slots are inventoried/allowlisted
   so any such bytes present are preserved byte-exactly instead of
   silently dropped from backups; normally they do not exist.
   The shape warning is structural only (envelope fields/kind/
   version/entries/integrityHash form, mirroring parseStore's
   envelope refusal criteria); deep entry and hash validation
   stays the loader's job. File-content based like A11/A17:
   collect -> export -> inspect -> owner-confirmed CAS restore ->
   re-collect / harness load / rollback. No browser, no download,
   no live storage is claimed. Rating 3.8/5 unchanged. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const A = require("../site/assets/atomic-store.js");
const S = require("../site/assets/stewardship.js");
const LE = require("../site/assets/learning-experiment.js");

const NOW = "2026-12-27T03:00:00.000Z";
const KEY = "apexvoidx-learning-experiment-store-v1";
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
function validStoreRaw() {
  const h = LE.createHarness({ now: () => NOW });
  h.registerExperiment({
    id: "exp-a23",
    hypothesis: "Candidate lesson retrieval improves held-out action choice",
    candidateId: "candidate-v2",
    frozenBaselineId: "fixed-policy-v1",
    comparators: {
      fixed: { id: "fixed-policy-v1",
        description: "Frozen fixed policy, no learned strategies" },
      sham: { id: "sham-deranged-v1",
        description: "Deranged-retrieval sham arm",
        method: "deterministic case-id-hash derangement, sealed seeds" },
    },
    heldOutCaseIds: Array.from({ length: 10 }, (_, i) => "held-" + i),
    trainingCaseIds: ["train-0"],
    burnedCaseIds: [],
    successBar: { metric: "correct-cases", minCases: 8,
      minMarginVsFixed: 2, minMarginVsSham: 2 },
    multiplicity: { note: "single candidate, first attempt on this holdout",
      candidatesTested: 1, priorAttempts: 0 },
    dataKind: "synthetic",
  });
  return h.serialize();
}
function emptyStoreRaw() {
  return LE.createHarness({ now: () => NOW }).serialize();
}

test("A23 inventory: main + first quarantine in KNOWN_STORES, shape object", () => {
  assert.ok(A.KNOWN_STORES.includes(KEY));
  assert.ok(A.KNOWN_STORES.includes(Q1));
  assert.equal(new Set(A.KNOWN_STORES).size, A.KNOWN_STORES.length,
    "no duplicate inventory entries");
  assert.equal(A.KNOWN_STORES.length, 36); // Step 2 final fixes: + CLR sentinel + its .corrupt slot (34 after Step 2 ledger/pin .corrupt) (32 after Step 1 reconciled ACI .corrupt); A24 three-role before that
  assert.equal(A.LEARNING_EXPERIMENT_KEY, KEY);
  // The key evaluation-ui.js actually reads (it owns no export).
  const ui = fs.readFileSync(
    path.join(__dirname, "../site/assets/evaluation-ui.js"), "utf8");
  assert.ok(ui.includes('"' + KEY + '"'),
    "inventory key matches the key evaluation-ui reads");
  assert.ok(S.EXPECTED_OBJECT_STORES.includes(KEY),
    "learning-experiment store is a state object in the shape table");
  assert.ok(!S.EXPECTED_ARRAY_STORES.includes(KEY));
  // Stewardship UI already restores against backupAllowlist() and
  // collects via collectStores(), so no UI change is needed.
  const sui = fs.readFileSync(
    path.join(__dirname, "../site/assets/stewardship-ui.js"), "utf8");
  assert.match(sui, /backupAllowlist\(\)/);
  assert.match(sui, /collectStores\(/);
});

test("A23 quarantine key pattern: exactly .corrupt and .corrupt.2-.100", () => {
  const yes = [Q1, KEY + ".corrupt.2", KEY + ".corrupt.9",
    KEY + ".corrupt.10", KEY + ".corrupt.99", KEY + ".corrupt.100"];
  const no = [KEY, KEY + ".corrupt.0", KEY + ".corrupt.1",
    KEY + ".corrupt.101", KEY + ".corrupt.02", KEY + ".corrupt.2x",
    KEY + ".corrupt2", KEY + ".lease",
    "apexvoidx-learning-experiment-store-v2.corrupt", "", null, 42];
  for (const k of yes) {
    assert.equal(A.isLearningExperimentQuarantineKey(k), true, k);
    assert.equal(S.isLearningExperimentQuarantineKey(k), true,
      "stewardship agrees: " + k);
    assert.equal(A.isQuarantineKey(k), true, k);
    assert.equal(S.isQuarantineKey(k), true, k);
    assert.equal(A.isKnownStoreName(k), true, k);
    assert.ok(ALLOWED.includes(k), k);
  }
  for (const k of no) {
    assert.equal(A.isLearningExperimentQuarantineKey(k), false, String(k));
    assert.equal(S.isLearningExperimentQuarantineKey(k), false,
      "stewardship agrees: " + k);
  }
  assert.ok(ALLOWED.includes(KEY));
  for (const k of [KEY + ".corrupt.1", KEY + ".corrupt.101"])
    assert.ok(!ALLOWED.includes(k), k + " never legitimate, stays refused");
  assert.equal(A.learningExperimentQuarantineKeys().length, 100);
  assert.equal(A.learningExperimentQuarantineKeys()[0], Q1);
  assert.equal(A.learningExperimentQuarantineKeys()[99],
    KEY + ".corrupt.100");
  assert.equal(new Set(ALLOWED).size, ALLOWED.length);
  assert.equal(ALLOWED.length, A.KNOWN_STORES.length + 1188); // Step 2: +99 CLR sentinel .corrupt.2-.100 slots over Step 2 +1089
});

test("A23 collect: numbered quarantine discovered gap-tolerantly, bytes preserved", () => {
  const parseable = '{\n  "entries": [], "kind": "tampered" }';
  const storage = fakeStorage({
    [KEY]: validStoreRaw(),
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

test("A23 round-trip: store + quarantine survive export, change, CAS restore, rollback", () => {
  const storage = fakeStorage();
  const originalRaw = validStoreRaw();
  storage.setItem(KEY, originalRaw);
  const q2Bytes = '{\n  "entries": [], "kind": "tampered" }';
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
    w.includes(Q1) && /learning-experiment quarantine evidence/.test(w)));
  assert.ok(preview.warnings.some((w) =>
    w.includes(KEY + ".corrupt.2") &&
    /learning-experiment quarantine evidence/.test(w)));
  assert.ok(!preview.warnings.some((w) =>
    w.startsWith("store " + KEY + " ")),
    "healthy store draws no warning: " + preview.warnings.join("; "));

  // Live state moves on: store emptied, quarantine changed/deleted.
  storage.setItem(KEY, emptyStoreRaw());
  const changedRaw = storage.getItem(KEY);
  storage.setItem(Q1, "different later bytes");
  storage.removeItem(KEY + ".corrupt.2");

  const r = S.restoreBackupToStorage(storage, file.content,
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  assert.equal(r.status, "restored", r.note);
  assert.equal(storage.getItem(KEY), originalRaw,
    "canonical envelope restores byte-exactly");
  const loaded = LE.createHarness({ serialized: storage.getItem(KEY) });
  assert.equal(loaded.listExperiments().length, 1);
  assert.equal(loaded.listExperiments()[0].registration.id, "exp-a23");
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

test("A23 round-trip incl absence: restore onto empty, rollback deletes created keys", () => {
  const file = S.exportBackupFile(A.collectStores(fakeStorage({
    [KEY]: validStoreRaw(), [Q1]: "{quarantined",
  })).stores, { now: NOW });
  const target = fakeStorage();
  const r = S.restoreBackupToStorage(target, file.content,
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  assert.equal(r.status, "restored", r.note);
  assert.ok(target.getItem(KEY) && target.getItem(Q1));
  const back = S.restoreBackupToStorage(target, r.rollbackFile.content,
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  assert.equal(back.status, "restored", back.note);
  assert.equal(target.getItem(KEY), null,
    "rollback removes the store the restore created");
  assert.equal(target.getItem(Q1), null,
    "rollback removes the quarantine slot the restore created");
});

test("A23 shape warnings: envelope refusal criteria mirrored, valid clean", () => {
  const inspect = (stores) => S.inspectBackupFile(
    S.exportBackupFile(stores, { now: NOW }).content,
    { allowedStoreNames: ALLOWED, now: NOW });
  const valid = JSON.parse(validStoreRaw());
  assert.deepEqual(inspect({ [KEY]: valid }).warnings, []);
  assert.deepEqual(inspect({ [KEY]: JSON.parse(emptyStoreRaw()) }).warnings,
    []);
  assert.ok(inspect({ [KEY]: [{ id: 1 }] }).warnings
    .some((w) => /expected a state object/.test(w)));
  assert.ok(inspect({ [KEY]: "just-a-string" }).warnings
    .some((w) => /expected a state object/.test(w)));
  const badEnvelopes = [
    { evil: 1 },
    Object.assign({}, valid, { kind: "apexvoidx-learning-experiment" }),
    Object.assign({}, valid, { version: "learning-experiment-v999" }),
    Object.assign({}, valid, { entries: {} }),
    Object.assign({}, valid, { integrityHash: "not-hex" }),
    Object.assign({}, valid, { integrityHash: "A".repeat(64) }),
    Object.assign({}, valid, { extraField: true }),
    { kind: valid.kind, version: valid.version, entries: [] },
    Object.assign({}, valid,
      { entries: Array.from({ length: 10001 }, () => ({})) }),
  ];
  for (const bad of badEnvelopes) {
    assert.ok(inspect({ [KEY]: bad }).warnings
      .some((w) => /does not look like a learning-experiment store/.test(w) &&
        /refuse whole on load/.test(w)),
      JSON.stringify(Object.keys(bad)));
    // The warning mirrors the loader: each is refused whole.
    assert.throws(
      () => LE.createHarness({ serialized: JSON.stringify(bad) }),
      /persisted store refused/);
  }
  // Structural only: a hex-but-wrong integrityHash draws no warning,
  // and the loader still refuses it — warning absence is not validity.
  const tampered = Object.assign({}, valid,
    { integrityHash: "0".repeat(64) });
  assert.deepEqual(inspect({ [KEY]: tampered }).warnings, []);
  assert.throws(
    () => LE.createHarness({ serialized: JSON.stringify(tampered) }),
    /integrity hash mismatch/);
  for (const v of [{ tampered: true }, 123, "raw-string"]) {
    const w = inspect({ [KEY + ".corrupt.3"]: v }).warnings;
    assert.ok(w.some((x) => /learning-experiment quarantine key/.test(x)),
      JSON.stringify(v));
    assert.ok(!w.some((x) => /implausible/.test(x)), JSON.stringify(v));
  }
});

test("A23 allowlist: legitimate quarantine accepted, never-created keys refused", () => {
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
  // Recorded absence of the store key deletes on restore (A15),
  // and only because the key is allowlisted.
  const storage = fakeStorage({ [KEY]: validStoreRaw() });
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

test("A23 corrupt main store round-trips raw; loader then refuses it whole", () => {
  const storage = fakeStorage({ [KEY]: "{broken main store" });
  const collected = A.collectStores(storage);
  assert.deepEqual(collected.stores[KEY],
    { __corruptRaw: "{broken main store" });
  const file = S.exportBackupFile(collected.stores, { now: NOW });
  const target = fakeStorage();
  const r = S.restoreBackupToStorage(target, file.content,
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  assert.equal(r.status, "restored", r.note);
  assert.equal(target.getItem(KEY), "{broken main store");
  // Preservation, not repair: the loader refuses whole and (unlike
  // CE/platform) creates no quarantine bytes of its own.
  assert.throws(
    () => LE.createHarness({ serialized: target.getItem(KEY) }),
    /persisted store refused/);
  assert.equal(target.getItem(KEY), "{broken main store");
  assert.equal(target.getItem(Q1), null);
});

test("A23 fail-closed: secrets in store/quarantine and read-error slot refuse backup", () => {
  const secretMain = fakeStorage({ [KEY]: JSON.stringify(
    Object.assign(JSON.parse(validStoreRaw()),
      { apiKey: "abc123def456" })) });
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
  const flaky = fakeStorage({ [KEY]: validStoreRaw() });
  const realGet = flaky.getItem;
  flaky.getItem = (k) => {
    if (k === KEY + ".corrupt.3") throw new Error("denied");
    return realGet(k);
  };
  const c = A.collectStores(flaky);
  assert.ok(c.present.includes(KEY + ".corrupt.3"));
  assert.ok(c.corrupt.some((x) =>
    x.includes(".corrupt.3") && /read error/.test(x)));
  assert.throws(() => S.exportBackupFile(c.stores, { now: NOW }),
    /read-error placeholder/);
});
