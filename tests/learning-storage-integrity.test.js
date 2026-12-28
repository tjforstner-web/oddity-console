"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const backing = new Map();
global.localStorage = {
  get length() { return backing.size; },
  key(index) { return Array.from(backing.keys())[index] || null; },
  get length() { return backing.size; },
  key(index) { return Array.from(backing.keys())[index] || null; },
  getItem(key) { return backing.has(key) ? backing.get(key) : null; },
  setItem(key, value) { backing.set(key, String(value)); },
  removeItem(key) { backing.delete(key); }
};
const learning = require("../site/assets/learning.js");

function quarantineKeys(key) {
  return Array.from(backing.keys()).filter((candidate) =>
    candidate.startsWith(key + ".quarantine."));
}

test("legacy Vault corruption is not treated as an empty vault", () => {
  const key = "oddity-intelligence-vault-v1";
  const raw = "{not-json";
  backing.set(key, raw);
  assert.throws(() => learning.vault(), /corrupt/i);
  assert.equal(backing.get(key), raw, "original bytes must remain untouched");
  const archives = quarantineKeys(key);
  assert.equal(archives.length, 1);
  assert.equal(backing.get(archives[0]), raw);
});

test("legacy Vault non-array state is quarantined instead of replaced", () => {
  const key = "oddity-intelligence-vault-v1";
  const raw = JSON.stringify({ records: [] });
  backing.set(key, raw);
  assert.throws(() => learning.vault(), /corrupt/i);
  assert.equal(backing.get(key), raw);
  assert.ok(quarantineKeys(key).some((archive) => backing.get(archive) === raw));
  const exported = learning.exportVerified();
  assert.equal(exported.verified, false);
  assert.equal(exported.count, null,
    "corrupt data must not be represented as an empty zero-record vault");
  assert.match(exported.reason, /corrupt/i);
});

test("legacy learning-state corruption blocks reads that could lead to writes", () => {
  const key = "oddity-learning-v1";
  const raw = "{damaged-learning-state";
  backing.set(key, raw);
  assert.throws(() => learning.adjustmentFor([]), /corrupt/i);
  assert.equal(backing.get(key), raw);
  assert.ok(quarantineKeys(key).some((archive) => backing.get(archive) === raw));
});

test("Scanner vault append path blocks malformed state and verifies successful writes", () => {
  const source = fs.readFileSync(path.join(__dirname, "../site/assets/console.js"), "utf8");
  assert.match(source, /function readVaultForAppend\(\)/);
  assert.match(source, /historyCorrupt/);
  assert.match(source, /concurrent write conflict/);
  assert.match(source, /historyBaseRaw/);
  assert.match(source, /function saveVaultVerified\(entries, expectedRaw\)/);
  assert.match(source, /Vault append was blocked/);
  assert.match(source, /Vault write read-back mismatch/);
  assert.doesNotMatch(source, /if\s*\(!Array\.isArray\(vault\)\)\s*vault\s*=\s*\[\]/);
});

test("unified backup inventories and restores quarantine archives byte-for-byte", () => {
  backing.clear();
  const archives = [
    ["oddity-intelligence-vault-v1.quarantine.20261228120000", "{vault bytes}"],
    ["apexvoidx.aci.v1.corrupt-backup", "{aci bytes}"],
    ["oddity-console-scanner-history-v1.corrupt-backup.20261228120000", "{history bytes}"],
    ["apexvoidx.native-store.v1.corrupt", "{native marker bytes}"],
    ["apexvoidx-learning-kernel-v2-quarantine", "{kernel bytes}"],
    ["apexvoidx-learning-governance-v1-quarantine", "{governance bytes}"],
    ["apexvoidx-clr-ledger-v1-quarantine", "{clr bytes}"],
    ["apexvoidx-experience-bridge-v1-quarantine", "{queue bytes}"]
  ];
  archives.forEach(([key, raw]) => backing.set(key, raw));

  const exported = learning.exportState();
  assert.equal(exported.preservation.inventoryComplete, true);
  assert.deepEqual(
    exported.preservation.archives.map((item) => item.key).sort(),
    archives.map(([key]) => key).sort()
  );

  archives.forEach(([key]) => backing.delete(key));
  const imported = learning.importState(exported);
  assert.equal(imported.importedPreservationArchives, archives.length);
  assert.equal(imported.preservationInventoryComplete, true);
  archives.forEach(([key, raw]) => assert.equal(backing.get(key), raw));
});

test("legacy learning state refuses an explicitly newer schema", () => {
  const key = "oddity-learning-v1";
  const raw = JSON.stringify({ schemaVersion: 2, weights: {}, resolved: 0, brierSum: 0, events: 0 });
  backing.set(key, raw);
  assert.throws(() => learning.adjustmentFor([]), /unsupported learning-state schema/i);
  assert.equal(backing.get(key), raw);
  assert.ok(quarantineKeys(key).some(archive => backing.get(archive) === raw));
});

test("literal JSON null is corrupt, not an absent Vault or learning store", () => {
  backing.clear();
  const vaultKey = "oddity-intelligence-vault-v1";
  backing.set(vaultKey, "null");
  assert.throws(() => learning.vault(), /literal JSON null/i);
  assert.equal(backing.get(vaultKey), "null");
  assert.ok(quarantineKeys(vaultKey).some(key => backing.get(key) === "null"));

  backing.clear();
  const learningKey = "oddity-learning-v1";
  backing.set(learningKey, "null");
  assert.throws(() => learning.adjustmentFor([]), /literal JSON null/i);
  assert.equal(backing.get(learningKey), "null");
  assert.ok(quarantineKeys(learningKey).some(key => backing.get(key) === "null"));
});
