"use strict";
/* B58 synthetic fixtures only: no real ledger, cohort or queue
 * content is read here, and nobody is contacted. Hand-verified
 * fixture values (worked with sha256sum / calendar arithmetic,
 * independent of the tool, before assertion):
 *   attestation canonical JSON for record 1 hashes to
 *     13bcce0645861be3eadf65313e4be7ef5a7d63920ee37b4dcf2b423b6f39c079
 *     (literal canonical string pinned below);
 *   checker identity hash12 4e1fb25307fd;
 *   attested 2027-01-05T12:00Z is exactly 1 day before the
 *     2027-01-06T12:00Z deadline; validUntil 2027-02-15T09:00Z
 *     is 40.875 days after attestedAt and 14 days after the
 *     2027-02-01T09:00Z resolution;
 *   partition: due 5 = 3 binary + 1 void + 1 tie + 0 missing;
 *     submitted 5 = 5 + 0; gate N = 3; prohibited identities
 *     6 = locker + grader + author + owner + 2 labellers. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const ind = require(
  "../tools/resolution-checker-independence-dry-run.js");
const cap = require(
  "../tools/resolution-source-capture-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/resolution-checker-independence-b58.md"), "utf8");
const sha256 = s => crypto.createHash("sha256").update(s)
  .digest("hex");
const CANONICAL_1 =
  '{"attestedAt":"2027-01-05T12:00:00Z",' +
  '"checkerId":"checker-synthetic","declarations":{' +
  '"blindToGradeAndComparator":true,' +
  '"conflictDisclosure":"none","noFinancialInterest":true,' +
  '"noLockerOutcomeDiscussion":true,' +
  '"noOutcomeKnowledgeAtAttestation":true,' +
  '"willUseLockedRuleOnly":true},"predictionId":"b57-doc-1",' +
  '"recordHash":"5107a5da838d522dc0ffdda98775fccc87a699e9e9e6b' +
  '91542c15207a80dde9c","roleRoster":{' +
  '"claimAuthorId":"author-synthetic",' +
  '"graderId":"grader-synthetic","labellerIds":[' +
  '"labeller-synthetic-1","labeller-synthetic-2"],' +
  '"lockerId":"locker-synthetic","ownerId":"owner-synthetic"},' +
  '"schema":"resolution-checker-independence-attestation-v1",' +
  '"validUntil":"2027-02-15T09:00:00Z"}';
const ATTESTATION_SHA256_1 =
  "13bcce0645861be3eadf65313e4be7ef5a7d63920ee37b4dcf2b423b6f39c079";

function fixture() {
  const f = ind.syntheticFixture();
  return { f, atts: ind.allAttestations(f) };
}
function one(i, over, packetOver, opts) {
  const { f } = fixture();
  const packet = packetOver
    ? cap.completePacket(f.recs[i], f.specs[i], packetOver)
    : f.packets[i];
  return ind.validateAttestation(f.recs[i], packet,
    ind.completeAttestation(f.recs[i], packet, over),
    Object.assign({ asOf: ind.AS_OF }, opts || {}));
}

test("B58 main batch: partition exact, void/tie never gate N", () => {
  const { f, atts } = fixture();
  const out = ind.validateIndependenceBatch(f.recs, f.packets,
    atts, { asOf: ind.AS_OF });
  assert.strictEqual(out.ok, true, JSON.stringify(out.results));
  assert.strictEqual(out.complete, true);
  assert.strictEqual(out.gateClaimBlocked, false);
  assert.strictEqual(out.independenceProven, false);
  const c = out.counts;
  assert.strictEqual(c.due, 5);
  assert.strictEqual(c.acceptedBinary + c.acceptedVoidTie +
    c.missingDue, 5, "5 = 3 + 2 + 0");
  assert.strictEqual(c.acceptedBinary, 3);
  assert.strictEqual(c.acceptedVoidTie, 2, "1 void + 1 tie");
  assert.strictEqual(c.gateN, 3);
  assert.strictEqual(c.submitted, c.accepted + c.refused);
  assert.strictEqual(c.orphanAttestations, 0);
  assert.strictEqual(c.packetsWithoutAttestation, 0);
  assert.strictEqual(ind.assertIndependencePartition(c), true);
  assert.throws(() => ind.assertIndependencePartition(
    Object.assign({}, c, { gateN: 5 })), /inflate gate N/,
    "counting void/tie as gate N refused by arithmetic");
  assert.throws(() => ind.assertIndependencePartition(
    Object.assign({}, c, { missingDue: 1 })),
    /does not reconcile/);
  assert.deepStrictEqual(
    out.results.map(r => r.outcomeKind),
    ["binary", "binary", "binary", "void", "tie"]);
  assert.deepStrictEqual(
    out.results.map(r => r.countsTowardGateN),
    [true, true, true, false, false]);
  assert.ok(out.results.every(r =>
    r.attestationAccepted && r.independenceProven === false &&
    r.prohibitedIdentityCount === 6 &&
    r.declarationCount === 6));
});

test("B58 hand-verified hashes: canonical attestation, checker", () => {
  const { f, atts } = fixture();
  /* Independent recomputation with node:crypto over the literal
   * canonical string, not the tool's canonicalizer. */
  assert.strictEqual(sha256(CANONICAL_1), ATTESTATION_SHA256_1);
  assert.strictEqual(atts[0].attestationSha256,
    ATTESTATION_SHA256_1);
  assert.strictEqual(ind.computeAttestationHash(atts[0]),
    ATTESTATION_SHA256_1);
  assert.strictEqual(sha256("checker-synthetic").slice(0, 12),
    "4e1fb25307fd");
  const out = ind.simulate();
  assert.strictEqual(
    out.mainWalk.acceptedHashes[0].attestationHash12,
    "13bcce064586");
  assert.strictEqual(
    out.mainWalk.acceptedHashes[0].checkerHash, "4e1fb25307fd");
  assert.strictEqual(atts[0].attestedAt, "2027-01-05T12:00:00Z",
    "exactly 1 day before the 2027-01-06T12:00Z deadline");
  assert.strictEqual(atts[0].validUntil, "2027-02-15T09:00:00Z");
  assert.ok(!("outcome" in atts[0]) && !("passage" in atts[0]),
    "attestation is outcome-blind by shape");
  void f;
});

test("B58 stricter than B57: locker-checked record refused", () => {
  const { f } = fixture();
  /* B57 alone accepts record 3 checked by its locker
   * (separation not required there); an independence claim
   * never does. */
  const b57Packets = cap.allPackets(
    { recs: f.recs, specs: f.specs });
  const b57 = cap.validateCapturePacket(f.recs[2],
    b57Packets[2], { asOf: ind.AS_OF });
  assert.strictEqual(b57.accepted, true,
    "B57 where-required rule accepts it");
  const att = ind.completeAttestation(f.recs[2], b57Packets[2],
    { checkerId: "locker-synthetic" });
  const v = ind.validateAttestation(f.recs[2], b57Packets[2],
    att, { asOf: ind.AS_OF });
  assert.strictEqual(v.accepted, false);
  assert.ok(v.errors.includes("checker-equals-locker"));
  assert.ok(v.errors.includes("capture-checker-equals-locker"));
});

test("B58 role separation: every roster identity refused", () => {
  const roles = [
    ["locker-synthetic", "checker-equals-locker"],
    ["grader-synthetic", "checker-equals-grader"],
    ["author-synthetic", "checker-equals-claim-author"],
    ["owner-synthetic", "checker-equals-owner"],
    ["labeller-synthetic-1", "checker-equals-labeller"],
    [" Labeller-Synthetic-2 ", "checker-equals-labeller"],
  ];
  roles.forEach(([id, code]) => {
    const v = one(0, { checkerId: id }, {
      checkedBy: id.trim().toLowerCase(),
      sourceCapture: { checkerId: id.trim().toLowerCase() },
    });
    assert.strictEqual(v.accepted, false, id);
    assert.ok(v.errors.includes(code),
      id + " -> " + code + " in " + v.errors.join(","));
  });
  /* Missing role identity: unprovable, never assumed. */
  const { f, atts } = fixture();
  ["lockerId", "graderId", "claimAuthorId", "ownerId"]
    .forEach(field => {
      const a = JSON.parse(JSON.stringify(atts[0]));
      delete a.roleRoster[field];
      a.attestationSha256 = ind.computeAttestationHash(a);
      const v = ind.validateAttestation(f.recs[0], f.packets[0],
        a, { asOf: ind.AS_OF });
      assert.strictEqual(v.accepted, false, field);
      assert.ok(v.errors.some(e =>
        e.startsWith("independence-unprovable-missing-")), field);
    });
  const noRoster = JSON.parse(JSON.stringify(atts[0]));
  delete noRoster.roleRoster;
  noRoster.attestationSha256 =
    ind.computeAttestationHash(noRoster);
  assert.ok(ind.validateAttestation(f.recs[0], f.packets[0],
    noRoster, { asOf: ind.AS_OF })
    .errors.includes("role-roster-missing"));
  /* Empty labeller list (real labellers unsecured): accepted
   * against the four named roles only, count says so. */
  const v = one(0, { roleRoster: { labellerIds: [] } });
  assert.strictEqual(v.accepted, true, JSON.stringify(v.errors));
  assert.strictEqual(v.prohibitedIdentityCount, 4);
  assert.strictEqual(v.independenceProven, false);
  /* Roster locker must be the locked record's locker. */
  assert.ok(one(0, { roleRoster: {
    lockerId: "other-locker-synthetic" } })
    .errors.includes("roster-locker-mismatch"));
});

test("B58 declarations: strict true, disclosed conflict refused", () => {
  ["noFinancialInterest", "noOutcomeKnowledgeAtAttestation",
   "blindToGradeAndComparator", "noLockerOutcomeDiscussion",
   "willUseLockedRuleOnly"].forEach(k => {
    const v = one(0, { declarations: { [k]: false } });
    assert.ok(v.errors.includes("declaration-not-true-" + k), k);
    const s = one(0, { declarations: { [k]: "true" } });
    assert.ok(s.errors.includes("declaration-not-true-" + k),
      k + " string is not boolean true");
  });
  let v = one(0, { declarations: {
    conflictDisclosure: "Checker knows the locker socially" } });
  assert.ok(v.errors.includes(
    "disclosed-conflict-requires-owner-adjudication"));
  v = one(0, { declarations: { conflictDisclosure: "" } });
  assert.ok(v.errors.includes("conflict-disclosure-missing"));
  v = one(0, { declarations: { conflictDisclosure: " None " } });
  assert.strictEqual(v.accepted, true, JSON.stringify(v.errors));
});

test("B58 timing: pre-commitment strictly before deadline", () => {
  /* 1 second before the deadline: accepted. */
  let v = one(0, { attestedAt: "2027-01-06T11:59:59Z" });
  assert.strictEqual(v.accepted, true, JSON.stringify(v.errors));
  /* Exactly at the deadline the outcome is knowable: refused. */
  v = one(0, { attestedAt: "2027-01-06T12:00:00Z" });
  assert.ok(v.errors.includes("attested-not-before-deadline"));
  v = one(0, { attestedAt: "2027-01-20T12:00:00Z" });
  assert.ok(v.errors.includes("attested-not-before-deadline"),
    "after deadline but before retrieval still refused");
  v = one(0, { attestedAt: "2026-12-01T12:00:00Z" });
  assert.ok(v.errors.includes("attested-before-lock"));
  v = one(0, { attestedAt: "2027-01-05 12:00:00" });
  assert.ok(v.errors.includes("attested-at-not-full-iso"));
  /* Validity window: covering resolvedAt exactly is accepted;
   * expiring before it, or running past 180 days, is refused.
   * 2027-01-05T12:00Z + 180 days = 2027-07-04T12:00Z. */
  v = one(0, { validUntil: "2027-02-01T09:00:00Z" });
  assert.strictEqual(v.accepted, true, JSON.stringify(v.errors));
  v = one(0, { validUntil: "2027-02-01T08:59:59Z" });
  assert.ok(v.errors.includes(
    "attestation-expired-before-resolution"));
  v = one(0, { validUntil: "2027-07-04T12:00:00Z" });
  assert.strictEqual(v.accepted, true, JSON.stringify(v.errors));
  v = one(0, { validUntil: "2027-07-04T12:00:01Z" });
  assert.ok(v.errors.includes("attestation-validity-too-long"));
});

test("B58 binding refusals: identity, record, schema, shape", () => {
  assert.ok(one(0, { checkerId: "other-checker-synthetic" })
    .errors.includes("checker-binding-mismatch-packet"));
  assert.ok(one(0, { recordHash: "0".repeat(64) })
    .errors.includes("attestation-record-hash-mismatch"));
  assert.ok(one(0, { predictionId: "b58-other-1" })
    .errors.includes("attestation-prediction-id-mismatch"));
  assert.ok(one(0, { schema: "something-else-v1" })
    .errors.includes("attestation-schema-mismatch"));
  const { f, atts } = fixture();
  const smuggled = JSON.parse(JSON.stringify(atts[0]));
  smuggled.outcome = 1;
  smuggled.attestationSha256 =
    ind.computeAttestationHash(smuggled);
  assert.ok(ind.validateAttestation(f.recs[0], f.packets[0],
    smuggled, { asOf: ind.AS_OF })
    .errors.includes("attestation-unknown-field-outcome"),
    "outcome smuggled into attestation refused even rehashed");
  const tampered = JSON.parse(JSON.stringify(atts[0]));
  tampered.validUntil = "2027-02-16T09:00:00Z";
  assert.ok(ind.validateAttestation(f.recs[0], f.packets[0],
    tampered, { asOf: ind.AS_OF })
    .errors.includes("attestation-hash-mismatch"));
  assert.ok(one(0, { attestationSha256: "XYZ" })
    .errors.includes("attestation-sha256-malformed"));
  /* An attestation cannot rescue a refused B57 packet. */
  const v = one(0, {}, { checkedBy: ind.CHECKER,
    sourceCapture: { checkerId: ind.CHECKER,
      passageSha256: "0".repeat(64) } });
  assert.strictEqual(v.accepted, false);
  assert.ok(v.errors.includes("capture-passage-hash-mismatch"));
});

test("B58 batch: duplicate, selective, orphan, unpaired", () => {
  const { f, atts } = fixture();
  let out = ind.validateIndependenceBatch(f.recs, f.packets,
    atts.concat([atts[0]]), { asOf: ind.AS_OF });
  assert.strictEqual(out.counts.submitted, 6);
  assert.strictEqual(out.counts.accepted, 5);
  assert.strictEqual(out.counts.refused, 1);
  assert.strictEqual(out.counts.gateN, 3,
    "duplicate never double-counts gate N");
  assert.ok(out.results[5].errors.includes(
    "duplicate-attestation-refused"));
  out = ind.validateIndependenceBatch(f.recs, f.packets,
    [atts[0]], { asOf: ind.AS_OF });
  assert.strictEqual(out.complete, false);
  assert.strictEqual(out.gateClaimBlocked, true);
  assert.strictEqual(out.counts.missingDue, 4);
  assert.strictEqual(out.counts.packetsWithoutAttestation, 4);
  out = ind.validateIndependenceBatch(f.recs, f.packets,
    atts.slice(0, 4), { asOf: ind.AS_OF });
  assert.strictEqual(out.counts.missingDue, 1);
  assert.strictEqual(out.counts.packetsWithoutAttestation, 1);
  assert.strictEqual(out.gateClaimBlocked, true);
  const orphan = ind.completeAttestation(f.recs[0], f.packets[0],
    { predictionId: "b58-unknown-1" });
  out = ind.validateIndependenceBatch(f.recs, f.packets,
    [orphan], { asOf: ind.AS_OF });
  assert.strictEqual(out.counts.accepted, 0);
  assert.strictEqual(out.counts.orphanAttestations, 1);
  assert.strictEqual(out.counts.missingDue, 5);
  out = ind.validateIndependenceBatch(f.recs, [], atts,
    { asOf: ind.AS_OF });
  assert.strictEqual(out.counts.accepted, 0);
  assert.ok(out.results.every(r => r.errors.includes(
    "attestation-without-capture-packet")));
  /* Corrected after refused: accepted, prior attempt counted. */
  const bad = ind.completeAttestation(f.recs[0], f.packets[0],
    { declarations: { noFinancialInterest: false } });
  const v = ind.validateAttestation(f.recs[0], f.packets[0],
    atts[0], { asOf: ind.AS_OF, existingAttestations: [bad] });
  assert.strictEqual(v.accepted, true, JSON.stringify(v.errors));
  assert.strictEqual(v.priorRefusedAttempts, 1);
});

test("B58 honesty pins: synthetic only, counts/hashes output", () => {
  const out = ind.simulate();
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  assert.strictEqual(out.summary.allPassed, true,
    JSON.stringify(out.scenarios.filter(s => !s.pass)));
  assert.strictEqual(out.summary.total, 31);
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.verified, false);
  assert.strictEqual(out.resolvedReal, false);
  assert.strictEqual(out.gatePass, false);
  assert.strictEqual(out.ratingChange, false);
  assert.strictEqual(out.independenceProven, false);
  assert.strictEqual(out.realState.resolvedN, 0);
  assert.strictEqual(out.realState.cohort, "51/60");
  assert.strictEqual(out.realState.queuePending, 60);
  assert.strictEqual(out.realState.labellersSecured, false);
  assert.strictEqual(out.realState.gateB, "FAIL/BLOCKED");
  assert.strictEqual(out.realState.rating, "3.8/5 frozen");
  const serialized = JSON.stringify(out);
  ["b57-doc-1", "checker-synthetic", "locker-synthetic",
   "grader-synthetic", "author-synthetic", "owner-synthetic",
   "labeller-synthetic", "example.test", "measured value"]
    .forEach(s => assert.ok(!serialized.includes(s),
      "no echo of: " + s));
  assert.deepStrictEqual(ind.simulate(), out, "deterministic");
  const { f, atts } = fixture();
  const snapshot = JSON.stringify({ p: f.packets, a: atts });
  ind.validateIndependenceBatch(f.recs, f.packets, atts,
    { asOf: ind.AS_OF });
  assert.strictEqual(JSON.stringify({ p: f.packets, a: atts }),
    snapshot, "inputs never mutated");
});

test("B58 CLI simulate exit codes honest, no write mode", () => {
  const tool = path.join(__dirname, "..", "tools",
    "resolution-checker-independence-dry-run.js");
  let run = spawnSync(process.execPath, [tool, "simulate"],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 0, run.stderr);
  const out = JSON.parse(run.stdout);
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  assert.strictEqual(out.summary.total, 31);
  assert.ok(!run.stdout.includes("checker-synthetic"));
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

test("B58 doc pins binding, refusals and frozen state", () => {
  assert.match(doc, /Nothing is resolved by this milestone/);
  assert.match(doc, /not proven independence/i);
  assert.match(doc, /strictly before the locked deadline/);
  assert.match(doc, /checker ≠ locker/);
  assert.match(doc, /13bcce064586/);
  assert.match(doc,
    /13bcce0645861be3eadf65313e4be7ef5a7d63920ee37b4dcf2b423b6f39c079/);
  assert.match(doc, /due 5 = 3 binary \+ 2 void\/tie/);
  assert.match(doc, /gate N = 3/);
  assert.match(doc, /selective\s+exclusion/i);
  assert.match(doc, /exactly\s+once/);
  assert.match(doc, /workspace-only \(never\s+committed\)/i);
  assert.match(doc, /counts and\s+hashes only/);
  assert.match(doc, /resolved N=0/);
  assert.match(doc, /cohort 51\/60/);
  assert.match(doc, /labellers unsecured/);
  assert.match(doc, /Gate B FAIL\/BLOCKED/);
  assert.match(doc, /3\.8\/5\*\* frozen/);
  assert.match(doc, /same-model work is not\s+independent verification/i);
  assert.match(doc, /owner\s+decision/i);
});
