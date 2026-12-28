"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const backing = new Map();
global.localStorage = {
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
  assert.match(source, /function saveVaultVerified\(entries\)/);
  assert.match(source, /Vault append was blocked/);
  assert.match(source, /Vault write read-back mismatch/);
  assert.doesNotMatch(source, /if\s*\(!Array\.isArray\(vault\)\)\s*vault\s*=\s*\[\]/);
});
