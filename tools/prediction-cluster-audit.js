"use strict";
/* ApexVoidX B41: prediction cluster/concentration audit
 * (pure Node, read-only, deterministic, fail-closed).
 *
 * Counts/metadata only. Proposition/claim/evidence text is stripped
 * before any computation and never printed or returned. The only
 * fields read are id, dates, status/outcome/resolution, eligibility
 * category/flags, comparatorProbability (+boolean
 * comparatorDocumented), subject/domain labels, declared cluster
 * labels (correlationCluster/cluster/clusterId/correlationGroup)
 * and declared correlation links
 * (correlationLinks/linkedIds/correlatedWith, arrays of record ids).
 *
 * Sets audited:
 *   documentedScorable  scorable records minus the explicitly
 *                       supplied B36 flagged comparator-0.50 set
 *                       (never re-derived here), all deadlines.
 *   optionASupply       B37 Option A gate-facing supply: documented
 *                       scorable, due Jan-Jun 2027 (UTC), excluding
 *                       void/tie (voids never inflate supply or N).
 * Classification/partition arithmetic is delegated to
 * tools/gate-b-calendar.js (B35/B40), not reimplemented.
 *
 * Concentration: per set, counts by subject/domain label and by
 * due-month (deadline month, UTC), largest-label share, Herfindahl
 * index HHI = sum(share^2) over the subject/domain distribution
 * (unknown label, when present, is its own bucket and is flagged)
 * and over the due-month distribution, and effective number
 * 1/HHI. Declared-cluster HHI/share are computed only when every
 * record in the set carries a cluster label; otherwise cluster
 * concentration is reported unknown (null), never inferred from
 * subject labels or text. Declared correlation links likewise:
 * absent field on every record => unknown, never zero-by-assumption;
 * present => validated (known ids, no self-links), deduplicated
 * undirected, connected components reported.
 *
 * Caps: the only caps cited are the B19 DRAFT proposals
 * (docs/replication-preregistration-b19.md, DRAFT - NOT APPROVED):
 * no correlated cluster above 25% of resolved N, no domain above
 * 50% of N. They are labelled proposed-not-approved everywhere and
 * apply to the resolved set, which today is empty (resolved N=0),
 * so locked-set shares are descriptive only. "Macro" is a
 * prose-declared cluster in the lock docs, not a metadata label:
 * unless a record's subject/domain/cluster label literally says
 * macro, macro share is unknown from metadata. Sports share is the
 * subject/domain label "sports" (a subject, not a proven cluster).
 *
 * Concentration metrics describe supply composition only. They do
 * NOT establish independence, accuracy, beating a comparator, or
 * gate passage. Locked != resolved != independent. Rating 3.8/5
 * frozen; frozen grader/scoring untouched; nothing is locked,
 * resolved, scored, published, deployed or pushed.
 *
 * Fail-closed: malformed/duplicate/conflicting records (via B35),
 * a flagged set that does not match supplied metadata, unknown
 * link targets, self-links, non-string labels, or any internal
 * arithmetic inconsistency throw; no partial report is emitted.
 *
 * Usage: node tools/prediction-cluster-audit.js --as-of <ISO>
 *          --expect-flagged 5 --flagged-id <id> [--flagged-id <id>...]
 *          <records.json> [more...]
 * Exit 0 on a computed report, 1 on refusal.
 */
const fs = require("node:fs");
const path = require("node:path");
const { computeGateBCalendar, parseIsoStrict } =
  require("./gate-b-calendar.js");

const WINDOW_START = Date.parse("2027-01-01T00:00:00Z");
const WINDOW_END = Date.parse("2027-07-01T00:00:00Z");
const CLUSTER_FIELDS = ["correlationCluster", "cluster",
  "clusterId", "correlationGroup"];
const LINK_FIELDS = ["correlationLinks", "linkedIds", "correlatedWith"];
const PROPOSED_CAPS = {
  source: "docs/replication-preregistration-b19.md (B19 DRAFT)",
  status: "proposed-not-approved",
  clusterCapShareOfResolvedN: 0.25,
  domainCapShareOfN: 0.5,
  note: "caps are B19 draft proposals applying to the resolved " +
    "set; resolved N=0 today, so locked-set shares below are " +
    "descriptive supply composition only, not cap compliance",
};

function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function refuse(message) {
  const err = new Error("prediction-cluster-audit refused: " + message);
  err.code = "PREDICTION_CLUSTER_AUDIT_REFUSED";
  throw err;
}
function round6(x) { return Math.round(x * 1e6) / 1e6; }

/* Metadata-only copy: text fields never enter the computation. */
function metadataOnly(record) {
  if (!plainObject(record)) refuse("every record must be an object");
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

function labelOf(record, fields, id, what) {
  const present = fields.filter((f) => record[f] !== undefined &&
    record[f] !== null);
  if (present.length === 0) return null;
  const values = present.map((f) => {
    if (typeof record[f] !== "string" || record[f].trim() === "")
      refuse("record " + id + ": " + what + " label " + f +
        " must be a non-empty string");
    return record[f].trim().toLowerCase();
  });
  if (new Set(values).size > 1)
    refuse("record " + id + ": conflicting " + what + " labels (" +
      present.join(", ") + ")");
  return values[0];
}

function linksOf(record, id) {
  const present = LINK_FIELDS.filter((f) => record[f] !== undefined &&
    record[f] !== null);
  if (present.length === 0) return null; // field absent: unknown
  const out = [];
  for (const f of present) {
    if (!Array.isArray(record[f]))
      refuse("record " + id + ": " + f + " must be an array of ids");
    for (const t of record[f]) {
      if (typeof t !== "string" || t.trim() === "")
        refuse("record " + id + ": " + f + " entries must be ids");
      if (t === id) refuse("record " + id + ": self correlation link");
      out.push(t);
    }
  }
  return [...new Set(out)].sort();
}

function categoryOf(meta, calOpts) {
  const p = computeGateBCalendar([meta], calOpts).partition;
  if (p.scorable === 1) return "scorable";
  if (p.refusedUndecided === 1) return "refused-undecided";
  if (p.sourceIneligible === 1) return "source-ineligible";
  if (p.ownerExcluded === 1) return "owner-excluded";
  refuse("record " + meta.id + ": classification indeterminate");
}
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

/* HHI over a count map. Empty set => nulls (unknown), never 0. */
function concentration(counts) {
  const entries = Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const total = entries.reduce((a, [, n]) => a + n, 0);
  if (total === 0)
    return { total: 0, distinct: 0, counts: {}, shares: {},
      largest: null, largestShare: null, hhi: null,
      effectiveNumber: null };
  const shares = {};
  let hhi = 0;
  for (const [k, n] of entries) {
    shares[k] = round6(n / total);
    hhi += (n / total) * (n / total);
  }
  return {
    total,
    distinct: entries.length,
    counts: Object.fromEntries(entries),
    shares,
    largest: entries[0][0],
    largestCount: entries[0][1],
    largestShare: round6(entries[0][1] / total),
    hhi: round6(hhi),
    effectiveNumber: round6(1 / hhi),
  };
}

function countBy(entries, keyOf) {
  const counts = {};
  for (const e of entries) {
    const k = keyOf(e);
    counts[k] = (counts[k] || 0) + 1;
  }
  return counts;
}

function auditSet(entries, allIds) {
  const total = entries.length;
  const subjectCounts = countBy(entries,
    (e) => e.subjectLabel || "(unknown)");
  const monthCounts = countBy(entries,
    (e) => new Date(e.deadlineMs).toISOString().slice(0, 7));
  const unknownSubject = entries
    .filter((e) => !e.subjectLabel).length;

  /* Declared clusters: complete coverage or unknown. */
  const withCluster = entries.filter((e) => e.clusterLabel).length;
  let cluster;
  if (total === 0 || withCluster === 0) {
    cluster = { status: "unknown", recordsWithClusterLabel: withCluster,
      recordsWithoutClusterLabel: total - withCluster,
      concentration: null,
      note: "no declared cluster label in metadata; cluster " +
        "concentration unknown, never inferred from subject/text" };
  } else if (withCluster < total) {
    cluster = { status: "partial-unknown",
      recordsWithClusterLabel: withCluster,
      recordsWithoutClusterLabel: total - withCluster,
      declaredCounts: countBy(
        entries.filter((e) => e.clusterLabel), (e) => e.clusterLabel),
      concentration: null,
      note: "partial cluster coverage; HHI/largest share not " +
        "stated over an incomplete labelling" };
  } else {
    cluster = { status: "declared",
      recordsWithClusterLabel: withCluster,
      recordsWithoutClusterLabel: 0,
      concentration: concentration(
        countBy(entries, (e) => e.clusterLabel)) };
  }

  /* Declared correlation links: absent everywhere => unknown. */
  const withLinks = entries.filter((e) => e.links !== null).length;
  let correlation;
  if (total === 0 || withLinks === 0) {
    correlation = { status: "unknown", recordsWithLinkField: withLinks,
      declaredLinkCount: null, components: null,
      largestComponent: null, isolatedRecords: null,
      note: "no correlation-link field in metadata; declared " +
        "links unknown (not zero), components unknown" };
  } else {
    const inSet = new Set(entries.map((e) => e.id));
    const edges = new Set();
    for (const e of entries) {
      for (const t of e.links || []) {
        if (!allIds.has(t))
          refuse("record " + e.id + ": correlation link to unknown " +
            "id " + t);
        if (!inSet.has(t)) continue; // link leaving the audited set
        edges.add([e.id, t].sort().join("\u0000"));
      }
    }
    const parent = new Map(entries.map((e) => [e.id, e.id]));
    const find = (x) => parent.get(x) === x ? x
      : parent.set(x, find(parent.get(x))).get(x);
    for (const edge of edges) {
      const [a, b] = edge.split("\u0000");
      parent.set(find(a), find(b));
    }
    const sizes = countBy(entries, (e) => find(e.id));
    const sizeList = Object.values(sizes).sort((a, b) => b - a);
    correlation = { status: withLinks === total ? "declared"
        : "partial-unknown",
      recordsWithLinkField: withLinks,
      recordsWithoutLinkField: total - withLinks,
      declaredLinkCount: edges.size,
      components: sizeList.length,
      componentSizes: sizeList,
      largestComponent: sizeList[0] || 0,
      largestComponentShare: total
        ? round6((sizeList[0] || 0) / total) : null,
      isolatedRecords: sizeList.filter((n) => n === 1).length,
      note: "components are declared-link connectivity only; " +
        "absence of a declared link is not independence" };
  }

  const shareOf = (label) => total === 0 ? null
    : round6((subjectCounts[label] || 0) / total);
  const macroLabelled = (subjectCounts.macro || 0) +
    entries.filter((e) => e.clusterLabel === "macro").length;
  return {
    total,
    resolvedN: entries.filter((e) => e.resolution === "resolved").length,
    voidTieN: entries.filter((e) =>
      e.resolution === "void" || e.resolution === "tie").length,
    bySubjectDomain: concentration(subjectCounts),
    unknownSubjectDomain: unknownSubject,
    byDueMonth: concentration(monthCounts),
    byEligibilityCategory: countBy(entries, (e) => e.category),
    declaredCluster: cluster,
    declaredCorrelation: correlation,
    capShares: {
      caps: PROPOSED_CAPS,
      sportsSubjectCount: subjectCounts.sports || 0,
      sportsSubjectShare: shareOf("sports"),
      sportsVsProposedClusterCap: total === 0 ? null
        : (subjectCounts.sports || 0) / total <=
            PROPOSED_CAPS.clusterCapShareOfResolvedN
          ? "at-or-below proposed 25% (subject label, locked set; " +
            "not cap compliance)"
          : "above proposed 25% (subject label, locked set; " +
            "not a cap breach - cap is proposed, cluster-based, " +
            "and applies to resolved N)",
      macroShare: macroLabelled === 0 ? null : shareOf("macro"),
      macroStatus: macroLabelled === 0
        ? "unknown-from-metadata: no subject/domain/cluster label " +
          "says macro; prose-declared macro cluster in lock docs " +
          "is not recomputed or inferred here"
        : "labelled in metadata",
      largestSubjectVsProposedDomainCap:
        total === 0 ? null
        : Math.max(...Object.values(subjectCounts)) / total <=
            PROPOSED_CAPS.domainCapShareOfN
          ? "at-or-below proposed 50% domain cap (locked set, " +
            "descriptive only)"
          : "above proposed 50% domain cap (locked set, " +
            "descriptive only)",
    },
  };
}

/* Fail-closed arithmetic invariants, exported for direct tests. */
function assertClusterArithmetic(report) {
  const p = report.partition;
  if (p.documentedScorable + p.flaggedUndocumented050 +
      p.refusedUndecided + p.sourceIneligible + p.ownerExcluded !==
      p.total)
    refuse("partition does not sum to total");
  if (p.eligible !== p.documentedScorable +
      p.flaggedUndocumented050 + p.refusedUndecided + p.ownerExcluded)
    refuse("partition.eligible inconsistent");
  for (const [name, set] of Object.entries(report.sets)) {
    for (const dim of ["bySubjectDomain", "byDueMonth"]) {
      const c = set[dim];
      const sum = Object.values(c.counts).reduce((a, n) => a + n, 0);
      if (sum !== set.total || c.total !== set.total)
        refuse(name + "." + dim + " counts do not sum to set total");
      if (set.total > 0) {
        if (!(c.hhi >= 1 / c.distinct - 2e-6 && c.hhi <= 1))
          refuse(name + "." + dim + " HHI out of bounds");
        if (Math.abs(c.effectiveNumber - 1 / c.hhi) > 0.01)
          refuse(name + "." + dim + " effective number != 1/HHI");
        if (c.largestShare < 1 / c.distinct - 2e-6 ||
            c.largestShare > 1)
          refuse(name + "." + dim + " largest share out of bounds");
      }
    }
    const catSum = Object.values(set.byEligibilityCategory)
      .reduce((a, n) => a + n, 0);
    if (catSum !== set.total)
      refuse(name + " category counts do not sum to set total");
    if (set.resolvedN + set.voidTieN > set.total)
      refuse(name + " resolved+void/tie exceeds total " +
        "(voids never inflate N)");
    const corr = set.declaredCorrelation;
    if (corr.status !== "unknown" && corr.components !== null) {
      const compSum = corr.componentSizes.reduce((a, n) => a + n, 0);
      if (compSum !== set.total)
        refuse(name + " correlation components do not sum to total");
    }
  }
  const doc = report.sets.documentedScorable;
  const opt = report.sets.optionASupply;
  if (opt.total > doc.total)
    refuse("Option A supply exceeds documented scorable total");
  if (doc.total !== p.documentedScorable)
    refuse("documented set total disagrees with partition");
  return true;
}

function computeClusterAudit(records, opts) {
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
      refuse("flagged set size does not match pinned " +
        "expectedFlaggedCount");
  }
  const asOfMs = parseIsoStrict(opts.asOf);
  if (asOfMs === null)
    refuse("opts.asOf must be a strict ISO instant");
  const calOpts = { asOf: opts.asOf };
  if (opts.now !== undefined) calOpts.now = opts.now;

  const metas = records.map(metadataOnly);
  const base = computeGateBCalendar(metas, calOpts);
  const flagged = new Set(flaggedIds);
  const enriched = records.map((record, i) => {
    const meta = metas[i];
    return {
      id: meta.id,
      category: categoryOf(meta, calOpts),
      resolution: resolutionOf(meta),
      deadlineMs: parseIsoStrict(
        meta.deadline !== undefined ? meta.deadline : meta.dueAt),
      isFlagged: flagged.has(meta.id),
      subjectLabel: labelOf(record, ["subject", "domain"],
        meta.id, "subject/domain"),
      clusterLabel: labelOf(record, CLUSTER_FIELDS, meta.id, "cluster"),
      links: linksOf(record, meta.id),
      comparatorProbability: record.comparatorProbability,
      comparatorDocumented: record.comparatorDocumented,
    };
  });
  const byId = new Map(enriched.map((e) => [e.id, e]));
  for (const id of flaggedIds) {
    const e = byId.get(id);
    if (!e) refuse("flagged id " + id + " is not among the records");
    if (e.category !== "scorable")
      refuse("flagged id " + id + " is not scorable");
  }
  for (const e of enriched) {
    if (e.comparatorDocumented !== undefined &&
        typeof e.comparatorDocumented !== "boolean")
      refuse("record " + e.id + ": comparatorDocumented must be boolean");
    if (e.isFlagged) {
      if (e.comparatorProbability !== undefined &&
          e.comparatorProbability !== 0.5)
        refuse("flagged record " + e.id +
          ": comparatorProbability is not exactly 0.50");
      if (e.comparatorDocumented === true)
        refuse("flagged record " + e.id +
          ": comparatorDocumented is true; flagged set is stale");
    } else if (e.category === "scorable" &&
        e.comparatorProbability === 0.5 &&
        e.comparatorDocumented === false) {
      refuse("unflagged scorable record " + e.id +
        " shows exactly-0.50 undocumented; flagged set incomplete");
    }
  }

  const documented = enriched.filter((e) =>
    e.category === "scorable" && !e.isFlagged);
  const optionA = documented.filter((e) =>
    e.deadlineMs >= WINDOW_START && e.deadlineMs < WINDOW_END &&
    e.resolution !== "void" && e.resolution !== "tie");
  const partition = {
    total: base.partition.total,
    scorable: base.partition.scorable,
    documentedScorable: documented.length,
    flaggedUndocumented050: flaggedIds.length,
    refusedUndecided: base.partition.refusedUndecided,
    sourceIneligible: base.partition.sourceIneligible,
    ownerExcluded: base.partition.ownerExcluded,
    eligible: base.partition.eligible,
  };
  const report = {
    ok: true,
    tool: "prediction-cluster-audit-b41",
    asOf: new Date(asOfMs).toISOString(),
    partition,
    resolvedN: documented
      .filter((e) => e.resolution === "resolved").length,
    sets: {
      documentedScorable: auditSet(documented, byId),
      optionASupply: auditSet(optionA, byId),
    },
    optionAExclusions: {
      documentedOutsideJanJun2027: documented.filter((e) =>
        e.deadlineMs < WINDOW_START ||
        e.deadlineMs >= WINDOW_END).length,
      documentedVoidTieInWindow: documented.filter((e) =>
        e.deadlineMs >= WINDOW_START && e.deadlineMs < WINDOW_END &&
        (e.resolution === "void" || e.resolution === "tie")).length,
    },
    notes: [
      "concentration metrics describe supply composition only; " +
        "they do NOT establish independence, accuracy, beating a " +
        "comparator, or gate passage",
      "subject/domain labels are not declared correlation " +
        "clusters; a low subject HHI is not evidence of " +
        "independent bets",
      "voids/ties never inflate supply or resolved N; locked " +
        "!= resolved != independent",
      "caps cited are B19 draft proposals (proposed-not-" +
        "approved) applying to resolved N; no cap compliance or " +
        "breach is asserted",
      "this audit proves no prediction accurate, meets no gate " +
        "and moves no rating (3.8/5 frozen)",
    ],
  };
  assertClusterArithmetic(report);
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
  const input = { flaggedIds: [] };
  const files = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--as-of") input.asOf = args[++i];
    else if (args[i] === "--expect-flagged")
      input.expectedFlaggedCount = Number(args[++i]);
    else if (args[i] === "--flagged-id") {
      const id = args[++i];
      if (!id) {
        console.error("prediction-cluster-audit: " +
          "--flagged-id needs a record id");
        return 1;
      }
      input.flaggedIds.push(id);
    } else if (args[i] === "--help" || args[i] === "-h") {
      console.log("Usage: node tools/prediction-cluster-audit.js " +
        "--as-of <ISO> --expect-flagged N " +
        "--flagged-id <id> [--flagged-id <id>...] " +
        "<records.json> [more...]");
      return 0;
    } else files.push(args[i]);
  }
  try {
    if (!input.asOf) refuse("--as-of <ISO instant> is required");
    if (input.expectedFlaggedCount === undefined ||
        isNaN(input.expectedFlaggedCount))
      refuse("--expect-flagged N is required (pins the B36 " +
        "flagged-set size; use 0 with no --flagged-id if none)");
    if (files.length === 0)
      refuse("at least one records file is required");
    const records = files.flatMap(readRecordsFile);
    const report = computeClusterAudit(records,
      Object.assign({}, input, { now: new Date().toISOString() }));
    console.log(JSON.stringify(report, null, 2));
    return 0;
  } catch (e) {
    console.error(e.message);
    return 1;
  }
}

if (require.main === module) process.exitCode = main(process.argv);
module.exports = { computeClusterAudit, assertClusterArithmetic,
  concentration, PROPOSED_CAPS };
