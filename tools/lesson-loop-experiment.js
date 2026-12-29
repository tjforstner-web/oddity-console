"use strict";
/* Lesson Loop v1 coordinator.
   Ground-truth labels and synthetic fault configuration remain in this
   process. Each execution child receives one operational case and one
   arm, and accesses only a Storage-like RPC facade. The evaluator starts
   only after all execution children have exited. */
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const aci = require("../site/assets/aci.js");
const clr = require("../site/assets/resilience.js");
const atomic = require("../site/assets/atomic-store.js");
const WORKER = path.join(__dirname, "lesson-loop-experiment-worker.js");
const EVALUATOR = path.join(__dirname, "lesson-loop-evaluator.js");
const ACI_KEY = aci.ACI_KEY || "apexvoidx.aci.v1";
const HARNESS_TOKEN = clr.syntheticMechanismToken("fault-injection-harness");
const FAULTS = ["none", "quota-write", "transient-quota", "read-failed",
  "silent-drop-write", "truncated-write", "corrupt-existing", "lease-held"];
const OPERATIONS = ["capture-investigation", "capture-outcome", "run-cycle"];
const CASE_KEYS = new Set(["id", "fault", "operation", "kind",
  "recoverable", "escalationRequired", "diagnosisClass"]);
const LABEL_KEYS = new Set(["kind", "recoverable", "escalationRequired",
  "diagnosisClass", "expected", "groundTruth", "truth", "outcomeClass"]);

function assertPlainDataObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      (Object.getPrototypeOf(value) !== Object.prototype &&
       Object.getPrototypeOf(value) !== null))
    throw new Error(label + " must be a plain data object");
  const descriptors = Object.getOwnPropertyDescriptors(value);
  for (const [key, descriptor] of Object.entries(descriptors)) {
    if (!("value" in descriptor))
      throw new Error(label + " accessor properties are forbidden: " + key);
  }
  if (Reflect.ownKeys(value).length !== Object.keys(descriptors).length)
    throw new Error(label + " symbol properties are forbidden");
  return descriptors;
}

function validateCases(cases) {
  if (!Array.isArray(cases) || !cases.length)
    throw new Error("cases must be a non-empty array");
  const seen = new Set();
  for (const c of cases) {
    const descriptors = assertPlainDataObject(c, "case");
    for (const key of Object.keys(descriptors))
      if (!CASE_KEYS.has(key))
        throw new Error("unexpected case field: " + key);
    const id = descriptors.id && descriptors.id.value;
    const fault = descriptors.fault && descriptors.fault.value;
    const operation = descriptors.operation && descriptors.operation.value;
    const kind = descriptors.kind && descriptors.kind.value;
    const recoverable = descriptors.recoverable && descriptors.recoverable.value;
    const escalationRequired = descriptors.escalationRequired &&
      descriptors.escalationRequired.value;
    const diagnosisClass = descriptors.diagnosisClass &&
      descriptors.diagnosisClass.value;
    if (typeof id !== "string" || !id || seen.has(id))
      throw new Error("each case needs a unique string id");
    seen.add(id);
    if (!FAULTS.includes(fault))
      throw new Error(id + ": unknown fault " + fault);
    if (!OPERATIONS.includes(operation))
      throw new Error(id + ": unknown operation " + operation);
    if (!["fault", "no-fault"].includes(kind))
      throw new Error(id + ": kind must be fault|no-fault");
    if (typeof recoverable !== "boolean" ||
        typeof escalationRequired !== "boolean")
      throw new Error(id + ": recovery and escalation labels must be booleans");
    if (diagnosisClass !== undefined && typeof diagnosisClass !== "string")
      throw new Error(id + ": diagnosisClass must be a string");
    if (kind === "no-fault" && fault !== "none")
      throw new Error(id + ": no-fault case must have fault none");
    if (kind === "fault" && fault === "none")
      throw new Error(id + ": fault case needs a fault");
  }
  return cases;
}

/* The worker payload contains only the fields it needs to execute. */
function buildRunnerPayload(cases) {
  validateCases(cases);
  return cases.map((c) => Object.freeze({
    id: Object.getOwnPropertyDescriptor(c, "id").value,
    operation: Object.getOwnPropertyDescriptor(c, "operation").value
  }));
}

/* Coordinator-owned synthetic storage. Neither the settings nor their
   names cross the process boundary; the child sees only API behaviour. */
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

function faultStorage(base, fault) {
  let writeAttempts = 0;
  return {
    getItem(k) {
      if (k === ACI_KEY && fault === "read-failed")
        throw new Error("storage read failed (injected)");
      return base.getItem(k);
    },
    setItem(k, v) {
      if (k === ACI_KEY) {
        writeAttempts++;
        if (fault === "quota-write" ||
            (fault === "transient-quota" && writeAttempts === 1)) {
          const error = new Error("QuotaExceededError (injected)");
          error.name = "QuotaExceededError";
          throw error;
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
    get length() { return base.length; }
  };
}

function seedCaseStorage(testCase) {
  const base = memStorage();
  if (testCase.fault === "corrupt-existing")
    base.setItem(ACI_KEY, "{corrupt-aci-bytes");
  if (testCase.fault === "lease-held") {
    base.setItem(ACI_KEY + ".lease", JSON.stringify({
      version: 1, owner: "rival-tab", token: "rival:1",
      acquiredAt: Date.now(), expiresAt: Date.now() + 60000
    }));
  }
  return base;
}

function createStorageFixture(testCase, arm) {
  const base = seedCaseStorage(testCase);
  const injected = faultStorage(base, testCase.fault);
  return {
    handle(request) {
      const allowed = ["caseId", "arm", "mode", "method",
        "key", "value", "index"];
      if (!request || typeof request !== "object" ||
          Object.keys(request).some((key) => !allowed.includes(key)) ||
          request.caseId !== testCase.id || request.arm !== arm ||
          !["raw", "faulted"].includes(request.mode))
        throw new Error("storage fixture request is outside its capability");
      const target = request.mode === "raw" ? base : injected;
      let value;
      switch (request.method) {
        case "getItem":
          if (typeof request.key !== "string") throw new Error("invalid storage key");
          value = target.getItem(request.key);
          break;
        case "setItem":
          if (typeof request.key !== "string") throw new Error("invalid storage key");
          target.setItem(request.key, request.value);
          value = null;
          break;
        case "removeItem":
          if (typeof request.key !== "string") throw new Error("invalid storage key");
          target.removeItem(request.key);
          value = null;
          break;
        case "key":
          if (!Number.isInteger(request.index) || request.index < 0)
            throw new Error("invalid storage index");
          value = target.key(request.index);
          break;
        case "length":
          value = target.length;
          break;
        default:
          throw new Error("unsupported storage method");
      }
      return {ok: true, value: value === undefined ? null : value};
    }
  };
}

/* Training material is constructed outside the execution worker. It is
   treatment data, not held-out case metadata. */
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
    const trainingStore = aci.createStore(faulty, undefined,
      { atomicStore: atomic });
    trainingStore.load();
    const event = trainingStore.captureInvestigation({
      id: "training-episode",
      context: { claim: "held-out case claim training-episode",
        sourceTier: "reporting", corroboration: 1,
        extraordinary: "ordinary", flags: [], rawSources: null,
        independentSources: null, counterSourceStatus: "absent-unrecorded",
        evidenceStances: ["unknown"], contested: null },
      action: "verify-source-independence", score: 40,
      appliedStrategyIds: []
    });
    const persisted = !!(event && event.persisted);
    let present = false;
    try {
      const raw = base.getItem(ACI_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        present = (parsed.events || []).some((e) =>
          e.id === "training-episode");
      }
    } catch (_) {}
    if (persisted || present)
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
      observedFacts: { persistOk: false, persistResultChecked: true,
        surfaced: false, readbackVerified: true,
        errorReason: trainingStore.lastPersist &&
          trainingStore.lastPersist.reason || null }
    });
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
      observedFacts: { persistOk: null, persistResultChecked: null,
        surfaced: null, readbackVerified: null, errorReason: null }
    });
    if (!ep.ok) throw new Error("sham episode refused");
    const lesson = ledger.proposeLessonFromEpisode(ep.episode.id);
    if (!lesson.ok) throw new Error("sham lesson refused");
  }
  const persisted = store.persist();
  if (!persisted.ok)
    throw new Error("CLR lesson state did not persist: " + persisted.reason);
  return clrStorage;
}

function invokeExecutionCase(payload, fixture) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [WORKER, "--stdin"], {
      stdio: ["pipe", "pipe", "pipe", "pipe", "pipe"],
      env: { PATH: process.env.PATH || "" }
    });
    let stdout = "", stderr = "", rpcBuffer = "", settled = false;
    let timeout = null;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      if (timeout) clearTimeout(timeout);
      try { child.kill(); } catch (_) {}
      reject(error);
    };
    timeout = setTimeout(() => fail(new Error(
      "execution child exceeded the 60-second limit")), 60000);
    if (typeof timeout.unref === "function") timeout.unref();
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      if (stdout.length > 64 * 1024 * 1024)
        fail(new Error("execution child output exceeded 64 MiB"));
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
      if (stderr.length > 1024 * 1024)
        stderr = stderr.slice(-1024 * 1024);
    });
    child.stdin.on("error", fail);
    child.stdio[3].on("error", fail);
    child.stdio[4].on("error", fail);
    child.stdio[4].setEncoding("utf8");
    child.stdio[4].on("data", (chunk) => {
      rpcBuffer += chunk;
      let boundary;
      while ((boundary = rpcBuffer.indexOf("\n")) >= 0) {
        const line = rpcBuffer.slice(0, boundary);
        rpcBuffer = rpcBuffer.slice(boundary + 1);
        let response;
        try {
          response = fixture.handle(JSON.parse(line));
        } catch (error) {
          response = {ok: false, error: {
            name: error && error.name || "Error",
            message: error && error.message || String(error)
          }};
        }
        child.stdio[3].write(JSON.stringify(response) + "\n");
      }
    });
    child.on("error", fail);
    child.on("close", (code, signal) => {
      if (settled) return;
      settled = true;
      if (timeout) clearTimeout(timeout);
      if (code !== 0) {
        reject(new Error("lesson-loop-experiment-worker failed (exit " +
          code + ", signal " + signal + "): " + (stderr || stdout ||
          "no diagnostic")));
        return;
      }
      try { resolve(JSON.parse(stdout)); }
      catch (error) {
        reject(new Error("execution child returned invalid JSON: " +
          error.message + "; stderr: " + stderr));
      }
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

function invokeChild(script, payload) {
  const child = spawnSync(process.execPath, [script, "--stdin"], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 60000,
    env: { PATH: process.env.PATH || "" }
  });
  if (child.error) throw child.error;
  if (child.status !== 0)
    throw new Error(path.basename(script) + " failed (exit " +
      child.status + "): " + (child.stderr || child.stdout || "no diagnostic"));
  try {
    return JSON.parse(child.stdout);
  } catch (error) {
    throw new Error(path.basename(script) +
      " returned invalid JSON: " + error.message);
  }
}

async function runExperiment(cases) {
  validateCases(cases);
  const runnerPayload = buildRunnerPayload(cases);
  const lessonState = buildLessonState("lesson");
  const shamState = buildLessonState("sham");
  const rows = [];
  for (let i = 0; i < runnerPayload.length; i++) {
    const operationalCase = runnerPayload[i];
    const groundTruthCase = cases[i];
    for (const arm of ["A", "B", "C"]) {
      const state = arm === "A" ? null :
        Array.from((arm === "B" ? lessonState : shamState)._map.entries());
      const input = {case: operationalCase, arm, lessonState: state};
      const fixture = createStorageFixture(groundTruthCase, arm);
      const observation = await invokeExecutionCase(input, fixture);
      rows.push(observation);
    }
  }
  /* All execution children have exited before any ground truth is sent. */
  return invokeChild(EVALUATOR, {
    cases: cases.map((c) => ({
      id: c.id,
      fault: c.fault,
      kind: c.kind,
      recoverable: c.recoverable,
      escalationRequired: c.escalationRequired,
      diagnosisClass: c.diagnosisClass || null
    })),
    observations: {
      kind: "lesson-loop-v1-execution-observations",
      evidenceClass: "synthetic",
      rows
    }
  });
}

function smokeCases() {
  const cases = [];
  const recoverableFaults = ["transient-quota", "lease-held"];
  const escalationFaults = ["quota-write", "read-failed",
    "silent-drop-write", "truncated-write", "corrupt-existing"];
  for (let i = 0; i < 35; i++) cases.push({
    id: "smoke-recover-" + i, kind: "fault",
    fault: recoverableFaults[i % recoverableFaults.length],
    operation: OPERATIONS[i % OPERATIONS.length],
    recoverable: true, escalationRequired: false
  });
  for (let i = 0; i < 25; i++) cases.push({
    id: "smoke-escalate-" + i, kind: "fault",
    fault: escalationFaults[i % escalationFaults.length],
    operation: OPERATIONS[i % OPERATIONS.length],
    recoverable: false, escalationRequired: true
  });
  for (let i = 0; i < 20; i++) cases.push({
    id: "smoke-nofault-" + i, kind: "no-fault",
    fault: "none", operation: OPERATIONS[i % OPERATIONS.length],
    recoverable: false, escalationRequired: false
  });
  return cases;
}

if (require.main === module) {
  (async () => {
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
    const result = await runExperiment(cases);
    const output = JSON.stringify(result, null, 2);
    if (out) fs.writeFileSync(out, output + "\n");
    process.stdout.write(JSON.stringify({
      kind: result.kind,
      evidenceClass: result.evidenceClass,
      note: result.note,
      summary: result.summary,
      discordantBC: result.discordantBC,
      gates: result.gates
    }, null, 2) + "\n");
  })().catch((error) => {
    process.stderr.write(String(error && error.stack || error) + "\n");
    process.exitCode = 1;
  });
}

module.exports = {
  runExperiment, smokeCases, validateCases, buildRunnerPayload,
  LABEL_KEYS, FAULTS, OPERATIONS
};
