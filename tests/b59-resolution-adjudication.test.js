"use strict";
/* B59 synthetic fixtures only: no real ledger, cohort or queue
 * content is read here, and nobody is contacted. Hand-verified
 * fixture values (worked with sha256sum / python hashlib over
 * the literal strings below and plain arithmetic, independent
 * of the tool, before assertion):
 *   plan A/B: [1,1] [0,0] [1,0 -> adj 1] [void,void]
 *             [tie,1 -> adj tie];
 *   partition: due 5 = 2 agreedBinary + 1 adjudicatedBinary
 *     + 2 voidTie (1 agreed void + 1 adjudicated tie)
 *     + 0 unresolved + 0 missing; gate N = 3;
 *   rates: dualChecked 5, agreed 3, disagreed 2,
 *     agreement 3/5 = 0.6, disagreement 2/5 = 0.4, sum 1;
 *     same-checker variant dualChecked 4, 3/4 = 0.75,
 *     1/4 = 0.25;
 *   determination A record 1 seals to
 *     1ded087a75bc18f1b74a349e9a904a35ff8b2da0e17b99f871e4c26ac9528c1a
 *     (packet 2dac81f18784...), adjudication record 3 to
 *     45dd05ee2adc80799cebd84dfc231ec2642c0a0685e97446e6d37382e1ce7de0
 *     (literal canonical string pinned below);
 *   proposition record 1 hashes to 47438d511015...,
 *     locked rules to 88832965c34f..., binary citation to
 *     44bd29977d7b..., tie citation to 68c205235939...,
 *     void citation to 62c84213b898...;
 *   checker A/B hash12 e06b78cd7e3a / ee9af6220f64,
 *     adjudicator hash12 8259950ac1bf;
 *   seals 09:05 / 09:10 are 5 / 10 min after the 09:00
 *     resolution; adjudication 09:30 is 20 min after the
 *     second seal and 30 min before the 10:00 as-of. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const adj = require(
  "../tools/resolution-adjudication-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/resolution-adjudication-b59.md"), "utf8");
const sha256 = s => crypto.createHash("sha256").update(s)
  .digest("hex");
const ADJ_CANONICAL_3 =
  '{"adjudicatorId":"adjudicator-synthetic","blindPacket":{' +
  '"blindedCaptureSha256s":[' +
  '"e547fc2971ae6b24d6ca4a36ebbaf0f525365f4bb85f3d03eec5de4c44a08a77",' +
  '"e547fc2971ae6b24d6ca4a36ebbaf0f525365f4bb85f3d03eec5de4c44a08a77"],' +
  '"declarations":{"blindToCheckerConclusions":true,' +
  '"blindToCheckerIdentities":true,' +
  '"blindToGradeAndComparator":true,' +
  '"sawBothSourceCaptures":true,' +
  '"sawPropositionAndLockedRules":true},' +
  '"lockedRulesSha256":' +
  '"88832965c34f44b435adcd01fa9e4e7c79e2e024c6d3fc3600c564107fab5b18",' +
  '"propositionSha256":' +
  '"ed950cdde7b6dea141a41ec89673448e6d618e8800643765d5588abbad4921b4"},' +
  '"decidedAt":"2027-02-01T09:30:00Z","decision":1,' +
  '"determinationSha256s":[' +
  '"a2aad66c520eb73e4e5cbb81517ca131c68230e74eb6ce4cac96eb0a97163908",' +
  '"abc93dd651750371c55b622a3ed29aa414893976eb09fdd96b933d52e1a27986"],' +
  '"graderId":"grader-synthetic","lockerId":"locker-synthetic",' +
  '"predictionId":"b57-doc-3","recordHash":' +
  '"04c3c468b2b75dc8bff1c214b9e9f1ccd0e1a9626cfb74afe32050047cb7cd70",' +
  '"ruleCitationSha256":' +
  '"44bd29977d7b0a8fd1fda4755ca855155b529f646ccf89ad8f8a0a7fdd83258a",' +
  '"schema":"resolution-adjudication-v1"}';
const ADJ_SHA256_3 =
  "45dd05ee2adc80799cebd84dfc231ec2642c0a0685e97446e6d37382e1ce7de0";
const DET_SHA256_1A =
  "1ded087a75bc18f1b74a349e9a904a35ff8b2da0e17b99f871e4c26ac9528c1a";

function fixture() { return adj.syntheticFixture(); }
function opts() { return { asOf: adj.AS_OF, graderId: adj.GRADER }; }
function detsFor(f, i) {
  return f.determinations.slice(i * 2, i * 2 + 2);
}
function batch(f, dets, adjs) {
  return adj.validateAdjudicationBatch(f.recs,
    dets || f.determinations, adjs || f.adjudications, opts());
}

test("B59 main batch: exact partition, void/tie never gate", () => {
  const f = fixture();
  const out = batch(f);
  assert.strictEqual(out.ok, true,
    JSON.stringify(out.determinationResults) +
    JSON.stringify(out.adjudicationResults));
  assert.strictEqual(out.complete, true);
  assert.strictEqual(out.gateClaimBlocked, false);
  assert.strictEqual(out.adjudicationProven, false);
  const c = out.counts;
  assert.strictEqual(c.due, 5);
  assert.strictEqual(c.agreedBinary + c.adjudicatedBinary +
    c.voidTie + c.unresolved + c.missingDue, 5,
    "5 = 2 + 1 + 2 + 0 + 0");
  assert.strictEqual(c.agreedBinary, 2);
  assert.strictEqual(c.adjudicatedBinary, 1);
  assert.strictEqual(c.voidTie, 2,
    "1 agreed void + 1 adjudicated tie");
  assert.strictEqual(c.agreedVoidTie, 1);
  assert.strictEqual(c.adjudicatedVoidTie, 1);
  assert.strictEqual(c.unresolved, 0);
  assert.strictEqual(c.missingDue, 0);
  assert.strictEqual(c.gateN, 3);
  assert.strictEqual(c.determinationsSubmitted, 10);
  assert.strictEqual(c.determinationsAccepted, 10);
  assert.strictEqual(c.adjudicationsSubmitted, 2);
  assert.strictEqual(c.adjudicationsAccepted, 2);
  assert.deepStrictEqual(out.results.map(r => r.category), [
    "agreed-binary", "agreed-binary", "adjudicated-binary",
    "agreed-void", "adjudicated-tie"]);
  assert.deepStrictEqual(
    out.results.map(r => r.countsTowardGateN),
    [true, true, true, false, false]);
  assert.strictEqual(adj.assertAdjudicationPartition(c), true);
  assert.throws(() => adj.assertAdjudicationPartition(
    Object.assign({}, c, { gateN: 5 })), /inflate gate N/,
    "counting void/tie as gate N refused by arithmetic");
  assert.throws(() => adj.assertAdjudicationPartition(
    Object.assign({}, c, { unresolved: 1 })),
    /does not reconcile/);
  assert.throws(() => adj.assertAdjudicationPartition(
    Object.assign({}, c, { agreementRate: 0.5 })),
    /sum to 1/);
});

test("B59 rates: agreement/disagreement hand arithmetic", () => {
  const f = fixture();
  const c = batch(f).counts;
  assert.strictEqual(c.dualChecked, 5);
  assert.strictEqual(c.agreed, 3);
  assert.strictEqual(c.disagreed, 2);
  assert.strictEqual(c.agreementRate, 0.6, "3/5");
  assert.strictEqual(c.disagreementRate, 0.4, "2/5");
  assert.strictEqual(c.agreementRate + c.disagreementRate, 1);
  /* Same-checker variant: record 3 loses its second checker,
   * dualChecked 4, agreed 3, disagreed 1 (record 5 only). */
  const dets = f.determinations.slice();
  dets[5] = adj.completeDetermination(f.recs[2], f.specs[2],
    adj.CHECKER_A, 0, { sealedAt: "2027-02-01T09:10:00Z" });
  const out = batch(f, dets);
  assert.strictEqual(out.counts.dualChecked, 4);
  assert.strictEqual(out.counts.agreementRate, 0.75, "3/4");
  assert.strictEqual(out.counts.disagreementRate, 0.25, "1/4");
  assert.strictEqual(out.counts.missingDue, 1);
  assert.strictEqual(out.counts.gateN, 2);
  assert.ok(out.determinationResults[5].errors.includes(
    "duplicate-checker-determination-refused"));
  /* No dual-checked records: rates null, never guessed. */
  const empty = batch(f, [], []);
  assert.strictEqual(empty.counts.dualChecked, 0);
  assert.strictEqual(empty.counts.agreementRate, null);
  assert.strictEqual(empty.counts.disagreementRate, null);
  assert.strictEqual(empty.counts.missingDue, 5);
  assert.strictEqual(empty.complete, false);
  assert.strictEqual(empty.gateClaimBlocked, true);
});

test("B59 hand-verified hashes: seals, blind packet, citations", () => {
  const f = fixture();
  /* Independent recomputation over literal strings. */
  assert.strictEqual(sha256(ADJ_CANONICAL_3), ADJ_SHA256_3);
  assert.strictEqual(f.adjudications[0].adjudicationSha256,
    ADJ_SHA256_3);
  assert.strictEqual(
    adj.computeAdjudicationHash(f.adjudications[0]),
    ADJ_SHA256_3);
  assert.strictEqual(f.determinations[0].determinationSha256,
    DET_SHA256_1A);
  assert.strictEqual(f.determinations[0].packetSha256.slice(0, 12),
    "2dac81f18784");
  assert.strictEqual(
    sha256("Value for b57-doc-1 exceeds 10 by deadline"),
    "47438d511015894f7aa60d8eb15e738f3b28a817f76a989a09dd1a5d4ae57119");
  assert.strictEqual(adj.propositionHash(f.recs[0]),
    "47438d511015894f7aa60d8eb15e738f3b28a817f76a989a09dd1a5d4ae57119");
  assert.strictEqual(adj.lockedRulesHash(f.recs[0]),
    "88832965c34f44b435adcd01fa9e4e7c79e2e024c6d3fc3600c564107fab5b18");
  assert.strictEqual(adj.ruleCitationHash(f.recs[2], 1),
    "44bd29977d7b0a8fd1fda4755ca855155b529f646ccf89ad8f8a0a7fdd83258a");
  assert.strictEqual(adj.ruleCitationHash(f.recs[4], "tie"),
    "68c205235939fd39632373b5c0803b75fa5892a7e5c48018cebba995ef1cf820");
  assert.strictEqual(adj.ruleCitationHash(f.recs[3], "void"),
    "62c84213b898cd384a04c6cf635b237e8d7d7dc205ba88a1084cc77a0d65235f");
  assert.strictEqual(sha256("checker-a-synthetic").slice(0, 12),
    "e06b78cd7e3a");
  assert.strictEqual(sha256("checker-b-synthetic").slice(0, 12),
    "ee9af6220f64");
  assert.strictEqual(sha256("adjudicator-synthetic").slice(0, 12),
    "8259950ac1bf");
  const out = adj.simulate();
  assert.deepStrictEqual(
    out.mainWalk.records[2].determinationHash12s,
    ["abc93dd65175", "a2aad66c520e"]);
  assert.strictEqual(out.mainWalk.records[2].adjudicationHash12,
    "45dd05ee2adc");
  assert.ok(!("proposition" in f.adjudications[0]) &&
    !("passage" in f.adjudications[0].blindPacket),
    "adjudication envelope is content-blind by shape");
});

test("B59 agreement seals; adjudication despite agreement refused", () => {
  const f = fixture();
  [0, 1, 3].forEach(i => {
    const v = adj.validateAdjudication(f.recs[i], detsFor(f, i),
      adj.completeAdjudication(f.recs[i], detsFor(f, i),
        f.determinations[i * 2].outcome), opts());
    assert.strictEqual(v.accepted, false);
    assert.ok(v.errors.includes(
      "adjudication-despite-agreement-refused"), "record " + i);
  });
});

test("B59 disagreement: adjudication, differs-from-both, abstain", () => {
  const f = fixture();
  /* Blind decision may differ from both checkers (1 vs 0 ->
   * void): accounted void/tie, gate drops to 2, still complete. */
  let out = batch(f, null, [
    adj.completeAdjudication(f.recs[2], detsFor(f, 2), "void"),
    f.adjudications[1]]);
  assert.strictEqual(out.counts.voidTie, 3);
  assert.strictEqual(out.counts.adjudicatedBinary, 0);
  assert.strictEqual(out.counts.gateN, 2);
  assert.strictEqual(out.complete, true);
  assert.strictEqual(out.results[2].category, "adjudicated-void");
  /* Abstention: unresolved, never\s+guessed, blocks completion,
   * rates unchanged (pre-adjudication). */
  out = batch(f, null, [
    adj.completeAdjudication(f.recs[2], detsFor(f, 2), "abstain"),
    f.adjudications[1]]);
  assert.strictEqual(out.counts.unresolved, 1);
  assert.strictEqual(out.counts.abstained, 1);
  assert.strictEqual(out.counts.gateN, 2);
  assert.strictEqual(out.counts.agreementRate, 0.6);
  assert.strictEqual(out.complete, false);
  assert.strictEqual(out.gateClaimBlocked, true);
  assert.strictEqual(out.results[2].category,
    "unresolved-abstained");
  assert.strictEqual(out.unresolvedIdHashes.length, 1);
  /* Abstention is final: a second adjudication is refused
   * adjudicator-shopping, unresolved stands. */
  out = batch(f, null, [
    adj.completeAdjudication(f.recs[2], detsFor(f, 2), "abstain"),
    f.adjudications[1],
    adj.completeAdjudication(f.recs[2], detsFor(f, 2), 1, {
      adjudicatorId: "adjudicator-2-synthetic",
      decidedAt: "2027-02-01T09:40:00Z" })]);
  assert.strictEqual(out.counts.adjudicationsSubmitted, 3);
  assert.strictEqual(out.counts.adjudicationsAccepted, 2);
  assert.strictEqual(out.counts.adjudicationsRefused, 1);
  assert.strictEqual(out.counts.unresolved, 1);
  assert.ok(out.adjudicationResults[2].errors.includes(
    "duplicate-adjudication-refused"));
  /* Disagreement with no adjudication: unresolved, gate kept
   * only from sealed binary records. */
  out = batch(f, null, [f.adjudications[0]]);
  assert.strictEqual(out.counts.withoutValidAdjudication, 1);
  assert.strictEqual(out.counts.unresolved, 1);
  assert.strictEqual(out.counts.voidTie, 1);
  assert.strictEqual(out.counts.gateN, 3);
  assert.strictEqual(out.complete, false);
  /* Abstention citing a rule, and a decision with the wrong
   * citation hash, are both refused. */
  let v = adj.validateAdjudication(f.recs[2], detsFor(f, 2),
    adj.completeAdjudication(f.recs[2], detsFor(f, 2), "abstain",
      { ruleCitationSha256: "0".repeat(64) }), opts());
  assert.ok(v.errors.includes("abstention-must-cite-no-rule"));
  v = adj.validateAdjudication(f.recs[2], detsFor(f, 2),
    adj.completeAdjudication(f.recs[2], detsFor(f, 2), 1,
      { ruleCitationSha256: "0".repeat(64) }), opts());
  assert.ok(v.errors.includes("rule-citation-hash-mismatch"));
});

test("B59 same-person matrix: checkers and adjudicator separated", () => {
  const f = fixture();
  const det = (checker) => adj.validateDetermination(f.recs[0],
    adj.completeDetermination(f.recs[0], f.specs[0], checker, 1),
    opts());
  assert.ok(det(adj.LOCKER).errors.includes("checker-equals-locker"));
  assert.ok(det(" Locker-Synthetic ").errors.includes(
    "checker-equals-locker"));
  assert.ok(det(adj.GRADER).errors.includes("checker-equals-grader"));
  const adjWith = (id) => adj.validateAdjudication(f.recs[2],
    detsFor(f, 2), adj.completeAdjudication(f.recs[2],
      detsFor(f, 2), 1, { adjudicatorId: id }), opts());
  assert.ok(adjWith(adj.CHECKER_A).errors.includes(
    "adjudicator-equals-checker"));
  assert.ok(adjWith(" Checker-B-Synthetic ").errors.includes(
    "adjudicator-equals-checker"));
  assert.ok(adjWith(adj.LOCKER).errors.includes(
    "adjudicator-equals-locker"));
  assert.ok(adjWith(adj.GRADER).errors.includes(
    "adjudicator-equals-grader"));
  /* Missing grader identity: separation unprovable, refused. */
  const v = adj.validateDetermination(f.recs[0],
    f.determinations[0], { asOf: adj.AS_OF });
  assert.ok(v.errors.includes(
    "grader-identity-missing-unprovable"));
  /* Roster locker/grader must bind to the real roster. */
  const w = adj.validateAdjudication(f.recs[2], detsFor(f, 2),
    adj.completeAdjudication(f.recs[2], detsFor(f, 2), 1,
      { lockerId: "other-locker-synthetic" }), opts());
  assert.ok(w.errors.includes("roster-locker-mismatch"));
});

test("B59 ordering and tamper: seals, hashes, changed outcomes", () => {
  const f = fixture();
  /* Adjudication before the second seal (09:07 < 09:10). */
  let v = adj.validateAdjudication(f.recs[2], detsFor(f, 2),
    adj.completeAdjudication(f.recs[2], detsFor(f, 2), 1,
      { decidedAt: "2027-02-01T09:07:00Z" }), opts());
  assert.ok(v.errors.includes(
    "adjudication-before-both-checks-sealed"));
  /* Exactly at the second seal is still not after both. */
  v = adj.validateAdjudication(f.recs[2], detsFor(f, 2),
    adj.completeAdjudication(f.recs[2], detsFor(f, 2), 1,
      { decidedAt: "2027-02-01T09:10:00Z" }), opts());
  assert.ok(v.errors.includes(
    "adjudication-before-both-checks-sealed"));
  /* One determination only. */
  v = adj.validateAdjudication(f.recs[2], [detsFor(f, 2)[0]],
    f.adjudications[0], opts());
  assert.ok(v.errors.includes(
    "adjudication-before-both-checks-sealed"));
  /* Sealed before the packet resolution. */
  v = adj.validateDetermination(f.recs[0],
    adj.completeDetermination(f.recs[0], f.specs[0],
      adj.CHECKER_A, 1, { sealedAt: "2027-02-01T08:45:00Z" }),
    opts());
  assert.ok(v.errors.includes("sealed-before-resolution"));
  /* Outcome flipped after sealing, unhashed. */
  const d = JSON.parse(JSON.stringify(f.determinations[0]));
  d.outcome = 0;
  v = adj.validateDetermination(f.recs[0], d, opts());
  assert.ok(v.errors.includes("determination-hash-mismatch"));
  assert.ok(v.errors.includes("outcome-binding-mismatch-packet"));
  /* Packet outcome flipped after sealing. */
  const d2 = JSON.parse(JSON.stringify(f.determinations[0]));
  d2.packet.outcome = 0;
  d2.packet.sourceCapture.outcome = 0;
  v = adj.validateDetermination(f.recs[0], d2, opts());
  assert.ok(v.errors.includes("packet-hash-mismatch"));
  /* Rehashed changed outcome resubmitted: duplicate, gate
   * unchanged. */
  const changed = adj.completeDetermination(f.recs[0],
    f.specs[0], adj.CHECKER_A, 0,
    { sealedAt: "2027-02-01T09:20:00Z" });
  const out = batch(f, f.determinations.concat([changed]));
  assert.strictEqual(out.counts.determinationsRefused, 1);
  assert.strictEqual(out.counts.gateN, 3);
  assert.ok(out.determinationResults[10].errors.includes(
    "duplicate-checker-determination-refused"));
  /* Adjudication bound to old seals cannot take a substituted
   * rehashed determination. */
  const changedB = adj.completeDetermination(f.recs[2],
    f.specs[2], adj.CHECKER_B, 1);
  v = adj.validateAdjudication(f.recs[2],
    [detsFor(f, 2)[0], changedB], f.adjudications[0], opts());
  assert.ok(v.errors.includes(
    "determination-hash-binding-mismatch"));
  /* Decision tampered after hashing. */
  const a = JSON.parse(JSON.stringify(f.adjudications[0]));
  a.decision = 0;
  v = adj.validateAdjudication(f.recs[2], detsFor(f, 2), a,
    opts());
  assert.ok(v.errors.includes("adjudication-hash-mismatch"));
  /* Malformed hashes refused, not crashed on. */
  v = adj.validateDetermination(f.recs[0],
    adj.completeDetermination(f.recs[0], f.specs[0],
      adj.CHECKER_A, 1, { determinationSha256: "XYZ" }), opts());
  assert.ok(v.errors.includes("determination-sha256-malformed"));
});

test("B59 blindness: hash-bound packet, content-bearing refused", () => {
  const f = fixture();
  const adjWith = (over) => adj.validateAdjudication(f.recs[2],
    detsFor(f, 2), adj.completeAdjudication(f.recs[2],
      detsFor(f, 2), 1, over), opts());
  assert.ok(adjWith({ blindPacket: {
    propositionSha256: "0".repeat(64) } }).errors.includes(
    "blind-proposition-hash-mismatch"));
  assert.ok(adjWith({ blindPacket: {
    lockedRulesSha256: "0".repeat(64) } }).errors.includes(
    "blind-locked-rules-hash-mismatch"));
  const caps = detsFor(f, 2)
    .map(d => d.packet.sourceCapture.passageSha256).sort();
  caps[0] = "0".repeat(64);
  assert.ok(adjWith({ blindPacket: {
    blindedCaptureSha256s: caps.sort() } }).errors.includes(
    "blinded-capture-hash-mismatch"));
  ["sawPropositionAndLockedRules", "sawBothSourceCaptures",
   "blindToCheckerIdentities", "blindToCheckerConclusions",
   "blindToGradeAndComparator"].forEach(k => {
    const v = adjWith({ blindPacket: { declarations:
      { [k]: false } } });
    assert.ok(v.errors.includes(
      "blind-declaration-not-true-" + k), k);
    const s = adjWith({ blindPacket: { declarations:
      { [k]: "true" } } });
    assert.ok(s.errors.includes(
      "blind-declaration-not-true-" + k),
      k + " string is not boolean true");
  });
  /* Content-bearing / unblinding fields refused even rehashed,
   * values never echoed. */
  ["proposition", "passage", "checkerOutcomes", "grade",
   "rationale"].forEach(field => {
    const a = adj.completeAdjudication(f.recs[2], detsFor(f, 2), 1);
    a[field] = "synthetic content that must not ride";
    a.adjudicationSha256 = adj.computeAdjudicationHash(a);
    const v = adj.validateAdjudication(f.recs[2], detsFor(f, 2),
      a, opts());
    assert.strictEqual(v.accepted, false, field);
    assert.ok(v.errors.includes(
      "content-bearing-field-refused-" + field), field);
    assert.ok(!JSON.stringify(v).includes("must not ride"));
  });
  const d = adj.completeDetermination(f.recs[0], f.specs[0],
    adj.CHECKER_A, 1);
  d.rationale = "synthetic reasoning that must not ride";
  d.determinationSha256 = adj.computeDeterminationHash(d);
  const v = adj.validateDetermination(f.recs[0], d, opts());
  assert.ok(v.errors.includes(
    "content-bearing-field-refused-rationale"));
  /* Unsorted hash lists encode checker order: refused. */
  const hashes = f.adjudications[0].determinationSha256s
    .slice().reverse();
  assert.ok(adjWith({ determinationSha256s: hashes })
    .errors.includes("determination-hashes-not-hash-sorted"));
});

test("B59 batch: selective, orphan, third, corrected-after-refused", () => {
  const f = fixture();
  let out = batch(f, detsFor(f, 0), []);
  assert.strictEqual(out.counts.missingDue, 4);
  assert.strictEqual(out.counts.gateN, 1);
  assert.strictEqual(out.selectiveExclusion, true);
  assert.strictEqual(out.gateClaimBlocked, true);
  assert.strictEqual(out.missingDueIdHashes.length, 4);
  const orphanDet = adj.completeDetermination(f.recs[0],
    f.specs[0], adj.CHECKER_A, 1,
    { predictionId: "b59-unknown-1" });
  out = batch(f, f.determinations.concat([orphanDet]));
  assert.strictEqual(out.counts.orphanDeterminations, 1);
  assert.strictEqual(out.counts.gateN, 3);
  assert.strictEqual(out.gateClaimBlocked, true);
  const orphanAdj = adj.completeAdjudication(f.recs[2],
    detsFor(f, 2), 1, { predictionId: "b59-unknown-1" });
  out = batch(f, null, f.adjudications.concat([orphanAdj]));
  assert.strictEqual(out.counts.orphanAdjudications, 1);
  assert.strictEqual(out.gateClaimBlocked, true);
  const third = adj.completeDetermination(f.recs[0], f.specs[0],
    "checker-c-synthetic", 1,
    { sealedAt: "2027-02-01T09:15:00Z" });
  out = batch(f, f.determinations.concat([third]));
  assert.strictEqual(out.counts.determinationsRefused, 1);
  assert.ok(out.determinationResults[10].errors.includes(
    "third-determination-refused"));
  /* Corrected adjudication after a refused one: accepted,
   * prior attempt counted and retained. */
  const bad = adj.completeAdjudication(f.recs[2], detsFor(f, 2), 1,
    { blindPacket: { declarations: {
      blindToCheckerIdentities: false } } });
  const v = adj.validateAdjudication(f.recs[2], detsFor(f, 2),
    f.adjudications[0],
    Object.assign(opts(), { existingAdjudications: [bad] }));
  assert.strictEqual(v.accepted, true, JSON.stringify(v.errors));
  assert.strictEqual(v.priorRefusedAttempts, 1);
  /* A refused B57 capture cannot be rescued by a seal. */
  const badPacket = adj.makePacket(f.recs[0], f.specs[0],
    adj.CHECKER_A, 1);
  badPacket.sourceCapture.passageSha256 = "0".repeat(64);
  const w = adj.validateDetermination(f.recs[0],
    adj.completeDetermination(f.recs[0], f.specs[0],
      adj.CHECKER_A, 1, { packet: badPacket }), opts());
  assert.strictEqual(w.accepted, false);
  assert.ok(w.errors.includes("capture-passage-hash-mismatch"));
});

test("B59 honesty pins: synthetic only, counts/hashes output", () => {
  const out = adj.simulate();
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  assert.strictEqual(out.summary.allPassed, true,
    JSON.stringify(out.scenarios.filter(s => !s.pass)));
  assert.strictEqual(out.summary.total, 39);
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.verified, false);
  assert.strictEqual(out.resolvedReal, false);
  assert.strictEqual(out.gatePass, false);
  assert.strictEqual(out.ratingChange, false);
  assert.strictEqual(out.adjudicationProven, false);
  assert.strictEqual(out.realState.resolvedN, 0);
  assert.strictEqual(out.realState.cohort, "51/60");
  assert.strictEqual(out.realState.queuePending, 60);
  assert.strictEqual(out.realState.labellersSecured, false);
  assert.strictEqual(out.realState.gateB, "FAIL/BLOCKED");
  assert.strictEqual(out.realState.rating, "3.8/5 frozen");
  const serialized = JSON.stringify(out);
  ["b57-doc-1", "b57-doc-3", "checker-a-synthetic",
   "checker-b-synthetic", "adjudicator-synthetic",
   "locker-synthetic", "grader-synthetic", "example.test",
   "measured value", "exceeds 10"]
    .forEach(s => assert.ok(!serialized.includes(s),
      "no echo of: " + s));
  assert.deepStrictEqual(adj.simulate(), out, "deterministic");
  const f = fixture();
  const snapshot = JSON.stringify(
    { d: f.determinations, a: f.adjudications });
  batch(f);
  assert.strictEqual(JSON.stringify(
    { d: f.determinations, a: f.adjudications }), snapshot,
    "inputs never mutated");
});

test("B59 CLI simulate exit codes honest, no write mode", () => {
  const tool = path.join(__dirname, "..", "tools",
    "resolution-adjudication-dry-run.js");
  let run = spawnSync(process.execPath, [tool, "simulate"],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 0, run.stderr);
  const out = JSON.parse(run.stdout);
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  assert.strictEqual(out.summary.total, 39);
  assert.ok(!run.stdout.includes("checker-a-synthetic"));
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

test("B59 doc pins blindness, partition and frozen state", () => {
  assert.match(doc, /Nothing is resolved by this milestone/);
  assert.match(doc, /agreement is not truth/i);
  assert.match(doc, /blind to\s+checker identities/i);
  assert.match(doc, /which checker submitted which\s+capture/);
  assert.match(doc, /may differ from\s+both/);
  assert.match(doc, /abstention[\s\S]{0,80}unresolved, never\s+guessed/i);
  assert.match(doc, /45dd05ee2adc/);
  assert.match(doc,
    /45dd05ee2adc80799cebd84dfc231ec2642c0a0685e97446e6d37382e1ce7de0/);
  assert.match(doc, /due 5 = 2 agreed-binary \+ 1\s+adjudicated-binary/);
  assert.match(doc, /agreement 3\/5 = 0\.6/);
  assert.match(doc, /disagreement 2\/5 = 0\.4/);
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
  assert.match(doc, /dual-checking is required/i);
});
