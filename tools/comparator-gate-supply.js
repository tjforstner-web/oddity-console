"use strict";
/* ApexVoidX B38 (B40 arithmetic refresh): comparator-gate-countable
 * supply under B37 Option A
 * (pure Node, read-only, deterministic, fail-closed).
 *
 * B36 found 5 earliest locked records with comparator exactly 0.50
 * and no documented derivation/type; B37 recommends Option A
 * (exclude-from-comparator-gate) unless genuinely contemporaneous
 * evidence exists, with Option C (disclosed fixed-0.50 strawman)
 * never earning gate credit. The owner decision is UNRECORDED.
 * This tool computes what that choice costs: gate-countable
 * supply, Jan-Jun 2027 calendar and gate20/gate50 void buffers
 * under the full 2 x 3 scenario grid
 *
 *   seeds:    excluded/refused (today) | owner-decided countable
 *             (HYPOTHETICAL, B33/B34/B35)
 *   flagged5: excluded (B37 A, recommended / fail-closed default)
 *             | strawman-counted (B37 C, HYPOTHETICAL, never
 *               gate-countable credit)
 *             | contemporaneous-evidence (B37 B, HYPOTHETICAL,
 *               gate-countable only if a B37 sidecar validates)
 *
 * It makes NO decision, builds NO sidecar, edits NO hash-bound
 * record, scores/resolves/publishes/deploys nothing. Rating
 * remains 3.8/5 frozen; the frozen grader is untouched.
 *
 * Flagged set: supplied explicitly by the caller from the B36
 * audit (never re-derived here, never taken from a sidecar), and
 * pinnable with expectedFlaggedCount (5 for the B36 finding).
 * Every flagged id must exist and be a scorable record; a flagged
 * record whose supplied metadata shows comparatorProbability
 * other than exactly 0.50, or comparatorDocumented:true, is
 * refused, as is an unflagged scorable record whose metadata
 * shows exactly-0.50 with comparatorDocumented:false (a stale /
 * incomplete flagged set). Exclusion (Option A accounting) is
 * also the fail-closed default today and under B37 Option E
 * (do nothing): the recommended scenario is therefore the only
 * non-hypothetical one, and it records no owner decision.
 *
 * Timing, mirroring B37: a strawman acceptance or a
 * contemporaneous-evidence attestation must be decided strictly
 * before the record deadline, so in those hypothetical scenarios
 * a flagged record at/past its deadline at `asOf` drops out (a
 * valid decision is no longer possible). Exclusion never expires.
 * Seeds follow B35: countable only while deadline is after asOf.
 * Source-ineligible and owner-excluded records never count under
 * any scenario. Voids/ties never inflate effective supply or
 * resolved N; resolved N reported per scenario counts only
 * gate-countable resolutions (a resolved strawman record is
 * reported separately and earns no gate progress).
 *
 * Arithmetic is delegated to tools/gate-b-calendar.js (B35), not
 * reimplemented: each scenario's countable set is relabelled
 * "scorable" in a metadata-only copy and B35 computes monthly
 * due (deadline month, UTC), cumulative effective supply,
 * buffers (signed) and earliest-Nth due/checkable dates
 * (0 further voids assumed). Internal invariants cross-check the
 * strawman/contemporaneous arithmetic against B35's own seed
 * scenarios whenever no flagged record has expired; any mismatch
 * throws rather than emitting a calendar. Original records are
 * never modified.
 *
 * Content discipline: only metadata fields are read (id, dates,
 * status/outcome/resolution, category/eligibility flags, and
 * presence/type of comparatorProbability/tieRule/voidRule plus
 * the boolean comparatorDocumented flag when supplied).
 * Proposition/claim/evidence/derivation text is stripped before
 * any computation and never printed. Output is counts, dates,
 * record ids and scenario labels only.
 *
 * Usage: node tools/comparator-gate-supply.js --as-of <ISO>
 *          --expect-flagged 5 --flagged-id <id> [--flagged-id <id>...]
 *          <records.json> [more...]
 * Exit 0 on a computed report, 1 on refusal.
 */
const fs = require("node:fs");
const path = require("node:path");
const { computeGateBCalendar, parseIsoStrict,
  assertPartitionArithmetic, assertScenarioArithmetic } =
  require("./gate-b-calendar.js");

const METADATA_FIELDS = ["id", "deadline", "dueAt", "lockedAt",
  "gradedAt", "checkAt", "resolvedAt", "status", "outcome",
  "resolution", "category", "scorable", "eligible",
  "brierEligible", "ownerExcluded", "comparatorProbability"];
const FLAG_FIELDS = ["scorable", "eligible", "brierEligible",
  "ownerExcluded"];
const MONTHS = ["2027-01", "2027-02", "2027-03", "2027-04",
  "2027-05", "2027-06"];
const WINDOW_START = Date.parse("2027-01-01T00:00:00Z");
const WINDOW_END = Date.parse("2027-07-01T00:00:00Z");
const GATE20_END = Date.parse("2027-03-18T00:00:00Z");

function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function refuse(message) {
  const err = new Error("comparator-gate-supply refused: " + message);
  err.code = "COMPARATOR_GATE_SUPPLY_REFUSED";
  throw err;
}

/* Metadata-only copy: claim/evidence/derivation text never enters
 * the computation. tieRule/voidRule reduce to presence markers,
 * which is all B35 classification reads. */
function metadataOnly(record) {
  if (!plainObject(record)) refuse("every record must be an object");
  const out = {};
  for (const field of METADATA_FIELDS)
    if (record[field] !== undefined) out[field] = record[field];
  for (const field of ["tieRule", "voidRule"])
    if (typeof record[field] === "string" &&
        record[field].trim() !== "")
      out[field] = "present";
  return out;
}

/* Category from B35 itself (single-record partition), so B38
 * classification can never drift from B35. The full-set B35 run
 * has already validated every record before this is called. */
function categoryOf(meta, opts) {
  const p = computeGateBCalendar([meta], opts).partition;
  if (p.scorable === 1) return "scorable";
  if (p.refusedUndecided === 1) return "refused-undecided";
  if (p.sourceIneligible === 1) return "source-ineligible";
  if (p.ownerExcluded === 1) return "owner-excluded";
  refuse("record " + meta.id + ": classification indeterminate");
}

/* Resolution state, read only after B35 has refused conflicting /
 * unknown resolution fields, so this cannot disagree with B35. */
function resolutionOf(meta) {
  if (meta.resolution === "void" || meta.outcome === "void" ||
      meta.status === "void") return "void";
  if (meta.resolution === "tie" || meta.outcome === "tie" ||
      meta.status === "tie") return "tie";
  if (meta.resolution === "resolved" || meta.outcome === true ||
      meta.outcome === false || meta.status === "resolved")
    return "resolved";
  return "unresolved";
}

/* B40 fail-closed arithmetic invariants for the refined partition
 * and every scenario decomposition. Exported so tests can prove
 * the refusal path directly; computeComparatorGateSupply runs
 * them before emitting any report. */
function assertSupplyArithmetic(partition, scenarios) {
  assertPartitionArithmetic(partition);
  if (partition.scorableNotFlagged +
      partition.flaggedUndocumented050 !== partition.scorable)
    refuse("refined partition inconsistent: scorableNotFlagged + " +
      "flaggedUndocumented050 != scorable");
  if (partition.scorableNotFlagged < 0 ||
      partition.flaggedUndocumented050 < 0)
    refuse("refined partition has a negative component");
  for (const sc of Object.values(scenarios)) {
    assertScenarioArithmetic(sc);
    const d = sc.decomposition;
    if (d.countableTotal !== d.documentedScorableCounted +
        d.flaggedCounted + d.seedsCounted)
      refuse("scenario decomposition does not sum to countableTotal");
    if (d.gateCountableTotal > d.countableTotal ||
        d.strawmanOnlyCounted !==
          d.countableTotal - d.gateCountableTotal)
      refuse("scenario gate-countable/strawman split inconsistent");
    if (d.flaggedCounted + d.flaggedNotCounted !==
        partition.flaggedUndocumented050)
      refuse("scenario flagged counted/not-counted does not " +
        "reconcile with the flagged set");
    if (d.seedsCounted + d.seedsNotCounted !==
        partition.refusedUndecided)
      refuse("scenario seeds counted/not-counted does not " +
        "reconcile with refused-undecided partition");
    if (d.neverCountable !== partition.sourceIneligible +
        partition.ownerExcluded)
      refuse("scenario neverCountable does not reconcile");
    if (d.documentedScorableCounted > partition.scorableNotFlagged)
      refuse("scenario counts more documented records than exist");
    if (sc.resolvedN > d.gateCountableTotal ||
        sc.resolvedNArithmeticIncludingStrawman < sc.resolvedN ||
        sc.resolvedNArithmeticIncludingStrawman > d.countableTotal)
      refuse("scenario resolved N inconsistent (locked != " +
        "resolved; strawman resolutions earn no gate credit)");
    if (sc.gate20.resolvedN !== sc.resolvedN ||
        sc.gate50.resolvedN !== sc.resolvedN)
      refuse("gate resolved N disagrees with scenario resolved N");
  }
  return true;
}

function computeComparatorGateSupply(records, opts) {
  opts = opts || {};
  if (!Array.isArray(records) || records.length === 0)
    refuse("a non-empty records array is required");
  if (!Array.isArray(opts.flaggedIds))
    refuse("opts.flaggedIds (the B36 flagged set, possibly empty) " +
      "must be supplied explicitly; it is never re-derived here");
  const flaggedIds = opts.flaggedIds;
  for (const id of flaggedIds)
    if (typeof id !== "string" || id.trim() === "")
      refuse("flaggedIds must be non-empty strings");
  if (new Set(flaggedIds).size !== flaggedIds.length)
    refuse("flaggedIds contains duplicates");
  if (opts.expectedFlaggedCount !== undefined) {
    if (!Number.isInteger(opts.expectedFlaggedCount) ||
        opts.expectedFlaggedCount < 0)
      refuse("expectedFlaggedCount must be a non-negative integer");
    if (opts.expectedFlaggedCount !== flaggedIds.length)
      refuse("flagged set size " + flaggedIds.length +
        " does not match pinned expectedFlaggedCount " +
        opts.expectedFlaggedCount);
  }
  const asOfMs = parseIsoStrict(opts.asOf);
  if (asOfMs === null)
    refuse("opts.asOf must be a strict ISO instant " +
      "(the snapshot date is part of the result)");
  const calOpts = { asOf: opts.asOf };
  if (opts.now !== undefined) calOpts.now = opts.now;

  const metas = records.map(metadataOnly);
  /* Full-set B35 run on metadata only: validates every record
   * fail-closed and supplies the base partition + seed scenarios
   * used for reconciliation invariants below. */
  const base = computeGateBCalendar(metas, calOpts);
  const flagged = new Set(flaggedIds);
  const byId = new Map();
  const enriched = records.map((record, i) => {
    const meta = metas[i];
    const deadlineMs = parseIsoStrict(
      meta.deadline !== undefined ? meta.deadline : meta.dueAt);
    const entry = {
      meta,
      id: meta.id,
      category: categoryOf(meta, calOpts),
      resolution: resolutionOf(meta),
      deadlineMs,
      isFlagged: flagged.has(meta.id),
      comparatorProbability: record.comparatorProbability,
      comparatorDocumented: record.comparatorDocumented,
    };
    byId.set(entry.id, entry);
    return entry;
  });

  for (const id of flaggedIds) {
    const entry = byId.get(id);
    if (!entry)
      refuse("flagged id " + id + " is not among the supplied records");
    if (entry.category !== "scorable")
      refuse("flagged id " + id + " is " + entry.category +
        ", not scorable; B36 flags locked scorable records only");
  }
  for (const entry of enriched) {
    if (entry.comparatorDocumented !== undefined &&
        typeof entry.comparatorDocumented !== "boolean")
      refuse("record " + entry.id +
        ": comparatorDocumented must be boolean when supplied");
    if (entry.comparatorProbability !== undefined &&
        (typeof entry.comparatorProbability !== "number" ||
         !isFinite(entry.comparatorProbability)))
      refuse("record " + entry.id +
        ": comparatorProbability must be a finite number");
    if (entry.isFlagged) {
      if (entry.comparatorProbability !== undefined &&
          entry.comparatorProbability !== 0.5)
        refuse("flagged record " + entry.id +
          ": comparatorProbability is not exactly 0.50; " +
          "flagged set does not match supplied metadata");
      if (entry.comparatorDocumented === true)
        refuse("flagged record " + entry.id +
          ": comparatorDocumented is true; flagged set is stale");
    } else if (entry.category === "scorable" &&
        entry.comparatorProbability === 0.5 &&
        entry.comparatorDocumented === false) {
      refuse("unflagged scorable record " + entry.id +
        " shows exactly-0.50 with comparatorDocumented:false; " +
        "the supplied B36 flagged set is incomplete");
    }
  }

  const flaggedEntries = enriched.filter((e) => e.isFlagged);
  const flaggedExpired = flaggedEntries
    .filter((e) => e.deadlineMs <= asOfMs);
  const partition = {
    total: base.partition.total,
    scorable: base.partition.scorable,
    scorableNotFlagged: base.partition.scorable - flaggedEntries.length,
    flaggedUndocumented050: flaggedEntries.length,
    refusedUndecided: base.partition.refusedUndecided,
    sourceIneligible: base.partition.sourceIneligible,
    ownerExcluded: base.partition.ownerExcluded,
    eligible: base.partition.eligible,
  };
  partition.sumsToTotal = partition.scorableNotFlagged +
    partition.flaggedUndocumented050 + partition.refusedUndecided +
    partition.sourceIneligible + partition.ownerExcluded ===
    partition.total;
  if (!partition.sumsToTotal)
    refuse("internal partition does not sum to total");

  const monthlyOf = (entries) => {
    const out = {};
    for (const m of MONTHS)
      out[m] = entries.filter((e) =>
        e.deadlineMs >= WINDOW_START && e.deadlineMs < WINDOW_END &&
        new Date(e.deadlineMs).toISOString().slice(0, 7) === m).length;
    return out;
  };

  /* One scenario: relabel the countable set "scorable" in a
   * metadata-only copy and let B35 do the calendar arithmetic.
   * gateCountableResolvedN counts resolutions in the
   * gate-countable subset only (strawman resolutions excluded). */
  function scenario(def) {
    const countable = enriched.filter((e) => def.countable(e));
    const gateCountable = enriched.filter((e) =>
      def.gateCountable(e));
    const relabelled = enriched.map((e) => {
      const copy = Object.assign({}, e.meta);
      for (const f of FLAG_FIELDS) delete copy[f];
      /* Locked-field presence would make B35 derive "scorable"
       * and conflict with an explicit owner-excluded label; the
       * explicit scenario category governs in this copy. */
      delete copy.comparatorProbability;
      delete copy.tieRule;
      delete copy.voidRule;
      copy.category = def.countable(e)
        ? "scorable" : "owner-excluded";
      return copy;
    });
    const cal = computeGateBCalendar(relabelled, calOpts)
      .scenarios.seedsExcludedOrRefused;
    const gateResolvedN = gateCountable
      .filter((e) => e.resolution === "resolved").length;
    const arithmeticResolvedN = countable
      .filter((e) => e.resolution === "resolved").length;
    const gate = (g) => Object.assign({}, g, {
      resolvedN: gateResolvedN,
      remainingToTarget: Math.max(0, g.target - gateResolvedN),
      resolvedTargetMet: gateResolvedN >= g.target,
    });
    return {
      label: def.label,
      hypothetical: def.hypothetical,
      supplyBasis: def.supplyBasis,
      conditions: def.conditions,
      decomposition: {
        countableTotal: countable.length,
        gateCountableTotal: gateCountable.length,
        strawmanOnlyCounted: countable.length -
          gateCountable.length,
        documentedScorableCounted: countable.filter((e) =>
          e.category === "scorable" && !e.isFlagged).length,
        flaggedCounted: countable.filter((e) => e.isFlagged).length,
        flaggedNotCounted: flaggedEntries.length -
          countable.filter((e) => e.isFlagged).length,
        seedsCounted: countable.filter((e) =>
          e.category === "refused-undecided").length,
        seedsNotCounted: partition.refusedUndecided -
          countable.filter((e) =>
            e.category === "refused-undecided").length,
        neverCountable: partition.sourceIneligible +
          partition.ownerExcluded,
      },
      monthlyDue: cal.monthlyDue,
      monthlyEffectiveSupply: cal.monthlyEffectiveSupply,
      cumulativeEffectiveSupply: cal.cumulativeEffectiveSupply,
      totalDueJanJun2027: cal.totalDueJanJun2027,
      effectiveSupplyJanJun2027: cal.effectiveSupplyJanJun2027,
      dueOnOrBefore2027_03_17: cal.dueOnOrBefore2027_03_17,
      effectiveSupplyOnOrBefore2027_03_17:
        cal.effectiveSupplyOnOrBefore2027_03_17,
      countableOutsideJanJun2027: cal.countableOutsideJanJun2027,
      countableTotal: cal.countableTotal,
      voidTieExcludedFromSupply: cal.voidTieExcludedFromSupply,
      voidTieOutsideJanJun2027: cal.voidTieOutsideJanJun2027,
      overdueUnresolved: cal.overdueUnresolved,
      resolvedN: gateResolvedN,
      resolvedNArithmeticIncludingStrawman: arithmeticResolvedN,
      gate20: gate(cal.gate20),
      gate50: gate(cal.gate50),
    };
  }

  const documented = (e) =>
    e.category === "scorable" && !e.isFlagged;
  const seedCountable = (e) =>
    e.category === "refused-undecided" && e.deadlineMs > asOfMs;
  const flaggedDecidable = (e) =>
    e.isFlagged && e.deadlineMs > asOfMs;

  const scenarios = {
    seedsExcludedFlaggedExcluded: scenario({
      label: "seeds excluded + flagged excluded " +
        "(B37 Option A recommended; fail-closed default today)",
      hypothetical: false,
      supplyBasis: "gate-countable",
      conditions: [
        "no owner decision is made or recorded by this tool; " +
          "exclusion is the fail-closed accounting while the " +
          "B37 decision is unrecorded (Option E accounts the same)",
        "flagged records still resolve and may be reported " +
          "descriptively, but earn no comparator-gate credit",
      ],
      countable: documented,
      gateCountable: documented,
    }),
    seedsExcludedFlaggedStrawman: scenario({
      label: "seeds excluded + flagged counted as disclosed " +
        "fixed-0.50 strawman (B37 Option C, HYPOTHETICAL)",
      hypothetical: true,
      supplyBasis: "strawman-inclusive-not-gate-countable",
      conditions: [
        "requires a recorded owner strawman acceptance " +
          "(B37 sidecar) strictly before each counted flagged " +
          "record's deadline; none is recorded by this tool",
        "buffers/dates are strawman-inclusive arithmetic only: " +
          "beating a coin-flip default is not comparator-gate " +
          "credit and must never be mixed with documented " +
          "comparators",
      ],
      countable: (e) => documented(e) || flaggedDecidable(e),
      gateCountable: documented,
    }),
    seedsExcludedFlaggedContemporaneous: scenario({
      label: "seeds excluded + flagged gate-countable via " +
        "contemporaneous evidence (B37 Option B, HYPOTHETICAL)",
      hypothetical: true,
      supplyBasis:
        "gate-countable-if-contemporaneous-evidence-validated",
      conditions: [
        "requires genuinely contemporaneous, preferably " +
          "independently anchored documentation per record and " +
          "a B37 sidecar validating ok:true, decided strictly " +
          "before each counted flagged record's deadline",
        "arithmetic equals the strawman scenario; only the " +
          "credit differs, and credit is an owner-policy " +
          "decision the validator does not award",
      ],
      countable: (e) => documented(e) || flaggedDecidable(e),
      gateCountable: (e) => documented(e) || flaggedDecidable(e),
    }),
    seedsCountableFlaggedExcluded: scenario({
      label: "seeds owner-decided countable (HYPOTHETICAL) + " +
        "flagged excluded (B37 Option A)",
      hypothetical: true,
      supplyBasis: "gate-countable-if-seed-decision-recorded",
      conditions: [
        "requires a valid recorded owner seed decision " +
          "(B33/B34) before each counted seed's deadline; " +
          "flagged records earn no comparator-gate credit",
      ],
      countable: (e) => documented(e) || seedCountable(e),
      gateCountable: (e) => documented(e) || seedCountable(e),
    }),
    seedsCountableFlaggedStrawman: scenario({
      label: "seeds countable + flagged strawman-counted " +
        "(both HYPOTHETICAL; maximum strawman-inclusive supply)",
      hypothetical: true,
      supplyBasis: "strawman-inclusive-not-gate-countable",
      conditions: [
        "requires both recorded owner decisions before the " +
          "respective deadlines; flagged portion still earns " +
          "no comparator-gate credit",
      ],
      countable: (e) => documented(e) || seedCountable(e) ||
        flaggedDecidable(e),
      gateCountable: (e) => documented(e) || seedCountable(e),
    }),
    seedsCountableFlaggedContemporaneous: scenario({
      label: "seeds countable + flagged contemporaneous " +
        "(both HYPOTHETICAL; maximum gate-countable supply)",
      hypothetical: true,
      supplyBasis:
        "gate-countable-if-both-decisions-and-evidence-validated",
      conditions: [
        "requires the recorded seed decision, genuinely " +
          "contemporaneous flagged evidence and a validating " +
          "B37 sidecar, all before the respective deadlines",
      ],
      countable: (e) => documented(e) || seedCountable(e) ||
        flaggedDecidable(e),
      gateCountable: (e) => documented(e) || seedCountable(e) ||
        flaggedDecidable(e),
    }),
  };

  /* Reconciliation invariants: with no flagged record expired,
   * counting the flagged set must reproduce B35's own seed
   * scenarios exactly. A mismatch is a tool bug: refuse. */
  if (flaggedExpired.length === 0) {
    const pairs = [
      [scenarios.seedsExcludedFlaggedStrawman,
        base.scenarios.seedsExcludedOrRefused],
      [scenarios.seedsCountableFlaggedStrawman,
        base.scenarios.seedsOwnerDecidedCountable],
    ];
    for (const [mine, theirs] of pairs) {
      const same = JSON.stringify(mine.monthlyDue) ===
          JSON.stringify(theirs.monthlyDue) &&
        mine.effectiveSupplyJanJun2027 ===
          theirs.effectiveSupplyJanJun2027 &&
        mine.gate20.voidBuffer === theirs.gate20.voidBuffer &&
        mine.gate50.voidBuffer === theirs.gate50.voidBuffer &&
        mine.gate20.earliestNthDue ===
          theirs.gate20.earliestNthDue &&
        mine.gate50.earliestNthDue ===
          theirs.gate50.earliestNthDue;
      if (!same)
        refuse("internal reconciliation against B35 calendar failed");
    }
  }
  const rec = scenarios.seedsExcludedFlaggedExcluded;
  for (const s of Object.values(scenarios)) {
    s.deltaVsRecommended = {
      countableTotal: s.decomposition.countableTotal -
        rec.decomposition.countableTotal,
      effectiveSupplyJanJun2027: s.effectiveSupplyJanJun2027 -
        rec.effectiveSupplyJanJun2027,
      effectiveSupplyOnOrBefore2027_03_17:
        s.effectiveSupplyOnOrBefore2027_03_17 -
        rec.effectiveSupplyOnOrBefore2027_03_17,
      gate20VoidBuffer: s.gate20.voidBuffer - rec.gate20.voidBuffer,
      gate50VoidBuffer: s.gate50.voidBuffer - rec.gate50.voidBuffer,
    };
  }

  assertSupplyArithmetic(partition, scenarios);
  return {
    ok: true,
    tool: "comparator-gate-supply-b38",
    asOf: new Date(asOfMs).toISOString(),
    window: base.window,
    partition,
    flagged: {
      count: flaggedEntries.length,
      ids: flaggedEntries.map((e) => e.id).sort(),
      deadlines: flaggedEntries
        .map((e) => ({ id: e.id,
          deadline: new Date(e.deadlineMs).toISOString() }))
        .sort((a, b) => a.deadline.localeCompare(b.deadline) ||
          a.id.localeCompare(b.id)),
      monthlyDueJanJun2027: monthlyOf(flaggedEntries),
      dueOnOrBefore2027_03_17: flaggedEntries.filter((e) =>
        e.deadlineMs >= WINDOW_START &&
        e.deadlineMs < GATE20_END).length,
      outsideJanJun2027: flaggedEntries.filter((e) =>
        e.deadlineMs < WINDOW_START ||
        e.deadlineMs >= WINDOW_END).length,
      expiredAtAsOf: flaggedExpired.length,
      decidableAtAsOf: flaggedEntries.length - flaggedExpired.length,
      resolvedN: flaggedEntries
        .filter((e) => e.resolution === "resolved").length,
      voidTieN: flaggedEntries.filter((e) =>
        e.resolution === "void" || e.resolution === "tie").length,
    },
    resolved: Object.assign({}, base.resolved, {
      flaggedResolvedN: flaggedEntries
        .filter((e) => e.resolution === "resolved").length,
      gateCountableResolvedNToday: rec.resolvedN,
    }),
    scenarios,
    notes: [
      "recommended scenario is fail-closed accounting, not a " +
        "recorded owner decision; B36 remains ok:false and no " +
        "sidecar is built or validated here",
      "earliest Nth dates assume 0 further voids/ties among " +
        "the first N effective records; each void/tie moves " +
        "the date to the next effective record",
      "supply is not independence: correlation caps and " +
        "executed resolutions beating documented comparators " +
        "still govern any gate claim",
      "this report proves no prediction accurate, meets no " +
        "gate and moves no rating (3.8/5 frozen)",
    ],
  };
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
  const input = { flaggedIds: [] };
  const files = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--as-of") input.asOf = args[++i];
    else if (args[i] === "--expect-flagged")
      input.expectedFlaggedCount = Number(args[++i]);
    else if (args[i] === "--flagged-id") {
      const id = args[++i];
      if (!id) {
        console.error("comparator-gate-supply: " +
          "--flagged-id needs a record id");
        return 1;
      }
      input.flaggedIds.push(id);
    } else if (args[i] === "--help" || args[i] === "-h") {
      console.log("Usage: node tools/comparator-gate-supply.js " +
        "--as-of <ISO> --expect-flagged N " +
        "--flagged-id <id> [--flagged-id <id>...] " +
        "<records.json> [more...]");
      return 0;
    } else files.push(args[i]);
  }
  try {
    if (!input.asOf)
      refuse("--as-of <ISO instant> is required");
    if (input.expectedFlaggedCount === undefined ||
        isNaN(input.expectedFlaggedCount))
      refuse("--expect-flagged N is required (pins the B36 " +
        "flagged-set size; use 0 with no --flagged-id if none)");
    if (files.length === 0)
      refuse("at least one records file is required");
    const records = files.flatMap(readRecordsFile);
    const report = computeComparatorGateSupply(records,
      Object.assign({}, input, { now: new Date().toISOString() }));
    console.log(JSON.stringify(report, null, 2));
    return 0;
  } catch (e) {
    console.error(e.message);
    return 1;
  }
}

if (require.main === module) process.exitCode = main(process.argv);
module.exports = { computeComparatorGateSupply,
  assertSupplyArithmetic };
