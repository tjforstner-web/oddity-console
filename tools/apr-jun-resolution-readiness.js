"use strict";
/* ApexVoidX B48: April-June 2027 resolution executed-check
 * readiness, following B44 (January) and B47 (February-March)
 * exactly in pattern.
 *
 * Pure, deterministic, offline. Resolves nothing, executes no
 * check early, fetches no outcome, publishes/deploys/pushes
 * nothing and changes no scoring (rating 3.8/5 frozen, resolved
 * N=0 until real executed checks exist). It partitions the
 * Apr+May+Jun 2027 deadline-due set into documented-scorable /
 * flagged-undocumented-0.50 (B36/B37) / refused-undecided seeds
 * (B33/B34) / source-ineligible / owner-excluded, names
 * gate-countable supply, and computes cumulative Jan-Jun 2027
 * gate50 supply (deadline basis) plus the gate20 cross-check
 * (supply by 2027-03-17) under all six B40 scenarios, with
 * signed void buffers and earliest-20th / earliest-50th
 * deadline dates.
 *
 * Reuse, not re-derivation: the six scenarios are imported from
 * B47 (tools/feb-mar-resolution-readiness.js), categories,
 * per-category source-of-truth naming and completeness rules
 * from B44 (tools/january-resolution-readiness.js), check
 * completeness from the B27 validator
 * (tools/resolution-check-packet.js) unchanged, and metadata
 * classification from B35 (tools/gate-b-calendar.js), exactly as
 * B44/B47 do (its classify helper is not exported, so the
 * fail-closed wrapper is mirrored). Before anything is emitted
 * as ok, this tool also runs B47's buildFebMarReadiness over
 * the same supplied set and refuses on any disagreement in the
 * supplied partition or the per-scenario gate20 supply/buffer/
 * earliest-20th figures, so Jan-Mar and Apr-Jun accounting
 * cannot silently drift apart.
 *
 * Content discipline: output carries counts, dates, categories
 * and 12-char SHA-256 id hashes only. Proposition,
 * resolution-test, source-of-truth and evidence text are never
 * echoed. Real ledger files stay workspace-only, read-only,
 * and are never committed. Same-model work is not independent
 * verification. */
const pkt = require("./resolution-check-packet.js");
const jan = require("./january-resolution-readiness.js");
const fm = require("./feb-mar-resolution-readiness.js");
const { computeGateBCalendar, parseIsoStrict } =
  require("./gate-b-calendar.js");

const VERSION = "apr-jun-resolution-readiness-v1-2026-12-28";
const APR_START = Date.parse("2027-04-01T00:00:00Z");
const MAY_START = Date.parse("2027-05-01T00:00:00Z");
const JUN_START = Date.parse("2027-06-01T00:00:00Z");
const JUL_START = Date.parse("2027-07-01T00:00:00Z"); // exclusive
const GATE20_TARGET = fm.GATE20_TARGET;
const GATE50_TARGET = 50;
/* Cumulative-supply cutoffs (deadline basis, inclusive by UTC
 * date): every Jan-Jun month-end plus the gate20 window end
 * 2027-03-17, so the B40/B47 gate20 figures are reproduced
 * inside the same table as the gate50 month-ends. */
const CUTOFFS = ["2027-01-31", "2027-02-28", "2027-03-17",
  "2027-03-31", "2027-04-30", "2027-05-31", "2027-06-30"];
const CATEGORIES = jan.CATEGORIES;
const SOURCE_OF_TRUTH_BY_CATEGORY = jan.SOURCE_OF_TRUTH_BY_CATEGORY;
const COMPLETENESS_RULES = jan.COMPLETENESS_RULES;
/* The six B40 scenarios, imported from B47 unchanged: `supply`
 * counts deadline-due records in the scenario; `gateCredit` is
 * what may earn comparator-gate credit. Strawman rows add
 * flagged supply arithmetically but earn no gate credit for
 * flagged records; contemporaneous/seed-countable rows are
 * hypothetical until the B37 / B33-B34 owner decisions are
 * recorded before each record's deadline. */
const SCENARIOS = fm.SCENARIOS;

function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function idHash(id) { return jan.idHash(id); }
function iso(ms) { return ms === null ? null : new Date(ms).toISOString(); }
function deadlineMsOf(r) {
  return parseIsoStrict(r.deadline !== undefined ? r.deadline : r.dueAt);
}
function metadataOnly(record) {
  const out = {};
  for (const f of ["id", "deadline", "dueAt", "lockedAt", "gradedAt",
    "checkAt", "resolvedAt", "status", "outcome", "resolution",
    "category", "scorable", "eligible", "brierEligible",
    "ownerExcluded", "comparatorProbability"])
    if (record[f] !== undefined) out[f] = record[f];
  for (const f of ["tieRule", "voidRule"])
    if (typeof record[f] === "string" && record[f].trim() !== "")
      out[f] = "present";
  return out;
}
function baseCategory(meta, asOf) {
  const p = computeGateBCalendar([meta], { asOf }).partition;
  if (p.scorable === 1) return "scorable";
  if (p.refusedUndecided === 1) return "refused-undecided-seed";
  if (p.sourceIneligible === 1) return "source-ineligible";
  if (p.ownerExcluded === 1) return "owner-excluded";
  return null;
}

/* Classify + validate the supplied set fail-closed (mirrors
 * B44/B47). Returns {errors, entries, asOfMs}; entries carry
 * the raw record for internal B27 validation but are never
 * serialized whole. */
function classify(records, opts) {
  const errors = [];
  if (!Array.isArray(records) || records.length === 0)
    errors.push("a non-empty records array is required");
  records = Array.isArray(records) ? records : [];
  if (!Array.isArray(opts.flaggedIds))
    errors.push("opts.flaggedIds (the B36 flagged set) must be " +
      "supplied explicitly; it is never re-derived here");
  const flaggedIds = Array.isArray(opts.flaggedIds) ? opts.flaggedIds : [];
  if (new Set(flaggedIds).size !== flaggedIds.length)
    errors.push("flaggedIds contains duplicates");
  if (opts.expectedFlaggedCount !== undefined &&
      opts.expectedFlaggedCount !== flaggedIds.length)
    errors.push("flagged set size " + flaggedIds.length +
      " does not match pinned expectedFlaggedCount " +
      opts.expectedFlaggedCount);
  const asOfMs = parseIsoStrict(opts.asOf);
  if (asOfMs === null)
    errors.push("explicit asOf (strict ISO instant) is required; " +
      "no implicit today");
  const flagged = new Set(flaggedIds);
  const seen = new Set();
  const entries = [];
  for (const record of records) {
    if (!plainObject(record) || typeof record.id !== "string" ||
        record.id.trim() === "") {
      errors.push("every record needs a non-empty string id");
      continue;
    }
    if (seen.has(record.id)) {
      errors.push("duplicate record id (idHash " + idHash(record.id) + ")");
      continue;
    }
    seen.add(record.id);
    const dMs = deadlineMsOf(record);
    if (dMs === null) {
      errors.push("record idHash " + idHash(record.id) +
        ": missing or malformed deadline/dueAt");
      continue;
    }
    let base = null;
    if (asOfMs !== null) {
      try { base = baseCategory(metadataOnly(record), opts.asOf); }
      catch (e) {
        errors.push("record idHash " + idHash(record.id) + ": " +
          e.message.replace(/^gate-b-calendar refused: /, "")
            .replace(/^record [^:]+: /, "")
            .split(record.id).join("idHash " + idHash(record.id)));
        continue;
      }
    }
    if (base === null) {
      errors.push("record idHash " + idHash(record.id) +
        ": classification indeterminate; refused");
      continue;
    }
    const isFlagged = flagged.has(record.id);
    if (isFlagged && base !== "scorable")
      errors.push("flagged record idHash " + idHash(record.id) +
        " is " + base + ", not scorable; B36 flags locked " +
        "scorable records only");
    if (isFlagged && record.comparatorProbability !== undefined &&
        record.comparatorProbability !== 0.5)
      errors.push("flagged record idHash " + idHash(record.id) +
        ": comparatorProbability is not exactly 0.50; flagged " +
        "set does not match supplied metadata");
    if (!isFlagged && base === "scorable" &&
        record.comparatorProbability === 0.5 &&
        record.comparatorDocumented === false)
      errors.push("unflagged scorable record idHash " +
        idHash(record.id) + " shows exactly-0.50 with " +
        "comparatorDocumented:false; flagged set incomplete");
    const category = isFlagged && base === "scorable"
      ? "flagged-undocumented-050"
      : base === "scorable" ? "documented-scorable" : base;
    entries.push({
      record, id: record.id, idHash: idHash(record.id),
      deadlineMs: dMs, category, isFlagged,
      checkAtMs: record.checkAt ? parseIsoStrict(record.checkAt) : null,
      sourceOfTruthPresent: typeof record.sourceOfTruth === "string" &&
        record.sourceOfTruth.trim() !== "",
      gateCountableToday: category === "documented-scorable",
    });
  }
  for (const id of flaggedIds)
    if (!seen.has(id))
      errors.push("flagged id (idHash " + idHash(id) +
        ") is not among the supplied records");
  return { errors, entries, asOfMs };
}

function publicEntry(e, asOfMs) {
  const due = asOfMs !== null && e.deadlineMs <= asOfMs;
  return {
    idHash: e.idHash,
    deadline: iso(e.deadlineMs),
    deadlineDate: iso(e.deadlineMs).slice(0, 10),
    checkAt: iso(e.checkAtMs),
    category: e.category,
    gateCountableToday: e.gateCountableToday,
    sourceOfTruth: SOURCE_OF_TRUTH_BY_CATEGORY[e.category],
    sourceOfTruthPresent: e.sourceOfTruthPresent,
    status: due ? "due-unresolved" : "preview-not-yet-due",
    resolvable: due,
    b37DecisionDeadline: e.category === "flagged-undocumented-050"
      ? "strictly before " + iso(e.deadlineMs) : null,
    seedDecisionDeadline: e.category === "refused-undecided-seed"
      ? "strictly before " + iso(e.deadlineMs) : null,
  };
}
function partitionOf(list) {
  const by = {};
  for (const c of CATEGORIES) by[c] = 0;
  for (const e of list) by[e.category]++;
  return by;
}
function byDateOf(list) {
  const by = {};
  for (const e of list) {
    const d = iso(e.deadlineMs).slice(0, 10);
    by[d] = (by[d] || 0) + 1;
  }
  return by;
}
const byDeadline = (a, b) => a.deadlineMs - b.deadlineMs ||
  (a.idHash < b.idHash ? -1 : 1);

/* Cumulative Jan-Jun supply per scenario over ALL supplied
 * records (January included: cumulative means cumulative).
 * Fail-closed arithmetic: buffers, monotonicity, decomposition
 * and the B47 gate20 cross-check are verified before anything
 * is emitted as ok. `supplyJanJun` is deadline-due supply with
 * deadline in Jan-Jun 2027 (cumulative by 2027-06-30);
 * `gateCountableTotal` may exceed it only by gate-creditable
 * records due outside the window (e.g. a 2028 seed in the
 * hypothetical seed-countable rows). Earliest-50th is the 50th
 * scenario record due inside Jan-Jun, or null with a signed
 * shortfall buffer when fewer than 50 are due in window. */
function scenarioSupply(entries, partition, errors, b47) {
  const b47ById = {};
  if (b47 && Array.isArray(b47.gate20 && b47.gate20.scenarios))
    for (const s of b47.gate20.scenarios) b47ById[s.id] = s;
  return SCENARIOS.map(sc => {
    const rows = entries
      .filter(e => sc.supply.includes(e.category))
      .sort(byDeadline);
    const windowRows = rows.filter(e => e.deadlineMs < JUL_START &&
      iso(e.deadlineMs).slice(0, 10) >= "2027-01-01");
    const cumulative = {};
    for (const cut of CUTOFFS)
      cumulative[cut] = rows.filter(
        e => iso(e.deadlineMs).slice(0, 10) <= cut).length;
    let prev = -1;
    for (const cut of CUTOFFS) {
      if (cumulative[cut] < prev)
        errors.push("scenario " + sc.id + ": cumulative supply " +
          "decreases at " + cut + "; refused");
      prev = cumulative[cut];
    }
    const supplyMar17 = cumulative["2027-03-17"];
    const supplyJanJun = cumulative["2027-06-30"];
    if (supplyJanJun !== windowRows.length)
      errors.push("scenario " + sc.id + ": Jan-Jun supply " +
        supplyJanJun + " does not reconcile with in-window rows " +
        windowRows.length + "; refused");
    const twentieth = rows[GATE20_TARGET - 1] || null;
    const fiftieth = windowRows[GATE50_TARGET - 1] || null;
    if ((supplyJanJun >= GATE50_TARGET) !== (fiftieth !== null))
      errors.push("scenario " + sc.id + ": earliest-50th presence " +
        "does not match Jan-Jun supply vs 50; refused");
    const gateCountableTotal = sc.gateCredit
      .reduce((s, c) => s + partition[c], 0);
    const supplyTotal = sc.supply
      .reduce((s, c) => s + partition[c], 0);
    if (supplyTotal !== rows.length)
      errors.push("scenario " + sc.id + ": supply decomposition " +
        "does not reconcile with the partition; refused");
    if (gateCountableTotal > supplyTotal)
      errors.push("scenario " + sc.id + ": gate-countable total " +
        "exceeds supply total; refused");
    if (supplyJanJun > supplyTotal)
      errors.push("scenario " + sc.id + ": Jan-Jun supply exceeds " +
        "supply total; refused");
    /* Cross-check against B47's own gate20 accounting over the
     * same supplied set: identical scenario ids must give
     * identical supply-by-2027-03-17, buffer and earliest-20th. */
    const ref = b47ById[sc.id];
    if (b47 && !ref)
      errors.push("scenario " + sc.id + ": missing from B47 " +
        "cross-check; refused");
    if (ref) {
      if (ref.supplyBy20270317 !== supplyMar17 ||
          ref.voidBufferBy20270317 !== supplyMar17 - GATE20_TARGET ||
          ref.earliest20thDeadline !==
            (twentieth ? iso(twentieth.deadlineMs) : null) ||
          ref.gateCountableTotal !== gateCountableTotal ||
          ref.supplyTotal !== supplyTotal)
        errors.push("scenario " + sc.id + ": B48 figures disagree " +
          "with B47 gate20 accounting over the same supplied " +
          "set; refused");
    }
    return {
      id: sc.id, label: sc.label, hypothetical: sc.hypothetical,
      cumulativeDeadlineDueBy: cumulative,
      supplyBy20270317: supplyMar17,
      voidBufferBy20270317: supplyMar17 - GATE20_TARGET,
      earliest20thDeadline: twentieth ? iso(twentieth.deadlineMs) : null,
      supplyJanJun,
      voidBufferJanJun: supplyJanJun - GATE50_TARGET,
      earliest50thDeadline: fiftieth ? iso(fiftieth.deadlineMs) : null,
      gate50CrossingMonth: fiftieth
        ? iso(fiftieth.deadlineMs).slice(0, 7) : null,
      gateCountableTotal, supplyTotal,
      strawmanOnly: supplyTotal - gateCountableTotal,
      resolvedN: 0,
    };
  });
}

/* Apr+May+Jun 2027 readiness: exact due list by deadline date
 * (metadata only), per-month and combined category partition,
 * cumulative Jan-Jun gate50 scenarios with the gate20
 * cross-check, B37/seed decision clocks. Nothing is resolved
 * and no check is executed by building this. */
function buildAprJunReadiness(records, opts) {
  opts = opts || {};
  const { errors, entries, asOfMs } = classify(records, opts);
  const month = (lo, hi) => entries
    .filter(e => e.deadlineMs >= lo && e.deadlineMs < hi)
    .sort(byDeadline);
  const apr = month(APR_START, MAY_START);
  const may = month(MAY_START, JUN_START);
  const jun = month(JUN_START, JUL_START);
  const aprJun = apr.concat(may, jun).sort(byDeadline);
  const partition = partitionOf(entries);
  const aprBy = partitionOf(apr), mayBy = partitionOf(may);
  const junBy = partitionOf(jun), aprJunBy = partitionOf(aprJun);
  for (const [name, list, by] of [["April", apr, aprBy],
      ["May", may, mayBy], ["June", jun, junBy],
      ["Apr-Jun", aprJun, aprJunBy], ["supplied", entries, partition]]) {
    const sum = CATEGORIES.reduce((s, c) => s + by[c], 0);
    if (sum !== list.length)
      errors.push(name + " category partition does not sum to " +
        name + " total; refused");
  }
  for (const c of CATEGORIES)
    if (aprBy[c] + mayBy[c] + junBy[c] !== aprJunBy[c])
      errors.push("Apr-Jun partition does not equal April + May + " +
        "June for " + c + "; refused");
  for (const [name, list] of [["April", apr], ["May", may],
      ["June", jun], ["Apr-Jun", aprJun]]) {
    const sum = Object.values(byDateOf(list))
      .reduce((s, n) => s + n, 0);
    if (sum !== list.length)
      errors.push(name + " by-date counts do not sum to " + name +
        " total; refused");
  }
  /* B47 cross-check over the identical supplied set/opts. A
   * B47 refusal (e.g. a record claiming resolved state) is a
   * B48 refusal too; disagreement is refused, never averaged. */
  let b47 = null;
  if (errors.length === 0) {
    b47 = fm.buildFebMarReadiness(records, opts);
    if (!b47.ok)
      errors.push("B47 cross-check refused the supplied set: " +
        b47.errors.join("; "));
    else {
      for (const c of CATEGORIES)
        if (b47.counts.suppliedByCategory[c] !== partition[c])
          errors.push("supplied partition disagrees with B47 for " +
            c + "; refused");
      if (b47.counts.supplied !== entries.length)
        errors.push("supplied total disagrees with B47; refused");
    }
  }
  const flaggedAll = entries
    .filter(e => e.category === "flagged-undocumented-050")
    .sort(byDeadline);
  const firstFlagged = flaggedAll[0] || null;
  const seedsAll = entries
    .filter(e => e.category === "refused-undecided-seed")
    .sort(byDeadline);
  const seedsAprJun = aprJun.filter(
    e => e.category === "refused-undecided-seed");
  const resolvedClaimed = (Array.isArray(records) ? records : [])
    .filter(r => plainObject(r) &&
      (r.resolution === "resolved" || r.outcome === true ||
        r.outcome === false || r.status === "resolved")).length;
  if (resolvedClaimed > 0)
    errors.push(resolvedClaimed + " record(s) claim resolved " +
      "state; readiness refuses to restate that without a " +
      "validated executed check (use validateAprJunChecks)");
  const scenarios = scenarioSupply(entries, partition, errors,
    b47 && b47.ok ? b47 : null);
  const optionA = scenarios[0];
  const eligible = partition["documented-scorable"] +
    partition["flagged-undocumented-050"] +
    partition["refused-undecided-seed"];
  return {
    version: VERSION,
    ok: errors.length === 0,
    errors,
    asOf: iso(asOfMs),
    counts: {
      supplied: entries.length,
      suppliedByCategory: partition,
      eligible,
      aprilDue: apr.length,
      aprilByCategory: aprBy,
      mayDue: may.length,
      mayByCategory: mayBy,
      juneDue: jun.length,
      juneByCategory: junBy,
      aprJunDue: aprJun.length,
      aprJunByCategory: aprJunBy,
      aprJunGateCountableToday:
        aprJun.filter(e => e.gateCountableToday).length,
      aprilGateCountableToday:
        apr.filter(e => e.gateCountableToday).length,
      mayGateCountableToday:
        may.filter(e => e.gateCountableToday).length,
      juneGateCountableToday:
        jun.filter(e => e.gateCountableToday).length,
      aprJunFlaggedExcludedFromGateN:
        aprJunBy["flagged-undocumented-050"],
      aprJunSeedsExcludedFromGateN:
        aprJunBy["refused-undecided-seed"],
      aprJunSourceIneligible: aprJunBy["source-ineligible"],
      dueAtAsOf: asOfMs === null ? null
        : aprJun.filter(e => e.deadlineMs <= asOfMs).length,
      resolvedN: 0,
    },
    aprilDueByDate: byDateOf(apr),
    mayDueByDate: byDateOf(may),
    juneDueByDate: byDateOf(jun),
    aprJunDueByDate: byDateOf(aprJun),
    aprJunDue: aprJun.map(e => publicEntry(e, asOfMs)),
    gate50: {
      target: GATE50_TARGET,
      window: "deadline in Jan-Jun 2027 (cumulative by 2027-06-30)",
      optionA: {
        supplyJanJun: optionA.supplyJanJun,
        voidBufferJanJun: optionA.voidBufferJanJun,
        earliest50thDeadline: optionA.earliest50thDeadline,
        gate50CrossingMonth: optionA.gate50CrossingMonth,
        cumulativeDeadlineDueBy: optionA.cumulativeDeadlineDueBy,
      },
      scenarios,
      voidBufferRule: "signed buffer = cumulative Jan-Jun " +
        "deadline-due supply minus 50; up to that many accepted " +
        "void/tie outcomes in window can be absorbed and still " +
        "leave 50 binary resolutions possible; voids/ties are " +
        "accounted only and never inflate supply or resolved N",
    },
    gate20CrossCheck: {
      target: GATE20_TARGET,
      windowEndDeadlineDate: "2027-03-17",
      optionA: {
        supplyBy20270317: optionA.supplyBy20270317,
        voidBufferBy20270317: optionA.voidBufferBy20270317,
        earliest20thDeadline: optionA.earliest20thDeadline,
      },
      reconciledWithB47: !!(b47 && b47.ok) &&
        errors.length === 0,
      note: "gate20 figures are reproduced from the same " +
        "supplied set and cross-checked against B47 " +
        "buildFebMarReadiness; any disagreement refuses the " +
        "whole report",
    },
    b37: {
      firstDecisionDeadline: jan.B37_FIRST_DECISION_DEADLINE,
      firstFlaggedDeadline: firstFlagged
        ? iso(firstFlagged.deadlineMs) : null,
      flaggedDueInAprJun: aprJunBy["flagged-undocumented-050"],
      flaggedDeadlines: flaggedAll.map(e => ({
        idHash: e.idHash, deadline: iso(e.deadlineMs),
        decisionDeadline: "strictly before " + iso(e.deadlineMs),
      })),
      rule: "a B37 sidecar decision must be recorded strictly " +
        "before each flagged record's deadline (first overall: " +
        jan.B37_FIRST_DECISION_DEADLINE + "); after a deadline " +
        "passes only exclusion accounting remains for that " +
        "record, and flagged records earn no gate N meanwhile",
      decisionWindowOpenAtAsOf: asOfMs === null || !firstFlagged
        ? null : asOfMs < firstFlagged.deadlineMs,
    },
    seedDecision: {
      seedsDueInAprJun: seedsAprJun.length,
      seedDeadlines: seedsAll.map(e => ({
        idHash: e.idHash, deadline: iso(e.deadlineMs),
        checkAt: iso(e.checkAtMs),
        decisionDeadline: "strictly before " + iso(e.deadlineMs),
      })),
      rule: "refused-undecided seeds earn no gate N and no " +
        "comparator credit until a B33/B34 owner decision is " +
        "recorded strictly before each seed deadline",
    },
    sourceOfTruthByCategory: SOURCE_OF_TRUTH_BY_CATEGORY,
    completenessRules: COMPLETENESS_RULES.slice(),
    selectiveExclusionWarning: pkt.SELECTIVE_EXCLUSION_WARNING,
    interpretation: "Readiness only: the Apr-Jun due list " +
      "resolves nothing, preview records are not resolvable " +
      "before their deadline, no check is executed early, and " +
      "flagged/seed/source-ineligible records earn no gate N. " +
      "Cumulative supply is deadline arithmetic, not executed " +
      "resolutions and not a gate pass. Locked is not resolved; " +
      "resolved N remains 0 and no rating is awarded " +
      "(3.8/5 frozen).",
  };
}

/* Validate executed checks with Apr-Jun gate accounting.
 * Documented + flagged locked records go through the B27 batch
 * validator unchanged (early/incomplete/uncited-void/duplicate/
 * future/selective-exclusion refusals over every due locked
 * record supplied, Jan-Mar included, so no due record can be
 * selectively skipped); gate N is then overlaid so only
 * documented binary acceptances count. Seed/source-ineligible/
 * owner-excluded checks are refused for gate N outright here. */
function validateAprJunChecks(records, checks, opts) {
  opts = opts || {};
  const { errors, entries, asOfMs } = classify(records, opts);
  const byId = new Map(entries.map(e => [e.id, e]));
  const locked = entries
    .filter(e => e.category === "documented-scorable" ||
      e.category === "flagged-undocumented-050")
    .map(e => e.record);
  const list = Array.isArray(checks) ? checks : null;
  if (list === null) errors.push("checks must be an array");
  const lockedChecks = [], refusedGateChecks = [];
  for (const c of list || []) {
    const id = c && (c.predictionId !== undefined
      ? c.predictionId : c.id);
    const entry = id != null ? byId.get(String(id)) : null;
    if (entry && !entry.gateCountableToday &&
        entry.category !== "flagged-undocumented-050") {
      refusedGateChecks.push({
        idHash: entry.idHash, category: entry.category,
        errors: [entry.category + " record excluded from gate N " +
          "until its owner decision; check refused for gate " +
          "accounting here and never counted"],
      });
    } else lockedChecks.push(c);
  }
  const batch = errors.length === 0 && asOfMs !== null
    ? pkt.validateCheckBatch(locked, lockedChecks, { asOf: opts.asOf })
    : null;
  let gateN = 0, flaggedAccounted = 0, voidTieAccounted = 0;
  const results = [];
  if (batch) {
    for (const r of batch.results) {
      const entry = r.id ? byId.get(r.id) : null;
      const category = entry ? entry.category : null;
      let counts = false;
      if (r.accepted && r.countsTowardGateN &&
          category === "documented-scorable") { counts = true; gateN++; }
      else if (r.accepted &&
          category === "flagged-undocumented-050") flaggedAccounted++;
      else if (r.accepted) voidTieAccounted++;
      results.push({
        idHash: r.id ? idHash(r.id) : null, category,
        accepted: r.accepted, refused: r.refused,
        outcomeKind: r.outcomeKind, accounted: r.accounted,
        countsTowardGateN: counts, errors: r.errors,
        warnings: r.warnings,
      });
    }
  }
  const complete = !!batch && batch.complete &&
    refusedGateChecks.length === 0;
  const sanitize = s => {
    let out = String(s);
    for (const e of entries) out = out.split(e.id)
      .join("idHash " + e.idHash);
    return out;
  };
  for (const r of results) {
    r.errors = r.errors.map(sanitize);
    r.warnings = r.warnings.map(sanitize);
  }
  return {
    version: VERSION,
    ok: errors.length === 0 && !!batch && batch.ok &&
      refusedGateChecks.length === 0,
    complete,
    gateClaimBlocked: !complete,
    errors: errors.concat(batch ? batch.errors.map(sanitize) : []),
    warnings: batch ? batch.warnings.map(sanitize) : [],
    asOf: iso(asOfMs),
    counts: {
      submitted: (list || []).length,
      accepted: results.filter(r => r.accepted).length,
      refused: results.filter(r => r.refused).length +
        refusedGateChecks.length,
      countsTowardGateN: gateN,
      flaggedAccountedExcludedFromGateN: flaggedAccounted,
      voidTieAccounted: voidTieAccounted,
      seedOrIneligibleChecksRefused: refusedGateChecks.length,
      due: batch ? batch.counts.due : null,
      missingDue: batch ? batch.counts.missingDue : null,
      resolvedN: gateN,
    },
    missingDueIdHashes: batch
      ? batch.missingDueIds.map(idHash) : [],
    results, refusedGateChecks,
    b37FirstDecisionDeadline: jan.B37_FIRST_DECISION_DEADLINE,
    selectiveExclusionWarning: pkt.SELECTIVE_EXCLUSION_WARNING,
    interpretation: "Only accepted documented binary checks " +
      "count toward gate N; flagged acceptances are accounted " +
      "only until the B37 decision, seed/source-ineligible " +
      "checks earn no gate N, and refused checks count toward " +
      "nothing. Completeness is not proof of outcome truth " +
      "and no rating is awarded.",
  };
}

module.exports = {
  VERSION, CATEGORIES, SCENARIOS, CUTOFFS,
  GATE20_TARGET, GATE50_TARGET,
  SOURCE_OF_TRUTH_BY_CATEGORY, COMPLETENESS_RULES,
  buildAprJunReadiness, validateAprJunChecks, idHash,
};

/* CLI (offline, reads only the named file, prints metadata-only
 * JSON; proposition/source text is never printed):
 *   node tools/apr-jun-resolution-readiness.js readiness <in.json>
 *     input: {records, asOf, flaggedIds, expectedFlaggedCount?}
 *   node tools/apr-jun-resolution-readiness.js validate <in.json>
 *     input: {records, checks, asOf, flaggedIds,
 *             expectedFlaggedCount?}
 * Exit 0 only when ok (and, for validate, complete); 1 when
 * refused/incomplete; 2 on usage/parse errors. */
if (require.main === module) {
  const fs = require("node:fs");
  const args = process.argv.slice(2);
  if (args.length !== 2 ||
      ["readiness", "validate"].indexOf(args[0]) < 0) {
    console.error("usage: node tools/apr-jun-resolution-" +
      "readiness.js readiness|validate <input.json>");
    process.exit(2);
  }
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(args[1], "utf8")); }
  catch (e) {
    console.error("cannot read/parse " + args[1] + ": " + e.message);
    process.exit(2);
  }
  const out = args[0] === "readiness"
    ? buildAprJunReadiness(parsed.records, parsed)
    : validateAprJunChecks(parsed.records, parsed.checks, parsed);
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  process.exit(out.ok && (args[0] === "readiness" || out.complete)
    ? 0 : 1);
}
