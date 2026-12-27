"use strict";
/* ApexVoidX B25 / A7: deterministic ledger-head hash-manifest generator.
 *
 * Purpose: produce the exact bytes an owner-approved external anchor
 * (git commit, OpenTimestamps, public post, signed tag) would bind to,
 * WITHOUT performing any anchoring. This module makes no network
 * calls, spends nothing, publishes nothing, and changes no scoring.
 *
 * Content boundary (enforced, not just conventional): inputs are an
 * allowlist — per ledger only {ledgerId, headHash, recordCount}. Any
 * extra field (proposition, evidence, probability, ...) is refused,
 * so pointing this at raw ledger records fails instead of leaking
 * record content into a manifest meant to be shown externally.
 * Callers must verify the ledger chain first (prediction-ledger.js
 * verifyLedger) and pass only its head hash + count; a head hash of
 * an unverified chain anchors nothing meaningful.
 *
 * Determinism: entries are sorted by ledgerId, serialization is
 * canonical JSON (sorted keys, no whitespace), and the manifest
 * deliberately contains NO self-asserted timestamp — time is what
 * the external anchor supplies; a timestamp written here would be
 * exactly the self-attestation anchoring exists to replace. Same
 * inputs therefore always produce byte-identical output.
 *
 * Chaining: previousManifestHash links each manifest to the prior
 * anchored manifest, so a skipped/replaced tranche is detectable
 * when the full sequence is presented. It does not prevent parallel
 * unanchored ledgers (see docs/ledger-anchoring-decision-pack.md).
 */
const ce = require("../site/assets/competitive-engine.js");

const VERSION = "apexvoidx-anchor-manifest-v1";
const KIND = "ledger-head-hash-manifest";
const ENTRY_FIELDS = ["headHash", "ledgerId", "recordCount"];
const MANIFEST_FIELDS = ["entries", "kind", "manifestHash",
  "previousManifestHash", "totalRecords", "version"];
const HASH_RE = /^[0-9a-f]{64}$/;
const LEDGER_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/;

function canonical(v) {
  if (v === null || typeof v === "string" || typeof v === "boolean")
    return JSON.stringify(v);
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new Error("canonical: non-finite number");
    return JSON.stringify(v);
  }
  if (Array.isArray(v))
    return "[" + v.map(canonical).join(",") + "]";
  if (v && typeof v === "object")
    return "{" + Object.keys(v).sort().map(
      k => JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
  throw new Error("canonical: unsupported value type " + typeof v);
}

function checkEntry(e, i) {
  const where = "entries[" + i + "]";
  if (!e || typeof e !== "object" || Array.isArray(e))
    throw new Error(where + " must be an object");
  const extra = Object.keys(e).filter(k => ENTRY_FIELDS.indexOf(k) < 0);
  if (extra.length)
    throw new Error(where + " has non-allowlisted field(s) " +
      extra.sort().join(", ") + " — manifests carry head hashes and " +
      "counts only, never record content");
  if (typeof e.ledgerId !== "string" || !LEDGER_ID_RE.test(e.ledgerId))
    throw new Error(where + ".ledgerId must be a stable slug");
  if (typeof e.headHash !== "string" || !HASH_RE.test(e.headHash))
    throw new Error(where + ".headHash must be 64 lowercase hex chars " +
      "(the verified ledger head hash; GENESIS/empty ledgers are not anchorable)");
  if (!Number.isInteger(e.recordCount) || e.recordCount < 1)
    throw new Error(where + ".recordCount must be a positive integer");
  return { ledgerId: e.ledgerId, headHash: e.headHash,
    recordCount: e.recordCount };
}

function normalizeEntries(entries) {
  if (!Array.isArray(entries) || entries.length === 0)
    throw new Error("entries must be a non-empty array — anchoring " +
      "an empty manifest proves nothing");
  const norm = entries.map(checkEntry);
  const seen = new Set();
  for (const e of norm) {
    if (seen.has(e.ledgerId))
      throw new Error("duplicate ledgerId " + e.ledgerId);
    seen.add(e.ledgerId);
  }
  norm.sort((a, b) => a.ledgerId < b.ledgerId ? -1 :
    a.ledgerId > b.ledgerId ? 1 : 0);
  return norm;
}

function manifestHashOf(body) {
  return ce.sha256Hex(canonical(body));
}

function buildManifest(entries, opts) {
  opts = opts || {};
  const extraOpts = Object.keys(opts).filter(
    k => k !== "previousManifestHash");
  if (extraOpts.length)
    throw new Error("unknown option(s) " + extraOpts.sort().join(", ") +
      " — no timestamps or labels are accepted; time comes from the anchor");
  const prev = opts.previousManifestHash == null
    ? null : opts.previousManifestHash;
  if (prev !== null && (typeof prev !== "string" || !HASH_RE.test(prev)))
    throw new Error("previousManifestHash must be null or 64 lowercase hex chars");
  const norm = normalizeEntries(entries);
  const body = {
    version: VERSION,
    kind: KIND,
    entries: norm,
    totalRecords: norm.reduce((s, e) => s + e.recordCount, 0),
    previousManifestHash: prev,
  };
  return Object.freeze(Object.assign({}, body,
    { manifestHash: manifestHashOf(body) }));
}

/* Exact bytes to commit / stamp / sign. Trailing newline so the file
 * is a well-formed text file; the newline is part of the anchored
 * bytes and must be preserved when verifying an anchor proof. */
function canonicalManifestBytes(manifest) {
  const v = verifyManifest(manifest);
  if (!v.ok) throw new Error("refusing to serialize invalid manifest: " +
    v.errors.join("; "));
  return canonical(manifest) + "\n";
}

/* One-line digest for a public post: binds the manifest hash and
 * counts, reveals no ledger ids, head hashes, or record content. */
function digestLine(manifest) {
  const v = verifyManifest(manifest);
  if (!v.ok) throw new Error("refusing digest of invalid manifest: " +
    v.errors.join("; "));
  return "APEXVOIDX-ANCHOR v1 manifest=" + manifest.manifestHash +
    " ledgers=" + manifest.entries.length +
    " records=" + manifest.totalRecords +
    " prev=" + (manifest.previousManifestHash || "none");
}

/* Verify structure + self-hash, and optionally that the manifest
 * matches a freshly supplied set of ledger heads (tamper / stale /
 * selective-omission check against current state). */
function verifyManifest(manifest, entries) {
  const errors = [];
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest))
    return { ok: false, errors: ["manifest must be an object"] };
  const extra = Object.keys(manifest).filter(
    k => MANIFEST_FIELDS.indexOf(k) < 0);
  if (extra.length)
    errors.push("non-allowlisted manifest field(s): " +
      extra.sort().join(", "));
  if (manifest.version !== VERSION)
    errors.push("version must be " + VERSION);
  if (manifest.kind !== KIND)
    errors.push("kind must be " + KIND);
  if (manifest.previousManifestHash !== null &&
      (typeof manifest.previousManifestHash !== "string" ||
       !HASH_RE.test(manifest.previousManifestHash)))
    errors.push("previousManifestHash must be null or 64 lowercase hex chars");
  let norm = null;
  try { norm = normalizeEntries(manifest.entries); }
  catch (e) { errors.push(e.message); }
  if (norm) {
    if (canonical(norm) !== canonical(manifest.entries))
      errors.push("entries are not in canonical (ledgerId-sorted) order");
    const total = norm.reduce((s, e) => s + e.recordCount, 0);
    if (manifest.totalRecords !== total)
      errors.push("totalRecords " + manifest.totalRecords +
        " does not match sum of recordCounts " + total);
  }
  if (typeof manifest.manifestHash !== "string" ||
      !HASH_RE.test(manifest.manifestHash)) {
    errors.push("manifestHash must be 64 lowercase hex chars");
  } else if (norm && manifest.version === VERSION &&
             manifest.kind === KIND) {
    const body = {
      version: manifest.version, kind: manifest.kind,
      entries: manifest.entries, totalRecords: manifest.totalRecords,
      previousManifestHash: manifest.previousManifestHash,
    };
    if (manifestHashOf(body) !== manifest.manifestHash)
      errors.push("manifestHash mismatch — manifest was altered " +
        "after generation (tamper or corruption)");
  }
  if (entries !== undefined) {
    let supplied = null;
    try { supplied = normalizeEntries(entries); }
    catch (e) { errors.push("supplied entries invalid: " + e.message); }
    if (supplied && norm && canonical(supplied) !== canonical(norm))
      errors.push("manifest entries do not match supplied ledger " +
        "heads (head/count changed, ledger added, or ledger omitted)");
  }
  return { ok: errors.length === 0, errors };
}

module.exports = {
  VERSION, KIND, buildManifest, canonicalManifestBytes, digestLine,
  verifyManifest, canonical,
};

/* CLI: node tools/anchor-manifest.js <heads.json> [previousManifestHash]
 * heads.json: [{"ledgerId": "...", "headHash": "...", "recordCount": N}]
 * or {"entries": [...]}. Prints canonical manifest bytes to stdout
 * and the digest line to stderr. Reads only the file named; the
 * allowlist refusal means a full ledger file is rejected, not mined. */
if (require.main === module) {
  const fs = require("node:fs");
  const args = process.argv.slice(2);
  if (args.length < 1 || args.length > 2 || args[0] === "--help") {
    console.error("usage: node tools/anchor-manifest.js <heads.json> " +
      "[previousManifestHash]");
    process.exit(args[0] === "--help" ? 0 : 2);
  }
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(args[0], "utf8")); }
  catch (e) {
    console.error("cannot read/parse " + args[0] + ": " + e.message);
    process.exit(2);
  }
  const entries = Array.isArray(parsed) ? parsed : parsed.entries;
  try {
    const manifest = buildManifest(entries,
      { previousManifestHash: args[1] || null });
    process.stdout.write(canonicalManifestBytes(manifest));
    console.error(digestLine(manifest));
  } catch (e) {
    console.error("refused: " + e.message);
    process.exit(1);
  }
}
