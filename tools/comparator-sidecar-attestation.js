"use strict";
/* ApexVoidX B37: comparator sidecar attestation validator.
 * Pure Node, read-only, deterministic, fail-closed.
 *
 * B36 (tools/prediction-provenance-audit.js) found 5 earliest locked
 * records whose comparator is exactly 0.50 with no documented
 * derivation/type (error comparator-default-050-undocumented).
 * Those records are hash-bound in the prediction ledger chain:
 * editing them to add a derivation would break the chain and
 * rewrite lock-time history, so remediation must live OUTSIDE the
 * ledger, in a sidecar attestation file that binds to each record
 * by id + full record hash and records an owner decision. This
 * tool validates that sidecar. It never edits, scores, resolves,
 * publishes or deploys anything; rating remains 3.8/5 frozen and
 * the frozen grader is untouched.
 *
 * What a valid sidecar does and does not do:
 *   - It accounts for every B36-flagged record under exactly one
 *     owner option (below), so no flagged record is silently
 *     counted or silently dropped.
 *   - It does NOT make the B36 audit pass: the original records
 *     still carry an undocumented 0.50, B36 still reports the
 *     error, and both results must be reported together. A sidecar
 *     is disclosure/accounting, never retroactive documentation
 *     laundering.
 *   - It does NOT prove a derivation was the actual basis at lock
 *     time. Checks are structural: binding, timing, form. The
 *     contemporaneous-evidence option additionally requires
 *     evidence retrieved at or before lockedAt, but a retrievedAt
 *     in a sidecar is self-asserted unless the evidence carries an
 *     independently timestamped anchor (see the B37 doc).
 *
 * Owner options per flagged record:
 *   "exclude-from-comparator-gate"  accounted, never counted
 *       toward a beating-locked-comparators gate or comparator
 *       delta. The fail-closed default when no contemporaneous
 *       documentation exists. No derivation/evidence may be
 *       supplied with this option.
 *   "contemporaneous-evidence"      owner attests a derivation
 *       that existed at lock time: explicit comparatorType,
 *       substantive comparatorDerivation, and >=1 evidence item
 *       (source, http(s) URL, retrievedAt <= lockedAt, locator,
 *       passage whose SHA-256 matches passageSha256). Only this
 *       option is gate-countable, and only as an owner-policy
 *       decision recorded before the record deadline.
 *   "accept-disclosed-default"      owner explicitly accepts the
 *       0.50 as a fixed strawman comparator
 *       (strawmanAcknowledged:true). Counted in a separate
 *       strawman-only bucket, never gate-countable, never mixed
 *       with documented comparators.
 * Any other option (including a prospective superseding lock,
 * which needs its own lock milestone and duplicate-proposition
 * handling) is refused here, fail-closed.
 *
 * Fail-closed rules:
 *   - Flagged set is taken from the B36 audit, not from the
 *     sidecar: an attestation for a record B36 did not flag
 *     (documented, non-0.50, or unknown id) is refused — locked
 *     fields govern and a sidecar must never override them.
 *   - Every flagged record needs exactly one valid attestation;
 *     missing, duplicate, hash-mismatched or invalid entries
 *     leave the record unremediated and ok:false.
 *   - decidedBy must be "owner"; decidedAt must be after
 *     lockedAt (an attestation predating the lock is backdated),
 *     strictly before the record deadline, and not future-dated
 *     relative to `now` (injectable for determinism). Disclosure
 *     must be substantive.
 *   - Strict schema: unknown top-level / entry / evidence fields
 *     are refused, so override fields (probability,
 *     comparatorProbability, ...) cannot be smuggled in.
 *   - Chain failure or any other B36 error-severity finding keeps
 *     ok:false: this tool remediates only the undocumented-0.50
 *     finding and cannot paper over anything else.
 *   - Optional expectedFlaggedCount pins the flagged-set size
 *     (5 for the B36 finding); a mismatch is refused, so a
 *     different set can never be remediated by accident.
 *
 * Content discipline: counts, option names, finding codes, record
 * ids and 12-char hash prefixes only. Proposition, derivation,
 * disclosure, passage, source and URL text is never printed or
 * returned. The report carries the sidecar's canonical SHA-256 so
 * the exact attested content can be anchored in a register
 * without publishing it. Sidecars contain derivation/evidence
 * text and stay workspace-only: never commit or publish one.
 *
 * Usage: node tools/comparator-sidecar-attestation.js \
 *          --sidecar <sidecar.json> [--expect-flagged 5] \
 *          [--now <ISO>] <ledger.json> [more...]
 *        (supply the full ledger chain, as for B36)
 * Exit 0 only when ok:true; exit 1 on refusal or any finding.
 */
const fs = require("node:fs");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const { auditLedgers, canonicalUrlIssue } =
  require("./prediction-provenance-audit.js");

const SCHEMA = "comparator-sidecar-attestation-v1";
const OPTIONS = [
  "exclude-from-comparator-gate",
  "contemporaneous-evidence",
  "accept-disclosed-default",
];
const COMMON_KEYS = ["recordId", "recordHash", "option", "decidedBy",
  "decidedAt", "disclosure"];
const OPTION_KEYS = {
  "exclude-from-comparator-gate": [],
  "contemporaneous-evidence":
    ["comparatorType", "comparatorDerivation", "evidence"],
  "accept-disclosed-default": ["strawmanAcknowledged"],
};
const EVIDENCE_KEYS = ["source", "url", "canonicalUrl", "retrievedAt",
  "locator", "passage", "passageSha256"];
const ID_SLUG = /^[A-Za-z0-9._-]{1,64}$/;

function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function isDate(s) {
  return typeof s === "string" && !isNaN(Date.parse(s));
}
function substantive(s, min) {
  return typeof s === "string" && s.trim().length >= (min || 20);
}
function histogram(values) {
  const out = {};
  values.forEach((v) => { out[v] = (out[v] || 0) + 1; });
  return Object.fromEntries(Object.entries(out).sort((a, b) =>
    String(a[0]).localeCompare(String(b[0]))));
}

/* Validate one contemporaneous-evidence item; returns error codes
 * (and warning codes for non-canonical URLs, as in B36). */
function evidenceIssues(ev, lockedAt) {
  const errors = [], warnings = [];
  if (!plainObject(ev)) return { errors: ["evidence-item-not-object"], warnings };
  Object.keys(ev).forEach((k) => {
    if (!EVIDENCE_KEYS.includes(k)) errors.push("evidence-unknown-field");
  });
  if (!substantive(ev.source, 3)) errors.push("evidence-source-missing");
  const url = ev.canonicalUrl || ev.url;
  if (!substantive(url, 8)) errors.push("evidence-url-missing");
  else {
    const issue = canonicalUrlIssue(String(url));
    if (issue === "unparseable" || issue === "non-http-scheme" ||
        issue === "credentials-in-url")
      errors.push("evidence-url-invalid");
    else if (issue) warnings.push("evidence-url-non-canonical-" + issue);
  }
  if (!isDate(ev.retrievedAt)) errors.push("evidence-retrieved-at-invalid");
  else if (isDate(lockedAt) && Date.parse(ev.retrievedAt) > Date.parse(lockedAt))
    errors.push("evidence-retrieved-after-lock");
  if (!substantive(ev.locator, 3)) errors.push("evidence-locator-missing");
  if (typeof ev.passageSha256 !== "string" ||
      !/^[0-9a-f]{64}$/i.test(ev.passageSha256))
    errors.push("evidence-passage-sha256-malformed");
  else if (typeof ev.passage !== "string" || !ev.passage)
    errors.push("evidence-passage-missing");
  else if (ce.sha256Hex(ev.passage) !== ev.passageSha256.toLowerCase())
    errors.push("evidence-passage-sha256-mismatch");
  return { errors, warnings };
}

function validateSidecar(input) {
  const opts = input || {};
  const ledgerFiles = opts.ledgerFiles || [];
  let sidecar = opts.sidecar;
  if (sidecar === undefined && opts.sidecarFile) {
    let raw;
    try { raw = fs.readFileSync(opts.sidecarFile, "utf8"); }
    catch (e) {
      throw new Error("refused: sidecar file unreadable");
    }
    try { sidecar = JSON.parse(raw); }
    catch (e) {
      throw new Error("refused: sidecar file is not valid JSON");
    }
  }
  const now = opts.now || new Date().toISOString();
  if (!isDate(now)) throw new Error("refused: now is not a parseable date");

  /* Flagged set and chain state come from B36, never the sidecar.
   * Throws (refusal) on unreadable/malformed ledger input. */
  const audit = auditLedgers(ledgerFiles);
  const flaggedFinding = audit.findings.find(
    (f) => f.code === "comparator-default-050-undocumented");
  const flaggedIds = flaggedFinding ? flaggedFinding.ids.slice() : [];
  const otherErrors = audit.findings
    .filter((f) => f.severity === "error" &&
      f.code !== "comparator-default-050-undocumented")
    .map((f) => ({ code: f.code, count: f.count }));

  /* Re-read only the binding/timing fields per record. */
  const records = new Map();
  ledgerFiles.forEach((file) => {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    (Array.isArray(data) ? data : data.records).forEach((r) => {
      if (r && typeof r.id === "string" && !records.has(r.id))
        records.set(r.id, {
          hash: r.hash, lockedAt: r.lockedAt, deadline: r.deadline,
          status: r.status,
          comparatorProbability: r.comparatorProbability,
        });
    });
  });

  const findings = new Map(); // code -> count
  const warningCounts = new Map();
  const bump = (map, code) => map.set(code, (map.get(code) || 0) + 1);
  const refused = [];   // {recordId|null, codes[]}
  const remediated = []; // {id, hashPrefix, option}
  const seenAttested = new Set();

  if (!plainObject(sidecar)) {
    bump(findings, "sidecar-not-object");
    sidecar = {};
  } else {
    Object.keys(sidecar).forEach((k) => {
      if (k !== "schema" && k !== "attestations")
        bump(findings, "sidecar-unknown-field");
    });
    if (sidecar.schema !== SCHEMA) bump(findings, "sidecar-schema-mismatch");
    if (!Array.isArray(sidecar.attestations))
      bump(findings, "sidecar-attestations-not-array");
  }
  const attestations = Array.isArray(sidecar.attestations)
    ? sidecar.attestations : [];

  if (opts.expectedFlaggedCount !== undefined &&
      opts.expectedFlaggedCount !== flaggedIds.length)
    bump(findings, "flagged-count-mismatch");

  attestations.forEach((entry) => {
    const codes = [];
    const echoId = plainObject(entry) &&
        typeof entry.recordId === "string" && ID_SLUG.test(entry.recordId)
      ? entry.recordId : null;
    if (!plainObject(entry)) {
      bump(findings, "attestation-not-object");
      refused.push({ recordId: null, codes: ["attestation-not-object"] });
      return;
    }
    const record = typeof entry.recordId === "string"
      ? records.get(entry.recordId) : undefined;
    if (!record) codes.push("attestation-unknown-record");
    else if (!flaggedIds.includes(entry.recordId))
      codes.push("attestation-record-not-flagged");
    if (typeof entry.recordId === "string") {
      if (seenAttested.has(entry.recordId))
        codes.push("attestation-duplicate");
      seenAttested.add(entry.recordId);
    }
    const optionKnown = OPTIONS.includes(entry.option);
    if (!optionKnown) codes.push("attestation-option-unsupported");
    const allowed = COMMON_KEYS.concat(
      optionKnown ? OPTION_KEYS[entry.option] : []);
    Object.keys(entry).forEach((k) => {
      if (!allowed.includes(k)) codes.push("attestation-unknown-field");
    });
    COMMON_KEYS.forEach((k) => {
      if (entry[k] === undefined) codes.push("attestation-missing-field");
    });
    if (record) {
      if (typeof entry.recordHash !== "string" ||
          entry.recordHash.toLowerCase() !== String(record.hash).toLowerCase())
        codes.push("attestation-record-hash-mismatch");
      if (record.status !== "locked")
        codes.push("attestation-record-not-locked");
      if (record.comparatorProbability !== 0.5)
        codes.push("attestation-comparator-not-exact-050");
    }
    if (entry.decidedBy !== "owner")
      codes.push("attestation-decided-by-not-owner");
    if (!substantive(entry.disclosure))
      codes.push("attestation-disclosure-missing-or-thin");
    if (!isDate(entry.decidedAt))
      codes.push("attestation-decided-at-invalid");
    else {
      if (Date.parse(entry.decidedAt) > Date.parse(now))
        codes.push("attestation-decided-at-future");
      if (record && isDate(record.lockedAt) &&
          Date.parse(entry.decidedAt) <= Date.parse(record.lockedAt))
        codes.push("attestation-decided-at-not-after-lock");
      if (record && !isDate(record.deadline))
        codes.push("attestation-record-deadline-unparseable");
      else if (record &&
          Date.parse(entry.decidedAt) >= Date.parse(record.deadline))
        codes.push("attestation-decided-at-not-before-deadline");
    }
    if (entry.option === "contemporaneous-evidence") {
      const t = entry.comparatorType;
      if (typeof t !== "string" || !/^[a-z0-9][a-z0-9_-]{2,39}$/.test(t) ||
          t === "undocumented" || t === "default" || t === "fixed-0-50")
        codes.push("attestation-comparator-type-invalid");
      if (!substantive(entry.comparatorDerivation))
        codes.push("attestation-derivation-missing-or-thin");
      if (!Array.isArray(entry.evidence) || !entry.evidence.length)
        codes.push("attestation-evidence-missing");
      else entry.evidence.forEach((ev) => {
        const r = evidenceIssues(ev, record && record.lockedAt);
        r.errors.forEach((c) => codes.push(c));
        r.warnings.forEach((c) => bump(warningCounts, c));
      });
    }
    if (entry.option === "accept-disclosed-default" &&
        entry.strawmanAcknowledged !== true)
      codes.push("attestation-strawman-not-acknowledged");

    const uniqueCodes = [...new Set(codes)].sort();
    if (uniqueCodes.length) {
      uniqueCodes.forEach((c) => bump(findings, c));
      refused.push({ recordId: echoId, codes: uniqueCodes });
    } else {
      remediated.push({
        id: entry.recordId,
        hashPrefix: String(record.hash).slice(0, 12),
        option: entry.option,
      });
    }
  });

  const remediatedIds = new Set(remediated.map((r) => r.id));
  const unremediatedIds = flaggedIds.filter((id) => !remediatedIds.has(id));
  if (unremediatedIds.length)
    findings.set("flagged-record-unremediated", unremediatedIds.length);
  const byOption = histogram(remediated.map((r) => r.option));
  const findingList = [...findings.entries()]
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => a.code.localeCompare(b.code));

  return {
    ok: audit.chain.ok && otherErrors.length === 0 &&
      findingList.length === 0 && refused.length === 0 &&
      unremediatedIds.length === 0,
    tool: "comparator-sidecar-attestation-b37",
    schema: SCHEMA,
    sidecarCanonicalSha256: ce.sha256Hex(pl.canonical(sidecar)),
    chain: {
      ok: audit.chain.ok,
      records: audit.chain.records,
      resolvedN: audit.chain.resolvedN,
    },
    counts: {
      flagged: flaggedIds.length,
      attestations: attestations.length,
      remediated: remediated.length,
      unremediated: unremediatedIds.length,
      refusedAttestations: refused.length,
      byOption,
      gateCountableRemediated:
        byOption["contemporaneous-evidence"] || 0,
      excludedFromComparatorGate:
        byOption["exclude-from-comparator-gate"] || 0,
      strawmanOnly: byOption["accept-disclosed-default"] || 0,
      otherB36ErrorFindings:
        otherErrors.reduce((n, f) => n + f.count, 0),
    },
    flaggedIds,
    unremediatedIds,
    remediated: remediated.sort((a, b) => a.id.localeCompare(b.id)),
    refused,
    otherB36Errors: otherErrors,
    findings: findingList,
    warnings: [...warningCounts.entries()]
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => a.code.localeCompare(b.code)),
    note: "Counts, codes, ids and hash prefixes only; no claim, " +
      "derivation, disclosure or passage text. A valid sidecar " +
      "accounts for the flagged records; it does not edit them " +
      "and does not make the B36 audit pass. Awards no rating; " +
      "rating remains 3.8/5 frozen.",
  };
}

function main(argv) {
  const args = argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log("Usage: node tools/comparator-sidecar-attestation.js " +
      "--sidecar <sidecar.json> [--expect-flagged N] [--now ISO] " +
      "<ledger.json> [more...]");
    return 0;
  }
  const input = { ledgerFiles: [] };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--sidecar") input.sidecarFile = args[++i];
    else if (args[i] === "--expect-flagged")
      input.expectedFlaggedCount = Number(args[++i]);
    else if (args[i] === "--now") input.now = args[++i];
    else input.ledgerFiles.push(args[i]);
  }
  if (!input.sidecarFile) {
    console.error("refused: --sidecar <file> is required");
    return 1;
  }
  let report;
  try {
    report = validateSidecar(input);
  } catch (e) {
    console.error(e.message);
    return 1;
  }
  console.log(JSON.stringify(report, null, 2));
  return report.ok ? 0 : 1;
}

if (require.main === module) process.exitCode = main(process.argv);
module.exports = { validateSidecar, evidenceIssues, SCHEMA, OPTIONS };
