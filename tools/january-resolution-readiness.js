"use strict";
/* ApexVoidX B44: January 2027 resolution executed-check readiness
 * refresh post-B39/B40.
 *
 * Pure, deterministic, offline. Resolves nothing, executes no check
 * early, fetches no outcome, publishes/deploys/pushes nothing and
 * changes no scoring (rating 3.8/5 frozen, resolved N=0 until real
 * executed checks exist). It refreshes B27 for the post-B39 state:
 * the January 2027 due list by deadline date, per-category
 * source-of-truth naming, and gate-N accounting in which the
 * flagged-5 (B36/B37 undocumented comparator-0.50) and the refused-
 * undecided seeds (B33/B34) are explicitly excluded from gate N
 * until the owner decisions are recorded, and the source-ineligible
 * record never counts. Check completeness reuses the B27 validator
 * (tools/resolution-check-packet.js) unchanged: early, incomplete,
 * uncited-void/tie, duplicate, future-dated and selectively-excluded
 * checks are refused there and stay refused here.
 *
 * Content discipline: output carries counts, dates, categories and
 * 12-char SHA-256 id hashes only. Proposition, resolution-test,
 * source-of-truth and evidence text are never echoed; source-of-
 * truth is named per record category (below) plus a presence flag.
 * Real ledger files stay workspace-only and are never edited.
 * Same-model work is not independent verification. */
const crypto = require("node:crypto");
const pkt = require("./resolution-check-packet.js");
const { computeGateBCalendar, parseIsoStrict } =
  require("./gate-b-calendar.js");

const VERSION = "january-resolution-readiness-v1-2026-12-28";
const JAN_START = Date.parse("2027-01-01T00:00:00Z");
const JAN_END = Date.parse("2027-02-01T00:00:00Z"); // exclusive
/* B37: a sidecar decision must be recorded strictly before each
 * flagged record's deadline; the first flagged deadline (and so
 * the first B37 decision deadline) is 2027-01-18. After it passes,
 * only exclusion accounting remains for that record. */
const B37_FIRST_DECISION_DEADLINE = "2027-01-18";
const CATEGORIES = ["documented-scorable", "flagged-undocumented-050",
  "refused-undecided-seed", "source-ineligible", "owner-excluded"];
/* Source of truth named per record category. The locked record's
 * own sourceOfTruth field governs the lookup in every category;
 * what differs is what an executed check may earn. */
const SOURCE_OF_TRUTH_BY_CATEGORY = {
  "documented-scorable":
    "locked sourceOfTruth field of the hash-bound ledger record; " +
    "an accepted binary executed check counts toward gate N",
  "flagged-undocumented-050":
    "locked sourceOfTruth field of the hash-bound ledger record; " +
    "the check executes and is accounted, but earns no gate N " +
    "until a B37 owner decision is recorded before its deadline",
  "refused-undecided-seed":
    "resolution-ledger record's own check source; no gate N and " +
    "no comparator credit until a B33/B34 owner decision is " +
    "recorded before its deadline",
  "source-ineligible":
    "resolution-ledger record's own check source; the check " +
    "executes and is reported, but the outcome is never " +
    "gate-countable (brierEligible:false)",
  "owner-excluded":
    "locked sourceOfTruth field; accounted only, never gate N",
};
const COMPLETENESS_RULES = [
  "early check refused: resolvedAt or sourceRetrievedAt before " +
    "the locked deadline (B27), with or without " +
    "earlyResolutionEvidence; nothing is executed early",
  "incomplete check refused: missing source, locator, retrieval " +
    "time, outcome evidence, checker, record-hash binding or " +
    "rule citation never counts (B27)",
  "uncited void/tie refused: void/tie needs the locked rule " +
    "cited exactly plus condition evidence, and the locked rule " +
    "must authorize it; accepted void/tie is accounted only, " +
    "never gate N (B27)",
  "duplicate check refused: a second check after an accepted " +
    "check never replaces or double-counts it (B27)",
  "future-dated check refused: resolvedAt after the as-of date " +
    "(B27)",
  "selective exclusion refused: every due documented/flagged " +
    "record must be checked or remain listed unresolved-due; " +
    "skipping one blocks any gate claim (B27)",
  "flagged-5 excluded from gate N until the B37 owner decision; " +
    "an accepted flagged check is accounted only",
  "refused-undecided seeds excluded from gate N until the " +
    "B33/B34 owner decision; a seed check earns no gate N here",
  "source-ineligible record never gate-countable, however " +
    "complete its check",
];

function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function idHash(id) {
  return crypto.createHash("sha256").update(String(id))
    .digest("hex").slice(0, 12);
}
function iso(ms) { return ms === null ? null : new Date(ms).toISOString(); }
function deadlineMsOf(r) {
  return parseIsoStrict(r.deadline !== undefined ? r.deadline : r.dueAt);
}
/* Metadata-only copy for B35 classification: claim text never
 * enters classification. */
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

/* Classify + validate the supplied set fail-closed. Returns
 * {errors, entries}; entries carry the raw record for internal
 * B27 validation but are never serialized whole. */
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
        /* Sanitize: underlying messages may embed the raw id;
         * output is idHash-only, never raw ids or claim text. */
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
  };
}

/* January 2027 readiness: exact due list by deadline date
 * (metadata only), category partition, B37 clock. Nothing is
 * resolved and no check is executed by building this. */
function buildJanuaryReadiness(records, opts) {
  opts = opts || {};
  const { errors, entries, asOfMs } = classify(records, opts);
  const jan = entries
    .filter(e => e.deadlineMs >= JAN_START && e.deadlineMs < JAN_END)
    .sort((a, b) => a.deadlineMs - b.deadlineMs ||
      (a.idHash < b.idHash ? -1 : 1));
  const byDate = {};
  const byCategory = {};
  for (const c of CATEGORIES) byCategory[c] = 0;
  for (const e of jan) {
    const d = iso(e.deadlineMs).slice(0, 10);
    byDate[d] = (byDate[d] || 0) + 1;
    byCategory[e.category]++;
  }
  const janTotal = jan.length;
  const categorySum = CATEGORIES.reduce((s, c) => s + byCategory[c], 0);
  if (categorySum !== janTotal)
    errors.push("January category partition does not sum to " +
      "January total; refused");
  const dateSum = Object.values(byDate).reduce((s, n) => s + n, 0);
  if (dateSum !== janTotal)
    errors.push("January by-date counts do not sum to January " +
      "total; refused");
  const flaggedJan = jan.filter(
    e => e.category === "flagged-undocumented-050");
  const firstFlagged = entries
    .filter(e => e.category === "flagged-undocumented-050")
    .sort((a, b) => a.deadlineMs - b.deadlineMs)[0] || null;
  const resolvedClaimed = (Array.isArray(records) ? records : [])
    .filter(r => plainObject(r) &&
      (r.resolution === "resolved" || r.outcome === true ||
        r.outcome === false || r.status === "resolved")).length;
  if (resolvedClaimed > 0)
    errors.push(resolvedClaimed + " record(s) claim resolved " +
      "state; readiness refuses to restate that without a " +
      "validated executed check (use validateJanuaryChecks)");
  return {
    version: VERSION,
    ok: errors.length === 0,
    errors,
    asOf: iso(asOfMs),
    counts: {
      supplied: entries.length,
      januaryDue: janTotal,
      januaryByCategory: byCategory,
      januaryGateCountableToday:
        jan.filter(e => e.gateCountableToday).length,
      januaryFlaggedExcludedFromGateN: flaggedJan.length,
      januarySeedsExcludedFromGateN:
        byCategory["refused-undecided-seed"],
      januarySourceIneligible: byCategory["source-ineligible"],
      dueAtAsOf: asOfMs === null ? null
        : jan.filter(e => e.deadlineMs <= asOfMs).length,
      resolvedN: 0,
    },
    januaryDueByDate: byDate,
    januaryDue: jan.map(e => publicEntry(e, asOfMs)),
    b37: {
      firstDecisionDeadline: B37_FIRST_DECISION_DEADLINE,
      firstFlaggedDeadline: firstFlagged
        ? iso(firstFlagged.deadlineMs) : null,
      flaggedDueInJanuary: flaggedJan.length,
      rule: "a B37 sidecar decision must be recorded strictly " +
        "before each flagged record's deadline (first: " +
        B37_FIRST_DECISION_DEADLINE + "); after a deadline " +
        "passes only exclusion accounting remains for that " +
        "record, and flagged records earn no gate N meanwhile",
      decisionWindowOpenAtAsOf: asOfMs === null || !firstFlagged
        ? null : asOfMs < firstFlagged.deadlineMs,
    },
    sourceOfTruthByCategory: SOURCE_OF_TRUTH_BY_CATEGORY,
    completenessRules: COMPLETENESS_RULES.slice(),
    selectiveExclusionWarning: pkt.SELECTIVE_EXCLUSION_WARNING,
    interpretation: "Readiness only: the January due list " +
      "resolves nothing, preview records are not resolvable " +
      "before their deadline, no check is executed early, and " +
      "flagged/seed/source-ineligible records earn no gate N. " +
      "Locked is not resolved; resolved N remains 0 and no " +
      "rating is awarded (3.8/5 frozen).",
  };
}

/* Validate executed checks for January accounting. Documented +
 * flagged locked records go through the B27 batch validator
 * unchanged (early/incomplete/uncited-void/duplicate/future/
 * selective-exclusion refusals); gate N is then overlaid so only
 * documented binary acceptances count. Seed/source-ineligible/
 * owner-excluded checks are refused for gate N outright here —
 * they are accounted through their own owner-decision routes,
 * never through this gate path. */
function validateJanuaryChecks(records, checks, opts) {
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
  /* Sanitize any raw id embedded by the B27 batch (e.g. its
   * missing-due warning) to idHash form before output. */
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
    b37FirstDecisionDeadline: B37_FIRST_DECISION_DEADLINE,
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
  VERSION, B37_FIRST_DECISION_DEADLINE, CATEGORIES,
  SOURCE_OF_TRUTH_BY_CATEGORY, COMPLETENESS_RULES,
  buildJanuaryReadiness, validateJanuaryChecks, idHash,
};

/* CLI (offline, reads only the named file, prints metadata-only
 * JSON; proposition/source text is never printed):
 *   node tools/january-resolution-readiness.js readiness <in.json>
 *     input: {records, asOf, flaggedIds, expectedFlaggedCount?}
 *   node tools/january-resolution-readiness.js validate <in.json>
 *     input: {records, checks, asOf, flaggedIds,
 *             expectedFlaggedCount?}
 * Exit 0 only when ok (and, for validate, complete); 1 when
 * refused/incomplete; 2 on usage/parse errors. */
if (require.main === module) {
  const fs = require("node:fs");
  const args = process.argv.slice(2);
  if (args.length !== 2 ||
      ["readiness", "validate"].indexOf(args[0]) < 0) {
    console.error("usage: node tools/january-resolution-" +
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
    ? buildJanuaryReadiness(parsed.records, parsed)
    : validateJanuaryChecks(parsed.records, parsed.checks, parsed);
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  process.exit(out.ok && (args[0] === "readiness" || out.complete)
    ? 0 : 1);
}
