"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const ce = require("../site/assets/competitive-engine.js");
const am = require("../tools/anchor-manifest.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/ledger-anchoring-decision-pack.md"), "utf8");

const HEAD_A = ce.sha256Hex("head-a");
const HEAD_B = ce.sha256Hex("head-b");
const ENTRIES = [
  { ledgerId: "ledger-b", headHash: HEAD_B, recordCount: 8 },
  { ledgerId: "ledger-a", headHash: HEAD_A, recordCount: 46 },
];

test("B25 determinism: input order and repetition give identical bytes; known-answer hash pinned", () => {
  const m1 = am.buildManifest(ENTRIES);
  const m2 = am.buildManifest([...ENTRIES].reverse());
  const m3 = am.buildManifest(ENTRIES.map(e => ({ ...e })));
  assert.strictEqual(am.canonicalManifestBytes(m1),
    am.canonicalManifestBytes(m2));
  assert.strictEqual(am.canonicalManifestBytes(m1),
    am.canonicalManifestBytes(m3));
  assert.deepStrictEqual(m1.entries.map(e => e.ledgerId),
    ["ledger-a", "ledger-b"], "entries sorted by ledgerId");
  assert.strictEqual(m1.totalRecords, 54);
  assert.strictEqual(m1.previousManifestHash, null);
  assert.strictEqual(m1.manifestHash,
    "e2b5c81384a4bc497bc757fe08b25ff8a343ba05292cb9b645c9c9c920fda3dc",
    "known-answer: canonicalization or hashing drifted");
  assert.ok(am.canonicalManifestBytes(m1).endsWith("}\n"));
  assert.ok(!/lockedAt|createdAt|timestamp/i.test(
    am.canonicalManifestBytes(m1)),
    "no self-asserted timestamp in anchored bytes");
  const chained = am.buildManifest(ENTRIES,
    { previousManifestHash: m1.manifestHash });
  assert.notStrictEqual(chained.manifestHash, m1.manifestHash);
  assert.strictEqual(am.verifyManifest(chained, ENTRIES).ok, true);
});

test("B25 tamper detection: altered head/count/order/prev/total and stale or omitted ledgers refused", () => {
  const m = am.buildManifest(ENTRIES);
  assert.strictEqual(am.verifyManifest(m, ENTRIES).ok, true);
  const flip = h => (h[0] === "0" ? "1" : "0") + h.slice(1);
  const tampered = [
    { ...m, entries: [{ ...m.entries[0], headHash: flip(HEAD_A) },
      m.entries[1]] },
    { ...m, entries: [{ ...m.entries[0], recordCount: 47 },
      m.entries[1]] },
    { ...m, entries: [...m.entries].reverse() },
    { ...m, totalRecords: 55 },
    { ...m, previousManifestHash: HEAD_A },
    { ...m, manifestHash: flip(m.manifestHash) },
    { ...m, version: "apexvoidx-anchor-manifest-v2" },
  ];
  for (const t of tampered) {
    assert.strictEqual(am.verifyManifest(t).ok, false,
      JSON.stringify(t).slice(0, 80));
    assert.throws(() => am.canonicalManifestBytes(t), /invalid manifest/);
    assert.throws(() => am.digestLine(t), /invalid manifest/);
  }
  // Manifest intact but current heads moved on / a ledger omitted:
  assert.strictEqual(am.verifyManifest(m, [
    { ledgerId: "ledger-a", headHash: flip(HEAD_A), recordCount: 46 },
    { ledgerId: "ledger-b", headHash: HEAD_B, recordCount: 8 },
  ]).ok, false, "changed head detected against supplied heads");
  assert.strictEqual(am.verifyManifest(m, [ENTRIES[1]]).ok, false,
    "omitted ledger detected");
  assert.strictEqual(am.verifyManifest(m, [...ENTRIES,
    { ledgerId: "ledger-c", headHash: HEAD_A, recordCount: 1 }]).ok,
    false, "added ledger detected");
});

test("B25 no content leakage: record fields refused, manifest and digest carry hashes/counts only", () => {
  const sentinel = "SECRET-PROPOSITION-SENTINEL";
  for (const field of ["proposition", "evidence", "probability",
    "lockedAt", "subject", "hash", "prevHash"]) {
    assert.throws(() => am.buildManifest([
      { ledgerId: "ledger-a", headHash: HEAD_A, recordCount: 1,
        [field]: sentinel }]), /non-allowlisted/,
      field + " must be refused, not silently dropped");
  }
  assert.throws(() => am.buildManifest(ENTRIES,
    { label: sentinel }), /unknown option/);
  assert.throws(() => am.buildManifest(ENTRIES,
    { createdAt: "2026-12-27T00:00:00Z" }), /unknown option/,
    "self-asserted timestamps refused");
  const m = am.buildManifest(ENTRIES);
  const bytes = am.canonicalManifestBytes(m);
  assert.ok(!bytes.includes(sentinel));
  assert.deepStrictEqual(Object.keys(m).sort(),
    ["entries", "kind", "manifestHash", "previousManifestHash",
      "totalRecords", "version"]);
  for (const e of m.entries)
    assert.deepStrictEqual(Object.keys(e).sort(),
      ["headHash", "ledgerId", "recordCount"]);
  const line = am.digestLine(m);
  assert.strictEqual(line, "APEXVOIDX-ANCHOR v1 manifest=" +
    m.manifestHash + " ledgers=2 records=54 prev=none");
  assert.ok(!line.includes(HEAD_A) && !line.includes("ledger-a"),
    "digest line reveals neither head hashes nor ledger ids");
  const withExtra = { ...m, proposition: sentinel };
  assert.strictEqual(am.verifyManifest(withExtra).ok, false);
});

test("B25 validation: empty/duplicate/bad-hash/bad-count inputs refused", () => {
  assert.throws(() => am.buildManifest([]), /non-empty/);
  assert.throws(() => am.buildManifest("nope"), /non-empty/);
  assert.throws(() => am.buildManifest([ENTRIES[0], ENTRIES[0]]),
    /duplicate ledgerId/);
  assert.throws(() => am.buildManifest([
    { ledgerId: "x", headHash: "GENESIS", recordCount: 1 }]),
    /64 lowercase hex/);
  assert.throws(() => am.buildManifest([
    { ledgerId: "x", headHash: HEAD_A.toUpperCase(), recordCount: 1 }]),
    /64 lowercase hex/, "non-canonical uppercase hash refused");
  for (const n of [0, -1, 1.5, "54", null])
    assert.throws(() => am.buildManifest([
      { ledgerId: "x", headHash: HEAD_A, recordCount: n }]),
      /positive integer/);
  assert.throws(() => am.buildManifest([
    { ledgerId: "bad id!", headHash: HEAD_A, recordCount: 1 }]),
    /stable slug/);
  assert.throws(() => am.buildManifest(ENTRIES,
    { previousManifestHash: "abc" }), /previousManifestHash/);
});

test("B25 CLI: heads file in, canonical manifest out; raw-record file refused", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b25-"));
  try {
    const heads = path.join(dir, "heads.json");
    fs.writeFileSync(heads, JSON.stringify(ENTRIES));
    const out = execFileSync(process.execPath,
      [path.join(__dirname, "..", "tools/anchor-manifest.js"), heads],
      { encoding: "utf8" });
    assert.strictEqual(out,
      am.canonicalManifestBytes(am.buildManifest(ENTRIES)));
    const raw = path.join(dir, "raw.json");
    fs.writeFileSync(raw, JSON.stringify([
      { ledgerId: "ledger-a", headHash: HEAD_A, recordCount: 1,
        proposition: "SECRET-PROPOSITION-SENTINEL" }]));
    assert.throws(() => execFileSync(process.execPath,
      [path.join(__dirname, "..", "tools/anchor-manifest.js"), raw],
      { encoding: "utf8", stdio: "pipe" }), /refused|non-allowlisted/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("B25 decision pack: all four options, proves/does-not-prove, no anchoring performed, gates intact", () => {
  for (const s of ["Git commit of the hash manifest",
    "OpenTimestamps", "Public post of the digest",
    "Signed git tag", "No external anchoring has been",
    "BLOCKED (owner decision)", "58 eligible locked",
    "54 of them in", "resolved N=0", "cohort 45/60",
    "3.8/5", "No retroactive proof", "Existence, not truth",
    "Completeness is not automatic", "Owner decisions needed",
    "tools/anchor-manifest.js", "previousManifestHash"])
    assert.ok(doc.includes(s), "doc missing: " + s);
  assert.ok(!/anchored on|timestamped on|posted on/i.test(doc),
    "doc must not claim any anchor exists");
});
