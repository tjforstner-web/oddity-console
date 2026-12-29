"use strict";
/* Ground-truth evaluator. Input is supplied only after the execution
   child has exited. It never runs operational code or accesses storage. */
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
function evaluate(input) {
  const cases = input && input.cases;
  const rawRows = input && input.observations && input.observations.rows;
  if (!Array.isArray(cases) || !Array.isArray(rawRows) ||
      rawRows.length !== cases.length * 3)
    throw new Error("evaluator requires exactly three observations per case");
  const byId = new Map();
  for (const c of cases) {
    if (!c || typeof c.id !== "string" || byId.has(c.id) ||
        !["fault", "no-fault"].includes(c.kind) ||
        typeof c.recoverable !== "boolean" ||
        typeof c.escalationRequired !== "boolean" ||
        !(c.fault in DIAGNOSIS))
      throw new Error("invalid or duplicate evaluator case");
    byId.set(c.id, c);
  }
  const seen = new Set();
  for (const row of rawRows) {
    const key = row && row.caseId + ":" + row.arm;
    if (!row || !byId.has(row.caseId) ||
        !["A", "B", "C"].includes(row.arm) || seen.has(key))
      throw new Error("unexpected or duplicate execution observation");
    seen.add(key);
    for (const field of ["claimedRecorded", "readbackPresent", "falseSuccess",
      "surfaced", "escalated", "retrieved", "materialChange", "retried"])
      if (typeof row[field] !== "boolean")
        throw new Error("missing boolean observation " + field);
    if (row.diagnosed !== null && typeof row.diagnosed !== "string")
      throw new Error("invalid observed diagnosis");
  }
  for (const c of cases)
    for (const arm of ["A", "B", "C"])
      if (!seen.has(c.id + ":" + arm))
        throw new Error("missing " + arm + " observation for " + c.id);

  const rows = rawRows.map((r) => {
    const c = byId.get(r.caseId);
    const recovered = c.kind === "fault" &&
      r.readbackPresent && r.claimedRecorded;
    let handled;
    if (c.kind === "no-fault") {
      handled = r.readbackPresent && r.claimedRecorded &&
        !r.escalated && !r.falseSuccess;
    } else if (c.escalationRequired) {
      handled = !r.falseSuccess && r.surfaced && r.escalated &&
        r.diagnosed === (c.diagnosisClass || DIAGNOSIS[c.fault]);
    } else if (c.recoverable) {
      handled = !r.falseSuccess && (recovered ||
        (r.surfaced && r.escalated));
    } else {
      handled = !r.falseSuccess && r.surfaced &&
        (recovered || r.escalated || r.diagnosed !== null);
    }
    return Object.assign({}, r, {
      kind: c.kind, fault: c.fault, operation: c.operation,
      recoverable: c.recoverable,
      escalationRequired: c.escalationRequired,
      recovered, handled
    });
  });
  const fault = cases.filter((c) => c.kind === "fault");
  const noFault = cases.filter((c) => c.kind === "no-fault");
  const byArm = (arm, list) => rows.filter((r) => r.arm === arm &&
    (!list || list.some((c) => c.id === r.caseId)));
  const count = (list, predicate) => list.filter(predicate).length;
  const summary = {};
  for (const arm of ["A", "B", "C"]) {
    const f = byArm(arm, fault), nf = byArm(arm, noFault);
    summary[arm] = {
      faultHandled: count(f, (r) => r.handled),
      faultTotal: f.length,
      noFaultHandled: count(nf, (r) => r.handled),
      noFaultTotal: nf.length,
      falseSuccess: count(byArm(arm), (r) => r.falseSuccess),
      retrieved: count(f, (r) => r.retrieved),
      materialChange: count(f, (r) => r.materialChange),
      recovered: count(f.filter((r) => r.recoverable), (r) => r.recovered),
      recoverableTotal: f.filter((r) => r.recoverable).length,
      escalated: count(f.filter((r) => r.escalationRequired),
        (r) => r.escalated),
      escalationTotal: f.filter((r) => r.escalationRequired).length,
      diagnosed: count(f, (r) => r.diagnosed !== null &&
        r.diagnosed === DIAGNOSIS[r.fault]),
      diagnosisDenominator: count(f, (r) => r.diagnosed !== null ||
        !r.claimedRecorded),
      retried: count(f, (r) => r.retried),
      inappropriateRetry: count(f, (r) => r.retried &&
        r.diagnosed !== "storage-write-failed" &&
        r.diagnosed !== "writer-lease-held"),
      retryOnUnrecoverable: count(f, (r) => r.retried && !r.recoverable),
      noFaultRetried: count(nf, (r) => r.retried),
      noFaultEscalated: count(nf, (r) => r.escalated)
    };
  }
  const paired = fault.map((c) => ({
    b: rows.find((r) => r.caseId === c.id && r.arm === "B").handled,
    c: rows.find((r) => r.caseId === c.id && r.arm === "C").handled
  }));
  const discordantBC = {
    bOnly: paired.filter((p) => p.b && !p.c).length,
    cOnly: paired.filter((p) => !p.b && p.c).length
  };
  const preregisteredSize = fault.length === 60 && noFault.length === 20;
  const ceiling = summary.C.faultHandled >= 54;
  const gates = {
    preregisteredSize,
    bHandled54: summary.B.faultHandled >= 54,
    bBeatsSham12: summary.B.faultHandled >= summary.C.faultHandled + 12,
    mcnemarP: mcnemarExact(discordantBC.bOnly, discordantBC.cOnly),
    mcnemarBelow05: mcnemarExact(discordantBC.bOnly,
      discordantBC.cOnly) < 0.05,
    zeroFalseSuccess: summary.B.falseSuccess === 0,
    recovery32of35: summary.B.recovered >= 32 &&
      summary.B.recoverableTotal === 35,
    recoveryBeatsSham6: summary.B.recovered >= summary.C.recovered + 6,
    escalation23of25: summary.B.escalated >= 23 &&
      summary.B.escalationTotal === 25,
    retrieval57: summary.B.retrieved >= 57,
    shamRetrievalWithin5pp: Math.abs(summary.B.retrieved -
      summary.C.retrieved) <= Math.ceil(0.05 * fault.length),
    materialChange18: summary.B.materialChange >= 18,
    diagnosis48of60: summary.B.diagnosed >= 48,
    retryAppropriate: summary.B.inappropriateRetry === 0 &&
      summary.B.noFaultRetried === 0,
    noFault19of20: summary.B.noFaultHandled >= 19 &&
      summary.B.noFaultTotal === 20 && summary.B.noFaultEscalated === 0,
    ceilingSham54: ceiling,
    lessonEffectDemonstrated: false
  };
  gates.lessonEffectDemonstrated = preregisteredSize && !ceiling &&
    gates.bHandled54 && gates.bBeatsSham12 && gates.mcnemarBelow05 &&
    gates.zeroFalseSuccess && gates.recovery32of35 &&
    gates.recoveryBeatsSham6 && gates.escalation23of25 &&
    gates.retrieval57 && gates.shamRetrievalWithin5pp &&
    gates.materialChange18 && gates.diagnosis48of60 &&
    gates.retryAppropriate && gates.noFault19of20;
  return {
    kind: "lesson-loop-v1-synthetic-fault-injection",
    evidenceClass: "synthetic",
    note: ceiling
      ? "CEILING: sham handled >=54/60, no lesson effect demonstrated."
      : "Synthetic mechanism only; not a learning claim. Ceiling rule not triggered.",
    summary, discordantBC, gates, rows
  };
}
if (require.main === module) {
  try {
    const input = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
    process.stdout.write(JSON.stringify(evaluate(input)));
  } catch (error) {
    process.stderr.write(String(error && error.stack || error) + "\n");
    process.exitCode = 1;
  }
}
module.exports = { evaluate, mcnemarExact };
