"use strict";
/* B27 synthetic fixtures only: no real ledger or cohort content is
 * read here. Dates mirror the first executed checks in
 * docs/gate-b-readiness-b26.md (2027-01-05, 2027-01-06,
 * 2027-01-18); propositions are invented for the test. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const pkt = require("../tools/resolution-check-packet.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/resolution-check-packet-b27.md"), "utf8");
const NOW = "2026-12-26T22:30:00Z";

function draft(over) {
  const passage = "Primary source states the measured value and reporting date";
  return Object.assign({
    id: "pred-b27-1",
    proposition: "Measured value exceeds 10 by the deadline date",
    resolutionTest: "Official dataset value exceeds 10; tie at exactly 10 counts false",
    sourceOfTruth: "Official dataset first release",
    deadline: "2027-01-05T00:00:00Z", timezone: "UTC",
    tieRule: "a tie is void and unscored",
    voidRule: "void only if dataset discontinued before deadline",
    subject: "science", probability: 0.7, comparatorProbability: 0.5,
    counterSearch: "Searched for contradicting primary measurements; none found",
    independenceRoots: ["official-dataset"], notAlreadyResolved: true,
    duplicateCheck: "passed",
    evidence: [{ passage, source: "Official dataset",
      url: "https://example.test/data", retrievedAt: "2026-12-26T12:00:00Z",
      locator: "table 1", passageSha256: ce.passageHash(passage) }],
  }, over || {});
}
function januaryRecords() {
  const drafts = [
    draft({ id: "b27-jan05", proposition: "Alpha value exceeds 10 by deadline",
      deadline: "2027-01-05T00:00:00Z" }),
    draft({ id: "b27-jan06", proposition: "Beta value exceeds 10 by deadline",
      deadline: "2027-01-06T12:00:00Z" }),
    draft({ id: "b27-jan18", proposition: "Gamma value exceeds 10 by deadline",
      deadline: "2027-01-18T15:00:00Z" }),
  ];
  const recs = []; let prev = "GENESIS";
  for (const d of drafts) {
    const r = pl.lockPrediction(d, prev, { now: NOW });
    recs.push(r); prev = r.hash;
  }
  return recs;
}
function completeCheck(r, over) {
  return Object.assign({
    predictionId: r.id, outcome: 1, executedCheck: true,
    recordHash: r.hash, resolvedAt: "2027-01-19T09:00:00Z",
    checkedBy: "operator", checkSource: "Official dataset first release",
    sourceLocator: "https://example.test/data release table 1",
    sourceRetrievedAt: "2027-01-19T08:30:00Z",
    outcomeEvidence: "Dataset first release reports value 12 for the period",
    resolutionRuleCitation: r.resolutionTest,
  }, over || {});
}

test("B27 as-of before due: nothing resolvable, Jan checks are preview only", () => {
  const recs = januaryRecords();
  const before = JSON.stringify(recs);
  const p = pkt.buildCheckPacket(recs,
    { asOf: "2026-12-27", dueThrough: "2027-01-18" });
  assert.strictEqual(p.ok, true, p.errors.join("; "));
  assert.strictEqual(p.counts.resolvable, 0);
  assert.deepStrictEqual(p.resolvable, []);
  assert.deepStrictEqual(p.preview.map(i => i.id),
    ["b27-jan05", "b27-jan06", "b27-jan18"]);
  assert.ok(p.preview.every(i => i.resolvable === false &&
    i.status === "preview-not-yet-due"));
  assert.strictEqual(p.nextDueDate, "2027-01-05T00:00:00.000Z");
  const first = p.preview[0];
  assert.strictEqual(first.lockedFields.sourceOfTruth,
    "Official dataset first release");
  assert.strictEqual(first.lockedFields.voidRule, recs[0].voidRule);
  assert.strictEqual(first.lockedFields.tieRule, recs[0].tieRule);
  assert.deepStrictEqual(first.outcomeOptions, [0, 1, "void", "tie"]);
  assert.ok(first.requiredCheckFields.includes("outcomeEvidence"));
  assert.match(first.ruleCitationRequired.void, /locked voidRule exactly/);
  assert.ok(first.refusals.some(s => /early resolution/.test(s)));
  assert.ok(first.refusals.some(s => /duplicate resolution/.test(s)));
  assert.match(first.selectiveExclusionWarning, /selective exclusion refused/i);
  assert.strictEqual(JSON.stringify(recs), before, "inputs unmutated");
  assert.deepStrictEqual(
    pkt.buildCheckPacket(recs, { asOf: "2026-12-27", dueThrough: "2027-01-18" }),
    p, "same inputs produce the identical packet");
  /* Without a window there is no preview and still nothing resolvable. */
  const bare = pkt.buildCheckPacket(recs, { asOf: "2027-01-04" });
  assert.strictEqual(bare.counts.resolvable, 0);
  assert.strictEqual(bare.counts.preview, 0);
  assert.strictEqual(bare.counts.upcoming, 3);
});

test("B27 due records get resolvable instructions; due outside window is never hidden", () => {
  const recs = januaryRecords();
  const p = pkt.buildCheckPacket(recs,
    { asOf: "2027-01-06", dueThrough: "2027-01-18" });
  assert.deepStrictEqual(p.resolvable.map(i => i.id),
    ["b27-jan05", "b27-jan06"]);
  assert.deepStrictEqual(p.preview.map(i => i.id), ["b27-jan18"]);
  assert.strictEqual(p.counts.due, 2);
  const narrow = pkt.buildCheckPacket(recs,
    { asOf: "2027-01-20", dueThrough: "2027-01-06" });
  assert.deepStrictEqual(narrow.resolvable.map(i => i.id),
    ["b27-jan05", "b27-jan06"]);
  assert.deepStrictEqual(narrow.dueOutsideWindow.map(e => e.id),
    ["b27-jan18"], "due record outside the window stays listed");
  assert.ok(narrow.warnings.some(s => /unresolved-due/.test(s)));
  /* Backdated as-of refused; packet computed at the floor. */
  const hidden = pkt.buildCheckPacket(recs,
    { asOf: "2027-01-01", now: "2027-01-20T00:00:00Z" });
  assert.strictEqual(hidden.ok, false);
  assert.strictEqual(hidden.refusedBackdatedAsOf, true);
  assert.strictEqual(hidden.counts.resolvable, 3,
    "backdating cannot hide due records");
  assert.strictEqual(pkt.buildCheckPacket(recs, {}).ok, false,
    "explicit asOf required");
});

test("B27 incomplete check refused and never counted", () => {
  const recs = januaryRecords();
  const r = recs[0];
  const omissions = ["checkSource", "sourceLocator", "sourceRetrievedAt",
    "outcomeEvidence", "checkedBy", "resolutionRuleCitation",
    "recordHash", "resolvedAt", "predictionId"];
  for (const field of omissions) {
    const c = completeCheck(r); delete c[field];
    const v = pkt.validateCheckRecord(r, c, { asOf: "2027-01-19" });
    assert.strictEqual(v.accepted, false, field + " omitted must refuse");
    assert.strictEqual(v.countsTowardGateN, false);
    assert.strictEqual(v.accounted, false);
    assert.strictEqual(v.resolution, null);
  }
  const notExecuted = pkt.validateCheckRecord(r,
    completeCheck(r, { executedCheck: false }), { asOf: "2027-01-19" });
  assert.match(notExecuted.errors.join("; "), /executedCheck must be true/);
  const wrongHash = pkt.validateCheckRecord(r,
    completeCheck(r, { recordHash: "0".repeat(64) }),
    { asOf: "2027-01-19" });
  assert.match(wrongHash.errors.join("; "), /locked record hash/);
  const wrongRule = pkt.validateCheckRecord(r,
    completeCheck(r, { resolutionRuleCitation: "value looked high enough" }),
    { asOf: "2027-01-19" });
  assert.match(wrongRule.errors.join("; "), /locked resolutionTest exactly/);
  const excluded = pkt.validateCheckRecord(r,
    completeCheck(r, { excluded: true }), { asOf: "2027-01-19" });
  assert.match(excluded.errors.join("; "), /exclusion is not a check outcome/);
  assert.strictEqual(
    pkt.validateCheckRecord(r, completeCheck(r), {}).accepted, false,
    "explicit asOf required");
});

test("B27 void without locked-rule citation refused; complete void accounted, never gate N", () => {
  const recs = januaryRecords();
  const r = recs[0];
  const base = completeCheck(r, { outcome: "void" });
  delete base.resolutionRuleCitation;
  let v = pkt.validateCheckRecord(r, base, { asOf: "2027-01-19" });
  assert.strictEqual(v.accepted, false);
  assert.match(v.errors.join("; "), /cite the locked voidRule exactly/);
  assert.strictEqual(v.countsTowardGateN, false);
  v = pkt.validateCheckRecord(r, Object.assign({}, base, {
    ruleCitation: "void because the outcome looked bad",
    ruleConditionEvidence: "Dataset discontinued before deadline per notice",
  }), { asOf: "2027-01-19" });
  assert.strictEqual(v.accepted, false, "invented citation refused");
  v = pkt.validateCheckRecord(r, Object.assign({}, base, {
    ruleCitation: r.voidRule,
  }), { asOf: "2027-01-19" });
  assert.strictEqual(v.accepted, false,
    "citation without condition evidence refused");
  v = pkt.validateCheckRecord(r, Object.assign({}, base, {
    ruleCitation: r.voidRule,
    ruleConditionEvidence: "Dataset discontinued on 2027-01-03 per official notice",
  }), { asOf: "2027-01-19" });
  assert.strictEqual(v.accepted, true, v.errors.join("; "));
  assert.strictEqual(v.accounted, true);
  assert.strictEqual(v.countsTowardGateN, false,
    "void never inflates gate N");
  /* Complete tie: same citation discipline, accounted only. */
  const tie = completeCheck(r, { outcome: "tie",
    ruleCitation: r.tieRule,
    ruleConditionEvidence: "Dataset reports value exactly 10 at deadline" });
  delete tie.resolutionRuleCitation;
  v = pkt.validateCheckRecord(r, tie, { asOf: "2027-01-19" });
  assert.strictEqual(v.accepted, true, v.errors.join("; "));
  assert.strictEqual(v.countsTowardGateN, false);
  /* A locked rule that forbids void cannot be borrowed post-hoc. */
  const noVoid = pl.lockPrediction(draft({ id: "b27-novoid",
    proposition: "Delta value exceeds 10 by deadline",
    voidRule: "void is forbidden; always resolve binary at deadline" }),
    "GENESIS", { now: NOW });
  const c = completeCheck(noVoid, { outcome: "void",
    ruleCitation: noVoid.voidRule,
    ruleConditionEvidence: "Dataset discontinued before deadline per notice" });
  delete c.resolutionRuleCitation;
  v = pkt.validateCheckRecord(noVoid, c, { asOf: "2027-01-19" });
  assert.strictEqual(v.accepted, false);
  assert.match(v.errors.join("; "), /does not authorize/);
});

test("B27 complete binary check accepted as countable only, feeds frozen scorer", () => {
  const recs = januaryRecords();
  const v = pkt.validateCheckRecord(recs[0], completeCheck(recs[0]),
    { asOf: "2027-01-19" });
  assert.strictEqual(v.accepted, true, v.errors.join("; "));
  assert.strictEqual(v.countsTowardGateN, true);
  assert.strictEqual(v.outcomeKind, "binary");
  assert.match(v.interpretation, /countable toward gate N only/);
  const scored = pl.scoreResolved([recs[0]],
    { [recs[0].id]: v.resolution }, { now: "2027-01-19T10:00:00Z" });
  assert.strictEqual(scored.n, 1, "validated check is scoreResolved-shaped");
  const zero = pkt.validateCheckRecord(recs[1],
    completeCheck(recs[1], { outcome: 0 }), { asOf: "2027-01-19" });
  assert.strictEqual(zero.accepted, true);
  assert.strictEqual(zero.countsTowardGateN, true);
});

test("B27 early and future-dated checks refused", () => {
  const recs = januaryRecords();
  const r = recs[2]; /* deadline 2027-01-18T15:00:00Z */
  let v = pkt.validateCheckRecord(r, completeCheck(r, {
    resolvedAt: "2027-01-18T14:00:00Z",
    sourceRetrievedAt: "2027-01-18T13:30:00Z",
    earlyResolutionEvidence:
      "Outcome already mathematically certain before the deadline",
  }), { asOf: "2027-01-19" });
  assert.strictEqual(v.accepted, false);
  assert.match(v.errors.join("; "), /early resolution refused/i);
  v = pkt.validateCheckRecord(r, completeCheck(r, {
    sourceRetrievedAt: "2027-01-17T09:00:00Z",
  }), { asOf: "2027-01-19" });
  assert.strictEqual(v.accepted, false,
    "evidence retrieved before deadline refused");
  v = pkt.validateCheckRecord(r, completeCheck(r, {
    resolvedAt: "2027-01-25T09:00:00Z",
    sourceRetrievedAt: "2027-01-25T08:30:00Z",
  }), { asOf: "2027-01-19" });
  assert.strictEqual(v.accepted, false);
  assert.match(v.errors.join("; "), /future-dated/);
});

test("B27 duplicate resolution refused; refused attempt does not block a corrected check", () => {
  const recs = januaryRecords();
  const r = recs[0];
  const first = completeCheck(r);
  const second = completeCheck(r, { outcome: 0 });
  const v = pkt.validateCheckRecord(r, second,
    { asOf: "2027-01-19", existingChecks: [first] });
  assert.strictEqual(v.accepted, false);
  assert.match(v.errors.join("; "), /duplicate resolution refused/i);
  const batch = pkt.validateCheckBatch(recs, [first, second],
    { asOf: "2027-01-19" });
  assert.strictEqual(batch.counts.accepted, 1);
  assert.strictEqual(batch.counts.refused, 1);
  assert.strictEqual(batch.counts.countsTowardGateN, 1,
    "duplicate never double-counts");
  const incomplete = completeCheck(r); delete incomplete.checkSource;
  const corrected = pkt.validateCheckRecord(r, first,
    { asOf: "2027-01-19", existingChecks: [incomplete] });
  assert.strictEqual(corrected.accepted, true, corrected.errors.join("; "));
  assert.ok(corrected.warnings.some(s => /prior refused attempt/.test(s)));
  /* Packet view: accepted check removes the record from resolvable. */
  const p = pkt.buildCheckPacket(recs,
    { asOf: "2027-01-19", existingChecks: [first] });
  assert.deepStrictEqual(p.alreadyChecked.map(e => e.id), ["b27-jan05"]);
  assert.deepStrictEqual(p.resolvable.map(i => i.id),
    ["b27-jan06", "b27-jan18"]);
  assert.strictEqual(p.counts.due, 3);
});

test("B27 batch selective exclusion blocks gate claim; full accounting completes", () => {
  const recs = januaryRecords();
  const partial = pkt.validateCheckBatch(recs, [completeCheck(recs[0])],
    { asOf: "2027-01-19" });
  assert.strictEqual(partial.counts.countsTowardGateN, 1);
  assert.strictEqual(partial.complete, false);
  assert.strictEqual(partial.gateClaimBlocked, true);
  assert.deepStrictEqual(partial.missingDueIds, ["b27-jan06", "b27-jan18"]);
  assert.ok(partial.warnings.some(s => /selective exclusion refused/i.test(s)));
  const voidCheck = completeCheck(recs[2], { outcome: "void",
    ruleCitation: recs[2].voidRule,
    ruleConditionEvidence: "Dataset discontinued before deadline per notice" });
  delete voidCheck.resolutionRuleCitation;
  const full = pkt.validateCheckBatch(recs,
    [completeCheck(recs[0]), completeCheck(recs[1], { outcome: 0 }),
      voidCheck],
    { asOf: "2027-01-19" });
  assert.strictEqual(full.ok, true, full.errors.join("; "));
  assert.strictEqual(full.complete, true);
  assert.strictEqual(full.gateClaimBlocked, false);
  assert.strictEqual(full.counts.countsTowardGateN, 2);
  assert.strictEqual(full.counts.voidTie, 1);
  /* A disclosed refused attempt corrected in-batch: complete and
   * not gate-blocked, but ok stays false so it cannot pass silently. */
  const incomplete = completeCheck(recs[0]); delete incomplete.checkSource;
  const correctedBatch = pkt.validateCheckBatch(recs,
    [incomplete, completeCheck(recs[0]), completeCheck(recs[1]), voidCheck],
    { asOf: "2027-01-19" });
  assert.strictEqual(correctedBatch.complete, true);
  assert.strictEqual(correctedBatch.gateClaimBlocked, false);
  assert.strictEqual(correctedBatch.ok, false);
  assert.strictEqual(correctedBatch.counts.refused, 1);
  const orphan = pkt.validateCheckBatch(recs,
    [completeCheck(recs[0], { predictionId: "no-such-id" })],
    { asOf: "2027-01-19" });
  assert.strictEqual(orphan.counts.refused, 1);
  assert.strictEqual(orphan.counts.countsTowardGateN, 0);
  const tampered = [Object.assign({}, recs[0], { probability: 0.99 })];
  const badBatch = pkt.validateCheckBatch(tampered,
    [completeCheck(tampered[0])], { asOf: "2027-01-19" });
  assert.strictEqual(badBatch.ledgerVerified, false);
  assert.strictEqual(badBatch.counts.countsTowardGateN, 0);
  const badPacket = pkt.buildCheckPacket(tampered, { asOf: "2027-01-19" });
  assert.strictEqual(badPacket.ok, false);
  assert.strictEqual(badPacket.counts.resolvable, 0,
    "unverified ledger yields no resolvable instruction");
});

test("B27 CLI packet/validate over synthetic input, exit codes honest", () => {
  const recs = januaryRecords();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b27-"));
  const tool = path.join(__dirname, "..", "tools",
    "resolution-check-packet.js");
  const packetFile = path.join(dir, "packet.json");
  fs.writeFileSync(packetFile, JSON.stringify(
    { records: recs, asOf: "2026-12-27", dueThrough: "2027-01-18" }));
  let run = spawnSync(process.execPath, [tool, "packet", packetFile],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 0, run.stderr);
  const p = JSON.parse(run.stdout);
  assert.strictEqual(p.counts.resolvable, 0);
  assert.strictEqual(p.counts.preview, 3);
  const validateFile = path.join(dir, "validate.json");
  fs.writeFileSync(validateFile, JSON.stringify(
    { records: recs, checks: [completeCheck(recs[0])],
      asOf: "2027-01-19" }));
  run = spawnSync(process.execPath, [tool, "validate", validateFile],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 1,
    "incomplete due accounting exits non-zero");
  const b = JSON.parse(run.stdout);
  assert.strictEqual(b.complete, false);
  assert.strictEqual(b.counts.countsTowardGateN, 1);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("B27 doc pins counts, first-check dates, refusals and frozen rating", () => {
  assert.match(doc, /58 eligible locked predictions,\s+resolved N=0/);
  assert.match(doc, /cohort 45\/60 \(counts only/);
  assert.match(doc, /rating \*\*3\.8\/5\*\* frozen/);
  assert.match(doc, /2027-01-05/);
  assert.match(doc, /2027-01-06/);
  assert.match(doc, /2027-01-18/);
  assert.match(doc, /nothing is resolvable before its deadline/);
  assert.match(doc, /early resolution refused/i);
  assert.match(doc, /duplicate resolution refused/i);
  assert.match(doc, /selective exclusion refused/i);
  assert.match(doc, /never counts toward\s+gate N/);
  assert.match(doc, /synthetic fixtures\s+only/);
  assert.match(doc, /same-model work is not independent verification/i);
  assert.ok(!/gate(20|50) (is )?(met|reached|achieved)/i.test(doc));
});
