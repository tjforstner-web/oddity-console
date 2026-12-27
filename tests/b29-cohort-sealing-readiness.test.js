"use strict";
/* B29 synthetic fixtures only: counts, role ids, timestamps and
 * dummy hashes. No real cohort content, labels or queue records
 * are read here. Counts mirror the task context (51/60 included,
 * 3 excluded, queue 60, 9 to target). */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const b29 = require("../tools/cohort-sealing-readiness.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/cohort-sealing-readiness-b29.md"), "utf8");
const H = c => c.repeat(64);
const ROLES = { intake: "intake-op", labeller1: "lab-one",
  labeller2: "lab-two", adjudicator: "adjudicator",
  scorer: "scorer", tuner: "tuner", evaluator: "evaluator",
  ownerAuthorizer: "owner" };
function check(over) {
  return Object.assign({
    labelClassCounts: { classA: 30, classB: 20, classC: 10 },
    subjectCounts: { subjA: 25, subjB: 20, subjC: 15 },
    evaluatorHeld: true, checkHash: H("a"),
    hashedAt: "2027-01-10T12:00:00Z", armsSeenBeforeHash: false,
  }, over || {});
}
function auth(over) {
  return Object.assign({
    authorizedBy: "owner", authorizedAt: "2027-01-11T12:00:00Z",
    extensionCheckHash: H("a"), maxIncluded: 72,
  }, over || {});
}
const triggeredCheck = () => check({
  labelClassCounts: { classA: 40, classB: 13, classC: 7 } });

test("B29 current counts 51/60: minimum met, 9 to target, intake open", () => {
  const input = { included: 51, excluded: 3, queueCount: 60,
    roles: ROLES, asOf: "2026-12-27" };
  const before = JSON.stringify(input);
  const r = b29.assessCohort(input);
  assert.strictEqual(r.ok, true, r.errors.join("; "));
  assert.strictEqual(r.state, "INTAKE_OPEN_MINIMUM_MET");
  assert.strictEqual(r.counts.toTarget, 9);
  assert.strictEqual(r.counts.toMinimum, 0);
  assert.strictEqual(r.counts.minimumMet, true);
  assert.strictEqual(r.counts.stopIntakeNow, false);
  assert.strictEqual(r.counts.queueCount, 60);
  assert.ok(r.checklist.some(s => /STOP intake the moment/.test(s)));
  assert.strictEqual(JSON.stringify(input), before, "input unmutated");
  assert.deepStrictEqual(b29.assessCohort(input), r, "deterministic");
  const below = b29.assessCohort({ included: 45, excluded: 3 });
  assert.strictEqual(below.state, "INTAKE_OPEN_BELOW_MINIMUM");
  assert.strictEqual(below.counts.toMinimum, 3);
  assert.ok(below.warnings.some(s => /labellers unsecured/.test(s)),
    "unnamed roles flagged, never assumed secured");
});

test("B29 stop at 60: check pending, then no-trigger sealing state", () => {
  const pending = b29.assessCohort(
    { included: 60, excluded: 4, roles: ROLES });
  assert.strictEqual(pending.state,
    "STOPPED_AT_60_EXTENSION_CHECK_PENDING");
  assert.strictEqual(pending.counts.stopIntakeNow, true);
  const noTrigger = b29.assessCohort({ included: 60, excluded: 4,
    roles: ROLES, extensionCheck: check() });
  assert.strictEqual(noTrigger.ok, true, noTrigger.errors.join("; "));
  assert.strictEqual(noTrigger.state, "STOPPED_AT_60_NO_EXTENSION_SEALING");
  assert.strictEqual(noTrigger.extension.triggered, false);
  assert.strictEqual(noTrigger.extension.smallestLabelClassCount, 10);
  assert.strictEqual(noTrigger.extension.largestSubjectShare,
    Number((25 / 60).toFixed(4)));
});

test("B29 trigger boundaries: label class <8, subject share >60%, strict", () => {
  const at8 = b29.extensionTrigger(check({
    labelClassCounts: { classA: 32, classB: 20, classC: 8 } }), 60);
  assert.strictEqual(at8.triggered, false, "exactly 8 does not trigger");
  const at7 = b29.extensionTrigger(triggeredCheck(), 60);
  assert.strictEqual(at7.triggered, true);
  assert.strictEqual(at7.labelTrigger, true);
  const at60pct = b29.extensionTrigger(check({
    subjectCounts: { subjA: 36, subjB: 24 } }), 60);
  assert.strictEqual(at60pct.triggered, false,
    "36/60 = 60% exactly does not trigger");
  const over60 = b29.extensionTrigger(check({
    subjectCounts: { subjA: 37, subjB: 23 } }), 60);
  assert.strictEqual(over60.triggered, true);
  assert.strictEqual(over60.subjectTrigger, true);
  assert.strictEqual(over60.largestSubjectShare,
    Number((37 / 60).toFixed(4)));
});

test("B29 trigger never self-authorizes; owner record on hashed check does", () => {
  const waiting = b29.assessCohort({ included: 60, excluded: 4,
    roles: ROLES, extensionCheck: triggeredCheck() });
  assert.strictEqual(waiting.state,
    "STOPPED_AT_60_EXTENSION_TRIGGERED_AWAITING_AUTHORIZATION");
  assert.strictEqual(waiting.counts.stopIntakeNow, true,
    "trigger alone keeps intake stopped");
  assert.strictEqual(waiting.extension.authorized, false);
  const granted = b29.assessCohort({ included: 60, excluded: 4,
    roles: ROLES, extensionCheck: triggeredCheck(),
    extensionAuthorization: auth() });
  assert.strictEqual(granted.ok, true, granted.errors.join("; "));
  assert.strictEqual(granted.state, "EXTENSION_AUTHORIZED_INTAKE");
  assert.strictEqual(granted.counts.stopIntakeNow, false);
  const extending = b29.assessCohort({ included: 66, excluded: 5,
    roles: ROLES, extensionCheck: triggeredCheck(),
    extensionAuthorization: auth() });
  assert.strictEqual(extending.state, "EXTENSION_AUTHORIZED_INTAKE");
  const complete = b29.assessCohort({ included: 72, excluded: 5,
    roles: ROLES, extensionCheck: triggeredCheck(),
    extensionAuthorization: auth() });
  assert.strictEqual(complete.state, "EXTENSION_COMPLETE_SEALING");
  assert.strictEqual(complete.counts.stopIntakeNow, true);
});

test("B29 invalid authorizations refused whoever asks", () => {
  const base = { included: 60, excluded: 4, roles: ROLES,
    extensionCheck: triggeredCheck() };
  const cases = [
    [auth({ authorizedBy: "tuner" }), /does not match/],
    [auth({ authorizedAt: "2027-01-09T12:00:00Z" }), /precedes the hashed/],
    [auth({ extensionCheckHash: H("b") }), /bind/],
    [auth({ maxIncluded: 85 }), /hard cap is 84/],
    [auth({ maxIncluded: 60 }), /maxIncluded/],
  ];
  for (const [a, re] of cases) {
    const r = b29.assessCohort(Object.assign({}, base,
      { extensionAuthorization: a }));
    assert.strictEqual(r.state, "BLOCKED", JSON.stringify(a));
    assert.match(r.errors.join("; "), re);
  }
  /* Authorization without a met trigger is refused outright. */
  const noTrigger = b29.assessCohort({ included: 60, excluded: 4,
    roles: ROLES, extensionCheck: check(),
    extensionAuthorization: auth() });
  assert.strictEqual(noTrigger.state, "BLOCKED");
  assert.match(noTrigger.errors.join("; "), /trigger is not met/);
});

test("B29 stop-rule breaches block: over-intake, over-max, over-cap", () => {
  const over = b29.assessCohort({ included: 61, excluded: 4,
    roles: ROLES });
  assert.strictEqual(over.state, "BLOCKED");
  assert.match(over.errors.join("; "), /should have stopped at 60/);
  const overMax = b29.assessCohort({ included: 73, excluded: 5,
    roles: ROLES, extensionCheck: triggeredCheck(),
    extensionAuthorization: auth() });
  assert.strictEqual(overMax.state, "BLOCKED");
  assert.match(overMax.errors.join("; "), /exceeds authorized maxIncluded/);
  const overCap = b29.assessCohort({ included: 85, excluded: 5,
    roles: ROLES, extensionCheck: triggeredCheck(),
    extensionAuthorization: auth({ maxIncluded: 84 }) });
  assert.strictEqual(overCap.state, "BLOCKED");
  assert.match(overCap.errors.join("; "), /exceeds hard cap 84/);
});

test("B29 non-blind or miscounted extension check refused, unevaluated", () => {
  const cases = [
    [{ included: 59, extensionCheck: check() }, /only at exactly 60/],
    [{ included: 60, extensionCheck: check({ evaluatorHeld: false }) },
      /evaluatorHeld/],
    [{ included: 60, extensionCheck: check({ armsSeenBeforeHash: true }) },
      /not blind/],
    [{ included: 60, extensionCheck: check({ checkHash: "xyz" }) },
      /sha256/],
    [{ included: 60, extensionCheck: check({
      labelClassCounts: { classA: 30, classB: 20, classC: 9 } }) },
      /sum 59 != included 60/],
    [{ included: 60, extensionCheck: check({
      subjectCounts: { subjA: 25, subjB: 20, subjC: 16 } }) },
      /sum 61 != included 60/],
  ];
  for (const [over, re] of cases) {
    const r = b29.assessCohort(Object.assign(
      { excluded: 4, roles: ROLES }, over));
    assert.strictEqual(r.state, "BLOCKED", JSON.stringify(over));
    assert.match(r.errors.join("; "), re);
    assert.strictEqual(r.extension.evaluated, false);
    assert.strictEqual(r.extension.triggered, null);
  }
});

test("B29 claim content and per-case labels refused as input", () => {
  for (const field of ["claimText", "proposition", "labels",
    "passages", "armOutputs", "grades"]) {
    const r = b29.assessCohort({ included: 51, excluded: 3,
      roles: ROLES, [field]: "smuggled" });
    assert.strictEqual(r.state, "BLOCKED", field);
    assert.match(r.errors.join("; "), new RegExp("refused field input\\." + field));
  }
  const nested = b29.assessCohort({ included: 60, excluded: 4,
    roles: ROLES, extensionCheck: check({ caseLabels: [] }) });
  assert.strictEqual(nested.state, "BLOCKED");
  assert.match(nested.errors.join("; "), /extensionCheck\.caseLabels/);
});

test("B29 role separation: intake != labeller != scorer != tuner", () => {
  const collisions = [
    { intake: "same", labeller1: "same" },
    { labeller1: "same", scorer: "same" },
    { labeller2: "same", tuner: "same" },
    { scorer: "same", tuner: "same" },
    { labeller1: "same", labeller2: "same" },
    { adjudicator: "same", labeller1: "same" },
    { evaluator: "same", tuner: "same" },
    { ownerAuthorizer: "same", scorer: "same" },
  ];
  for (const over of collisions) {
    const r = b29.assessCohort({ included: 51, excluded: 3,
      roles: Object.assign({}, ROLES, over) });
    assert.strictEqual(r.state, "BLOCKED", JSON.stringify(over));
    assert.match(r.errors.join("; "), /role separation violated/);
    assert.strictEqual(r.rolesSeparated, false);
  }
  const clean = b29.assessCohort({ included: 51, excluded: 3,
    roles: ROLES });
  assert.strictEqual(clean.rolesSeparated, true);
});

test("B29 sealing order: labels sealed strictly before arm outputs", () => {
  const sealing = {
    intakeStoppedAt: "2027-01-10T09:00:00Z",
    caseListFrozenAt: "2027-01-10T10:00:00Z",
    caseListFreezeHash: H("c"),
    labelsSealedAt: "2027-01-20T12:00:00Z",
    labelsSealedHash: H("d"),
    kappaRecordedAt: "2027-01-21T12:00:00Z",
    adjudicationSealedAt: "2027-01-23T12:00:00Z",
    armOutputsSeenAt: "2027-01-24T12:00:00Z",
  };
  const ready = b29.assessCohort({ included: 60, excluded: 4,
    roles: ROLES, extensionCheck: check(), sealing });
  assert.strictEqual(ready.ok, true, ready.errors.join("; "));
  assert.strictEqual(ready.state, "SEALED_READY_FOR_ARMS");
  assert.deepStrictEqual(ready.sealingOrder,
    ["intakeStoppedAt", "caseListFrozenAt", "extensionCheckHashedAt",
     "labelsSealedAt", "kappaRecordedAt", "adjudicationSealedAt",
     "armOutputsSeenAt"]);
  const inverted = b29.assessCohort({ included: 60, excluded: 4,
    roles: ROLES, extensionCheck: check(),
    sealing: Object.assign({}, sealing,
      { armOutputsSeenAt: "2027-01-19T12:00:00Z" }) });
  assert.strictEqual(inverted.state, "BLOCKED");
  assert.match(inverted.errors.join("; "),
    /labels are sealed before any arm output/);
  const simultaneous = b29.assessCohort({ included: 60, excluded: 4,
    roles: ROLES, extensionCheck: check(),
    sealing: Object.assign({}, sealing,
      { armOutputsSeenAt: sealing.labelsSealedAt }) });
  assert.strictEqual(simultaneous.state, "BLOCKED",
    "same instant is not sealed-before-outputs");
  const noKappa = b29.assessCohort({ included: 60, excluded: 4,
    roles: ROLES, extensionCheck: check(),
    sealing: Object.assign({}, sealing, { kappaRecordedAt: undefined }) });
  assert.strictEqual(noKappa.state, "BLOCKED");
  assert.match(noKappa.errors.join("; "), /kappa is recorded pre-adjudication/);
  const unsealed = b29.assessCohort({ included: 60, excluded: 4,
    roles: ROLES, extensionCheck: check(),
    sealing: { armOutputsSeenAt: "2027-01-24T12:00:00Z" } });
  assert.strictEqual(unsealed.state, "BLOCKED");
  assert.match(unsealed.errors.join("; "), /burns the cohort/);
});

test("B29 invalid counts refused; CLI exit codes honest", () => {
  for (const bad of [{ included: -1, excluded: 3 },
    { included: 51.5, excluded: 3 }, { excluded: 3 },
    { included: 51, excluded: "3" }, null, []]) {
    assert.strictEqual(b29.assessCohort(bad).state, "BLOCKED");
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b29-"));
  const tool = path.join(__dirname, "..", "tools",
    "cohort-sealing-readiness.js");
  const okFile = path.join(dir, "ok.json");
  fs.writeFileSync(okFile, JSON.stringify(
    { included: 51, excluded: 3, queueCount: 60, roles: ROLES }));
  let run = spawnSync(process.execPath, [tool, "assess", okFile],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 0, run.stderr);
  assert.strictEqual(JSON.parse(run.stdout).state,
    "INTAKE_OPEN_MINIMUM_MET");
  const blockedFile = path.join(dir, "blocked.json");
  fs.writeFileSync(blockedFile, JSON.stringify(
    { included: 61, excluded: 3, roles: ROLES }));
  run = spawnSync(process.execPath, [tool, "assess", blockedFile],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 1, "blocked state exits non-zero");
  assert.strictEqual(JSON.parse(run.stdout).state, "BLOCKED");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("B29 doc pins counts, trigger, sealing order, roles, frozen rating", () => {
  assert.match(doc, /51\/60 included, 3 excluded/);
  assert.match(doc, /queue \*\*60 draft-awaiting-Tyson\*\*/);
  assert.match(doc, /9 more included/);
  assert.match(doc, /58 eligible locked predictions, resolved N=0/);
  assert.match(doc, /rating \*\*3\.8\/5\*\*/);
  assert.match(doc, /any label class\s+count < 8/);
  assert.match(doc, /any subject share > 60%/);
  assert.match(doc, /evaluator-held/);
  assert.match(doc, /hashed before any arm output/);
  assert.match(doc, /Never self-authorize/);
  assert.match(doc, /hard\s+cap \*\*84\*\*/);
  assert.match(doc, /labels sealed before any arm output is seen/i);
  assert.match(doc, /intake != labeller != scorer != tuner/);
  assert.match(doc, /labellers\s+\*\*unsecured \(owner-blocked\)\*\*/);
  assert.match(doc, /same-model work is not independent\s+verification/i);
  assert.ok(!/gate(20|50) (is )?(met|reached|achieved)/i.test(doc));
});
