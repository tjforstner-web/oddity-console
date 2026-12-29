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
   storage read-back, never asserted. Arm B behaviour uses
   observed facts only (persist verdict, read-back bytes, lease
   record): never the case fault/recoverable ground truth, and
   an unexpired rival lease is never deleted (diagnose +
   escalate; recovery honestly drops). Gates are the
   pre-registered ones (60 fault + 20 no-fault per arm), ALL of
   them in lessonEffectDemonstrated, including diagnosis,
   retry-appropriateness and no-fault gates; ceiling rule:
   sham handled >= 54/60 means no lesson effect demonstrated,
   however B scores. Step 1 already checks persist results in
   the wired paths, so ceiling is a real risk and a preserved
   negative if it happens.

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
/* Synthetic mechanism token: labels synthetic only, cannot
   assert independently-observed. */
const HARNESS_TOKEN =
  clr.syntheticMechanismToken("fault-injection-harness");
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
    _base: base
  };
}

function seedCaseStorage(testCase) {
  const base = memStorage();
  if (testCase.fault === "corrupt-existing")
    base.setItem(ACI_KEY, "{corrupt-aci-bytes");
  if (testCase.fault === "lease-held") {
    /* Unexpired rival writer lease. No arm deletes it: B must
       diagnose it from the observed lease record and escalate
       unrecovered; A/C never retry. */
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

function observedLease(base) {
  try {
    const raw = base.getItem(ACI_KEY + ".lease");
    if (!raw) return null;
    const lease = JSON.parse(raw);
    return lease && typeof lease.expiresAt === "number"
      ? lease : null;
  } catch (e) { return null; }
}

function diagnose(result, base) {
  /* Diagnosis from observed facts only (persist verdict, load
     state, raw read-back bytes), never from the fault label. */
  const loadCorrupt = result.loadCorrupt;
  if (loadCorrupt && loadCorrupt.status === "unreadable")
    return "storage-read-failed";
  if (loadCorrupt) return "corrupt-state";
  const lease = observedLease(base);
  if (lease && lease.expiresAt > Date.now())
    return "writer-lease-held";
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
      evidenceClass: "synthetic", mechanismToken: HARNESS_TOKEN,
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
      detail: "Sham control constructed in the synthetic " +
        "harness for equivalent retrieval of an unrelated " +
        "candidate lesson. No failure was reproduced or " +
        "observed; this provenance is construction, not " +
        "observation, and the lesson prescribes no " +
        "persistence guard action.",
      evidenceClass: "synthetic", mechanismToken: HARNESS_TOKEN,
      sourceIdentity: "fault-injection-harness",
      evidenceRefs: ["sham-construction"],
      uncertainty: "Constructed sham; no observed failure.",
      triggerTags: ["persistence", "persist-result"],
      observedFacts: { persistOk: null,
        persistResultChecked: null, surfaced: null,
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
    if (!claimedRecorded) {
      diagnosed = diagnose(result, base);
      if (guard.includes("surface-failure") &&
          !actions.includes("surface-failure"))
        actions.push("surface-failure");
      /* Observed facts only: retry once when the diagnosis is
         a write failure (transience is tested by the single
         retry, then escalate) or a lease whose observed expiry
         has passed. An unexpired rival lease is never deleted
         and never retried against. Ground-truth fault /
         recoverable labels play no part in this decision. */
      const lease = observedLease(base);
      const retryable = diagnosed === "storage-write-failed" ||
        (diagnosed === "writer-lease-held" &&
          (!lease || lease.expiresAt <= Date.now()));
      if (retryable && guard.includes("retry-transient-once")) {
        actions.push("retry-transient-once");
        retried = true;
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
          evidenceClass: "synthetic", mechanismToken: HARNESS_TOKEN,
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
        /* Escalated-but-unrecovered is a failure outcome,
           never recorded as lesson success. */
        outcome: claimedRecorded ? "success" : "failure",
        evidenceClass: "synthetic", mechanismToken: HARNESS_TOKEN,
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
  return {
    caseId: testCase.id, arm,
    retrieved: retrieval.retrieved,
    lessonId: retrieval.lessonId,
    applyPrevention: retrieval.applyPrevention === true,
    actions,
    materialChange: actions.some((a) => a !== "check-persist-result"),
    claimedRecorded,
    readbackPresent: present,
    falseSuccess,
    surfaced,
    escalated,
    diagnosed,
    retried,
    evidencePreserved
  };
}

function validateCases(cases) {
  if (!Array.isArray(cases) || !cases.length)
    throw new Error("runner cases must be a non-empty array");
  const seen = new Set();
  for (const c of cases) {
    if (!c || typeof c !== "object" ||
        (Object.getPrototypeOf(c) !== Object.prototype &&
         Object.getPrototypeOf(c) !== null))
      throw new Error("runner case must be a plain data object");
    const descriptors = Object.getOwnPropertyDescriptors(c);
    for (const [key, descriptor] of Object.entries(descriptors)) {
      if (!("value" in descriptor))
        throw new Error("runner accessor properties are forbidden: " + key);
      if (!["id", "fault", "operation"].includes(key))
        throw new Error("unexpected runner input field: " + key);
    }
    if (Reflect.ownKeys(c).length !== Object.keys(descriptors).length)
      throw new Error("symbol properties are forbidden in runner input");
    if (typeof c.id !== "string" || !c.id || seen.has(c.id))
      throw new Error("each runner case needs a unique string id");
    seen.add(c.id);
    if (!FAULTS.includes(c.fault))
      throw new Error(c.id + ": unknown fault injection mode " + c.fault);
    if (!OPERATIONS.includes(c.operation))
      throw new Error(c.id + ": unknown operation " + c.operation);
  }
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
  const copy = (src) => memStorage([...src._map.entries()]);
  for (const testCase of cases) {
    rows.push(runArm("A", testCase, null));
    rows.push(runArm("B", testCase, copy(lessonStorage)));
    rows.push(runArm("C", testCase, copy(shamStorage)));
  }
  return {
    kind: "lesson-loop-v1-execution-observations",
    evidenceClass: "synthetic",
    rows
  };
}

if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    if (args.length !== 1 || args[0] !== "--stdin")
      throw new Error("execution worker accepts JSON only on stdin");
    const cases = JSON.parse(fs.readFileSync(0, "utf8"));
    process.stdout.write(JSON.stringify(runExperiment(cases)));
  } catch (error) {
    process.stderr.write(String(error && error.stack || error) + "\n");
    process.exitCode = 1;
  }
}

module.exports = { runExperiment, validateCases, FAULTS, OPERATIONS };
