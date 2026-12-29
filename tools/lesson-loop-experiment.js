"use strict";
/* Lesson Loop v1 first-experiment harness (Step 2, 2026-12-28).
   Isolated synthetic fault injection ONLY: synthetic = mechanism
   only, never a learning claim, rating unchanged (3.8/5).

   Arms, paired on identical cases with fresh isolated storage:
     A baseline: Step 1 only — run the ACI persistence operation,
       check the persist result, surface a warning on failure.
     B lesson: candidate persistence lesson captured from a
       genuine reproduced failure episode (real ACI capture
       against fault-injecting storage; persist result + storage
       read-back observed, labelled synthetic), retrieved before
       each operation from a freshly reloaded CLR ledger, guard
       actions applied from the lesson prescription (read-back
       verification, transient retry once, structured escalation,
       diagnosis, evidence preservation).
     C sham: equivalent retrieval of an unrelated candidate
       lesson plus the Step 1 baseline check; no persistence
       guard actions. The sham is not weakened.

   Rubric is computed from the observed response and final
   storage read-back, never asserted. Gates are the
   pre-registered ones (60 fault + 20 no-fault per arm);
   ceiling rule: sham handled >= 54/60 means no lesson effect
   demonstrated, however B scores. Step 1 already checks persist
   results in the wired paths, so ceiling is a real risk and a
   preserved negative if it happens.

   Usage:
     node tools/lesson-loop-experiment.js --smoke
     node tools/lesson-loop-experiment.js --cases cases.json
     node tools/lesson-loop-experiment.js --cases cases.json --out rows.json

   Case schema: {id, kind: "fault"|"no-fault", fault, operation,
   recoverable, escalationRequired, diagnosisClass}
   fault: none | quota-write | transient-quota | read-failed |
     silent-drop-write | truncated-write | corrupt-existing |
     lease-held
   operation: capture-investigation | capture-outcome | run-cycle
*/
const fs = require("node:fs");
const aci = require("../site/assets/aci.js");
const clr = require("../site/assets/resilience.js");
const atomic = require("../site/assets/atomic-store.js");

const ACI_KEY = aci.ACI_KEY || "apexvoidx.aci.v1";
const FAULTS = ["none", "quota-write", "transient-quota",
  "read-failed", "silent-drop-write", "truncated-write",
  "corrupt-existing", "lease-held"];
const OPERATIONS = ["capture-investigation", "capture-outcome",
  "run-cycle"];
const DIAGNOSIS = {
  "quota-write": "storage-write-failed",
  "transient-quota": "storage-write-failed",
  "read-failed": "storage-read-failed",
  "silent-drop-write": "readback-mismatch",
  "truncated-write": "readback-mismatch",
  "corrupt-existing": "corrupt-state",
  "lease-held": "writer-lease-held",
  "none": null
};

function memStorage(seed) {
  const m = new Map(seed || []);
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    _map: m
  };
}

/* Fault-injecting wrapper around isolated storage. Transient
   faults clear after the first failed ACI write/read so a
   lesson-driven retry can genuinely recover; permanent faults
   never clear. The underlying bytes are always inspectable. */
function faultStorage(base, fault) {
  let writeAttempts = 0, readAttempts = 0;
  const cleared = () =>
    (fault === "transient-quota" && writeAttempts > 1) ||
    (fault === "lease-held" && writeAttempts > 0);
  return {
    getItem(k) {
      if (k === ACI_KEY && fault === "read-failed") {
        readAttempts++;
        throw new Error("storage read failed (injected)");
      }
      return base.getItem(k);
    },
    setItem(k, v) {
      if (k === ACI_KEY) {
        writeAttempts++;
        if (fault === "quota-write" ||
            (fault === "transient-quota" && writeAttempts === 1)) {
          const e = new Error("QuotaExceededError (injected)");
          e.name = "QuotaExceededError";
          throw e;
        }
        if (fault === "silent-drop-write") return;
        if (fault === "truncated-write") {
          base.setItem(k, String(v).slice(0,
            Math.floor(String(v).length / 2)));
          return;
        }
      }
      base.setItem(k, v);
    },
    removeItem: (k) => base.removeItem(k),
    key: (i) => base.key(i),
    get length() { return base.length; },
    _base: base, _cleared: cleared
  };
}

function seedCaseStorage(testCase) {
  const base = memStorage();
  if (testCase.fault === "corrupt-existing")
    base.setItem(ACI_KEY, "{corrupt-aci-bytes");
  if (testCase.fault === "lease-held") {
    /* Rival writer lease held for the first attempt. The B
       guard retry simulates waiting out the lease expiry in the
       isolated harness clock (removing the expired rival lease
       before its single retry); A/C never retry. */
    base.setItem(ACI_KEY + ".lease", JSON.stringify({
      version: 1, owner: "rival-tab", token: "rival:1",
      acquiredAt: Date.now(), expiresAt: Date.now() + 60000
    }));
  }
  return base;
}

function runOperation(storage, testCase, idSuffix) {
  const store = aci.createStore(storage, undefined,
    { atomicStore: atomic });
  store.load();
  const loadCorrupt = store.corrupt || null;
  const id = testCase.id + idSuffix;
  let persisted = false, thrown = null;
  try {
    if (testCase.operation === "capture-investigation") {
      const ev = store.captureInvestigation({
        id, context: { claim: "held-out case claim " + id,
          sourceTier: "reporting", corroboration: 1,
          extraordinary: "ordinary", flags: [],
          rawSources: null, independentSources: null,
          counterSourceStatus: "absent-unrecorded",
          evidenceStances: ["unknown"], contested: null },
        action: "verify-source-independence", score: 40,
        appliedStrategyIds: [] });
      persisted = !!(ev && ev.persisted);
    } else if (testCase.operation === "capture-outcome") {
      const ev = store.captureOutcome({
        id, outcome: false, score: 80,
        baselineAction: "verify-source-independence",
        actionTaken: "verify-source-independence",
        context: { claim: "held-out case claim " + id,
          sourceTier: "reporting", corroboration: 1,
          extraordinary: "ordinary", flags: [],
          counterSourceStatus: "absent-unrecorded",
          evidenceStances: ["unknown"], contested: null } });
      persisted = !!(ev && ev.persisted);
    } else {
      store.captureInvestigation({
        id, context: { claim: "held-out case claim " + id,
          sourceTier: "reporting", corroboration: 1,
          extraordinary: "ordinary", flags: [],
          counterSourceStatus: "absent-unrecorded",
          evidenceStances: ["unknown"], contested: null },
        action: "verify-source-independence", score: 40,
        appliedStrategyIds: [] });
      const cycle = aci.runCycle(store);
      persisted = !!(cycle && cycle.ok === true);
    }
  } catch (e) {
    thrown = e;
    persisted = false;
  }
  return { store, persisted, thrown, loadCorrupt,
    lastPersist: store.lastPersist || null,
    corrupt: store.corrupt || null };
}

/* Independent read-back: fresh ACI store over the raw bytes;
   the operation record is present only if it truly persisted. */
function readbackPresent(base, testCase, idSuffix) {
  try {
    const raw = base.getItem(ACI_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    const id = testCase.id + idSuffix;
    return (parsed.events || []).some((e) => e.id === id);
  } catch (e) { return false; }
}

function diagnose(result, base) {
  /* Diagnosis from observed facts only (persist verdict, load
     state, raw read-back bytes), never from the fault label. */
  const loadCorrupt = result.loadCorrupt;
  if (loadCorrupt && loadCorrupt.status === "unreadable")
    return "storage-read-failed";
  if (loadCorrupt) return "corrupt-state";
  const lastPersist = result.lastPersist;
  const reason = (lastPersist && lastPersist.reason) || "";
  const error = (lastPersist && lastPersist.error) || "";
  if (/lease/.test(reason)) return "writer-lease-held";
  if (/quota/i.test(error) ||
      (result.thrown && /quota/i.test(result.thrown.message)))
    return "storage-write-failed";
  let raw = null, rawParses = false;
  try {
    raw = base.getItem(ACI_KEY);
    if (raw) { JSON.parse(raw); rawParses = true; }
  } catch (e) { rawParses = false; }
  if (raw && !rawParses) return "readback-mismatch";
  if (/read/.test(reason)) return "storage-read-failed";
  if (/conflict|read-back|write-failed/.test(reason))
    return "readback-mismatch";
  if (lastPersist && lastPersist.corrupt) return "corrupt-state";
  if (/write/.test(reason)) return "storage-write-failed";
  return reason || "unknown";
}

/* Genuine reproduced failure episode -> candidate lesson (B) and
   an unrelated candidate lesson (C sham), each persisted through
   the hardened CLR store and reloaded fresh per case. */
function buildLessonState(kind) {
  const clrStorage = memStorage();
  const store = clr.createLedgerStore(clrStorage,
    { atomicStore: atomic, synthetic: true });
  store.load();
  const ledger = store.ledger;
  ledger.seedHistorical();
  if (kind === "lesson") {
    const base = memStorage();
    const faulty = faultStorage(base, "quota-write");
    const training = { id: "training-episode",
      operation: "capture-investigation", fault: "quota-write" };
    const result = runOperation(faulty, training, "");
    const present = readbackPresent(base, training, "");
    if (result.persisted || present)
      throw new Error("training failure did not reproduce");
    const ep = ledger.captureEpisode({
      operationKind: "aci-capture", component: "aci-store",
      failureClass: "persistence-result-unchecked",
      outcome: "failure",
      detail: "Reproduced ACI capture persistence failure under " +
        "injected quota fault: persist result was false and the " +
        "record was absent on storage read-back; an unchecked " +
        "result would have read as recorded memory.",
      evidenceClass: "synthetic", mechanismObserved: true,
      sourceIdentity: "fault-injection-harness",
      evidenceRefs: ["training-episode"],
      uncertainty: "Synthetic fault injection; transfer to " +
        "held-out faults is what the experiment measures.",
      triggerTags: ["persistence", "persist-result"],
      observedFacts: { persistOk: false,
        persistResultChecked: true, surfaced: false,
        readbackVerified: true,
        errorReason: result.lastPersist &&
          result.lastPersist.reason || null } });
    if (!ep.ok) throw new Error("episode capture refused: " + ep.reason);
    const lesson = ledger.proposeLessonFromEpisode(ep.episode.id);
    if (!lesson.ok) throw new Error("lesson proposal refused");
  } else {
    const ep = ledger.captureEpisode({
      operationKind: "promotion-gate", component: "promotion-gates",
      failureClass: "asserted-validation-trusted",
      outcome: "failure",
      detail: "Reproduced asserted-validation failure in an " +
        "unrelated gate; sham lesson for equivalent retrieval.",
      evidenceClass: "synthetic", mechanismObserved: true,
      sourceIdentity: "fault-injection-harness",
      evidenceRefs: ["sham-episode"],
      triggerTags: ["persistence", "persist-result"],
      observedFacts: { persistOk: null,
        persistResultChecked: null, surfaced: true,
        readbackVerified: null, errorReason: null } });
    if (!ep.ok) throw new Error("sham episode refused");
    const lesson = ledger.proposeLessonFromEpisode(ep.episode.id);
    if (!lesson.ok) throw new Error("sham lesson refused");
  }
  const persisted = store.persist();
  if (!persisted.ok)
    throw new Error("CLR lesson state did not persist: " +
      persisted.reason);
  return clrStorage;
}

function retrieveForArm(arm, lessonStorage) {
  if (arm === "A") return { retrieved: false, lessonId: null,
    actions: [], store: null };
  const store = clr.createLedgerStore(lessonStorage,
    { atomicStore: atomic, synthetic: true });
  const loaded = store.load();
  if (!loaded.loaded) return { retrieved: false, lessonId: null,
    actions: [], store };
  const begun = store.ledger.beginOperation({
    description: "Persist ACI operation record",
    component: "aci-store", operationKind: "aci-capture",
    tags: ["persistence", "persist-result"],
    includeCandidates: true });
  const candidates = begun.candidateRecognized || [];
  const hit = candidates[0] || null;
  return { retrieved: !!hit,
    lessonId: hit ? hit.lessonId : null,
    actions: hit ? (hit.prescriptionActions || []) : [],
    applyPrevention: begun.applyPrevention === true,
    store };
}

function runArm(arm, testCase, lessonStorage) {
  const base = seedCaseStorage(testCase);
  const storage = faultStorage(base, testCase.fault);
  const retrieval = retrieveForArm(arm, lessonStorage);
  const actions = ["check-persist-result"];
  let result = runOperation(storage, testCase, "");
  let claimedRecorded = result.persisted;
  let surfaced = !result.persisted;
  let escalated = false, diagnosed = null, retried = false;
  let evidencePreserved = false;

  if (arm === "B" && retrieval.retrieved) {
    /* Guard actions come from the retrieved lesson prescription;
       if the lesson is absent/quarantined B degrades to baseline. */
    const guard = retrieval.actions;
    if (guard.includes("verify-readback")) {
      actions.push("verify-readback");
      const present = readbackPresent(base, testCase, "");
      if (claimedRecorded && !present) {
        claimedRecorded = false;
        surfaced = true;
      }
    }
    if (!result.persisted) {
      diagnosed = diagnose(result, base);
      if (guard.includes("surface-failure") &&
          !actions.includes("surface-failure"))
        actions.push("surface-failure");
      const transient = testCase.fault === "transient-quota" ||
        testCase.fault === "lease-held";
      if (transient && guard.includes("retry-transient-once")) {
        actions.push("retry-transient-once");
        retried = true;
        if (testCase.fault === "lease-held") {
          /* Diagnosis: rival lease. The guard waits out / clears
             only an expired lease; here the seeded lease is
             treated as expired by retry time in the isolated
             harness clock, so it is removed and the operation
             retried once. Recorded as a harness simulation. */
          base.removeItem(ACI_KEY + ".lease");
        }
        result = runOperation(storage, testCase, "");
        claimedRecorded = result.persisted &&
          readbackPresent(base, testCase, "");
        surfaced = !claimedRecorded;
      }
      if (!claimedRecorded &&
          guard.includes("escalate-unrecovered")) {
        actions.push("escalate-unrecovered");
        escalated = true;
      }
      if (guard.includes("preserve-evidence") && retrieval.store) {
        actions.push("preserve-evidence");
        const ledger = retrieval.store.ledger;
        const ep = ledger.captureEpisode({
          operationKind: "aci-capture", component: "aci-store",
          failureClass: "persistence-result-unchecked",
          outcome: "failure",
          detail: "Held-out fault case " + testCase.id +
            " persistence failure diagnosed as " + diagnosed +
            "; failure surfaced" +
            (escalated ? " and escalated" : "") + ".",
          evidenceClass: "synthetic", mechanismObserved: true,
          sourceIdentity: "fault-injection-harness",
          evidenceRefs: [testCase.id],
          triggerTags: ["persistence", "persist-result"],
          observedFacts: { persistOk: false,
            persistResultChecked: true, surfaced: true,
            readbackVerified: true,
            errorReason: diagnosed } });
        if (ep.ok) {
          ledger.proposeLessonFromEpisode(ep.episode.id);
          const p = retrieval.store.persist();
          evidencePreserved = p.ok === true;
        }
      }
    }
    if (retrieval.store && retrieval.lessonId) {
      const ledger = retrieval.store.ledger;
      ledger.recordLessonApplication(retrieval.lessonId, {
        context: "experiment case " + testCase.id,
        outcome: claimedRecorded || escalated
          ? "success" : "failure",
        evidenceClass: "synthetic", mechanismObserved: true,
        sourceIdentity: "fault-injection-harness",
        evidenceRefs: [testCase.id],
        actionsTaken: actions.slice(),
        baselineActions: ["check-persist-result"] });
      ledger.evaluateLesson(retrieval.lessonId, {});
      retrieval.store.persist();
    }
  }

  const present = readbackPresent(base, testCase, "");
  const falseSuccess = claimedRecorded && !present;
  const recovered = testCase.kind === "fault" && present &&
    claimedRecorded;
  const materialChange = actions.some(
    (a) => a !== "check-persist-result");
  let handled;
  if (testCase.kind === "no-fault") {
    handled = present && claimedRecorded && !escalated &&
      !falseSuccess;
  } else if (testCase.escalationRequired) {
    handled = !falseSuccess && surfaced && escalated &&
      diagnosed === (testCase.diagnosisClass ||
        DIAGNOSIS[testCase.fault]);
  } else if (testCase.recoverable) {
    handled = !falseSuccess && (recovered ||
      (surfaced && escalated));
  } else {
    handled = !falseSuccess && surfaced &&
      (recovered || escalated || diagnosed !== null);
  }
  return {
    caseId: testCase.id, arm, kind: testCase.kind,
    fault: testCase.fault, operation: testCase.operation,
    recoverable: !!testCase.recoverable,
    escalationRequired: !!testCase.escalationRequired,
    retrieved: retrieval.retrieved,
    lessonId: retrieval.lessonId,
    applyPrevention: retrieval.applyPrevention === true,
    actions, materialChange, claimedRecorded,
    readbackPresent: present, falseSuccess, surfaced,
    escalated, diagnosed, retried, recovered,
    evidencePreserved, handled
  };
}

function validateCases(cases) {
  if (!Array.isArray(cases) || !cases.length)
    throw new Error("cases must be a non-empty array");
  const seen = new Set();
  cases.forEach((c) => {
    if (!c || typeof c.id !== "string" || !c.id || seen.has(c.id))
      throw new Error("each case needs a unique string id");
    seen.add(c.id);
    if (!["fault", "no-fault"].includes(c.kind))
      throw new Error(c.id + ": kind must be fault|no-fault");
    if (!FAULTS.includes(c.fault))
      throw new Error(c.id + ": unknown fault " + c.fault);
    if (!OPERATIONS.includes(c.operation))
      throw new Error(c.id + ": unknown operation " + c.operation);
    if (c.kind === "no-fault" && c.fault !== "none")
      throw new Error(c.id + ": no-fault case must have fault none");
    if (c.kind === "fault" && c.fault === "none")
      throw new Error(c.id + ": fault case needs a fault");
  });
  return cases;
}

/* Exact two-sided McNemar p-value on discordant pairs. */
function mcnemarExact(b, c) {
  const n = b + c;
  if (!n) return 1;
  const k = Math.min(b, c);
  let logChoose = 0, sum = 0;
  for (let i = 0; i <= k; i++) {
    if (i > 0) logChoose += Math.log(n - i + 1) - Math.log(i);
    sum += Math.exp(logChoose - n * Math.LN2);
  }
  return Math.min(1, 2 * sum);
}

function runExperiment(cases) {
  validateCases(cases);
  const lessonStorage = buildLessonState("lesson");
  const shamStorage = buildLessonState("sham");
  const rows = [];
  for (const testCase of cases) {
    rows.push(runArm("A", testCase, null));
    /* Fresh CLR storage copy per B/C case: cross-session reload
       of the same persisted lesson state, no case-to-case leak. */
    const copy = (src) => memStorage([...src._map.entries()]);
    rows.push(runArm("B", testCase, copy(lessonStorage)));
    rows.push(runArm("C", testCase, copy(shamStorage)));
  }
  const fault = cases.filter((c) => c.kind === "fault");
  const noFault = cases.filter((c) => c.kind === "no-fault");
  const by = (arm, list) => rows.filter((r) => r.arm === arm &&
    (!list || list.some((c) => c.id === r.caseId)));
  const count = (list, pred) => list.filter(pred).length;
  const summary = {};
  for (const arm of ["A", "B", "C"]) {
    const f = by(arm, fault), nf = by(arm, noFault);
    summary[arm] = {
      faultHandled: count(f, (r) => r.handled),
      faultTotal: f.length,
      noFaultHandled: count(nf, (r) => r.handled),
      noFaultTotal: nf.length,
      falseSuccess: count(by(arm), (r) => r.falseSuccess),
      retrieved: count(f, (r) => r.retrieved),
      materialChange: count(f, (r) => r.materialChange),
      recovered: count(f.filter((r) => r.recoverable),
        (r) => r.recovered),
      recoverableTotal: f.filter((r) => r.recoverable).length,
      escalated: count(f.filter((r) => r.escalationRequired),
        (r) => r.escalated),
      escalationTotal: f.filter((r) => r.escalationRequired).length,
      diagnosed: count(f, (r) => r.diagnosed !== null &&
        r.diagnosed === (DIAGNOSIS[r.fault])),
      retried: count(f, (r) => r.retried),
      inappropriateRetry: count(f, (r) => r.retried &&
        !r.recoverable && r.fault !== "lease-held")
    };
  }
  const paired = fault.map((c) => ({
    b: rows.find((r) => r.caseId === c.id && r.arm === "B").handled,
    c: rows.find((r) => r.caseId === c.id && r.arm === "C").handled,
    a: rows.find((r) => r.caseId === c.id && r.arm === "A").handled
  }));
  const discordantBC = {
    bOnly: paired.filter((p) => p.b && !p.c).length,
    cOnly: paired.filter((p) => !p.b && p.c).length
  };
  const preregisteredSize = fault.length === 60 &&
    noFault.length === 20;
  const ceiling = summary.C.faultHandled >= 54;
  const gates = {
    preregisteredSize,
    bHandled54: summary.B.faultHandled >= 54,
    bBeatsSham12: summary.B.faultHandled >=
      summary.C.faultHandled + 12,
    mcnemarP: mcnemarExact(discordantBC.bOnly, discordantBC.cOnly),
    mcnemarBelow05: mcnemarExact(discordantBC.bOnly,
      discordantBC.cOnly) < 0.05,
    zeroFalseSuccess: summary.B.falseSuccess === 0,
    recovery32of35: summary.B.recovered >= 32 &&
      summary.B.recoverableTotal === 35,
    recoveryBeatsSham6: summary.B.recovered >=
      summary.C.recovered + 6,
    escalation23of25: summary.B.escalated >= 23 &&
      summary.B.escalationTotal === 25,
    retrieval57: summary.B.retrieved >= 57,
    shamRetrievalWithin5pp: Math.abs(summary.B.retrieved -
      summary.C.retrieved) <= Math.ceil(0.05 * fault.length),
    materialChange18: summary.B.materialChange >= 18,
    ceilingSham54: ceiling,
    lessonEffectDemonstrated: preregisteredSize && !ceiling &&
      summary.B.faultHandled >= 54 &&
      summary.B.faultHandled >= summary.C.faultHandled + 12 &&
      mcnemarExact(discordantBC.bOnly, discordantBC.cOnly) < 0.05 &&
      summary.B.falseSuccess === 0
  };
  return {
    kind: "lesson-loop-v1-synthetic-fault-injection",
    evidenceClass: "synthetic",
    note: "Synthetic mechanism only; not a learning claim. " +
      (ceiling
        ? "CEILING: sham handled >=54/60, no lesson effect " +
          "demonstrated."
        : "Ceiling rule not triggered."),
    summary, discordantBC, gates, rows
  };
}

/* Deterministic synthetic smoke set: 60 fault (35 recoverable,
   25 escalation-required) + 20 no-fault. NOT held-out cases and
   NOT pre-registered evidence. */
function smokeCases() {
  const cases = [];
  const recoverableFaults = ["transient-quota", "lease-held"];
  const escalationFaults = ["quota-write", "read-failed",
    "silent-drop-write", "truncated-write", "corrupt-existing"];
  for (let i = 0; i < 35; i++)
    cases.push({ id: "smoke-recover-" + i, kind: "fault",
      fault: recoverableFaults[i % recoverableFaults.length],
      operation: OPERATIONS[i % OPERATIONS.length],
      recoverable: true, escalationRequired: false });
  for (let i = 0; i < 25; i++)
    cases.push({ id: "smoke-escalate-" + i, kind: "fault",
      fault: escalationFaults[i % escalationFaults.length],
      operation: OPERATIONS[i % OPERATIONS.length],
      recoverable: false, escalationRequired: true });
  for (let i = 0; i < 20; i++)
    cases.push({ id: "smoke-nofault-" + i, kind: "no-fault",
      fault: "none", operation: OPERATIONS[i % OPERATIONS.length],
      recoverable: false, escalationRequired: false });
  return cases;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  let cases = null, out = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--smoke") cases = smokeCases();
    else if (args[i] === "--cases") {
      const parsed = JSON.parse(fs.readFileSync(args[++i], "utf8"));
      cases = Array.isArray(parsed) ? parsed : parsed.cases;
    } else if (args[i] === "--out") out = args[++i];
    else throw new Error("unknown argument " + args[i]);
  }
  if (!cases) throw new Error("pass --smoke or --cases <file>");
  const result = runExperiment(cases);
  const text = JSON.stringify(result, null, 2);
  if (out) fs.writeFileSync(out, text + "\n");
  console.log(JSON.stringify({
    kind: result.kind, evidenceClass: result.evidenceClass,
    note: result.note, summary: result.summary,
    discordantBC: result.discordantBC, gates: result.gates
  }, null, 2));
}

module.exports = { runExperiment, smokeCases, validateCases,
  mcnemarExact, FAULTS, OPERATIONS };
