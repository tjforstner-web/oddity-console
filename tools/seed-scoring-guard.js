"use strict";
/* ApexVoidX B33/B34: seed-scoring guard (pure Node, read-only,
 * deterministic, fail-closed).
 *
 * B31 found the Dec 17 seed records S1/S3/S4 (resolution-ledger-v1
 * schema) carry no comparatorProbability and no tie/void rules, so
 * they cannot be scored by prediction-ledger.js `scoreResolved` or
 * counted toward a "beating locked comparators" gate as they stand.
 * B34 closes the two records B33 flagged but left out of scope
 * (docs/mission003-uk-warmest-accounting-b34.md): Mission003
 * (brierEligible:true, same missing fields, due 2028) and
 * UK-warmest-2026 (brierEligible:false). This guard makes the
 * accounting mechanical instead of remembered:
 *
 *   - Eligibility is read from the record, never assumed or set by
 *     a decision. `brierEligible:false` is source-ineligible:
 *     accounted, never Brier-scorable, never gate-countable, even
 *     if comparator/tie/void fields are present; any owner
 *     decision targeting it is REFUSED (the flag is hash-bound in
 *     its source schema, and exclusion needs no decision).
 *     `brierEligible:true` is eligible. A record with no flag is
 *     eligible only when its locked fields are complete (the
 *     prediction-ledger schema, which carries no flag); an
 *     incomplete record with no flag, or a non-boolean flag, has
 *     unknown eligibility and is REFUSED — a decision cannot
 *     establish eligibility after the fact.
 *   - Every report partitions the input exactly:
 *     scorable + owner-excluded + source-ineligible + refused =
 *     records, with a gateAccounting block (eligible / ineligible
 *     / unknown, gate-countable now, and an upper bound after a
 *     valid owner decision). Nothing is silently omitted and no
 *     ineligible record can inflate gate supply.
 *
 *   - A record whose locked fields already carry a comparator
 *     probability in [0.02, 0.98] (the validateDraft band) plus
 *     substantive tieRule and voidRule strings is scorable as-is.
 *     An owner decision targeting such a record is REFUSED: locked
 *     fields govern, and a later decision must never override a
 *     locked comparator/rule or post-hoc exclude a complete record.
 *   - A record missing any of those fields is REFUSED for Brier /
 *     comparator-gate scoring unless a recorded owner decision
 *     covers it. Accepted decision options (docs/
 *     seed-scoring-decision-b33.md):
 *       "exclude"               -> accounted, never Brier-scorable;
 *       "prospective-comparator"-> decision supplies comparator +
 *                                  tie/void rules, locked now,
 *                                  before the deadline, disclosed
 *                                  as prospective (not original);
 *       "fixed-0.50"            -> comparator fixed at exactly 0.5,
 *                                  decision supplies tie/void
 *                                  rules and the strawman caveat
 *                                  disclosure.
 *   - Every decision must name decidedBy "owner", a parseable
 *     decidedAt that is not future-dated and is strictly before
 *     the record deadline (deadline || dueAt), and a substantive
 *     disclosure. A decision recorded on/after the deadline is
 *     refused: by then the outcome may be known, and no rule may
 *     be reconstructed after the fact. A decision may fill only
 *     missing fields; supplying a different value for a field the
 *     record already carries is an override attempt and refused.
 *   - Duplicate record ids, duplicate decisions, decisions for
 *     unknown ids, and malformed input are refused/thrown, never
 *     silently ignored. Nothing countable comes out of a failed
 *     guard run: ok is false if any record is refused.
 *
 * Content discipline: proposition/claim text is never read for the
 * report and never printed. Reports carry ids, missing-field
 * names, options, dates and error strings only.
 *
 * This tool scores nothing, resolves nothing, locks nothing and
 * awards no rating (3.8/5 frozen; frozen grader untouched).
 *
 * Usage: node tools/seed-scoring-guard.js [--decision <file.json>]
 *          <records.json> [more...]
 * Records files: a JSON array, or an object with a `records` or
 * `predictions` array (both ledger schemas). Decision file: an
 * object with a `decisions` array, or an id -> decision map.
 * Exit 0 only when every record is scorable, owner-excluded or
 * source-ineligible (i.e. accounted; none refused).
 */
const fs = require("node:fs");
const path = require("node:path");

const OPTIONS = ["exclude", "prospective-comparator", "fixed-0.50"];
const COMPARATOR_MIN = 0.02;
const COMPARATOR_MAX = 0.98;

function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function isDate(s) {
  return typeof s === "string" && !isNaN(Date.parse(s));
}
function substantive(s, min) {
  return typeof s === "string" && s.trim().length >= (min || 8);
}
function validComparator(v) {
  return typeof v === "number" && isFinite(v) &&
    v >= COMPARATOR_MIN && v <= COMPARATOR_MAX;
}

/* Which scoring fields a record itself carries. A field present but
 * invalid (comparator out of band, rule too short) counts as
 * missing AND is named, so a decision cannot quietly paper over a
 * malformed locked value: filling it is an override, refused below
 * because the record already carries a value for that field. */
function missingFields(record) {
  const missing = [];
  if (!validComparator(record.comparatorProbability))
    missing.push("comparatorProbability");
  if (!substantive(record.tieRule)) missing.push("tieRule");
  if (!substantive(record.voidRule)) missing.push("voidRule");
  return missing;
}
function carriesField(record, field) {
  return record[field] !== undefined && record[field] !== null &&
    record[field] !== "";
}
function deadlineOf(record) {
  return record.deadline || record.dueAt || null;
}

/* B34: eligibility comes from the record alone. The
 * resolution-ledger-v1 schema hash-binds an explicit boolean
 * brierEligible; the prediction-ledger schema carries no flag and
 * instead requires complete comparator/tie/void locked fields, so
 * a complete flagless record is eligible by schema. Anything else
 * (incomplete and flagless, or a non-boolean flag) is unknown and
 * fails closed: eligibility must never be inferred for an
 * incomplete record or established by a later decision. */
function eligibilityOf(record) {
  if (!plainObject(record)) return "unknown";
  if (Object.prototype.hasOwnProperty.call(record, "brierEligible")) {
    if (record.brierEligible === true) return "eligible";
    if (record.brierEligible === false) return "ineligible";
    return "unknown";
  }
  return missingFields(record).length === 0 ? "eligible" : "unknown";
}
function categoryOf(row) {
  if (row.brierScorable) return "scorable";
  if (row.basis === "owner-decision-exclude") return "owner-excluded";
  if (row.basis === "source-ineligible") return "source-ineligible";
  return "refused";
}

function assessRecord(record, decision, opts) {
  opts = opts || {};
  const nowMs = opts.now ? Date.parse(opts.now) : Date.now();
  const id = record && typeof record.id === "string" ? record.id : null;
  const base = { id, missing: [], option: null, basis: null,
    eligibility: "unknown", category: "refused", deadline: null,
    brierScorable: false, accounted: false, errors: [] };
  if (!plainObject(record) || !id) {
    base.errors.push("record is not an object with a string id");
    return base;
  }
  base.missing = missingFields(record);
  base.eligibility = eligibilityOf(record);
  base.deadline = deadlineOf(record);
  const complete = base.missing.length === 0;
  const finish = () => { base.category = categoryOf(base); return base; };

  /* B34: source-ineligible records are accounted as they stand.
   * No decision is needed to exclude them and none may make them
   * scorable: brierEligible is part of the locked record. */
  if (base.eligibility === "ineligible") {
    if (decision) {
      base.option = plainObject(decision) &&
        typeof decision.option === "string" ? decision.option : null;
      base.errors.push("record is brierEligible:false in its source " +
        "ledger; owner decision refused (source-ineligible records " +
        "are accounted non-gate and can never be made Brier-scorable)");
      return finish();
    }
    base.basis = "source-ineligible";
    base.accounted = true; /* brierScorable stays false */
    return finish();
  }
  if (base.eligibility === "unknown") {
    base.option = plainObject(decision) &&
      typeof decision.option === "string" ? decision.option : null;
    base.errors.push("brier eligibility unknown (incomplete record " +
      "with no boolean brierEligible flag); resolution scoring " +
      "refused and no owner decision can establish eligibility " +
      "after the fact");
    return finish();
  }

  if (!decision) {
    if (complete) {
      base.basis = "locked-fields";
      base.brierScorable = true;
      base.accounted = true;
    } else {
      base.errors.push("missing " + base.missing.join(", ") +
        " and no owner decision recorded; resolution scoring refused");
    }
    return finish();
  }

  if (!plainObject(decision)) {
    base.errors.push("owner decision is not an object");
    return finish();
  }
  base.option = typeof decision.option === "string" ? decision.option : null;
  if (complete) {
    base.errors.push("record already carries comparator/tie/void locked " +
      "fields; owner decision refused (locked fields govern, no override " +
      "or post-hoc exclusion)");
    return finish();
  }
  if (!OPTIONS.includes(decision.option))
    base.errors.push("decision option must be one of " + OPTIONS.join(", "));
  if (decision.decidedBy !== "owner")
    base.errors.push("decision decidedBy must be \"owner\" (agent-entered " +
      "judgement is not an owner decision)");
  if (!isDate(decision.decidedAt)) {
    base.errors.push("decision decidedAt must be a parseable date/time");
  } else {
    if (Date.parse(decision.decidedAt) > nowMs)
      base.errors.push("decision decidedAt is future-dated; refused");
    const deadline = deadlineOf(record);
    if (!isDate(deadline))
      base.errors.push("record carries no parseable deadline/dueAt; " +
        "a prospective decision cannot be shown to precede resolution");
    else if (Date.parse(decision.decidedAt) >= Date.parse(deadline))
      base.errors.push("decision decidedAt is on/after the record " +
        "deadline; rules must be fixed before resolution, never " +
        "reconstructed after");
  }
  if (!substantive(decision.disclosure, 20))
    base.errors.push("decision disclosure must be a substantive string " +
      "(>=20 chars) stating the basis is not the original lock");

  /* B34: eligibility is part of the locked record; a decision
   * must never set or flip it. */
  if (decision.brierEligible !== undefined)
    base.errors.push("decision must not set brierEligible; eligibility " +
      "is fixed by the locked record and cannot be changed by decision");

  /* A decision fills missing fields only. Supplying a different
   * value for a field the record already carries is an override. */
  for (const field of ["comparatorProbability", "tieRule", "voidRule"]) {
    if (decision[field] === undefined) continue;
    if (carriesField(record, field) && decision[field] !== record[field])
      base.errors.push("decision would override locked " + field +
        "; refused");
  }

  if (decision.option === "exclude") {
    if (base.errors.length === 0) {
      base.basis = "owner-decision-exclude";
      base.accounted = true; /* brierScorable stays false */
    }
    return finish();
  }
  if (decision.option === "prospective-comparator") {
    if (base.missing.includes("comparatorProbability") &&
        !validComparator(decision.comparatorProbability))
      base.errors.push("prospective-comparator decision must supply " +
        "comparatorProbability in [0.02, 0.98]");
    if (!substantive(decision.comparatorDerivation, 20))
      base.errors.push("prospective-comparator decision must record a " +
        "substantive comparatorDerivation (externally anchored source, " +
        "not a discretionary number)");
  }
  if (decision.option === "fixed-0.50") {
    if (decision.comparatorProbability !== undefined &&
        decision.comparatorProbability !== 0.5)
      base.errors.push("fixed-0.50 decision comparator must be exactly 0.5");
    if (carriesField(record, "comparatorProbability") &&
        record.comparatorProbability !== 0.5)
      base.errors.push("record already carries a non-0.5 comparator; " +
        "fixed-0.50 refused");
  }
  if (decision.option === "prospective-comparator" ||
      decision.option === "fixed-0.50") {
    for (const field of ["tieRule", "voidRule"]) {
      if (base.missing.includes(field) && !substantive(decision[field]))
        base.errors.push(decision.option + " decision must supply a " +
          "substantive " + field + " (missing in the locked record)");
    }
    if (base.errors.length === 0) {
      base.basis = "owner-decision-" + decision.option;
      base.brierScorable = true;
      base.accounted = true;
      base.effectiveComparator = decision.option === "fixed-0.50"
        ? 0.5 : decision.comparatorProbability;
    }
  }
  return finish();
}

function normalizeDecisions(decisions) {
  if (decisions === undefined || decisions === null) return new Map();
  const list = Array.isArray(decisions)
    ? decisions
    : plainObject(decisions) && Array.isArray(decisions.decisions)
      ? decisions.decisions
      : plainObject(decisions)
        ? Object.entries(decisions).map(([id, d]) =>
            plainObject(d) ? Object.assign({ id }, d) : d)
        : null;
  if (!list) throw new Error(
    "seed-scoring-guard refused decisions: expected an array, " +
    "{decisions:[...]}, or an id -> decision map");
  const map = new Map();
  for (const d of list) {
    if (!plainObject(d) || typeof d.id !== "string" || d.id === "")
      throw new Error(
        "seed-scoring-guard refused decisions: every decision needs a string id");
    if (map.has(d.id))
      throw new Error(
        "seed-scoring-guard refused decisions: duplicate decision for id " + d.id);
    map.set(d.id, d);
  }
  return map;
}

function guardScoring(records, decisions, opts) {
  if (!Array.isArray(records) || records.length === 0)
    throw new Error(
      "seed-scoring-guard refused records: a non-empty array is required");
  const decisionMap = normalizeDecisions(decisions);
  const seen = new Set();
  const errors = [];
  const rows = records.map((record) => {
    const id = plainObject(record) && typeof record.id === "string"
      ? record.id : null;
    if (id && seen.has(id)) {
      errors.push("duplicate record id " + id);
      return { id, missing: [], option: null, basis: null,
        eligibility: eligibilityOf(record), category: "refused",
        deadline: deadlineOf(record),
        brierScorable: false, accounted: false,
        errors: ["duplicate record id; scoring refused"] };
    }
    if (id) seen.add(id);
    return assessRecord(record, id ? decisionMap.get(id) : undefined, opts);
  });
  for (const id of decisionMap.keys())
    if (!seen.has(id))
      errors.push("decision recorded for unknown record id " + id);
  const refused = rows.filter((r) => !r.accounted);
  const byCategory = (c) => rows.filter((r) => r.category === c);
  const scorable = byCategory("scorable");
  const ownerExcluded = byCategory("owner-excluded");
  const sourceIneligible = byCategory("source-ineligible");
  const eligible = rows.filter((r) => r.eligibility === "eligible");
  const eligibleRefused = eligible.filter((r) => r.category === "refused");
  /* B34 gate arithmetic: an exact partition of the input, so no
   * record can be silently omitted from, or double-counted in,
   * gate supply. gateCountableNow is what may count toward Brier
   * N / comparator gates today; the max is only an upper bound if
   * every refused eligible record later receives a valid owner
   * prospective/fixed decision before its deadline — it is not
   * supply, and source-ineligible / owner-excluded records can
   * never enter it. */
  const gateAccounting = {
    eligible: eligible.length,
    ineligible: rows.filter((r) => r.eligibility === "ineligible").length,
    eligibilityUnknown:
      rows.filter((r) => r.eligibility === "unknown").length,
    eligibleScorable: scorable.length,
    eligibleOwnerExcluded: ownerExcluded.length,
    eligibleRefused: eligibleRefused.length,
    gateCountableNow: scorable.length,
    gateCountableMaxAfterOwnerDecision:
      scorable.length + eligibleRefused.length,
    neverGateCountable: ownerExcluded.length + sourceIneligible.length,
    partition: {
      scorable: scorable.length,
      ownerExcluded: ownerExcluded.length,
      sourceIneligible: sourceIneligible.length,
      refused: refused.length,
      total: rows.length,
      sumsToRecords: scorable.length + ownerExcluded.length +
        sourceIneligible.length + refused.length === rows.length,
    },
  };
  return {
    ok: errors.length === 0 && refused.length === 0,
    errors,
    records: rows,
    scorable: scorable.map((r) => r.id),
    excluded: ownerExcluded.map((r) => r.id),
    ineligible: sourceIneligible.map((r) => r.id),
    refused: refused.map((r) => ({ id: r.id, missing: r.missing,
      eligibility: r.eligibility, deadline: r.deadline,
      errors: r.errors })),
    counts: {
      records: rows.length,
      scorable: scorable.length,
      excluded: ownerExcluded.length,
      ineligible: sourceIneligible.length,
      refused: refused.length,
    },
    gateAccounting,
  };
}

function readRecordsFile(file) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    throw new Error("seed-scoring-guard refused " + path.basename(file) +
      ": unreadable or malformed JSON");
  }
  const records = Array.isArray(data) ? data
    : plainObject(data) && Array.isArray(data.records) ? data.records
    : plainObject(data) && Array.isArray(data.predictions)
      ? data.predictions : null;
  if (!records || records.length === 0)
    throw new Error("seed-scoring-guard refused " + path.basename(file) +
      ": no non-empty records/predictions array");
  return records;
}

function main(argv) {
  const args = argv.slice(2);
  let decisionFile = null;
  const files = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--decision") {
      decisionFile = args[++i];
      if (!decisionFile) {
        console.error("seed-scoring-guard: --decision needs a path");
        return 1;
      }
    } else if (args[i] === "--help" || args[i] === "-h") {
      console.log("Usage: node tools/seed-scoring-guard.js " +
        "[--decision <decision.json>] <records.json> [more...]");
      return 0;
    } else {
      files.push(args[i]);
    }
  }
  let report;
  try {
    if (files.length === 0)
      throw new Error("seed-scoring-guard refused: at least one records file is required");
    const records = files.flatMap(readRecordsFile);
    let decisions = null;
    if (decisionFile) {
      try {
        decisions = JSON.parse(fs.readFileSync(decisionFile, "utf8"));
      } catch (e) {
        throw new Error("seed-scoring-guard refused decision file: " +
          "unreadable or malformed JSON");
      }
    }
    report = guardScoring(records, decisions);
  } catch (e) {
    console.error(e.message);
    return 1;
  }
  console.log(JSON.stringify(report, null, 2));
  return report.ok ? 0 : 1;
}

if (require.main === module) process.exitCode = main(process.argv);
module.exports = { guardScoring, assessRecord, missingFields,
  eligibilityOf, OPTIONS };
