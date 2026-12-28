"use strict";
/* ApexVoidX B49: unified Jan-Jun 2027 resolution operations
 * calendar/readiness, consolidating B44 (January), B47
 * (February-March) and B48 (April-June) without duplicating or
 * drifting their accounting.
 *
 * Pure, deterministic, offline. Resolves nothing, executes no
 * check early, fetches no outcome, publishes/deploys/pushes
 * nothing and changes no scoring (rating 3.8/5 frozen, resolved
 * N=0 until real executed checks exist). Readiness/supply
 * arithmetic is not accuracy, not a gate pass, not learning and
 * not native intelligence.
 *
 * Consolidation by reuse, not re-derivation: this tool runs
 * B44's buildJanuaryReadiness, B47's buildFebMarReadiness and
 * B48's buildAprJunReadiness over the identical supplied set
 * and options, then cross-checks every figure the three share
 * (supplied total/partition, January/February/March/April/May/
 * June monthly partitions, gate20 supply/buffer/earliest-20th,
 * gate50 supply/buffer/earliest-50th, B37 first clock, seed
 * clocks) and refuses the whole calendar on any disagreement.
 * The unified month table, cumulative Option A row, operator
 * workload clusters and decision-clock list are assembled only
 * from those three outputs, so no fourth accounting exists to
 * drift. Check validation likewise runs all three validators
 * (each is the B27 validator plus gate-N overlay over every due
 * locked record supplied) and refuses on any disagreement in
 * gate N, completeness or refusal counts.
 *
 * Content discipline: output carries counts, dates, categories
 * and 12-char SHA-256 id hashes only. Proposition,
 * resolution-test, source-of-truth and evidence text and raw
 * ids are never echoed. Real ledger files stay workspace-only,
 * read-only, and are never committed. Same-model work is not
 * independent verification. */
const pkt = require("./resolution-check-packet.js");
const jan = require("./january-resolution-readiness.js");
const fm = require("./feb-mar-resolution-readiness.js");
const aj = require("./apr-jun-resolution-readiness.js");

const VERSION = "resolution-operations-calendar-v1-2026-12-28";
const CATEGORIES = jan.CATEGORIES;
const SOURCE_OF_TRUTH_BY_CATEGORY = jan.SOURCE_OF_TRUTH_BY_CATEGORY;
const COMPLETENESS_RULES = jan.COMPLETENESS_RULES;
const SCENARIOS = fm.SCENARIOS;
const GATE20_TARGET = fm.GATE20_TARGET;
const GATE50_TARGET = aj.GATE50_TARGET;
const MONTHS = ["2027-01", "2027-02", "2027-03", "2027-04",
  "2027-05", "2027-06"];
const MONTH_ENDS = ["2027-01-31", "2027-02-28", "2027-03-31",
  "2027-04-30", "2027-05-31", "2027-06-30"];

function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function idHash(id) { return jan.idHash(id); }
function sumCategories(by) {
  return CATEGORIES.reduce((s, c) => s + (by[c] || 0), 0);
}
function samePartition(a, b) {
  return CATEGORIES.every(c => (a[c] || 0) === (b[c] || 0));
}
const byDeadline = (a, b) =>
  (a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1
    : a.idHash < b.idHash ? -1 : 1);

/* Unified Jan-Jun 2027 operations calendar. Nothing is resolved
 * and no check is executed by building this. Fail-closed: any
 * refusal from B44/B47/B48 (missing explicit asOf, missing or
 * stale flagged set, duplicate ids, indeterminate
 * classification, backdated snapshot, resolved-without-validated-
 * check claim) refuses the calendar, as does any disagreement
 * between the three accountings or with an optional pinned
 * expected partition. */
function buildOperationsCalendar(records, opts) {
  opts = opts || {};
  const errors = [];
  const b44 = jan.buildJanuaryReadiness(records, opts);
  const b47 = fm.buildFebMarReadiness(records, opts);
  const b48 = aj.buildAprJunReadiness(records, opts);
  for (const [name, out] of [["B44", b44], ["B47", b47],
      ["B48", b48]])
    if (!out.ok)
      errors.push(name + " refused the supplied set: " +
        out.errors.join("; "));

  /* Monthly partitions, each taken from its owning milestone:
   * January from B44, February/March from B47, April/May/June
   * from B48. B48 also carries the supplied partition and the
   * six-scenario cumulative table; B47 the gate20 scenarios. */
  const monthBy = [
    b44.counts.januaryByCategory,
    b47.counts.februaryByCategory,
    b47.counts.marchByCategory,
    b48.counts.aprilByCategory,
    b48.counts.mayByCategory,
    b48.counts.juneByCategory,
  ];
  const suppliedBy = b48.counts.suppliedByCategory;
  const supplied = b48.counts.supplied;

  if (b44.counts.supplied !== supplied ||
      b47.counts.supplied !== supplied)
    errors.push("supplied total disagrees across B44/B47/B48; refused");
  if (!samePartition(b47.counts.suppliedByCategory, suppliedBy))
    errors.push("supplied partition disagrees between B47 and B48; refused");
  /* January cross-check: B44 January gate-countable must equal
   * the January documented count inside the unified table, and
   * B47/B48 cumulative January Option A supply must equal it. */
  const optionA48 = b48.gate50.scenarios[0];
  const optionA47 = b47.gate20.scenarios[0];
  if (b44.counts.januaryGateCountableToday !==
      monthBy[0]["documented-scorable"])
    errors.push("January gate-countable disagrees with January " +
      "documented partition; refused");
  if (optionA47.cumulativeDeadlineDueBy["2027-01-31"] !==
        monthBy[0]["documented-scorable"] ||
      optionA48.cumulativeDeadlineDueBy["2027-01-31"] !==
        monthBy[0]["documented-scorable"])
    errors.push("cumulative January Option A supply disagrees " +
      "across B44/B47/B48; refused");
  /* Gate20/gate50 cross-checks between B47 and B48 scenarios. */
  for (const s48 of b48.gate50.scenarios) {
    const s47 = b47.gate20.scenarios.find(s => s.id === s48.id);
    if (!s47) {
      errors.push("scenario " + s48.id + " missing from B47; refused");
      continue;
    }
    if (s47.supplyBy20270317 !== s48.supplyBy20270317 ||
        s47.voidBufferBy20270317 !== s48.voidBufferBy20270317 ||
        s47.earliest20thDeadline !== s48.earliest20thDeadline ||
        s47.gateCountableTotal !== s48.gateCountableTotal ||
        s47.supplyTotal !== s48.supplyTotal)
      errors.push("scenario " + s48.id + ": gate20 figures " +
        "disagree between B47 and B48; refused");
  }
  if (!b48.gate20CrossCheck.reconciledWithB47 && b48.ok)
    errors.push("B48 gate20 cross-check not reconciled with B47; refused");
  /* Decision-clock cross-checks. */
  if (b44.b37.firstDecisionDeadline !== jan.B37_FIRST_DECISION_DEADLINE ||
      b47.b37.firstDecisionDeadline !== jan.B37_FIRST_DECISION_DEADLINE ||
      b48.b37.firstDecisionDeadline !== jan.B37_FIRST_DECISION_DEADLINE)
    errors.push("B37 first decision deadline disagrees across " +
      "B44/B47/B48; refused");
  if (b44.b37.firstFlaggedDeadline !== b47.b37.firstFlaggedDeadline ||
      b44.b37.firstFlaggedDeadline !== b48.b37.firstFlaggedDeadline)
    errors.push("first flagged deadline disagrees across " +
      "B44/B47/B48; refused");
  /* Optional pinned partition (the real Jan-Jun accounting):
   * a supplied set that does not match the pin is refused,
   * never restated as the pinned calendar. */
  if (opts.expectedPartition !== undefined) {
    if (!plainObject(opts.expectedPartition))
      errors.push("expectedPartition must be an object when supplied");
    else if (!samePartition(opts.expectedPartition, suppliedBy) ||
        sumCategories(opts.expectedPartition) !== supplied)
      errors.push("supplied partition does not match pinned " +
        "expectedPartition; refused");
  }

  /* Unified month table + cumulative Option A (documented-only)
   * row, assembled from the owning milestones' partitions and
   * cross-checked against B48's cumulative scenario table. */
  const months = MONTHS.map((month, i) => ({
    month,
    due: sumCategories(monthBy[i]),
    byCategory: monthBy[i],
    documentedDeadlineDue: monthBy[i]["documented-scorable"],
    gateCountableToday: monthBy[i]["documented-scorable"],
    flaggedExcludedFromGateN: monthBy[i]["flagged-undocumented-050"],
    seedsExcludedFromGateN: monthBy[i]["refused-undecided-seed"],
    sourceIneligibleNeverCountable: monthBy[i]["source-ineligible"],
  }));
  const janJunBy = {};
  for (const c of CATEGORIES)
    janJunBy[c] = monthBy.reduce((s, by) => s + by[c], 0);
  const janJunDue = months.reduce((s, m) => s + m.due, 0);
  if (janJunDue !== sumCategories(janJunBy))
    errors.push("Jan-Jun due total does not reconcile with " +
      "Jan-Jun partition; refused");
  /* Records due outside Jan-Jun 2027 (e.g. the 2028 seed) are
   * accounted separately, never folded into the calendar. */
  const outsideBy = {};
  for (const c of CATEGORIES)
    outsideBy[c] = suppliedBy[c] - janJunBy[c];
  if (CATEGORIES.some(c => outsideBy[c] < 0))
    errors.push("Jan-Jun partition exceeds supplied partition; refused");
  const cumulativeOptionA = [];
  let running = 0;
  months.forEach((m, i) => {
    running += m.documentedDeadlineDue;
    cumulativeOptionA.push(running);
    if (optionA48.cumulativeDeadlineDueBy[MONTH_ENDS[i]] !== running)
      errors.push("cumulative Option A supply at " + MONTH_ENDS[i] +
        " disagrees with the unified month table; refused");
  });
  if (running !== optionA48.supplyJanJun)
    errors.push("Jan-Jun Option A supply disagrees with B48; refused");

  /* Unified due list: B44 January + B47 Feb/Mar + B48 Apr-Jun
   * public entries (already counts/dates/categories/idHash
   * only), deadline order. Duplicate idHashes across the three
   * lists would mean double-counting; refused. */
  const dueList = b44.januaryDue.concat(b47.febMarDue, b48.aprJunDue)
    .sort(byDeadline);
  if (dueList.length !== janJunDue)
    errors.push("unified due list length does not reconcile " +
      "with Jan-Jun due total; refused");
  if (new Set(dueList.map(e => e.idHash)).size !== dueList.length)
    errors.push("unified due list contains duplicate idHashes; refused");
  for (const m of months) {
    const inMonth = dueList.filter(
      e => e.deadlineDate.slice(0, 7) === m.month).length;
    if (inMonth !== m.due)
      errors.push("due list count for " + m.month +
        " disagrees with month table; refused");
  }

  /* Operator workload: deadline-date clusters per month from
   * the three by-date maps, cross-checked against the due
   * list. Workload counts every record whose check falls due
   * that month (flagged/seed/source-ineligible checks still
   * execute and are accounted), not only gate-countable ones. */
  const byDateMaps = [b44.januaryDueByDate, b47.februaryDueByDate,
    b47.marchDueByDate, b48.aprilDueByDate, b48.mayDueByDate,
    b48.juneDueByDate];
  const workload = months.map((m, i) => {
    const byDate = byDateMaps[i];
    const total = Object.values(byDate).reduce((s, n) => s + n, 0);
    if (total !== m.due)
      errors.push("workload by-date total for " + m.month +
        " disagrees with month table; refused");
    const clusters = Object.entries(byDate)
      .filter(([, n]) => n >= 2)
      .map(([date, n]) => ({ date, checksDue: n }))
      .sort((a, b) => a.date < b.date ? -1 : 1);
    const busiest = Object.entries(byDate)
      .reduce((best, [date, n]) =>
        n > best.checksDue ? { date, checksDue: n } : best,
        { date: null, checksDue: 0 });
    return { month: m.month, checksDue: m.due,
      gateCountableChecksDue: m.gateCountableToday,
      accountedOnlyChecksDue: m.due - m.gateCountableToday,
      distinctDeadlineDates: Object.keys(byDate).length,
      clusters, busiestDate: busiest, byDate };
  });

  /* Decision clocks, consolidated: every B37 flagged clock and
   * every seed clock with its checkAt, plus the source-
   * ineligible record, which has no decision clock because it
   * never counts in any scenario. */
  const flaggedClocks = b48.b37.flaggedDeadlines;
  const seedClocks = b48.seedDecision.seedDeadlines;
  if (flaggedClocks.length !== suppliedBy["flagged-undocumented-050"])
    errors.push("flagged clock count disagrees with partition; refused");
  if (seedClocks.length !== suppliedBy["refused-undecided-seed"])
    errors.push("seed clock count disagrees with partition; refused");
  const ineligible = dueList.filter(
    e => e.category === "source-ineligible");
  if (ineligible.length !== janJunBy["source-ineligible"])
    errors.push("source-ineligible due list disagrees with " +
      "Jan-Jun partition; refused");

  /* Deadline vs checkAt: locked documented/flagged checks
   * execute only at/after the locked deadline (B27 early
   * refusal); seed checks execute at their scheduled checkAt,
   * after the seed deadline; the source-ineligible check
   * executes at its checkAt and is reported but never counts
   * (B31/B44). A check date never moves a deadline and nothing
   * executes early. */
  const checkSchedule = dueList.map(e => ({
    idHash: e.idHash, category: e.category,
    deadline: e.deadline, checkAt: e.checkAt || null,
    earliestExecution: e.category === "documented-scorable" ||
        e.category === "flagged-undocumented-050"
      ? "at/after deadline " + e.deadline
      : e.checkAt
        ? "at checkAt " + e.checkAt
        : "at/after deadline " + e.deadline,
    gateCountableToday: e.gateCountableToday,
  }));

  const eligible = suppliedBy["documented-scorable"] +
    suppliedBy["flagged-undocumented-050"] +
    suppliedBy["refused-undecided-seed"];
  if (eligible !== b48.counts.eligible)
    errors.push("eligible total disagrees with B48; refused");

  return {
    version: VERSION,
    ok: errors.length === 0,
    errors,
    asOf: b48.asOf,
    counts: {
      supplied,
      suppliedByCategory: suppliedBy,
      eligible,
      janJunDue,
      janJunByCategory: janJunBy,
      outsideJanJunByCategory: outsideBy,
      outsideJanJunDue: supplied - janJunDue,
      janJunGateCountableToday: janJunBy["documented-scorable"],
      monthlyDocumentedDeadlineDue:
        months.map(m => m.documentedDeadlineDue),
      cumulativeOptionA,
      dueAtAsOf: b44.counts.dueAtAsOf === null ? null
        : dueList.filter(e => e.status === "due-unresolved").length,
      resolvedN: 0,
    },
    months,
    dueList,
    workload,
    gates: {
      optionA: {
        label: optionA48.label,
        monthlyDocumentedDeadlineDue:
          months.map(m => m.documentedDeadlineDue),
        cumulativeByMonthEnd: cumulativeOptionA,
        gate20: {
          target: GATE20_TARGET,
          windowEndDeadlineDate: "2027-03-17",
          supplyBy20270317: optionA48.supplyBy20270317,
          voidBuffer: optionA48.voidBufferBy20270317,
          earliest20thDeadline: optionA48.earliest20thDeadline,
        },
        gate50: {
          target: GATE50_TARGET,
          window: "deadline in Jan-Jun 2027 (cumulative by 2027-06-30)",
          supplyJanJun: optionA48.supplyJanJun,
          voidBuffer: optionA48.voidBufferJanJun,
          earliest50thDeadline: optionA48.earliest50thDeadline,
          gate50CrossingMonth: optionA48.gate50CrossingMonth,
        },
        resolvedN: 0,
      },
      scenarios: b48.gate50.scenarios,
      voidBufferRule: "signed buffer = cumulative deadline-due " +
        "supply in window minus target (20 by 2027-03-17, 50 " +
        "Jan-Jun); up to that many accepted void/tie outcomes " +
        "in window can be absorbed and still leave the target " +
        "number of binary resolutions possible; voids/ties are " +
        "accounted only and never inflate supply or resolved N",
      reconciledAcrossB44B47B48: errors.length === 0,
    },
    decisionClocks: {
      b37: {
        firstDecisionDeadline: jan.B37_FIRST_DECISION_DEADLINE,
        firstFlaggedDeadline: b48.b37.firstFlaggedDeadline,
        rule: "a B37 sidecar decision must be recorded strictly " +
          "before each flagged record's deadline (first overall: " +
          "strictly before " + b48.b37.firstFlaggedDeadline +
          "); after a deadline passes only exclusion accounting " +
          "remains for that record, and flagged records earn no " +
          "gate N meanwhile",
        decisionWindowOpenAtAsOf: b48.b37.decisionWindowOpenAtAsOf,
        flaggedClocks,
      },
      seeds: {
        rule: "refused-undecided seeds earn no gate N and no " +
          "comparator credit until a B33/B34 owner decision is " +
          "recorded strictly before each seed deadline",
        seedClocks,
      },
      sourceIneligible: {
        rule: "never gate-countable in any scenario, however " +
          "complete its check; its check executes at its " +
          "checkAt and is reported only",
        records: ineligible.map(e => ({ idHash: e.idHash,
          deadline: e.deadline, checkAt: e.checkAt || null })),
      },
    },
    deadlineVsCheckAt: {
      rule: "deadline-due supply buckets by deadline month " +
        "(UTC); checks execute only at/after the locked " +
        "deadline for documented/flagged records (B27 early " +
        "refusal, even with earlyResolutionEvidence), at the " +
        "scheduled checkAt for seeds (after their deadlines) " +
        "and at checkAt for the source-ineligible record " +
        "(reported, never countable); a check date never " +
        "moves a deadline and nothing executes early",
      checkSchedule,
    },
    sourceOfTruthByCategory: SOURCE_OF_TRUTH_BY_CATEGORY,
    completenessRules: COMPLETENESS_RULES.slice(),
    selectiveExclusionWarning: pkt.SELECTIVE_EXCLUSION_WARNING,
    interpretation: "Operations calendar/readiness only: it " +
      "resolves nothing, preview records are not resolvable " +
      "before their deadline, no check is executed early, and " +
      "flagged/seed/source-ineligible records earn no gate N " +
      "today. Supply and workload arithmetic is not accuracy, " +
      "not a gate pass, not learning and not native " +
      "intelligence. Locked is not resolved; resolved N " +
      "remains 0 and no rating is awarded (3.8/5 frozen).",
  };
}

/* Validate executed checks with unified Jan-Jun gate
 * accounting: B44, B47 and B48 validators each run the B27
 * batch over every due locked record supplied (selective
 * exclusion refused across the whole Jan-Jun set, not per
 * month) and overlay gate N so only documented binary
 * acceptances count; flagged acceptances are accounted only,
 * seed/source-ineligible/owner-excluded checks are refused for
 * gate N, accepted voids/ties are accounted only and never
 * gate N. Any disagreement between the three validators
 * refuses the report. */
function validateOperationsChecks(records, checks, opts) {
  opts = opts || {};
  const v44 = jan.validateJanuaryChecks(records, checks, opts);
  const v47 = fm.validateFebMarChecks(records, checks, opts);
  const v48 = aj.validateAprJunChecks(records, checks, opts);
  const errors = [];
  const key = v => [v.ok, v.complete, v.counts.countsTowardGateN,
    v.counts.flaggedAccountedExcludedFromGateN,
    v.counts.voidTieAccounted,
    v.counts.seedOrIneligibleChecksRefused, v.counts.accepted,
    v.counts.refused, v.counts.due, v.counts.missingDue].join("/");
  if (key(v44) !== key(v47) || key(v44) !== key(v48))
    errors.push("B44/B47/B48 check validators disagree over the " +
      "same supplied set; refused");
  return {
    version: VERSION,
    ok: errors.length === 0 && v48.ok,
    complete: v48.complete,
    gateClaimBlocked: !v48.complete || errors.length > 0,
    errors: errors.concat(v48.errors),
    warnings: v48.warnings,
    asOf: v48.asOf,
    counts: v48.counts,
    missingDueIdHashes: v48.missingDueIdHashes,
    results: v48.results,
    refusedGateChecks: v48.refusedGateChecks,
    b37FirstDecisionDeadline: jan.B37_FIRST_DECISION_DEADLINE,
    validatorsReconciled: errors.length === 0,
    selectiveExclusionWarning: pkt.SELECTIVE_EXCLUSION_WARNING,
    interpretation: "Only accepted documented binary checks " +
      "count toward gate N; flagged acceptances are accounted " +
      "only until the B37 decision, seed/source-ineligible " +
      "checks earn no gate N, accepted voids/ties are " +
      "accounted only and never gate N, and refused checks " +
      "count toward nothing. Completeness is not proof of " +
      "outcome truth and no rating is awarded.",
  };
}

module.exports = {
  VERSION, CATEGORIES, SCENARIOS, MONTHS,
  GATE20_TARGET, GATE50_TARGET,
  SOURCE_OF_TRUTH_BY_CATEGORY, COMPLETENESS_RULES,
  buildOperationsCalendar, validateOperationsChecks, idHash,
};

/* CLI (offline, reads only the named file, prints metadata-only
 * JSON; proposition/source text is never printed):
 *   node tools/resolution-operations-calendar.js calendar <in.json>
 *     input: {records, asOf, flaggedIds, expectedFlaggedCount?,
 *             expectedPartition?}
 *   node tools/resolution-operations-calendar.js validate <in.json>
 *     input: {records, checks, asOf, flaggedIds,
 *             expectedFlaggedCount?}
 * Exit 0 only when ok (and, for validate, complete); 1 when
 * refused/incomplete; 2 on usage/parse errors. */
if (require.main === module) {
  const fs = require("node:fs");
  const args = process.argv.slice(2);
  if (args.length !== 2 ||
      ["calendar", "validate"].indexOf(args[0]) < 0) {
    console.error("usage: node tools/resolution-operations-" +
      "calendar.js calendar|validate <input.json>");
    process.exit(2);
  }
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(args[1], "utf8")); }
  catch (e) {
    console.error("cannot read/parse " + args[1] + ": " + e.message);
    process.exit(2);
  }
  const out = args[0] === "calendar"
    ? buildOperationsCalendar(parsed.records, parsed)
    : validateOperationsChecks(parsed.records, parsed.checks, parsed);
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  process.exit(out.ok && (args[0] === "calendar" || out.complete)
    ? 0 : 1);
}
