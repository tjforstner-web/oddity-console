"use strict";
/* ApexVoidX B50: cohort completion + sealing trigger readiness.
 *
 * Pure, deterministic, offline, COUNTS ONLY. This module never reads
 * claim content, never sees a label attached to a case, contacts
 * nobody, intakes nothing, seals nothing for real, runs no arm,
 * scores nothing, publishes/deploys nothing, and changes no
 * scoring. It answers one question from counts alone: given the
 * current included/excluded counts, what are the BOUNDS (never
 * forecasts) on reaching the stop-at-60 point, and what must
 * happen, in what order, by whom, for sealing to be triggered
 * legitimately once 60 is reached?
 *
 * What B50 adds over B29 (sealing readiness state machine) and B43
 * (synthetic sealing dry run): the intake-projection layer. Daily
 * intake scenarios at the <=6 records/scan-day cap, exclusion
 * sensitivity (0..n additional exclusions), earliest bound dates,
 * conditional latest bound dates under stated included-per-day
 * floors, the honest unbounded unconditional latest, and the
 * 2027-02-15 minimum-deadline arithmetic. Trigger evaluation,
 * hash-bound owner authorization, sealing order and role
 * separation are delegated to B29's own arithmetic
 * (tools/cohort-sealing-readiness.js) so the two tools can never
 * disagree about the pre-registered bars: stop at 60
 * unconditionally, blind extension check only at exactly 60
 * (label class < 8 OR subject share > 60%, strict), extension
 * only with an owner authorization record bound to the hashed
 * check, hard cap 84, labels sealed -> kappa -> adjudication ->
 * only then arm outputs, intake != labeller != scorer != tuner.
 *
 * Bounds, not forecasts: the cap arithmetic says 60 CANNOT be
 * reached before the earliest bound date; it says nothing about
 * when it WILL be reached. No inclusion rate is estimated, no
 * probability is assigned, and the unconditional latest bound is
 * explicitly unbounded (skipped scan days or all-excluded days
 * can delay completion indefinitely). Conditional latest bounds
 * are labelled with the floor they assume.
 *
 * Content discipline is enforced, not requested: input is an
 * allowlist of counts, dates, role ids, timestamps and hash
 * strings, checked field by field at every nesting level. Any
 * other field (claim text, proposition, per-case labels, label
 * fields, passages, grades, arm outputs) is refused whole.
 * Inconsistent counts fail closed, never silently repaired.
 * Same-model work is not independent verification. The rating is
 * never computed or awarded here; resolved N is untouched. */

const b29 = require("./cohort-sealing-readiness.js");

const VERSION = "cohort-completion-trigger-v1-2026-12-28";
const TARGET = b29.TARGET;              /* stop at 60, unconditional */
const MINIMUM = b29.MINIMUM;            /* 48 */
const MAX_N = b29.MAX_N;                /* hard cap 84 */
const LABEL_CLASS_FLOOR = b29.LABEL_CLASS_FLOOR;   /* trigger < 8 */
const SUBJECT_SHARE_CAP = b29.SUBJECT_SHARE_CAP;   /* trigger > 60% */
const DAILY_RECORD_CAP = 6;  /* <=6 intake records per scan day */
const MINIMUM_DEADLINE = "2027-02-15";  /* 48-minimum deadline (B2) */
const DS08_THRESHOLD = 50;   /* queue escalates at >=50 pending */
const SENSITIVITY_MAX_EXCLUSIONS = 21;  /* table covers 0..21 */

const INPUT_ALLOWLIST = [
  "included", "excluded", "intakeRecords", "queueCount",
  "asOf", "nextIntakeDate", "scenarios",
  "roles", "extensionCheck", "extensionAuthorization", "sealing",
];
const SCENARIO_ALLOWLIST = ["name", "recordsPerDay",
  "exclusionsPerDay"];
const CONTENT_WARNING =
  "Counts only: claim content, per-case labels, label fields, " +
  "passages, grades and arm outputs are refused as input and " +
  "must never be shown to intake or anyone tuning the system " +
  "before labels are sealed.";

/* Explicit trigger state machine. Guards are counts / trigger
 * verdict / hash-bound authorization / sealing order only; no
 * transition is taken by this tool — it reports which state the
 * supplied counts are in and what guard opens the next one. */
const TRANSITIONS = [
  { from: "INTAKE_TO_60", to: "STOPPED_AT_60_CHECK_PENDING",
    guard: "included reaches exactly " + TARGET +
      "; intake stops that moment, mid-batch if necessary, " +
      "unconditionally (no pre-collected extension cases)" },
  { from: "STOPPED_AT_60_CHECK_PENDING",
    to: "STOPPED_AT_60_NO_EXTENSION_SEALING",
    guard: "evaluator-held blind check hashed before any arm " +
      "output; trigger NOT met (every label class >= " +
      LABEL_CLASS_FLOOR + " and every subject share <= " +
      (SUBJECT_SHARE_CAP * 100) + "%)" },
  { from: "STOPPED_AT_60_CHECK_PENDING",
    to: "AWAITING_OWNER_AUTHORIZATION",
    guard: "blind check hashed before any arm output; trigger " +
      "met (any label class < " + LABEL_CLASS_FLOOR +
      " OR any subject share > " + (SUBJECT_SHARE_CAP * 100) +
      "%, strict); intake stays stopped — a met trigger " +
      "authorizes nothing by itself" },
  { from: "AWAITING_OWNER_AUTHORIZATION",
    to: "EXTENSION_INTAKE_AUTHORIZED",
    guard: "owner authorization record naming the owner " +
      "authorizer, timestamped at/after the hashed check, " +
      "binding extensionCheckHash exactly, maxIncluded in (" +
      TARGET + ", " + MAX_N + "]; never self-authorized by " +
      "this tool, its operator, intake, scorer or tuner" },
  { from: "AWAITING_OWNER_AUTHORIZATION",
    to: "STOPPED_AT_60_NO_EXTENSION_SEALING",
    guard: "owner declines extension in writing; cohort seals " +
      "at " + TARGET + " (declining is always permitted; " +
      "extending without the record never is)" },
  { from: "EXTENSION_INTAKE_AUTHORIZED",
    to: "EXTENSION_COMPLETE_SEALING",
    guard: "consecutive intake reaches the authorized " +
      "maxIncluded (hard cap " + MAX_N + ") and stops again; " +
      "no second extension check" },
  { from: "STOPPED_AT_60_NO_EXTENSION_SEALING",
    to: "SEALED_READY_FOR_ARMS",
    guard: "case list frozen/hashed, labels sealed, kappa " +
      "recorded pre-adjudication, adjudication sealed — in " +
      "that order, all strictly before any arm output is seen" },
  { from: "EXTENSION_COMPLETE_SEALING", to: "SEALED_READY_FOR_ARMS",
    guard: "same sealing order: labels -> kappa -> " +
      "adjudication -> arms" },
  { from: "*", to: "BLOCKED",
    guard: "any refusal: content/label field, inconsistent " +
      "counts, over-intake past " + TARGET + " unauthorized, " +
      "non-blind check, unbound/wrong-authorizer authorization, " +
      "sealing inversion, or role collision; blocked is never " +
      "repaired by editing counts after the fact" },
];
const SEALING_ORDER = ["intakeStoppedAt", "caseListFrozenAt",
  "extensionCheckHashedAt", "labelsSealedAt", "kappaRecordedAt",
  "adjudicationSealedAt", "armOutputsSeenAt"];

function isCount(v) { return Number.isInteger(v) && v >= 0; }
function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function rejectUnknown(obj, allow, where, errors) {
  Object.keys(obj).forEach(k => {
    if (allow.indexOf(k) < 0)
      errors.push("refused field " + where + "." + k +
        ": counts-only packet accepts only " + allow.join(", ") +
        " (claim content / per-case labels / label fields / " +
        "arm outputs never enter)");
  });
}
/* Strict YYYY-MM-DD real calendar dates only: bound arithmetic is
 * day arithmetic, and a timestamp or an impossible date
 * (2026-02-30) must fail closed rather than roll over. All date
 * math is UTC; dates are scan-day labels, not instants. */
function parseDate(s) {
  if (typeof s !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 ||
      back.getUTCDate() !== d) return null;
  return t;
}
function fmtDate(t) { return new Date(t).toISOString().slice(0, 10); }
const DAY_MS = 86400000;
function addDays(dateStr, n) {
  return fmtDate(parseDate(dateStr) + n * DAY_MS);
}
function daysBetween(a, b) {
  return Math.round((parseDate(b) - parseDate(a)) / DAY_MS);
}
function ceilDiv(a, b) { return Math.ceil(a / b); }

/* Earliest bound: at most DAILY_RECORD_CAP records per scan day,
 * so `remaining` more included plus `additionalExclusions`
 * excluded records need at least ceil((remaining+e)/cap) scan
 * days. Assumes consecutive scan days starting nextIntakeDate;
 * a skipped day slips the bound day-for-day. This is a floor on
 * the date, not a forecast of it. */
function earliestBound(remaining, additionalExclusions,
    nextIntakeDate, recordsPerDay) {
  const recordsNeeded = remaining + additionalExclusions;
  const intakeDays = ceilDiv(recordsNeeded, recordsPerDay);
  return {
    additionalExclusions,
    recordsNeeded,
    recordsPerDay,
    intakeDaysMinimum: intakeDays,
    earliestDate: addDays(nextIntakeDate, intakeDays - 1),
  };
}

/* Exclusion sensitivity 0..n at the full cap: how the earliest
 * bound slips as exclusions accumulate before 60 is reached. */
function exclusionSensitivity(remaining, nextIntakeDate) {
  const rows = [];
  for (let e = 0; e <= SENSITIVITY_MAX_EXCLUSIONS; e++)
    rows.push(earliestBound(remaining, e, nextIntakeDate,
      DAILY_RECORD_CAP));
  return rows;
}

/* Per-day scenarios: a full-cap day with x exclusions yields
 * cap-x included. x = cap yields zero included per day forever:
 * completion is then unbounded, stated as such, never as a date. */
function perDayExclusionScenarios(remaining, nextIntakeDate) {
  const rows = [];
  for (let x = 0; x <= DAILY_RECORD_CAP; x++) {
    const includedPerDay = DAILY_RECORD_CAP - x;
    if (includedPerDay === 0) {
      rows.push({ exclusionsPerFullCapDay: x, includedPerDay: 0,
        intakeDays: null, boundDate: null,
        note: "unbounded: zero included per day never reaches " +
          TARGET });
    } else {
      const days = ceilDiv(remaining, includedPerDay);
      rows.push({ exclusionsPerFullCapDay: x, includedPerDay,
        intakeDays: days,
        boundDate: addDays(nextIntakeDate, days - 1),
        note: "conditional bound IF every scan day is a full " +
          "cap day with exactly " + x + " exclusion(s) and " +
          "scan days are consecutive; not a forecast" });
    }
  }
  return rows;
}

/* Conditional latest bounds under included-per-day floors. The
 * unconditional latest is unbounded; each floor row is the
 * latest date ONLY under its stated floor on consecutive days. */
function conditionalLatestBounds(remaining, nextIntakeDate) {
  const rows = [];
  for (let f = 1; f <= DAILY_RECORD_CAP; f++) {
    const days = ceilDiv(remaining, f);
    rows.push({ includedPerDayFloor: f, intakeDaysMaximum: days,
      latestDateUnderFloor: addDays(nextIntakeDate, days - 1),
      assumption: "at least " + f + " included on every " +
        "consecutive calendar day from " + nextIntakeDate });
  }
  return rows;
}

function validateScenarios(scenarios, remaining, nextIntakeDate,
    errors) {
  if (scenarios === undefined) return null;
  if (!Array.isArray(scenarios)) {
    errors.push("scenarios must be an array of counts-only " +
      "scenario objects");
    return null;
  }
  const seen = new Set();
  const rows = [];
  scenarios.forEach((s, i) => {
    const where = "scenarios[" + i + "]";
    if (!plainObject(s)) {
      errors.push(where + " must be an object");
      return;
    }
    rejectUnknown(s, SCENARIO_ALLOWLIST, where, errors);
    if (typeof s.name !== "string" || !/^[A-Za-z0-9_-]{1,40}$/
        .test(s.name)) {
      errors.push(where + ".name must be a short scenario code");
      return;
    }
    if (seen.has(s.name)) {
      errors.push("duplicate scenario name \"" + s.name + "\"");
      return;
    }
    seen.add(s.name);
    if (!Number.isInteger(s.recordsPerDay) ||
        s.recordsPerDay < 1 || s.recordsPerDay > DAILY_RECORD_CAP) {
      errors.push(where + ".recordsPerDay must be an integer in " +
        "[1, " + DAILY_RECORD_CAP + "]: the scan-day cap is " +
        DAILY_RECORD_CAP + " records and a scenario never " +
        "exceeds it");
      return;
    }
    const excl = s.exclusionsPerDay === undefined
      ? 0 : s.exclusionsPerDay;
    if (!Number.isInteger(excl) || excl < 0 ||
        excl > s.recordsPerDay) {
      errors.push(where + ".exclusionsPerDay must be an integer " +
        "in [0, recordsPerDay]");
      return;
    }
    const includedPerDay = s.recordsPerDay - excl;
    if (remaining === 0) {
      rows.push({ name: s.name, recordsPerDay: s.recordsPerDay,
        exclusionsPerDay: excl, includedPerDay,
        intakeDays: 0, boundDate: null,
        note: "already at/above " + TARGET + "; intake stopped" });
    } else if (includedPerDay === 0) {
      rows.push({ name: s.name, recordsPerDay: s.recordsPerDay,
        exclusionsPerDay: excl, includedPerDay: 0,
        intakeDays: null, boundDate: null,
        note: "unbounded: zero included per day never reaches " +
          TARGET });
    } else {
      const days = ceilDiv(remaining, includedPerDay);
      rows.push({ name: s.name, recordsPerDay: s.recordsPerDay,
        exclusionsPerDay: excl, includedPerDay,
        intakeDays: days,
        boundDate: addDays(nextIntakeDate, days - 1),
        note: "conditional bound on consecutive scan days; " +
          "not a forecast" });
    }
  });
  return rows;
}

function phaseFor(b29State) {
  switch (b29State) {
    case "INTAKE_OPEN_BELOW_MINIMUM":
    case "INTAKE_OPEN_MINIMUM_MET": return "INTAKE_TO_60";
    case "STOPPED_AT_60_EXTENSION_CHECK_PENDING":
      return "STOPPED_AT_60_CHECK_PENDING";
    case "STOPPED_AT_60_EXTENSION_TRIGGERED_AWAITING_AUTHORIZATION":
      return "AWAITING_OWNER_AUTHORIZATION";
    case "STOPPED_AT_60_NO_EXTENSION_SEALING":
      return "STOPPED_AT_60_NO_EXTENSION_SEALING";
    case "EXTENSION_AUTHORIZED_INTAKE":
      return "EXTENSION_INTAKE_AUTHORIZED";
    case "EXTENSION_COMPLETE_SEALING":
      return "EXTENSION_COMPLETE_SEALING";
    case "SEALED_READY_FOR_ARMS": return "SEALED_READY_FOR_ARMS";
    default: return "BLOCKED";
  }
}

/* Assess completion-trigger readiness from counts only.
 * Deterministic; input never mutated. */
function assessCompletionTrigger(input) {
  const errors = [], warnings = [];
  if (!plainObject(input)) {
    return { version: VERSION, ok: false, phase: "BLOCKED",
      state: "BLOCKED",
      errors: ["input must be a counts-only object"], warnings,
      transitions: TRANSITIONS, contentWarning: CONTENT_WARNING,
      interpretation: "Refused input proves nothing and " +
        "authorizes nothing." };
  }
  rejectUnknown(input, INPUT_ALLOWLIST, "input", errors);
  const included = input.included, excluded = input.excluded;
  if (!isCount(included))
    errors.push("included must be a non-negative integer count");
  if (!isCount(excluded))
    errors.push("excluded must be a non-negative integer count");
  if (input.intakeRecords !== undefined) {
    if (!isCount(input.intakeRecords))
      errors.push("intakeRecords must be a non-negative integer count");
    else if (isCount(included) && isCount(excluded) &&
        input.intakeRecords !== included + excluded)
      errors.push("inconsistent counts: intakeRecords " +
        input.intakeRecords + " != included " + included +
        " + excluded " + excluded + "; every intake record is " +
        "exactly one of included/excluded — fail closed, never " +
        "repaired by editing counts");
  }
  if (input.queueCount !== undefined && !isCount(input.queueCount))
    errors.push("queueCount must be a non-negative integer count");
  if (input.asOf === undefined || parseDate(input.asOf) === null)
    errors.push("asOf is required as a real YYYY-MM-DD date " +
      "(the date the counts were taken); bound arithmetic " +
      "without a counts date is meaningless");
  let nextIntakeDate = null;
  if (input.nextIntakeDate !== undefined) {
    if (parseDate(input.nextIntakeDate) === null)
      errors.push("nextIntakeDate must be a real YYYY-MM-DD date");
    else nextIntakeDate = input.nextIntakeDate;
  } else if (parseDate(input.asOf) !== null) {
    nextIntakeDate = addDays(input.asOf, 1);
  }
  if (nextIntakeDate && parseDate(input.asOf) !== null &&
      daysBetween(input.asOf, nextIntakeDate) < 0)
    errors.push("nextIntakeDate " + nextIntakeDate +
      " precedes asOf " + input.asOf + ": the next intake day " +
      "cannot already be inside the counts");

  /* Delegate trigger / authorization / sealing / roles / stop
   * rule to B29 so the bars have exactly one implementation. */
  const b29Input = { included, excluded, queueCount: input.queueCount,
    roles: input.roles, extensionCheck: input.extensionCheck,
    extensionAuthorization: input.extensionAuthorization,
    sealing: input.sealing, asOf: input.asOf };
  const base = b29.assessCohort(b29Input);
  base.errors.forEach(e => {
    /* B29 validates included/excluded/queue/asOf too; avoid
     * double-reporting the same refusal. */
    if (!errors.some(x => x.split(":")[0] === e.split(":")[0] &&
        /must be/.test(e))) errors.push(e);
  });
  base.warnings.forEach(w => warnings.push(w));

  const remaining = isCount(included)
    ? Math.max(0, TARGET - included) : null;
  const minimumMet = isCount(included) && included >= MINIMUM;

  /* Deadline arithmetic (48-minimum by 2027-02-15). */
  let deadline = null;
  if (parseDate(input.asOf) !== null && isCount(included)) {
    const daysAsOfToDeadline = daysBetween(input.asOf,
      MINIMUM_DEADLINE);
    if (!minimumMet && daysAsOfToDeadline < 0)
      errors.push("minimum deadline missed: included " + included +
        " < " + MINIMUM + " as of " + input.asOf + ", after the " +
        MINIMUM_DEADLINE + " deadline; the cohort route as " +
        "pre-registered is blocked pending owner/protocol review");
    if (minimumMet && daysAsOfToDeadline < 0)
      warnings.push("counts are dated after the " +
        MINIMUM_DEADLINE + " deadline: minimum is met now, but " +
        "counts alone cannot prove it was met BY the deadline");
    const intakeDaysToDeadline = nextIntakeDate
      ? daysBetween(nextIntakeDate, MINIMUM_DEADLINE) + 1 : null;
    deadline = {
      minimumDeadline: MINIMUM_DEADLINE,
      minimum: MINIMUM,
      minimumMet,
      minimumSurplus: Math.max(0, included - MINIMUM),
      toMinimum: Math.max(0, MINIMUM - included),
      daysAsOfToDeadline,
      minimumMetByDeadlineVerifiable: minimumMet &&
        daysAsOfToDeadline >= 0,
      intakeDaysNextIntakeToDeadlineInclusive:
        intakeDaysToDeadline !== null && intakeDaysToDeadline > 0
          ? intakeDaysToDeadline : 0,
      /* Target-by-deadline arithmetic is slack measurement only:
       * the pre-registered deadline binds the 48-minimum, not 60. */
      targetByDeadline: remaining === 0 ? {
        remaining: 0, note: "already at/above " + TARGET,
      } : {
        remaining,
        requiredIncludedPerIntakeDay:
          intakeDaysToDeadline > 0
            ? Number((remaining / intakeDaysToDeadline)
                .toFixed(4)) : null,
        maxAdditionalExclusionsAtFullCap:
          intakeDaysToDeadline > 0
            ? intakeDaysToDeadline * DAILY_RECORD_CAP - remaining
            : null,
        latestNextIntakeStartAtFullCapNoExclusions:
          addDays(MINIMUM_DEADLINE,
            -(ceilDiv(remaining, DAILY_RECORD_CAP) - 1)),
        note: "slack arithmetic only: the " + MINIMUM_DEADLINE +
          " deadline binds the " + MINIMUM + "-minimum, not " +
          "the " + TARGET + " target; reaching " + TARGET +
          " after it breaks no deadline stated here, and " +
          "reaching it before it passes no gate by itself",
      },
    };
  }

  /* Intake projections (only while intake to 60 is still open). */
  let projections = null;
  const scenarioRows = (remaining !== null && nextIntakeDate)
    ? validateScenarios(input.scenarios, remaining,
        nextIntakeDate, errors)
    : null;
  if (input.scenarios !== undefined && scenarioRows === null &&
      !errors.some(e => /scenarios/.test(e)))
    errors.push("scenarios cannot be evaluated without valid " +
      "counts and dates");
  if (remaining !== null && remaining > 0 && nextIntakeDate) {
    const earliest = earliestBound(remaining, 0, nextIntakeDate,
      DAILY_RECORD_CAP);
    projections = {
      remainingToTarget: remaining,
      dailyRecordCap: DAILY_RECORD_CAP,
      nextIntakeDate,
      earliestBound: Object.assign({}, earliest, {
        assumption: "full cap of " + DAILY_RECORD_CAP +
          " records on consecutive scan days from " +
          nextIntakeDate + ", zero additional exclusions; " +
          TARGET + " cannot be reached before this date — " +
          "a bound, not a forecast",
        firstDayIncludedRange: [
          Math.max(0, remaining - DAILY_RECORD_CAP *
            (earliest.intakeDaysMinimum - 1)),
          Math.min(DAILY_RECORD_CAP, remaining)],
        note: "to finish in " + earliest.intakeDaysMinimum +
          " scan day(s), day one must include between the " +
          "range bounds above; fewer on day one pushes the " +
          "earliest bound out day-for-day",
      }),
      exclusionSensitivity: exclusionSensitivity(remaining,
        nextIntakeDate),
      perDayExclusionScenarios: perDayExclusionScenarios(
        remaining, nextIntakeDate),
      conditionalLatestBounds: conditionalLatestBounds(remaining,
        nextIntakeDate),
      unconditionalLatestBound: {
        date: null, bounded: false,
        reason: "unbounded: skipped scan days, zero-included " +
          "days or all-excluded days can delay reaching " +
          TARGET + " indefinitely; the cap bounds only the " +
          "earliest date. Any finite 'latest' date without a " +
          "stated included-per-day floor would be a forecast " +
          "dressed as arithmetic",
      },
      customScenarios: scenarioRows,
    };
  } else if (remaining === 0) {
    projections = {
      remainingToTarget: 0, dailyRecordCap: DAILY_RECORD_CAP,
      nextIntakeDate,
      earliestBound: null,
      note: "included already at/above " + TARGET +
        "; intake is stopped and projections no longer apply — " +
        "the blind check / authorization / sealing guards govern",
      customScenarios: scenarioRows,
    };
  }

  /* DS-08 queue interaction: sealing changes the queue by zero. */
  let queue = null;
  if (isCount(input.queueCount)) {
    const q = input.queueCount;
    const escalated = q >= DS08_THRESHOLD;
    queue = {
      queueCount: q, ds08Threshold: DS08_THRESHOLD, escalated,
      overThresholdBy: escalated ? q - DS08_THRESHOLD : 0,
      netReductionToClear: escalated ? q - (DS08_THRESHOLD - 1) : 0,
      queueChangeFromCohortSealing: 0,
      queueAfterSealingIfNothingElseChanges: q,
      note: "the draft queue is a separate ledger from cohort " +
        "intake: stop-at-" + TARGET + ", the blind check and " +
        "sealing release, archive and expire nothing, so " +
        "sealing does not clear DS-08" +
        (escalated
          ? " (still " + q + " pending, " + (q - DS08_THRESHOLD) +
            " over threshold; clearing needs a net reduction " +
            "of " + (q - (DS08_THRESHOLD - 1)) +
            " via owner review/release or policy change — " +
            "expiry cannot clear it where expiry candidates " +
            "are 0, and nothing auto-publishes)"
          : "") +
        "; if scans keep drafting after cohort intake stops, " +
        "the queue can keep growing unless scan/queue policy " +
        "changes (owner decision)",
    };
  } else if (input.queueCount === undefined) {
    warnings.push("queueCount not supplied: DS-08 interaction " +
      "unverified; sealing must never be assumed to clear the queue");
  }

  const phase = errors.length ? "BLOCKED" : phaseFor(base.state);
  return {
    version: VERSION,
    ok: errors.length === 0,
    phase,
    state: errors.length ? "BLOCKED" : base.state,
    counts: {
      included: isCount(included) ? included : null,
      excluded: isCount(excluded) ? excluded : null,
      intakeRecords: isCount(included) && isCount(excluded)
        ? included + excluded : null,
      queueCount: isCount(input.queueCount)
        ? input.queueCount : null,
      target: TARGET, minimum: MINIMUM, maxN: MAX_N,
      toMinimum: isCount(included)
        ? Math.max(0, MINIMUM - included) : null,
      toTarget: remaining,
      minimumMet,
      stopIntakeNow: base.counts.stopIntakeNow,
      asOf: parseDate(input.asOf) !== null ? input.asOf : null,
      nextIntakeDate,
    },
    projections,
    deadline,
    queue,
    extension: base.extension ? Object.assign({}, base.extension, {
      triggerRule: "at exactly " + TARGET + " included, " +
        "evaluator-held aggregate counts hashed before any " +
        "arm output: extend only if any label class count < " +
        LABEL_CLASS_FLOOR + " OR any subject share > " +
        (SUBJECT_SHARE_CAP * 100) + "% (strict; exactly " +
        LABEL_CLASS_FLOOR + " and exactly " +
        (SUBJECT_SHARE_CAP * 100) + "% do not trigger)",
      authorizationRequirements: [
        "trigger met on the hashed blind check",
        "owner authorization record naming roles.ownerAuthorizer",
        "authorizedAt at/after the check hashedAt",
        "extensionCheckHash binds the hashed check exactly",
        "maxIncluded in (" + TARGET + ", " + MAX_N + "]",
        "never self-authorized: not by this tool, its " +
          "operator, intake, scorer or tuner",
      ],
      selfAuthorized: false,
    }) : {
      evaluated: false, triggered: null, authorized: false,
      selfAuthorized: false,
      triggerRule: "blind check runs once, at exactly " + TARGET +
        " included, evaluator-held, hashed before any arm " +
        "output: any label class < " + LABEL_CLASS_FLOOR +
        " OR any subject share > " + (SUBJECT_SHARE_CAP * 100) +
        "% (strict) triggers; trigger alone authorizes nothing",
      note: "not yet evaluable below " + TARGET +
        " included; aggregate label/subject counts stay " +
        "evaluator-held and only the verdict is reported outward",
    },
    sealing: {
      requiredOrder: SEALING_ORDER,
      orderSummary: "labels sealed -> kappa recorded " +
        "pre-adjudication -> adjudication sealed -> only then " +
        "arm outputs seen (case list frozen and blind check " +
        "hashed before labels)",
      observedOrder: base.sealingOrder,
      labelsBeforeArms: "strictly before, no exceptions; arm " +
        "outputs seen with unsealed labels burns the cohort " +
        "for arm comparison",
    },
    roles: {
      separated: base.rolesSeparated,
      rule: "intake != labeller != scorer != tuner (pairwise); " +
        "labeller1 != labeller2; adjudicator distinct from " +
        "both labellers; evaluator distinct from intake/" +
        "scorer/tuner; owner authorizer never intake/scorer/" +
        "tuner authorizing their own run",
      labellersSecured: "unverified by counts: unnamed roles " +
        "stay owner-blocked; agents/AI/same-model reviewers " +
        "are not labellers and nobody is contacted by this tool",
    },
    transitions: TRANSITIONS,
    checklist: base.checklist,
    errors, warnings,
    contentWarning: CONTENT_WARNING,
    interpretation: phase === "BLOCKED"
      ? "Blocked: every refusal above must be resolved in " +
        "writing; no intake past the stop rule, no sealing, " +
        "no arms, no scoring, and this packet authorizes nothing."
      : "Trigger-readiness bounds only: earliest/conditional-" +
        "latest dates are cap arithmetic, not forecasts; " +
        "counts prove no label correct, no arm superior and " +
        "no gate met; resolved N=0 and the frozen 3.8/5 " +
        "rating are untouched by this packet.",
  };
}

module.exports = {
  VERSION, TARGET, MINIMUM, MAX_N, LABEL_CLASS_FLOOR,
  SUBJECT_SHARE_CAP, DAILY_RECORD_CAP, MINIMUM_DEADLINE,
  DS08_THRESHOLD, TRANSITIONS, SEALING_ORDER, CONTENT_WARNING,
  earliestBound, exclusionSensitivity, perDayExclusionScenarios,
  conditionalLatestBounds, assessCompletionTrigger,
};

/* CLI (offline, reads only the named file, prints JSON):
 *   node tools/cohort-completion-trigger.js assess <input.json>
 * Exit 0 only when not BLOCKED; 1 when blocked; 2 usage/parse.
 * Input is counts only — a file carrying claim content or label
 * fields is refused field by field. */
if (require.main === module) {
  const fs = require("node:fs");
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== "assess") {
    console.error("usage: node tools/cohort-completion-trigger.js " +
      "assess <input.json>");
    process.exit(2);
  }
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(args[1], "utf8")); }
  catch (e) {
    console.error("cannot read/parse " + args[1] + ": " + e.message);
    process.exit(2);
  }
  const out = assessCompletionTrigger(parsed);
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  process.exit(out.ok ? 0 : 1);
}
