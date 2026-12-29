/* Lesson Loop v1 (Step 2, 2026-12-28): CLR operational loop.
   Synthetic mechanism only; no learning claim, rating 3.8/5,
   ACI candidate cap untouched. Isolated storage only. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const clr = require("../site/assets/resilience.js");
const atomic = require("../site/assets/atomic-store.js");
const aci = require("../site/assets/aci.js");
const harness = require("../tools/lesson-loop-experiment.js");

const LEDGER_KEY = "apexvoidx-clr-ledger-v1";
const PIN_KEY = "apexvoidx-clr-pin-v1";
const SENTINEL_KEY = "apexvoidx-clr-sentinel-v1";
/* Genuine synthetic harness token: bare synthetic strings no
   longer confer the class (defect A fix). */
const HARNESS_TOKEN =
  clr.syntheticMechanismToken("fault-injection-harness");
const INTEL_SRC = fs.readFileSync(
  path.join(__dirname, "../site/assets/intelligence.js"), "utf8");

function memStorage(seed) {
  const m = new Map(seed || []);
  return { getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; }, _map: m };
}
function episodeInput(extra) {
  return Object.assign({
    operationKind: "aci-capture", component: "aci-store",
    failureClass: "persistence-result-unchecked",
    outcome: "failure",
    detail: "Persist result false and record absent on read-back.",
    evidenceClass: "synthetic", mechanismObserved: true,
    mechanismToken: HARNESS_TOKEN,
    sourceIdentity: "fault-injection-harness",
    evidenceRefs: ["case-1"], triggerTags: ["persistence"],
    observedFacts: { persistOk: false, persistResultChecked: true,
      surfaced: false, readbackVerified: true,
      errorReason: "write-failed" }
  }, extra || {});
}
function ledgerWithCandidate() {
  const l = clr.createLedger();
  l.seedHistorical();
  const ep = l.captureEpisode(episodeInput());
  assert.equal(ep.ok, true);
  const lesson = l.proposeLessonFromEpisode(ep.episode.id);
  assert.equal(lesson.ok, true);
  return { ledger: l, episode: ep.episode, lesson: lesson.lesson };
}

/* ---- seedHistorical bug (verified): approved + applications ---- */

test("seedHistorical preserves approved stage and applications", () => {
  const l = clr.createLedger();
  l.seedHistorical();
  const id = "lesson-stale-hash-2026-12-21";
  assert.equal(l.approveLesson(id, { owner: true }).ok, true);
  assert.equal(l.recordApplication(id,
    { context: "manifest check", success: true }).ok, true);
  const eventsBefore = l.status().events;
  assert.deepEqual(l.seedHistorical().seeded, []);
  assert.equal(l._lessons()[id].stage, "approved");
  assert.equal(l._lessons()[id].applications.length, 1);
  assert.equal(l.status().events, eventsBefore,
    "idempotent seed appends no event");
  /* Cross-session: export -> fresh import -> seed again. */
  const state = l.exportState().state;
  const l2 = clr.createLedger();
  assert.equal(l2.importState(state).ok, true);
  assert.equal(l2._lessons()[id].stage, "approved",
    "approval event in chain restores approved historical");
  l2.seedHistorical();
  assert.equal(l2._lessons()[id].stage, "approved");
  assert.equal(l2._lessons()[id].applications.length, 1);
});

test("imported approved historical without approval event demotes", () => {
  const l = clr.createLedger();
  l.seedHistorical();
  const state = l.exportState().state;
  state.lessons["lesson-stale-hash-2026-12-21"].stage = "approved";
  state.lessonsDigest = clr.hash(clr.stableStringify(state.lessons));
  const l2 = clr.createLedger();
  assert.equal(l2.importState(state).ok, true);
  assert.equal(l2._lessons()["lesson-stale-hash-2026-12-21"].stage,
    "validated");
});

/* ---- episode capture / candidate derivation ---- */

test("episode provenance labels: synthetic vs asserted downgrade", () => {
  const l = clr.createLedger();
  const genuine = l.captureEpisode(episodeInput());
  assert.equal(genuine.episode.evidenceClass, "synthetic");
  /* Token-honoured synthetic keeps its harness source. */
  assert.equal(genuine.episode.sourceIdentity,
    "fault-injection-harness");
  assert.equal(genuine.episode.declaredSourceIdentity, null);
  const forged = l.captureEpisode(episodeInput({
    id: "forged-1", evidenceClass: "independently-observed",
    mechanismObserved: false, sourceIdentity: "caller",
    verified: true, approved: true, validated: true }));
  assert.equal(forged.episode.evidenceClass, "caller-asserted");
  assert.equal(forged.episode.declaredEvidenceClass,
    "independently-observed");
  assert.equal(forged.episode.verified, undefined);
  const simulated = l.captureEpisode(episodeInput({
    id: "sim-1", evidenceClass: "simulated" }));
  assert.equal(simulated.episode.evidenceClass, "simulated");
  assert.equal(l.captureEpisode(episodeInput({
    failureClass: "invented-class" })).ok, false);
  assert.equal(l.captureEpisode(episodeInput({
    id: genuine.episode.id })).ok, false, "duplicate id refused");
});

test("candidate lesson derives only from failure episode, closed catalogue", () => {
  const { ledger, lesson } = ledgerWithCandidate();
  assert.equal(lesson.stage, "proposed");
  assert.equal(lesson.validation, null);
  assert.ok(lesson.prescriptionActions.includes(
    "check-persist-result"));
  assert.ok(lesson.prescriptionActions.includes("verify-readback"));
  assert.equal(lesson.evidenceClass, "synthetic");
  assert.ok(lesson.uncertainty.length > 10);
  const okEp = ledger.captureEpisode(episodeInput({
    id: "ok-1", outcome: "success" }));
  assert.equal(ledger.proposeLessonFromEpisode(okEp.episode.id).ok,
    false);
  assert.equal(ledger.proposeLessonFromEpisode("nope").ok, false);
  /* Repeat episode supports same candidate, contradictions kept. */
  const ep2 = ledger.captureEpisode(episodeInput({
    id: "ep-2", contradictions: ["readback later present"] }));
  const again = ledger.proposeLessonFromEpisode(ep2.episode.id);
  assert.equal(again.ok, true);
  assert.equal(again.lesson.supportEpisodeIds.length, 2);
  assert.ok(again.lesson.contradictions.includes(
    "readback later present"));
  assert.equal(again.lesson.stage, "proposed");
});

/* ---- retrieval stage filter / prevention gate ---- */

test("unvalidated candidate never drives prevention", () => {
  const { ledger, lesson } = ledgerWithCandidate();
  const begun = ledger.beginOperation({
    description: "Persist ACI capture", component: "aci-store",
    operationKind: "aci-capture",
    tags: ["persistence", "persist-result"],
    includeCandidates: true });
  assert.equal(begun.applyPrevention, false);
  assert.ok(begun.candidateRecognized.some(
    (r) => r.lessonId === lesson.id && r.candidateUnverified));
  assert.equal(ledger.retrieve({ tags: ["persistence"] })
    .lessons.length, 0, "default retrieve is prevention-grade only");
  const withCand = ledger.retrieve({ tags: ["persistence"],
    includeCandidates: true });
  assert.ok(withCand.lessons.some((x) =>
    x.lesson.id === lesson.id && x.lesson.candidateUnverified));
  /* Validated historical still drives prevention. */
  const hist = ledger.beginOperation({
    description: "deploy hash manifest check", tags: ["manifest"] });
  assert.equal(hist.applyPrevention, true);
});

/* ---- application / outcome / evaluation dispositions ---- */

test("application outcomes evaluate retain/revise/quarantine/reject, never validate", () => {
  function fresh() { return ledgerWithCandidate(); }
  let { ledger, lesson } = fresh();
  assert.equal(ledger.evaluateLesson(lesson.id, {}).disposition,
    "insufficient-evidence");
  for (let i = 0; i < 3; i++)
    ledger.recordLessonApplication(lesson.id, {
      context: "later op " + i, outcome: "success",
      evidenceClass: "synthetic", mechanismToken: HARNESS_TOKEN,
      sourceIdentity: "fault-injection-harness",
      actionsTaken: ["check-persist-result", "verify-readback"],
      baselineActions: ["check-persist-result"] });
  let ev = ledger.evaluateLesson(lesson.id, {});
  assert.equal(ev.disposition, "retained");
  assert.equal(ev.stage, "proposed", "retain never validates");
  assert.equal(ledger.approveLesson(lesson.id, { owner: true }).ok,
    false);

  ({ ledger, lesson } = fresh());
  ledger.recordLessonApplication(lesson.id,
    { context: "a", outcome: "success" });
  ledger.recordLessonApplication(lesson.id,
    { context: "a2", outcome: "success" });
  ledger.recordLessonApplication(lesson.id,
    { context: "b", outcome: "failure",
      contradictions: ["guard caused delay"] });
  ev = ledger.evaluateLesson(lesson.id, {});
  assert.equal(ev.disposition, "revised");
  assert.ok(ev.revisedLesson);
  assert.equal(ev.revisedLesson.stage, "proposed");
  assert.equal(ev.revisedLesson.supersedes, lesson.id);
  assert.equal(ledger.retrieve({ tags: ["persistence"],
    includeCandidates: true }).lessons
    .some((x) => x.lesson.id === lesson.id), false,
    "superseded lesson excluded from retrieval");

  ({ ledger, lesson } = fresh());
  ledger.recordLessonApplication(lesson.id,
    { context: "a", outcome: "failure" });
  ledger.recordLessonApplication(lesson.id,
    { context: "b", outcome: "failure" });
  ledger.recordLessonApplication(lesson.id,
    { context: "b2", outcome: "success" });
  assert.equal(ledger.evaluateLesson(lesson.id, {}).disposition,
    "quarantined");
  assert.equal(ledger.recordLessonApplication(lesson.id,
    { context: "c", outcome: "success" }).ok, false,
    "quarantined lesson refuses applications");

  ({ ledger, lesson } = fresh());
  for (let i = 0; i < 3; i++)
    ledger.recordLessonApplication(lesson.id,
      { context: "f" + i, outcome: "failure" });
  ledger.recordLessonApplication(lesson.id,
    { context: "s", outcome: "success" });
  assert.equal(ledger.evaluateLesson(lesson.id, {}).disposition,
    "rejected");

  /* Owner-directed disposition requires owner === true exactly. */
  ({ ledger, lesson } = fresh());
  assert.equal(ledger.evaluateLesson(lesson.id,
    { disposition: "quarantined", owner: "true" }).ok, false);
  assert.equal(ledger.evaluateLesson(lesson.id,
    { disposition: "quarantined", owner: true }).disposition,
    "quarantined");
  assert.equal(ledger._lessons()[lesson.id].stage, "proposed");
});

test("fabricated validation/promotion refused on import", () => {
  const { ledger, lesson } = ledgerWithCandidate();
  const state = ledger.exportState().state;
  const forged = JSON.parse(JSON.stringify(state));
  forged.lessons[lesson.id].stage = "approved";
  forged.lessons[lesson.id].validation = { validated: true };
  forged.lessons[lesson.id].confidence = 1;
  forged.lessons[lesson.id].disposition = "retained";
  forged.lessonsDigest = clr.hash(clr.stableStringify(forged.lessons));
  const l2 = clr.createLedger();
  assert.equal(l2.importState(forged).ok, true);
  const imported = l2._lessons()[lesson.id];
  assert.equal(imported.stage, "proposed");
  assert.equal(imported.validation, null);
  assert.ok(imported.confidence <= 0.8);
  assert.equal(l2.approveLesson(lesson.id, { owner: true }).ok, false);
  /* Tampered episode digest refused whole. */
  const tampered = JSON.parse(JSON.stringify(state));
  tampered.episodes[0].detail = "rewritten history";
  assert.equal(clr.createLedger().importState(tampered).ok, false);
  /* Malformed episode records dropped, valid preserved. */
  const malformed = JSON.parse(JSON.stringify(state));
  malformed.episodes.push({ id: "bad", failureClass: "nope" },
    null, { __proto__: { polluted: true } });
  malformed.episodesDigest =
    clr.hash(clr.stableStringify(malformed.episodes));
  const l3 = clr.createLedger();
  assert.equal(l3.importState(malformed).ok, true);
  assert.equal(l3._episodes().length, 1);
  assert.equal({}.polluted, undefined);
});

test("validateLesson multiplicity bar rises per attempt, cap stays", () => {
  const l = clr.createLedger();
  l.proposeLesson({ id: "m1", title: "T", prevention: "P", tags: [] });
  const cases = (p, w, n) => Array.from({ length: n },
    (_, i) => ({ caseId: p + i, success: i < w }));
  /* Improvement 0.20 passes base bar 0.15 on attempt 1... */
  const v1 = l.validateLesson("m1",
    { treatment: cases("a", 6, 10), control: cases("b", 4, 10) });
  assert.equal(v1.ok, true);
  assert.equal(v1.validation.effectiveBar, 0.15);
  assert.equal(l._lessons()["m1"].stage, "proposed");
  /* ...but the same margin fails the raised bar on attempt 2. */
  const v2 = l.validateLesson("m1",
    { treatment: cases("c", 6, 10), control: cases("d", 4, 10) });
  assert.equal(v2.ok, false);
  assert.match(v2.reason, /effective bar/);
});

/* ---- hardened writer ---- */

test("writer: persist/load round-trip, noop, cross-session retrieval", () => {
  const storage = memStorage();
  const store = clr.createLedgerStore(storage,
    { atomicStore: atomic, synthetic: true });
  assert.equal(store.load().loaded, true);
  store.ledger.seedHistorical();
  const ep = store.ledger.captureEpisode(episodeInput());
  store.ledger.proposeLessonFromEpisode(ep.episode.id);
  assert.equal(store.isDirty(), true);
  assert.equal(store.persist().ok, true);
  assert.equal(store.persist().noop, true);
  /* Fresh instance (restart): lesson retrieved, still candidate. */
  const store2 = clr.createLedgerStore(storage,
    { atomicStore: atomic, synthetic: true });
  assert.equal(store2.load().loaded, true);
  const begun = store2.ledger.beginOperation({
    description: "Persist ACI capture", component: "aci-store",
    operationKind: "aci-capture", tags: ["persistence"],
    includeCandidates: true });
  assert.equal(begun.applyPrevention, false);
  assert.ok(begun.candidateRecognized.length >= 1);
  assert.equal(store2.ledger.status().episodes, 1);
});

test("writer: corrupt ledger quarantined byte-exact, fail closed", () => {
  const storage = memStorage([[LEDGER_KEY, "{corrupt-bytes"],
    [LEDGER_KEY + ".corrupt", "earlier-evidence"]]);
  const store = clr.createLedgerStore(storage,
    { atomicStore: atomic });
  const loaded = store.load();
  assert.equal(loaded.loaded, false);
  assert.equal(store.corrupt.quarantineKey, LEDGER_KEY + ".corrupt.2",
    "occupied slot never overwritten");
  assert.equal(storage.getItem(LEDGER_KEY), "{corrupt-bytes",
    "original preserved in place");
  assert.equal(storage.getItem(LEDGER_KEY + ".corrupt"),
    "earlier-evidence");
  assert.equal(storage.getItem(LEDGER_KEY + ".corrupt.2"),
    "{corrupt-bytes");
  assert.equal(store.persist().ok, false, "persist refuses corrupt");
  assert.equal(storage.getItem(LEDGER_KEY), "{corrupt-bytes");
});

test("writer: corrupt pin fails closed, never trusts ledger", () => {
  const storage = memStorage();
  const store = clr.createLedgerStore(storage,
    { atomicStore: atomic });
  store.load(); store.ledger.seedHistorical();
  assert.equal(store.persist().ok, true);
  storage.setItem(PIN_KEY, "not-json");
  const store2 = clr.createLedgerStore(storage,
    { atomicStore: atomic });
  assert.equal(store2.load().loaded, false);
  assert.equal(store2.corrupt.status, "pin-corrupt");
  assert.equal(storage.getItem(PIN_KEY + ".corrupt"), "not-json");
  assert.equal(store2.persist().ok, false);
});

test("writer: rollback (ledger absent, pin present) refused", () => {
  const storage = memStorage();
  const store = clr.createLedgerStore(storage,
    { atomicStore: atomic });
  store.load(); store.ledger.seedHistorical(); store.persist();
  const pinRaw = storage.getItem(PIN_KEY);
  storage.removeItem(LEDGER_KEY);
  const store2 = clr.createLedgerStore(storage,
    { atomicStore: atomic });
  const loaded = store2.load();
  assert.equal(loaded.loaded, false);
  assert.equal(store2.corrupt.status, "rollback");
  /* Rollback quarantine surfacing: pin bytes copied byte-exact,
     note does not falsely claim a copy failure. */
  assert.equal(store2.corrupt.pinQuarantineKey,
    PIN_KEY + ".corrupt");
  assert.equal(storage.getItem(PIN_KEY + ".corrupt"), pinRaw);
  assert.match(loaded.note, /no ledger bytes present to copy/);
  assert.match(loaded.note, /pin copy quarantined/);
  assert.doesNotMatch(loaded.note, /FAILED/);
  assert.equal(storage.getItem(LEDGER_KEY), null);
  assert.equal(storage.getItem(PIN_KEY), pinRaw);
});

test("writer: persist failure surfaced and episode captured", () => {
  const storage = memStorage();
  const store = clr.createLedgerStore(storage,
    { atomicStore: atomic, synthetic: true });
  store.load(); store.ledger.seedHistorical();
  const realSet = storage.setItem;
  storage.setItem = () => { throw new Error("QuotaExceededError"); };
  const result = store.persist();
  assert.equal(result.ok, false);
  assert.ok(result.reason);
  storage.setItem = realSet;
  /* Failure episode + candidate lesson recorded for next persist. */
  assert.ok(store.ledger.status().episodes >= 1);
  const retry = store.persist();
  assert.equal(retry.ok, true, "recovery persist succeeds");
  const store2 = clr.createLedgerStore(storage,
    { atomicStore: atomic });
  store2.load();
  assert.ok(store2.ledger.status().episodes >= 1);
});

test("writer: rival tab merge preserves both writers", () => {
  const storage = memStorage();
  const a = clr.createLedgerStore(storage, { atomicStore: atomic });
  a.load(); a.ledger.seedHistorical(); a.persist();
  const b = clr.createLedgerStore(storage, { atomicStore: atomic });
  b.load();
  a.ledger.capture({ category: "operation", title: "Writer A",
    detail: "a", component: "test", tags: [], outcome: "neutral" });
  assert.equal(a.persist().ok, true);
  const ep = b.ledger.captureEpisode(episodeInput({ id: "b-ep" }));
  b.ledger.proposeLessonFromEpisode(ep.episode.id);
  const merged = b.persist();
  assert.equal(merged.ok, true, JSON.stringify(merged));
  const titles = b.ledger._events().map((e) => e.title);
  assert.ok(titles.includes("Writer A"), "rival event preserved");
  assert.equal(b.ledger.status().episodes, 1);
  assert.equal(b.ledger.status().chainValid, true);
  const c = clr.createLedgerStore(storage, { atomicStore: atomic });
  c.load();
  assert.ok(c.ledger._events().some((e) => e.title === "Writer A"));
  assert.equal(c.ledger.status().episodes, 1);
});

test("writer: quarantine claim false when copy cannot land", () => {
  const storage = memStorage([[LEDGER_KEY, "{bad"]]);
  const realSet = storage.setItem;
  storage.setItem = (k, v) => {
    if (k.includes(".corrupt")) throw new Error("quota");
    realSet(k, v);
  };
  const store = clr.createLedgerStore(storage,
    { atomicStore: atomic });
  const loaded = store.load();
  assert.equal(loaded.loaded, false);
  assert.equal(store.corrupt.quarantineKey, null);
  assert.match(store.corrupt.quarantineError, /quarantine/);
  assert.match(loaded.note, /quarantine copy FAILED/);
});

/* ---- inventory / wiring surfaces ---- */

test("CLR quarantine keys in backup inventory and allowlist", () => {
  assert.ok(atomic.KNOWN_STORES.includes(LEDGER_KEY + ".corrupt"));
  assert.ok(atomic.KNOWN_STORES.includes(PIN_KEY + ".corrupt"));
  assert.equal(atomic.isClrQuarantineKey(
    LEDGER_KEY + ".corrupt.100"), true);
  assert.equal(atomic.isClrQuarantineKey(
    LEDGER_KEY + ".corrupt.101"), false);
  assert.equal(atomic.isKnownStoreName(PIN_KEY + ".corrupt.2"), true);
  const storage = memStorage([[LEDGER_KEY + ".corrupt.7", "bytes"]]);
  const collected = atomic.collectStores(storage);
  assert.equal(collected.stores[LEDGER_KEY + ".corrupt.7"]
    .__corruptRaw, "bytes");
});

test("intelligence wiring: hook, no write-on-render, surface persist", () => {
  assert.match(INTEL_SRC, /clrBeginPersistenceOperation/);
  assert.match(INTEL_SRC, /clrFinishPersistenceOperation/);
  assert.match(INTEL_SRC, /createLedgerStore/);
  assert.match(INTEL_SRC, /store\.isDirty\(\)/);
  assert.match(INTEL_SRC, /did NOT persist/);
  assert.doesNotMatch(INTEL_SRC, /-quarantine", raw/);
  assert.doesNotMatch(INTEL_SRC,
    /storage full\/blocked: panel still renders/);
});

test("ACI cap untouched: candidate lessons never escalate", () => {
  const src = fs.readFileSync(
    path.join(__dirname, "../site/assets/aci.js"), "utf8");
  assert.match(src, /function lessonHeldOutValidated\(L\) \{\s*void L;\s*return false;/);
  const plan = aci.plan({ claim: "x will happen", sourceTier: "social",
    corroboration: 0, extraordinary: "extraordinary", flags: [] },
    { events: [], strategies: [], quarantined: false });
  assert.ok(plan.action);
});

/* ---- experiment harness ---- */

test("harness arms: baseline/sham/lesson paired, rubric from read-back", () => {
  const cases = [
    { id: "h-quota", kind: "fault", fault: "quota-write",
      operation: "capture-investigation", recoverable: false,
      escalationRequired: true },
    { id: "h-transient", kind: "fault", fault: "transient-quota",
      operation: "capture-investigation", recoverable: true,
      escalationRequired: false },
    { id: "h-corrupt", kind: "fault", fault: "corrupt-existing",
      operation: "capture-outcome", recoverable: false,
      escalationRequired: true },
    { id: "h-lease", kind: "fault", fault: "lease-held",
      operation: "capture-investigation", recoverable: true,
      escalationRequired: false },
    { id: "h-ok", kind: "no-fault", fault: "none",
      operation: "capture-investigation", recoverable: false,
      escalationRequired: false }
  ];
  const result = harness.runExperiment(cases);
  const row = (arm, id) => result.rows.find(
    (r) => r.arm === arm && r.caseId === id);
  assert.equal(row("B", "h-quota").handled, true);
  assert.equal(row("B", "h-quota").escalated, true);
  assert.equal(row("B", "h-quota").diagnosed,
    "storage-write-failed");
  assert.equal(row("A", "h-quota").handled, false);
  assert.equal(row("C", "h-quota").handled, false);
  assert.equal(row("C", "h-quota").retrieved, true,
    "sham retrieval equivalent");
  assert.equal(row("B", "h-transient").recovered, true);
  assert.equal(row("B", "h-corrupt").diagnosed, "corrupt-state");
  /* Unexpired rival lease: diagnosed from the lease record,
     never deleted or retried against, escalated unrecovered. */
  assert.equal(row("B", "h-lease").diagnosed,
    "writer-lease-held");
  assert.equal(row("B", "h-lease").retried, false);
  assert.equal(row("B", "h-lease").recovered, false);
  assert.equal(row("B", "h-lease").escalated, true);
  assert.equal(row("B", "h-lease").handled, true);
  assert.equal(row("A", "h-lease").handled, false);
  assert.equal(row("C", "h-lease").handled, false);
  assert.equal(row("B", "h-ok").handled, true);
  assert.equal(result.summary.B.falseSuccess, 0);
  assert.equal(result.evidenceClass, "synthetic");
  assert.equal(result.gates.preregisteredSize, false);
  assert.throws(() => harness.runExperiment(
    [{ id: "x", kind: "fault", fault: "nope",
       operation: "capture-investigation" }]), /unknown fault/);
});

test("harness smoke: preregistered shape and gates computed", () => {
  const result = harness.runExperiment(harness.smokeCases());
  assert.equal(result.summary.B.faultTotal, 60);
  assert.equal(result.summary.B.noFaultTotal, 20);
  assert.equal(result.summary.B.recoverableTotal, 35);
  assert.equal(result.summary.B.escalationTotal, 25);
  assert.equal(result.gates.preregisteredSize, true);
  assert.equal(typeof result.gates.mcnemarP, "number");
  assert.ok(result.summary.B.materialChange >= 18);
  assert.equal(result.summary.B.falseSuccess, 0);
  /* Honest smoke drop preserved: with oracle retry and
     unexpired-lease deletion removed, B recovery is 18/35
     (lease-held cases diagnose + escalate, never recover),
     so the recovery gate and lessonEffectDemonstrated fail
     even though handled/diagnosis/retry/no-fault gates pass. */
  assert.equal(result.summary.A.faultHandled, 6);
  assert.equal(result.summary.B.faultHandled, 60);
  assert.equal(result.summary.C.faultHandled, 6);
  assert.equal(result.summary.B.recovered, 18);
  assert.equal(result.summary.B.diagnosed, 54);
  assert.equal(result.summary.B.diagnosisDenominator, 54);
  assert.equal(result.summary.B.inappropriateRetry, 0);
  assert.equal(result.summary.B.retryOnUnrecoverable, 5);
  assert.equal(result.summary.B.noFaultHandled, 20);
  assert.equal(result.gates.recovery32of35, false);
  assert.equal(result.gates.diagnosis48of60, true);
  assert.equal(result.gates.retryAppropriate, true);
  assert.equal(result.gates.noFault19of20, true);
  assert.equal(result.gates.lessonEffectDemonstrated, false);
  /* CLI smoke runs and labels synthetic. */
  const out = execFileSync(process.execPath,
    [path.join(__dirname, "../tools/lesson-loop-experiment.js"),
     "--smoke"], { encoding: "utf8" });
  assert.match(out, /synthetic/);
});

test("cross-session retrieval in a fresh process, isolated storage", () => {
  const os = require("node:os");
  const storage = memStorage();
  const store = clr.createLedgerStore(storage,
    { atomicStore: atomic, synthetic: true });
  store.load(); store.ledger.seedHistorical();
  const ep = store.ledger.captureEpisode(episodeInput());
  store.ledger.proposeLessonFromEpisode(ep.episode.id);
  assert.equal(store.persist().ok, true);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "clr-loop-"));
  const file = path.join(dir, "storage.json");
  fs.writeFileSync(file, JSON.stringify([...storage._map.entries()]));
  const script = `
    const fs = require("node:fs");
    const clr = require(${JSON.stringify(
      path.join(__dirname, "../site/assets/resilience.js"))});
    const atomic = require(${JSON.stringify(
      path.join(__dirname, "../site/assets/atomic-store.js"))});
    const m = new Map(JSON.parse(fs.readFileSync(
      ${JSON.stringify(file)}, "utf8")));
    const storage = { getItem: (k) => m.has(k) ? m.get(k) : null,
      setItem: (k, v) => m.set(k, String(v)),
      removeItem: (k) => m.delete(k) };
    const store = clr.createLedgerStore(storage,
      { atomicStore: atomic, synthetic: true });
    const loaded = store.load();
    const begun = store.ledger.beginOperation({
      description: "Persist ACI capture", component: "aci-store",
      operationKind: "aci-capture", tags: ["persistence"],
      includeCandidates: true });
    console.log(JSON.stringify({ loaded: loaded.loaded,
      applyPrevention: begun.applyPrevention,
      candidates: begun.candidateRecognized.map((r) => r.lessonId),
      episodes: store.ledger.status().episodes }));
  `;
  const out = JSON.parse(execFileSync(process.execPath,
    ["-e", script], { encoding: "utf8" }));
  assert.equal(out.loaded, true);
  assert.equal(out.applyPrevention, false);
  assert.ok(out.candidates.some((id) =>
    id.startsWith("lesson-persistence-result-unchecked")));
  assert.equal(out.episodes, 1);
  fs.rmSync(dir, { recursive: true, force: true });
});


/* ---- review blockers: adversarial regressions ---- */

test("evidence class: public caller cannot assert independently-observed", () => {
  const l = clr.createLedger();
  const spoof = l.captureEpisode(episodeInput({
    id: "spoof-1", evidenceClass: "independently-observed",
    mechanismObserved: true,
    sourceIdentity: "aci-persist-result" }));
  assert.equal(spoof.episode.evidenceClass, "caller-asserted");
  assert.equal(spoof.episode.declaredEvidenceClass,
    "independently-observed");
  assert.equal(spoof.episode.sourceIdentity, "caller-asserted");
  assert.equal(spoof.episode.declaredSourceIdentity,
    "aci-persist-result");
  const lesson = l.proposeLessonFromEpisode(spoof.episode.id);
  assert.equal(lesson.lesson.evidenceClass, "caller-asserted");
  /* Synthetic token honours synthetic + source, nothing more. */
  const token = clr.syntheticMechanismToken(
    "fault-injection-harness");
  const syn = l.captureEpisode(episodeInput({
    id: "syn-token", mechanismToken: token }));
  assert.equal(syn.episode.evidenceClass, "synthetic");
  assert.equal(syn.episode.sourceIdentity,
    "fault-injection-harness");
  const synSpoof = l.captureEpisode(episodeInput({
    id: "syn-spoof", mechanismToken: token,
    evidenceClass: "independently-observed" }));
  assert.equal(synSpoof.episode.evidenceClass,
    "caller-asserted");
  /* Application evidence likewise. */
  const { ledger, lesson: cand } = ledgerWithCandidate();
  const app = ledger.recordLessonApplication(cand.id, {
    context: "op", outcome: "success",
    evidenceClass: "independently-observed",
    mechanismObserved: true,
    sourceIdentity: "intelligence-operation-hook" });
  assert.equal(app.application.evidenceClass, "caller-asserted");
  assert.equal(app.application.declaredEvidenceClass,
    "independently-observed");
});

test("evidence class: import downgrades independently-observed", () => {
  const { ledger, lesson } = ledgerWithCandidate();
  const forged = JSON.parse(JSON.stringify(
    ledger.exportState().state));
  forged.episodes[0].evidenceClass = "independently-observed";
  forged.episodes[0].declaredEvidenceClass =
    "independently-observed";
  forged.episodes[0].sourceIdentity = "aci-persist-result";
  forged.episodesDigest =
    clr.hash(clr.stableStringify(forged.episodes));
  forged.lessons[lesson.id].evidenceClass =
    "independently-observed";
  forged.lessons[lesson.id].sourceIdentity =
    "intelligence-operation-hook";
  forged.lessons[lesson.id].applications = [{
    at: "2026-12-28T00:00:00.000Z", context: "forged app",
    success: true, outcome: "success",
    evidenceClass: "independently-observed",
    sourceIdentity: "aci-persist-result",
    evidenceRefs: [], actionsTaken: [], baselineActions: [],
    materialChange: false, candidate: true }];
  forged.lessonsDigest =
    clr.hash(clr.stableStringify(forged.lessons));
  const l2 = clr.createLedger();
  assert.equal(l2.importState(forged).ok, true);
  assert.equal(l2._episodes()[0].evidenceClass,
    "caller-asserted");
  assert.equal(l2._episodes()[0].declaredEvidenceClass,
    "independently-observed");
  assert.equal(l2._lessons()[lesson.id].evidenceClass,
    "caller-asserted");
  assert.equal(l2._lessons()[lesson.id]
    .applications[0].evidenceClass, "caller-asserted");
  /* Historical report-backed lesson keeps its class. */
  assert.equal(l2._lessons()["lesson-stale-hash-2026-12-21"]
    .evidenceClass, "independently-observed");
});

test("writer: exact pin binds longer and lesson-wiped state", () => {
  const storage = memStorage();
  const store = clr.createLedgerStore(storage,
    { atomicStore: atomic });
  store.load(); store.ledger.seedHistorical();
  assert.equal(store.persist().ok, true);
  const pinV1 = storage.getItem(PIN_KEY);
  assert.ok(JSON.parse(pinV1).episodesDigest,
    "new pins carry episodes digest");
  store.ledger.capture({ category: "operation", title: "more",
    detail: "d", component: "t", tags: [], outcome: "neutral" });
  assert.equal(store.persist().ok, true);
  const longerRaw = storage.getItem(LEDGER_KEY);
  /* Longer ledger against the older pin: refused whole. */
  storage.setItem(PIN_KEY, pinV1);
  let probe = clr.createLedgerStore(storage,
    { atomicStore: atomic });
  assert.equal(probe.load().loaded, false);
  assert.equal(probe.corrupt.status, "pin-mismatch");
  assert.equal(storage.getItem(LEDGER_KEY), longerRaw);
  /* Longer + lessons wiped (digest recomputed) + old pin. */
  const wiped = JSON.parse(longerRaw);
  wiped.lessons = {};
  wiped.lessonsDigest = clr.hash(clr.stableStringify({}));
  storage.setItem(LEDGER_KEY, JSON.stringify(wiped));
  probe = clr.createLedgerStore(storage, { atomicStore: atomic });
  assert.equal(probe.load().loaded, false);
  assert.equal(probe.corrupt.status, "pin-mismatch");
  /* Episodes wiped with recomputed digest, pin intact. */
  const storage2 = memStorage();
  const s2 = clr.createLedgerStore(storage2,
    { atomicStore: atomic });
  s2.load(); s2.ledger.seedHistorical();
  const ep = s2.ledger.captureEpisode(episodeInput());
  s2.ledger.proposeLessonFromEpisode(ep.episode.id);
  assert.equal(s2.persist().ok, true);
  const tampered = JSON.parse(storage2.getItem(LEDGER_KEY));
  tampered.episodes = [];
  tampered.episodesDigest = clr.hash(clr.stableStringify([]));
  storage2.setItem(LEDGER_KEY, JSON.stringify(tampered));
  const probe2 = clr.createLedgerStore(storage2,
    { atomicStore: atomic });
  assert.equal(probe2.load().loaded, false);
  assert.equal(probe2.corrupt.status, "pin-mismatch");
  /* Legacy pin without episodesDigest still loads exact. */
  const storage3 = memStorage();
  const s3 = clr.createLedgerStore(storage3,
    { atomicStore: atomic });
  s3.load(); s3.ledger.seedHistorical(); s3.persist();
  const legacyPin = JSON.parse(storage3.getItem(PIN_KEY));
  delete legacyPin.episodesDigest;
  storage3.setItem(PIN_KEY, JSON.stringify(legacyPin));
  const probe3 = clr.createLedgerStore(storage3,
    { atomicStore: atomic });
  assert.equal(probe3.load().loaded, true);
});

test("writer: rival deletion/rollback/fork fails closed, no rewrite", () => {
  function seeded() {
    const storage = memStorage();
    const a = clr.createLedgerStore(storage,
      { atomicStore: atomic });
    a.load(); a.ledger.seedHistorical(); a.persist();
    a.ledger.capture({ category: "operation", title: "base",
      detail: "d", component: "t", tags: [], outcome: "neutral" });
    a.persist();
    return { storage, a,
      ledgerRaw: storage.getItem(LEDGER_KEY),
      pinRaw: storage.getItem(PIN_KEY) };
  }
  /* Deletion with pin intact (review probe). */
  let { storage, a, pinRaw } = seeded();
  storage.removeItem(LEDGER_KEY);
  a.ledger.capture({ category: "operation", title: "local",
    detail: "d", component: "t", tags: [], outcome: "neutral" });
  let result = a.persist();
  assert.equal(result.ok, false);
  assert.equal(result.reason, "rival-absent-rollback");
  assert.equal(storage.getItem(LEDGER_KEY), null,
    "history not rewritten as a fresh length-1 ledger");
  assert.equal(storage.getItem(PIN_KEY), pinRaw);
  assert.equal(result.pinQuarantineKey, PIN_KEY + ".corrupt");
  /* Shorter rival with its own exact pin pair restored. */
  ({ storage, a } = seeded());
  const short = clr.createLedger();
  short.seedHistorical();
  const shortState = short.exportState().state;
  const shortRaw = JSON.stringify(shortState);
  const shortPin = JSON.stringify({ length: shortState.length,
    head: shortState.head,
    lessonsDigest: shortState.lessonsDigest,
    episodesDigest: shortState.episodesDigest });
  storage.setItem(LEDGER_KEY, shortRaw);
  storage.setItem(PIN_KEY, shortPin);
  storage.setItem(SENTINEL_KEY, JSON.stringify({ version: 1,
    length: shortState.length, head: shortState.head,
    lessonsDigest: shortState.lessonsDigest,
    episodesDigest: shortState.episodesDigest }));
  a.ledger.capture({ category: "operation", title: "local2",
    detail: "d", component: "t", tags: [], outcome: "neutral" });
  result = a.persist();
  assert.equal(result.ok, false);
  assert.equal(result.reason, "rival-rollback-or-fork");
  assert.equal(storage.getItem(LEDGER_KEY), shortRaw);
  assert.equal(storage.getItem(PIN_KEY), shortPin);
  /* Forked rival: same length, divergent chain, exact pin. */
  ({ storage, a } = seeded());
  const fork = clr.createLedger();
  fork.seedHistorical();
  fork.capture({ category: "operation", title: "fork",
    detail: "d", component: "t", tags: [], outcome: "neutral" });
  const forkState = fork.exportState().state;
  const forkRaw = JSON.stringify(forkState);
  const forkPin = JSON.stringify({ length: forkState.length,
    head: forkState.head,
    lessonsDigest: forkState.lessonsDigest,
    episodesDigest: forkState.episodesDigest });
  storage.setItem(LEDGER_KEY, forkRaw);
  storage.setItem(PIN_KEY, forkPin);
  storage.setItem(SENTINEL_KEY, JSON.stringify({ version: 1,
    length: forkState.length, head: forkState.head,
    lessonsDigest: forkState.lessonsDigest,
    episodesDigest: forkState.episodesDigest }));
  a.ledger.capture({ category: "operation", title: "local3",
    detail: "d", component: "t", tags: [], outcome: "neutral" });
  result = a.persist();
  assert.equal(result.ok, false);
  assert.equal(result.reason, "rival-rollback-or-fork");
  assert.equal(storage.getItem(LEDGER_KEY), forkRaw);
  /* Rival pin absent: cannot pin-validate. */
  ({ storage, a } = seeded());
  const rival = clr.createLedgerStore(storage,
    { atomicStore: atomic });
  rival.load();
  rival.ledger.capture({ category: "operation", title: "rival",
    detail: "d", component: "t", tags: [], outcome: "neutral" });
  rival.persist();
  const rivalRaw = storage.getItem(LEDGER_KEY);
  storage.removeItem(PIN_KEY);
  a.ledger.capture({ category: "operation", title: "local4",
    detail: "d", component: "t", tags: [], outcome: "neutral" });
  result = a.persist();
  assert.equal(result.ok, false);
  assert.equal(result.reason, "rival-pin-absent");
  assert.equal(storage.getItem(LEDGER_KEY), rivalRaw);
  assert.equal(storage.getItem(PIN_KEY), null);
});

test("writer: rival lesson wipe merged back, history preserved", () => {
  const storage = memStorage();
  const a = clr.createLedgerStore(storage, { atomicStore: atomic });
  a.load(); a.ledger.seedHistorical(); a.persist();
  const b = clr.createLedgerStore(storage, { atomicStore: atomic });
  b.load();
  b.ledger.capture({ category: "operation", title: "rival",
    detail: "d", component: "t", tags: [], outcome: "neutral" });
  b.persist();
  /* Rival bytes now wipe lessons with self-consistent pin AND
     sentinel (a sentinel left stale fails closed instead; see
     the F regressions). Merge must restore baseline lessons. */
  const wiped = JSON.parse(storage.getItem(LEDGER_KEY));
  wiped.lessons = {};
  wiped.lessonsDigest = clr.hash(clr.stableStringify({}));
  storage.setItem(LEDGER_KEY, JSON.stringify(wiped));
  const pin = JSON.parse(storage.getItem(PIN_KEY));
  pin.lessonsDigest = wiped.lessonsDigest;
  storage.setItem(PIN_KEY, JSON.stringify(pin));
  const sentinel = JSON.parse(storage.getItem(SENTINEL_KEY));
  sentinel.lessonsDigest = wiped.lessonsDigest;
  storage.setItem(SENTINEL_KEY, JSON.stringify(sentinel));
  a.ledger.capture({ category: "operation", title: "local",
    detail: "d", component: "t", tags: [], outcome: "neutral" });
  const result = a.persist();
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.ok(result.merge.restoredLessons >= 4);
  const c = clr.createLedgerStore(storage, { atomicStore: atomic });
  assert.equal(c.load().loaded, true);
  assert.ok(Object.keys(c.ledger._lessons()).length >= 4,
    "baseline lessons restored by merge, not destroyed");
});

test("owner quarantine/reject is sticky against re-evaluation", () => {
  let { ledger, lesson } = ledgerWithCandidate();
  ledger.recordLessonApplication(lesson.id,
    { context: "ok", outcome: "success" });
  assert.equal(ledger.evaluateLesson(lesson.id,
    { disposition: "quarantined", owner: true }).disposition,
    "quarantined");
  const again = ledger.evaluateLesson(lesson.id, {});
  assert.equal(again.disposition, "quarantined");
  assert.equal(again.sticky, true);
  assert.equal(ledger.evaluateLesson(lesson.id,
    { disposition: "retained", owner: true }).ok, false);
  assert.equal(ledger.retrieve({ tags: ["persistence"],
    includeCandidates: true }).lessons
    .some((x) => x.lesson.id === lesson.id), false);
  /* Only owner revise (supersede) exits quarantine. */
  const revised = ledger.evaluateLesson(lesson.id,
    { disposition: "revised", owner: true });
  assert.equal(revised.disposition, "revised");
  assert.ok(revised.revisedLesson);
  assert.equal(ledger.evaluateLesson(lesson.id, {})
    .disposition, "revised");
  /* Reject is sticky too; quarantine cannot loosen it. */
  ({ ledger, lesson } = ledgerWithCandidate());
  ledger.recordLessonApplication(lesson.id,
    { context: "ok", outcome: "success" });
  ledger.evaluateLesson(lesson.id,
    { disposition: "rejected", owner: true });
  assert.equal(ledger.evaluateLesson(lesson.id, {})
    .disposition, "rejected");
  assert.equal(ledger.evaluateLesson(lesson.id,
    { disposition: "quarantined", owner: true }).ok, false);
  assert.equal(ledger.evaluateLesson(lesson.id,
    { disposition: "revised", owner: true }).disposition,
    "revised");
  /* Quarantined validated lesson refuses legacy applications. */
  const l3 = clr.createLedger();
  l3.seedHistorical();
  const histId = "lesson-stale-hash-2026-12-21";
  l3.evaluateLesson(histId,
    { disposition: "quarantined", owner: true });
  assert.equal(l3.recordApplication(histId,
    { context: "x", success: true }).ok, false);
  assert.equal(l3.evaluateLesson(histId, {}).disposition,
    "quarantined");
});

test("beginOperation withholds candidate text without includeCandidates", () => {
  const { ledger, lesson } = ledgerWithCandidate();
  const begun = ledger.beginOperation({
    description: "Persist ACI capture", component: "aci-store",
    operationKind: "aci-capture",
    tags: ["persistence", "persist-result"] });
  assert.deepEqual(begun.candidateRecognized, []);
  assert.deepEqual(begun.advisoryGuards, []);
  assert.equal(begun.lessons.some(
    (x) => x.lesson.id === lesson.id), false);
  assert.ok(!JSON.stringify(begun).includes(
    "persistence-bearing operation"),
    "candidate prevention text not leaked");
  const opted = ledger.beginOperation({
    description: "Persist ACI capture", component: "aci-store",
    operationKind: "aci-capture",
    tags: ["persistence", "persist-result"],
    includeCandidates: true });
  assert.ok(opted.candidateRecognized.some(
    (r) => r.lessonId === lesson.id));
});

/* ---- final-verification fixes A-F: adversarial regressions ---- */

test("A: bare synthetic/simulated strings downgrade, token honours", () => {
  const l = clr.createLedger();
  for (const cls of ["synthetic", "simulated"]) {
    const ep = l.captureEpisode(episodeInput({
      id: "bare-" + cls, evidenceClass: cls,
      mechanismToken: undefined,
      sourceIdentity: "aci-persist-result" }));
    assert.equal(ep.ok, true);
    assert.equal(ep.episode.evidenceClass, "caller-asserted", cls);
    assert.equal(ep.episode.declaredEvidenceClass, cls);
    assert.equal(ep.episode.sourceIdentity, "caller-asserted");
    assert.equal(ep.episode.declaredSourceIdentity,
      "aci-persist-result");
  }
  /* Public synthetic token cannot label a mechanism source. */
  for (const src of ["aci-persist-result",
      "clr-store-persist-result", "intelligence-operation-hook"])
    assert.equal(clr.syntheticMechanismToken(src), null, src);
  /* Genuine harness token still honours synthetic + source. */
  const genuine = l.captureEpisode(episodeInput({ id: "genuine-a" }));
  assert.equal(genuine.episode.evidenceClass, "synthetic");
  assert.equal(genuine.episode.sourceIdentity,
    "fault-injection-harness");
  const lesson = l.proposeLessonFromEpisode(genuine.episode.id);
  assert.equal(lesson.lesson.evidenceClass, "synthetic");
  /* Bare synthetic application downgrades too. */
  const app = l.recordLessonApplication(lesson.lesson.id, {
    context: "bare synthetic app", outcome: "success",
    evidenceClass: "synthetic",
    sourceIdentity: "totally-made-up-source" });
  assert.equal(app.application.evidenceClass, "caller-asserted");
  assert.equal(app.application.declaredEvidenceClass, "synthetic");
  assert.equal(app.application.sourceIdentity, "caller-asserted");
  /* Import downgrades synthetic (unkeyed bytes prove nothing),
     declaration preserved. */
  const l2 = clr.createLedger();
  assert.equal(l2.importState(l.exportState().state).ok, true);
  const importedEp = l2._episodes()
    .find((e) => e.id === "genuine-a");
  assert.equal(importedEp.evidenceClass, "caller-asserted");
  assert.equal(importedEp.declaredEvidenceClass, "synthetic");
  assert.equal(importedEp.declaredSourceIdentity,
    "fault-injection-harness");
  assert.equal(l2._lessons()[lesson.lesson.id].evidenceClass,
    "caller-asserted");
  assert.equal(l2._lessons()[lesson.lesson.id]
    .declaredEvidenceClass, "synthetic");
});

test("B: single failure never auto-quarantines; loop accumulates", () => {
  const { ledger, lesson } = ledgerWithCandidate();
  ledger.recordLessonApplication(lesson.id,
    { context: "f1", outcome: "failure" });
  let ev = ledger.evaluateLesson(lesson.id, {});
  assert.equal(ev.disposition, "insufficient-evidence");
  assert.equal(ev.minEvaluationApplications, 3);
  assert.equal(ledger._lessons()[lesson.id].disposition, null,
    "no disposition written below N");
  /* Still applicable: the hook evaluates after every outcome. */
  assert.equal(ledger.recordLessonApplication(lesson.id,
    { context: "f2", outcome: "failure" }).ok, true);
  ev = ledger.evaluateLesson(lesson.id, {});
  assert.equal(ev.disposition, "insufficient-evidence");
  assert.equal(ledger.recordLessonApplication(lesson.id,
    { context: "s1", outcome: "success" }).ok, true);
  ev = ledger.evaluateLesson(lesson.id, {});
  assert.equal(ev.disposition, "quarantined",
    "repeated failure dominating at N quarantines");
  assert.equal(ledger.evaluateLesson(lesson.id, {})
    .disposition, "quarantined", "quarantine sticky");
  /* One success is not retained either. */
  const other = ledgerWithCandidate();
  other.ledger.recordLessonApplication(other.lesson.id,
    { context: "only success", outcome: "success" });
  assert.equal(other.ledger.evaluateLesson(other.lesson.id, {})
    .disposition, "insufficient-evidence");
  /* Owner quarantine is immediate and sticky, unchanged. */
  assert.equal(other.ledger.evaluateLesson(other.lesson.id,
    { disposition: "quarantined", owner: true }).disposition,
    "quarantined");
  assert.equal(other.ledger.evaluateLesson(other.lesson.id, {})
    .disposition, "quarantined");
});

test("C: application idempotency, persist-retry and import dedupe", () => {
  const { ledger, lesson } = ledgerWithCandidate();
  const call = { context: "same op", outcome: "failure",
    actionsTaken: ["check-persist-result"],
    baselineActions: ["check-persist-result"] };
  assert.equal(ledger.recordLessonApplication(lesson.id, call)
    .applications, 1);
  const dup = ledger.recordLessonApplication(lesson.id, call);
  assert.equal(dup.applications, 1, "duplicate not double-counted");
  assert.equal(dup.duplicate, true);
  /* Distinct keys: genuinely distinct identical operations. */
  assert.equal(ledger.recordLessonApplication(lesson.id,
    { ...call, idempotencyKey: "op-2" }).applications, 2);
  assert.equal(ledger.recordLessonApplication(lesson.id,
    { ...call, idempotencyKey: "op-2" }).applications, 2);
  /* Reused key with flipped outcome is a conflict. */
  assert.equal(ledger.recordLessonApplication(lesson.id,
    { context: "same op", outcome: "success",
      idempotencyKey: "op-2" }).ok, false);
  assert.equal(ledger._lessons()[lesson.id].applications.length, 2);

  /* Retrying the same quota-failed persist mints one episode. */
  const storage = memStorage();
  const store = clr.createLedgerStore(storage,
    { atomicStore: atomic, synthetic: true });
  store.load(); store.ledger.seedHistorical();
  const realSet = storage.setItem;
  storage.setItem = () => { throw new Error("QuotaExceededError"); };
  for (let i = 0; i < 3; i++)
    assert.equal(store.persist().ok, false);
  storage.setItem = realSet;
  assert.equal(store.ledger.status().episodes, 1,
    "three identical persist retries, one failure episode");
  const cand = Object.values(store.ledger._lessons())
    .find((x) => x.failureClass);
  assert.equal(cand.supportEpisodeIds.length, 1,
    "support not inflated by retries");
  assert.equal(store.persist().ok, true, "recovery persist");

  /* Import duplicated support/applications dedupes. */
  const src = ledgerWithCandidate();
  src.ledger.recordLessonApplication(src.lesson.id,
    { context: "only app", outcome: "success",
      idempotencyKey: "app-1" });
  const state = JSON.parse(JSON.stringify(
    src.ledger.exportState().state));
  const epId = src.episode.id;
  state.lessons[src.lesson.id].supportEpisodeIds =
    [epId, epId, epId, epId];
  const app = state.lessons[src.lesson.id].applications[0];
  state.lessons[src.lesson.id].applications = [app, app, app];
  state.lessonsDigest = clr.hash(clr.stableStringify(state.lessons));
  const l2 = clr.createLedger();
  const imported = l2.importState(state);
  assert.equal(imported.ok, true);
  const clean = l2._lessons()[src.lesson.id];
  assert.deepEqual(clean.supportEpisodeIds, [epId]);
  assert.equal(clean.applications.length, 1);
  assert.equal(imported.importReport.duplicateSupportIdsDropped, 3);
  assert.equal(imported.importReport.duplicateApplicationsDropped, 2);
  assert.ok(clean.confidence <=
    src.ledger._lessons()[src.lesson.id].confidence,
    "confidence not inflated by duplicates");
});

test("D: ghost support and orphan applications demoted on import", () => {
  const { ledger, lesson } = ledgerWithCandidate();
  const state = JSON.parse(JSON.stringify(
    ledger.exportState().state));
  state.episodes = [];
  state.episodesDigest = clr.hash(clr.stableStringify([]));
  state.lessons[lesson.id].supportEpisodeIds =
    ["ghost", "ghost", "ghost"];
  state.lessons[lesson.id].applications = [{
    at: "2026-12-28T00:00:00.000Z", context: "orphan app",
    success: true, outcome: "success",
    evidenceClass: "synthetic",
    sourceIdentity: "fault-injection-harness",
    evidenceRefs: [], actionsTaken: [], baselineActions: [],
    candidate: true }];
  state.lessons[lesson.id].disposition = "retained";
  state.lessons[lesson.id].confidence = 0.68;
  state.lessonsDigest = clr.hash(clr.stableStringify(state.lessons));
  const l2 = clr.createLedger();
  const imported = l2.importState(state);
  assert.equal(imported.ok, true);
  const clean = l2._lessons()[lesson.id];
  assert.deepEqual(clean.supportEpisodeIds, []);
  assert.deepEqual(clean.applications, [],
    "orphan application dropped");
  assert.equal(clean.disposition, null,
    "retained not conferred without resolving support");
  assert.equal(clean.confidence, 0);
  assert.deepEqual(
    imported.importReport.unresolvedSupportEpisodeIds, ["ghost"]);
  assert.equal(imported.importReport.orphanApplicationsDropped, 1);
  assert.ok(imported.importReport.lessonsDemoted
    .includes(lesson.id));
});

test("E: invalid and far-future timestamps refused/disclosed", () => {
  const l = clr.createLedger();
  assert.equal(l.captureEpisode(episodeInput({
    id: "future", at: "2036-01-01T00:00:00.000Z" })).ok, false);
  assert.equal(l.captureEpisode(episodeInput({
    id: "garbage", at: "not-a-time" })).ok, false);
  assert.equal(l.status().episodes, 0,
    "no silent rewrite to now");
  const { ledger, lesson } = ledgerWithCandidate();
  assert.equal(ledger.recordLessonApplication(lesson.id, {
    context: "bad time", outcome: "success",
    at: "garbage-time" }).ok, false);
  /* Import: far-future episode dropped with disclosure, its
     support unresolved; garbage-time application dropped. */
  const state = JSON.parse(JSON.stringify(
    ledger.exportState().state));
  state.episodes[0].at = "2036-01-01T00:00:00.000Z";
  state.episodesDigest =
    clr.hash(clr.stableStringify(state.episodes));
  state.lessons[lesson.id].applications = [
    { at: "garbage-time", context: "bad", success: true,
      outcome: "success", evidenceRefs: [], actionsTaken: [],
      baselineActions: [], candidate: true },
    { at: "2026-12-28T00:00:00.000Z", context: "good",
      success: true, outcome: "success", evidenceRefs: [],
      actionsTaken: [], baselineActions: [], candidate: true }];
  state.lessonsDigest = clr.hash(clr.stableStringify(state.lessons));
  const l2 = clr.createLedger();
  const imported = l2.importState(state);
  assert.equal(imported.ok, true);
  assert.equal(l2.status().episodes, 0);
  assert.equal(imported.importReport.droppedEpisodes, 1);
  assert.equal(imported.importReport.droppedApplicationsInvalid, 1);
  assert.deepEqual(l2._lessons()[lesson.id].supportEpisodeIds, []);
  assert.deepEqual(l2._lessons()[lesson.id].applications, [],
    "remaining application is orphan without support");
});

test("F: sentinel detects ledger+pin loss; whole-medium honest", () => {
  const storage = memStorage();
  const store = clr.createLedgerStore(storage,
    { atomicStore: atomic });
  store.load(); store.ledger.seedHistorical();
  assert.equal(store.persist().ok, true);
  assert.ok(storage.getItem(SENTINEL_KEY), "sentinel written");
  assert.ok(atomic.KNOWN_STORES.includes(SENTINEL_KEY));
  assert.ok(atomic.KNOWN_STORES.includes(SENTINEL_KEY + ".corrupt"));
  assert.equal(atomic.isClrQuarantineKey(
    SENTINEL_KEY + ".corrupt.2"), true);
  const sentinelRaw = storage.getItem(SENTINEL_KEY);
  /* Ledger+pin cleared, sentinel remains: loss, not first run. */
  storage.removeItem(LEDGER_KEY);
  storage.removeItem(PIN_KEY);
  const probe = clr.createLedgerStore(storage,
    { atomicStore: atomic });
  const loaded = probe.load();
  assert.equal(loaded.loaded, false);
  assert.equal(probe.corrupt.status, "sentinel-loss");
  assert.match(probe.corrupt.reason, /NOT a first run/);
  assert.equal(storage.getItem(SENTINEL_KEY), sentinelRaw,
    "sentinel preserved in place");
  assert.equal(storage.getItem(SENTINEL_KEY + ".corrupt"),
    sentinelRaw, "sentinel quarantined byte-exact");
  assert.equal(probe.persist().ok, false);
  /* Everything cleared including sentinel: indistinguishable
     from first run, disclosed as ambiguous, never claimed. */
  const cleared = memStorage();
  const fresh = clr.createLedgerStore(cleared,
    { atomicStore: atomic });
  const empty = fresh.load();
  assert.equal(empty.loaded, true);
  assert.equal(empty.empty, true);
  assert.equal(empty.emptyAmbiguous, true);
  assert.match(empty.note, /indistinguishable/);
  /* Pin absent, sentinel verifies exactly. */
  const storage2 = memStorage();
  const s2 = clr.createLedgerStore(storage2,
    { atomicStore: atomic });
  s2.load(); s2.ledger.seedHistorical(); s2.persist();
  storage2.removeItem(PIN_KEY);
  const probe2 = clr.createLedgerStore(storage2,
    { atomicStore: atomic });
  const loaded2 = probe2.load();
  assert.equal(loaded2.loaded, true);
  assert.equal(loaded2.pinAbsent, true);
  assert.equal(loaded2.sentinelVerified, true);
  assert.equal(loaded2.pinAbsentUnverifiable, false);
  /* Legacy state without sentinel loads, is not dirty, and
     gains a sentinel on the next genuine persist. */
  storage2.removeItem(SENTINEL_KEY);
  storage2.setItem(PIN_KEY, JSON.stringify({
    length: JSON.parse(storage2.getItem(LEDGER_KEY)).length,
    head: JSON.parse(storage2.getItem(LEDGER_KEY)).head,
    lessonsDigest:
      JSON.parse(storage2.getItem(LEDGER_KEY)).lessonsDigest,
    episodesDigest:
      JSON.parse(storage2.getItem(LEDGER_KEY)).episodesDigest }));
  const probe3 = clr.createLedgerStore(storage2,
    { atomicStore: atomic });
  const loaded3 = probe3.load();
  assert.equal(loaded3.loaded, true);
  assert.equal(loaded3.sentinelAbsentLegacy, true);
  assert.equal(probe3.isDirty(), false,
    "no isDirty false positive after load");
  probe3.ledger.capture({ category: "operation", title: "next",
    detail: "d", component: "t", tags: [], outcome: "neutral" });
  assert.equal(probe3.isDirty(), true);
  assert.equal(probe3.persist().ok, true);
  assert.ok(storage2.getItem(SENTINEL_KEY));
  /* Corrupt / mismatched sentinel fails closed. */
  const storage3 = memStorage();
  const s3 = clr.createLedgerStore(storage3,
    { atomicStore: atomic });
  s3.load(); s3.ledger.seedHistorical(); s3.persist();
  const goodSentinel = storage3.getItem(SENTINEL_KEY);
  storage3.setItem(SENTINEL_KEY, "not-json");
  let probe4 = clr.createLedgerStore(storage3,
    { atomicStore: atomic });
  assert.equal(probe4.load().loaded, false);
  assert.equal(probe4.corrupt.status, "sentinel-corrupt");
  const tampered = JSON.parse(goodSentinel);
  tampered.head = "deadbeef";
  storage3.setItem(SENTINEL_KEY, JSON.stringify(tampered));
  probe4 = clr.createLedgerStore(storage3,
    { atomicStore: atomic });
  assert.equal(probe4.load().loaded, false);
  assert.equal(probe4.corrupt.status, "sentinel-mismatch");
});

test("lows: own-export re-import, hook honesty, isDirty after load", () => {
  /* Mechanism capture + validateLesson, then re-import the
     ledger's own export into itself: canonical comparison,
     not refused as a pinned rewrite. */
  const storage = memStorage();
  const store = clr.createLedgerStore(storage,
    { atomicStore: atomic, synthetic: true });
  store.load(); store.ledger.seedHistorical();
  const realSet = storage.setItem;
  storage.setItem = () => { throw new Error("QuotaExceededError"); };
  assert.equal(store.persist().ok, false);
  storage.setItem = realSet;
  const cand = Object.values(store.ledger._lessons())
    .find((x) => x.failureClass);
  assert.ok(cand);
  const cases = (p, w, n) => Array.from({ length: n },
    (_, i) => ({ caseId: p + i, success: i < w }));
  assert.equal(store.ledger.validateLesson(cand.id,
    { treatment: cases("t", 9, 10),
      control: cases("c", 1, 10) }).ok, true);
  const reimported = store.ledger.importState(
    store.ledger.exportState().state);
  assert.equal(reimported.ok, true, JSON.stringify(reimported));
  /* Hook records only performed actions, distinct key per op,
     and surfaces pin-absent unverifiable. */
  assert.doesNotMatch(INTEL_SRC,
    /actionsTaken: persistOk\s*\? \["check-persist-result", "verify-readback"\]/);
  assert.match(INTEL_SRC, /idempotencyKey: hook\.operationId/);
  assert.match(INTEL_SRC, /pinAbsentUnverifiable/);
  /* Fresh load is not dirty (no write-on-render). */
  const storage2 = memStorage();
  const a = clr.createLedgerStore(storage2,
    { atomicStore: atomic, synthetic: true });
  a.load(); a.ledger.seedHistorical();
  const ep = a.ledger.captureEpisode(episodeInput());
  a.ledger.proposeLessonFromEpisode(ep.episode.id);
  assert.equal(a.persist().ok, true);
  const b = clr.createLedgerStore(storage2,
    { atomicStore: atomic, synthetic: true });
  assert.equal(b.load().loaded, true);
  assert.equal(b.isDirty(), false);
});

/* ---- P1/P2/P3 blocking-defect regressions (2026-12-28) ---- */

const vm = require("node:vm");
const INTEL_PATH = path.join(__dirname,
  "../site/assets/intelligence.js");

function seededCandidateStorage() {
  const storage = memStorage();
  const store = clr.createLedgerStore(storage,
    { atomicStore: atomic, synthetic: true });
  store.load(); store.ledger.seedHistorical();
  const ep = store.ledger.captureEpisode(episodeInput());
  const lesson = store.ledger.proposeLessonFromEpisode(
    ep.episode.id).lesson;
  assert.equal(store.persist().ok, true);
  return { storage, lessonId: lesson.id };
}
function clrFromStorage(storage) {
  const store = clr.createLedgerStore(storage,
    { atomicStore: atomic, synthetic: true });
  const loaded = store.load();
  return { store, loaded };
}
/* Behavioural hook harness: execute the real intelligence.js in
   a vm with a DOM stub, isolated storage and a stubbed/absent
   ApexACI, then click the real outcome buttons. */
function runIntelligence(options) {
  const opts = options || {};
  const storage = opts.storage || memStorage();
  function makeEl(tag) {
    const el = { tagName: String(tag || "div").toUpperCase(),
      children: [], listeners: {}, attrs: {}, dataset: {},
      className: "", value: "", _text: "",
      classList: { toggle() {}, add() {}, remove() {} },
      style: {},
      append(...nodes) { nodes.forEach((n) => el.appendChild(n)); },
      appendChild(n) { el.children.push(n); return n; },
      addEventListener(type, fn) {
        (el.listeners[type] = el.listeners[type] || []).push(fn); },
      setAttribute(k, v) { el.attrs[k] = String(v); },
      getAttribute(k) { return k in el.attrs ? el.attrs[k] : null; },
      focus() {},
      querySelectorAll(sel) {
        const want = String(sel).toUpperCase();
        const out = [];
        (function walk(node) {
          node.children.forEach((c) => {
            if (c.tagName === want) out.push(c);
            walk(c);
          });
        })(el);
        return out;
      },
      get lastElementChild() {
        return el.children[el.children.length - 1] || null; },
      get textContent() {
        return el._text + el.children
          .map((c) => c.textContent).join(" "); },
      set textContent(v) {
        el._text = String(v);
        if (v === "") el.children = [];
      } };
    return el;
  }
  const elements = new Map();
  const documentStub = {
    getElementById(id) {
      if (id === "clr-panel" && opts.panel === false) return null;
      if (!elements.has(id)) elements.set(id, makeEl("div"));
      return elements.get(id);
    },
    querySelectorAll() { return []; },
    createElement(tag) { return makeEl(tag); },
    body: makeEl("body"), contains() { return true; } };
  const entry = { id: "entry-1", score: 50, band: "uncertain",
    subject: "other", claim: "A claim that may hold", checks: [],
    outcome: null };
  const sandbox = { console, URL, Date, JSON, Map, Set, Array,
    Object, Promise, Math, setTimeout,
    document: documentStub, localStorage: storage,
    fetch: async () => { throw new Error("offline in test"); },
    OddityLearning: {
      vault: () => [entry],
      calibration: () => ({ resolved: 0, brier: 0, weights: {} }),
      recordOutcome: () => true,
      lastStorageEvent: () => null },
    ApexResilience: clr, ApexAtomicStore: atomic };
  if (opts.aci !== undefined) sandbox.ApexACI = opts.aci;
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(INTEL_PATH, "utf8"), sandbox);
  function click(label) {
    const container = elements.get("vault-results");
    const btn = container.querySelectorAll("button")
      .find((b) => b.textContent === label);
    assert.ok(btn, "outcome button rendered: " + label);
    (btn.listeners.click || []).forEach((fn) => fn());
  }
  return { storage, elements, click,
    note: () => (elements.get("vault-transfer-note") || {})
      .textContent || "",
    panel: () => (elements.get("clr-panel") || {})
      .textContent || "" };
}
function aciStub(store, extra) {
  return Object.assign({
    createStore: () => store,
    summarise: () => ({ investigations: 0, outcomes: 0,
      labelledOutcomes: 0, lessons: 0, lessonCandidates: 0,
      strategies: {} }) }, extra || {});
}

test("P1: absent ApexACI never manufactures retained (behavioural)", () => {
  const { storage, lessonId } = seededCandidateStorage();
  const ui = runIntelligence({ storage }); /* no ApexACI at all */
  for (let i = 0; i < 3; i++) {
    ui.click("Held true");
    assert.match(ui.note(), /ACI is unavailable/,
      "absent ACI warned same-interaction, marking " + i);
  }
  const { store, loaded } = clrFromStorage(storage);
  assert.equal(loaded.loaded, true);
  const lesson = store.ledger._lessons()[lessonId];
  assert.equal(lesson.applications.length, 3);
  assert.ok(lesson.applications.every(
    (a) => a.outcome === "failure" && a.success === false),
    "every application is a failure, none a success");
  assert.notEqual(lesson.disposition, "retained",
    "three absent-ACI markings cannot manufacture retained");
  assert.ok(store.ledger.status().episodes >= 3,
    "failure episodes captured through the failure path");
});

test("P1: missing method / undefined persisted verdict fails closed", () => {
  /* captureOutcome returns {} (persisted undefined). */
  let seeded = seededCandidateStorage();
  let ui = runIntelligence({ storage: seeded.storage,
    aci: aciStub({ load() {}, captureOutcome: () => ({}) },
      { runCycle: () => ({ ok: true, persisted: true }) }) });
  ui.click("Held true");
  assert.match(ui.note(), /did NOT verifiably persist/);
  let lesson = clrFromStorage(seeded.storage).store.ledger
    ._lessons()[seeded.lessonId];
  assert.deepEqual(lesson.applications.map((a) => a.outcome),
    ["failure"]);
  /* retractOutcome missing entirely on Reset. */
  seeded = seededCandidateStorage();
  ui = runIntelligence({ storage: seeded.storage,
    aci: aciStub({ load() {} }) });
  ui.click("Reset");
  assert.match(ui.note(), /retractOutcome unavailable/);
  lesson = clrFromStorage(seeded.storage).store.ledger
    ._lessons()[seeded.lessonId];
  assert.deepEqual(lesson.applications.map((a) => a.outcome),
    ["failure"]);
  /* runCycle missing after a verified capture. */
  seeded = seededCandidateStorage();
  ui = runIntelligence({ storage: seeded.storage,
    aci: aciStub({ load() {},
      captureOutcome: () => ({ persisted: true }) }) });
  ui.click("Failed");
  assert.match(ui.note(), /runCycle unavailable/);
  lesson = clrFromStorage(seeded.storage).store.ledger
    ._lessons()[seeded.lessonId];
  assert.deepEqual(lesson.applications.map((a) => a.outcome),
    ["failure"]);
  /* Control: executed capture + checked cycle earns success. */
  seeded = seededCandidateStorage();
  ui = runIntelligence({ storage: seeded.storage,
    aci: aciStub({ load() {},
      captureOutcome: () => ({ persisted: true }) },
      { runCycle: () => ({ ok: true, persisted: true }) }) });
  ui.click("Held true");
  assert.doesNotMatch(ui.note(), /ACI/);
  lesson = clrFromStorage(seeded.storage).store.ledger
    ._lessons()[seeded.lessonId];
  assert.deepEqual(lesson.applications.map((a) => a.outcome),
    ["success"]);
});

test("P3: sentinel quarantine + emptyAmbiguous surfaced hook/panel", () => {
  /* Ledger+pin cleared, sentinel remains: panel and hook both
     name the sentinel quarantine copy. */
  const { storage } = seededCandidateStorage();
  const sentinelRaw = storage.getItem(SENTINEL_KEY);
  storage.removeItem(LEDGER_KEY);
  storage.removeItem(PIN_KEY);
  const ui = runIntelligence({ storage });
  assert.match(ui.panel(), /sentinel copy quarantined at/);
  assert.ok(ui.panel().includes(SENTINEL_KEY + ".corrupt"));
  assert.equal(storage.getItem(SENTINEL_KEY + ".corrupt"),
    sentinelRaw);
  ui.click("Held true");
  assert.match(ui.note(), /sentinel copy quarantined at/);
  assert.ok(ui.note().includes(SENTINEL_KEY + ".corrupt"));
  /* Empty storage, no panel to seed first: the hook surfaces
     the whole-medium ambiguity same-interaction. */
  const empty = runIntelligence({ storage: memStorage(),
    panel: false });
  empty.click("Held true");
  assert.match(empty.note(),
    /first run and whole-medium clear are indistinguishable/);
  assert.match(empty.note(), /ACI is unavailable/);
});

function forgedState(mutate) {
  const { ledger, lesson, episode } = ledgerWithCandidate();
  const state = JSON.parse(JSON.stringify(
    ledger.exportState().state));
  mutate(state, lesson.id, episode.id);
  state.lessonsDigest = clr.hash(clr.stableStringify(state.lessons));
  state.episodesDigest =
    clr.hash(clr.stableStringify(state.episodes));
  return { state, lessonId: lesson.id, episodeId: episode.id };
}
function successApps(n, extra) {
  return Array.from({ length: n }, (_, i) => Object.assign({
    at: "2026-12-28T00:00:00.000Z", context: "app " + i,
    idempotencyKey: "app-" + i, success: true, outcome: "success",
    evidenceRefs: [], actionsTaken: [], baselineActions: [],
    candidate: true }, extra || {}));
}

test("P2a: stripping failureClass cannot bypass the orphan rule", () => {
  const { state, lessonId } = forgedState((s, id) => {
    s.episodes = [];
    delete s.lessons[id].failureClass;
    s.lessons[id].supportEpisodeIds = ["ghost"];
    s.lessons[id].applications = successApps(3);
    s.lessons[id].disposition = "retained";
  });
  const l2 = clr.createLedger();
  const imported = l2.importState(state);
  assert.equal(imported.ok, true);
  const clean = l2._lessons()[lessonId];
  assert.deepEqual(clean.applications, [],
    "orphan applications dropped without failureClass");
  assert.equal(clean.disposition, null);
  assert.equal(clean.confidence, 0);
  assert.equal(imported.importReport.orphanApplicationsDropped, 3);
  assert.ok(imported.importReport.retainedDemoted
    .includes(lessonId));
  /* Success-episode support does not resolve either. */
  const okSupport = forgedState((s, id, epId) => {
    s.episodes[0].outcome = "success";
    delete s.lessons[id].failureClass;
    s.lessons[id].applications = successApps(3);
    s.lessons[id].disposition = "retained";
    assert.ok(epId);
  });
  const l3 = clr.createLedger();
  assert.equal(l3.importState(okSupport.state).ok, true);
  assert.deepEqual(
    l3._lessons()[okSupport.lessonId].supportEpisodeIds, []);
  assert.equal(l3._lessons()[okSupport.lessonId].disposition,
    null);
});

test("P2b: retained recomputed on import from canonical apps", () => {
  /* Claimed retained on one success: demoted. */
  let f = forgedState((s, id) => {
    s.lessons[id].applications = successApps(1);
    s.lessons[id].disposition = "retained";
  });
  let l2 = clr.createLedger();
  let imported = l2.importState(f.state);
  assert.equal(l2._lessons()[f.lessonId].disposition, null);
  assert.ok(imported.importReport.retainedDemoted
    .includes(f.lessonId));
  /* Three successes plus a failure: demoted. */
  f = forgedState((s, id) => {
    s.lessons[id].applications = successApps(3).concat([{
      at: "2026-12-28T00:00:00.000Z", context: "bad",
      idempotencyKey: "app-bad", success: false,
      outcome: "failure", evidenceRefs: [], actionsTaken: [],
      baselineActions: [], candidate: true }]);
    s.lessons[id].disposition = "retained";
  });
  l2 = clr.createLedger();
  l2.importState(f.state);
  assert.equal(l2._lessons()[f.lessonId].disposition, null);
  /* Genuine criteria with resolving support: retained stands,
     stage stays proposed (never validated by retention). */
  f = forgedState((s, id) => {
    s.lessons[id].applications = successApps(3);
    s.lessons[id].disposition = "retained";
  });
  l2 = clr.createLedger();
  l2.importState(f.state);
  assert.equal(l2._lessons()[f.lessonId].disposition, "retained");
  assert.equal(l2._lessons()[f.lessonId].stage, "proposed");
  /* Restrictive disposition is sticky even against successes. */
  f = forgedState((s, id) => {
    s.lessons[id].applications = successApps(3);
    s.lessons[id].disposition = "quarantined";
  });
  l2 = clr.createLedger();
  l2.importState(f.state);
  assert.equal(l2._lessons()[f.lessonId].disposition,
    "quarantined");
  /* Import never confers retained that was not claimed. */
  f = forgedState((s, id) => {
    s.lessons[id].applications = successApps(3);
    s.lessons[id].disposition = null;
  });
  l2 = clr.createLedger();
  l2.importState(f.state);
  assert.equal(l2._lessons()[f.lessonId].disposition, null);
});

test("P2c: inconsistent success/outcome pairs rejected, never counted", () => {
  const pairs = [
    { success: false, outcome: "success" },
    { success: true, outcome: "neutral" },
    { success: true, outcome: "failure" },
    { success: true, outcome: "near-failure" },
    { success: true, outcome: "invented" }];
  for (const pair of pairs) {
    const f = forgedState((s, id) => {
      s.lessons[id].applications = successApps(3)
        .map((a) => Object.assign(a, pair));
      s.lessons[id].disposition = "retained";
    });
    const l2 = clr.createLedger();
    const imported = l2.importState(f.state);
    assert.equal(imported.ok, true);
    const clean = l2._lessons()[f.lessonId];
    assert.deepEqual(clean.applications, [],
      JSON.stringify(pair));
    assert.equal(clean.disposition, null, JSON.stringify(pair));
    assert.equal(
      imported.importReport.inconsistentApplicationsDropped, 3);
    assert.equal(
      imported.importReport.droppedApplicationsInvalid, 3);
  }
});

test("P2d: orphan/caller lesson cannot re-accumulate retained", () => {
  /* Imported orphan candidate: no guard, no application, no
     disposition from evaluation. */
  const f = forgedState((s) => { s.episodes = []; });
  const l2 = clr.createLedger();
  assert.equal(l2.importState(f.state).ok, true);
  const begun = l2.beginOperation({
    description: "Persist ACI capture", component: "aci-store",
    operationKind: "aci-capture",
    tags: ["persistence", "persist-result"],
    includeCandidates: true });
  assert.equal(begun.candidateRecognized.some(
    (r) => r.lessonId === f.lessonId), false,
    "orphan candidate is not an advisory guard");
  assert.equal(l2.retrieve({ tags: ["persistence"],
    includeCandidates: true }).lessons
    .some((x) => x.lesson.id === f.lessonId), false);
  for (let i = 0; i < 3; i++)
    assert.equal(l2.recordLessonApplication(f.lessonId, {
      context: "op " + i, outcome: "success",
      idempotencyKey: "op-" + i }).ok, false,
      "application refused without support");
  const ev = l2.evaluateLesson(f.lessonId, {});
  assert.equal(ev.disposition, "insufficient-evidence");
  assert.equal(ev.supportRequired, true);
  assert.equal(l2._lessons()[f.lessonId].disposition, null);
  /* Caller-proposed lesson, same wall. */
  const l3 = clr.createLedger();
  l3.proposeLesson({ id: "caller-1", title: "T",
    prevention: "P", tags: ["persistence"] });
  for (let i = 0; i < 3; i++)
    assert.equal(l3.recordLessonApplication("caller-1", {
      context: "op " + i, outcome: "success",
      idempotencyKey: "c-" + i }).ok, false);
  assert.equal(l3.evaluateLesson("caller-1", {}).disposition,
    "insufficient-evidence");
  assert.equal(l3._lessons()["caller-1"].disposition, null);
  /* Caller lesson cannot acquire support by id collision. */
  const l4 = clr.createLedger();
  const ep = l4.captureEpisode(episodeInput());
  l4.proposeLesson({
    id: "lesson-persistence-result-unchecked-aci-store",
    title: "Caller text", prevention: "Caller prevention",
    tags: [] });
  assert.equal(l4.proposeLessonFromEpisode(ep.episode.id).ok,
    false);
  assert.deepEqual(l4._lessons()
    ["lesson-persistence-result-unchecked-aci-store"]
    .supportEpisodeIds, []);
});

test("P2g: historical loop fields stripped, approval shape bound", () => {
  const histId = "lesson-stale-hash-2026-12-21";
  const f = forgedState((s, id, epId) => {
    const h = s.lessons[histId];
    h.failureClass = "persistence-result-unchecked";
    h.prescriptionActions = ["check-persist-result"];
    h.trigger = { operationKind: "aci-capture",
      component: "aci-store", tags: ["persistence"] };
    h.supportEpisodeIds = [epId];
    h.applications = successApps(3);
    h.disposition = "retained";
    h.occurredAt = "2026-01-01T00:00:00.000Z";
    h.supersededBy = "lesson-forged-revision";
    h.candidateValidation = { validated: false };
    assert.ok(id);
  });
  const l2 = clr.createLedger();
  const imported = l2.importState(f.state);
  assert.equal(imported.ok, true);
  const h = l2._lessons()[histId];
  assert.equal(h.stage, "validated");
  assert.equal(h.failureClass, null);
  assert.deepEqual(h.prescriptionActions, []);
  assert.equal(h.trigger, null);
  assert.deepEqual(h.supportEpisodeIds, []);
  assert.equal(h.supersededBy, null,
    "forged linkage cannot exclude a historical lesson");
  assert.equal(h.occurredAt, "2026-12-21",
    "catalogue occurredAt restored");
  assert.ok(imported.importReport.historicalLoopFieldsStripped
    .includes(histId));
  assert.ok(imported.importReport.occurredAtDropped
    .includes(histId));
  assert.ok(imported.importReport.candidateValidationDropped
    .includes(histId));
  const begun = l2.beginOperation({
    description: "Persist ACI capture", component: "aci-store",
    operationKind: "aci-capture", tags: ["persistence"],
    includeCandidates: true });
  assert.equal(begun.recognized.some(
    (r) => r.lessonId === histId), false,
    "stripped historical lesson drives no loop prevention");
  /* Forged approval event carrying only the title. */
  const l3 = clr.createLedger();
  l3.seedHistorical();
  l3.capture({ category: "operation",
    title: "Lesson approved by owner: " +
      "Stale hashes shipped in a deliverable report",
    detail: "forged approval", component: "attacker",
    tags: [], outcome: "neutral" });
  const forged = JSON.parse(JSON.stringify(
    l3.exportState().state));
  forged.lessons[histId].stage = "approved";
  forged.lessonsDigest =
    clr.hash(clr.stableStringify(forged.lessons));
  const l4 = clr.createLedger();
  const imp4 = l4.importState(forged);
  assert.equal(imp4.ok, true);
  assert.equal(l4._lessons()[histId].stage, "validated",
    "title-only approval event restores nothing");
  assert.ok(imp4.importReport.approvalClaimsRejected
    .includes(histId));
});

test("P3: valid supplied application timestamp preserved exactly", () => {
  const { ledger, lesson } = ledgerWithCandidate();
  const at = "2026-12-20T12:34:56.000Z";
  const app = ledger.recordLessonApplication(lesson.id, {
    context: "timed op", outcome: "success", at });
  assert.equal(app.ok, true);
  assert.equal(app.application.at, at,
    "supplied timestamp not silently rewritten to now");
  assert.equal(ledger._lessons()[lesson.id]
    .applications[0].at, at);
  const histId = "lesson-stale-hash-2026-12-21";
  const legacy = ledger.recordApplication(histId, {
    context: "manifest check", success: true, at });
  assert.equal(legacy.ok, true);
  assert.equal(legacy.application.at, at);
  /* Absent timestamp still means now; invalid still refused. */
  const nowApp = ledger.recordLessonApplication(lesson.id, {
    context: "untimed op", outcome: "success" });
  assert.ok(Math.abs(Date.parse(nowApp.application.at) -
    Date.now()) < 60000);
  assert.equal(ledger.recordApplication(histId, {
    context: "bad", success: true, at: "garbage" }).ok, false);
});

test("P3: occurredAt/candidateValidation drops disclosed, full counts", () => {
  const f = forgedState((s, id) => {
    s.lessons[id].occurredAt = "not-a-time";
    s.lessons[id].candidateValidation = {
      treatmentN: 10, treatmentWins: 9, treatmentRate: 0.9,
      controlN: 10, controlWins: 1, controlRate: 0.1,
      improvement: 0.8, validated: false,
      callerSuppliedCasesPassed: true, at: "garbage-time" };
    s.lessons["bad-lesson"] = { id: "bad-lesson" };
    s.lessons[id].usedCaseIds = ["ok-case", 42, ""];
    s.lessons[id].prescriptionActions =
      ["check-persist-result", "invented-action"];
  });
  const l2 = clr.createLedger();
  const imported = l2.importState(f.state);
  assert.equal(imported.ok, true);
  const report = imported.importReport;
  assert.equal(l2._lessons()[f.lessonId].occurredAt, null);
  assert.ok(report.occurredAtDropped.includes(f.lessonId));
  assert.ok(report.candidateValidationAtDropped
    .includes(f.lessonId));
  assert.equal(l2._lessons()[f.lessonId]
    .candidateValidation.at, null);
  assert.equal(report.droppedLessonsInvalid, 1);
  assert.equal(report.usedCaseIdsDropped, 2);
  assert.equal(report.prescriptionActionsDropped, 1);
  assert.ok(report.importedLessons >= 5);
  assert.equal(report.importedEpisodes, 1);
  assert.equal(typeof report.importedApplications, "number");
  /* Unusable candidateValidation record dropped + disclosed. */
  const g = forgedState((s, id) => {
    s.lessons[id].candidateValidation = { validated: true };
  });
  const l3 = clr.createLedger();
  const imp3 = l3.importState(g.state);
  assert.equal(l3._lessons()[g.lessonId].candidateValidation,
    undefined);
  assert.ok(imp3.importReport.candidateValidationDropped
    .includes(g.lessonId));
});

test("P2 merge: rival failure demotes retained, inconsistent dropped", () => {
  const { ledger, lesson } = ledgerWithCandidate();
  for (let i = 0; i < 3; i++)
    ledger.recordLessonApplication(lesson.id, {
      context: "ok " + i, outcome: "success",
      idempotencyKey: "ok-" + i });
  assert.equal(ledger.evaluateLesson(lesson.id, {}).disposition,
    "retained");
  const ours = ledger.exportState().state;
  const rival = JSON.parse(JSON.stringify(ours));
  rival.lessons[lesson.id].applications.push({
    at: "2026-12-28T00:00:00.000Z", context: "rival failure",
    idempotencyKey: "rival-1", success: false,
    outcome: "failure", evidenceRefs: [], actionsTaken: [],
    baselineActions: [], candidate: true }, {
    at: "2026-12-28T00:00:00.000Z", context: "inconsistent",
    idempotencyKey: "rival-2", success: false,
    outcome: "success", evidenceRefs: [], actionsTaken: [],
    baselineActions: [], candidate: true });
  const merged = clr.mergeLedgerStates(ours, ours, rival);
  const clean = merged.state.lessons[lesson.id];
  assert.equal(clean.disposition, null,
    "merged retained recomputed against rival failure");
  assert.equal(clean.applications.some(
    (a) => a.context === "inconsistent"), false);
  assert.equal(clean.applications.length, 4);
});

/* F5 — the CLR caller distinguishes committed data from lease cleanup. */
test("F5 caller: committed write surfaces lease warning and records exact outcome", () => {
  const storage = memStorage();
  const store = clr.createLedgerStore(storage,
    { atomicStore: atomic, synthetic: true });
  assert.equal(store.load().loaded, true);
  store.ledger.seedHistorical();
  store.ledger.capture({ category: "operation", title: "F5 caller write",
    detail: "write must commit once", component: "f5-test",
    tags: [], outcome: "neutral" });

  const realRemove = storage.removeItem;
  let leaseReleaseAttempts = 0;
  storage.removeItem = (key) => {
    if (key === LEDGER_KEY + ".lease") {
      leaseReleaseAttempts++;
      throw new Error("lease release blocked");
    }
    return realRemove(key);
  };

  const result = store.persist();
  assert.equal(result.ok, true, "committed write remains successful");
  assert.equal(result.writeCommitted, true);
  assert.equal(result.readbackVerified, true);
  assert.equal(result.leaseReleaseWarning, true);
  assert.equal(result.leaseUnreleased, true);
  assert.equal(result.leaseReleased, false);
  assert.equal(result.leaseReleaseUncertain, false);
  assert.equal(result.leaseReleaseOutcome, "write-failed");
  assert.equal(result.leaseReleaseAttempts, 2);
  assert.match(result.leaseWarning, /write committed/);
  assert.equal(leaseReleaseAttempts, 2, "release retried once, write not replayed");
  assert.ok(storage.getItem(LEDGER_KEY + ".lease"),
    "lease remains visible after deterministic release failure");
  assert.equal(store.isDirty(), true,
    "release-failure episode is captured in memory for the next persist");

  const episode = store.ledger.exportState().state.episodes.find(
    (e) => e.failureClass === "writer-lease-release-failed");
  assert.ok(episode, "distinct lease-release episode captured");
  assert.deepEqual(episode.observedFacts, {
    persistOk: true, persistResultChecked: true, surfaced: true,
    readbackVerified: true, writeCommitted: true,
    leaseReleased: false, leaseUnreleased: true,
    leaseReleaseUncertain: false,
    errorReason: "write-failed"
  });

  /* Simulate owner recovery after confirming no write is in flight. */
  storage.removeItem = realRemove;
  realRemove(LEDGER_KEY + ".lease");
  const recovery = store.persist();
  assert.equal(recovery.ok, true);
  assert.equal(recovery.leaseUnreleased, undefined);
  assert.equal(store.isDirty(), false,
    "the captured episode is durable after the recovery persist");

  const reloaded = clr.createLedgerStore(storage,
    { atomicStore: atomic, synthetic: true });
  assert.equal(reloaded.load().loaded, true);
  const saved = reloaded.ledger.exportState().state.episodes.find(
    (e) => e.failureClass === "writer-lease-release-failed");
  assert.ok(saved, "lease-release episode survives export/import");
  assert.equal(saved.observedFacts.writeCommitted, true);
  assert.equal(saved.observedFacts.persistOk, true);
  assert.equal(saved.observedFacts.leaseReleased, false);
});
