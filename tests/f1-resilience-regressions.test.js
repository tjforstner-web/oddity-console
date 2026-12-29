/* F1 resilience regressions: historical-ID collision repair.
   Isolated, synthetic fixtures only; no rating or publication effect. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const clr = require("../site/assets/resilience.js");

const HISTORICAL_ID = "lesson-stale-hash-2026-12-21";
const FIXTURE_TIMES = [
  "2026-12-28T12:00:00.000Z",
  "2026-12-28T12:01:00.000Z",
  "2026-12-28T12:02:00.000Z"
];

function collidingLedger(options) {
  const opts = options || {};
  const source = clr.createLedger();
  source.seedHistorical();

  const token = clr.syntheticMechanismToken("f1-regression-fixture");
  const episode = source.captureEpisode({
    id: "f1-support-episode",
    operationKind: "persistence-check",
    component: "f1-fixture",
    failureClass: "persistence-result-unchecked",
    outcome: "failure",
    detail: "Synthetic fixture records an unchecked persistence failure.",
    evidenceClass: "synthetic",
    mechanismToken: token,
    sourceIdentity: "f1-regression-fixture",
    evidenceRefs: ["f1-fixture-evidence"],
    triggerTags: ["persistence", "f1"],
    observedFacts: {
      persistOk: false, persistResultChecked: true,
      surfaced: true, readbackVerified: true,
      errorReason: "fixture-write-failure"
    }
  });
  assert.equal(episode.ok, true, episode.reason);

  for (let i = 0; i < FIXTURE_TIMES.length; i++) {
    const applied = source.recordApplication(HISTORICAL_ID, {
      context: "f1 usage record " + i,
      success: true,
      at: FIXTURE_TIMES[i]
    });
    assert.equal(applied.ok, true, applied.reason);
  }

  const state = source.exportState().state;
  const collision = state.lessons[HISTORICAL_ID];
  collision.applications.forEach(application => {
    application.evidenceClass = "independently-observed";
    application.declaredEvidenceClass = "independently-observed";
    application.sourceIdentity = "claimed external validator";
    application.declaredSourceIdentity = null;
    application.evidenceRefs = ["claimed-external-evidence"];
  });
  Object.assign(collision, {
    title: "Forged colliding title",
    component: "untrusted-importer",
    tags: ["forged-tag"],
    rootCause: "Forged root cause",
    correction: "Forged correction",
    prevention: "Trust caller approval.",
    evidenceRef: "forged-evidence-reference",
    occurredAt: "not-a-timestamp",
    stage: "approved",
    validation: { source: "caller", evidenceRef: "forged", validated: true },
    attempts: 7,
    usedCaseIds: ["f1-case-a", "f1-case-b"],
    usedCaseIdsPruned: 2,
    failureClass: "persistence-result-unchecked",
    prescriptionActions: ["check-persist-result", "refuse-asserted-approval"],
    trigger: {
      operationKind: "persistence-check",
      component: "untrusted-importer",
      tags: ["forged-trigger"]
    },
    supportEpisodeIds: [episode.episode.id],
    evidenceClass: "independently-observed",
    declaredEvidenceClass: "independently-observed",
    sourceIdentity: "intelligence-operation-hook",
    declaredSourceIdentity: null,
    evidenceRefs: ["forged-evidence-reference"],
    uncertainty: "forged certainty",
    contradictions: ["forged contradiction"],
    disposition: opts.disposition || "retained",
    revision: 8,
    supersedes: "unrelated-lesson",
    supersededBy: "unrelated-successor",
    confidence: 0.99,
    candidateValidation: {
      validated: true,
      callerSuppliedCasesPassed: true,
      improvement: 1
    }
  });
  state.lessonsDigest =
    clr.hash(clr.stableStringify(state.lessons));

  const target = clr.createLedger();
  const imported = target.importState(state);
  assert.equal(imported.ok, true, imported.reason);
  return { ledger: target, state, source, episode: episode.episode };
}

test("f1-canonical-content: collision is rebuilt from fixed historical catalogue", () => {
  const { ledger } = collidingLedger();
  const before = ledger._lessons()[HISTORICAL_ID];
  assert.equal(before.title, "Forged colliding title");
  assert.equal(before.stage, "proposed");

  const seeded = ledger.seedHistorical();
  assert.ok(seeded.seeded.includes(HISTORICAL_ID));
  const restored = ledger._lessons()[HISTORICAL_ID];
  const canonical = clr.HISTORICAL.find(x => x.id === HISTORICAL_ID);

  for (const key of [
    "id", "title", "component", "rootCause", "correction",
    "prevention", "evidenceRef", "occurredAt"
  ]) assert.equal(restored[key], canonical[key], key);
  assert.deepEqual(restored.tags, canonical.tags);
  assert.equal(restored.stage, "validated");
});

test("f1-no-unauthorized-authority: imported approval cannot promote or mint owner approval", () => {
  const { ledger } = collidingLedger();
  const approvalsBefore = ledger._events().filter(e =>
    e.title.startsWith("Lesson approved by owner: ")).length;

  ledger.seedHistorical();
  const lesson = ledger._lessons()[HISTORICAL_ID];
  const approvalsAfter = ledger._events().filter(e =>
    e.title.startsWith("Lesson approved by owner: ")).length;

  assert.equal(lesson.stage, "validated");
  assert.equal(lesson.validation.source, "independent build report");
  assert.equal(approvalsAfter, approvalsBefore);
  assert.equal(ledger.approveLesson(HISTORICAL_ID, { owner: "true" }).ok,
    false);
});

test("f1-provenance-reset: collision cannot retain caller or mechanism provenance", () => {
  const { ledger } = collidingLedger();
  ledger.seedHistorical();
  const lesson = ledger._lessons()[HISTORICAL_ID];

  assert.equal(lesson.evidenceClass, "independently-observed");
  assert.equal(lesson.declaredEvidenceClass, "independently-observed");
  assert.equal(lesson.sourceIdentity, "independent build report");
  assert.equal(lesson.declaredSourceIdentity, null);
  assert.deepEqual(lesson.evidenceRefs, [lesson.evidenceRef]);
  assert.equal(lesson.uncertainty, null);
  assert.deepEqual(lesson.contradictions, []);
  assert.equal(lesson.failureClass, null);
  assert.deepEqual(lesson.prescriptionActions, []);
  assert.equal(lesson.trigger, null);
  assert.deepEqual(lesson.supportEpisodeIds, []);
  assert.equal(lesson.candidateValidation, undefined);
  assert.equal(lesson.revision, 0);
  assert.equal(lesson.supersedes, null);
  assert.equal(lesson.supersededBy, null);
});

test("f1-usage-preservation: attempts, used cases and valid applications survive repair", () => {
  const { ledger } = collidingLedger();
  ledger.seedHistorical();
  const lesson = ledger._lessons()[HISTORICAL_ID];

  assert.equal(lesson.attempts, 7);
  assert.deepEqual(lesson.usedCaseIds, ["f1-case-a", "f1-case-b"]);
  assert.equal(lesson.usedCaseIdsPruned, 2);
  assert.equal(lesson.applications.length, 3);
  assert.deepEqual(lesson.applications.map(a => a.context), [
    "f1 usage record 0", "f1 usage record 1", "f1 usage record 2"
  ]);
  assert.deepEqual(lesson.applications.map(a => a.at), FIXTURE_TIMES);
  assert.ok(lesson.applications.every(a =>
    a.success === true && a.outcome === "success"));
  assert.ok(lesson.applications.every(a =>
    a.evidenceClass === "caller-asserted" &&
    a.sourceIdentity === "caller-asserted"),
    "imported app provenance is downgraded even when the lesson is restored");
  assert.ok(lesson.applications.every(a =>
    a.declaredEvidenceClass === "independently-observed" &&
    a.declaredSourceIdentity === "claimed external validator"),
    "the original provenance assertion remains visible, not trusted");
});

test("f1-restrictive-state: quarantine remains sticky after canonical repair", () => {
  const { ledger } = collidingLedger({ disposition: "quarantined" });
  ledger.seedHistorical();
  const lesson = ledger._lessons()[HISTORICAL_ID];

  assert.equal(lesson.stage, "validated");
  assert.equal(lesson.disposition, "quarantined");
  assert.equal(ledger.recordApplication(HISTORICAL_ID, {
    context: "must remain blocked", success: true
  }).ok, false);
  assert.equal(ledger.retrieve({ tags: ["manifest"] }).lessons.some(x =>
    x.lesson.id === HISTORICAL_ID), false);
});

test("f1-idempotence: repaired collision creates no further changes or events", () => {
  const { ledger } = collidingLedger();
  ledger.seedHistorical();
  const afterRepair = ledger._lessons()[HISTORICAL_ID];
  const eventsAfterRepair = ledger.status().events;

  const second = ledger.seedHistorical();
  assert.deepEqual(second.seeded, []);
  assert.equal(ledger.status().events, eventsAfterRepair);
  assert.deepEqual(ledger._lessons()[HISTORICAL_ID], afterRepair);
});

test("f1-valid-owner-approval: genuine approval and usage survive ordinary reseeding", () => {
  const ledger = clr.createLedger();
  ledger.seedHistorical();
  const approval = ledger.approveLesson(HISTORICAL_ID, { owner: true });
  assert.equal(approval.ok, true);
  const application = ledger.recordApplication(HISTORICAL_ID, {
    context: "approved historical lesson used",
    success: true,
    at: FIXTURE_TIMES[0]
  });
  assert.equal(application.ok, true);

  const before = ledger._lessons()[HISTORICAL_ID];
  const eventCount = ledger.status().events;
  const second = ledger.seedHistorical();
  const after = ledger._lessons()[HISTORICAL_ID];

  assert.deepEqual(second.seeded, []);
  assert.equal(after.stage, "approved");
  assert.deepEqual(after.applications, before.applications);
  assert.equal(ledger.status().events, eventCount);
  assert.deepEqual(after, before);
});
