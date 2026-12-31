"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const site = path.join(root, "site");
function sourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\\.(?:js|mjs|cjs|html|css|json)$/.test(entry.name) ? [full] : [];
  });
}

test("Native Store canonical-key references are limited to its adapter and recovery validator", () => {
  const owners = sourceFiles(site).filter(file =>
    fs.readFileSync(file, "utf8").includes("apexvoidx.native-store.v1")
  ).map(file => path.relative(root, file).replace(/\\/g, "/")).sort();

  assert.deepEqual(owners, [
    "site/assets/native-store.js",
    "site/assets/recovery-package.js"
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

  assert.doesNotMatch(writerBoundary, /\\bstorage\\.(?:setItem|removeItem)\\s*\\(/,
    "the browser writer wrapper must delegate writes only to the private legacy implementation");
  assert.doesNotMatch(publicTail, /\\bstorage\\.(?:setItem|removeItem)\\s*\\(/,
    "the exported adapter selector must not introduce a second raw writer");
  assert.match(source.slice(legacyStart, writerStart), /storage\\.setItem\\(KEY/);
  assert.match(source, /if \\(root && root\\.document\\)\\s*throw new Error\\([\\s\\S]*?Direct Native Store adapter access is disabled in browsers/);
});

test("Native Store browser callers use the shared elected adapter and never mutate its key directly", () => {
  const ui = fs.readFileSync(path.join(site, "assets", "native-store-ui.js"), "utf8");
  const recovery = fs.readFileSync(path.join(site, "assets", "recovery-package.js"), "utf8");

  assert.match(ui, /createWriterAdapter\\(localStorage, election\\)/);
  assert.doesNotMatch(ui, /\\b(?:localStorage|storage)\\.(?:setItem|removeItem)\\s*\\(/);
  for (const method of ["append", "quarantineStored", "recover", "startEmpty"]) {
    assert.match(ui, new RegExp("await\\s+adapter\\." + method + "\\s*\\("),
      "Native Store UI must await adapter." + method + "()");
  }

  assert.match(recovery,
    /createWriterAdapter\\(root\\.localStorage, root\\.ApexVoidXWriterElectionInstance\\)/);
  assert.match(recovery, /return writerElection\\.withWriter\\(function \\(\\) \\{/);
  assert.match(recovery, /await nativeStoreAdapter\\.merge\\(records\\)/);
  assert.doesNotMatch(recovery,
    /(?:storage|root\\.localStorage)\\.(?:setItem|removeItem)\\s*\\(\\s*(?:nativeStoreAdapter\\.KEY|["']apexvoidx\\.native-store\\.v1)/,
    "Recovery Package must not write the Native Store canonical key outside its adapter");
});
