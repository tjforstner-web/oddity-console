"use strict";
/* B50 synthetic fixtures only: counts, dates, role ids, timestamps
 * and dummy hashes. No real cohort/queue content or labels are
 * read here. Counts mirror the task context (51/60 included,
 * 3 excluded, queue 60, as of 2026-12-27). */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const b50 = require("../tools/cohort-completion-trigger.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/cohort-completion-trigger-b50.md"), "utf8");
const H = c => c.repeat(64);
const ROLES = { intake: "intake-op", labeller1: "lab-one",
  labeller2: "lab-two", adjudicator: "adjudicator",
  scorer: "scorer", tuner: "tuner", evaluator: "evaluator",
  ownerAuthorizer: "owner" };
const CURRENT = { included: 51, excluded: 3, intakeRecords: 54,
  queueCount: 60, asOf: "2026-12-27" };
function check(over) {
  return Object.assign({
    labelClassCounts: { classA: 30, classB: 20, classC: 10 },
    subjectCounts: { subjA: 25, subjB: 20, subjC: 15 },
    evaluatorHeld: true, checkHash: H("a"),
    hashedAt: "2027-01-10T12:00:00Z", armsSeenBeforeHash: false,
  }, over || {});
}
const triggeredCheck = () => check({
  labelClassCounts: { classA: 40, classB: 13, classC: 7 } });
function auth(over) {
  return Object.assign({
    authorizedBy: "owner", authorizedAt: "2027-01-11T12:00:00Z",
    extensionCheckHash: H("a"), maxIncluded: 72,
  }, over || {});
}

test("B50 current counts: INTAKE_TO_60, earliest bound 2026-12-29", () => {
  const before = JSON.stringify(CURRENT);
  const r = b50.assessCompletionTrigger(CURRENT);
  assert.strictEqual(r.ok, true, r.errors.join("; "));
  assert.strictEqual(r.phase, "INTAKE_TO_60");
  assert.strictEqual(r.state, "INTAKE_OPEN_MINIMUM_MET");
  assert.strictEqual(r.counts.toTarget, 9);
  assert.strictEqual(r.counts.minimumMet, true);
  assert.strictEqual(r.counts.nextIntakeDate, "2026-12-28");
  assert.strictEqual(r.counts.stopIntakeNow, false);
  const e = r.projections.earliestBound;
  assert.strictEqual(e.intakeDaysMinimum, 2, "ceil(9/6)");
  assert.strictEqual(e.earliestDate, "2026-12-29");
  assert.deepStrictEqual(e.firstDayIncludedRange, [3, 6]);
  assert.match(e.assumption, /bound, not a forecast/);
  assert.ok(r.warnings.some(s => /labellers unsecured/.test(s)));
  assert.strictEqual(JSON.stringify(CURRENT), before,
    "input unmutated");
  assert.deepStrictEqual(b50.assessCompletionTrigger(CURRENT), r,
    "deterministic");
});

test("B50 exclusion sensitivity 0..21 slips one day per 6 exclusions", () => {
  const r = b50.assessCompletionTrigger(CURRENT);
  const rows = r.projections.exclusionSensitivity;
  assert.strictEqual(rows.length, 22);
  const byE = Object.fromEntries(rows.map(x =>
    [x.additionalExclusions, x]));
  for (const [e, date, days] of [[0, "2026-12-29", 2],
      [3, "2026-12-29", 2], [4, "2026-12-30", 3],
      [9, "2026-12-30", 3], [10, "2026-12-31", 4],
      [15, "2026-12-31", 4], [16, "2027-01-01", 5],
      [21, "2027-01-01", 5]]) {
    assert.strictEqual(byE[e].earliestDate, date, "e=" + e);
    assert.strictEqual(byE[e].intakeDaysMinimum, days, "e=" + e);
    assert.strictEqual(byE[e].recordsNeeded, 9 + e);
  }
});

test("B50 per-day scenarios and conditional latest; unconditional unbounded", () => {
  const r = b50.assessCompletionTrigger(CURRENT);
  const perDay = r.projections.perDayExclusionScenarios;
  assert.deepStrictEqual(perDay.map(x => [x.exclusionsPerFullCapDay,
    x.includedPerDay, x.intakeDays, x.boundDate]), [
    [0, 6, 2, "2026-12-29"], [1, 5, 2, "2026-12-29"],
    [2, 4, 3, "2026-12-30"], [3, 3, 3, "2026-12-30"],
    [4, 2, 5, "2027-01-01"], [5, 1, 9, "2027-01-05"],
    [6, 0, null, null]]);
  assert.match(perDay[6].note, /unbounded/);
  const latest = r.projections.conditionalLatestBounds;
  assert.strictEqual(latest[0].includedPerDayFloor, 1);
  assert.strictEqual(latest[0].latestDateUnderFloor, "2027-01-05");
  assert.strictEqual(latest[5].latestDateUnderFloor, "2026-12-29");
  const uncond = r.projections.unconditionalLatestBound;
  assert.strictEqual(uncond.date, null);
  assert.strictEqual(uncond.bounded, false);
  assert.match(uncond.reason, /unbounded/);
  assert.match(uncond.reason, /forecast/);
});

test("B50 custom scenarios bounded; above-cap refused, never clamped", () => {
  const ok = b50.assessCompletionTrigger(Object.assign({}, CURRENT, {
    scenarios: [
      { name: "slow", recordsPerDay: 3, exclusionsPerDay: 1 },
      { name: "stalled", recordsPerDay: 6, exclusionsPerDay: 6 },
    ] }));
  assert.strictEqual(ok.ok, true, ok.errors.join("; "));
  const [slow, stalled] = ok.projections.customScenarios;
  assert.strictEqual(slow.includedPerDay, 2);
  assert.strictEqual(slow.intakeDays, 5);
  assert.strictEqual(slow.boundDate, "2027-01-01");
  assert.strictEqual(stalled.boundDate, null);
  for (const bad of [
    [{ name: "over", recordsPerDay: 7 }],
    [{ name: "zero", recordsPerDay: 0 }],
    [{ name: "neg", recordsPerDay: 6, exclusionsPerDay: 7 }],
    [{ name: "dup", recordsPerDay: 6 },
     { name: "dup", recordsPerDay: 6 }],
    [{ name: "has space", recordsPerDay: 6 }],
  ]) {
    const r = b50.assessCompletionTrigger(
      Object.assign({}, CURRENT, { scenarios: bad }));
    assert.strictEqual(r.phase, "BLOCKED", JSON.stringify(bad));
  }
  const over = b50.assessCompletionTrigger(Object.assign({}, CURRENT,
    { scenarios: [{ name: "over", recordsPerDay: 7 }] }));
  assert.match(over.errors.join("; "), /cap is 6/);
});

test("B50 deadline arithmetic: minimum met 50 days before 2027-02-15", () => {
  const r = b50.assessCompletionTrigger(CURRENT);
  const d = r.deadline;
  assert.strictEqual(d.minimumDeadline, "2027-02-15");
  assert.strictEqual(d.minimumMet, true);
  assert.strictEqual(d.minimumSurplus, 3);
  assert.strictEqual(d.daysAsOfToDeadline, 50);
  assert.strictEqual(d.minimumMetByDeadlineVerifiable, true);
  assert.strictEqual(d.intakeDaysNextIntakeToDeadlineInclusive, 50);
  assert.strictEqual(d.targetByDeadline.requiredIncludedPerIntakeDay,
    0.18);
  assert.strictEqual(d.targetByDeadline.maxAdditionalExclusionsAtFullCap,
    291);
  assert.strictEqual(
    d.targetByDeadline.latestNextIntakeStartAtFullCapNoExclusions,
    "2027-02-14");
  assert.match(d.targetByDeadline.note, /binds the 48-minimum/);
  const missed = b50.assessCompletionTrigger(
    { included: 47, excluded: 3, asOf: "2027-02-16" });
  assert.strictEqual(missed.phase, "BLOCKED");
  assert.match(missed.errors.join("; "), /minimum deadline missed/);
  const late = b50.assessCompletionTrigger(
    { included: 51, excluded: 3, asOf: "2027-02-16" });
  assert.strictEqual(late.ok, true, late.errors.join("; "));
  assert.strictEqual(late.deadline.minimumMetByDeadlineVerifiable,
    false);
  assert.ok(late.warnings.some(s => /cannot prove/.test(s)));
});

test("B50 DS-08: sealing changes queue by zero, does not clear it", () => {
  const r = b50.assessCompletionTrigger(CURRENT);
  assert.strictEqual(r.queue.escalated, true);
  assert.strictEqual(r.queue.overThresholdBy, 10);
  assert.strictEqual(r.queue.netReductionToClear, 11);
  assert.strictEqual(r.queue.queueChangeFromCohortSealing, 0);
  assert.strictEqual(r.queue.queueAfterSealingIfNothingElseChanges,
    60);
  assert.match(r.queue.note, /sealing does not clear DS-08/);
  const clear = b50.assessCompletionTrigger(
    { included: 51, excluded: 3, queueCount: 49,
      asOf: "2026-12-27" });
  assert.strictEqual(clear.queue.escalated, false);
  assert.strictEqual(clear.queue.netReductionToClear, 0);
  const absent = b50.assessCompletionTrigger(
    { included: 51, excluded: 3, asOf: "2026-12-27" });
  assert.strictEqual(absent.queue, null);
  assert.ok(absent.warnings.some(s => /DS-08/.test(s)));
});

test("B50 stop-at-60 unconditional; phases through check and sealing", () => {
  const pending = b50.assessCompletionTrigger(
    { included: 60, excluded: 4, asOf: "2026-12-30", roles: ROLES });
  assert.strictEqual(pending.phase, "STOPPED_AT_60_CHECK_PENDING");
  assert.strictEqual(pending.counts.stopIntakeNow, true);
  assert.strictEqual(pending.projections.remainingToTarget, 0);
  assert.strictEqual(pending.projections.earliestBound, null);
  const noTrigger = b50.assessCompletionTrigger(
    { included: 60, excluded: 4, asOf: "2026-12-30", roles: ROLES,
      extensionCheck: check() });
  assert.strictEqual(noTrigger.phase,
    "STOPPED_AT_60_NO_EXTENSION_SEALING");
  assert.strictEqual(noTrigger.extension.triggered, false);
  const waiting = b50.assessCompletionTrigger(
    { included: 60, excluded: 4, asOf: "2026-12-30", roles: ROLES,
      extensionCheck: triggeredCheck() });
  assert.strictEqual(waiting.phase, "AWAITING_OWNER_AUTHORIZATION");
  assert.strictEqual(waiting.counts.stopIntakeNow, true,
    "trigger alone keeps intake stopped");
  assert.strictEqual(waiting.extension.selfAuthorized, false);
  assert.strictEqual(waiting.extension.authorized, false);
  const granted = b50.assessCompletionTrigger(
    { included: 60, excluded: 4, asOf: "2026-12-30", roles: ROLES,
      extensionCheck: triggeredCheck(),
      extensionAuthorization: auth() });
  assert.strictEqual(granted.ok, true, granted.errors.join("; "));
  assert.strictEqual(granted.phase, "EXTENSION_INTAKE_AUTHORIZED");
  assert.strictEqual(granted.extension.authorized, true);
  const over = b50.assessCompletionTrigger(
    { included: 61, excluded: 4, asOf: "2026-12-30", roles: ROLES });
  assert.strictEqual(over.phase, "BLOCKED",
    "over-intake never retro-authorized");
});

test("B50 trigger strictness and hash-bound authorization refusals", () => {
  const at = (over) => b50.assessCompletionTrigger(Object.assign(
    { included: 60, excluded: 4, asOf: "2026-12-30", roles: ROLES },
    over));
  assert.strictEqual(at({ extensionCheck: check({
    labelClassCounts: { classA: 32, classB: 20, classC: 8 } }) })
    .extension.triggered, false, "exactly 8 does not trigger");
  assert.strictEqual(at({ extensionCheck: check({
    subjectCounts: { subjA: 36, subjB: 24 } }) })
    .extension.triggered, false, "exactly 60% does not trigger");
  assert.strictEqual(at({ extensionCheck: check({
    subjectCounts: { subjA: 37, subjB: 23 } }) })
    .extension.triggered, true, "37/60 triggers");
  for (const a of [auth({ authorizedBy: "tuner" }),
      auth({ authorizedAt: "2027-01-09T12:00:00Z" }),
      auth({ extensionCheckHash: H("b") }),
      auth({ maxIncluded: 85 }), auth({ maxIncluded: 60 })]) {
    const r = at({ extensionCheck: triggeredCheck(),
      extensionAuthorization: a });
    assert.strictEqual(r.phase, "BLOCKED", JSON.stringify(a));
    assert.strictEqual(r.extension.selfAuthorized, false);
  }
  const noTriggerAuth = at({ extensionCheck: check(),
    extensionAuthorization: auth() });
  assert.strictEqual(noTriggerAuth.phase, "BLOCKED");
  const early = b50.assessCompletionTrigger(Object.assign({},
    CURRENT, { roles: ROLES, extensionCheck: check() }));
  assert.strictEqual(early.phase, "BLOCKED",
    "check below 60 is not blind-complete");
});

test("B50 sealing order labels->kappa->adjudication->arms enforced", () => {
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
  const base = { included: 60, excluded: 4, asOf: "2026-12-30",
    roles: ROLES, extensionCheck: check() };
  const ready = b50.assessCompletionTrigger(
    Object.assign({}, base, { sealing }));
  assert.strictEqual(ready.ok, true, ready.errors.join("; "));
  assert.strictEqual(ready.phase, "SEALED_READY_FOR_ARMS");
  assert.deepStrictEqual(ready.sealing.requiredOrder,
    b50.SEALING_ORDER);
  assert.match(ready.sealing.orderSummary,
    /labels sealed -> kappa/);
  const inverted = b50.assessCompletionTrigger(Object.assign({},
    base, { sealing: Object.assign({}, sealing,
      { armOutputsSeenAt: "2027-01-19T12:00:00Z" }) }));
  assert.strictEqual(inverted.phase, "BLOCKED");
  const noKappa = b50.assessCompletionTrigger(Object.assign({},
    base, { sealing: Object.assign({}, sealing,
      { kappaRecordedAt: undefined }) }));
  assert.strictEqual(noKappa.phase, "BLOCKED");
});

test("B50 role separation intake != labeller != scorer != tuner", () => {
  for (const over of [{ intake: "same", labeller1: "same" },
      { labeller1: "same", scorer: "same" },
      { labeller2: "same", tuner: "same" },
      { scorer: "same", tuner: "same" },
      { adjudicator: "same", labeller2: "same" },
      { evaluator: "same", tuner: "same" },
      { ownerAuthorizer: "same", intake: "same" }]) {
    const r = b50.assessCompletionTrigger(Object.assign({}, CURRENT,
      { roles: Object.assign({}, ROLES, over) }));
    assert.strictEqual(r.phase, "BLOCKED", JSON.stringify(over));
    assert.strictEqual(r.roles.separated, false);
  }
  const clean = b50.assessCompletionTrigger(
    Object.assign({}, CURRENT, { roles: ROLES }));
  assert.strictEqual(clean.roles.separated, true);
  assert.match(clean.roles.rule, /intake != labeller != scorer/);
});

test("B50 content and label fields refused at every level", () => {
  for (const field of ["claimText", "proposition", "labels",
      "label", "caseLabels", "passages", "armOutputs", "grades",
      "queue", "cohortCases"]) {
    const r = b50.assessCompletionTrigger(
      Object.assign({}, CURRENT, { [field]: "smuggled" }));
    assert.strictEqual(r.phase, "BLOCKED", field);
    assert.match(r.errors.join("; "),
      new RegExp("refused field input\\." + field));
  }
  const nestedScenario = b50.assessCompletionTrigger(
    Object.assign({}, CURRENT, { scenarios: [
      { name: "x", recordsPerDay: 6, claim: "smuggled" }] }));
  assert.strictEqual(nestedScenario.phase, "BLOCKED");
  assert.match(nestedScenario.errors.join("; "),
    /scenarios\[0\]\.claim/);
  const nestedCheck = b50.assessCompletionTrigger(
    { included: 60, excluded: 4, asOf: "2026-12-30", roles: ROLES,
      extensionCheck: check({ caseLabels: [] }) });
  assert.strictEqual(nestedCheck.phase, "BLOCKED");
});

test("B50 inconsistent counts and dates fail closed", () => {
  const cases = [
    Object.assign({}, CURRENT, { intakeRecords: 55 }),
    Object.assign({}, CURRENT, { included: -1 }),
    Object.assign({}, CURRENT, { included: 51.5 }),
    Object.assign({}, CURRENT, { excluded: "3" }),
    { included: 51, excluded: 3 },
    Object.assign({}, CURRENT, { asOf: "2026-02-30" }),
    Object.assign({}, CURRENT, { asOf: "2026-12-27T00:00:00Z" }),
    Object.assign({}, CURRENT, { nextIntakeDate: "2026-12-26" }),
    null, [], "51",
  ];
  for (const bad of cases)
    assert.strictEqual(b50.assessCompletionTrigger(bad).phase,
      "BLOCKED", JSON.stringify(bad));
  const mismatch = b50.assessCompletionTrigger(
    Object.assign({}, CURRENT, { intakeRecords: 55 }));
  assert.match(mismatch.errors.join("; "), /inconsistent counts/);
  const explicit = b50.assessCompletionTrigger(
    Object.assign({}, CURRENT, { nextIntakeDate: "2026-12-30" }));
  assert.strictEqual(explicit.ok, true, explicit.errors.join("; "));
  assert.strictEqual(explicit.projections.earliestBound.earliestDate,
    "2026-12-31", "skipped days slip the bound day-for-day");
});

test("B50 transitions cover the machine; CLI exit codes honest", () => {
  const tos = new Set(b50.TRANSITIONS.map(t => t.to));
  for (const phase of ["STOPPED_AT_60_CHECK_PENDING",
      "AWAITING_OWNER_AUTHORIZATION", "EXTENSION_INTAKE_AUTHORIZED",
      "EXTENSION_COMPLETE_SEALING", "SEALED_READY_FOR_ARMS",
      "BLOCKED"])
    assert.ok(tos.has(phase), phase);
  assert.ok(b50.TRANSITIONS.every(t => /authoriz|trigger|seal|stop|refusal|declines|reaches|order/i
    .test(t.guard)));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b50-"));
  const tool = path.join(__dirname, "..", "tools",
    "cohort-completion-trigger.js");
  const okFile = path.join(dir, "ok.json");
  fs.writeFileSync(okFile, JSON.stringify(CURRENT));
  let run = spawnSync(process.execPath, [tool, "assess", okFile],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 0, run.stderr);
  assert.strictEqual(JSON.parse(run.stdout).projections
    .earliestBound.earliestDate, "2026-12-29");
  const blockedFile = path.join(dir, "blocked.json");
  fs.writeFileSync(blockedFile, JSON.stringify(
    Object.assign({}, CURRENT, { claimText: "x" })));
  run = spawnSync(process.execPath, [tool, "assess", blockedFile],
    { encoding: "utf8" });
  assert.strictEqual(run.status, 1);
  assert.strictEqual(JSON.parse(run.stdout).phase, "BLOCKED");
  run = spawnSync(process.execPath, [tool], { encoding: "utf8" });
  assert.strictEqual(run.status, 2);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("B50 doc pins counts, bounds, trigger, sealing, DS-08, rating", () => {
  assert.match(doc, /51\/60 included, 3 excluded/);
  assert.match(doc, /queue\s+\*\*60 draft-awaiting-Tyson\*\*/);
  assert.match(doc, /Earliest bound: 2026-12-29/);
  assert.match(doc, /Unconditional latest bound: unbounded/);
  assert.match(doc, /2027-01-05/);
  assert.match(doc, /not forecasts/);
  assert.match(doc, /Stop-at-60 is unconditional/);
  assert.match(doc, /any label class count < 8/);
  assert.match(doc, /any subject share >\s+60%/);
  assert.match(doc, /Never self-authorize/);
  assert.match(doc, /extensionCheckHash/);
  assert.match(doc, /labels sealed → kappa recorded/);
  assert.match(doc, /intake != labeller != scorer != tuner/);
  assert.match(doc, /sealing does not clear\s+DS-08/);
  assert.match(doc, /net reduction of \*\*11\*\*/);
  assert.match(doc, /2027-02-15/);
  assert.match(doc, /50 days/);
  assert.match(doc, /labellers \*\*unsecured \(owner-blocked\)\*\*/);
  assert.match(doc, /resolved \*\*N=0\*\*/);
  assert.match(doc, /rating \*\*3\.8\/5\*\*/);
  assert.match(doc, /same-model work is not independent\s+verification/i);
  assert.ok(!/gate(20|50) (is )?(met|reached|achieved)/i.test(doc));
});
