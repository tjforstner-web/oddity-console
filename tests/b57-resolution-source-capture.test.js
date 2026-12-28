"use strict";
/* B57 synthetic fixtures only: no real ledger, cohort or queue
 * content is read here. Hand-verified fixture values (worked
 * with node:crypto, independent of the tool's
 * competitive-engine hash, before assertion):
 *   canonical: https://www.example.test:443/data/
 *     ?utm_source=x&b=2&a=1#table-1
 *     -> https://example.test/data?a=1&b=2, hash12 185aa8fafa25
 *   passage SHA-256 pinned in PASSAGE_SHA256 below.
 *   partition: due 5 = 3 binary + 2 void/tie + 0 missing;
 *     submitted 5 = 5 + 0; gate N = 3. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const cap = require("../tools/resolution-source-capture-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/resolution-source-capture-b57.md"), "utf8");
const sha256 = s => crypto.createHash("sha256").update(s)
  .digest("hex");
const PASSAGE_SHA256 = [
  "b38d1358b7b13288f2aacad6d8c3131b0ef9b1e00c0bdc7bd2fef3296db36b65",
  "836ec1155949b1185b3c69495e31ad4a559375958b92f4ef5facb1d7a0fcb5f3",
  "e547fc2971ae6b24d6ca4a36ebbaf0f525365f4bb85f3d03eec5de4c44a08a77",
  "25393bf4196148b6c4500f109bfcd1955024dce25e057bee328ae90e98f65d42",
  "c019699dfb13ce31b8b3ae77d1fd7c4aa7f1d8efe1138f19bbac3bc2b84b02fc",
];

test("B57 main batch: partition exact, void/tie never gate N", () => {
  const f = cap.syntheticFixture();
  const out = cap.validateCaptureBatch(f.recs, cap.allPackets(f),
    { asOf: cap.AS_OF });
  assert.strictEqual(out.ok, true, JSON.stringify(out.results));
  assert.strictEqual(out.complete, true);
  assert.strictEqual(out.gateClaimBlocked, false);
  const c = out.counts;
  assert.strictEqual(c.due, 5);
  assert.strictEqual(c.acceptedBinary + c.acceptedVoidTie +
    c.missingDue, 5, "5 = 3 + 2 + 0");
  assert.strictEqual(c.acceptedBinary, 3);
  assert.strictEqual(c.acceptedVoidTie, 2, "1 void + 1 tie");
  assert.strictEqual(c.gateN, 3);
  assert.strictEqual(c.submitted, c.accepted + c.refused);
  assert.strictEqual(cap.assertCapturePartition(c), true);
  assert.throws(() => cap.assertCapturePartition(
    Object.assign({}, c, { gateN: 5 })), /inflate gate N/,
    "counting void/tie as gate N refused by arithmetic");
  assert.throws(() => cap.assertCapturePartition(
    Object.assign({}, c, { missingDue: 1 })),
    /does not reconcile/);
  const kinds = out.results.map(r => r.outcomeKind);
  assert.deepStrictEqual(kinds,
    ["binary", "binary", "binary", "void", "tie"]);
  assert.deepStrictEqual(
    out.results.map(r => r.countsTowardGateN),
    [true, true, true, false, false]);
});

test("B57 hand-verified hashes: passage, canonical URL, id", () => {
  const f = cap.syntheticFixture();
  const packets = cap.allPackets(f);
  packets.forEach((p, i) => {
    /* Independent recomputation with node:crypto. */
    assert.strictEqual(sha256(p.sourceCapture.passage),
      PASSAGE_SHA256[i], "passage " + i + " sha256 pinned");
    assert.strictEqual(p.sourceCapture.passageSha256,
      PASSAGE_SHA256[i]);
  });
  assert.strictEqual(
    sha256("https://example.test/data?a=1&b=2").slice(0, 12),
    "185aa8fafa25");
  assert.strictEqual(sha256("b57-doc-1").slice(0, 12),
    "5d26c3d308ce");
  const out = cap.simulate();
  assert.strictEqual(
    out.mainWalk.acceptedHashes[0].canonicalUrlHash,
    "185aa8fafa25");
  assert.strictEqual(out.mainWalk.acceptedHashes[0].idHash,
    "5d26c3d308ce");
  assert.deepStrictEqual(
    out.mainWalk.acceptedHashes.map(h => h.passageSha256),
    PASSAGE_SHA256);
});

test("B57 URL canonicalization: equivalence classes, refusals", () => {
  const canon = cap.canonicalizeSourceUrl;
  const expected = "https://example.test/data?a=1&b=2";
  assert.strictEqual(canon(
    "https://www.example.test:443/data/?utm_source=x&b=2&a=1#table-1"
  ).canonicalUrl, expected);
  assert.strictEqual(canon(
    "https://EXAMPLE.test/data/?b=2&a=1&utm_medium=z"
  ).canonicalUrl, expected, "host case/tracking/query order");
  assert.strictEqual(canon(expected).canonicalUrl, expected,
    "already-canonical URL is a fixed point");
  assert.strictEqual(canon(
    "https://example.test/data/release-2?token=abc").code,
    "source-url-sensitive-parameters");
  assert.strictEqual(canon(
    "https://user:pass@example.test/data/release-2").code,
    "source-url-sensitive-parameters",
    "credentials refused, not stripped into a clean form");
  assert.strictEqual(canon(
    "http://example.test/data/release-2").code,
    "source-url-not-https");
  assert.strictEqual(canon("not a url").code,
    "source-url-malformed");
  assert.strictEqual(canon("https://example.test/a b").code,
    "source-url-malformed");
});

test("B57 timing refusals: early, backdated, future, naive", () => {
  const f = cap.syntheticFixture();
  const one = (over, opts) => cap.validateCapturePacket(
    f.recs[0], cap.completePacket(f.recs[0], f.specs[0], over),
    Object.assign({ asOf: cap.AS_OF }, opts || {}));
  /* Retrieved 1h before the 2027-01-06T12:00 deadline, resolved
   * after it: backdated capture refused. */
  let v = one({ sourceRetrievedAt: "2027-01-06T11:00:00Z",
    sourceCapture: { retrievedAt: "2027-01-06T11:00:00Z" } });
  assert.strictEqual(v.accepted, false);
  assert.ok(v.errors.includes("retrieved-before-deadline"));
  /* Exactly at the deadline is at/after: accepted. */
  v = one({ resolvedAt: "2027-01-06T12:30:00Z",
    sourceRetrievedAt: "2027-01-06T12:00:00Z",
    sourceCapture: { retrievedAt: "2027-01-06T12:00:00Z" } },
    { asOf: "2027-01-06T13:00:00Z" });
  assert.strictEqual(v.accepted, true, JSON.stringify(v.errors));
  v = one({ resolvedAt: "2027-02-01T08:00:00Z" });
  assert.ok(v.errors.includes(
    "resolved-before-retrieved-backdated"));
  v = one({}, { asOf: "2027-02-01T08:45:00Z" });
  assert.ok(v.errors.includes("resolved-after-asof-future-dated"));
  v = one({ sourceRetrievedAt: "2027-02-01 08:30:00",
    sourceCapture: { retrievedAt: "2027-02-01 08:30:00" } });
  assert.ok(v.errors.includes("retrieved-at-not-full-iso"),
    "naive timestamp refused");
  v = one({ sourceCapture: {
    retrievedAt: "2027-02-01T08:15:00Z" } });
  assert.ok(v.errors.includes("retrieved-at-binding-mismatch"));
});

test("B57 passage/locator refusals: hash, padding, missing", () => {
  const f = cap.syntheticFixture();
  const one = over => cap.validateCapturePacket(
    f.recs[0], cap.completePacket(f.recs[0], f.specs[0], over),
    { asOf: cap.AS_OF });
  let v = one({ sourceCapture: {
    passageSha256: "0".repeat(64) } });
  assert.ok(v.errors.includes("passage-hash-mismatch"));
  v = one({ sourceCapture: { passageSha256: "XYZ" } });
  assert.ok(v.errors.includes("passage-sha256-malformed"));
  const p = cap.completePacket(f.recs[0], f.specs[0]);
  p.sourceCapture.passage = " " + p.sourceCapture.passage;
  v = cap.validateCapturePacket(f.recs[0], p, { asOf: cap.AS_OF });
  assert.ok(v.errors.includes("passage-padded"));
  const q = cap.completePacket(f.recs[0], f.specs[0]);
  delete q.sourceCapture.passageLocator;
  v = cap.validateCapturePacket(f.recs[0], q, { asOf: cap.AS_OF });
  assert.ok(v.errors.includes("capture-missing-passageLocator"));
  v = one({ sourceCapture: { passageLocator: "x" },
    sourceLocator: "https://example.test/data?a=1&b=2 x" });
  assert.ok(v.errors.includes("passage-locator-missing"),
    "non-substantive locator refused");
  const r = cap.completePacket(f.recs[0], f.specs[0]);
  delete r.sourceCapture;
  v = cap.validateCapturePacket(f.recs[0], r, { asOf: cap.AS_OF });
  assert.ok(v.errors.includes("source-capture-missing"));
});

test("B57 checker/locker separation only where required", () => {
  const f = cap.syntheticFixture();
  const pkt = (i, over, opts) => cap.validateCapturePacket(
    f.recs[i], cap.completePacket(f.recs[i], f.specs[i], over),
    Object.assign({ asOf: cap.AS_OF }, opts || {}));
  /* Required (record 0): locker checking own record refused,
   * including trivial respelling. */
  let v = pkt(0, { checkedBy: " Locker-Synthetic ",
    sourceCapture: { checkerId: "locker-synthetic" } });
  assert.ok(v.errors.includes("checker-equals-locker"));
  /* Not required (record 2): same identity accepted... */
  v = pkt(2);
  assert.strictEqual(v.accepted, true, JSON.stringify(v.errors));
  assert.strictEqual(v.checkerHash, v.lockerHash);
  /* ...but caller-required separation refuses the same packet. */
  v = pkt(2, {}, { requireCheckerDistinctFromLocker: true });
  assert.ok(v.errors.includes("checker-equals-locker"));
  /* Identity binding mismatches refused either way. */
  v = pkt(0, { sourceCapture: { checkerId: "other-synthetic" } });
  assert.ok(v.errors.includes("checker-identity-binding-mismatch"));
  v = pkt(0, { sourceCapture: { lockerId: "other-synthetic" } });
  assert.ok(v.errors.includes("locker-identity-binding-mismatch"));
  /* Required separation with no named locker is unprovable. */
  const unnamed = Object.assign({}, f.recs[0],
    { lockedBy: undefined });
  v = cap.validateCapturePacket(unnamed,
    cap.completePacket(f.recs[0], f.specs[0]),
    { asOf: cap.AS_OF });
  assert.ok(v.errors.includes("locker-identity-unprovable"));
});

test("B57 citation, substitution, binding and shape refusals", () => {
  const f = cap.syntheticFixture();
  const one = (i, over) => cap.validateCapturePacket(
    f.recs[i], cap.completePacket(f.recs[i], f.specs[i], over),
    { asOf: cap.AS_OF });
  assert.ok(one(0, { checkSource: "Secondary summary of dataset" })
    .errors.includes("check-source-substitution"));
  assert.ok(one(0, { sourceLocator:
    "https://example.test/elsewhere table 9" })
    .errors.includes("source-locator-binding-mismatch"));
  assert.ok(one(0, { sourceCapture: { outcome: 0 } })
    .errors.includes("capture-outcome-binding-mismatch"));
  assert.ok(one(0, { recordHash: "0".repeat(64) })
    .errors.includes("record-hash-binding-mismatch"));
  assert.ok(one(0, { resolutionRuleCitation: "Looks high enough" })
    .errors.includes("binary-citation-mismatch"));
  const voidPkt = cap.completePacket(f.recs[3], f.specs[3]);
  delete voidPkt.ruleCitation;
  assert.ok(cap.validateCapturePacket(f.recs[3], voidPkt,
    { asOf: cap.AS_OF }).errors.includes("void-citation-mismatch"));
  const tiePkt = cap.completePacket(f.recs[4], f.specs[4]);
  delete tiePkt.ruleConditionEvidence;
  assert.ok(cap.validateCapturePacket(f.recs[4], tiePkt,
    { asOf: cap.AS_OF }).errors
    .includes("tie-condition-evidence-missing"));
  assert.ok(one(0, { excluded: true })
    .errors.includes("excluded-not-a-check-outcome"));
  assert.ok(one(0, { favourableNote: "trust me" })
    .errors.includes("unknown-packet-field"));
  assert.ok(one(0, { sourceCapture: { extra: 1 } })
    .errors.includes("unknown-capture-field"));
  assert.ok(one(0, { outcome: 2,
    sourceCapture: { outcome: 2 } })
    .errors.includes("outcome-invalid"));
});

test("B57 batch: duplicate exactly once, selective, orphan", () => {
  const f = cap.syntheticFixture();
  const dup = cap.completePacket(f.recs[0], f.specs[0],
    { outcome: 0, sourceCapture: { outcome: 0 } });
  let out = cap.validateCaptureBatch(f.recs,
    cap.allPackets(f).concat([dup]), { asOf: cap.AS_OF });
  assert.strictEqual(out.counts.submitted, 6);
  assert.strictEqual(out.counts.accepted, 5);
  assert.strictEqual(out.counts.refused, 1);
  assert.strictEqual(out.counts.gateN, 3,
    "duplicate never double-counts or replaces");
  assert.ok(out.results[5].errors
    .includes("duplicate-packet-refused"));
  out = cap.validateCaptureBatch(f.recs,
    [cap.completePacket(f.recs[0], f.specs[0])],
    { asOf: cap.AS_OF });
  assert.strictEqual(out.complete, false, "selective exclusion");
  assert.strictEqual(out.gateClaimBlocked, true);
  assert.strictEqual(out.selectiveExclusion, true);
  assert.strictEqual(out.counts.missingDue, 4);
  assert.strictEqual(out.missingDueIdHashes.length, 4);
  assert.ok(out.missingDueIdHashes.every(
    h => /^[0-9a-f]{12}$/.test(h)));
  const orphan = cap.completePacket(f.recs[0], f.specs[0],
    { predictionId: "b57-unknown",
      sourceCapture: { predictionId: "b57-unknown" } });
  out = cap.validateCaptureBatch(f.recs, [orphan],
    { asOf: cap.AS_OF });
  assert.strictEqual(out.counts.accepted, 0);
  assert.strictEqual(out.counts.gateN, 0);
  assert.strictEqual(out.counts.missingDue, 5);
  assert.ok(out.results[0].errors
    .includes("unknown-id-orphan-refused"));
  /* Corrected packet after a refused attempt is accepted and
   * the refused attempt is counted, not hidden. */
  const bad = cap.completePacket(f.recs[0], f.specs[0],
    { sourceCapture: { passageSha256: "0".repeat(64) } });
  const v = cap.validateCapturePacket(f.recs[0],
    cap.completePacket(f.recs[0], f.specs[0]),
    { asOf: cap.AS_OF, existingPackets: [bad] });
  assert.strictEqual(v.accepted, true);
  assert.strictEqual(v.priorRefusedAttempts, 1);
});

test("B57 honesty pins: synthetic only, counts/hashes output", () => {
  const out = cap.simulate();
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  assert.strictEqual(out.summary.allPassed, true,
    JSON.stringify(out.scenarios.filter(s => !s.pass)));
  assert.strictEqual(out.summary.total, 29);
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.verified, false);
  assert.strictEqual(out.resolvedReal, false);
  assert.strictEqual(out.gatePass, false);
  assert.strictEqual(out.ratingChange, false);
  assert.strictEqual(out.realState.resolvedN, 0);
  assert.strictEqual(out.realState.cohort, "51/60");
  assert.strictEqual(out.realState.queuePending, 60);
  assert.strictEqual(out.realState.gateB, "FAIL/BLOCKED");
  assert.strictEqual(out.realState.rating, "3.8/5 frozen");
  const serialized = JSON.stringify(out);
  ["b57-doc-1", "example.test", "measured value 12",
    "locker-synthetic", "checker-synthetic", "exceeds 10",
    "Official dataset first release", "table 1 row 2"]
    .forEach(s => assert.ok(!serialized.includes(s),
      "no echo of: " + s));
  assert.deepStrictEqual(cap.simulate(), out, "deterministic");
  /* Inputs are never mutated. */
  const f = cap.syntheticFixture();
  const packets = cap.allPackets(f);
  const snapshot = JSON.stringify(packets);
  cap.validateCaptureBatch(f.recs, packets, { asOf: cap.AS_OF });
  assert.strictEqual(JSON.stringify(packets), snapshot);
});

test("B57 CLI simulate exit codes honest, no write mode", () => {
  const tool = path.join(__dirname, "..", "tools",
    "resolution-source-capture-dry-run.js");
  let run = spawnSync(process.execPath, [tool, "simulate"],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 0, run.stderr);
  const out = JSON.parse(run.stdout);
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  assert.strictEqual(out.summary.total, 29);
  assert.ok(!run.stdout.includes("example.test"));
  run = spawnSync(process.execPath, [tool], { encoding: "utf8" });
  assert.strictEqual(run.status, 2, "usage refused");
  run = spawnSync(process.execPath, [tool, "simulate", "extra"],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 2);
  const src = fs.readFileSync(tool, "utf8");
  assert.ok(!/writeFileSync|createWriteStream/.test(src),
    "CLI has no write mode");
  assert.ok(!/oddity-intelligence/.test(src),
    "real ledgers are not read or referenced by the tool");
});

test("B57 doc pins binding, refusals and frozen state", () => {
  assert.match(doc, /Nothing is resolved by this milestone/);
  assert.match(doc, /completeness is not truth/i);
  assert.match(doc, /at\/after the locked deadline/);
  assert.match(doc, /checker ≠ locker/);
  assert.match(doc, /185aa8fafa25/);
  assert.match(doc,
    /b38d1358b7b13288f2aacad6d8c3131b0ef9b1e00c0bdc7bd2fef3296db36b65/);
  assert.match(doc, /due 5 = 3 binary \+ 2 void\/tie/);
  assert.match(doc, /gate N = 3/);
  assert.match(doc, /selective\s+exclusion/i);
  assert.match(doc, /exactly\s+once/);
  assert.match(doc, /workspace-only \(never\s+committed\)/i);
  assert.match(doc, /counts and\s+hashes only/);
  assert.match(doc, /resolved N=0/);
  assert.match(doc, /Gate B FAIL\/BLOCKED/);
  assert.match(doc, /3\.8\/5\*\* frozen/);
  assert.match(doc, /same-model work is not\s+independent verification/i);
});
