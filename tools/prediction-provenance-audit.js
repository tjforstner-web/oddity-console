"use strict";
/* ApexVoidX B36: prediction provenance / comparator audit.
 * Pure Node, read-only, deterministic, fail-closed.
 *
 * Validates prediction-ledger tranche files supplied by path. Chain
 * verification is NOT reimplemented: linkage, duplicate id/hash/
 * proposition detection and hash-chain verification are reused from
 * tools/ledger-inventory.js (which itself reuses
 * site/assets/prediction-ledger.js verifyLedger). On top of that
 * this audit checks, per record / per evidence item:
 *   - provenance completeness: evidence source, URL (parseable,
 *     http(s); canonical-form checked), retrievedAt (parseable, not
 *     after lockedAt), locator, passageSha256 (64-hex and equal to
 *     SHA-256 of the passage, via competitive-engine sha256Hex);
 *   - counterSearch present/substantive and independenceRoots
 *     present, non-empty, no duplicates within a record; root reuse
 *     across records counted (shared-root clusters);
 *   - comparator presence and type: an explicit comparatorType /
 *     comparatorKind field is reported as-is (normalized slug);
 *     otherwise the type is "documented-derivation" when a
 *     substantive comparatorDerivation exists and "undocumented"
 *     when it does not — a market/base-rate type is never invented.
 *     A scorable (locked) record whose comparator is exactly 0.50
 *     with no substantive derivation/type is an ERROR
 *     (comparator-default-050-undocumented): 0.50 is never silently
 *     accepted as a default. Exactly 0.50 WITH documentation is a
 *     warning, so it stays visible;
 *   - probability and comparator in the open band (0.02, 0.98), or
 *     a documented probabilityRange/comparatorRange field present;
 *   - tie/void rules present and substantive, classified with the
 *     ledger module's ruleAuthorizes (authorizes-unscored vs
 *     deterministic-or-silent); classification is reported, a
 *     deterministic rule is not itself a finding;
 *   - duplicate id / proposition / record hash (via inventory);
 *   - cluster/domain counts: subject-cluster histogram (distinct
 *     subjects, largest cluster, size histogram — subject strings
 *     are never printed), domain-field presence (unknown when the
 *     field is absent, never inferred from subject/proposition);
 *   - excerpt-level vs direct-fetch provenance: classified only
 *     from explicit fetchMode/provenanceMode/retrievalMode/
 *     sourceAccess fields when present; absent => "unknown",
 *     counted, never invented.
 *
 * Fail-closed: unreadable/malformed/structurally invalid files are
 * refused by the inventory reader (throw, exit 1, no partial
 * report). Any error-severity finding => ok:false, exit 1.
 * Warnings are named and counted but do not flip ok.
 *
 * Content discipline: proposition, claim, passage, counter-search,
 * derivation, root and subject text is never printed or returned.
 * Output is counts, finding codes, record ids and hash prefixes.
 * Ledger files are only read; nothing is written anywhere.
 *
 * Usage: node tools/prediction-provenance-audit.js <ledger.json> [...]
 *        (supply the full chain; a tranche whose predecessor is not
 *        supplied is refused by chain linkage, by design)
 * Exit 0 only when ok:true; exit 1 on refusal or error findings.
 */
const fs = require("node:fs");
const path = require("node:path");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const { inventoryLedgers } = require("./ledger-inventory.js");

const FETCH_FIELDS = ["fetchMode", "provenanceMode", "retrievalMode", "sourceAccess"];
const SUBSTANTIVE = 20; // chars, for derivation/rationale text

function isDate(s) { return typeof s === "string" && !isNaN(Date.parse(s)); }
function substantive(s, min) {
  return typeof s === "string" && s.trim().length >= (min || SUBSTANTIVE);
}
function histogram(values) {
  const out = {};
  values.forEach((v) => { out[v] = (out[v] || 0) + 1; });
  return Object.fromEntries(Object.entries(out).sort((a, b) =>
    String(a[0]).localeCompare(String(b[0]), undefined, { numeric: true })));
}
function canonicalUrlIssue(raw) {
  let u;
  try { u = new URL(raw); } catch (e) { return "unparseable"; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return "non-http-scheme";
  if (u.hash) return "fragment-present";
  if (u.username || u.password) return "credentials-in-url";
  for (const k of u.searchParams.keys())
    if (/^(utm_|fbclid$|gclid$)/i.test(k)) return "tracking-params";
  if (u.hostname !== u.hostname.toLowerCase()) return "host-not-lowercase";
  return null;
}
function comparatorType(r) {
  const explicit = r.comparatorType || r.comparatorKind;
  if (typeof explicit === "string" && explicit.trim())
    return "explicit:" + explicit.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").slice(0, 40);
  return substantive(r.comparatorDerivation) ? "documented-derivation" : "undocumented";
}
function fetchClass(ev) {
  for (const f of FETCH_FIELDS) {
    const v = ev && ev[f];
    if (typeof v === "string" && v.trim()) {
      const t = v.toLowerCase();
      if (/excerpt|search|snippet|index/.test(t)) return "excerpt-level";
      if (/direct|fetch|full|page/.test(t)) return "direct-fetch";
      return "explicit-other";
    }
  }
  return "unknown";
}

function auditLedgers(files) {
  /* Reused chain verification + duplicates; throws (refusal) on
   * unreadable/malformed/structurally invalid input. */
  const inventory = inventoryLedgers(files);
  const findings = new Map(); // code -> {code,severity,count,ids:Set}
  function add(code, severity, id) {
    if (!findings.has(code))
      findings.set(code, { code, severity, count: 0, ids: new Set() });
    const f = findings.get(code);
    f.count++;
    if (id) f.ids.add(id);
  }
  if (!inventory.ok)
    inventory.errors.forEach(() => add("chain-verification-failed", "error", null));

  /* Re-read records (read-only) for per-record checks; inventory has
   * already refused anything structurally invalid. */
  const records = [];
  files.forEach((file) => {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    (Array.isArray(data) ? data : data.records).forEach((r) =>
      records.push({ file: path.basename(file), r }));
  });

  const compTypes = [], fetchClasses = [], evidencePerRecord = [],
    rootsPerRecord = [], tieClasses = [], voidClasses = [],
    subjects = [], rootUse = new Map(), urlUse = new Map(),
    passageHashUse = new Map();
  let evidenceItems = 0, domainFieldRecords = 0, rationalePresent = 0,
    derivationPresent = 0, exact050 = 0;

  records.forEach(({ r }) => {
    const id = r.id;
    const scorable = r.status === "locked";
    if (!scorable) add("record-not-locked", "error", id);
    subjects.push(typeof r.subject === "string" ? r.subject : "(missing)");
    if (typeof r.domain === "string" && r.domain.trim()) domainFieldRecords++;
    if (substantive(r.probabilityRationale)) rationalePresent++;
    else add("probability-rationale-missing-or-thin", "warning", id);
    if (substantive(r.comparatorDerivation)) derivationPresent++;

    /* Probabilities: open band (0.02,0.98) or documented range. */
    [["probability", "probabilityRange"], ["comparatorProbability", "comparatorRange"]]
      .forEach(([k, rangeKey]) => {
        const v = r[k];
        if (typeof v !== "number" || !isFinite(v)) {
          add(k === "probability" ? "probability-missing-or-non-numeric"
            : "comparator-missing-or-non-numeric", "error", id);
        } else if (!(v > 0.02 && v < 0.98) && !substantive(r[rangeKey], 8)) {
          add(k === "probability" ? "probability-outside-open-band-002-098"
            : "comparator-outside-open-band-002-098", "error", id);
        }
      });

    /* Comparator type + never silently default 0.50. */
    const ctype = comparatorType(r);
    compTypes.push(ctype);
    if (ctype === "undocumented")
      add("comparator-undocumented", "warning", id);
    if (r.comparatorProbability === 0.5) {
      exact050++;
      if (scorable && ctype === "undocumented")
        add("comparator-default-050-undocumented", "error", id);
      else if (scorable)
        add("comparator-exact-050-documented", "warning", id);
    }

    /* Counter-search + independence roots. */
    if (!substantive(r.counterSearch, 10))
      add("counter-search-missing-or-thin", "error", id);
    const roots = Array.isArray(r.independenceRoots) ? r.independenceRoots : [];
    rootsPerRecord.push(roots.length);
    if (!roots.length) add("independence-roots-missing", "error", id);
    if (new Set(roots).size !== roots.length)
      add("independence-roots-duplicated-within-record", "warning", id);
    roots.forEach((root) => {
      const k = String(root);
      if (!rootUse.has(k)) rootUse.set(k, new Set());
      rootUse.get(k).add(id);
    });

    /* Tie/void rules: presence is an error, class is reported. */
    [["tieRule", "tie", tieClasses], ["voidRule", "void", voidClasses]]
      .forEach(([k, kind, sink]) => {
        if (!substantive(r[k], 8)) {
          add(kind + "-rule-missing-or-thin", "error", id);
          sink.push("missing-or-thin");
        } else {
          sink.push(pl.ruleAuthorizes(kind, r[k])
            ? "authorizes-unscored" : "deterministic-or-silent");
        }
      });

    /* Evidence provenance completeness. */
    const evs = Array.isArray(r.evidence) ? r.evidence : [];
    evidencePerRecord.push(evs.length);
    if (!evs.length) add("evidence-missing", "error", id);
    if (evs.length === 1) add("evidence-single-item", "warning", id);
    evs.forEach((ev) => {
      evidenceItems++;
      fetchClasses.push(fetchClass(ev || {}));
      if (!ev || typeof ev !== "object") {
        add("evidence-item-not-object", "error", id); return;
      }
      if (!substantive(ev.source, 3)) add("evidence-source-missing", "error", id);
      const url = ev.canonicalUrl || ev.url;
      if (!substantive(url, 8)) add("evidence-url-missing", "error", id);
      else {
        const issue = canonicalUrlIssue(String(url));
        if (issue === "unparseable" || issue === "non-http-scheme" ||
            issue === "credentials-in-url")
          add("evidence-url-invalid", "error", id);
        else if (issue) add("evidence-url-non-canonical-" + issue, "warning", id);
        const uk = String(url);
        urlUse.set(uk, (urlUse.get(uk) || 0) + 1);
      }
      if (!isDate(ev.retrievedAt)) add("evidence-retrieved-at-invalid", "error", id);
      else if (isDate(r.lockedAt) && Date.parse(ev.retrievedAt) > Date.parse(r.lockedAt))
        add("evidence-retrieved-after-lock", "error", id);
      if (!substantive(ev.locator, 3)) add("evidence-locator-missing", "error", id);
      if (typeof ev.passageSha256 !== "string" ||
          !/^[0-9a-f]{64}$/i.test(ev.passageSha256))
        add("evidence-passage-sha256-malformed", "error", id);
      else {
        passageHashUse.set(ev.passageSha256.toLowerCase(),
          (passageHashUse.get(ev.passageSha256.toLowerCase()) || 0) + 1);
        if (typeof ev.passage !== "string" || !ev.passage)
          add("evidence-passage-missing", "error", id);
        else if (ce.sha256Hex(ev.passage) !== ev.passageSha256.toLowerCase())
          add("evidence-passage-sha256-mismatch", "error", id);
      }
    });
  });

  const findingList = [...findings.values()]
    .map((f) => ({ code: f.code, severity: f.severity, count: f.count,
      ids: [...f.ids].sort() }))
    .sort((a, b) => a.code.localeCompare(b.code));
  const errorCount = findingList.filter((f) => f.severity === "error")
    .reduce((n, f) => n + f.count, 0);
  const warningCount = findingList.filter((f) => f.severity === "warning")
    .reduce((n, f) => n + f.count, 0);
  const subjectCounts = histogram(subjects);
  const sharedRoots = [...rootUse.values()].filter((s) => s.size > 1);

  return {
    ok: errorCount === 0 && inventory.ok,
    tool: "prediction-provenance-audit-b36",
    files: inventory.files.map((f) => f.name),
    chain: {
      ok: inventory.ok,
      chains: inventory.totals.chains,
      records: inventory.totals.records,
      uniqueIds: inventory.totals.uniqueIds,
      uniqueHashes: inventory.totals.uniqueHashes,
      uniquePropositions: inventory.totals.uniquePropositions,
      duplicateIdGroups: inventory.duplicates.ids.length,
      duplicateHashGroups: inventory.duplicates.hashes.length,
      duplicatePropositionGroups: inventory.duplicates.propositions.length,
      resolvedN: inventory.totals.resolvedN,
    },
    counts: {
      records: records.length,
      evidenceItems,
      evidencePerRecord: histogram(evidencePerRecord),
      independenceRootsPerRecord: histogram(rootsPerRecord),
      distinctIndependenceRoots: rootUse.size,
      sharedIndependenceRoots: sharedRoots.length,
      maxRecordsSharingOneRoot: sharedRoots.length
        ? Math.max(...sharedRoots.map((s) => s.size)) : (records.length ? 1 : 0),
      distinctEvidenceUrls: urlUse.size,
      reusedEvidenceUrls: [...urlUse.values()].filter((n) => n > 1).length,
      distinctPassageHashes: passageHashUse.size,
      reusedPassageHashes: [...passageHashUse.values()].filter((n) => n > 1).length,
      comparatorTypes: histogram(compTypes),
      comparatorExact050: exact050,
      comparatorDerivationPresent: derivationPresent,
      probabilityRationalePresent: rationalePresent,
      tieRuleClasses: histogram(tieClasses),
      voidRuleClasses: histogram(voidClasses),
      fetchProvenance: histogram(fetchClasses),
      distinctSubjects: Object.keys(subjectCounts).length,
      largestSubjectCluster: Math.max(0, ...Object.values(subjectCounts)),
      subjectClusterSizes: histogram(Object.values(subjectCounts)),
      domainFieldRecords,
      domainUnknownRecords: records.length - domainFieldRecords,
    },
    findings: findingList,
    errorCount,
    warningCount,
    note: "Counts, codes and ids only; no proposition/claim/passage text. " +
      "Fetch provenance and comparator type are unknown/undocumented " +
      "where the record carries no explicit field — never invented. " +
      "Awards no rating; rating remains 3.8/5 frozen.",
  };
}

function main(argv) {
  const args = argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log("Usage: node tools/prediction-provenance-audit.js <ledger.json> [more...]");
    return 0;
  }
  let report;
  try {
    report = auditLedgers(args);
  } catch (e) {
    console.error(e.message);
    return 1;
  }
  console.log(JSON.stringify(report, null, 2));
  return report.ok ? 0 : 1;
}

if (require.main === module) process.exitCode = main(process.argv);
module.exports = { auditLedgers, comparatorType, fetchClass, canonicalUrlIssue };
