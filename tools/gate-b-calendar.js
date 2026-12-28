"use strict";
/* ApexVoidX B35 (B40 arithmetic refresh): Gate B readiness/calendar
 * (pure Node, read-only,
 * deterministic, fail-closed).
 *
 * Computes, from supplied ledger record METADATA only (ids, dates,
 * eligibility/scorable flags, resolution state), the exact Jan-Jun
 * 2027 due calendar for gate20/gate50 under BOTH seed scenarios:
 *
 *   seedsExcludedOrRefused       countable = scorable records only.
 *                                Refused-undecided eligible seeds,
 *                                owner-excluded and source-ineligible
 *                                records never count. This is the
 *                                only scenario that exists today
 *                                while the B33/B34 owner decision is
 *                                unrecorded (silence = refusal).
 *   seedsOwnerDecidedCountable   HYPOTHETICAL upper bound: scorable
 *                                plus refused-undecided eligible
 *                                records whose deadline is still
 *                                after `asOf` (a valid prospective
 *                                owner decision must precede the
 *                                deadline, B33/B34; an undecided
 *                                record at/past its deadline can no
 *                                longer become countable and drops
 *                                out of this scenario too).
 *                                Source-ineligible (brierEligible:
 *                                false) and owner-excluded records
 *                                never count under either scenario.
 *
 * Definitions, fixed here so prose cannot drift from arithmetic:
 *   - Monthly due counts bucket by DEADLINE month (UTC), never by
 *     check month. `checkAt`, when supplied, only feeds the separate
 *     earliest-Nth-checkable date (max(deadline, checkAt)); the two
 *     bases are reported side by side and never mixed. (B32's
 *     published monthly Feb 9 / Mar 10 mixes the bases; see
 *     docs/gate-b-calendar-b35.md.)
 *   - gate20 window = due on/before 2027-03-17 (UTC day inclusive);
 *     gate20 void buffer = effective supply in that window - 20.
 *   - gate50 window = due Jan-Jun 2027; void buffer = effective
 *     supply in that window - 50. Buffers are signed; a negative
 *     buffer is a shortfall, reported as such, never clamped to 0
 *     in the buffer field.
 *   - Effective supply excludes known void/tie records: voids and
 *     ties never inflate supply or resolved N. Resolved records
 *     (outcome true/false with a resolvedAt on/before asOf) count
 *     toward resolved N and remain in effective supply; unresolved
 *     records are supply, not resolutions. Locked != resolved !=
 *     beating-comparator != independent: this tool assesses dates
 *     and counts only, never calibration, edge or rating (3.8/5
 *     frozen; frozen grader/scoring untouched).
 *   - Earliest Nth due/checkable assumes 0 further voids/ties among
 *     the first N effective records. Each additional void/tie moves
 *     the Nth date to the next effective record's date.
 *
 * Fail-closed: malformed records, duplicate ids, unknown or
 * conflicting classification flags, unparseable/impossible dates,
 * a lock dated on/after its deadline, a lock or resolution dated
 * after `asOf` (a backdated snapshot claiming records that did not
 * exist yet), a future-dated `asOf`, or a resolved/void/tie record
 * with no resolvedAt all throw. No partial calendar is emitted:
 * nothing is countable out of a failed run.
 *
 * Content discipline: proposition/claim/subject/evidence text is
 * never read and never printed. The only fields read are id,
 * deadline/dueAt, lockedAt/gradedAt, checkAt, resolvedAt, status,
 * outcome, resolution, category, scorable, eligible, brierEligible,
 * ownerExcluded, and (only to derive the scorable flag for the
 * prediction-ledger schema, which carries no flag) the presence/
 * type of comparatorProbability, tieRule and voidRule. Reports
 * carry counts and dates only.
 *
 * Usage: node tools/gate-b-calendar.js --as-of <ISO instant>
 *          <records.json> [more...]
 * Records files: a JSON array, or an object with a `records` or
 * `predictions` array (both ledger schemas). --as-of is required:
 * a calendar without a stated snapshot instant is not reproducible.
 * Exit 0 on a computed calendar, 1 on refusal.
 */
const fs = require("node:fs");
const path = require("node:path");

const MONTHS = ["2027-01", "2027-02", "2027-03", "2027-04",
  "2027-05", "2027-06"];
const WINDOW_START = Date.parse("2027-01-01T00:00:00Z");
const WINDOW_END = Date.parse("2027-07-01T00:00:00Z"); // exclusive
const GATE20_WINDOW_END = Date.parse("2027-03-18T00:00:00Z"); // excl.
const CATEGORIES = ["scorable", "refused-undecided",
  "source-ineligible", "owner-excluded"];
const CATEGORY_ALIASES = { refused: "refused-undecided",
  ineligible: "source-ineligible", excluded: "owner-excluded" };

function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function refuse(message) {
  const err = new Error("gate-b-calendar refused: " + message);
  err.code = "GATE_B_CALENDAR_REFUSED";
  throw err;
}

/* Strict ISO instant: date-only is UTC midnight; a time must carry
 * Z or an explicit offset (a bare local time would make the result
 * timezone-dependent). Impossible dates (2027-02-30) are refused,
 * never rolled over. Returns epoch ms or null. */
function parseIsoStrict(s) {
  if (typeof s !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:?\d{2}))?$/
    .exec(s);
  if (!m) return null;
  const [, y, mo, d, hh, mm, ss, frac, zone] = m;
  const year = +y, month = +mo, day = +d;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year ||
      probe.getUTCMonth() !== month - 1 ||
      probe.getUTCDate() !== day) return null;
  if (hh !== undefined &&
      (+hh > 23 || +mm > 59 || (ss !== undefined && +ss > 59)))
    return null;
  const ms = Date.parse(s);
  return isNaN(ms) ? null : ms;
}
function iso(ms) { return new Date(ms).toISOString(); }
function monthKey(ms) { return iso(ms).slice(0, 7); }

/* Classification from metadata flags only. Explicit `category`
 * wins only when it agrees with every flag present; any conflict
 * or unknown shape is refused rather than guessed. */
function classify(record, id) {
  for (const flag of ["scorable", "eligible", "brierEligible",
      "ownerExcluded"]) {
    if (record[flag] !== undefined &&
        typeof record[flag] !== "boolean")
      refuse("record " + id + ": flag " + flag + " must be boolean");
  }
  let explicit = null;
  if (record.category !== undefined) {
    if (typeof record.category !== "string")
      refuse("record " + id + ": category must be a string");
    explicit = CATEGORY_ALIASES[record.category] || record.category;
    if (!CATEGORIES.includes(explicit))
      refuse("record " + id + ": unknown category " +
        JSON.stringify(record.category));
  }
  const completeLockedFields =
    typeof record.comparatorProbability === "number" &&
    isFinite(record.comparatorProbability) &&
    typeof record.tieRule === "string" && record.tieRule.trim() !== "" &&
    typeof record.voidRule === "string" && record.voidRule.trim() !== "";
  let derived = null;
  if (record.brierEligible === false) derived = "source-ineligible";
  else if (record.ownerExcluded === true) derived = "owner-excluded";
  else if (record.scorable === true) derived = "scorable";
  else if (record.scorable === false &&
      (record.eligible === true || record.brierEligible === true))
    derived = "refused-undecided";
  else if (record.scorable === undefined &&
      record.eligible === undefined &&
      record.brierEligible === undefined &&
      record.ownerExcluded === undefined &&
      completeLockedFields)
    derived = "scorable"; // prediction-ledger schema: no flag
  else if (record.brierEligible === true && !completeLockedFields)
    derived = "refused-undecided"; // resolution-ledger seed shape
  if (explicit && derived && explicit !== derived)
    refuse("record " + id + ": category " + explicit +
      " conflicts with flags deriving " + derived);
  const category = explicit || derived;
  if (!category)
    refuse("record " + id + ": eligibility/scorable classification " +
      "unknown; refused (supply explicit category or flags)");
  if (category === "scorable" &&
      (record.brierEligible === false || record.eligible === false ||
       record.scorable === false || record.ownerExcluded === true))
    refuse("record " + id + ": scorable conflicts with its flags");
  if (category === "refused-undecided" &&
      (record.brierEligible === false || record.eligible === false ||
       record.scorable === true))
    refuse("record " + id + ": refused-undecided conflicts with flags");
  if (category === "source-ineligible" &&
      (record.brierEligible === true || record.scorable === true))
    refuse("record " + id + ": source-ineligible conflicts with flags");
  if (category === "owner-excluded" && record.scorable === true)
    refuse("record " + id + ": owner-excluded conflicts with flags");
  return category;
}

/* Resolution state from metadata only. Any disagreement between
 * resolution/outcome/status is refused; void/tie is its own state
 * and can never be read as resolved. */
function resolutionOf(record, id) {
  const seen = new Set();
  if (record.resolution !== undefined) {
    if (!["unresolved", "resolved", "void", "tie"]
        .includes(record.resolution))
      refuse("record " + id + ": unknown resolution " +
        JSON.stringify(record.resolution));
    seen.add(record.resolution);
  }
  if (record.outcome !== undefined && record.outcome !== null) {
    if (record.outcome === true || record.outcome === false)
      seen.add("resolved");
    else if (record.outcome === "void" || record.outcome === "tie")
      seen.add(record.outcome);
    else refuse("record " + id + ": unknown outcome value");
  }
  if (record.status !== undefined) {
    const map = { locked: "unresolved", pending: "unresolved",
      unresolved: "unresolved", resolved: "resolved",
      void: "void", tie: "tie" };
    if (!(record.status in map))
      refuse("record " + id + ": unknown status " +
        JSON.stringify(record.status));
    seen.add(map[record.status]);
  }
  if (seen.size > 1)
    refuse("record " + id + ": conflicting resolution fields (" +
      [...seen].sort().join(", ") + ")");
  return seen.size === 1 ? [...seen][0] : "unresolved";
}

function normalizeRecord(record, asOfMs) {
  if (!plainObject(record))
    refuse("every record must be an object");
  const id = record.id;
  if (typeof id !== "string" || id.trim() === "")
    refuse("every record needs a non-empty string id");
  const deadlineRaw = record.deadline !== undefined
    ? record.deadline : record.dueAt;
  if (record.deadline !== undefined && record.dueAt !== undefined &&
      record.deadline !== record.dueAt)
    refuse("record " + id + ": deadline and dueAt disagree");
  const deadlineMs = parseIsoStrict(deadlineRaw);
  if (deadlineMs === null)
    refuse("record " + id + ": missing or malformed deadline/dueAt");
  const lockedRaw = record.lockedAt !== undefined
    ? record.lockedAt : record.gradedAt;
  if (record.lockedAt !== undefined && record.gradedAt !== undefined &&
      record.lockedAt !== record.gradedAt)
    refuse("record " + id + ": lockedAt and gradedAt disagree");
  let lockedMs = null;
  if (lockedRaw !== undefined) {
    lockedMs = parseIsoStrict(lockedRaw);
    if (lockedMs === null)
      refuse("record " + id + ": malformed lockedAt/gradedAt");
    if (lockedMs >= deadlineMs)
      refuse("record " + id + ": lockedAt is on/after its deadline " +
        "(a lock cannot postdate the event it predicts; backdating refused)");
    if (lockedMs > asOfMs)
      refuse("record " + id + ": lockedAt is after asOf " +
        "(backdated snapshot: the record did not exist at asOf)");
  }
  let checkMs = null;
  if (record.checkAt !== undefined && record.checkAt !== null) {
    checkMs = parseIsoStrict(record.checkAt);
    if (checkMs === null)
      refuse("record " + id + ": malformed checkAt");
  }
  const resolution = resolutionOf(record, id);
  let resolvedMs = null;
  if (record.resolvedAt !== undefined && record.resolvedAt !== null) {
    resolvedMs = parseIsoStrict(record.resolvedAt);
    if (resolvedMs === null)
      refuse("record " + id + ": malformed resolvedAt");
  }
  if (resolution !== "unresolved") {
    if (resolvedMs === null)
      refuse("record " + id + ": " + resolution +
        " record carries no resolvedAt; resolved N cannot be " +
        "stated honestly without it");
    if (resolvedMs > asOfMs)
      refuse("record " + id + ": resolvedAt is after asOf " +
        "(backdated snapshot)");
    if (lockedMs !== null && resolvedMs < lockedMs)
      refuse("record " + id + ": resolvedAt precedes lockedAt");
  } else if (resolvedMs !== null) {
    refuse("record " + id + ": unresolved record carries resolvedAt");
  }
  return { id, category: classify(record, id), deadlineMs,
    checkableMs: Math.max(deadlineMs, checkMs === null
      ? deadlineMs : checkMs),
    lockedMs, resolution };
}

function scenario(records, countable, asOfMs, extra) {
  const gross = records.filter(countable);
  const effective = gross.filter((r) =>
    r.resolution !== "void" && r.resolution !== "tie");
  const inWindow = (r) => r.deadlineMs >= WINDOW_START &&
    r.deadlineMs < WINDOW_END;
  const monthlyDue = {}, monthlyEffectiveSupply = {},
    cumulativeEffectiveSupply = {};
  let running = 0;
  for (const m of MONTHS) {
    monthlyDue[m] = gross.filter((r) =>
      inWindow(r) && monthKey(r.deadlineMs) === m).length;
    monthlyEffectiveSupply[m] = effective.filter((r) =>
      inWindow(r) && monthKey(r.deadlineMs) === m).length;
    running += monthlyEffectiveSupply[m];
    cumulativeEffectiveSupply[m] = running;
  }
  const byDue = effective.slice()
    .sort((a, b) => a.deadlineMs - b.deadlineMs);
  const byCheckable = effective.slice()
    .sort((a, b) => a.checkableMs - b.checkableMs);
  const nth = (list, n, key) =>
    list.length >= n ? iso(list[n - 1][key]) : null;
  const resolvedN = effective
    .filter((r) => r.resolution === "resolved").length;
  const gate = (target, supplyInWindow) => ({
    target,
    supplyInWindow,
    voidBuffer: supplyInWindow - target,
    shortfall: Math.max(0, target - supplyInWindow),
    earliestNthDue: nth(byDue, target, "deadlineMs"),
    earliestNthCheckable: nth(byCheckable, target, "checkableMs"),
    resolvedN,
    remainingToTarget: Math.max(0, target - resolvedN),
    resolvedTargetMet: resolvedN >= target,
  });
  const gate20Supply = effective.filter((r) =>
    r.deadlineMs >= WINDOW_START &&
    r.deadlineMs < GATE20_WINDOW_END).length;
  return Object.assign({
    monthlyDue,
    monthlyEffectiveSupply,
    cumulativeEffectiveSupply,
    totalDueJanJun2027: gross.filter(inWindow).length,
    effectiveSupplyJanJun2027: effective.filter(inWindow).length,
    dueOnOrBefore2027_03_17: gross.filter((r) =>
      r.deadlineMs >= WINDOW_START &&
      r.deadlineMs < GATE20_WINDOW_END).length,
    effectiveSupplyOnOrBefore2027_03_17: gate20Supply,
    countableTotal: gross.length,
    countableOutsideJanJun2027: gross.filter((r) =>
      !inWindow(r)).length,
    resolvedN,
    voidTieExcludedFromSupply: gross.length - effective.length,
    voidTieOutsideJanJun2027: gross.filter((r) => !inWindow(r) &&
      (r.resolution === "void" || r.resolution === "tie")).length,
    overdueUnresolved: effective.filter((r) =>
      r.resolution === "unresolved" && r.deadlineMs <= asOfMs).length,
    gate20: gate(20, gate20Supply),
    gate50: gate(50, effective.filter(inWindow).length),
  }, extra || {});
}

/* B40 fail-closed arithmetic invariants: a partition or scenario
 * whose own numbers do not reconcile is refused, never emitted.
 * Exported so tests can prove the refusal path directly. */
function assertPartitionArithmetic(partition) {
  const fields = ["total", "scorable", "refusedUndecided",
    "sourceIneligible", "ownerExcluded", "eligible"];
  for (const f of fields)
    if (!Number.isInteger(partition[f]) || partition[f] < 0)
      refuse("partition." + f + " must be a non-negative integer");
  if (partition.scorable + partition.refusedUndecided +
      partition.sourceIneligible + partition.ownerExcluded !==
      partition.total)
    refuse("partition does not sum to total (" +
      partition.scorable + "+" + partition.refusedUndecided + "+" +
      partition.sourceIneligible + "+" + partition.ownerExcluded +
      " != " + partition.total + ")");
  if (partition.eligible !== partition.scorable +
      partition.refusedUndecided + partition.ownerExcluded)
    refuse("partition.eligible does not equal scorable + " +
      "refusedUndecided + ownerExcluded");
  if (partition.eligible > partition.total)
    refuse("partition.eligible exceeds total");
  return true;
}
function assertScenarioArithmetic(sc) {
  const monthlySum = MONTHS.reduce((a, m) => a + sc.monthlyDue[m], 0);
  if (monthlySum !== sc.totalDueJanJun2027)
    refuse("scenario monthlyDue does not sum to totalDueJanJun2027");
  const effSum = MONTHS.reduce((a, m) =>
    a + sc.monthlyEffectiveSupply[m], 0);
  if (effSum !== sc.effectiveSupplyJanJun2027 ||
      sc.cumulativeEffectiveSupply["2027-06"] !==
        sc.effectiveSupplyJanJun2027)
    refuse("scenario effective supply does not reconcile " +
      "(monthly/cumulative/total disagree)");
  let running = 0;
  for (const m of MONTHS) {
    running += sc.monthlyEffectiveSupply[m];
    if (sc.cumulativeEffectiveSupply[m] !== running)
      refuse("scenario cumulativeEffectiveSupply[" + m +
        "] is inconsistent");
    if (sc.monthlyEffectiveSupply[m] > sc.monthlyDue[m])
      refuse("effective supply exceeds due in " + m +
        " (voids/ties must never inflate supply)");
  }
  if (sc.effectiveSupplyJanJun2027 > sc.totalDueJanJun2027 ||
      sc.voidTieExcludedFromSupply !==
        (sc.totalDueJanJun2027 - sc.effectiveSupplyJanJun2027) +
          sc.voidTieOutsideJanJun2027)
    refuse("scenario void/tie exclusion arithmetic inconsistent");
  if (sc.effectiveSupplyOnOrBefore2027_03_17 >
      sc.effectiveSupplyJanJun2027)
    refuse("gate20-window supply exceeds Jan-Jun supply");
  for (const [gate, supply] of [[sc.gate20,
      sc.effectiveSupplyOnOrBefore2027_03_17],
      [sc.gate50, sc.effectiveSupplyJanJun2027]]) {
    if (gate.supplyInWindow !== supply ||
        gate.voidBuffer !== supply - gate.target ||
        gate.shortfall !== Math.max(0, gate.target - supply))
      refuse("gate buffer arithmetic inconsistent for target " +
        gate.target);
    if (gate.resolvedN > sc.effectiveSupplyJanJun2027 +
        sc.countableOutsideJanJun2027 -
        sc.voidTieOutsideJanJun2027)
      refuse("resolved N exceeds effective supply (locked != " +
        "resolved; voids never inflate N)");
    if (gate.remainingToTarget !==
        Math.max(0, gate.target - gate.resolvedN) ||
        gate.resolvedTargetMet !== (gate.resolvedN >= gate.target))
      refuse("gate resolved-N arithmetic inconsistent");
  }
  return true;
}

function computeGateBCalendar(records, opts) {
  opts = opts || {};
  if (!Array.isArray(records) || records.length === 0)
    refuse("a non-empty records array is required");
  const asOfMs = parseIsoStrict(opts.asOf);
  if (asOfMs === null)
    refuse("opts.asOf must be a strict ISO instant " +
      "(the snapshot date is part of the result)");
  if (opts.now !== undefined) {
    const nowMs = parseIsoStrict(opts.now);
    if (nowMs === null) refuse("opts.now must be a strict ISO instant");
    if (asOfMs > nowMs)
      refuse("asOf is future-dated relative to now; refused");
  }
  const seen = new Set();
  const normalized = records.map((record) => {
    const r = normalizeRecord(record, asOfMs);
    if (seen.has(r.id)) refuse("duplicate record id " + r.id);
    seen.add(r.id);
    return r;
  });
  const count = (cat) =>
    normalized.filter((r) => r.category === cat).length;
  const partition = {
    total: normalized.length,
    scorable: count("scorable"),
    refusedUndecided: count("refused-undecided"),
    sourceIneligible: count("source-ineligible"),
    ownerExcluded: count("owner-excluded"),
  };
  partition.eligible = partition.scorable +
    partition.refusedUndecided + partition.ownerExcluded;
  partition.sumsToTotal = partition.scorable +
    partition.refusedUndecided + partition.sourceIneligible +
    partition.ownerExcluded === partition.total;
  assertPartitionArithmetic(partition);
  if (!partition.sumsToTotal)
    refuse("internal partition does not sum to total");
  const nonCountable = normalized.filter((r) =>
    r.category === "source-ineligible" ||
    r.category === "owner-excluded");
  const report = {
    ok: true,
    asOf: iso(asOfMs),
    window: {
      months: MONTHS.slice(),
      janJun2027: "[2027-01-01T00:00:00Z, 2027-07-01T00:00:00Z)",
      gate20Window: "due on/before 2027-03-17 (UTC)",
      monthlyBasis: "deadline month (UTC); checkAt never buckets",
    },
    partition,
    resolved: {
      resolvedNScorable: normalized.filter((r) =>
        r.category === "scorable" && r.resolution === "resolved").length,
      voidTieNScorable: normalized.filter((r) =>
        r.category === "scorable" &&
        (r.resolution === "void" || r.resolution === "tie")).length,
      resolvedRefusedUndecided: normalized.filter((r) =>
        r.category === "refused-undecided" &&
        r.resolution === "resolved").length,
      resolvedNeverCountable: nonCountable.filter((r) =>
        r.resolution === "resolved").length,
      voidTieNeverCountable: nonCountable.filter((r) =>
        r.resolution === "void" || r.resolution === "tie").length,
      note: "resolved N counts scorable outcome true/false only; " +
        "void/tie never inflate N; locked != resolved != " +
        "beating-comparator != independent",
    },
    scenarios: {
      seedsExcludedOrRefused: scenario(normalized,
        (r) => r.category === "scorable", asOfMs, {
          label: "seeds excluded / refused-undecided (countable today)",
          hypothetical: false,
          countableCategories: ["scorable"],
        }),
      seedsOwnerDecidedCountable: scenario(normalized,
        (r) => r.category === "scorable" ||
          (r.category === "refused-undecided" &&
           r.deadlineMs > asOfMs), asOfMs, {
          label: "seeds owner-decided countable (HYPOTHETICAL)",
          hypothetical: true,
          countableCategories: ["scorable",
            "refused-undecided (deadline after asOf only)"],
          refusedCounted: normalized.filter((r) =>
            r.category === "refused-undecided" &&
            r.deadlineMs > asOfMs).length,
          refusedExpiredNotCountable: normalized.filter((r) =>
            r.category === "refused-undecided" &&
            r.deadlineMs <= asOfMs).length,
          conditions: [
            "requires a valid recorded owner decision " +
              "(prospective-comparator or fixed-0.50, B33/B34) " +
              "before each counted seed's deadline; none is " +
              "recorded by this tool",
            "source-ineligible and owner-excluded records never " +
              "count, under either scenario",
          ],
        }),
    },
    notes: [
      "earliest Nth dates assume 0 further voids/ties among the " +
        "first N effective records",
      "this calendar proves no prediction accurate, executes no " +
        "check, meets no gate and moves no rating (3.8/5 frozen)",
    ],
  };
  for (const sc of Object.values(report.scenarios))
    assertScenarioArithmetic(sc);
  return report;
}

function readRecordsFile(file) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    refuse(path.basename(file) + ": unreadable or malformed JSON");
  }
  const records = Array.isArray(data) ? data
    : plainObject(data) && Array.isArray(data.records) ? data.records
    : plainObject(data) && Array.isArray(data.predictions)
      ? data.predictions : null;
  if (!records || records.length === 0)
    refuse(path.basename(file) +
      ": no non-empty records/predictions array");
  return records;
}

function main(argv) {
  const args = argv.slice(2);
  let asOf = null;
  const files = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--as-of") {
      asOf = args[++i];
      if (!asOf) {
        console.error("gate-b-calendar: --as-of needs an ISO instant");
        return 1;
      }
    } else if (args[i] === "--help" || args[i] === "-h") {
      console.log("Usage: node tools/gate-b-calendar.js " +
        "--as-of <ISO instant> <records.json> [more...]");
      return 0;
    } else {
      files.push(args[i]);
    }
  }
  try {
    if (!asOf)
      refuse("--as-of <ISO instant> is required");
    if (files.length === 0)
      refuse("at least one records file is required");
    const records = files.flatMap(readRecordsFile);
    const report = computeGateBCalendar(records,
      { asOf, now: new Date().toISOString() });
    console.log(JSON.stringify(report, null, 2));
    return 0;
  } catch (e) {
    console.error(e.message);
    return 1;
  }
}

if (require.main === module) process.exitCode = main(process.argv);
module.exports = { computeGateBCalendar, parseIsoStrict, MONTHS,
  assertPartitionArithmetic, assertScenarioArithmetic };
