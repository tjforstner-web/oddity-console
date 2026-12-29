"use strict";
/* Milestone A24: three-role pipeline store
   (apexvoidx-three-role-pipeline-v1 + quarantine keys) in the
   stewardship backup inventory (atomic-store KNOWN_STORES /
   collectStores / backupAllowlist), the stewardship shape table,
   and restore round-trips, following the A11/A17/A23 pattern.
   Unlike A23, a quarantine producer exists: three-role-store.js
   (B12) quarantines corrupt/tampered pipeline bytes byte-for-byte
   under .corrupt .. .corrupt.100 and leaves the main key
   untouched; A24 makes backup/restore cover those bytes instead
   of silently dropping the sealed pipeline and its evidence.
   The shape warning is structural only (envelope fields/kind/
   version/actors/stages/artifact coupling/integrityHash form,
   mirroring parsePipeline's envelope refusal criteria); deep
   seal/hash/check validation and the same-model conditional cap
   stay the loader's job, recomputed on load, never lifted by a
   restore. File-content based like A11/A17/A23: collect ->
   export -> inspect -> owner-confirmed CAS restore -> re-collect
   / store load / rollback. No browser, no download, no live
   storage is claimed. Rating 3.8/5 unchanged. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const A = require("../site/assets/atomic-store.js");
const S = require("../site/assets/stewardship.js");
const TR = require("../site/assets/three-role.js");
const CE = require("../site/assets/competitive-engine.js");
const STORE = require("../site/assets/three-role-store.js");

const NOW = "2026-12-27T03:00:00.000Z";
const KEY = "apexvoidx-three-role-pipeline-v1";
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
function ev(passage, stance, root) {
  return { passage, source: root, url: "https://" + root + "/a",
    retrievedAt: "2026-12-27T00:00:00Z", locator: "p1", stance, root,
    passageHash: CE.sha256Hex(passage) };
}
function artifact() {
  return { claim: "The reservoir level rose in December 2026",
    counterSearch: "searched for falling-level reports",
    evidence: [
      ev("Gauge records show the reservoir level rose in December.",
        "supporting", "gauge.example"),
      ev("A regional report says levels fell at one inlet.",
        "contradicting", "news.example")] };
}
const actors = (fam) => ({
  discoverer: { id: "d1", modelFamily: fam || "fam-a" },
  investigator: { id: "i1", modelFamily: fam || "fam-b" },
  verifier: { id: "v1", modelFamily: fam || "fam-c" } });
const out = () => ({ verdict: "supported", confidence: 0.7,
  rationale: "r" });
function fullPipelineRaw(fam) {
  const p = TR.createPipeline(actors(fam));
  p.discover(artifact(), out());
  p.investigate(out());
  p.verify(out());
  return p.serialize();
}
function emptyPipelineRaw() { // actors only, no artifact/stages yet
  return TR.createPipeline(actors()).serialize();
}

test("A24 inventory: main + first quarantine in KNOWN_STORES, shape object", () => {
  assert.ok(A.KNOWN_STORES.includes(KEY));
  assert.ok(A.KNOWN_STORES.includes(Q1));
  assert.equal(new Set(A.KNOWN_STORES).size, A.KNOWN_STORES.length,
    "no duplicate inventory entries");
  assert.equal(A.KNOWN_STORES.length, 36); // Step 2 final fixes: + CLR sentinel + its .corrupt slot (34 after Step 2 ledger/pin .corrupt) (32 after Step 1 reconciled ACI .corrupt); A24 three-role before that
  assert.equal(A.THREE_ROLE_KEY, KEY);
  assert.equal(STORE.KEY, KEY,
    "inventory key matches the three-role store's own key");
  assert.equal(STORE.CORRUPT_KEY, Q1);
  assert.ok(S.EXPECTED_OBJECT_STORES.includes(KEY),
    "three-role pipeline store is a state object in the shape table");
  assert.ok(!S.EXPECTED_ARRAY_STORES.includes(KEY));
  // Stewardship UI already restores against backupAllowlist() and
  // collects via collectStores(), so no UI change is needed.
  const sui = fs.readFileSync(
    path.join(__dirname, "../site/assets/stewardship-ui.js"), "utf8");
  assert.match(sui, /backupAllowlist\(\)/);
  assert.match(sui, /collectStores\(/);
});

test("A24 quarantine key pattern: exactly .corrupt and .corrupt.2-.100", () => {
  const yes = [Q1, KEY + ".corrupt.2", KEY + ".corrupt.9",
    KEY + ".corrupt.10", KEY + ".corrupt.99", KEY + ".corrupt.100"];
  const no = [KEY, KEY + ".corrupt.0", KEY + ".corrupt.1",
    KEY + ".corrupt.101", KEY + ".corrupt.02", KEY + ".corrupt.2x",
    KEY + ".corrupt2", KEY + ".lease",
    "apexvoidx-three-role-pipeline-v2.corrupt", "", null, 42];
  for (const k of yes) {
    assert.equal(A.isThreeRoleQuarantineKey(k), true, k);
    assert.equal(S.isThreeRoleQuarantineKey(k), true,
      "stewardship agrees: " + k);
    assert.equal(A.isQuarantineKey(k), true, k);
    assert.equal(S.isQuarantineKey(k), true, k);
    assert.equal(A.isKnownStoreName(k), true, k);
    assert.ok(ALLOWED.includes(k), k);
  }
  for (const k of no) {
    assert.equal(A.isThreeRoleQuarantineKey(k), false, String(k));
    assert.equal(S.isThreeRoleQuarantineKey(k), false,
      "stewardship agrees: " + k);
  }
  assert.ok(ALLOWED.includes(KEY));
  for (const k of [KEY + ".corrupt.1", KEY + ".corrupt.101"])
    assert.ok(!ALLOWED.includes(k), k + " never created, stays refused");
  assert.equal(A.threeRoleQuarantineKeys().length, 100);
  assert.equal(A.threeRoleQuarantineKeys()[0], Q1);
  assert.equal(A.threeRoleQuarantineKeys()[99], KEY + ".corrupt.100");
  assert.equal(new Set(ALLOWED).size, ALLOWED.length);
  assert.equal(ALLOWED.length, A.KNOWN_STORES.length + 1188); // Step 2: +99 CLR sentinel .corrupt.2-.100 slots over Step 2 +1089
});

test("A24 collect: numbered quarantine discovered gap-tolerantly, bytes preserved", () => {
  const parseable = '{\n  "kind": "tampered", "stages": {} }';
  const storage = fakeStorage({
    [KEY]: fullPipelineRaw(),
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

test("A24 producer: B12 quarantine slots are collected byte-for-byte", () => {
  const storage = fakeStorage({ [KEY]: "{first corrupt bytes" });
  assert.throws(() => STORE.loadPipeline(storage),
    (e) => e.code === "THREE_ROLE_STORE_CORRUPT" &&
      e.quarantineKey === Q1);
  storage.setItem(KEY, "{second corrupt bytes");
  assert.throws(() => STORE.loadPipeline(storage),
    (e) => e.code === "THREE_ROLE_STORE_CORRUPT" &&
      e.quarantineKey === KEY + ".corrupt.2");
  const c = A.collectStores(storage);
  assert.deepEqual(c.discoveredQuarantineKeys, [KEY + ".corrupt.2"]);
  assert.deepEqual(c.stores[Q1], { __corruptRaw: "{first corrupt bytes" });
  assert.deepEqual(c.stores[KEY + ".corrupt.2"],
    { __corruptRaw: "{second corrupt bytes" });
  assert.equal(storage.getItem(KEY), "{second corrupt bytes",
    "main key untouched by quarantine");
});

test("A24 round-trip: store + quarantine survive export, change, CAS restore, rollback", () => {
  const storage = fakeStorage();
  // Same-family pipeline: restore must not lift the conditional cap.
  const saved = STORE.savePipeline(storage,
    TR.restorePipeline(fullPipelineRaw("one-family")));
  const originalRaw = storage.getItem(KEY);
  assert.equal(saved.serialized, originalRaw);
  const q2Bytes = '{\n  "kind": "tampered", "stages": {} }';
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
    w.includes(Q1) && /three-role quarantine evidence/.test(w)));
  assert.ok(preview.warnings.some((w) =>
    w.includes(KEY + ".corrupt.2") &&
    /three-role quarantine evidence/.test(w)));
  assert.ok(!preview.warnings.some((w) =>
    w.startsWith("store " + KEY + " ")),
    "healthy store draws no warning: " + preview.warnings.join("; "));

  // Live state moves on: pipeline emptied, quarantine changed/deleted.
  storage.setItem(KEY, emptyPipelineRaw());
  const changedRaw = storage.getItem(KEY);
  storage.setItem(Q1, "different later bytes");
  storage.removeItem(KEY + ".corrupt.2");

  const r = S.restoreBackupToStorage(storage, file.content,
    { ownerApproved: true, allowedStoreNames: ALLOWED, now: NOW });
  assert.equal(r.status, "restored", r.note);
  assert.equal(storage.getItem(KEY), originalRaw,
    "canonical envelope restores byte-exactly");
  const loaded = STORE.loadPipeline(storage);
  assert.equal(loaded.status, "loaded");
  assert.equal(loaded.sealedStages, 3);
  const reveal = loaded.pipeline.reveal();
  assert.equal(reveal.conditional, true,
    "same-model cap recomputed after restore, never lifted");
  assert.equal(reveal.independent, false);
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

test("A24 round-trip incl absence: restore onto empty, rollback deletes created keys", () => {
  const file = S.exportBackupFile(A.collectStores(fakeStorage({
    [KEY]: fullPipelineRaw(), [Q1]: "{quarantined",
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

test("A24 shape warnings: envelope refusal criteria mirrored, valid clean", () => {
  const inspect = (stores) => S.inspectBackupFile(
    S.exportBackupFile(stores, { now: NOW }).content,
    { allowedStoreNames: ALLOWED, now: NOW });
  const valid = JSON.parse(fullPipelineRaw());
  assert.deepEqual(inspect({ [KEY]: valid }).warnings, []);
  assert.deepEqual(inspect({ [KEY]: JSON.parse(emptyPipelineRaw()) })
    .warnings, []);
  assert.ok(inspect({ [KEY]: [{ id: 1 }] }).warnings
    .some((w) => /expected a state object/.test(w)));
  assert.ok(inspect({ [KEY]: "just-a-string" }).warnings
    .some((w) => /expected a state object/.test(w)));
  const noStages = Object.assign({}, valid);
  delete noStages.stages;
  const badEnvelopes = [
    { evil: 1 },
    Object.assign({}, valid, { kind: "apexvoidx-three-role" }),
    Object.assign({}, valid, { version: "three-role-v999" }),
    Object.assign({}, valid, { integrityHash: "not-hex" }),
    Object.assign({}, valid, { integrityHash: "A".repeat(64) }),
    Object.assign({}, valid, { extraField: true }),
    Object.assign({}, valid, { actors: [] }),
    Object.assign({}, valid, { stages: [] }),
    Object.assign({}, valid, { stages: { bogus: {} } }),
    Object.assign({}, valid, { artifact: null }),
    Object.assign({}, valid, { checks: null }),
    Object.assign({}, valid, { artifactHash: "not-hex" }),
    noStages,
  ];
  for (const bad of badEnvelopes) {
    assert.ok(inspect({ [KEY]: bad }).warnings
      .some((w) => /does not look like a three-role pipeline store/
        .test(w) && /quarantine and refuse whole on load/.test(w)),
      JSON.stringify(Object.keys(bad)));
    // The warning mirrors the loader: each is refused whole.
    assert.throws(() => TR.restorePipeline(JSON.stringify(bad)),
      /persisted pipeline refused/);
  }
  // Structural only: a hex-but-wrong integrityHash draws no warning,
  // and the loader still refuses it — warning absence is not validity.
  const tampered = Object.assign({}, valid,
    { integrityHash: "0".repeat(64) });
  assert.deepEqual(inspect({ [KEY]: tampered }).warnings, []);
  assert.throws(() => TR.restorePipeline(JSON.stringify(tampered)),
    /integrity hash mismatch/);
  // Deep tamper with a re-signed outer hash also draws no warning;
  // the stage seal still refuses it on load.
  const resealed = JSON.parse(fullPipelineRaw());
  resealed.stages.verifier.verdict = "contradicted";
  delete resealed.integrityHash;
  resealed.integrityHash = CE.sha256Hex(
    TR.VERSION + ":pipeline:" + TR.canonical(resealed));
  assert.deepEqual(inspect({ [KEY]: resealed }).warnings, []);
  assert.throws(() => TR.restorePipeline(TR.canonical(resealed)),
    /seal broken/);
  for (const v of [{ tampered: true }, 123, "raw-string"]) {
    const w = inspect({ [KEY + ".corrupt.3"]: v }).warnings;
    assert.ok(w.some((x) => /three-role quarantine key/.test(x)),
      JSON.stringify(v));
    assert.ok(!w.some((x) => /implausible/.test(x)), JSON.stringify(v));
  }
});

test("A24 allowlist: legitimate quarantine accepted, never-created keys refused", () => {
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
  const storage = fakeStorage({ [KEY]: fullPipelineRaw() });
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

test("A24 corrupt main store round-trips raw; loader then quarantines it whole", () => {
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
  // Preservation, not repair: the B12 loader refuses whole, leaves
  // the main key untouched, and quarantines the exact bytes.
  assert.throws(() => STORE.loadPipeline(target),
    (e) => e.code === "THREE_ROLE_STORE_CORRUPT" &&
      e.quarantineKey === Q1);
  assert.equal(target.getItem(KEY), "{broken main store");
  assert.equal(target.getItem(Q1), "{broken main store");
});

test("A24 fail-closed: secrets in store/quarantine and read-error slot refuse backup", () => {
  const secretMain = fakeStorage({ [KEY]: JSON.stringify(
    Object.assign(JSON.parse(fullPipelineRaw()),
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
  const flaky = fakeStorage({ [KEY]: fullPipelineRaw() });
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
