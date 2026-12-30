"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const hode = require("../site/assets/hode.js");
const kernelApi = require("../site/assets/learning-kernel.js");
const governanceApi = require("../site/assets/learning-governance.js");

function memoryStorage() {
  const data = new Map();
  return {
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); }
  };
}

function setup(storage) {
  const target = storage || memoryStorage();
  const kernel = kernelApi.createKernel({ storage: target, hode });
  const governance = governanceApi.createGovernance({
    storage: target, hode, learningKernel: kernel
  });
  return { storage: target, kernel, governance };
}

function cases(prefix, wins, total) {
  return Array.from({ length: total }, (_, index) => ({
    caseId: prefix + "-" + String(index + 1).padStart(3, "0"),
    success: index < wins
  }));
}

function captureFailures(kernel, component) {
  assert.strictEqual(kernel.capture({
    id: component + "-failure-1", category: "bug",
    title: component + " persistence failed",
    detail: "Sanitized operational failure observation.",
    component, tags: ["storage", "retry"], outcome: "failure"
  }).ok, true);
  assert.strictEqual(kernel.capture({
    id: component + "-failure-2", category: "bug",
    title: component + " retry was unstable",
    detail: "Sanitized retry failure observation.",
    component, tags: ["storage", "retry"], outcome: "near-failure"
  }).ok, true);
}

function proposal(component, id) {
  return {
    id: id || "lesson-" + component + "-persistence",
    title: "Verify " + component + " persistence before retry",
    component,
    rootCause: "Persistence state was not verified.",
    correction: "Verify the durable record before retrying.",
    prevention: "Run a persistence integrity precheck before retry.",
    tags: ["storage", "retry", component],
    sourceEventIds: [component + "-failure-1", component + "-failure-2"]
  };
}

test("native governance: source-linked lesson progresses persistently through proposed, validated, approved and applied", () => {
  const first = setup();
  captureFailures(first.kernel, "native-store");

  const proposed = first.governance.propose(proposal("native-store"));
  assert.strictEqual(proposed.ok, true);
  assert.strictEqual(proposed.persisted, true);
  assert.strictEqual(proposed.lesson.stage, "proposed");

  const before = first.governance.retrieve({
    component: "native-store", tags: ["storage", "retry"],
    text: "persistence precheck"
  });
  assert.strictEqual(before.ok, true);
  assert.strictEqual(before.matches.length, 0,
    "proposed lessons must not become active guidance");

  const validation = first.governance.validate(proposed.lesson.id, {
    treatment: cases("treated-run-01", 8, 8),
    control: cases("control-run-01", 4, 8)
  });
  assert.strictEqual(validation.ok, true);
  assert.strictEqual(validation.persisted, true);
  assert.strictEqual(validation.validated, true);
  assert.strictEqual(validation.lesson.stage, "validated");
  assert.strictEqual(validation.validation.improvement, 0.5);
  assert.strictEqual(validation.validation.caseProvenance,
    "caller-supplied cases");

  // Reopen both services as if the browser page had reloaded.
  const restarted = setup(first.storage);
  assert.strictEqual(restarted.governance.verify().ok, true);
  const guidance = restarted.governance.retrieve({
    component: "native-store", tags: ["storage", "retry"]
  });
  assert.strictEqual(guidance.ok, true);
  assert.strictEqual(guidance.matches.length, 1);
  assert.strictEqual(guidance.matches[0].lesson.stage, "validated");
  assert.match(guidance.matches[0].lesson.prevention, /integrity precheck/);

  assert.strictEqual(restarted.governance.approve(
    proposed.lesson.id, false).ok, false,
    "owner approval must be explicit");
  const approved = restarted.governance.approve(
    proposed.lesson.id, true);
  assert.strictEqual(approved.ok, true);
  assert.strictEqual(approved.persisted, true);
  assert.strictEqual(approved.lesson.stage, "approved");

  const app = restarted.governance.recordApplication({
    lessonId: proposed.lesson.id,
    taskId: "native-store-fix-001",
    component: "native-store", outcome: "success",
    ownerConfirmed: true
  });
  assert.strictEqual(app.ok, true);
  assert.strictEqual(app.lesson.applications.length, 1);
  const duplicate = restarted.governance.recordApplication({
    lessonId: proposed.lesson.id,
    taskId: "native-store-fix-001",
    component: "native-store", outcome: "success",
    ownerConfirmed: true
  });
  assert.strictEqual(duplicate.ok, true);
  assert.strictEqual(duplicate.duplicate, true);
  const changed = restarted.governance.recordApplication({
    lessonId: proposed.lesson.id,
    taskId: "native-store-fix-001",
    component: "native-store", outcome: "failure",
    ownerConfirmed: true
  });
  assert.strictEqual(changed.ok, false);
  assert.match(changed.reason, /different application outcome/);

  const final = restarted.governance.getLesson(proposed.lesson.id);
  assert.strictEqual(final.lesson.stage, "approved");
  assert.strictEqual(final.lesson.applications.length, 1);
  assert.strictEqual(restarted.governance.verify().ok, true);
});

test("native governance: proposals require retained failure or near-failure evidence from the same component", () => {
  const { kernel, governance } = setup();
  kernel.capture({
    id: "healthy-event", category: "operation",
    title: "Native Store saved", detail: "Save completed.",
    component: "native-store", tags: ["save"], outcome: "success"
  });
  const base = proposal("native-store", "lesson-no-failure-source");
  const successOnly = governance.propose(Object.assign({}, base, {
    sourceEventIds: ["healthy-event"]
  }));
  assert.strictEqual(successOnly.ok, false);
  assert.match(successOnly.reason, /failure\/near-failure/);

  captureFailures(kernel, "native-store");
  const wrongComponent = governance.propose(Object.assign({}, base, {
    component: "scanner", sourceEventIds: ["native-store-failure-1"]
  }));
  assert.strictEqual(wrongComponent.ok, false);
  assert.match(wrongComponent.reason, /same component/);

  const unknown = governance.propose(Object.assign({}, base, {
    sourceEventIds: ["event-not-in-alk"]
  }));
  assert.strictEqual(unknown.ok, false);
  assert.match(unknown.reason, /same component/);
  assert.strictEqual(governance.inventory().lessons.length, 0);
});

test("native governance: failed validation is retained and its case IDs cannot be replayed", () => {
  const first = setup();
  captureFailures(first.kernel, "security-audit");
  const proposed = first.governance.propose(proposal("security-audit"));
  assert.strictEqual(proposed.ok, true);

  const failed = first.governance.validate(proposed.lesson.id, {
    treatment: cases("weak-treatment", 4, 8),
    control: cases("weak-control", 4, 8)
  });
  assert.strictEqual(failed.ok, true,
    "a failed gate is still a committed learning event");
  assert.strictEqual(failed.persisted, true);
  assert.strictEqual(failed.validated, false);
  assert.strictEqual(failed.lesson.stage, "proposed");
  assert.strictEqual(failed.validation.attempts, 1);
  assert.strictEqual(failed.validation.improvement, 0);

  const restarted = setup(first.storage);
  assert.strictEqual(restarted.governance.getLesson(proposed.lesson.id)
    .lesson.attempts, 1);
  const replay = restarted.governance.validate(proposed.lesson.id, {
    treatment: cases("weak-treatment", 8, 8),
    control: cases("weak-control", 8, 8)
  });
  assert.strictEqual(replay.ok, false);
  assert.match(replay.reason, /fresh/);
  assert.strictEqual(restarted.governance.getLesson(proposed.lesson.id)
    .lesson.attempts, 1);

  const freshAttempt = restarted.governance.validate(proposed.lesson.id, {
    treatment: cases("fresh-treatment", 8, 8),
    control: cases("fresh-control", 4, 8)
  });
  assert.strictEqual(freshAttempt.ok, true);
  assert.strictEqual(freshAttempt.validated, true);
  assert.strictEqual(freshAttempt.lesson.validation.attempts, 2);
});

test("native governance: malformed transitions, missing approvals and unvalidated applications are refused", () => {
  const { kernel, governance, storage } = setup();
  captureFailures(kernel, "scanner");
  assert.strictEqual(governance.propose({
    id: "lesson-empty-sources", title: "No source",
    component: "scanner", rootCause: "Cause", correction: "Fix",
    prevention: "Prevent", tags: ["scan"], sourceEventIds: []
  }).ok, false);

  const proposed = governance.propose(proposal("scanner"));
  assert.strictEqual(proposed.ok, true);
  assert.strictEqual(governance.approve(proposed.lesson.id, true).ok, false);
  assert.strictEqual(governance.recordApplication({
    lessonId: proposed.lesson.id, taskId: "task-1",
    outcome: "success", ownerConfirmed: true
  }).ok, false);
  assert.strictEqual(governance.validate(proposed.lesson.id, {
    treatment: cases("too-small-treatment", 7, 7),
    control: cases("too-small-control", 4, 8)
  }).ok, false);
  assert.strictEqual(governance.getLesson(proposed.lesson.id)
    .lesson.stage, "proposed");
  assert.ok(storage.getItem(governance.keys.state));
});

test("native governance: import preserves matching history prefixes and refuses rollback or divergent forks", () => {
  const first = setup();
  captureFailures(first.kernel, "offline-runtime");
  first.governance.propose(proposal("offline-runtime"));
  const kernelExport = first.kernel.exportState().export;
  const governanceExport = first.governance.exportState().export;

  const second = setup();
  assert.strictEqual(second.kernel.importState(kernelExport).ok, true);
  assert.strictEqual(second.governance.importState(governanceExport).ok, true);
  assert.strictEqual(second.governance.inventory().lessons.length, 1);

  const empty = {
    version: governanceExport.version,
    records: [], length: 0, head: "genesis"
  };
  assert.strictEqual(second.governance.importState(empty).ok, false,
    "a shorter history must not overwrite locally retained lessons");

  const divergent = JSON.parse(JSON.stringify(governanceExport));
  divergent.records[0].payload.title = "Forged divergent history";
  assert.strictEqual(second.governance.importState(divergent).ok, false);
});


test("native governance: a failure observation recorded after the lesson proposal cannot be backdated as its source", () => {
  const { kernel, governance } = setup();
  captureFailures(kernel, "scanner");
  const payload = {
    title: "Verify Scanner persistence before retry",
    component: "scanner",
    rootCause: "Persistence state was not verified.",
    correction: "Verify the durable record before retrying.",
    prevention: "Run a persistence integrity precheck before retry.",
    tags: ["storage", "retry", "scanner"],
    sourceEventIds: ["scanner-failure-1", "scanner-failure-2"]
  };
  const record = {
    seq: 1, id: "retroactive-lesson-proposal",
    at: new Date(Date.now() - 60000).toISOString(),
    action: "proposed", lessonId: "lesson-retroactive-source",
    payload, prev: "genesis"
  };
  record.hash = hode.sha256Hex(hode.stableStringify([
    record.seq, record.id, record.at, record.action,
    record.lessonId, record.payload, record.prev
  ]));
  const imported = governance.importState({
    version: governance.VERSION,
    records: [record], length: 1, head: record.hash
  });
  assert.strictEqual(imported.ok, false);
  assert.match(imported.reason, /source references invalid/);
  assert.strictEqual(governance.inventory().lessons.length, 0);
});

test("native governance: corrupted records are quarantined without overwriting the original", () => {
  const { kernel, governance, storage } = setup();
  captureFailures(kernel, "audio-runtime");
  const proposed = governance.propose(proposal("audio-runtime"));
  assert.strictEqual(proposed.ok, true);
  const original = storage.getItem(governance.keys.state);
  const damaged = JSON.parse(original);
  damaged.records[0].payload.prevention = "tampered";
  storage.setItem(governance.keys.state, JSON.stringify(damaged));

  const reopened = governanceApi.createGovernance({
    storage, hode,
    learningKernel: kernelApi.createKernel({ storage, hode })
  });
  const status = reopened.status();
  assert.strictEqual(status.available, false);
  assert.match(status.error, /hash mismatch/);
  assert.strictEqual(storage.getItem(governance.keys.quarantine),
    JSON.stringify(damaged));
  assert.strictEqual(storage.getItem(governance.keys.state),
    JSON.stringify(damaged),
    "corrupt source state is preserved, never silently reset");
});

test("native governance: imported history cannot claim a validation transition without raw cases", () => {
  const first = setup();
  captureFailures(first.kernel, "performance-runtime");
  const proposed = first.governance.propose(proposal("performance-runtime"));
  assert.strictEqual(proposed.ok, true);
  const exported = first.governance.exportState().export;
  const forged = JSON.parse(JSON.stringify(exported));
  const record = {
    seq: forged.records.length + 1,
    id: "forged-validation-record",
    at: new Date().toISOString(),
    action: "validated",
    lessonId: proposed.lesson.id,
    payload: { treatment: [], control: [] },
    prev: forged.head
  };
  record.hash = hode.sha256Hex(hode.stableStringify([
    record.seq, record.id, record.at, record.action,
    record.lessonId, record.payload, record.prev
  ]));
  forged.records.push(record);
  forged.length = forged.records.length;
  forged.head = record.hash;
  assert.strictEqual(first.governance.importState(forged).ok, false);
});


test("native governance: owner retraction removes guidance but preserves lifecycle and application history", () => {
  const first = setup();
  captureFailures(first.kernel, "native-store");
  const proposed = first.governance.propose(proposal("native-store"));
  assert.strictEqual(proposed.ok, true);
  const validation = first.governance.validate(proposed.lesson.id, {
    treatment: cases("retract-treated", 8, 8),
    control: cases("retract-control", 4, 8)
  });
  assert.strictEqual(validation.validated, true);
  assert.strictEqual(first.governance.approve(proposed.lesson.id, true).ok, true);
  assert.strictEqual(first.governance.recordApplication({
    lessonId: proposed.lesson.id, taskId: "retract-task-01",
    component: "native-store", outcome: "success", ownerConfirmed: true
  }).ok, true);
  assert.strictEqual(first.governance.retrieve({component:"native-store"}).matches.length, 1);

  const refused = first.governance.retract(
    proposed.lesson.id, "Owner confirmation missing", false);
  assert.strictEqual(refused.ok, false);
  const retracted = first.governance.retract(
    proposed.lesson.id, "Lesson caused unsafe retry behavior.", true);
  assert.strictEqual(retracted.ok, true);
  assert.strictEqual(retracted.persisted, true);
  assert.strictEqual(retracted.lesson.stage, "retracted");
  assert.strictEqual(retracted.lesson.applications.length, 1);
  assert.strictEqual(retracted.lesson.retraction.reason,
    "Lesson caused unsafe retry behavior.");
  assert.strictEqual(first.governance.retrieve({component:"native-store"}).matches.length, 0);
  assert.strictEqual(first.governance.recordApplication({
    lessonId: proposed.lesson.id, taskId: "retract-task-02",
    component: "native-store", outcome: "success", ownerConfirmed: true
  }).ok, false);
  assert.strictEqual(first.governance.retract(
    proposed.lesson.id, "Second retraction", true).ok, false);

  const reopened = setup(first.storage);
  const restored = reopened.governance.getLesson(proposed.lesson.id);
  assert.strictEqual(restored.ok, true);
  assert.strictEqual(restored.lesson.stage, "retracted");
  assert.strictEqual(restored.lesson.applications.length, 1);
  assert.strictEqual(reopened.governance.status().retracted, 1);
  assert.strictEqual(reopened.governance.verify().ok, true);
});

test("native governance: owner application correction is append-only and survives reload", () => {
  const first = setup();
  captureFailures(first.kernel, "scanner");
  const proposed = first.governance.propose(proposal("scanner"));
  assert.strictEqual(proposed.ok, true);
  assert.strictEqual(first.governance.validate(proposed.lesson.id, {
    treatment: cases("correct-treated", 8, 8),
    control: cases("correct-control", 4, 8)
  }).validated, true);
  assert.strictEqual(first.governance.approve(proposed.lesson.id, true).ok, true);
  assert.strictEqual(first.governance.recordApplication({
    lessonId: proposed.lesson.id, taskId: "scanner-fix-01",
    component: "scanner", outcome: "success", ownerConfirmed: true
  }).ok, true);

  const refused = first.governance.correctApplication({
    lessonId: proposed.lesson.id, taskId: "scanner-fix-01",
    component: "scanner", previousOutcome: "success",
    outcome: "failure", reason: "Evidence missing",
    ownerConfirmed: false
  });
  assert.strictEqual(refused.ok, false);

  const corrected = first.governance.correctApplication({
    lessonId: proposed.lesson.id, taskId: "scanner-fix-01",
    component: "scanner", previousOutcome: "success",
    outcome: "failure", reason: "The saved task result was misclassified.",
    ownerConfirmed: true
  });
  assert.strictEqual(corrected.ok, true);
  assert.strictEqual(corrected.persisted, true);
  assert.strictEqual(corrected.lesson.applications[0].outcome, "failure");
  assert.strictEqual(corrected.lesson.applications[0].corrections.length, 1);
  assert.strictEqual(corrected.lesson.applications[0].corrections[0].previousOutcome,
    "success");
  assert.strictEqual(corrected.lesson.applications[0].corrections[0].outcome,
    "failure");

  assert.strictEqual(first.governance.correctApplication({
    lessonId: proposed.lesson.id, taskId: "scanner-fix-01",
    component: "scanner", previousOutcome: "success",
    outcome: "failure", reason: "Replay", ownerConfirmed: true
  }).ok, false);

  const reopened = setup(first.storage);
  const lesson = reopened.governance.getLesson(proposed.lesson.id).lesson;
  assert.strictEqual(lesson.applications[0].outcome, "failure");
  assert.strictEqual(lesson.applications[0].corrections.length, 1);
  assert.strictEqual(reopened.governance.verify().ok, true);
});

test("native governance: v1 browser data remains intact while v2 lifecycle evolves on a new key", () => {
  const first = setup();
  captureFailures(first.kernel, "offline-runtime");
  const proposed = first.governance.propose(proposal("offline-runtime"));
  assert.strictEqual(proposed.ok, true);
  const v1Like = first.governance.exportState().export;
  v1Like.version = "apexvoidx-learning-governance-v1";
  const legacyRaw = JSON.stringify(v1Like);
  first.storage.setItem(first.governance.keys.legacyState, legacyRaw);
  first.storage.removeItem(first.governance.keys.state);

  const upgraded = setup(first.storage);
  const legacyLesson = upgraded.governance.getLesson(proposed.lesson.id);
  assert.strictEqual(legacyLesson.ok, true);
  assert.strictEqual(legacyLesson.lesson.stage, "proposed");
  const retired = upgraded.governance.retract(
    proposed.lesson.id, "Retire old local test guidance.", true);
  assert.strictEqual(retired.ok, true);
  assert.strictEqual(first.storage.getItem(upgraded.governance.keys.legacyState),
    legacyRaw, "legacy user state is preserved byte-for-byte");
  const current = JSON.parse(first.storage.getItem(upgraded.governance.keys.state));
  assert.strictEqual(current.version, "apexvoidx-learning-governance-v2");
  assert.strictEqual(current.records.length, v1Like.records.length + 1);
  assert.strictEqual(upgraded.governance.verify().ok, true);
});


test("native governance: failed v2 quota write leaves v1 history intact and does not report retraction", () => {
  const first = setup();
  captureFailures(first.kernel, "native-store");
  const proposed = first.governance.propose(proposal("native-store"));
  assert.strictEqual(proposed.ok, true);
  const legacy = first.governance.exportState().export;
  legacy.version = "apexvoidx-learning-governance-v1";
  const legacyRaw = JSON.stringify(legacy);
  first.storage.setItem(first.governance.keys.legacyState, legacyRaw);
  first.storage.removeItem(first.governance.keys.state);

  const blockedStorage = {
    getItem(key) { return first.storage.getItem(key); },
    setItem(key, value) {
      if (key === first.governance.keys.state) {
        const error = new Error("QuotaExceededError");
        error.name = "QuotaExceededError";
        throw error;
      }
      first.storage.setItem(key, value);
    },
    removeItem(key) { first.storage.removeItem(key); }
  };
  const blocked = governanceApi.createGovernance({
    storage: blockedStorage, hode,
    learningKernel: first.kernel
  });
  const failed = blocked.retract(
    proposed.lesson.id, "Demo quota failure", true);
  assert.strictEqual(failed.ok, false);
  assert.match(failed.reason, /write failed/);
  assert.strictEqual(blocked.getLesson(proposed.lesson.id).lesson.stage, "proposed");
  assert.strictEqual(first.storage.getItem(first.governance.keys.legacyState),
    legacyRaw, "the prior v1 data must remain byte-for-byte unchanged");
  assert.strictEqual(first.storage.getItem(first.governance.keys.state), null,
    "failed v2 write must not leave a partial state");

  const recovered = governanceApi.createGovernance({
    storage: first.storage, hode,
    learningKernel: first.kernel
  });
  const retracted = recovered.retract(
    proposed.lesson.id, "Retry after storage is available", true);
  assert.strictEqual(retracted.ok, true);
  assert.strictEqual(retracted.lesson.stage, "retracted");
  assert.strictEqual(first.storage.getItem(first.governance.keys.legacyState),
    legacyRaw, "successful v2 migration also retains the v1 source bytes");
  assert.strictEqual(recovered.verify().ok, true);
});


test("AVX-08/G-08: caller-supplied comparison remains an internal gate, never independent validation", () => {
  const instance = setup();
  captureFailures(instance.kernel, "native-store");
  const proposed = instance.governance.propose(proposal("native-store"));
  assert.equal(proposed.ok, true);
  const result = instance.governance.validate(proposed.lesson.id, {
    treatment: cases("wp08-treatment", 8, 8),
    control: cases("wp08-control", 4, 8)
  });
  assert.equal(result.ok, true);
  assert.equal(result.validated, true,
    "legacy boolean means only the internal caller-supplied comparison gate passed");
  assert.equal(result.validationBasis, "internal-caller-supplied-comparison-gate");
  assert.equal(result.independentHoldout, false);
  assert.equal(result.independentValidation, false);
  assert.equal(result.validation.caseProvenance, "caller-supplied cases");
  assert.equal(result.validation.validationBasis, "internal-caller-supplied-comparison-gate");
  assert.equal(result.validation.independentHoldout, false);
  assert.equal(result.validation.independentValidation, false);
  const retrieved = instance.governance.retrieve({ component: "native-store" });
  assert.equal(retrieved.ok, true);
  assert.equal(retrieved.matches[0].classification,
    "APEXVOIDX-internal-caller-supplied-comparison-gate-passed-guidance");
  assert.equal(retrieved.matches[0].legacyStage, "validated");
});
