"use strict";
/* ApexVoidX B42: declared-cluster metadata sidecar validator.
 * Pure Node, read-only, deterministic, fail-closed.
 *
 * B41 (tools/prediction-cluster-audit.js) found declared clusters
 * and correlation links UNKNOWN: 0/64 documented-scorable records
 * carry cluster/link metadata (not zero, never inferred from
 * subject labels or prose), macro share unknown from metadata.
 * Hash-bound ledger records must never be edited to add these
 * fields, so any future declaration lives OUTSIDE the ledger in a
 * sidecar (the B37 comparator-sidecar pattern) that declares, per
 * record id: cluster id, correlation links (record ids), macro
 * flag, declared-at timestamp, basis (prospective-at-lock vs
 * retrospective-disclosed) and declarer role. This tool validates
 * the FORM of such a sidecar against supplied record metadata
 * (id, lockedAt, deadline, hash only — claim text is stripped on
 * read and never printed or returned).
 *
 * No real sidecar is created or validated here: assigning clusters
 * to real records is an owner/integrator decision, and a
 * retrospective classification must never be presented as a
 * prospective declaration. Until a real sidecar exists and passes,
 * the B41 UNKNOWN stands.
 *
 * What validation does and does not prove:
 *   - It proves structural form only: known/unique record ids,
 *     slug cluster ids, symmetric non-dangling links, boolean
 *     macro flag, basis/timestamp ordering against supplied
 *     lock/deadline metadata, strict schema.
 *   - It does NOT prove a cluster assignment is true, that linked
 *     records really are correlated, that unlinked records are
 *     independent, or that a prospective declaration really was
 *     made at lock time (declaredAt is self-asserted unless the
 *     sidecar hash is anchored externally at declaration time).
 *   - It awards no gate credit, cap compliance, accuracy or
 *     rating. Rating remains 3.8/5 frozen; resolved N=0; B19 caps
 *     remain proposed-not-approved.
 *
 * Fail-closed rules:
 *   - Unknown or duplicate record ids refused; duplicate record
 *     ids in the supplied universe refuse the whole run.
 *   - Self-links, dangling links (unknown target), links to
 *     records with no declaration, duplicate links within an
 *     entry, and cross-cluster links refused. A cross-cluster
 *     link contradicts the cluster partition: merge the clusters
 *     or drop the link; the validator never merges silently.
 *   - Asymmetric links REFUSED (not flagged-only, never silently
 *     symmetrized): correlation is symmetric, so A->B without
 *     B->A is an inconsistent declaration, and inventing the
 *     reciprocal edge would fabricate a declaration B never made.
 *   - Basis/timing: declaredAt must be a strict ISO instant, not
 *     future-dated vs `now`, and strictly before the record
 *     deadline where deadline metadata is supplied (classification
 *     at/after deadline could be outcome-informed).
 *     "prospective-at-lock" additionally requires lockedAt
 *     metadata and declaredAt <= lockedAt: a prospective claim
 *     without lock-time evidence is refused, never downgraded
 *     silently or presented as prospective on trust.
 *     "retrospective-disclosed" requires declaredAt > lockedAt
 *     where lockedAt is supplied (an at/before-lock timestamp
 *     mislabels the basis); where lockedAt is absent the ordering
 *     is counted ordering-unknown and the declaration stays
 *     retrospective — it is never upgraded.
 *   - Override fields refused with a specific code: probability,
 *     comparator*, outcome, resolution, status, eligible,
 *     scorable, gateCountable and friends can never be smuggled
 *     through a cluster sidecar. Any other unknown field is also
 *     refused (strict schema), including free-text rationale:
 *     reasoning belongs in lock docs / the register, not here.
 *   - Reserved cluster ids ("unknown", "none", "independent",
 *     "uncorrelated") refused: absence of a cluster is UNKNOWN
 *     coverage, never a label asserting independence. A declared
 *     singleton uses its own cluster id.
 *   - clusterId "macro" with macro:false is inconsistent and
 *     refused. (macro:true under another cluster id is allowed:
 *     the macro flag is an overlay dimension.)
 *   - Optional recordHash binds a declaration to the hash-bound
 *     record: a supplied hash must match supplied record metadata
 *     (unverifiable or mismatched hashes refused). Binding
 *     strength (hash-bound vs id-only) is counted;
 *     requireRecordHash refuses id-only declarations.
 *   - Incomplete coverage is reported as an UNKNOWN remainder
 *     (coverage.status "partial-unknown", uncoveredUnknown count
 *     and ids, cluster concentration and macro share null), never
 *     as zero clusters / zero links / zero macro. Form-valid
 *     partial coverage is ok:true as FORM only; it is not
 *     gate-usable concentration evidence. requireComplete makes
 *     incomplete coverage ok:false. An empty declarations array
 *     is refused outright (it declares nothing).
 *
 * Content discipline: counts, codes, record ids, cluster slugs,
 * basis/role names and the sidecar canonical SHA-256 only. No
 * proposition/claim/evidence text is read into the computation,
 * printed or returned. A real sidecar stays workspace-only until
 * the owner/integrator decides otherwise; only its canonical
 * SHA-256 and counts belong in any register.
 *
 * Usage: node tools/cluster-metadata-sidecar.js \
 *          --sidecar <sidecar.json> [--expect-records N] \
 *          [--require-complete] [--require-record-hash] \
 *          [--now <ISO>] <records.json> [more...]
 * Exit 0 only when ok:true; exit 1 on refusal or any finding.
 */
const fs = require("node:fs");
const path = require("node:path");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const { parseIsoStrict } = require("./gate-b-calendar.js");

const SCHEMA = "cluster-metadata-sidecar-v1";
const BASES = ["prospective-at-lock", "retrospective-disclosed"];
const ROLES = ["owner", "integrator", "agent"];
const ENTRY_KEYS = ["recordId", "recordHash", "clusterId",
  "correlationLinks", "macro", "declaredAt", "basis", "declarerRole"];
const REQUIRED_KEYS = ENTRY_KEYS.filter((k) => k !== "recordHash");
const OVERRIDE_KEYS = ["probability", "comparator",
  "comparatorProbability", "comparatorDerivation", "comparatorType",
  "outcome", "resolution", "status", "eligible", "scorable",
  "brierEligible", "gateCountable", "gate-countable", "subject",
  "domain", "proposition", "claim", "deadline", "lockedAt",
  "ownerExcluded"];
const RESERVED_CLUSTERS = ["unknown", "none", "independent",
  "uncorrelated"];
const ID_SLUG = /^[A-Za-z0-9._-]{1,64}$/;
const CLUSTER_SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/;

function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function refuse(message) {
  const err = new Error("cluster-metadata-sidecar refused: " + message);
  err.code = "CLUSTER_METADATA_SIDECAR_REFUSED";
  throw err;
}
function round6(x) { return Math.round(x * 1e6) / 1e6; }
function histogram(values) {
  const out = {};
  values.forEach((v) => { out[v] = (out[v] || 0) + 1; });
  return Object.fromEntries(Object.entries(out).sort((a, b) =>
    String(a[0]).localeCompare(String(b[0]))));
}

/* Metadata-only universe: id/lockedAt/deadline/hash, nothing else
 * ever enters the computation. Duplicate/malformed ids refuse. */
function universeOf(records) {
  if (!Array.isArray(records) || records.length === 0)
    refuse("a non-empty records array is required");
  const byId = new Map();
  for (const r of records) {
    if (!plainObject(r) || typeof r.id !== "string" ||
        !ID_SLUG.test(r.id))
      refuse("every record must carry a slug id");
    if (byId.has(r.id)) refuse("duplicate record id in universe");
    byId.set(r.id, {
      id: r.id,
      lockedAtMs: parseIsoStrict(r.lockedAt),
      deadlineMs: parseIsoStrict(
        r.deadline !== undefined ? r.deadline : r.dueAt),
      hash: typeof r.hash === "string" ? r.hash : null,
    });
  }
  return byId;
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
  /* Strip to metadata immediately; claim text goes no further. */
  return records.map((r) => plainObject(r) ? {
    id: r.id, lockedAt: r.lockedAt,
    deadline: r.deadline, dueAt: r.dueAt, hash: r.hash,
  } : r);
}

function validateClusterSidecar(input) {
  const opts = input || {};
  let records = opts.records;
  if (records === undefined && opts.recordFiles)
    records = opts.recordFiles.flatMap(readRecordsFile);
  const universe = universeOf(records);
  let sidecar = opts.sidecar;
  if (sidecar === undefined && opts.sidecarFile) {
    let raw;
    try { raw = fs.readFileSync(opts.sidecarFile, "utf8"); }
    catch (e) { refuse("sidecar file unreadable"); }
    try { sidecar = JSON.parse(raw); }
    catch (e) { refuse("sidecar file is not valid JSON"); }
  }
  const nowMs = parseIsoStrict(opts.now || new Date().toISOString());
  if (nowMs === null) refuse("now must be a strict ISO instant");

  const findings = new Map();
  const bump = (code, n) =>
    findings.set(code, (findings.get(code) || 0) + (n || 1));
  const refused = []; // {recordId|null, codes[]}

  if (!plainObject(sidecar)) {
    bump("sidecar-not-object");
    sidecar = {};
  } else {
    Object.keys(sidecar).forEach((k) => {
      if (k !== "schema" && k !== "declarations")
        bump(OVERRIDE_KEYS.includes(k)
          ? "sidecar-override-field" : "sidecar-unknown-field");
    });
    if (sidecar.schema !== SCHEMA) bump("sidecar-schema-mismatch");
    if (!Array.isArray(sidecar.declarations))
      bump("sidecar-declarations-not-array");
    else if (sidecar.declarations.length === 0)
      bump("sidecar-declarations-empty");
  }
  const declarations = Array.isArray(sidecar.declarations)
    ? sidecar.declarations : [];
  if (opts.expectedRecordCount !== undefined &&
      opts.expectedRecordCount !== universe.size)
    bump("record-count-mismatch");

  /* Pass 1: per-entry form, binding, basis/timing. Link targets
   * are checked against the universe here; symmetry and
   * cross-cluster checks need every entry, so they run in pass 2
   * and can still refuse an entry that passed pass 1. */
  const seen = new Set();
  const candidates = new Map(); // recordId -> {entry, links:Set}
  declarations.forEach((entry) => {
    const codes = [];
    const echoId = plainObject(entry) &&
        typeof entry.recordId === "string" && ID_SLUG.test(entry.recordId)
      ? entry.recordId : null;
    if (!plainObject(entry)) {
      bump("declaration-not-object");
      refused.push({ recordId: null, codes: ["declaration-not-object"] });
      return;
    }
    Object.keys(entry).forEach((k) => {
      if (!ENTRY_KEYS.includes(k))
        codes.push(OVERRIDE_KEYS.includes(k)
          ? "declaration-override-field" : "declaration-unknown-field");
    });
    REQUIRED_KEYS.forEach((k) => {
      if (entry[k] === undefined) codes.push("declaration-missing-field");
    });
    const record = typeof entry.recordId === "string"
      ? universe.get(entry.recordId) : undefined;
    if (typeof entry.recordId !== "string" || !ID_SLUG.test(entry.recordId))
      codes.push("declaration-record-id-invalid");
    else if (!record) codes.push("declaration-unknown-record");
    if (typeof entry.recordId === "string") {
      if (seen.has(entry.recordId)) codes.push("declaration-duplicate");
      seen.add(entry.recordId);
    }
    if (typeof entry.clusterId !== "string" ||
        !CLUSTER_SLUG.test(entry.clusterId))
      codes.push("declaration-cluster-id-invalid");
    else if (RESERVED_CLUSTERS.includes(entry.clusterId))
      codes.push("declaration-cluster-id-reserved");
    if (typeof entry.macro !== "boolean")
      codes.push("declaration-macro-not-boolean");
    else if (entry.clusterId === "macro" && entry.macro !== true)
      codes.push("declaration-macro-cluster-inconsistent");
    if (!BASES.includes(entry.basis))
      codes.push("declaration-basis-unsupported");
    if (!ROLES.includes(entry.declarerRole))
      codes.push("declaration-declarer-role-unsupported");
    if (entry.recordHash !== undefined) {
      if (typeof entry.recordHash !== "string" ||
          !/^[0-9a-f]{64}$/i.test(entry.recordHash))
        codes.push("declaration-record-hash-malformed");
      else if (!record || !record.hash)
        codes.push("declaration-record-hash-unverifiable");
      else if (entry.recordHash.toLowerCase() !==
          record.hash.toLowerCase())
        codes.push("declaration-record-hash-mismatch");
    } else if (opts.requireRecordHash) {
      codes.push("declaration-record-hash-required");
    }
    const declaredMs = parseIsoStrict(entry.declaredAt);
    if (declaredMs === null) codes.push("declaration-declared-at-invalid");
    else {
      if (declaredMs > nowMs) codes.push("declaration-declared-at-future");
      if (record && record.deadlineMs !== null &&
          declaredMs >= record.deadlineMs)
        codes.push("declaration-declared-at-not-before-deadline");
      if (entry.basis === "prospective-at-lock") {
        if (!record || record.lockedAtMs === null)
          codes.push("declaration-prospective-lock-time-unknown");
        else if (declaredMs > record.lockedAtMs)
          codes.push("declaration-prospective-after-lock");
      } else if (entry.basis === "retrospective-disclosed" &&
          record && record.lockedAtMs !== null &&
          declaredMs <= record.lockedAtMs) {
        codes.push("declaration-retrospective-not-after-lock");
      }
    }
    let links = null;
    if (!Array.isArray(entry.correlationLinks))
      codes.push("declaration-links-not-array");
    else {
      links = new Set();
      for (const t of entry.correlationLinks) {
        if (typeof t !== "string" || !ID_SLUG.test(t))
          codes.push("declaration-link-invalid");
        else if (t === entry.recordId)
          codes.push("declaration-link-self");
        else if (!universe.has(t))
          codes.push("declaration-link-dangling");
        else if (links.has(t))
          codes.push("declaration-link-duplicate");
        else links.add(t);
      }
    }
    const unique = [...new Set(codes)].sort();
    if (unique.length) {
      unique.forEach((c) => bump(c));
      refused.push({ recordId: echoId, codes: unique });
    } else {
      candidates.set(entry.recordId, { entry, links });
    }
  });

  /* Pass 2: link closure. Target must itself be declared
   * (candidates only — a refused target declaration leaves the
   * link unverifiable), in the same cluster, and reciprocal. */
  const pass2Refused = new Map(); // recordId -> codes[]
  const addCode = (id, code) => {
    if (!pass2Refused.has(id)) pass2Refused.set(id, []);
    if (!pass2Refused.get(id).includes(code))
      pass2Refused.get(id).push(code);
  };
  let asymmetricLinks = 0;
  for (const [id, { entry, links }] of candidates) {
    for (const t of links) {
      const target = candidates.get(t);
      if (!target) { addCode(id, "declaration-link-target-undeclared"); continue; }
      if (target.entry.clusterId !== entry.clusterId)
        addCode(id, "declaration-link-cross-cluster");
      if (!target.links.has(id)) {
        addCode(id, "declaration-link-asymmetric");
        asymmetricLinks++;
      }
    }
  }
  const valid = [];
  for (const [id, cand] of candidates) {
    const codes = (pass2Refused.get(id) || []).slice().sort();
    if (codes.length) {
      codes.forEach((c) => bump(c));
      refused.push({ recordId: id, codes });
    } else valid.push(cand);
  }

  const coveredIds = valid.map((v) => v.entry.recordId).sort();
  const covered = new Set(coveredIds);
  const uncoveredUnknownIds = [...universe.keys()]
    .filter((id) => !covered.has(id)).sort();
  const complete = uncoveredUnknownIds.length === 0;
  if (!complete && opts.requireComplete)
    bump("coverage-incomplete-unknown-remainder");

  const byCluster = histogram(valid.map((v) => v.entry.clusterId));
  const clusterCounts = Object.values(byCluster);
  const macroTrue = valid.filter((v) => v.entry.macro === true).length;
  const directedLinks = valid.reduce((n, v) => n + v.links.size, 0);
  const byBasis = histogram(valid.map((v) => v.entry.basis));
  const orderingUnknown = valid.filter((v) => {
    const r = universe.get(v.entry.recordId);
    return r.lockedAtMs === null || r.deadlineMs === null;
  }).length;
  const basisSummary = valid.length === 0 ? "unknown-none-declared"
    : (byBasis["retrospective-disclosed"] || 0) === 0
      ? "all-prospective-at-lock"
    : (byBasis["prospective-at-lock"] || 0) === 0
      ? "all-retrospective-disclosed" : "mixed-prospective-and-retrospective";

  const findingList = [...findings.entries()]
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => a.code.localeCompare(b.code));
  refused.sort((a, b) =>
    String(a.recordId).localeCompare(String(b.recordId)));

  return {
    ok: findingList.length === 0 && refused.length === 0,
    tool: "cluster-metadata-sidecar-b42",
    schema: SCHEMA,
    sidecarCanonicalSha256: ce.sha256Hex(pl.canonical(sidecar)),
    coverage: {
      status: complete ? "complete"
        : valid.length === 0 ? "unknown" : "partial-unknown",
      complete,
      records: universe.size,
      covered: coveredIds.length,
      uncoveredUnknown: uncoveredUnknownIds.length,
      note: complete
        ? "every supplied record carries a valid declaration"
        : "uncovered remainder is UNKNOWN cluster/link/macro " +
          "metadata, never zero; concentration and macro share " +
          "are not stated over partial coverage",
    },
    counts: {
      records: universe.size,
      declarations: declarations.length,
      validDeclarations: valid.length,
      refusedDeclarations: refused.length,
      distinctClustersDeclared: Object.keys(byCluster).length,
      byClusterDeclared: byCluster,
      /* Concentration only under complete coverage (B41 rule). */
      clusterHhi: complete && valid.length
        ? round6(clusterCounts.reduce(
            (s, n) => s + (n / valid.length) ** 2, 0)) : null,
      largestClusterShare: complete && valid.length
        ? round6(Math.max(...clusterCounts) / valid.length) : null,
      macroTrueDeclared: macroTrue,
      macroFalseDeclared: valid.length - macroTrue,
      macroUnknown: uncoveredUnknownIds.length,
      macroShare: complete && valid.length
        ? round6(macroTrue / valid.length) : null,
      correlationLinksDirected: directedLinks,
      correlationLinksUndirected: directedLinks / 2,
      asymmetricLinks,
      byBasis,
      basisSummary,
      byDeclarerRole: histogram(valid.map((v) => v.entry.declarerRole)),
      hashBoundDeclarations:
        valid.filter((v) => v.entry.recordHash !== undefined).length,
      idOnlyDeclarations:
        valid.filter((v) => v.entry.recordHash === undefined).length,
      orderingUnknownDeclarations: orderingUnknown,
    },
    coveredIds,
    uncoveredUnknownIds,
    refused,
    findings: findingList,
    note: "Counts, codes, ids and cluster slugs only; no claim " +
      "text. Valid form proves neither cluster truth nor " +
      "independence of unlinked records, and retrospective " +
      "declarations are never presented as prospective. Awards " +
      "no gate credit or rating; rating remains 3.8/5 frozen, " +
      "resolved N=0, B19 caps proposed-not-approved.",
  };
}

function main(argv) {
  const args = argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log("Usage: node tools/cluster-metadata-sidecar.js " +
      "--sidecar <sidecar.json> [--expect-records N] " +
      "[--require-complete] [--require-record-hash] [--now ISO] " +
      "<records.json> [more...]");
    return 0;
  }
  const input = { recordFiles: [] };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--sidecar") input.sidecarFile = args[++i];
    else if (args[i] === "--expect-records")
      input.expectedRecordCount = Number(args[++i]);
    else if (args[i] === "--require-complete")
      input.requireComplete = true;
    else if (args[i] === "--require-record-hash")
      input.requireRecordHash = true;
    else if (args[i] === "--now") input.now = args[++i];
    else input.recordFiles.push(args[i]);
  }
  if (!input.sidecarFile) {
    console.error("refused: --sidecar <file> is required");
    return 1;
  }
  if (input.recordFiles.length === 0) {
    console.error("refused: at least one records file is required");
    return 1;
  }
  let report;
  try {
    report = validateClusterSidecar(input);
  } catch (e) {
    console.error(e.message);
    return 1;
  }
  console.log(JSON.stringify(report, null, 2));
  return report.ok ? 0 : 1;
}

if (require.main === module) process.exitCode = main(process.argv);
module.exports = { validateClusterSidecar, SCHEMA, BASES, ROLES };
