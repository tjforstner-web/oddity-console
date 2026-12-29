"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const harness = require("../tools/lesson-loop-experiment.js");
const worker = require("../tools/lesson-loop-experiment-worker.js");
const workerSource = fs.readFileSync(
  path.join(__dirname, "../tools/lesson-loop-experiment-worker.js"), "utf8");
const forbidden = new Set(["fault", "kind", "recoverable",
  "escalationRequired", "diagnosisClass", "expected", "groundTruth",
  "truth", "outcomeClass"]);

function assertLabelFree(value, at) {
  if (Array.isArray(value)) {
    value.forEach((v, i) => assertLabelFree(v, at + "[" + i + "]"));
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    assert.equal(forbidden.has(key), false,
      "evaluator label or fault identifier reachable at " + at + "." + key);
    assertLabelFree(child, at + "." + key);
  }
}

test("actual worker payload is recursively fault- and label-free", () => {
  const payload = harness.buildRunnerPayload(harness.smokeCases());
  assert.equal(payload.length, 80);
  assertLabelFree(payload, "runnerInput");
  for (const item of payload)
    assert.deepEqual(Object.keys(item).sort(), ["id", "operation"]);
});

test("worker boundary rejects the legacy fault-bearing labelled case", () => {
  const legacy = {id:"old-case", fault:"quota-write",
    operation:"capture-investigation", kind:"fault",
    recoverable:true, escalationRequired:false};
  assert.throws(() => worker.validateCases([legacy]),
    /unexpected runner input field/);
});

test("worker boundary rejects nested, inherited, accessor and symbol labels", () => {
  assert.throws(() => worker.validateCases([{
    id:"nested", operation:"run-cycle",
    metadata:{recoverable:true}
  }]), /unexpected runner input field/);
  const inherited = Object.create({recoverable:true});
  Object.assign(inherited,{id:"inherited",operation:"run-cycle"});
  assert.throws(() => worker.validateCases([inherited]), /plain data object/);
  let getterCalls=0;
  const accessor={id:"accessor",operation:"run-cycle"};
  Object.defineProperty(accessor,"recoverable",{enumerable:true,
    get(){getterCalls++;return true;}});
  assert.throws(() => worker.validateCases([accessor]), /accessor properties/);
  assert.equal(getterCalls,0,"getter is never invoked");
  const symbolCase={id:"symbol",operation:"run-cycle"};
  symbolCase[Symbol("groundTruth")]=true;
  assert.throws(() => worker.validateCases([symbolCase]), /symbol properties/);
});

test("execution worker has no fixture identity or evaluator-label access", () => {
  for (const reference of ["testCase.fault", "testCase.kind",
    "testCase.recoverable", "testCase.escalationRequired",
    "testCase.diagnosisClass", "faultStorage(", "seedCaseStorage(",
    "const FAULTS", '"quota-write"', '"transient-quota"', '"read-failed"',
    '"silent-drop-write"', '"truncated-write"', '"corrupt-existing"',
    '"lease-held"'])
    assert.equal(workerSource.includes(reference), false, reference);
  assert.match(workerSource, /function runCase\(input\)/);
  assert.equal(workerSource.includes("const DIAGNOSIS"), false,
    "expected-diagnosis lookup exists only in evaluator process");
  assert.equal(workerSource.includes("function mcnemarExact"), false,
    "scoring statistic exists only in evaluator process");
  assert.match(workerSource, /fs\.writeSync\(4/);
  assert.match(workerSource, /fs\.readSync\(3/);
});

test("end-to-end smoke isolates each case-arm child and preserves synthetic status", async () => {
  const result = await harness.runExperiment(harness.smokeCases());
  assert.equal(result.rows.length, 240);
  assert.equal(result.evidenceClass, "synthetic");
  assert.equal(result.gates.lessonEffectDemonstrated, false);
  assert.ok(result.rows.every(r => typeof r.handled === "boolean"));
});
