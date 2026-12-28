"use strict";
/* B60 synthetic fixtures only: no real ledger, cohort or queue
 * content is read here, and nobody is contacted. Hand-verified
 * fixture values (worked with sha256sum / python hashlib over
 * the literal strings below and calendar arithmetic,
 * independent of the tool, before assertion):
 *   record 3 adjudicated 1 (final seal 2027-02-01T09:30Z),
 *     checker B appeals 2027-02-03T09:00Z (1d 23.5h after the
 *     seal; 14-day window ends 2027-02-15T09:30Z) requesting
 *     0, reviewer corrects to 0 on 2027-02-05T09:00Z (2d after
 *     filing; decision window ends 2027-02-17T09:00Z);
 *   record 4 agreed void (final seal 2027-02-01T09:10Z, the
 *     later determination seal; window ends
 *     2027-02-15T09:10Z), checker A appeals requesting 1,
 *     reviewer upholds void;
 *   partition: due 5 = 0 missing + 0 original-unresolved
 *     + 3 finalBinary (2 no-appeal + 0 upheld + 1 corrected)
 *     + 2 finalVoidTie (1 no-appeal tie + 1 upheld void
 *     + 0 corrected) + 0 pending + 0 abstained;
 *     gate N = 3, pre-appeal gate N = 3, delta 0;
 *     correction rate 1/2 = 0.5, uphold rate 1/2 = 0.5;
 *   appeal record 3 hashes to
 *     ba5550694cb6806e03cbeee036082b7fb92f6e7bf0fe326ef3a279e266a0552a
 *     and its decision to
 *     f1a2ec10317f65a5ba0d893a64482dec3f89a710aab1e17853ba713fc9a07533
 *     (literal canonical strings pinned below);
 *   grounds-evidence record 3 fb905febf4e3..., record 4
 *     c709f7f1297c...; checker A/B hash12 e06b78cd7e3a /
 *     ee9af6220f64, reviewer hash12 1e00ab052f19. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const b60 = require(
  "../tools/resolution-appeal-correction-dry-run.js");
const adj = require("../tools/resolution-adjudication-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/resolution-appeal-correction-b60.md"), "utf8");
const sha256 = s => crypto.createHash("sha256").update(s)
  .digest("hex");
const APPEAL_CANONICAL_3 =
  '{"adjudicationSha256":' +
  '"45dd05ee2adc80799cebd84dfc231ec2642c0a0685e97446e6d37382e1ce7de0",' +
  '"appellantId":"checker-b-synthetic","determinationSha256s":[' +
  '"a2aad66c520eb73e4e5cbb81517ca131c68230e74eb6ce4cac96eb0a97163908",' +
  '"abc93dd651750371c55b622a3ed29aa414893976eb09fdd96b933d52e1a27986"],' +
  '"filedAt":"2027-02-03T09:00:00Z","graderId":"grader-synthetic",' +
  '"grounds":"source-capture-error","groundsEvidenceSha256":' +
  '"fb905febf4e3134cbbca6a7af9c23a06daa563e75e4f99d07f7c547197741bea",' +
  '"lockerId":"locker-synthetic","originalOutcome":1,' +
  '"predictionId":"b57-doc-3","recordHash":' +
  '"04c3c468b2b75dc8bff1c214b9e9f1ccd0e1a9626cfb74afe32050047cb7cd70",' +
  '"requestedOutcome":0,"schema":"resolution-appeal-v1"}';
const APPEAL_SHA256_3 =
  "ba5550694cb6806e03cbeee036082b7fb92f6e7bf0fe326ef3a279e266a0552a";
const DECISION_CANONICAL_3 =
  '{"adjudicationSha256":' +
  '"45dd05ee2adc80799cebd84dfc231ec2642c0a0685e97446e6d37382e1ce7de0",' +
  '"appealSha256":' +
  '"ba5550694cb6806e03cbeee036082b7fb92f6e7bf0fe326ef3a279e266a0552a",' +
  '"correctedOutcome":0,"decidedAt":"2027-02-05T09:00:00Z",' +
  '"declarations":{"blindToCheckerIdentities":true,' +
  '"blindToGradeAndComparator":true,"noPriorRoleInRecord":true,' +
  '"sawAppealGroundsEvidence":true,' +
  '"sawLockedRulesAndCaptures":true},"determinationSha256s":[' +
  '"a2aad66c520eb73e4e5cbb81517ca131c68230e74eb6ce4cac96eb0a97163908",' +
  '"abc93dd651750371c55b622a3ed29aa414893976eb09fdd96b933d52e1a27986"],' +
  '"disposition":"correct","graderId":"grader-synthetic",' +
  '"lockerId":"locker-synthetic","originalOutcome":1,' +
  '"predictionId":"b57-doc-3","recordHash":' +
  '"04c3c468b2b75dc8bff1c214b9e9f1ccd0e1a9626cfb74afe32050047cb7cd70",' +
  '"reviewerId":"appeal-reviewer-synthetic",' +
  '"ruleCitationSha256":' +
  '"44bd29977d7b0a8fd1fda4755ca855155b529f646ccf89ad8f8a0a7fdd83258a",' +
  '"schema":"resolution-appeal-decision-v1"}';
const DECISION_SHA256_3 =
  "f1a2ec10317f65a5ba0d893a64482dec3f89a710aab1e17853ba713fc9a07533";

function fixture() { return b60.syntheticFixture(); }
function opts() {
  return { asOf: b60.AS_OF, graderId: adj.GRADER,
    appealWindowDays: b60.APPEAL_WINDOW_DAYS };
}
function detsFor(f, i) {
  return f.determinations.slice(i * 2, i * 2 + 2);
}
function adjFor(f, i) {
  return i === 2 ? f.adjudications[0]
    : i === 4 ? f.adjudications[1] : null;
}
function batch(f, dets, adjs, appeals, decisions) {
  return b60.validateAppealBatch(f.recs,
    dets || f.determinations, adjs || f.adjudications,
    appeals || f.appeals, decisions || f.decisions, opts());
}
function appealWith(f, i, over) {
  const base = i === 2
    ? { appellantId: adj.CHECKER_B, requestedOutcome: 0 }
    : { appellantId: adj.CHECKER_A,
        grounds: "rule-misapplication", requestedOutcome: 1 };
  return b60.validateAppeal(f.recs[i], detsFor(f, i),
    adjFor(f, i), b60.completeAppeal(f.recs[i], detsFor(f, i),
      adjFor(f, i), Object.assign(base, over || {})), opts());
}
function decisionWith(f, i, disposition, corrected, over) {
  const appeal = i === 2 ? f.appeals[0] : f.appeals[1];
  return b60.validateAppealDecision(f.recs[i], detsFor(f, i),
    adjFor(f, i), appeal,
    b60.completeAppealDecision(f.recs[i], detsFor(f, i),
      adjFor(f, i), appeal, disposition, corrected,
      over || {}), opts());
}

test("B60 main batch: exact partition, original preserved", () => {
  const f = fixture();
  const out = batch(f);
  assert.strictEqual(out.ok, true,
    JSON.stringify(out.appealResults) +
    JSON.stringify(out.decisionResults));
  assert.strictEqual(out.complete, true);
  assert.strictEqual(out.gateClaimBlocked, false);
  assert.strictEqual(out.correctionProven, false);
  const c = out.counts;
  assert.strictEqual(c.due, 5);
  assert.strictEqual(c.missingDue + c.originalUnresolved +
    c.finalBinary + c.finalVoidTie + c.appealPending +
    c.appealAbstained, 5, "5 = 0 + 0 + 3 + 2 + 0 + 0");
  assert.strictEqual(c.finalBinary, 3);
  assert.strictEqual(c.noAppealBinary, 2);
  assert.strictEqual(c.upheldBinary, 0);
  assert.strictEqual(c.correctedBinary, 1);
  assert.strictEqual(c.finalVoidTie, 2);
  assert.strictEqual(c.noAppealVoidTie, 1);
  assert.strictEqual(c.upheldVoidTie, 1);
  assert.strictEqual(c.correctedVoidTie, 0);
  assert.strictEqual(c.appealPending, 0);
  assert.strictEqual(c.appealAbstained, 0);
  assert.strictEqual(c.gateN, 3);
  assert.strictEqual(c.originalGateN, 3);
  assert.strictEqual(c.gateNDelta, 0);
  assert.strictEqual(c.appealsSubmitted, 2);
  assert.strictEqual(c.appealsAccepted, 2);
  assert.strictEqual(c.decisionsSubmitted, 2);
  assert.strictEqual(c.decisionsAccepted, 2);
  assert.strictEqual(c.correctionTransitions.binaryToBinary, 1);
  assert.deepStrictEqual(out.results.map(r => r.category), [
    "no-appeal-binary", "no-appeal-binary",
    "appeal-corrected-binary", "appeal-upheld-void",
    "no-appeal-tie"]);
  assert.deepStrictEqual(
    out.results.map(r => r.countsTowardGateN),
    [true, true, true, false, false]);
  /* The flip is recorded, the original kind preserved. */
  assert.strictEqual(out.results[2].originalOutcomeKind,
    "binary");
  assert.strictEqual(out.results[2].finalOutcomeKind, "binary");
  assert.strictEqual(out.results[2].disposition, "correct");
  assert.strictEqual(out.results[3].originalOutcomeKind, "void");
  assert.strictEqual(out.results[3].finalOutcomeKind, "void");
  assert.strictEqual(b60.assertAppealPartition(c), true);
  assert.throws(() => b60.assertAppealPartition(
    Object.assign({}, c, { gateN: 5 })), /inflate gate N/,
    "counting void/tie/pending as gate N refused");
  assert.throws(() => b60.assertAppealPartition(
    Object.assign({}, c, { appealPending: 1 })),
    /does not reconcile/);
  assert.throws(() => b60.assertAppealPartition(
    Object.assign({}, c, { gateNDelta: 1 })), /delta/);
});

test("B60 pinned hashes: appeal, decision, evidence, identities", () => {
  assert.strictEqual(sha256(APPEAL_CANONICAL_3),
    APPEAL_SHA256_3, "literal canonical appeal hashes pinned");
  assert.strictEqual(sha256(DECISION_CANONICAL_3),
    DECISION_SHA256_3);
  const f = fixture();
  assert.strictEqual(f.appeals[0].appealSha256, APPEAL_SHA256_3);
  assert.strictEqual(f.decisions[0].decisionSha256,
    DECISION_SHA256_3);
  assert.strictEqual(f.appeals[1].appealSha256.slice(0, 12),
    "e3dba56a349f");
  assert.strictEqual(f.decisions[1].decisionSha256.slice(0, 12),
    "9a58f5e56370");
  assert.strictEqual(
    b60.groundsEvidenceHash("synthetic-grounds-evidence-record-3")
      .slice(0, 12), "fb905febf4e3");
  assert.strictEqual(
    b60.groundsEvidenceHash("synthetic-grounds-evidence-record-4")
      .slice(0, 12), "c709f7f1297c");
  assert.strictEqual(b60.hash12(adj.CHECKER_A), "e06b78cd7e3a");
  assert.strictEqual(b60.hash12(adj.CHECKER_B), "ee9af6220f64");
  assert.strictEqual(b60.hash12(b60.REVIEWER), "1e00ab052f19");
  const out = batch(f);
  assert.strictEqual(out.results[2].appealHash12, "ba5550694cb6");
  assert.strictEqual(out.results[2].decisionHash12,
    "f1a2ec10317f");
  assert.strictEqual(out.results[2].reviewerHash, "1e00ab052f19");
  assert.strictEqual(out.results[2].appellantHash, "ee9af6220f64");
});

test("B60 corrections move gate N by exactly the transition", () => {
  const f = fixture();
  /* void -> binary: gate 3 -> 4, delta +1. */
  let out = batch(f, null, null, null, [f.decisions[0],
    b60.completeAppealDecision(f.recs[3], detsFor(f, 3), null,
      f.appeals[1], "correct", 1)]);
  assert.strictEqual(out.counts.gateN, 4);
  assert.strictEqual(out.counts.gateNDelta, 1);
  assert.strictEqual(
    out.counts.correctionTransitions.voidTieToBinary, 1);
  assert.strictEqual(out.counts.finalVoidTie, 1);
  assert.strictEqual(out.complete, true);
  /* binary -> void: gate 3 -> 2, delta -1. */
  const appeal1 = b60.completeAppeal(f.recs[0], detsFor(f, 0),
    null, { appellantId: adj.CHECKER_B,
      grounds: "transcription-error", requestedOutcome: "void" });
  out = b60.validateAppealBatch(f.recs, f.determinations,
    f.adjudications, [appeal1],
    [b60.completeAppealDecision(f.recs[0], detsFor(f, 0), null,
      appeal1, "correct", "void")], opts());
  assert.strictEqual(out.counts.gateN, 2);
  assert.strictEqual(out.counts.gateNDelta, -1);
  assert.strictEqual(
    out.counts.correctionTransitions.binaryToVoidTie, 1);
  /* Corrected outcome may differ from the requested outcome. */
  out = batch(f, null, null, null, [
    b60.completeAppealDecision(f.recs[2], detsFor(f, 2),
      adjFor(f, 2), f.appeals[0], "correct", "void"),
    f.decisions[1]]);
  assert.strictEqual(out.counts.gateN, 2);
  assert.strictEqual(out.results[2].category,
    "appeal-corrected-void");
  assert.strictEqual(out.results[2].originalOutcomeKind,
    "binary");
});

test("B60 pending/abstained counted nowhere, block completion", () => {
  const f = fixture();
  let out = batch(f, null, null, null, [f.decisions[1]]);
  assert.strictEqual(out.counts.appealPending, 1);
  assert.strictEqual(out.counts.finalBinary, 2);
  assert.strictEqual(out.counts.finalVoidTie, 2);
  assert.strictEqual(out.counts.gateN, 2,
    "contested outcome never counted clean");
  assert.strictEqual(out.complete, false);
  assert.strictEqual(out.gateClaimBlocked, true);
  assert.strictEqual(out.pendingIdHashes.length, 1);
  out = batch(f, null, null, null, [
    b60.completeAppealDecision(f.recs[2], detsFor(f, 2),
      adjFor(f, 2), f.appeals[0], "abstain", null),
    f.decisions[1]]);
  assert.strictEqual(out.counts.appealAbstained, 1);
  assert.strictEqual(out.counts.gateN, 2);
  assert.strictEqual(out.complete, false);
  assert.strictEqual(out.results[2].finalOutcomeKind, null);
  assert.strictEqual(out.results[2].countsTowardGateN, false);
  /* Rates over decided appeals only; null when none decided. */
  out = b60.validateAppealBatch(f.recs, f.determinations,
    f.adjudications, [], [], opts());
  assert.strictEqual(out.counts.correctionRate, null);
  assert.strictEqual(out.counts.upholdRate, null);
  assert.strictEqual(out.counts.gateN, 3);
  assert.strictEqual(out.complete, true);
  const main = batch(f);
  assert.strictEqual(main.counts.correctionRate, 0.5);
  assert.strictEqual(main.counts.upholdRate, 0.5);
});

test("B60 standing, grounds, request and window refusals", () => {
  const f = fixture();
  assert.strictEqual(appealWith(f, 2).accepted, true);
  assert.ok(appealWith(f, 2,
    { appellantId: "outsider-synthetic" }).errors.includes(
    "appellant-no-standing-not-a-checker"));
  assert.ok(appealWith(f, 2, { appellantId: adj.LOCKER })
    .errors.includes("appellant-equals-locker"));
  assert.ok(appealWith(f, 2, { appellantId: adj.GRADER })
    .errors.includes("appellant-equals-grader"));
  assert.ok(appealWith(f, 2,
    { appellantId: " Adjudicator-Synthetic " }).errors.includes(
    "appellant-equals-adjudicator"));
  ["disagreement-only", "new-evidence", "outcome-dislike"]
    .forEach(g => assert.ok(appealWith(f, 2, { grounds: g })
      .errors.includes("appeal-grounds-not-recognized"), g));
  b60.GROUNDS.forEach(g => assert.strictEqual(
    appealWith(f, 2, { grounds: g }).accepted, true, g));
  assert.ok(appealWith(f, 2, { requestedOutcome: 1 })
    .errors.includes("requested-outcome-equals-original"));
  assert.ok(appealWith(f, 2, { requestedOutcome: "abstain" })
    .errors.includes("requested-outcome-invalid"));
  assert.ok(appealWith(f, 2, { originalOutcome: 0 })
    .errors.includes("original-outcome-mismatch"));
  /* Window: strictly after final seal 2027-02-01T09:30Z,
   * inclusive deadline 2027-02-15T09:30Z (14 days). */
  assert.ok(appealWith(f, 2,
    { filedAt: "2027-02-01T09:30:00Z" }).errors.includes(
    "appeal-filed-before-final-seal"));
  assert.strictEqual(appealWith(f, 2,
    { filedAt: "2027-02-15T09:30:00Z" }).accepted, true);
  assert.ok(appealWith(f, 2,
    { filedAt: "2027-02-15T09:30:01Z" }).errors.includes(
    "appeal-filed-after-window-late"));
  assert.ok(appealWith(f, 2, { filedAt: "2027-02-03" })
    .errors.includes("filed-at-not-full-iso"));
  /* Missing/invalid window fails closed, never assumed. */
  [undefined, 0, -1, 91, 1.5, "14"].forEach(w => {
    const v = b60.validateAppeal(f.recs[2], detsFor(f, 2),
      adjFor(f, 2), f.appeals[0],
      { asOf: b60.AS_OF, graderId: adj.GRADER,
        appealWindowDays: w });
    assert.strictEqual(v.accepted, false, String(w));
    assert.ok(v.errors.includes(
      "appeal-window-days-invalid-unprovable"), String(w));
  });
});

test("B60 seal binding, tamper and content-bearing refusals", () => {
  const f = fixture();
  assert.ok(appealWith(f, 2, { determinationSha256s:
      ["0".repeat(64),
       detsFor(f, 2)[0].determinationSha256].sort() })
    .errors.includes("determination-hash-binding-mismatch"));
  assert.ok(appealWith(f, 2, { adjudicationSha256: null })
    .errors.includes("adjudication-hash-binding-mismatch"));
  const reversed = f.appeals[0].determinationSha256s
    .slice().reverse();
  assert.ok(appealWith(f, 2,
    { determinationSha256s: reversed }).errors.includes(
    "determination-hashes-not-hash-sorted"));
  /* Outcome changed after filing breaks the envelope hash. */
  const tampered = JSON.parse(JSON.stringify(f.appeals[0]));
  tampered.requestedOutcome = "void";
  assert.ok(b60.validateAppeal(f.recs[2], detsFor(f, 2),
    adjFor(f, 2), tampered, opts()).errors.includes(
    "appeal-hash-mismatch"));
  /* Content-bearing fields refused even rehashed, not echoed. */
  ["groundsText", "rationale", "passage", "newEvidence",
   "proposition"].forEach(field => {
    const a = b60.completeAppeal(f.recs[2], detsFor(f, 2),
      adjFor(f, 2),
      { appellantId: adj.CHECKER_B, requestedOutcome: 0 });
    a[field] = "synthetic content that must not ride";
    a.appealSha256 = b60.computeAppealHash(a);
    const v = b60.validateAppeal(f.recs[2], detsFor(f, 2),
      adjFor(f, 2), a, opts());
    assert.strictEqual(v.accepted, false, field);
    assert.ok(v.errors.includes(
      "content-bearing-field-refused-" + field), field);
    assert.ok(!JSON.stringify(v).includes("must not ride"));
  });
  const d = b60.completeAppealDecision(f.recs[2], detsFor(f, 2),
    adjFor(f, 2), f.appeals[0], "correct", 0);
  d.reviewerNotes = "synthetic notes that must not ride";
  d.decisionSha256 = b60.computeDecisionHash(d);
  const v = b60.validateAppealDecision(f.recs[2], detsFor(f, 2),
    adjFor(f, 2), f.appeals[0], d, opts());
  assert.ok(v.errors.includes(
    "content-bearing-field-refused-reviewerNotes"));
  assert.ok(!JSON.stringify(v).includes("must not ride"));
});

test("B60 no final outcome: abstention/unresolved/missing", () => {
  const f = fixture();
  const abstain = adj.completeAdjudication(f.recs[2],
    detsFor(f, 2), "abstain");
  const appeal = b60.completeAppeal(f.recs[2], detsFor(f, 2),
    abstain, { appellantId: adj.CHECKER_B,
      requestedOutcome: 0, originalOutcome: 1 });
  assert.ok(b60.validateAppeal(f.recs[2], detsFor(f, 2),
    abstain, appeal, opts()).errors.includes(
    "no-final-outcome-abstention-final"),
    "appeal cannot re-route a B59 abstention");
  const unresolved = b60.completeAppeal(f.recs[2], detsFor(f, 2),
    null, { appellantId: adj.CHECKER_B, requestedOutcome: 0,
      originalOutcome: 1 });
  assert.ok(b60.validateAppeal(f.recs[2], detsFor(f, 2), null,
    unresolved, opts()).errors.includes(
    "no-final-outcome-unresolved"));
  assert.ok(b60.validateAppeal(f.recs[2],
    [detsFor(f, 2)[0]], null, unresolved, opts()).errors
    .includes("no-final-outcome-missing-determinations"));
  /* Adjudication present despite agreement is refused. */
  const agreedAppeal = b60.completeAppeal(f.recs[0],
    detsFor(f, 0), f.adjudications[0],
    { appellantId: adj.CHECKER_B, requestedOutcome: 0,
      originalOutcome: 1 });
  assert.ok(b60.validateAppeal(f.recs[0], detsFor(f, 0),
    f.adjudications[0], agreedAppeal, opts()).errors.includes(
    "original-adjudication-present-despite-agreement"));
});

test("B60 reviewer independence, declarations, disposition", () => {
  const f = fixture();
  assert.strictEqual(decisionWith(f, 2, "correct", 0).accepted,
    true);
  assert.ok(decisionWith(f, 2, "correct", 0,
    { reviewerId: adj.CHECKER_B }).errors.includes(
    "reviewer-equals-appellant"));
  assert.ok(decisionWith(f, 2, "correct", 0,
    { reviewerId: adj.CHECKER_A }).errors.includes(
    "reviewer-equals-checker"));
  assert.ok(decisionWith(f, 2, "correct", 0,
    { reviewerId: " Adjudicator-Synthetic " }).errors.includes(
    "reviewer-equals-adjudicator"));
  assert.ok(decisionWith(f, 2, "correct", 0,
    { reviewerId: adj.LOCKER }).errors.includes(
    "reviewer-equals-locker"));
  assert.ok(decisionWith(f, 2, "correct", 0,
    { reviewerId: adj.GRADER }).errors.includes(
    "reviewer-equals-grader"));
  b60.DECLARATION_FIELDS.forEach(k => {
    assert.ok(decisionWith(f, 2, "correct", 0,
      { declarations: { [k]: false } }).errors.includes(
      "review-declaration-not-true-" + k), k);
    assert.ok(decisionWith(f, 2, "correct", 0,
      { declarations: { [k]: "true" } }).errors.includes(
      "review-declaration-not-true-" + k),
      k + " string is not boolean true");
  });
  assert.ok(decisionWith(f, 3, "uphold", 0).errors.includes(
    "uphold-must-not-correct-outcome"));
  assert.ok(decisionWith(f, 2, "correct", 1).errors.includes(
    "corrected-outcome-equals-original"));
  assert.ok(decisionWith(f, 2, "abstain", 0).errors.includes(
    "abstention-must-not-correct-outcome"));
  assert.ok(decisionWith(f, 2, "correct", 0,
    { ruleCitationSha256: "0".repeat(64) }).errors.includes(
    "rule-citation-hash-mismatch"));
  assert.ok(decisionWith(f, 2, "correct", 0,
    { appealSha256: "0".repeat(64) }).errors.includes(
    "appeal-hash-binding-mismatch"));
  /* A decision cannot ride an invalid appeal. */
  const badAppeal = b60.completeAppeal(f.recs[2], detsFor(f, 2),
    adjFor(f, 2), { appellantId: adj.CHECKER_B,
      grounds: "disagreement-only", requestedOutcome: 0 });
  const v = b60.validateAppealDecision(f.recs[2], detsFor(f, 2),
    adjFor(f, 2), badAppeal,
    b60.completeAppealDecision(f.recs[2], detsFor(f, 2),
      adjFor(f, 2), badAppeal, "correct", 0), opts());
  assert.strictEqual(v.accepted, false);
  assert.ok(v.errors.includes(
    "appeal-appeal-grounds-not-recognized"));
  assert.ok(b60.validateAppealDecision(f.recs[2], detsFor(f, 2),
    adjFor(f, 2), null, f.decisions[0], opts()).errors
    .includes("decision-without-accepted-appeal"));
});

test("B60 decision timing: after filing, within window", () => {
  const f = fixture();
  /* Filed 2027-02-03T09:00Z; window ends 2027-02-17T09:00Z. */
  assert.ok(decisionWith(f, 2, "correct", 0,
    { decidedAt: "2027-02-03T09:00:00Z" }).errors.includes(
    "decision-before-appeal-filed"));
  assert.strictEqual(decisionWith(f, 2, "correct", 0,
    { decidedAt: "2027-02-17T09:00:00Z" }).accepted, true);
  assert.ok(decisionWith(f, 2, "correct", 0,
    { decidedAt: "2027-02-17T09:00:01Z" }).errors.includes(
    "decision-after-window-late"));
  assert.ok(decisionWith(f, 2, "correct", 0,
    { decidedAt: "2027-02-21T09:00:00Z" }).errors.includes(
    "decided-after-asof-future-dated"));
});

test("B60 exactly once: serial appeals, reviewer-shopping", () => {
  const f = fixture();
  const secondAppeal = b60.completeAppeal(f.recs[2],
    detsFor(f, 2), adjFor(f, 2),
    { appellantId: adj.CHECKER_A, grounds: "procedural-error",
      requestedOutcome: "void",
      filedAt: "2027-02-04T09:00:00Z" });
  let out = batch(f, null, null,
    f.appeals.concat([secondAppeal]), null);
  assert.strictEqual(out.counts.appealsSubmitted, 3);
  assert.strictEqual(out.counts.appealsAccepted, 2);
  assert.strictEqual(out.counts.appealsRefused, 1);
  assert.ok(out.appealResults[2].errors.includes(
    "duplicate-appeal-refused"));
  assert.strictEqual(out.counts.gateN, 3);
  const secondDecision = b60.completeAppealDecision(f.recs[2],
    detsFor(f, 2), adjFor(f, 2), f.appeals[0], "uphold", null,
    { reviewerId: "appeal-reviewer-2-synthetic",
      decidedAt: "2027-02-06T09:00:00Z" });
  out = batch(f, null, null, null,
    f.decisions.concat([secondDecision]));
  assert.strictEqual(out.counts.decisionsRefused, 1);
  assert.ok(out.decisionResults[2].errors.includes(
    "duplicate-appeal-decision-refused"));
  /* Abstention is final: no second reviewer. */
  out = batch(f, null, null, null, [
    b60.completeAppealDecision(f.recs[2], detsFor(f, 2),
      adjFor(f, 2), f.appeals[0], "abstain", null),
    f.decisions[1],
    b60.completeAppealDecision(f.recs[2], detsFor(f, 2),
      adjFor(f, 2), f.appeals[0], "correct", 0,
      { reviewerId: "appeal-reviewer-2-synthetic",
        decidedAt: "2027-02-06T09:00:00Z" })]);
  assert.strictEqual(out.counts.decisionsAccepted, 2);
  assert.strictEqual(out.counts.decisionsRefused, 1);
  assert.strictEqual(out.counts.appealAbstained, 1);
  assert.strictEqual(out.counts.gateN, 2);
  /* Corrected filings after refused ones: accepted, counted. */
  const badAppeal = b60.completeAppeal(f.recs[2], detsFor(f, 2),
    adjFor(f, 2), { appellantId: adj.CHECKER_B,
      grounds: "disagreement-only", requestedOutcome: 0 });
  let v = b60.validateAppeal(f.recs[2], detsFor(f, 2),
    adjFor(f, 2), f.appeals[0],
    Object.assign(opts(), { existingAppeals: [badAppeal] }));
  assert.strictEqual(v.accepted, true, JSON.stringify(v.errors));
  assert.strictEqual(v.priorRefusedAttempts, 1);
  const badDecision = b60.completeAppealDecision(f.recs[2],
    detsFor(f, 2), adjFor(f, 2), f.appeals[0], "correct", 0,
    { declarations: { blindToCheckerIdentities: false } });
  v = b60.validateAppealDecision(f.recs[2], detsFor(f, 2),
    adjFor(f, 2), f.appeals[0], f.decisions[0],
    Object.assign(opts(), { existingDecisions: [badDecision] }));
  assert.strictEqual(v.accepted, true, JSON.stringify(v.errors));
  assert.strictEqual(v.priorRefusedAttempts, 1);
});

test("B60 batch: selective, orphan appeal/decision", () => {
  const f = fixture();
  let out = b60.validateAppealBatch(f.recs, detsFor(f, 0), [],
    [], [], opts());
  assert.strictEqual(out.counts.missingDue, 4);
  assert.strictEqual(out.counts.gateN, 1);
  assert.strictEqual(out.selectiveExclusion, true);
  assert.strictEqual(out.gateClaimBlocked, true);
  const orphanAppeal = b60.completeAppeal(f.recs[2],
    detsFor(f, 2), adjFor(f, 2),
    { appellantId: adj.CHECKER_B, requestedOutcome: 0,
      predictionId: "b60-unknown-1" });
  out = batch(f, null, null, f.appeals.concat([orphanAppeal]),
    null);
  assert.strictEqual(out.counts.orphanAppeals, 1);
  assert.strictEqual(out.counts.gateN, 3);
  assert.strictEqual(out.gateClaimBlocked, true);
  const orphanDecision = b60.completeAppealDecision(f.recs[2],
    detsFor(f, 2), adjFor(f, 2), f.appeals[0], "correct", 0,
    { predictionId: "b60-unknown-1" });
  out = batch(f, null, null, null,
    f.decisions.concat([orphanDecision]));
  assert.strictEqual(out.counts.orphanDecisions, 1);
  assert.strictEqual(out.gateClaimBlocked, true);
});

test("B60 honesty pins: synthetic only, counts/hashes output", () => {
  const out = b60.simulate();
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  assert.strictEqual(out.summary.allPassed, true,
    JSON.stringify(out.scenarios.filter(s => !s.pass)));
  assert.strictEqual(out.summary.total, 47);
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.verified, false);
  assert.strictEqual(out.resolvedReal, false);
  assert.strictEqual(out.gatePass, false);
  assert.strictEqual(out.ratingChange, false);
  assert.strictEqual(out.correctionProven, false);
  assert.strictEqual(out.realState.resolvedN, 0);
  assert.strictEqual(out.realState.cohort, "51/60");
  assert.strictEqual(out.realState.queuePending, 60);
  assert.strictEqual(out.realState.labellersSecured, false);
  assert.strictEqual(out.realState.gateB, "FAIL/BLOCKED");
  assert.strictEqual(out.realState.rating, "3.8/5 frozen");
  const serialized = JSON.stringify(out);
  ["b57-doc-1", "b57-doc-3", "checker-a-synthetic",
   "checker-b-synthetic", "adjudicator-synthetic",
   "appeal-reviewer-synthetic", "locker-synthetic",
   "grader-synthetic", "example.test", "measured value",
   "synthetic-grounds-evidence"]
    .forEach(s => assert.ok(!serialized.includes(s),
      "no echo of: " + s));
  assert.deepStrictEqual(b60.simulate(), out, "deterministic");
  const f = fixture();
  const snapshot = JSON.stringify({ d: f.determinations,
    a: f.adjudications, ap: f.appeals, de: f.decisions });
  batch(f);
  assert.strictEqual(JSON.stringify({ d: f.determinations,
    a: f.adjudications, ap: f.appeals, de: f.decisions }),
    snapshot, "inputs never mutated");
});

test("B60 CLI simulate exit codes honest, no write mode", () => {
  const tool = path.join(__dirname, "..", "tools",
    "resolution-appeal-correction-dry-run.js");
  let run = spawnSync(process.execPath, [tool, "simulate"],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 0, run.stderr);
  const out = JSON.parse(run.stdout);
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  assert.strictEqual(out.summary.total, 47);
  assert.ok(!run.stdout.includes("checker-a-synthetic"));
  assert.ok(!run.stdout.includes("appeal-reviewer-synthetic"));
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

test("B60 doc pins append-only, partition and frozen state", () => {
  assert.match(doc,
    /Nothing is resolved or corrected by this milestone/);
  assert.match(doc, /append-only/);
  assert.match(doc, /original\s+seals are never edited/);
  assert.match(doc, /uphold is not truth/i);
  assert.match(doc, /correction is not proof/i);
  assert.match(doc, /only one of the two checkers may appeal/);
  assert.match(doc, /mere disagreement and new evidence/i);
  assert.match(doc, /ba5550694cb6/);
  assert.match(doc,
    /ba5550694cb6806e03cbeee036082b7fb92f6e7bf0fe326ef3a279e266a0552a/);
  assert.match(doc,
    /f1a2ec10317f65a5ba0d893a64482dec3f89a710aab1e17853ba713fc9a07533/);
  assert.match(doc, /due 5 = 0 missing \+ 0 original-unresolved/);
  assert.match(doc, /correction\s+1\/2 = 0\.5/);
  assert.match(doc, /gate N = 3, pre-appeal gate N = 3/);
  assert.match(doc, /counted nowhere/);
  assert.match(doc, /exactly\s+once/);
  assert.match(doc, /workspace-only \(never\s+committed\)/i);
  assert.match(doc, /counts and\s+hashes only/);
  assert.match(doc, /resolved N=0/);
  assert.match(doc, /cohort 51\/60/);
  assert.match(doc, /labellers unsecured/);
  assert.match(doc, /Gate B FAIL\/BLOCKED/);
  assert.match(doc, /3\.8\/5\*\* frozen/);
  assert.match(doc,
    /same-model work is not\s+independent verification/i);
  assert.match(doc, /owner\s+decisions/i);
  assert.match(doc, /whether appeals exist/i);
});
