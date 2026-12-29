"use strict";
/* Lesson Loop v1 coordinator.
   Evaluator labels remain in this parent process and are sent to a
   separate evaluator child only after the execution child exits. */
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const WORKER = path.join(__dirname, "lesson-loop-experiment-worker.js");
const EVALUATOR = path.join(__dirname, "lesson-loop-evaluator.js");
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
/* This is the exact object graph serialized to the execution child. */
function buildRunnerPayload(cases) {
  validateCases(cases);
  return cases.map((c) => Object.freeze({
    id: Object.getOwnPropertyDescriptor(c, "id").value,
    fault: Object.getOwnPropertyDescriptor(c, "fault").value,
    operation: Object.getOwnPropertyDescriptor(c, "operation").value
  }));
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
function runExperiment(cases) {
  validateCases(cases);
  const runnerPayload = buildRunnerPayload(cases);
  /* No evaluator label or reference is serialized to this child. */
  const observations = invokeChild(WORKER, runnerPayload);
  /* This process starts only after the execution worker has exited. */
  return invokeChild(EVALUATOR, {
    cases: cases.map((c) => ({
      id: c.id,
      fault: c.fault,
      kind: c.kind,
      recoverable: c.recoverable,
      escalationRequired: c.escalationRequired,
      diagnosisClass: c.diagnosisClass || null
    })),
    observations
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
  try {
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
  } catch (error) {
    process.stderr.write(String(error && error.stack || error) + "\n");
    process.exitCode = 1;
  }
}
module.exports = {
  runExperiment, smokeCases, validateCases, buildRunnerPayload,
  LABEL_KEYS, FAULTS, OPERATIONS
};
