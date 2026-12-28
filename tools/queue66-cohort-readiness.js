"use strict";
/* ApexVoidX B69: queue-66 / cohort-completion readiness refresh.
 *
 * Pure, deterministic, offline, COUNTS ONLY. Refreshes the A88
 * DS-08 packet arithmetic and the B50 cohort-completion bounds for
 * the 2026-12-28 morning counts (queue 60 -> 66 after 6 new
 * drafts, cohort logger not yet run for those 6) without opening
 * any queue, cohort or ledger record: every figure arrives as a
 * supplied count/date/boolean and is checked for arithmetic
 * consistency only. Cohort bounds, the stop-at-60 rule, the blind
 * extension check, hash-bound owner authorization, sealing order
 * and role separation are delegated to B50
 * (tools/cohort-completion-trigger.js, itself delegating to B29)
 * so the pre-registered bars keep exactly one implementation;
 * DS-08 / cohort constants are cross-checked against A88 and B50
 * rather than re-typed. The B49 prediction partition is carried
 * as a third, separate ledger for the Gate B verdict only.
 *
 * The 6 new records are protection UNKNOWN until the logger runs:
 * this tool never assumes them protected or unprotected, cohort-
 * accounted or exempt, included or excluded. Known-pool figures
 * (57 protected / 3 unprotected / 0 expiry candidates, of the
 * previous 60) are kept separate from the unknown 6, and every
 * derived figure that depends on the unknown split is reported
 * as a range/bound, never a point value.
 *
 * Growth and earliest dates are cap arithmetic (bounds), not
 * forecasts: no rate is estimated from history and no probability
 * is assigned. Counts alone never PASS anything: the best verdict
 * available here is COUNTS-CONSISTENT-ONLY, and with the current
 * blockers the verdict is Gate B FAIL/BLOCKED. Integration is not
 * intelligence; same-model work is not independent verification;
 * rating 3.8/5 frozen; frozen grader/scoring unchanged; nothing
 * is released, expired, published, deployed or pushed. */

const b50 = require("./cohort-completion-trigger.js");
const a88 = require("./ds08-owner-packet.js");

const VERSION = "queue66-cohort-readiness-v1-2026-12-28";
const RATING_FROZEN = "3.8/5";
const DS08_THRESHOLD = a88.DS08_THRESHOLD;      /* 50, escalate >= */
const DAILY_CAP = b50.DAILY_RECORD_CAP;         /* <=6 records/day */
const COHORT_TARGET = b50.TARGET;               /* stop at 60 */
const COHORT_MINIMUM = b50.MINIMUM;             /* 48 */
const COHORT_MAX = b50.MAX_N;                   /* hard cap 84 */
const MINIMUM_DEADLINE = b50.MINIMUM_DEADLINE;  /* 2027-02-15 */

/* Canonical counts exactly as supplied for 2026-12-28 ~09:05 ET
 * (morning scan + A66/A88 known-pool counts + B49/B50/B51
 * published counts). Counts/dates/booleans only -- no queue,
 * cohort or ledger content was opened to build this. */
const CANONICAL_COUNTS = Object.freeze({
  asOf: "2026-12-28",
  queue: Object.freeze({
    previousPending: 60, newDraftsToday: 6,
    expiryArchivedToday: 0, netReleasesToday: 0, pending: 66,
    threshold: 50,
    knownProtected: 57, knownUnprotected: 3,
    newRecordsProtectionUnknown: 6,
    expiryCandidatesKnownPool: 0,
    intakePerDayBound: 6, feedsOk: 6, feedsTotal: 6,
  }),
  cohort: Object.freeze({
    included: 51, excluded: 3, intakeRecords: 54,
    target: 60, minimum: 48, maxIncluded: 84,
    minimumDeadline: "2027-02-15",
    pendingLoggerRecords: 6, loggerRunToday: false,
  }),
  predictions: Object.freeze({
    total: 74, documented: 64, flagged: 5, refusedSeeds: 4,
    sourceIneligible: 1, ownerExcluded: 0, eligible: 73,
    resolvedN: 0,
    gate20: Object.freeze({ target: 20, supply: 28, buffer: 8,
      earliestDate: "2027-03-13" }),
    gate50: Object.freeze({ target: 50, supply: 64, buffer: 14,
      earliestDate: "2027-06-03" }),
  }),
  labellers: Object.freeze({
    secured: false, labellerCount: 0, adjudicatorCount: 0,
  }),
});

const ALLOWLIST = {
  "": ["asOf", "queue", "cohort", "predictions", "labellers"],
  queue: ["previousPending", "newDraftsToday",
    "expiryArchivedToday", "netReleasesToday", "pending",
    "threshold", "knownProtected", "knownUnprotected",
    "newRecordsProtectionUnknown", "expiryCandidatesKnownPool",
    "intakePerDayBound", "feedsOk", "feedsTotal"],
  cohort: ["included", "excluded", "intakeRecords", "target",
    "minimum", "maxIncluded", "minimumDeadline",
    "pendingLoggerRecords", "loggerRunToday"],
  predictions: ["total", "documented", "flagged", "refusedSeeds",
    "sourceIneligible", "ownerExcluded", "eligible", "resolvedN",
    "gate20", "gate50"],
  "predictions.gate20": ["target", "supply", "buffer",
    "earliestDate"],
  "predictions.gate50": ["target", "supply", "buffer",
    "earliestDate"],
  labellers: ["secured", "labellerCount", "adjudicatorCount"],
};
const COUNT_FIELDS = {
  queue: ALLOWLIST.queue,
  cohort: ["included", "excluded", "intakeRecords", "target",
    "minimum", "maxIncluded", "pendingLoggerRecords"],
  predictions: ["total", "documented", "flagged", "refusedSeeds",
    "sourceIneligible", "ownerExcluded", "eligible", "resolvedN"],
  "predictions.gate20": ["target", "supply", "buffer"],
  "predictions.gate50": ["target", "supply", "buffer"],
  labellers: ["labellerCount", "adjudicatorCount"],
};
const BOOL_FIELDS = {
  cohort: ["loggerRunToday"], labellers: ["secured"],
};

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function isCount(v) { return Number.isInteger(v) && v >= 0; }
function validDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s))
    return false;
  const d = new Date(s + "T00:00:00Z");
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}
function addDays(dateStr, n) {
  const t = Date.parse(dateStr + "T00:00:00Z") + n * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}
function ceilDiv(a, b) { return Math.ceil(a / b); }

/* Strict allowlist at every nesting level. A refused field is
 * named, its value never echoed. Arrays (per-record lists) and
 * content/label/claim fields are refused whole. */
function checkShape(input, errors) {
  if (!isPlainObject(input)) {
    errors.push("input must be a counts-only object");
    return;
  }
  const walk = (obj, where) => {
    const allow = ALLOWLIST[where];
    for (const key of Object.keys(obj)) {
      const at = where ? where + "." + key : key;
      if (!allow.includes(key)) {
        errors.push("refused field " + at +
          ": counts/dates/booleans only; content, label and " +
          "claim fields are never accepted");
        continue;
      }
      if (Array.isArray(obj[key])) {
        errors.push("refused field " + at +
          ": arrays (per-record lists) are never accepted");
      }
    }
    for (const key of allow) {
      const at = where ? where + "." + key : key;
      if (obj[key] === undefined) {
        errors.push("missing required field " + at);
        continue;
      }
      if (ALLOWLIST[at]) {
        if (!isPlainObject(obj[key]))
          errors.push(at + " must be a counts-only object");
        else walk(obj[key], at);
      }
    }
    for (const key of COUNT_FIELDS[where] || []) {
      if (obj[key] !== undefined && !isCount(obj[key]))
        errors.push((where ? where + "." : "") + key +
          " must be a non-negative integer count");
    }
    for (const key of BOOL_FIELDS[where] || []) {
      if (obj[key] !== undefined && typeof obj[key] !== "boolean")
        errors.push((where ? where + "." : "") + key +
          " must be a boolean");
    }
  };
  walk(input, "");
  if (input.asOf !== undefined && !validDate(input.asOf))
    errors.push("asOf must be a real YYYY-MM-DD date");
  if (isPlainObject(input.cohort) &&
      input.cohort.minimumDeadline !== undefined &&
      !validDate(input.cohort.minimumDeadline))
    errors.push("cohort.minimumDeadline must be a real " +
      "YYYY-MM-DD date");
  for (const g of ["gate20", "gate50"]) {
    const gate = isPlainObject(input.predictions)
      ? input.predictions[g] : null;
    if (isPlainObject(gate) && gate.earliestDate !== undefined &&
        !validDate(gate.earliestDate))
      errors.push("predictions." + g +
        ".earliestDate must be a real YYYY-MM-DD date");
  }
}

function assessQueue66Readiness(input) {
  const errors = [], warnings = [];
  checkShape(input, errors);
  const base = {
    version: VERSION, ratingFrozen: RATING_FROZEN,
    boundsNotForecasts: true, countsAloneNeverPass: true,
    separateLedgers: "queue pending, cohort intake and the " +
      "prediction partition are separate ledgers and are never " +
      "summed into one another",
  };
  if (errors.length) {
    return Object.assign(base, { ok: false,
      gateB: "FAIL/BLOCKED", errors, warnings, blockers: [],
      interpretation: "Refused input proves nothing and " +
        "authorizes nothing; inconsistent counts are never " +
        "silently repaired, clamped or rounded." });
  }
  const q = input.queue, c = input.cohort,
    p = input.predictions, lab = input.labellers;

  /* Constants must agree with A88/B50, never drift locally. */
  if (q.threshold !== DS08_THRESHOLD ||
      DS08_THRESHOLD !== b50.DS08_THRESHOLD)
    errors.push("queue.threshold " + q.threshold +
      " != DS-08 threshold " + DS08_THRESHOLD +
      " (A88/B50 constants)");
  if (c.target !== COHORT_TARGET || c.target !== a88.COHORT_TARGET)
    errors.push("cohort.target " + c.target + " != " +
      COHORT_TARGET + " (B50/A88 stop-at-60)");
  if (c.minimum !== COHORT_MINIMUM ||
      c.minimum !== a88.COHORT_MINIMUM)
    errors.push("cohort.minimum " + c.minimum + " != " +
      COHORT_MINIMUM + " (B50/A88 48-minimum)");
  if (c.maxIncluded !== COHORT_MAX)
    errors.push("cohort.maxIncluded " + c.maxIncluded +
      " != hard cap " + COHORT_MAX);
  if (c.minimumDeadline !== MINIMUM_DEADLINE)
    errors.push("cohort.minimumDeadline " + c.minimumDeadline +
      " != " + MINIMUM_DEADLINE + " (B50)");
  if (q.intakePerDayBound > DAILY_CAP)
    errors.push("queue.intakePerDayBound " + q.intakePerDayBound +
      " exceeds the <=" + DAILY_CAP + "/day cap; refused, " +
      "never clamped");
  if (q.intakePerDayBound === 0 && q.newDraftsToday > 0)
    errors.push("inconsistent counts: newDraftsToday " +
      q.newDraftsToday + " with intakePerDayBound 0");
  if (q.feedsOk > q.feedsTotal)
    errors.push("inconsistent counts: feedsOk " + q.feedsOk +
      " > feedsTotal " + q.feedsTotal);

  /* Queue ledger: today's movement must reconcile exactly. */
  const moved = q.previousPending + q.newDraftsToday -
    q.expiryArchivedToday - q.netReleasesToday;
  if (moved !== q.pending)
    errors.push("inconsistent counts: previousPending " +
      q.previousPending + " + newDraftsToday " +
      q.newDraftsToday + " - expiryArchivedToday " +
      q.expiryArchivedToday + " - netReleasesToday " +
      q.netReleasesToday + " = " + moved + " != pending " +
      q.pending + "; fail closed, never repaired");
  /* Known pool is the previous queue; the new records are
   * protection-unknown until the logger runs. */
  if (q.knownProtected + q.knownUnprotected !== q.previousPending)
    errors.push("inconsistent counts: knownProtected " +
      q.knownProtected + " + knownUnprotected " +
      q.knownUnprotected + " != previousPending " +
      q.previousPending + " (the known pool is the previous " +
      "queue; new records are protection-unknown)");
  if (q.newRecordsProtectionUnknown > q.newDraftsToday)
    errors.push("inconsistent counts: " +
      "newRecordsProtectionUnknown " +
      q.newRecordsProtectionUnknown + " > newDraftsToday " +
      q.newDraftsToday);
  if (c.loggerRunToday && q.newRecordsProtectionUnknown > 0)
    errors.push("inconsistent counts: loggerRunToday is true " +
      "but newRecordsProtectionUnknown is " +
      q.newRecordsProtectionUnknown +
      "; after the logger runs protection must be re-derived, " +
      "not carried as unknown");
  if (!c.loggerRunToday &&
      q.newRecordsProtectionUnknown !== q.newDraftsToday)
    errors.push("inconsistent counts: logger has not run, so " +
      "every new record's protection is unknown (" +
      q.newRecordsProtectionUnknown + " != newDraftsToday " +
      q.newDraftsToday + "); protection is never assumed");
  if (q.knownProtected + q.knownUnprotected +
        q.newRecordsProtectionUnknown +
        (q.newDraftsToday - q.newRecordsProtectionUnknown) -
        q.expiryArchivedToday - q.netReleasesToday !== q.pending)
    errors.push("inconsistent counts: known pool + new records " +
      "- archived/released != pending " + q.pending);
  if (q.expiryCandidatesKnownPool > q.knownUnprotected)
    errors.push("inconsistent counts: " +
      "expiryCandidatesKnownPool " + q.expiryCandidatesKnownPool +
      " > knownUnprotected " + q.knownUnprotected +
      " (protected records are never expiry candidates)");

  /* Cohort ledger. */
  if (c.intakeRecords !== c.included + c.excluded)
    errors.push("inconsistent counts: intakeRecords " +
      c.intakeRecords + " != included " + c.included +
      " + excluded " + c.excluded);
  if (c.pendingLoggerRecords > DAILY_CAP)
    errors.push("cohort.pendingLoggerRecords " +
      c.pendingLoggerRecords + " exceeds the <=" + DAILY_CAP +
      "/day cap");
  if (!c.loggerRunToday &&
      c.pendingLoggerRecords !== q.newDraftsToday)
    errors.push("inconsistent counts: pendingLoggerRecords " +
      c.pendingLoggerRecords + " != newDraftsToday " +
      q.newDraftsToday + " while the logger has not run " +
      "(today's drafts are exactly the pending-logging batch)");
  if (c.loggerRunToday && c.pendingLoggerRecords !== 0)
    errors.push("inconsistent counts: loggerRunToday is true " +
      "but pendingLoggerRecords is " + c.pendingLoggerRecords);

  /* Prediction ledger (separate; never summed with the above). */
  const partition = p.documented + p.flagged + p.refusedSeeds +
    p.sourceIneligible + p.ownerExcluded;
  if (partition !== p.total)
    errors.push("inconsistent counts: prediction partition " +
      partition + " != total " + p.total);
  if (p.eligible !== p.total - p.sourceIneligible - p.ownerExcluded)
    errors.push("inconsistent counts: eligible " + p.eligible +
      " != total - sourceIneligible - ownerExcluded");
  if (p.resolvedN > p.documented)
    errors.push("inconsistent counts: resolvedN " + p.resolvedN +
      " > documented " + p.documented);
  for (const [name, gate, target] of
      [["gate20", p.gate20, 20], ["gate50", p.gate50, 50]]) {
    if (gate.target !== target)
      errors.push("predictions." + name + ".target " +
        gate.target + " != " + target);
    if (gate.buffer !== gate.supply - gate.target)
      errors.push("inconsistent counts: " + name + " buffer " +
        gate.buffer + " != supply " + gate.supply +
        " - target " + gate.target);
    if (gate.supply > p.documented)
      errors.push("inconsistent counts: " + name + " supply " +
        gate.supply + " > documented " + p.documented +
        " (flagged/seed/source-ineligible records earn no gate N)");
    if (p.resolvedN < gate.target && gate.earliestDate < input.asOf)
      errors.push("inconsistent counts: " + name +
        " earliestDate " + gate.earliestDate + " precedes asOf " +
        input.asOf + " while the gate is unmet");
  }
  if (p.gate20.supply > p.gate50.supply)
    errors.push("inconsistent counts: gate20 supply " +
      p.gate20.supply + " > gate50 supply " + p.gate50.supply);
  if (p.gate20.earliestDate > p.gate50.earliestDate)
    errors.push("inconsistent counts: gate20 earliestDate " +
      "after gate50 earliestDate");

  if (lab.secured && (lab.labellerCount < 2 ||
      lab.adjudicatorCount < 1))
    errors.push("labellers.secured claimed with labellerCount " +
      lab.labellerCount + " / adjudicatorCount " +
      lab.adjudicatorCount + "; refused (adequate counts would " +
      "still prove nothing about independence)");

  /* Cohort bounds delegated to B50. While today's batch is
   * pending logging, the first intake day is today (asOf): the
   * logger batch is already drafted, so it consumes today's cap
   * rather than a future scan day. If the logger does not run
   * today, every bound slips day-for-day. */
  const nextIntakeDate = c.loggerRunToday
    ? addDays(input.asOf, 1) : input.asOf;
  const cohort = b50.assessCompletionTrigger({
    included: c.included, excluded: c.excluded,
    intakeRecords: c.intakeRecords, queueCount: q.pending,
    asOf: input.asOf, nextIntakeDate });
  cohort.errors.forEach(e => errors.push("B50: " + e));
  cohort.warnings.forEach(w => warnings.push(w));

  if (errors.length) {
    return Object.assign(base, { ok: false,
      gateB: "FAIL/BLOCKED", errors, warnings, blockers: [],
      interpretation: "Refused/inconsistent counts: fail " +
        "closed, never repaired; this packet authorizes " +
        "nothing." });
  }

  /* DS-08 arithmetic at the refreshed pending count. */
  const escalated = q.pending >= q.threshold;
  const overBy = escalated ? q.pending - q.threshold : 0;
  const netToClear = escalated ? q.pending - (q.threshold - 1) : 0;
  const unknown = q.newRecordsProtectionUnknown;
  /* Protected/unprotected totals are ranges while the new
   * records' protection is unknown -- never point values. */
  const protectedRange = [q.knownProtected,
    q.knownProtected + unknown];
  const unprotectedRange = [q.knownUnprotected,
    q.knownUnprotected + unknown];
  /* Releasing netToClear: at most unprotectedRange[1] can come
   * from unprotected records even in the best case, so at least
   * this many must come from the known protected pool; if every
   * new record proves protected, at least the upper figure must
   * come from the protected pool overall. */
  const minFromKnownProtected = Math.max(0,
    netToClear - unprotectedRange[1]);
  const minFromProtectedIfAllNewProtected = Math.max(0,
    netToClear - q.knownUnprotected);
  /* Expiry: known-pool candidates are counted; new-record
   * candidacy is unknown, so the most expiry could ever remove
   * is known candidates + every unknown record. Even that
   * ceiling is checked against netToClear -- expiry is never
   * assumed to clear DS-08. */
  const expiryCeiling = q.expiryCandidatesKnownPool + unknown;
  const expiryCanClear = escalated && expiryCeiling >= netToClear &&
    q.expiryCandidatesKnownPool >= netToClear;
  const growth = [1, 7, 30].map(days => {
    const pendingThen = q.pending + q.intakePerDayBound * days;
    return { days, pendingAtBound: pendingThen,
      netReductionToClearThen: Math.max(0,
        pendingThen - (q.threshold - 1)) };
  });
  const ownerOptions = [
    { id: "review-release", netReductionNeeded: netToClear,
      minFromKnownProtected,
      minFromProtectedIfAllNewProtected,
      detail: "review/release oldest-first, net >=" + netToClear +
        " to reach " + (q.threshold - 1) + " pending (gross " +
        "releases grow by intake while review runs); at least " +
        minFromKnownProtected + " must come from the known " +
        "protected pool even if every new record proves " +
        "unprotected, and at least " +
        minFromProtectedIfAllNewProtected + " from the " +
        "protected pool if every new record proves protected. " +
        "Releasing cohort-accounted records has cohort-" +
        "integrity consequences (intake records must not be " +
        "orphaned) and needs an explicit owner decision; the " +
        "human-publication gate still decides each record. " +
        "This packet selects no records and publishes nothing." },
    { id: "raise-threshold",
      minimumThresholdToDeescalate: q.pending + 1,
      detail: "raise the DS-08 threshold to at least " +
        (q.pending + 1) + " to de-escalate now (warn-only); " +
        "reduces the backlog by zero and re-escalates against " +
        "any fixed threshold while intake continues at <=" +
        q.intakePerDayBound + "/day (bound, not forecast)." },
    { id: "pause-intake", pendingStays: q.pending,
      netReductionStillNeeded: netToClear,
      detail: "pause scanner intake: pending stays " + q.pending +
        ", DS-08 stays escalated, net >=" + netToClear +
        " still required; cohort stalls at " + c.included + "/" +
        COHORT_TARGET + " included (" + c.excluded +
        " excluded) -- the " + COHORT_MINIMUM + "-minimum is " +
        "already met, the " + COHORT_TARGET + " target (" +
        (COHORT_TARGET - c.included) + " short) is put at risk " +
        "while paused, and today's pending-logging batch must " +
        "still be resolved either way." },
    { id: "do-nothing", growthAtBound: growth,
      detail: "do nothing: at the <=" + q.intakePerDayBound +
        "/day bound the queue reaches " + growth[0].pendingAtBound +
        " in 1 day and " + growth[1].pendingAtBound + " in 7 " +
        "days (bound arithmetic, not a forecast), DS-08 stays " +
        "escalated, and the net reduction eventually required " +
        "grows with it (" + growth[1].netReductionToClearThen +
        " in 7 days). Expiry does not offset growth: known-pool " +
        "expiry candidates are " + q.expiryCandidatesKnownPool +
        " and even expiring every protection-unknown record " +
        "removes at most " + expiryCeiling + " < " + netToClear +
        "." },
  ];

  /* Cohort path 51 -> 60 with today's pending-logging batch. */
  const remaining = Math.max(0, COHORT_TARGET - c.included);
  const maxIncludedToday = c.loggerRunToday ? c.included
    : Math.min(COHORT_TARGET,
        c.included + Math.min(c.pendingLoggerRecords, remaining));
  const todayBatchSensitivity = [];
  if (!c.loggerRunToday && remaining > 0) {
    for (let inc = 0; inc <= c.pendingLoggerRecords; inc++) {
      const remAfter = Math.max(0, remaining - inc);
      const futureDays = remAfter === 0 ? 0
        : ceilDiv(remAfter, DAILY_CAP);
      todayBatchSensitivity.push({
        includedFromTodayBatch: inc,
        notIncludedFromTodayBatch:
          c.pendingLoggerRecords - inc,
        remainingAfterToday: remAfter,
        minFutureScanDaysAtCap: futureDays,
        earliestBoundDate: addDays(input.asOf, futureDays),
      });
    }
  }

  const blockers = [];
  if (p.resolvedN < p.gate20.target)
    blockers.push({ id: "resolved-n-below-gate20",
      detail: "resolved N=" + p.resolvedN + " < 20; supply " +
        p.gate20.supply + ", buffer " + p.gate20.buffer +
        ", earliest bound " + p.gate20.earliestDate +
        " (bound, not a forecast)" });
  if (p.resolvedN < p.gate50.target)
    blockers.push({ id: "resolved-n-below-gate50",
      detail: "resolved N=" + p.resolvedN + " < 50; supply " +
        p.gate50.supply + ", buffer " + p.gate50.buffer +
        ", earliest bound " + p.gate50.earliestDate +
        " (bound, not a forecast)" });
  if (p.flagged > 0)
    blockers.push({ id: "flagged-records-earn-no-gate-n",
      detail: p.flagged + " flagged-undocumented records earn " +
        "no gate N until the sidecar decision is recorded " +
        "before each deadline" });
  if (p.refusedSeeds > 0)
    blockers.push({ id: "refused-seeds-earn-no-gate-n",
      detail: p.refusedSeeds + " refused-undecided seeds earn " +
        "no gate N until the owner seed decision" });
  if (c.included < COHORT_TARGET)
    blockers.push({ id: "cohort-below-target",
      detail: "cohort " + c.included + "/" + COHORT_TARGET +
        ", " + remaining + " to target; earliest bound " +
        (cohort.projections && cohort.projections.earliestBound
          ? cohort.projections.earliestBound.earliestDate : "n/a") +
        " at the daily cap with today's batch pending logging " +
        "(bound, not a forecast); " + COHORT_MINIMUM +
        "-minimum met (surplus " +
        Math.max(0, c.included - COHORT_MINIMUM) +
        "), so the minimum is not a blocker" });
  if (unknown > 0)
    blockers.push({ id: "new-records-protection-unknown",
      detail: unknown + " new record(s) protection UNKNOWN " +
        "until the cohort logger runs; protected total is the " +
        "range " + protectedRange[0] + "-" + protectedRange[1] +
        " of " + q.pending + ", never a point value, and no " +
        "release/expiry arithmetic may assume their status" });
  if (!lab.secured)
    blockers.push({ id: "labellers-unsecured",
      detail: "independent labellers unsecured (owner-" +
        "blocked); nobody is contacted by this tool" });
  if (escalated)
    blockers.push({ id: "queue-ds08-escalated",
      detail: "queue " + q.pending + " pending >= threshold " +
        q.threshold + "; net reduction " + netToClear +
        " to clear, at least " + minFromKnownProtected +
        " from the known protected pool; known-pool expiry " +
        "candidates " + q.expiryCandidatesKnownPool +
        " cannot clear it (expiry ceiling incl. every unknown " +
        "record is " + expiryCeiling + " < " + netToClear +
        "); cohort sealing changes the queue by 0" });

  return Object.assign(base, {
    ok: true,
    /* Counts alone never PASS: blockers => FAIL/BLOCKED, and
     * even a blocker-free count set earns only
     * COUNTS-CONSISTENT-ONLY. */
    gateB: blockers.length ? "FAIL/BLOCKED"
      : "COUNTS-CONSISTENT-ONLY",
    errors, warnings, blockers,
    asOf: input.asOf,
    queue: {
      previousPending: q.previousPending,
      newDraftsToday: q.newDraftsToday,
      expiryArchivedToday: q.expiryArchivedToday,
      netReleasesToday: q.netReleasesToday,
      pending: q.pending, threshold: q.threshold,
      escalated, overThresholdBy: overBy,
      netReductionToClear: netToClear,
      clearTargetPending: q.threshold - 1,
      knownProtected: q.knownProtected,
      knownUnprotected: q.knownUnprotected,
      newRecordsProtectionUnknown: unknown,
      protectionOfNewRecords: unknown > 0
        ? "UNKNOWN until the cohort logger runs; never assumed"
        : "derived (logger has run)",
      protectedRange, unprotectedRange,
      minFromKnownProtected,
      minFromProtectedIfAllNewProtected,
      expiryCandidatesKnownPool: q.expiryCandidatesKnownPool,
      expiryCandidatesNewRecords: unknown > 0 ? null : 0,
      expiryCeilingIncludingUnknown: expiryCeiling,
      expiryCanClearDs08: expiryCanClear,
      intakePerDayBound: q.intakePerDayBound,
      feedsOk: q.feedsOk, feedsTotal: q.feedsTotal,
      growthAtBound: growth, ownerOptions,
      queueChangeFromCohortSealing: 0,
    },
    cohort: {
      included: c.included, excluded: c.excluded,
      intakeRecords: c.intakeRecords, target: COHORT_TARGET,
      minimum: COHORT_MINIMUM, maxIncluded: COHORT_MAX,
      minimumDeadline: MINIMUM_DEADLINE,
      minimumMet: c.included >= COHORT_MINIMUM,
      minimumSurplus: Math.max(0, c.included - COHORT_MINIMUM),
      toTarget: remaining,
      pendingLoggerRecords: c.pendingLoggerRecords,
      loggerRunToday: c.loggerRunToday,
      maxIncludedIfLoggerRunsToday: maxIncludedToday,
      canReachTargetToday: maxIncludedToday >= COHORT_TARGET,
      phase: cohort.phase, state: cohort.state,
      projections: cohort.projections,
      todayBatchSensitivity,
      deadline: cohort.deadline,
      extension: cohort.extension, sealing: cohort.sealing,
      roles: cohort.roles,
      sealingTriggerUnchanged: "stop intake at exactly " +
        COHORT_TARGET + " included, mid-batch if necessary; " +
        "blind extension check hashed before any arm output " +
        "(label class < " + b50.LABEL_CLASS_FLOOR +
        " OR subject share > " +
        (b50.SUBJECT_SHARE_CAP * 100) + "%, strict); extension " +
        "only with a hash-bound owner authorization record, " +
        "maxIncluded in (" + COHORT_TARGET + ", " + COHORT_MAX +
        "]; a met trigger authorizes nothing by itself and " +
        "this tool never self-authorizes",
    },
    predictions: {
      total: p.total, documented: p.documented,
      flagged: p.flagged, refusedSeeds: p.refusedSeeds,
      sourceIneligible: p.sourceIneligible,
      ownerExcluded: p.ownerExcluded, eligible: p.eligible,
      resolvedN: p.resolvedN, gate20: p.gate20, gate50: p.gate50,
    },
    labellers: { secured: lab.secured,
      labellerCount: lab.labellerCount,
      adjudicatorCount: lab.adjudicatorCount },
    interpretation: "Counts-consistent refresh only: DS-08 and " +
      "cohort bounds are cap arithmetic, not forecasts; counts " +
      "prove no claim quality, label correctness, resolution " +
      "quality, labeller independence, learning or gate met. " +
      "Resolved N and the frozen " + RATING_FROZEN +
      " rating are untouched; nothing is released, expired, " +
      "labelled, resolved or published by this packet.",
  });
}

module.exports = { VERSION, RATING_FROZEN, CANONICAL_COUNTS,
  DS08_THRESHOLD, DAILY_CAP, COHORT_TARGET, COHORT_MINIMUM,
  COHORT_MAX, MINIMUM_DEADLINE, assessQueue66Readiness };

/* CLI (offline, reads only the named counts file, writes
 * nothing; no write mode):
 *   node tools/queue66-cohort-readiness.js canonical
 *   node tools/queue66-cohort-readiness.js check <counts.json>
 * Exit 0 = counts consistent (the Gate B verdict in the output
 * may still be FAIL/BLOCKED -- exit 0 is never a gate pass);
 * 1 = refused/inconsistent; 2 = usage/parse. */
if (require.main === module) {
  const fs = require("node:fs");
  const args = process.argv.slice(2);
  let parsed = null;
  if (args.length === 1 && args[0] === "canonical") {
    parsed = CANONICAL_COUNTS;
  } else if (args.length === 2 && args[0] === "check") {
    try {
      parsed = JSON.parse(fs.readFileSync(args[1], "utf8"));
    } catch (e) {
      console.error("cannot read/parse " + args[1] + ": " +
        e.message);
      process.exit(2);
    }
  } else {
    console.error("usage: node " +
      "tools/queue66-cohort-readiness.js canonical | " +
      "check <counts.json>");
    process.exit(2);
  }
  const out = assessQueue66Readiness(parsed);
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  process.exit(out.ok ? 0 : 1);
}
