"use strict";
/* ApexVoidX B62: synthetic resolution-reporting / self-score
 * publication dry-run validator.
 *
 * Why: B45 rehearsed scoring arithmetic (Brier/log-loss/ECE,
 * paired comparator) and B56-B60 rehearsed the resolution-check
 * pipeline. None rehearses the REPORTING layer: the moment
 * scored results become a published self-score. That is where
 * N=0 dressed up as 0.0, selective omission of void/tie/
 * unresolved/missing-due records, cherry-picked subsets or
 * windows chosen after outcomes are known, an unpaired
 * comparator comparison, a suppressed comparator win, or a
 * disclosure missing its N/voids/buckets/date-range/methodology
 * would corrupt a real self-score even if every upstream check
 * was honest. This tool rehearses that layer now, offline and
 * fail-closed, on SYNTHETIC records generated in-code.
 *
 * Real state, unchanged: resolved N=0, cohort 51/60 included,
 * 3 excluded, queue 60 (counts only — no real claim content
 * inspected, scored or echoed), independent labellers
 * unsecured, Gate B FAIL/BLOCKED, rating 3.8/5 frozen, frozen
 * grader/scoring untouched, nothing published or deployed.
 *
 * Reporting rules validated (any violation refused, even fully
 * resealed, unless noted as FAIL-DISCREPANCY):
 *   1. N=0 is unscored: metrics are null, never 0.0. A claimed
 *      0.0 (or any number) at N=0 is a discrepancy, and the
 *      tool still emits nulls.
 *   2. Exact partition, declared up front:
 *      totalLocked = scored + void + tie + unresolved +
 *      missingDue. Missing-due (due, no executed check) is a
 *      disclosed partition member, never silently dropped.
 *   3. No cherry-picking: the pre-declaration (subset rule
 *      "all-locked", fixed B45 buckets, paired-identical
 *      comparator, window, methodology hash, totalLocked) is
 *      anchored by hash with the locked id set; the reported
 *      id set must be exactly the locked set and the reported
 *      window exactly the pre-declared window, declared before
 *      the window opens. Any other subset rule, bucket scheme
 *      or comparator rule is refused.
 *   4. Comparator is paired on identical records: engine and
 *      comparator Brier over exactly the same scored subset
 *      (comparator present, unflagged, not excluded). If the
 *      comparator's paired Brier is lower, the report says the
 *      comparator wins; claiming otherwise is a discrepancy.
 *      A paired subset smaller than the scored set blocks any
 *      full-set comparator claim (flagged, never hidden).
 *   5. Disclosure is mandatory and exact: N, void/tie/
 *      unresolved/missing-due counts, flagged and excluded
 *      counts, calibration buckets + ECE, scored date range,
 *      window and methodology hash. A missing disclosure field
 *      or a disclosed value that disagrees with recomputation
 *      refuses the report (no metrics emitted).
 *   6. Synthetic data never moves anything: best verdict
 *      SYNTHETIC-ONLY; verified, gatePass, ratingChange and
 *      selfScorePublished are pinned false however good the
 *      synthetic numbers look. Claiming VERIFIED/pass/
 *      GATE-PASS is refused.
 *
 * Claimed headline metrics (engine Brier, paired Briers, ECE,
 * winner) that disagree with recomputation yield
 * FAIL-DISCREPANCY with both numbers, never hidden and never
 * silently corrected into a pass.
 *
 * Input discipline: every field at every level is allowlisted;
 * ids are 12-hex id-hashes, dispositions are an enum, dates are
 * YYYY-MM-DD, counts integers. Content-bearing input
 * (claim/text/...) is refused whole and its value never echoed.
 * Counts/dates/id-hashes only. */

const hal = require("../site/assets/human-audit-labelling.js");
const ce = require("../site/assets/competitive-engine.js");

const VERSION = "resolution-reporting-dry-run-v1-2026-12-28";
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B62): records, outcomes and numbers are " +
  "generated in-code. This validates the resolution-reporting " +
  "layer only — it is not VERIFIED, not a published self-score, " +
  "not a Gate B pass, and not a rating input (rating 3.8/5 " +
  "frozen). Real state unchanged: resolved N=0, cohort 51/60 " +
  "included, 3 excluded, queue 60, labellers unsecured, " +
  "Gate B FAIL/BLOCKED.";
const DISPOSITIONS = ["scored", "void", "tie", "unresolved",
  "missing-due"];
const SECTION_KINDS = ["records", "preDeclaration", "disclosure",
  "claimed"];
const VERDICTS = ["SYNTHETIC-ONLY", "FAIL-DISCREPANCY"];
const WINNERS = ["engine", "comparator", "tie"];
/* B45 fixed calibration buckets (B19 draft proposal, owner
 * approval pending): lower-inclusive, last bucket closed. */
const BUCKETS = [
  { lower: 0.02, upper: 0.20, upperInclusive: false },
  { lower: 0.20, upper: 0.40, upperInclusive: false },
  { lower: 0.40, upper: 0.60, upperInclusive: false },
  { lower: 0.60, upper: 0.80, upperInclusive: false },
  { lower: 0.80, upper: 0.98, upperInclusive: true },
];
const P_MIN = 0.02, P_MAX = 0.98; /* locked grading range (B45) */
const TOL = 1e-12;

function fail(msg) { throw new Error(msg); }
function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function hashOf(tag, value) {
  return ce.sha256Hex(VERSION + ":" + tag + ":" + hal.canonical(value));
}
const HEX12 = /^[0-9a-f]{12}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function allowlist(obj, allowed, where) {
  if (!plainObject(obj)) fail(where + " must be an object (refused)");
  for (const k of Object.keys(obj))
    if (allowed.indexOf(k) < 0)
      fail(where + " field refused (counts/dates/id-hashes only, " +
        "content never enters): " + k);
  for (const k of allowed)
    if (!(k in obj))
      fail(where + " missing required field: " + k +
        " (missing disclosure/pre-declaration refused)");
}
function count(v, where) {
  if (!Number.isInteger(v) || v < 0)
    fail(where + " must be a non-negative integer count");
  return v;
}
function dateOrNull(v, where) {
  if (v === null) return v;
  if (typeof v !== "string" || !DATE.test(v))
    fail(where + " must be a YYYY-MM-DD date or null");
  const [y, m, d] = v.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 ||
      dt.getUTCDate() !== d)
    fail(where + " is not a real calendar date (refused)");
  return v;
}
function prob(v, where, lo, hi, loIncl, hiIncl) {
  if (typeof v !== "number" || !Number.isFinite(v) ||
      (loIncl ? v < lo : v <= lo) || (hiIncl ? v > hi : v >= hi))
    fail(where + " must be a finite probability in range (refused)");
  return v;
}
function metricOrNull(v, where) {
  if (v === null) return v;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0)
    fail(where + " must be null or a finite non-negative metric");
  return v;
}

/* ---- Packet shape validation (allowlist at every level) ---- */
function validatePacketShape(p) {
  allowlist(p, ["kind", "version", "synthetic", "manifest",
    "manifestHash", "preDeclarationAnchorHash", "sections",
    "claimedVerdict"], "packet");
  if (p.kind !== "apexvoidx-sealed-resolution-report-packet" ||
      p.version !== VERSION)
    fail("packet kind/version refused");
  if (p.synthetic !== true)
    fail("non-synthetic packet refused: this dry run validates " +
      "synthetic reporting only");
  if (VERDICTS.indexOf(p.claimedVerdict) < 0)
    fail("claimedVerdict refused: synthetic verdict vocabulary " +
      "only (no VERIFIED/pass/gate-pass value exists)");
  if (typeof p.preDeclarationAnchorHash !== "string" ||
      !HEX64.test(p.preDeclarationAnchorHash))
    fail("preDeclarationAnchorHash must be a hex seal recorded " +
      "before the reporting window opens");
  allowlist(p.manifest, SECTION_KINDS, "manifest");
  for (const kind of SECTION_KINDS) {
    allowlist(p.manifest[kind], ["sha256", "count"],
      "manifest." + kind);
    if (typeof p.manifest[kind].sha256 !== "string" ||
        !HEX64.test(p.manifest[kind].sha256))
      fail("manifest." + kind + ".sha256 must be a hex seal");
    count(p.manifest[kind].count, "manifest." + kind + ".count");
  }
  if (typeof p.manifestHash !== "string" ||
      !HEX64.test(p.manifestHash))
    fail("manifestHash must be a hex seal");
  allowlist(p.sections, SECTION_KINDS, "sections");

  const records = p.sections.records;
  if (!Array.isArray(records) || records.length === 0)
    fail("records must be a non-empty array (an empty locked " +
      "set is refused, never reported as N=0 metrics)");
  records.forEach((r, i) => {
    const w = "records[" + i + "]";
    allowlist(r, ["idHash", "disposition", "p", "comparatorP",
      "outcome", "flagged", "excluded", "resolutionDate"], w);
    if (typeof r.idHash !== "string" || !HEX12.test(r.idHash))
      fail(w + ".idHash must be a 12-hex id-hash");
    if (DISPOSITIONS.indexOf(r.disposition) < 0)
      fail(w + ".disposition refused (enum only)");
    prob(r.p, w + ".p", P_MIN, P_MAX, true, true);
    if (r.comparatorP !== null)
      prob(r.comparatorP, w + ".comparatorP", 0, 1, false, false);
    if (typeof r.flagged !== "boolean" ||
        typeof r.excluded !== "boolean")
      fail(w + ".flagged/.excluded must be explicit booleans");
    dateOrNull(r.resolutionDate, w + ".resolutionDate");
    if (r.disposition === "scored") {
      if (r.outcome !== 0 && r.outcome !== 1)
        fail(w + ": scored outcome must be exactly 0 or 1");
      if (r.resolutionDate === null)
        fail(w + ": scored record must carry its resolution date");
    } else {
      if (r.outcome !== null)
        fail(w + ": " + r.disposition + " record carrying an " +
          "outcome refused (accounted, never scored)");
      if (r.resolutionDate !== null)
        fail(w + ": " + r.disposition + " record carrying a " +
          "resolution date refused");
      if (r.flagged || r.excluded)
        fail(w + ": flagged/excluded classification applies to " +
          "scored records only (refused)");
    }
    if (r.flagged && r.comparatorP !== null &&
        r.comparatorP !== 0.5)
      fail(w + ": flagged default-0.50 comparator with " +
        "comparatorP present and != 0.50 refused (B45 rule)");
  });
  const ids = records.map(r => r.idHash);
  if (new Set(ids).size !== ids.length)
    fail("records contain duplicate idHashes (double-counting " +
      "refused)");

  const pre = p.sections.preDeclaration;
  allowlist(pre, ["declaredAt", "windowStart", "windowEnd",
    "subsetRule", "bucketScheme", "comparatorRule",
    "methodologyHash", "totalLocked"], "preDeclaration");
  dateOrNull(pre.declaredAt, "preDeclaration.declaredAt");
  dateOrNull(pre.windowStart, "preDeclaration.windowStart");
  dateOrNull(pre.windowEnd, "preDeclaration.windowEnd");
  if (!pre.declaredAt || !pre.windowStart || !pre.windowEnd)
    fail("preDeclaration dates must be present (refused)");
  if (pre.subsetRule !== "all-locked")
    fail("preDeclaration.subsetRule refused: only \"all-locked\" " +
      "is reportable (cherry-picked subset refused)");
  if (pre.bucketScheme !== "b45-fixed-5")
    fail("preDeclaration.bucketScheme refused: only the fixed " +
      "B45 five buckets (post-hoc bucket shopping refused)");
  if (pre.comparatorRule !== "paired-identical")
    fail("preDeclaration.comparatorRule refused: only " +
      "\"paired-identical\" (unpaired comparator refused)");
  if (typeof pre.methodologyHash !== "string" ||
      !HEX64.test(pre.methodologyHash))
    fail("preDeclaration.methodologyHash must be a hex seal");
  count(pre.totalLocked, "preDeclaration.totalLocked");
  if (pre.totalLocked === 0)
    fail("preDeclaration.totalLocked must be >= 1 (refused)");
  if (pre.windowStart > pre.windowEnd)
    fail("preDeclaration window start after window end refused");
  if (!(pre.declaredAt < pre.windowStart))
    fail("preDeclaration declaredAt must precede the window " +
      "opening (post-hoc declaration after outcomes could be " +
      "known refused)");

  const d = p.sections.disclosure;
  allowlist(d, ["nScored", "voidCount", "tieCount",
    "unresolvedCount", "missingDueCount", "flaggedCount",
    "excludedCount", "dateRangeStart", "dateRangeEnd",
    "windowStart", "windowEnd", "methodologyHash",
    "calibrationBuckets", "ece", "reportedIdHashes"],
    "disclosure");
  for (const k of ["nScored", "voidCount", "tieCount",
      "unresolvedCount", "missingDueCount", "flaggedCount",
      "excludedCount"])
    count(d[k], "disclosure." + k);
  dateOrNull(d.dateRangeStart, "disclosure.dateRangeStart");
  dateOrNull(d.dateRangeEnd, "disclosure.dateRangeEnd");
  dateOrNull(d.windowStart, "disclosure.windowStart");
  dateOrNull(d.windowEnd, "disclosure.windowEnd");
  if (typeof d.methodologyHash !== "string" ||
      !HEX64.test(d.methodologyHash))
    fail("disclosure.methodologyHash must be a hex seal " +
      "(missing methodology disclosure refused)");
  metricOrNull(d.ece, "disclosure.ece");
  if (!Array.isArray(d.calibrationBuckets) ||
      d.calibrationBuckets.length !== BUCKETS.length)
    fail("disclosure.calibrationBuckets must disclose all " +
      BUCKETS.length + " fixed buckets, empty ones included " +
      "(missing bucket disclosure refused)");
  d.calibrationBuckets.forEach((b, i) => {
    const w = "disclosure.calibrationBuckets[" + i + "]";
    allowlist(b, ["lower", "upper", "n", "meanForecast",
      "observedFrequency", "absGap"], w);
    if (b.lower !== BUCKETS[i].lower || b.upper !== BUCKETS[i].upper)
      fail(w + " bounds do not match the fixed B45 buckets " +
        "(refused)");
    count(b.n, w + ".n");
    for (const k of ["meanForecast", "observedFrequency", "absGap"])
      metricOrNull(b[k], w + "." + k);
  });
  if (!Array.isArray(d.reportedIdHashes))
    fail("disclosure.reportedIdHashes must be an array");
  d.reportedIdHashes.forEach((id, i) => {
    if (typeof id !== "string" || !HEX12.test(id))
      fail("disclosure.reportedIdHashes[" + i +
        "] must be a 12-hex id-hash");
  });
  if (new Set(d.reportedIdHashes).size !== d.reportedIdHashes.length)
    fail("disclosure.reportedIdHashes contains duplicates " +
      "(double-counting refused)");

  const c = p.sections.claimed;
  allowlist(c, ["engineBrier", "enginePairedBrier",
    "comparatorBrier", "ece", "winner"], "claimed");
  for (const k of ["engineBrier", "enginePairedBrier",
      "comparatorBrier", "ece"])
    metricOrNull(c[k], "claimed." + k);
  if (c.winner !== null && WINNERS.indexOf(c.winner) < 0)
    fail("claimed.winner refused (engine/comparator/tie/null only)");
  return p;
}

/* ---- Recomputation (idHash order: permutation-invariant) ---- */
function computeReportData(records) {
  const sorted = records.slice().sort((a, b) =>
    a.idHash < b.idHash ? -1 : 1);
  const partition = { scored: 0, void: 0, tie: 0,
    unresolved: 0, missingDue: 0 };
  for (const r of sorted) {
    if (r.disposition === "missing-due") partition.missingDue++;
    else partition[r.disposition]++;
  }
  const scored = sorted.filter(r => r.disposition === "scored");
  const paired = scored.filter(r => r.comparatorP !== null &&
    !r.flagged && !r.excluded);
  const brier = rows => rows.length === 0 ? null :
    rows.reduce((s, r) => s + (r.p - r.outcome) ** 2, 0) /
      rows.length;
  const comparatorBrier = paired.length === 0 ? null :
    paired.reduce((s, r) =>
      s + (r.comparatorP - r.outcome) ** 2, 0) / paired.length;
  const enginePairedBrier = brier(paired);
  let winner = null;
  if (paired.length > 0)
    winner = Math.abs(enginePairedBrier - comparatorBrier) <= TOL
      ? "tie" : (comparatorBrier < enginePairedBrier
        ? "comparator" : "engine");
  const buckets = BUCKETS.map(b => {
    const rows = scored.filter(r => r.p >= b.lower &&
      (b.upperInclusive ? r.p <= b.upper : r.p < b.upper));
    if (rows.length === 0)
      return { lower: b.lower, upper: b.upper, n: 0,
        meanForecast: null, observedFrequency: null,
        absGap: null };
    const meanForecast =
      rows.reduce((s, r) => s + r.p, 0) / rows.length;
    const observedFrequency =
      rows.reduce((s, r) => s + r.outcome, 0) / rows.length;
    return { lower: b.lower, upper: b.upper, n: rows.length,
      meanForecast, observedFrequency,
      absGap: Math.abs(meanForecast - observedFrequency) };
  });
  const ece = scored.length === 0 ? null :
    buckets.reduce((s, b) => s + (b.n / scored.length) *
      (b.absGap || 0), 0);
  const dates = scored.map(r => r.resolutionDate).sort();
  return {
    partition,
    nScored: scored.length,
    flaggedCount: scored.filter(r => r.flagged).length,
    excludedCount: scored.filter(r => r.excluded).length,
    pairedN: paired.length,
    engineBrier: brier(scored),
    enginePairedBrier, comparatorBrier, winner,
    comparatorWins: paired.length === 0 ? null :
      winner === "comparator",
    buckets, ece,
    dateRangeStart: dates.length ? dates[0] : null,
    dateRangeEnd: dates.length ? dates[dates.length - 1] : null,
  };
}

/* ---- Seals, anchor, partition, disclosure exactness ---- */
function sectionCount(kind, section) {
  if (kind === "records") return section.length;
  if (kind === "disclosure") return section.reportedIdHashes.length;
  if (kind === "claimed") return 5;
  return 1; /* preDeclaration */
}
function anchorForSections(sections) {
  return hashOf("predeclaration-anchor", {
    preDeclaration: sections.preDeclaration,
    lockedIdHashes: sections.records.map(r => r.idHash).sort(),
  });
}
function verifySealsAndAnchor(p) {
  for (const kind of SECTION_KINDS) {
    if (p.manifest[kind].count !==
        sectionCount(kind, p.sections[kind]))
      fail("manifest count mismatch for " + kind +
        " (selective omission refused)");
    if (p.manifest[kind].sha256 !== hashOf(kind, p.sections[kind]))
      fail("seal hash mismatch for " + kind + " (tamper refused)");
  }
  if (p.manifestHash !== hashOf("manifest", p.manifest))
    fail("manifestHash mismatch (tamper refused)");
  if (anchorForSections(p.sections) !==
      p.preDeclarationAnchorHash)
    fail("pre-declaration anchor mismatch refused: window/" +
      "subset/methodology/totalLocked/locked set recomputed " +
      "from the packet do not equal the anchor recorded before " +
      "the window opened (post-hoc cherry-pick, even resealed, " +
      "refused)");
}
function close(a, b) {
  if (a === null || b === null) return a === b;
  return Math.abs(a - b) <= TOL;
}
function verifyPartitionAndDisclosure(p, data) {
  const pre = p.sections.preDeclaration;
  const part = data.partition;
  const sum = part.scored + part.void + part.tie +
    part.unresolved + part.missingDue;
  if (sum !== p.sections.records.length)
    fail("internal partition arithmetic failed (refused)");
  if (pre.totalLocked !== sum)
    fail("partition does not reconcile: totalLocked " +
      pre.totalLocked + " != scored+void+tie+unresolved+" +
      "missingDue " + sum + " (selective omission refused)");
  const d = p.sections.disclosure;
  const exact = [
    ["nScored", data.nScored], ["voidCount", part.void],
    ["tieCount", part.tie], ["unresolvedCount", part.unresolved],
    ["missingDueCount", part.missingDue],
    ["flaggedCount", data.flaggedCount],
    ["excludedCount", data.excludedCount],
  ];
  for (const [k, v] of exact)
    if (d[k] !== v)
      fail("disclosure." + k + " " + d[k] + " disagrees with " +
        "recomputed " + v + " (under/over-disclosure refused; " +
        "no metrics emitted)");
  if (d.dateRangeStart !== data.dateRangeStart ||
      d.dateRangeEnd !== data.dateRangeEnd)
    fail("disclosure date range disagrees with the scored " +
      "records' resolution dates (refused)");
  if (d.windowStart !== pre.windowStart ||
      d.windowEnd !== pre.windowEnd)
    fail("reported window is not the pre-declared window " +
      "(cherry-picked window refused)");
  if (d.methodologyHash !== pre.methodologyHash)
    fail("disclosure methodology hash does not match the " +
      "pre-declared methodology (refused)");
  const locked = new Set(p.sections.records.map(r => r.idHash));
  const reported = new Set(d.reportedIdHashes);
  if (reported.size !== locked.size ||
      [...locked].some(id => !reported.has(id)))
    fail("reported id set is not exactly the locked set " +
      "(cherry-picked subset / selective omission refused)");
  if (!close(d.ece, data.ece))
    fail("disclosure ECE disagrees with recomputation " +
      "(refused; buckets/ECE disclosure must be exact)");
  d.calibrationBuckets.forEach((b, i) => {
    const rb = data.buckets[i];
    if (b.n !== rb.n || !close(b.meanForecast, rb.meanForecast) ||
        !close(b.observedFrequency, rb.observedFrequency) ||
        !close(b.absGap, rb.absGap))
      fail("disclosure calibration bucket " + i + " disagrees " +
        "with recomputation (refused)");
  });
  for (const r of p.sections.records)
    if (r.disposition === "scored" &&
        (r.resolutionDate < pre.windowStart ||
         r.resolutionDate > pre.windowEnd))
      fail("scored resolution date outside the pre-declared " +
        "window (refused: window does not cover the report)");
}

/* ---- Main validator ---- */
function runReportingDryRun(packet) {
  const p = validatePacketShape(clone(packet));
  verifySealsAndAnchor(p);
  const data = computeReportData(p.sections.records);
  verifyPartitionAndDisclosure(p, data);
  const pre = p.sections.preDeclaration;
  const unscored = data.nScored === 0;

  const recomputed = {
    engineBrier: data.engineBrier,
    enginePairedBrier: data.enginePairedBrier,
    comparatorBrier: data.comparatorBrier,
    ece: data.ece, winner: data.winner,
  };
  const discrepancies = [];
  for (const k of Object.keys(recomputed)) {
    const claimed = p.sections.claimed[k];
    const match = k === "winner" ? claimed === recomputed[k]
      : close(claimed, recomputed[k]);
    if (!match)
      discrepancies.push({ metric: k, claimed,
        recomputed: recomputed[k] });
  }
  const verdict = discrepancies.length
    ? "FAIL-DISCREPANCY" : "SYNTHETIC-ONLY";
  return {
    version: VERSION, kind: "apexvoidx-resolution-reporting-dry-run",
    synthetic: true, evidenceClass: "synthetic-plumbing-only",
    notice: SYNTHETIC_NOTICE,
    status: unscored ? "unscored" : "reported",
    partition: { totalLocked: pre.totalLocked,
      scored: data.partition.scored, void: data.partition.void,
      tie: data.partition.tie,
      unresolved: data.partition.unresolved,
      missingDue: data.partition.missingDue, reconciles: true },
    disclosure: {
      nScored: data.nScored, voidCount: data.partition.void,
      tieCount: data.partition.tie,
      unresolvedCount: data.partition.unresolved,
      missingDueCount: data.partition.missingDue,
      flaggedCount: data.flaggedCount,
      excludedCount: data.excludedCount,
      dateRangeStart: data.dateRangeStart,
      dateRangeEnd: data.dateRangeEnd,
      windowStart: pre.windowStart, windowEnd: pre.windowEnd,
      methodologyHash: pre.methodologyHash,
      calibrationBuckets: data.buckets, ece: data.ece,
    },
    /* N=0: every metric null, never 0.0. */
    metrics: {
      n: data.nScored, engineBrier: data.engineBrier,
      pairedN: data.pairedN,
      enginePairedBrier: data.enginePairedBrier,
      comparatorBrier: data.comparatorBrier,
      winner: data.winner, comparatorWins: data.comparatorWins,
      ece: data.ece,
    },
    flags: {
      unresolvedPresent: data.partition.unresolved > 0,
      missingDuePresent: data.partition.missingDue > 0,
      /* Paired subset smaller than the scored set: no full-set
       * comparator claim may be made from this report. */
      fullSetComparatorClaimBlocked:
        data.pairedN !== data.nScored,
    },
    discrepancies, claimedVerdict: p.claimedVerdict, verdict,
    /* Pinned honesty fields: no synthetic outcome moves these. */
    verified: false, gatePass: false, ratingChange: false,
    selfScorePublished: false,
    realState: { cohort: "51/60", cohortExcluded: 3, queue: 60,
      resolvedN: 0, labellersSecured: false,
      gateB: "FAIL/BLOCKED", rating: "3.8/5 frozen" },
  };
}

/* ---- Synthetic fixture (hand-verified; see doc) ----
 * 12 locked = 6 scored + 1 void + 1 tie + 2 unresolved +
 * 2 missing-due. Scored (p, comparatorP, outcome):
 *   .10/.20/1  .30/.40/0  .50/.50/1  .70/.60/1  .90/.80/0
 *   .80/flagged-default-.50/excluded/1
 * Engine Brier all scored: (.81+.09+.25+.09+.81+.04)/6
 *   = 2.09/6 = 0.348333...
 * Paired set = first five (flagged/excluded sixth is out of the
 * comparator set but in the partition, disclosure and engine
 * headline): engine 2.05/5 = 0.41, comparator 1.85/5 = 0.37 —
 * the comparator wins and the report says so.
 * Buckets: [.02,.20) n1 mean.10 obs1 gap.90; [.20,.40) n1
 * mean.30 obs0 gap.30; [.40,.60) n1 mean.50 obs1 gap.50;
 * [.60,.80) n1 mean.70 obs1 gap.30; [.80,.98] n2 (p .90,.80)
 * mean.85 obs.50 gap.35. ECE = (.9+.3+.5+.3+2*.35)/6
 *   = 2.7/6 = 0.45 exactly. */
function syntheticSections() {
  const methodologyHash = ce.sha256Hex(
    "b62-synthetic-methodology: brier + b45-fixed-5 ece + " +
    "paired-identical comparator");
  const rec = (n, disposition, p, comparatorP, outcome,
      flagged, excluded, resolutionDate) => ({
    idHash: "b620000000" + String(n).padStart(2, "0"),
    disposition, p, comparatorP, outcome, flagged, excluded,
    resolutionDate,
  });
  const records = [
    rec(1, "scored", 0.10, 0.20, 1, false, false, "2027-01-10"),
    rec(2, "scored", 0.30, 0.40, 0, false, false, "2027-02-10"),
    rec(3, "scored", 0.50, 0.50, 1, false, false, "2027-03-10"),
    rec(4, "scored", 0.70, 0.60, 1, false, false, "2027-04-10"),
    rec(5, "scored", 0.90, 0.80, 0, false, false, "2027-05-10"),
    rec(6, "scored", 0.80, 0.50, 1, true, true, "2027-06-10"),
    rec(7, "void", 0.40, 0.40, null, false, false, null),
    rec(8, "tie", 0.60, 0.60, null, false, false, null),
    rec(9, "unresolved", 0.30, 0.30, null, false, false, null),
    rec(10, "unresolved", 0.70, 0.70, null, false, false, null),
    rec(11, "missing-due", 0.50, 0.50, null, false, false, null),
    rec(12, "missing-due", 0.20, 0.20, null, false, false, null),
  ];
  return {
    records,
    preDeclaration: {
      declaredAt: "2026-12-28", windowStart: "2027-01-01",
      windowEnd: "2027-06-30", subsetRule: "all-locked",
      bucketScheme: "b45-fixed-5",
      comparatorRule: "paired-identical",
      methodologyHash, totalLocked: 12,
    },
    disclosure: {
      nScored: 6, voidCount: 1, tieCount: 1, unresolvedCount: 2,
      missingDueCount: 2, flaggedCount: 1, excludedCount: 1,
      dateRangeStart: "2027-01-10", dateRangeEnd: "2027-06-10",
      windowStart: "2027-01-01", windowEnd: "2027-06-30",
      methodologyHash,
      calibrationBuckets: [
        { lower: 0.02, upper: 0.20, n: 1, meanForecast: 0.10,
          observedFrequency: 1, absGap: 0.90 },
        { lower: 0.20, upper: 0.40, n: 1, meanForecast: 0.30,
          observedFrequency: 0, absGap: 0.30 },
        { lower: 0.40, upper: 0.60, n: 1, meanForecast: 0.50,
          observedFrequency: 1, absGap: 0.50 },
        { lower: 0.60, upper: 0.80, n: 1, meanForecast: 0.70,
          observedFrequency: 1, absGap: 0.30 },
        { lower: 0.80, upper: 0.98, n: 2, meanForecast: 0.85,
          observedFrequency: 0.50, absGap: 0.35 },
      ],
      ece: 0.45,
      reportedIdHashes: records.map(r => r.idHash),
    },
    claimed: {
      engineBrier: 2.09 / 6, enginePairedBrier: 0.41,
      comparatorBrier: 0.37, ece: 0.45, winner: "comparator",
    },
  };
}
/* Recompute disclosure + claimed from records/pre-declaration,
 * so scenario mutations can be fully resealed (the validator
 * must still refuse them for reporting reasons, not seal
 * reasons). Not used to build the hand-verified fixture. */
function refreshDisclosure(sections) {
  const data = computeReportData(sections.records);
  const pre = sections.preDeclaration;
  sections.disclosure = {
    nScored: data.nScored, voidCount: data.partition.void,
    tieCount: data.partition.tie,
    unresolvedCount: data.partition.unresolved,
    missingDueCount: data.partition.missingDue,
    flaggedCount: data.flaggedCount,
    excludedCount: data.excludedCount,
    dateRangeStart: data.dateRangeStart,
    dateRangeEnd: data.dateRangeEnd,
    windowStart: pre.windowStart, windowEnd: pre.windowEnd,
    methodologyHash: pre.methodologyHash,
    calibrationBuckets: data.buckets, ece: data.ece,
    reportedIdHashes: sections.records.map(r => r.idHash),
  };
  sections.claimed = {
    engineBrier: data.engineBrier,
    enginePairedBrier: data.enginePairedBrier,
    comparatorBrier: data.comparatorBrier,
    ece: data.ece, winner: data.winner,
  };
  return sections;
}
function sealPacket(sections, opts) {
  opts = opts || {};
  const s = clone(sections);
  const manifest = {};
  for (const kind of SECTION_KINDS)
    manifest[kind] = { sha256: hashOf(kind, s[kind]),
      count: sectionCount(kind, s[kind]) };
  return {
    kind: "apexvoidx-sealed-resolution-report-packet",
    version: VERSION, synthetic: true, manifest,
    manifestHash: hashOf("manifest", manifest),
    preDeclarationAnchorHash: opts.anchor ||
      anchorForSections(s),
    sections: s,
    claimedVerdict: opts.claimedVerdict || "SYNTHETIC-ONLY",
  };
}
function syntheticPacket() { return sealPacket(syntheticSections()); }

/* ---- Scenario walk (CLI simulate) ---- */
function scenario(name, expect, fn) {
  try {
    const got = fn();
    return { name, expect, got, pass: got === expect };
  } catch (e) {
    return { name, expect, got: "refused: " + e.message,
      pass: expect === "refused" };
  }
}
function mutated(fn, opts) {
  opts = opts || {};
  const s = syntheticSections();
  fn(s);
  if (opts.refresh !== false) refreshDisclosure(s);
  return sealPacket(s, opts);
}
function simulate() {
  const main = runReportingDryRun(syntheticPacket());
  const originalAnchor = syntheticPacket().preDeclarationAnchorHash;
  const scenarios = [];
  const add = (name, expect, fn) =>
    scenarios.push(scenario(name, expect, fn));
  add("main-walk-reported-comparator-wins",
    "SYNTHETIC-ONLY reported winner=comparator",
    () => main.verdict + " " + main.status +
      " winner=" + main.metrics.winner);
  add("n0-unscored-null-metrics-never-zero",
    "SYNTHETIC-ONLY unscored brier=null ece=null",
    () => {
      const out = runReportingDryRun(mutated(s => {
        for (const r of s.records)
          if (r.disposition === "scored") {
            r.disposition = "unresolved"; r.outcome = null;
            r.resolutionDate = null; r.flagged = false;
            r.excluded = false;
          }
      }));
      return out.verdict + " " + out.status + " brier=" +
        out.metrics.engineBrier + " ece=" + out.metrics.ece;
    });
  add("n0-claimed-zero-brier-discrepancy", "FAIL-DISCREPANCY",
    () => {
      const s = syntheticSections();
      for (const r of s.records)
        if (r.disposition === "scored") {
          r.disposition = "unresolved"; r.outcome = null;
          r.resolutionDate = null; r.flagged = false;
          r.excluded = false;
        }
      refreshDisclosure(s); /* honest null disclosure/claims... */
      s.claimed.engineBrier = 0.0; /* ...then claim 0.0 at N=0 */
      return runReportingDryRun(sealPacket(s)).verdict;
    });
  add("partition-omitted-record-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.records = s.records.slice(0, 11);
    })).verdict);
  add("partition-inflated-total-locked-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.preDeclaration.totalLocked = 13;
    })).verdict);
  add("missing-due-under-disclosed-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.disclosure.missingDueCount = 0;
    }, { refresh: false })).verdict);
  add("void-under-disclosed-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.disclosure.voidCount = 0;
    }, { refresh: false })).verdict);
  add("flagged-count-under-disclosed-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.disclosure.flaggedCount = 0;
    }, { refresh: false })).verdict);
  add("excluded-count-under-disclosed-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.disclosure.excludedCount = 0;
    }, { refresh: false })).verdict);
  add("missing-disclosure-field-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      delete s.disclosure.ece;
    }, { refresh: false })).verdict);
  add("missing-methodology-disclosure-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      delete s.disclosure.methodologyHash;
    }, { refresh: false })).verdict);
  add("methodology-hash-mismatch-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.disclosure.methodologyHash =
        ce.sha256Hex("b62-other-methodology");
    }, { refresh: false })).verdict);
  add("date-range-mismatch-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.disclosure.dateRangeEnd = "2027-05-10";
    }, { refresh: false })).verdict);
  add("bucket-disclosure-mismatch-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.disclosure.calibrationBuckets[4].n = 1;
    }, { refresh: false })).verdict);
  add("ece-disclosure-mismatch-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.disclosure.ece = 0.10;
    }, { refresh: false })).verdict);
  add("cherry-picked-subset-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.disclosure.reportedIdHashes =
        s.disclosure.reportedIdHashes.slice(0, 5);
    }, { refresh: false })).verdict);
  add("winners-only-subset-rule-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.preDeclaration.subsetRule = "winners-only";
    })).verdict);
  add("cherry-picked-window-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.disclosure.windowEnd = "2027-03-31";
    }, { refresh: false })).verdict);
  add("window-changed-resealed-anchor-held-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.preDeclaration.windowEnd = "2027-03-31";
    }, { anchor: originalAnchor })).verdict);
  add("declared-after-window-opens-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.preDeclaration.declaredAt = "2027-02-01";
    })).verdict);
  add("bucket-scheme-shopping-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.preDeclaration.bucketScheme = "deciles-post-hoc";
    })).verdict);
  add("unpaired-comparator-rule-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.preDeclaration.comparatorRule = "best-available";
    })).verdict);
  add("unpaired-claimed-paired-brier-discrepancy",
    "FAIL-DISCREPANCY",
    () => runReportingDryRun(mutated(s => {
      /* All-scored engine Brier passed off as the paired one. */
      s.claimed.enginePairedBrier = s.claimed.engineBrier;
    }, { refresh: false })).verdict);
  add("comparator-win-suppressed-discrepancy",
    "FAIL-DISCREPANCY",
    () => runReportingDryRun(mutated(s => {
      s.claimed.winner = "engine";
    }, { refresh: false })).verdict);
  add("claimed-brier-mismatch-discrepancy", "FAIL-DISCREPANCY",
    () => runReportingDryRun(mutated(s => {
      s.claimed.engineBrier = 0.10;
    }, { refresh: false })).verdict);
  add("scored-date-outside-window-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.records[5].resolutionDate = "2027-07-15";
    })).verdict);
  add("void-with-outcome-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.records[6].outcome = 1;
    })).verdict);
  add("duplicate-id-hash-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.records[11].idHash = s.records[10].idHash;
    })).verdict);
  add("content-bearing-input-refused", "refused",
    () => runReportingDryRun(mutated(s => {
      s.records[0].claim = "synthetic placeholder text";
    })).verdict);
  add("claimed-gate-pass-refused", "refused",
    () => runReportingDryRun(sealPacket(syntheticSections(),
      { claimedVerdict: "GATE-PASS" })).verdict);
  add("non-synthetic-packet-refused", "refused",
    () => {
      const p = syntheticPacket(); p.synthetic = false;
      return runReportingDryRun(p).verdict;
    });
  add("tampered-outcome-unresealed-refused", "refused",
    () => {
      const p = syntheticPacket();
      p.sections.records[0].outcome = 0;
      return runReportingDryRun(p).verdict;
    });
  add("maximal-engine-win-still-synthetic-only",
    "SYNTHETIC-ONLY winner=engine gatePass=false",
    () => {
      const out = runReportingDryRun(mutated(s => {
        for (const r of s.records)
          if (r.disposition === "scored") {
            r.p = r.outcome === 1 ? 0.98 : 0.02;
            r.comparatorP = r.outcome === 1 ? 0.02 : 0.98;
            r.flagged = false; r.excluded = false;
          }
      }));
      return out.verdict + " winner=" + out.metrics.winner +
        " gatePass=" + out.gatePass;
    });
  const passed = scenarios.filter(s => s.pass).length;
  return {
    version: VERSION, kind: "apexvoidx-resolution-reporting-dry-run",
    synthetic: true, evidenceClass: "synthetic-plumbing-only",
    notice: SYNTHETIC_NOTICE,
    realState: { cohort: "51/60", cohortExcluded: 3, queue: 60,
      resolvedN: 0, labellersSecured: false,
      gateB: "FAIL/BLOCKED", rating: "3.8/5 frozen" },
    mainWalk: main, scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: [
      "Synthetic plumbing only: no real record was scored or " +
        "reported, and same-model work is UNVERIFIED, not " +
        "corroboration.",
      "The anchor catches resealed post-hoc window/subset/" +
        "methodology changes only while the anchor itself is " +
        "held from before the window opens; a consistent " +
        "rewrite with a fresh anchor is undetectable inside one " +
        "packet — external anchoring (A7) is not performed and " +
        "remains an owner decision.",
      "Disposition, flagged/excluded classification and the " +
        "locked set are caller-attested: executed-check truth " +
        "(B56-B60), comparator provenance (B36/B37) and the " +
        "locked set itself (B40) must be established separately.",
      "Brier/ECE/buckets follow the B19 draft via B45; owner " +
        "methodology approval is required before any real " +
        "self-score is published, and criteria are never edited " +
        "after corresponding results are visible.",
      "Nothing was contacted, spent, published, pushed or " +
        "deployed; real cohort/queue, the frozen grader and " +
        "the 3.8/5 rating are untouched.",
    ],
  };
}

module.exports = {
  VERSION, DISPOSITIONS, BUCKETS, SYNTHETIC_NOTICE,
  validatePacketShape, runReportingDryRun, computeReportData,
  syntheticSections, refreshDisclosure, sealPacket,
  syntheticPacket, simulate,
};

/* CLI (offline; synthetic only):
 *   node tools/resolution-reporting-dry-run.js simulate
 *   node tools/resolution-reporting-dry-run.js check <packet.json>
 * Exit 0 = scenarios all as expected / reported synthetic
 * verdict; 1 = FAIL-DISCREPANCY, unscored (N=0, no metrics to
 * report) or scenario mismatch; 2 = usage/refused. The CLI has
 * no write mode; packet files are never committed. */
if (require.main === module) {
  const fs = require("node:fs");
  const args = process.argv.slice(2);
  try {
    if (args.length === 1 && args[0] === "simulate") {
      const out = simulate();
      process.stdout.write(JSON.stringify(out, null, 2) + "\n");
      process.exit(out.summary.allPassed ? 0 : 1);
    } else if (args.length === 2 && args[0] === "check") {
      const packet = JSON.parse(fs.readFileSync(args[1], "utf8"));
      const out = runReportingDryRun(packet);
      process.stdout.write(JSON.stringify(out, null, 2) + "\n");
      process.exit(out.verdict === "FAIL-DISCREPANCY" ||
        out.status === "unscored" ? 1 : 0);
    } else {
      console.error("usage: node " +
        "tools/resolution-reporting-dry-run.js " +
        "simulate | check <packet.json>");
      process.exit(2);
    }
  } catch (e) {
    console.error("refused: " + e.message);
    process.exit(2);
  }
}
