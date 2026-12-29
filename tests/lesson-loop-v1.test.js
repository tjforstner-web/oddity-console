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
  ledger.recordLessonApplication(lesson.id, {
    context: "later op", outcome: "success",
    evidenceClass: "synthetic", mechanismObserved: true,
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
  storage.removeItem(LEDGER_KEY);
  const store2 = clr.createLedgerStore(storage,
    { atomicStore: atomic });
  assert.equal(store2.load().loaded, false);
  assert.equal(store2.corrupt.status, "rollback");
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
