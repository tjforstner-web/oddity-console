"use strict";
/* ApexVoidX B51: unified Gate B counts-only cross-check.
 *
 * Pure, deterministic, offline, COUNTS ONLY. This module opens no
 * real cohort, queue, claim, label or ledger content, resolves
 * nothing, labels nothing, contacts nobody, publishes/deploys
 * nothing and changes no scoring. It takes the three published
 * counts-only accountings -- B49 resolution partition, B50 cohort
 * completion, A88 DS-08 queue packet -- as supplied counts/dates
 * and cross-checks every figure they share, so the three cannot
 * drift apart silently in a Gate B report:
 *
 *   B49: 74 = 64 documented + 5 flagged + 4 refused seeds
 *        + 1 source-ineligible (+ 0 owner-excluded), eligible 73,
 *        resolved N=0, gate20 buffer 8 / earliest 2027-03-13,
 *        gate50 buffer 14 / earliest 2027-06-03.
 *   B50: cohort 51 included / 3 excluded (54 intake), target 60,
 *        48-minimum met, earliest bound 2026-12-29.
 *   A88: queue 60 pending, 57 protected / 3 unprotected,
 *        expiry candidates 0.
 *
 * Reuse, not re-derivation, where a tool exists: cohort arithmetic
 * is delegated to B50's assessCompletionTrigger and the supplied
 * B50 figures must match its output exactly; gate targets are
 * B49's exported constants; the DS-08 threshold and cohort
 * target/minimum must agree across B50 and A88 constants. The B49
 * partition/gate-supply and A88 protection figures arrive as
 * counts (their tools need record-level input this milestone must
 * not open), so here they are checked for internal arithmetic
 * consistency and cross-ledger agreement only -- counts alone
 * cannot re-derive them, and this tool never claims they do.
 *
 * Content discipline is enforced, not requested: input is a strict
 * allowlist of counts, dates and two booleans, checked field by
 * field at every nesting level. Any other field -- claim, label,
 * proposition, text, passage, grade, source, id, hash, anything --
 * is refused whole, and its value is never echoed. Arrays are
 * refused everywhere (no per-record lists). Inconsistent counts
 * fail closed, never silently repaired or clamped.
 *
 * Earliest dates are BOUNDS, not forecasts: nothing here estimates
 * a rate, assigns a probability, or says when anything will
 * happen. The rating is never computed or awarded here (frozen
 * 3.8/5); resolved N is read as a supplied count, never moved.
 * A counts-consistent input is still not a gate pass: the verdict
 * is FAIL/BLOCKED while any named blocker stands, and even with
 * no blocker the strongest verdict is COUNTS-CONSISTENT-ONLY,
 * because counts cannot prove label correctness, resolution
 * quality or labeller independence. Same-model work is not
 * independent verification. */

const b49 = require("./resolution-operations-calendar.js");
const b50 = require("./cohort-completion-trigger.js");
const a88 = require("./ds08-owner-packet.js");

const VERSION = "gate-b-crosscheck-v1-2026-12-28";
const RATING_FROZEN = "3.8/5";

/* Canonical counts exactly as published in the B49/B50/A88 docs.
 * Counts and dates only -- no content was opened to build this. */
const CANONICAL_COUNTS = Object.freeze({
  asOf: "2026-12-28",
  b49: Object.freeze({
    total: 74, documented: 64, flagged: 5, refusedSeeds: 4,
    sourceIneligible: 1, ownerExcluded: 0, eligible: 73,
    resolvedN: 0,
    gate20: Object.freeze({ target: 20, supply: 28, buffer: 8,
      earliestDate: "2027-03-13" }),
    gate50: Object.freeze({ target: 50, supply: 64, buffer: 14,
      earliestDate: "2027-06-03" }),
  }),
  b50: Object.freeze({
    included: 51, excluded: 3, intakeRecords: 54, target: 60,
    minimum: 48, toTarget: 9, minimumMet: true,
    earliestBoundDate: "2026-12-29", queueCount: 60,
    asOf: "2026-12-27",
  }),
  a88: Object.freeze({
    pending: 60, protected: 57, unprotected: 3,
    expiryCandidates: 0, threshold: 50,
    cohortIncluded: 51, cohortExcluded: 3,
    cohortDerivedProtected: 54, exemptDerivedProtected: 6,
    bothDerivedProtected: 3,
  }),
  labellers: Object.freeze({
    secured: false, labellerCount: 0, adjudicatorCount: 0,
  }),
});

const ALLOWLIST = {
  "": ["asOf", "b49", "b50", "a88", "labellers"],
  b49: ["total", "documented", "flagged", "refusedSeeds",
    "sourceIneligible", "ownerExcluded", "eligible", "resolvedN",
    "gate20", "gate50"],
  "b49.gate20": ["target", "supply", "buffer", "earliestDate"],
  "b49.gate50": ["target", "supply", "buffer", "earliestDate"],
  b50: ["included", "excluded", "intakeRecords", "target",
    "minimum", "toTarget", "minimumMet", "earliestBoundDate",
    "queueCount", "asOf"],
  a88: ["pending", "protected", "unprotected", "expiryCandidates",
    "threshold", "cohortIncluded", "cohortExcluded",
    "cohortDerivedProtected", "exemptDerivedProtected",
    "bothDerivedProtected"],
  labellers: ["secured", "labellerCount", "adjudicatorCount"],
};
const REQUIRED = {
  "": ["asOf", "b49", "b50", "a88", "labellers"],
  b49: ["total", "documented", "flagged", "refusedSeeds",
    "sourceIneligible", "eligible", "resolvedN", "gate20", "gate50"],
  "b49.gate20": ["target", "supply", "buffer", "earliestDate"],
  "b49.gate50": ["target", "supply", "buffer", "earliestDate"],
  b50: ["included", "excluded", "intakeRecords", "target",
    "minimum", "toTarget", "minimumMet", "earliestBoundDate",
    "queueCount", "asOf"],
  a88: ["pending", "protected", "unprotected", "expiryCandidates",
    "threshold"],
  labellers: ["secured", "labellerCount", "adjudicatorCount"],
};
const COUNT_FIELDS = {
  b49: ["total", "documented", "flagged", "refusedSeeds",
    "sourceIneligible", "ownerExcluded", "eligible", "resolvedN"],
  "b49.gate20": ["target", "supply", "buffer"],
  "b49.gate50": ["target", "supply", "buffer"],
  b50: ["included", "excluded", "intakeRecords", "target",
    "minimum", "toTarget", "queueCount"],
  a88: ["pending", "protected", "unprotected", "expiryCandidates",
    "threshold", "cohortIncluded", "cohortExcluded",
    "cohortDerivedProtected", "exemptDerivedProtected",
    "bothDerivedProtected"],
  labellers: ["labellerCount", "adjudicatorCount"],
};

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function validDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return false;
  }
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) &&
    d.toISOString().slice(0, 10) === s;
}

function checkShape(input, errors) {
  if (!isPlainObject(input)) {
    errors.push("input must be a counts-only object");
    return;
  }
  const walk = (obj, path) => {
    if (!isPlainObject(obj)) {
      errors.push((path || "input") +
        " must be an object of counts/dates (arrays and " +
        "per-record lists are refused)");
      return;
    }
    for (const key of Object.keys(obj)) {
      if (ALLOWLIST[path].indexOf(key) < 0) {
        /* Name the refused field, never echo its value: a content,
         * label or claim field is refused whole. */
        errors.push("refused field " + (path ? path + "." : "") +
          key + ": counts-only allowlist (content/label/claim " +
          "fields are refused, value not echoed)");
      }
    }
    for (const key of REQUIRED[path]) {
      if (!(key in obj)) {
        errors.push("missing required count " +
          (path ? path + "." : "") + key);
      }
    }
    for (const key of COUNT_FIELDS[path] || []) {
      if (key in obj &&
          (!Number.isInteger(obj[key]) || obj[key] < 0)) {
        errors.push((path ? path + "." : "") + key +
          " must be a non-negative integer count");
      }
    }
  };
  walk(input, "");
  for (const section of ["b49", "b50", "a88", "labellers"]) {
    if (section in input) walk(input[section], section);
  }
  if (isPlainObject(input.b49)) {
    for (const gate of ["gate20", "gate50"]) {
      if (gate in input.b49) {
        walk(input.b49[gate], "b49." + gate);
      }
    }
  }
  if ("asOf" in input && !validDate(input.asOf)) {
    errors.push("asOf must be a valid YYYY-MM-DD date");
  }
  if (isPlainObject(input.b50)) {
    if ("asOf" in input.b50 && !validDate(input.b50.asOf)) {
      errors.push("b50.asOf must be a valid YYYY-MM-DD date");
    }
    if ("minimumMet" in input.b50 &&
        typeof input.b50.minimumMet !== "boolean") {
      errors.push("b50.minimumMet must be a boolean");
    }
    if ("earliestBoundDate" in input.b50 &&
        input.b50.earliestBoundDate !== null &&
        !validDate(input.b50.earliestBoundDate)) {
      errors.push("b50.earliestBoundDate must be a valid " +
        "YYYY-MM-DD date or null");
    }
  }
  if (isPlainObject(input.b49)) {
    for (const gate of ["gate20", "gate50"]) {
      const g = input.b49[gate];
      if (isPlainObject(g) && "earliestDate" in g &&
          !validDate(g.earliestDate)) {
        errors.push("b49." + gate +
          ".earliestDate must be a valid YYYY-MM-DD date");
      }
    }
  }
  if (isPlainObject(input.labellers) &&
      "secured" in input.labellers &&
      typeof input.labellers.secured !== "boolean") {
    errors.push("labellers.secured must be a boolean");
  }
}

function crossCheckGateB(input) {
  const errors = [];
  checkShape(input, errors);
  const base = {
    version: VERSION, ok: false, gateB: "FAIL/BLOCKED",
    ratingFrozen: RATING_FROZEN, errors, blockers: [],
    boundsNotForecasts: true,
    note: "counts-only cross-check; earliest dates are bounds, " +
      "not forecasts; a consistent count set is not a gate pass, " +
      "not accuracy, not learning and not native intelligence",
  };
  if (errors.length) return base;

  const p = input.b49, c = input.b50, q = input.a88,
    lab = input.labellers;
  const ownerExcluded = p.ownerExcluded === undefined
    ? 0 : p.ownerExcluded;
  const eq = (label, supplied, derived) => {
    if (supplied !== derived) {
      errors.push(label + " inconsistent: supplied " + supplied +
        ", cross-checked " + derived + " (fail closed, " +
        "never repaired)");
    }
  };

  /* --- B49 partition and gate supply (internal arithmetic) --- */
  eq("b49.total (documented+flagged+refusedSeeds+" +
    "sourceIneligible+ownerExcluded)", p.total,
    p.documented + p.flagged + p.refusedSeeds +
      p.sourceIneligible + ownerExcluded);
  eq("b49.eligible (total-sourceIneligible-ownerExcluded)",
    p.eligible, p.total - p.sourceIneligible - ownerExcluded);
  eq("b49.eligible (documented+flagged+refusedSeeds)",
    p.eligible, p.documented + p.flagged + p.refusedSeeds);
  if (p.resolvedN > p.documented) {
    errors.push("b49.resolvedN " + p.resolvedN +
      " exceeds documented supply " + p.documented +
      ": only documented binary acceptances count");
  }
  eq("b49.gate20.target (B49 constant)", p.gate20.target,
    b49.GATE20_TARGET);
  eq("b49.gate50.target (B49 constant)", p.gate50.target,
    b49.GATE50_TARGET);
  for (const [name, g] of [["gate20", p.gate20],
      ["gate50", p.gate50]]) {
    eq("b49." + name + ".buffer (supply-target)", g.buffer,
      g.supply - g.target);
    if (g.supply > p.documented) {
      errors.push("b49." + name + ".supply " + g.supply +
        " exceeds documented " + p.documented +
        ": flagged/seed/source-ineligible records earn no gate N");
    }
    if (g.earliestDate <= input.asOf && p.resolvedN < g.target) {
      errors.push("b49." + name + ".earliestDate " +
        g.earliestDate + " is not after asOf " + input.asOf +
        " while resolvedN " + p.resolvedN + " < target " +
        g.target + ": a bound in the past with the gate unmet " +
        "is inconsistent, not a forecast to revise");
    }
  }
  if (p.gate20.supply > p.gate50.supply) {
    errors.push("b49.gate20.supply exceeds b49.gate50.supply: " +
      "the earlier gate window cannot hold more supply");
  }
  if (p.gate20.earliestDate >= p.gate50.earliestDate) {
    errors.push("b49 gate earliest bounds out of order: gate20 " +
      p.gate20.earliestDate + " must precede gate50 " +
      p.gate50.earliestDate);
  }

  /* --- B50 cohort, delegated to B50's own arithmetic --- */
  eq("b50.target (B50/A88 constants agree)", c.target, b50.TARGET);
  eq("b50.target (A88 constant)", c.target, a88.COHORT_TARGET);
  eq("b50.minimum (B50 constant)", c.minimum, b50.MINIMUM);
  eq("b50.minimum (A88 constant)", c.minimum, a88.COHORT_MINIMUM);
  eq("b50.intakeRecords (included+excluded)", c.intakeRecords,
    c.included + c.excluded);
  const cohort = b50.assessCompletionTrigger({
    included: c.included, excluded: c.excluded,
    intakeRecords: c.intakeRecords, queueCount: c.queueCount,
    asOf: c.asOf,
  });
  if (!cohort.ok) {
    for (const e of cohort.errors) {
      errors.push("B50 reuse refused the cohort counts: " + e);
    }
  } else {
    eq("b50.toTarget (B50 tool)", c.toTarget,
      cohort.counts.toTarget);
    eq("b50.minimumMet (B50 tool)", c.minimumMet,
      cohort.counts.minimumMet);
    const bound = cohort.projections &&
      cohort.projections.earliestBound
      ? cohort.projections.earliestBound.earliestDate : null;
    eq("b50.earliestBoundDate (B50 tool bound, not a forecast)",
      c.earliestBoundDate, bound);
  }

  /* --- A88 queue (internal arithmetic + cross-ledger) --- */
  eq("a88.threshold (A88/B50 constants agree)", q.threshold,
    a88.DS08_THRESHOLD);
  eq("a88.threshold (B50 constant)", q.threshold,
    b50.DS08_THRESHOLD);
  eq("a88.pending (protected+unprotected)", q.pending,
    q.protected + q.unprotected);
  if (q.expiryCandidates > q.unprotected) {
    errors.push("a88.expiryCandidates " + q.expiryCandidates +
      " exceeds unprotected " + q.unprotected +
      ": protected records are not expiry candidates");
  }
  eq("queue pending shared by B50 and A88 (b50.queueCount vs " +
    "a88.pending)", c.queueCount, q.pending);
  if (q.cohortIncluded !== undefined) {
    eq("a88.cohortIncluded vs b50.included", q.cohortIncluded,
      c.included);
  }
  if (q.cohortExcluded !== undefined) {
    eq("a88.cohortExcluded vs b50.excluded", q.cohortExcluded,
      c.excluded);
  }
  const derived = ["cohortDerivedProtected",
    "exemptDerivedProtected", "bothDerivedProtected"];
  if (derived.some(k => q[k] !== undefined)) {
    if (!derived.every(k => q[k] !== undefined)) {
      errors.push("a88 protection derivation supplied in part: " +
        "cohortDerivedProtected, exemptDerivedProtected and " +
        "bothDerivedProtected must arrive together or not at all");
    } else {
      eq("a88.protected (cohortDerived+exemptDerived-both)",
        q.protected, q.cohortDerivedProtected +
          q.exemptDerivedProtected - q.bothDerivedProtected);
      eq("a88.cohortDerivedProtected vs b50.intakeRecords",
        q.cohortDerivedProtected, c.intakeRecords);
      if (q.bothDerivedProtected >
          Math.min(q.cohortDerivedProtected,
            q.exemptDerivedProtected)) {
        errors.push("a88.bothDerivedProtected exceeds one of " +
          "its parent counts");
      }
    }
  }

  /* --- Labellers: counts can refute, never prove, independence --- */
  if (lab.secured &&
      (lab.labellerCount < 2 || lab.adjudicatorCount < 1)) {
    errors.push("labellers.secured claimed with labellerCount " +
      lab.labellerCount + " / adjudicatorCount " +
      lab.adjudicatorCount + ": two independent labellers and a " +
      "distinct adjudicator are the minimum shape (counts alone " +
      "still cannot prove independence)");
  }

  if (errors.length) return base;

  /* --- Verdict: named blockers, bounds not forecasts --- */
  const blockers = [];
  if (p.resolvedN < p.gate20.target) {
    blockers.push({ id: "resolved-n-below-gate20",
      detail: "resolved N=" + p.resolvedN + " < " +
        p.gate20.target + "; supply " + p.gate20.supply +
        ", buffer " + p.gate20.buffer + ", earliest bound " +
        p.gate20.earliestDate + " (bound, not a forecast)" });
  }
  if (p.resolvedN < p.gate50.target) {
    blockers.push({ id: "resolved-n-below-gate50",
      detail: "resolved N=" + p.resolvedN + " < " +
        p.gate50.target + "; supply " + p.gate50.supply +
        ", buffer " + p.gate50.buffer + ", earliest bound " +
        p.gate50.earliestDate + " (bound, not a forecast)" });
  }
  if (p.flagged > 0) {
    blockers.push({ id: "flagged-records-earn-no-gate-n",
      detail: p.flagged + " flagged-undocumented records earn " +
        "no gate N until the B37 sidecar decision is recorded " +
        "before each deadline" });
  }
  if (p.refusedSeeds > 0) {
    blockers.push({ id: "refused-seeds-earn-no-gate-n",
      detail: p.refusedSeeds + " refused-undecided seeds earn " +
        "no gate N until the B33/B34 owner decision" });
  }
  if (c.included < c.target) {
    blockers.push({ id: "cohort-below-target",
      detail: "cohort " + c.included + "/" + c.target + ", " +
        c.toTarget + " to target; earliest bound " +
        c.earliestBoundDate + " at the daily cap (bound, not " +
        "a forecast); " + c.minimum + "-minimum " +
        (c.minimumMet ? "met (surplus " +
          (c.included - c.minimum) + ")" : "NOT met") });
  }
  if (!lab.secured) {
    blockers.push({ id: "labellers-unsecured",
      detail: "independent labellers unsecured (owner-blocked): " +
        "labellerCount " + lab.labellerCount +
        ", adjudicatorCount " + lab.adjudicatorCount +
        "; nobody is contacted by this tool" });
  }
  const escalated = q.pending >= q.threshold;
  const netReduction = escalated
    ? q.pending - q.threshold + 1 : 0;
  if (escalated) {
    blockers.push({ id: "queue-ds08-escalated",
      detail: "queue " + q.pending + " pending >= DS-08 " +
        "threshold " + q.threshold + "; net reduction " +
        netReduction + " to clear, at least " +
        Math.max(0, netReduction - q.unprotected) +
        " from the protected pool (" + q.protected +
        " protected / " + q.unprotected + " unprotected); " +
        "expiry candidates " + q.expiryCandidates +
        " cannot clear it; cohort sealing changes the queue " +
        "by 0" });
  }

  return Object.assign({}, base, {
    ok: true, errors: [],
    gateB: blockers.length ? "FAIL/BLOCKED"
      : "COUNTS-CONSISTENT-ONLY",
    blockers,
    crossChecked: {
      asOf: input.asOf,
      b49: { total: p.total, documented: p.documented,
        flagged: p.flagged, refusedSeeds: p.refusedSeeds,
        sourceIneligible: p.sourceIneligible,
        ownerExcluded, eligible: p.eligible,
        resolvedN: p.resolvedN,
        gate20: Object.assign({}, p.gate20,
          { boundNotForecast: true }),
        gate50: Object.assign({}, p.gate50,
          { boundNotForecast: true }) },
      b50: { included: c.included, excluded: c.excluded,
        intakeRecords: c.intakeRecords, target: c.target,
        minimum: c.minimum, minimumMet: c.minimumMet,
        minimumSurplus: c.included - c.minimum,
        toTarget: c.toTarget,
        earliestBoundDate: c.earliestBoundDate,
        boundNotForecast: true,
        phase: cohort.phase, state: cohort.state },
      a88: { pending: q.pending, protected: q.protected,
        unprotected: q.unprotected,
        expiryCandidates: q.expiryCandidates,
        threshold: q.threshold, escalated,
        netReductionToClear: netReduction,
        minimumFromProtected:
          Math.max(0, netReduction - q.unprotected) },
      labellers: { secured: lab.secured,
        labellerCount: lab.labellerCount,
        adjudicatorCount: lab.adjudicatorCount },
      separateLedgers:
        "B49 total, B50 intake and A88 pending are separate " +
        "ledgers and are never summed into one another",
    },
  });
}

module.exports = { VERSION, RATING_FROZEN, CANONICAL_COUNTS,
  crossCheckGateB };

/* CLI (offline, reads only the named counts file, writes nothing):
 *   node tools/gate-b-crosscheck.js canonical
 *   node tools/gate-b-crosscheck.js check <counts.json>
 * Exit 0 = counts cross-check consistent (the Gate B verdict in
 * the output may still be FAIL/BLOCKED -- exit 0 is never a gate
 * pass); 1 = refused/inconsistent; 2 = usage/parse. */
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
    console.error("usage: node tools/gate-b-crosscheck.js " +
      "canonical | check <counts.json>");
    process.exit(2);
  }
  const out = crossCheckGateB(parsed);
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  process.exit(out.ok ? 0 : 1);
}
