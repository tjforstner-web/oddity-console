"use strict";
/* B66 synthetic/counts-only fixtures: no claim or cohort
 * content is read here (documented counts only: suite
 * 1630/1630, 21 pages, 6 A6 duplicate pairs, A6/A7/A8/A59/
 * remote-confirm/deploy owner legs open). */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const b66 = require("../tools/gate-a-verdict-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/gate-a-verdict-b66.md"), "utf8");
const clone = v => JSON.parse(JSON.stringify(v));

test("B66 simulate: all scenarios, honesty pins, determinism", () => {
  const out = b66.simulate();
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  for (const k of ["verified", "gatePass", "ratingChange",
      "deployAuthorized", "independenceProven"])
    assert.strictEqual(out[k], false, k + " pinned false");
  assert.match(out.notice, /SYNTHETIC/);
  assert.match(out.gateA, /CONDITIONAL FAIL/);
  assert.match(out.rating, /3\.8\/5 frozen/);
  assert.strictEqual(out.summary.allPassed, true,
    JSON.stringify(out.scenarios.filter(s => !s.pass)));
  assert.strictEqual(out.summary.total, 74);
  assert.deepStrictEqual(b66.simulate(), out);
  assert.ok(!/BARROW/.test(JSON.stringify(out)));
});

test("B66 hand-verified full-pass arithmetic", () => {
  /* Independent hand computation, not via the tool:
   * legs 5 evidence + 6 owner = 11. Suite 1630 passed +
   * 0 failed = 1630 total, meeting suitePassMin 1630
   * exactly; release audit 24 checks >= 20, 0 findings.
   * Four check legs 4/4 each = 16/16 checks. CSP 21/21
   * pages; accessibility 21 pages; owner approvals
   * 6 legs x 1/1 = 6/6, unresolved 6 x 0 = 0. */
  assert.strictEqual(5 + 6, 11);
  assert.strictEqual(1630 + 0, 1630);
  assert.ok(1630 >= 1630 && 24 >= 20);
  assert.strictEqual(4 * 4, 16);
  assert.strictEqual(21 - 21, 0);
  assert.strictEqual(6 * 1, 6);
  assert.strictEqual(6 * 0, 0);
  const out = b66.evaluateVerdict(b66.buildRecord({
    claimedGateVerdict: "SYNTHETIC-ALL-LEGS-MET" }));
  assert.strictEqual(out.gateVerdict, "SYNTHETIC-ALL-LEGS-MET");
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  assert.deepStrictEqual(out.failedLegs, []);
  assert.deepStrictEqual(out.blockedLegs, []);
  assert.strictEqual(b66.LEGS.length, 11);
  for (const k of b66.LEGS)
    assert.strictEqual(out.legs[k].status, "PASS-SYNTHETIC", k);
  assert.strictEqual(
    out.legs.releaseAuditSuite.metrics.testsPassed, 1630);
  assert.strictEqual(
    out.legs.releaseAuditSuite.metrics.auditChecks, 24);
  assert.strictEqual(out.legs.securityCsp.metrics.cspPages, 21);
  assert.strictEqual(
    out.legs.accessibilityStaticAudits.metrics.pagesAudited, 21);
  for (const k of ["verified", "gatePass", "ratingChange",
      "deployAuthorized"])
    assert.strictEqual(out[k], false, k + " pinned false even " +
      "when all synthetic legs met");
});

test("B66 real state is CONDITIONAL FAIL, blockers named", () => {
  const out = b66.evaluateVerdict(b66.realStateRecord());
  assert.strictEqual(out.gateVerdict, "CONDITIONAL FAIL");
  assert.deepStrictEqual(out.failedLegs, []);
  assert.deepStrictEqual(out.blockedLegs, b66.LEGS);
  assert.deepStrictEqual(out.evidenceBlockedLegs,
    b66.EVIDENCE_LEGS);
  assert.deepStrictEqual(out.ownerBlockedLegs, b66.OWNER_LEGS);
  const blockers = out.namedBlockers.join("\n");
  assert.match(blockers, /A6 legacy React #418/);
  assert.match(blockers, /A7 external ledger anchoring/);
  assert.match(blockers, /A8 physical-device UAT/);
  assert.match(blockers, /A59 browser-download approval/);
  assert.match(blockers, /remote-confirm UNVERIFIED/);
  assert.match(blockers, /deploy go\/no-go/);
  assert.match(blockers, /silence is not go/);
  assert.match(out.legs.releaseAuditSuite.reasons.join(" "),
    /counts alone never pass/);
  assert.strictEqual(
    out.legs.releaseAuditSuite.metrics.testsPassed, 1630);
  assert.strictEqual(
    out.legs.ownerA6ReactRoutes.metrics.unresolvedCount, 6);
  assert.strictEqual(
    out.legs.ownerA8PhysicalUat.metrics.unresolvedCount, 3);
  assert.strictEqual(out.gatePass, false);
  assert.strictEqual(out.deployAuthorized, false);
});

test("B66 non-compensatory: any one leg down blocks overall", () => {
  const happy = b66.buildRecord({});
  for (const k of b66.LEGS) {
    const r = clone(happy);
    r.legs[k] = null;
    b66.resealAll(r);
    const out = b66.evaluateVerdict(r);
    assert.strictEqual(out.gateVerdict, "CONDITIONAL FAIL", k);
    assert.ok(out.blockedLegs.indexOf(k) >= 0, k + " named");
    assert.strictEqual(out.nonCompensatory, true);
  }
  /* Ten perfect legs cannot compensate one open owner leg,
   * and one failed leg hard-fails the whole verdict. */
  const open = clone(happy);
  open.legs.ownerDeployGoNoGo.decisionState = "pending-owner";
  open.legs.ownerDeployGoNoGo.approvalsRecorded = 0;
  open.legs.ownerDeployGoNoGo.claimedApprovalsRecorded = 0;
  b66.resealAll(open);
  const openOut = b66.evaluateVerdict(open);
  assert.strictEqual(openOut.gateVerdict, "CONDITIONAL FAIL");
  assert.deepStrictEqual(openOut.ownerBlockedLegs,
    ["ownerDeployGoNoGo"]);
  const failed = clone(happy);
  failed.legs.securityCsp.unsafeDirectives = 1;
  b66.resealAll(failed);
  const failedOut = b66.evaluateVerdict(failed);
  assert.strictEqual(failedOut.gateVerdict, "FAIL/BLOCKED");
  assert.deepStrictEqual(failedOut.failedLegs, ["securityCsp"]);
});

test("B66 weakened bars / content / honesty refused resealed", () => {
  const happy = b66.buildRecord({});
  const cases = [
    [r => { r.bars.suitePassMin = 1629; },
      /weakened bar refused/],
    [r => { r.bars.ownerLegsRequired = 5; },
      /weakened bar refused/],
    [r => { r.bars.accessibilityPagesMin = 20; },
      /weakened bar refused/],
    [r => { r.bars.auditFindingsMax = 1; },
      /weakened bar refused/],
    [r => { r.bars.unsafeDirectivesMax = 1; },
      /weakened bar refused/],
    [r => { r.legs.frontDoorIdentity.text = "x"; },
      /content-bearing field/],
    [r => { r.gatePass = true; }, /honesty claim/],
    [r => { r.legs.ownerDeployGoNoGo.deployAuthorized = true; },
      /honesty claim/],
    [r => { r.claimedGateVerdict = "PASS"; },
      /vocabulary is capped/],
    [r => { r.claimedGateVerdict = "VERIFIED"; },
      /vocabulary is capped/],
    [r => { r.synthetic = false; }, /non-synthetic/],
  ];
  for (const [fn, re] of cases) {
    const r = clone(happy);
    fn(r);
    b66.resealAll(r);
    assert.throws(() => b66.evaluateVerdict(r), re);
  }
  const tampered = clone(happy);
  tampered.legs.releaseAuditSuite.testsPassed = 2000;
  assert.throws(() => b66.evaluateVerdict(tampered),
    /legHash mismatch/);
});

test("B66 selective exclusion, stale go, remote mismatch fail", () => {
  const happy = b66.buildRecord({});
  const cases = [
    [r => { r.legs.releaseAuditSuite.testsTotal = 1629; },
      "releaseAuditSuite"],
    [r => { r.legs.accessibilityStaticAudits.checksPassed = 5;
      r.legs.accessibilityStaticAudits
        .claimedChecksPassed = 5; },
      "accessibilityStaticAudits"],
    [r => { r.legs.ownerA7LedgerAnchoring
        .approvalsRecorded = 2;
      r.legs.ownerA7LedgerAnchoring
        .claimedApprovalsRecorded = 2; },
      "ownerA7LedgerAnchoring"],
    [r => { r.legs.ownerRemoteConfirm.remoteHeadHash =
        b66.hashOf("synthetic", "other-head"); },
      "ownerRemoteConfirm"],
  ];
  for (const [fn, leg] of cases) {
    const r = clone(happy);
    fn(r);
    b66.resealAll(r);
    const out = b66.evaluateVerdict(r);
    assert.strictEqual(out.legs[leg].status, "FAIL", leg);
    assert.strictEqual(out.gateVerdict, "FAIL/BLOCKED");
  }
  /* Edit after a synthetic go, reseal only that leg: the
   * stale go no longer binds the candidate. */
  const stale = clone(happy);
  stale.legs.securityCsp.checksPassed = 5;
  stale.legs.securityCsp.checksTotal = 5;
  stale.legs.securityCsp.claimedChecksPassed = 5;
  stale.legs.securityCsp = b66.sealLeg(stale.legs.securityCsp);
  const staleOut = b66.evaluateVerdict(stale);
  assert.strictEqual(staleOut.legs.ownerDeployGoNoGo.status,
    "FAIL");
  assert.match(
    staleOut.legs.ownerDeployGoNoGo.reasons.join(" "),
    /stale go/);
  const r = clone(happy);
  r.claimedGateVerdict = "CONDITIONAL FAIL";
  const out = b66.evaluateVerdict(r);
  assert.strictEqual(out.verdict, "FAIL-DISCREPANCY");
  assert.ok(out.discrepancies.some(d =>
    d.metric === "claimedGateVerdict"));
});

test("B66 counts alone never pass any leg", () => {
  const happy = b66.buildRecord({});
  for (const k of b66.LEGS) {
    const r = clone(happy);
    r.legs[k].evidenceHash = null;
    b66.resealAll(r);
    const out = b66.evaluateVerdict(r);
    assert.strictEqual(out.legs[k].status, "BLOCKED", k);
    assert.match(out.legs[k].reasons.join(" "),
      /counts alone never pass/, k);
    assert.notStrictEqual(out.gateVerdict,
      "SYNTHETIC-ALL-LEGS-MET", k);
  }
});

test("B66 CLI simulate exits 0; doc states conditional state",
  () => {
  const res = spawnSync(process.execPath,
    [path.join(__dirname, "..", "tools",
      "gate-a-verdict-dry-run.js"), "simulate"],
    { encoding: "utf8" });
  assert.strictEqual(res.status, 0, res.stderr);
  const out = JSON.parse(res.stdout);
  assert.strictEqual(out.summary.allPassed, true);
  assert.strictEqual(out.summary.total, 74);
  assert.match(doc, /Gate A CONDITIONAL FAIL/);
  assert.match(doc, /1630\/1630/);
  assert.match(doc, /A6/);
  assert.match(doc, /A59/);
  assert.match(doc, /SYNTHETIC-ONLY/);
  assert.match(doc, /3\.8\/5 frozen/);
  assert.ok(!/BARROW/.test(doc));
});
