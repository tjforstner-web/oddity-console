"use strict";
/* ApexVoidX B47: February-March 2027 resolution executed-check
 * readiness, analogous to B44 January
 * (tools/january-resolution-readiness.js).
 *
 * Pure, deterministic, offline. Resolves nothing, executes no check
 * early, fetches no outcome, publishes/deploys/pushes nothing and
 * changes no scoring (rating 3.8/5 frozen, resolved N=0 until real
 * executed checks exist). It partitions the Feb+Mar 2027
 * deadline-due set into documented-scorable / flagged-undocumented-
 * 0.50 (B36/B37) / refused-undecided seeds (B33/B34) /
 * source-ineligible / owner-excluded, names gate-countable supply,
 * and computes cumulative gate20 supply by 2027-03-17 (gate window,
 * deadline basis) and 2027-03-18 (the Mar-17 seeds' checkAt date;
 * no supplied record has a 2027-03-18 deadline, so deadline supply
 * is identical — the distinction is deadline-due vs check-executed,
 * never conflated) under B37 Option A and the seeds scenarios,
 * with signed void buffers. Check completeness reuses the B27
 * validator (tools/resolution-check-packet.js) unchanged, exactly
 * as B44 does; per-category source-of-truth naming and completeness
 * rules are imported from B44 so the two months cannot drift.
 * Classification reuses B35 (tools/gate-b-calendar.js) on
 * metadata only, as in B44 (its classify helper is not exported,
 * so the fail-closed wrapper is mirrored here).
 *
 * Content discipline: output carries counts, dates, categories and
 * 12-char SHA-256 id hashes only. Proposition, resolution-test,
 * source-of-truth and evidence text are never echoed. Real ledger
 * files stay workspace-only, read-only, and are never committed.
 * Same-model work is not independent verification. */
const pkt = require("./resolution-check-packet.js");
const jan = require("./january-resolution-readiness.js");
const { computeGateBCalendar, parseIsoStrict } =
  require("./gate-b-calendar.js");

const VERSION = "feb-mar-resolution-readiness-v1-2026-12-28";
const FEB_START = Date.parse("2027-02-01T00:00:00Z");
const MAR_START = Date.parse("2027-03-01T00:00:00Z");
const APR_START = Date.parse("2027-04-01T00:00:00Z"); // exclusive
const GATE20_TARGET = 20;
/* Cumulative-supply cutoffs (deadline basis, inclusive by UTC date):
 * month-ends plus the gate20 window end 2027-03-17 and the next
 * day 2027-03-18, when the two 2027-03-17-deadline seeds' checks
 * are scheduled (checkAt). */
const CUTOFFS = ["2027-01-31", "2027-02-28", "2027-03-17",
  "2027-03-18", "2027-03-31"];
const CATEGORIES = jan.CATEGORIES;
const SOURCE_OF_TRUTH_BY_CATEGORY = jan.SOURCE_OF_TRUTH_BY_CATEGORY;
const COMPLETENESS_RULES = jan.COMPLETENESS_RULES;
/* Six B40 scenarios. `supply` counts deadline-due records in the
 * scenario; `gateCredit` is what may earn comparator-gate credit.
 * Strawman rows add flagged supply arithmetically but earn no
 * gate credit for flagged records; contemporaneous/seed-countable
 * rows are hypothetical until the B37 / B33-B34 owner decisions
 * are recorded before each record's deadline. */
const SCENARIOS = [
  { id: "seeds-excluded+flagged-excluded-b37-option-a",
    label: "Seeds excl. + flagged excl. (B37 Option A, today)",
    supply: ["documented-scorable"],
    gateCredit: ["documented-scorable"], hypothetical: false },
  { id: "seeds-excluded+flagged-strawman-b37-option-c",
    label: "Seeds excl. + flagged strawman (B37 C, hypothetical)",
    supply: ["documented-scorable", "flagged-undocumented-050"],
    gateCredit: ["documented-scorable"], hypothetical: true },
  { id: "seeds-excluded+flagged-contemporaneous-b37-option-b",
    label: "Seeds excl. + flagged contemporaneous (B37 B, hypothetical)",
    supply: ["documented-scorable", "flagged-undocumented-050"],
    gateCredit: ["documented-scorable", "flagged-undocumented-050"],
    hypothetical: true },
  { id: "seeds-countable+flagged-excluded-b37-option-a",
    label: "Seeds countable (hypothetical) + flagged excl. (A)",
    supply: ["documented-scorable", "refused-undecided-seed"],
    gateCredit: ["documented-scorable", "refused-undecided-seed"],
    hypothetical: true },
  { id: "seeds-countable+flagged-strawman",
    label: "Seeds countable + flagged strawman (both hypothetical)",
    supply: ["documented-scorable", "refused-undecided-seed",
      "flagged-undocumented-050"],
    gateCredit: ["documented-scorable", "refused-undecided-seed"],
    hypothetical: true },
  { id: "seeds-countable+flagged-contemporaneous",
    label: "Seeds countable + flagged contemporaneous (both hypothetical)",
    supply: ["documented-scorable", "refused-undecided-seed",
      "flagged-undocumented-050"],
    gateCredit: ["documented-scorable", "refused-undecided-seed",
      "flagged-undocumented-050"], hypothetical: true },
];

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

/* Classify + validate the supplied set fail-closed (mirrors B44).
 * Returns {errors, entries, asOfMs}; entries carry the raw record
 * for internal B27 validation but are never serialized whole. */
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

/* Cumulative gate20 supply per scenario over ALL supplied records
 * (January included: cumulative means cumulative). Fail-closed
 * arithmetic: buffers, monotonicity and decomposition are checked
 * before anything is emitted as ok. */
function scenarioSupply(entries, partition, errors) {
  return SCENARIOS.map(sc => {
    const rows = entries
      .filter(e => sc.supply.includes(e.category))
      .sort(byDeadline);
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
    const supplyMar18 = cumulative["2027-03-18"];
    const twentieth = rows[GATE20_TARGET - 1] || null;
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
    return {
      id: sc.id, label: sc.label, hypothetical: sc.hypothetical,
      cumulativeDeadlineDueBy: cumulative,
      supplyBy20270317: supplyMar17,
      voidBufferBy20270317: supplyMar17 - GATE20_TARGET,
      supplyBy20270318: supplyMar18,
      voidBufferBy20270318: supplyMar18 - GATE20_TARGET,
      earliest20thDeadline: twentieth ? iso(twentieth.deadlineMs) : null,
      gateCountableTotal, supplyTotal,
      strawmanOnly: supplyTotal - gateCountableTotal,
      resolvedN: 0,
    };
  });
}

/* Feb+Mar 2027 readiness: exact due list by deadline date
 * (metadata only), per-month and combined category partition,
 * cumulative gate20 scenarios, B37/seed decision clocks. Nothing
 * is resolved and no check is executed by building this. */
function buildFebMarReadiness(records, opts) {
  opts = opts || {};
  const { errors, entries, asOfMs } = classify(records, opts);
  const feb = entries
    .filter(e => e.deadlineMs >= FEB_START && e.deadlineMs < MAR_START)
    .sort(byDeadline);
  const mar = entries
    .filter(e => e.deadlineMs >= MAR_START && e.deadlineMs < APR_START)
    .sort(byDeadline);
  const febMar = feb.concat(mar).sort(byDeadline);
  const partition = partitionOf(entries);
  const febBy = partitionOf(feb), marBy = partitionOf(mar);
  const febMarBy = partitionOf(febMar);
  for (const [name, list, by] of [["February", feb, febBy],
      ["March", mar, marBy], ["Feb+Mar", febMar, febMarBy],
      ["supplied", entries, partition]]) {
    const sum = CATEGORIES.reduce((s, c) => s + by[c], 0);
    if (sum !== list.length)
      errors.push(name + " category partition does not sum to " +
        name + " total; refused");
  }
  for (const c of CATEGORIES)
    if (febBy[c] + marBy[c] !== febMarBy[c])
      errors.push("Feb+Mar partition does not equal February + " +
        "March for " + c + "; refused");
  for (const [name, list] of [["February", feb], ["March", mar],
      ["Feb+Mar", febMar]]) {
    const sum = Object.values(byDateOf(list))
      .reduce((s, n) => s + n, 0);
    if (sum !== list.length)
      errors.push(name + " by-date counts do not sum to " + name +
        " total; refused");
  }
  const flaggedAll = entries
    .filter(e => e.category === "flagged-undocumented-050")
    .sort(byDeadline);
  const firstFlagged = flaggedAll[0] || null;
  const seedsFebMar = febMar.filter(
    e => e.category === "refused-undecided-seed");
  const resolvedClaimed = (Array.isArray(records) ? records : [])
    .filter(r => plainObject(r) &&
      (r.resolution === "resolved" || r.outcome === true ||
        r.outcome === false || r.status === "resolved")).length;
  if (resolvedClaimed > 0)
    errors.push(resolvedClaimed + " record(s) claim resolved " +
      "state; readiness refuses to restate that without a " +
      "validated executed check (use validateFebMarChecks)");
  const scenarios = scenarioSupply(entries, partition, errors);
  const optionA = scenarios[0];
  return {
    version: VERSION,
    ok: errors.length === 0,
    errors,
    asOf: iso(asOfMs),
    counts: {
      supplied: entries.length,
      suppliedByCategory: partition,
      februaryDue: feb.length,
      februaryByCategory: febBy,
      marchDue: mar.length,
      marchByCategory: marBy,
      febMarDue: febMar.length,
      febMarByCategory: febMarBy,
      febMarGateCountableToday:
        febMar.filter(e => e.gateCountableToday).length,
      februaryGateCountableToday:
        feb.filter(e => e.gateCountableToday).length,
      marchGateCountableToday:
        mar.filter(e => e.gateCountableToday).length,
      febMarFlaggedExcludedFromGateN:
        febMarBy["flagged-undocumented-050"],
      febMarSeedsExcludedFromGateN:
        febMarBy["refused-undecided-seed"],
      febMarSourceIneligible: febMarBy["source-ineligible"],
      dueAtAsOf: asOfMs === null ? null
        : febMar.filter(e => e.deadlineMs <= asOfMs).length,
      resolvedN: 0,
    },
    februaryDueByDate: byDateOf(feb),
    marchDueByDate: byDateOf(mar),
    febMarDueByDate: byDateOf(febMar),
    febMarDue: febMar.map(e => publicEntry(e, asOfMs)),
    gate20: {
      target: GATE20_TARGET,
      windowEndDeadlineDate: "2027-03-17",
      checkDateNote: "2027-03-18 is the scheduled checkAt for " +
        "the two 2027-03-17-deadline seeds; deadline-due supply " +
        "by 2027-03-17 and by 2027-03-18 is reported separately " +
        "and a check date never moves a deadline",
      optionA: {
        supplyBy20270317: optionA.supplyBy20270317,
        voidBufferBy20270317: optionA.voidBufferBy20270317,
        supplyBy20270318: optionA.supplyBy20270318,
        voidBufferBy20270318: optionA.voidBufferBy20270318,
        earliest20thDeadline: optionA.earliest20thDeadline,
      },
      scenarios,
      voidBufferRule: "signed buffer = cumulative deadline-due " +
        "supply in window minus 20; up to that many accepted " +
        "void/tie outcomes in window can be absorbed and still " +
        "leave 20 binary resolutions possible; voids/ties are " +
        "accounted only and never inflate supply or resolved N",
    },
    b37: {
      firstDecisionDeadline: jan.B37_FIRST_DECISION_DEADLINE,
      firstFlaggedDeadline: firstFlagged
        ? iso(firstFlagged.deadlineMs) : null,
      flaggedDueInFebMar: febMarBy["flagged-undocumented-050"],
      flaggedFebMarDeadlines: febMar
        .filter(e => e.category === "flagged-undocumented-050")
        .map(e => ({ idHash: e.idHash, deadline: iso(e.deadlineMs),
          decisionDeadline: "strictly before " +
            iso(e.deadlineMs) })),
      rule: "a B37 sidecar decision must be recorded strictly " +
        "before each flagged record's deadline (first overall: " +
        jan.B37_FIRST_DECISION_DEADLINE + ", in January, before " +
        "either Feb/Mar flagged deadline); after a deadline " +
        "passes only exclusion accounting remains for that " +
        "record, and flagged records earn no gate N meanwhile",
      decisionWindowOpenAtAsOf: asOfMs === null || !firstFlagged
        ? null : asOfMs < firstFlagged.deadlineMs,
    },
    seedDecision: {
      seedsDueInFebMar: seedsFebMar.length,
      seedFebMarDeadlines: seedsFebMar.map(e => ({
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
    interpretation: "Readiness only: the Feb+Mar due list " +
      "resolves nothing, preview records are not resolvable " +
      "before their deadline, no check is executed early, and " +
      "flagged/seed/source-ineligible records earn no gate N. " +
      "Cumulative supply is deadline arithmetic, not executed " +
      "resolutions and not a gate pass. Locked is not resolved; " +
      "resolved N remains 0 and no rating is awarded " +
      "(3.8/5 frozen).",
  };
}

/* Validate executed checks with Feb+Mar gate accounting.
 * Documented + flagged locked records go through the B27 batch
 * validator unchanged (early/incomplete/uncited-void/duplicate/
 * future/selective-exclusion refusals over every due locked
 * record supplied, January included, so no due record can be
 * selectively skipped); gate N is then overlaid so only
 * documented binary acceptances count. Seed/source-ineligible/
 * owner-excluded checks are refused for gate N outright here. */
function validateFebMarChecks(records, checks, opts) {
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
  VERSION, CATEGORIES, SCENARIOS, CUTOFFS, GATE20_TARGET,
  SOURCE_OF_TRUTH_BY_CATEGORY, COMPLETENESS_RULES,
  buildFebMarReadiness, validateFebMarChecks, idHash,
};

/* CLI (offline, reads only the named file, prints metadata-only
 * JSON; proposition/source text is never printed):
 *   node tools/feb-mar-resolution-readiness.js readiness <in.json>
 *     input: {records, asOf, flaggedIds, expectedFlaggedCount?}
 *   node tools/feb-mar-resolution-readiness.js validate <in.json>
 *     input: {records, checks, asOf, flaggedIds,
 *             expectedFlaggedCount?}
 * Exit 0 only when ok (and, for validate, complete); 1 when
 * refused/incomplete; 2 on usage/parse errors. */
if (require.main === module) {
  const fs = require("node:fs");
  const args = process.argv.slice(2);
  if (args.length !== 2 ||
      ["readiness", "validate"].indexOf(args[0]) < 0) {
    console.error("usage: node tools/feb-mar-resolution-" +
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
    ? buildFebMarReadiness(parsed.records, parsed)
    : validateFebMarChecks(parsed.records, parsed.checks, parsed);
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  process.exit(out.ok && (args[0] === "readiness" || out.complete)
    ? 0 : 1);
}
