"use strict";
/* ApexVoidX A66: safe queue-protection flagging (counts only).
 *
 * A64 found the real queue carries no cohortAccounted/exempt flags,
 * so its 37 past-window records looked like expiry candidates even
 * though cohort protection is recorded elsewhere: the intake ledger
 * stores sha256(claim) for every accounted record, and the expiry
 * policy exempts named ids / recommended picks. Archiving from the
 * flag view alone could orphan cohort records.
 *
 * This tool derives protection from those sources of truth instead
 * of trusting (absent) flags:
 *  - cohort: sha256(claim) present in a hash-chain-verified intake
 *    ledger (chain break = refusal, never partial protection);
 *  - exempt: id in an owner-supplied exempt-id list, or
 *    recommendedPick === true (the Dec 22 expiry policy shape).
 *
 * Hard limits, enforced in code:
 *  - COUNTS ONLY in every report: claim text, ids and hashes are
 *    read solely to match, never echoed.
 *  - NEVER DOWNGRADE: an existing cohortAccounted/exempt === true is
 *    retained even if derivation does not reproduce it (counted as
 *    ownerFlagRetained for owner review); a false/absent flag that
 *    derivation contradicts is corrected to true in a flagged copy.
 *  - The CLI is dry-run by default and NEVER writes the queue file
 *    it read. --write-flagged-copy writes a NEW file (refuses an
 *    existing path, any input path, and anything inside this repo —
 *    queue data must never be committed), atomically via temp+rename,
 *    changing nothing except adding true protection flags: status,
 *    claim and every other field are byte-preserved per record.
 *  - Apply refuses malformed records, duplicate ids and duplicate
 *    claim hashes: ambiguous identity is an owner hygiene decision,
 *    not something to flag around.
 *  - Nothing here archives, releases, publishes or expires. The
 *    human-publication gate and DS-08 owner decision are untouched;
 *    this only makes the protected/unprotected split trustworthy.
 *
 * Same-model work is not independent verification. Rating frozen
 * 3.8/5; frozen grader untouched. */

const crypto = require("node:crypto");

const VERSION = "queue-protection-v1-2026-12-28";
const PENDING_STATUSES = ["draft-awaiting-tyson", "draft", "pending"];
const HEX64 = /^[0-9a-f]{64}$/;

function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function sha256Hex(s) {
  return crypto.createHash("sha256").update(s, "utf8").digest("hex");
}
/* Canonical JSON matching the intake logger's entry hash:
 * json.dumps(sort_keys=True, separators=(",",":")). Keys sorted
 * recursively; values are JSON primitives/arrays/objects only. */
function canonical(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  return "{" + Object.keys(v).sort().map(k =>
    JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
}
function entryHash(row) {
  const body = {};
  for (const k of Object.keys(row)) if (k !== "entry_sha256") body[k] = row[k];
  return sha256Hex(canonical(body));
}

/* Verify the intake ledger hash chain exactly as the logger does:
 * seq contiguous from 0, prev_sha256 links, entry hash recomputes.
 * Returns {hashes:Set, included, excluded} or {error}. A broken or
 * empty ledger is a refusal — partial protection is worse than none
 * because it looks complete. */
function verifyLedger(rows) {
  if (!Array.isArray(rows) || rows.length === 0)
    return { error: "intake ledger is empty or not an array" };
  const hashes = new Set();
  let prev = null, included = 0, excluded = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!plainObject(r)) return { error: "ledger row " + i + " malformed" };
    if (r.seq !== i) return { error: "ledger seq gap at row " + i };
    if ((r.prev_sha256 ?? null) !== prev)
      return { error: "ledger prev_sha256 break at row " + i };
    if (typeof r.entry_sha256 !== "string" || entryHash(r) !== r.entry_sha256)
      return { error: "ledger entry hash mismatch at row " + i };
    prev = r.entry_sha256;
    if (r.type === "intake_record") {
      if (typeof r.claim_sha256 !== "string" || !HEX64.test(r.claim_sha256))
        return { error: "ledger intake row " + i + " has no valid claim hash" };
      hashes.add(r.claim_sha256);
      if (r.eligibility === "included") included++;
      else if (r.eligibility === "excluded") excluded++;
    }
  }
  return { hashes, included, excluded, entries: rows.length };
}

function extractRecords(input) {
  if (Array.isArray(input)) return { records: input, wrapper: null };
  if (plainObject(input)) {
    for (const k of ["records", "queue", "items", "drafts"]) {
      if (Array.isArray(input[k])) return { records: input[k], wrapper: k };
    }
    return { error: "queue object has no records/queue/items/drafts array" };
  }
  return { error: "queue input must be an array or an object wrapping one" };
}

/* planProtection(queue, ledgerRows, exemptIds)
 * Pure, deterministic, counts only. */
function planProtection(queue, ledgerRows, exemptIds) {
  const errors = [];
  const extracted = extractRecords(queue);
  if (extracted.error) errors.push(extracted.error);
  const ledger = verifyLedger(ledgerRows);
  if (ledger.error) errors.push(ledger.error);
  const exemptSet = new Set();
  if (exemptIds !== undefined) {
    if (!Array.isArray(exemptIds) ||
        exemptIds.some(x => typeof x !== "string" || !x.trim()))
      errors.push("exemptIds must be an array of non-empty strings");
    else exemptIds.forEach(x => exemptSet.add(x));
  }
  if (errors.length)
    return { ok: false, version: VERSION, errors, counts: null,
      note: "refused: protection is never derived from a broken " +
        "ledger or unreadable queue" };

  const c = {
    total: extracted.records.length, pending: 0, otherStatus: 0,
    malformed: 0, missingId: 0, duplicateIds: 0,
    missingClaim: 0, duplicateClaimHashes: 0,
    ledgerEntries: ledger.entries, ledgerClaimHashes: ledger.hashes.size,
    ledgerIncluded: ledger.included, ledgerExcluded: ledger.excluded,
    exemptIdsSupplied: exemptSet.size,
    cohortDerivedPending: 0, exemptDerivedPending: 0,
    bothDerivedPending: 0, protectedPending: 0, unprotectedPending: 0,
    flagsToAdd: 0, falseFlagsCorrected: 0, ownerFlagsRetained: 0,
    ledgerHashesNotInQueue: 0, exemptIdsNotInQueue: 0,
  };
  const seenIds = new Set(), seenClaims = new Set(), matchedHashes = new Set();
  const matchedExempt = new Set();
  const decisions = [];

  for (const rec of extracted.records) {
    if (!plainObject(rec) || typeof rec.status !== "string" ||
        !rec.status.trim()) { c.malformed++; decisions.push(null); continue; }
    const id = typeof rec.id === "string" && rec.id.trim() ? rec.id : null;
    if (!id) c.missingId++;
    else if (seenIds.has(id)) c.duplicateIds++;
    else seenIds.add(id);
    const claim = typeof rec.claim === "string" ? rec.claim : null;
    let hash = null;
    if (claim === null || !claim.trim()) c.missingClaim++;
    else {
      hash = sha256Hex(claim);
      if (seenClaims.has(hash)) c.duplicateClaimHashes++;
      else seenClaims.add(hash);
    }
    const status = rec.status.trim().toLowerCase();
    if (PENDING_STATUSES.indexOf(status) < 0) {
      c.otherStatus++; decisions.push(null); continue;
    }
    c.pending++;
    const cohortDerived = hash !== null && ledger.hashes.has(hash);
    if (cohortDerived) matchedHashes.add(hash);
    const exemptDerived = (id !== null && exemptSet.has(id)) ||
      rec.recommendedPick === true;
    if (id !== null && exemptSet.has(id)) matchedExempt.add(id);
    if (cohortDerived) c.cohortDerivedPending++;
    if (exemptDerived) c.exemptDerivedPending++;
    if (cohortDerived && exemptDerived) c.bothDerivedPending++;
    /* Never downgrade an owner-set true flag. */
    const cohortFinal = cohortDerived || rec.cohortAccounted === true;
    const exemptFinal = exemptDerived || rec.exempt === true;
    if (rec.cohortAccounted === true && !cohortDerived) c.ownerFlagsRetained++;
    if (rec.exempt === true && !exemptDerived) c.ownerFlagsRetained++;
    if (rec.cohortAccounted === false && cohortDerived) c.falseFlagsCorrected++;
    if (rec.exempt === false && exemptDerived) c.falseFlagsCorrected++;
    if (cohortFinal && rec.cohortAccounted !== true) c.flagsToAdd++;
    if (exemptFinal && rec.exempt !== true) c.flagsToAdd++;
    if (cohortFinal || exemptFinal) c.protectedPending++;
    else c.unprotectedPending++;
    decisions.push({ cohortFinal, exemptFinal });
  }
  c.ledgerHashesNotInQueue = ledger.hashes.size - matchedHashes.size;
  c.exemptIdsNotInQueue = exemptSet.size - matchedExempt.size;
  c.reconciles = c.total === c.pending + c.otherStatus + c.malformed &&
    c.pending === c.protectedPending + c.unprotectedPending;
  c.applySafe = c.malformed === 0 && c.duplicateIds === 0 &&
    c.duplicateClaimHashes === 0 && c.missingId === 0 &&
    c.missingClaim === 0 && c.reconciles;
  return { ok: true, version: VERSION, counts: c, decisions,
    wrapper: extracted.wrapper,
    limits: [
      "counts only: claim text, ids and hashes are never echoed",
      "protection derived from hash-chain-verified intake ledger " +
        "plus supplied exempt ids / recommendedPick",
      "existing true flags are never downgraded; retained flags " +
        "need owner review",
      "this tool archives, releases, expires and publishes nothing",
      "unprotected pending still needs the DS-08 owner decision; " +
        "protected is not a quality or gate claim",
    ] };
}

/* applyProtectionFlags(queue, ledgerRows, exemptIds)
 * Returns {ok, flagged, counts} where flagged is a deep copy with
 * only true protection flags added, or a refusal. Input untouched. */
function applyProtectionFlags(queue, ledgerRows, exemptIds) {
  const plan = planProtection(queue, ledgerRows, exemptIds);
  if (!plan.ok) return plan;
  if (!plan.counts.applySafe)
    return { ok: false, version: VERSION, counts: plan.counts,
      errors: ["apply refused: malformed/duplicate/missing identity " +
        "in queue — owner hygiene decision required first"] };
  const flagged = JSON.parse(JSON.stringify(queue));
  const records = plan.wrapper ? flagged[plan.wrapper] : flagged;
  records.forEach((rec, i) => {
    const d = plan.decisions[i];
    if (!d) return;
    if (d.cohortFinal) rec.cohortAccounted = true;
    if (d.exemptFinal) rec.exempt = true;
  });
  return { ok: true, version: VERSION, counts: plan.counts, flagged,
    limits: plan.limits };
}

module.exports = { VERSION, PENDING_STATUSES, sha256Hex, canonical,
  entryHash, verifyLedger, planProtection, applyProtectionFlags };

/* CLI (offline):
 *   node tools/queue-protection.js <queue.json> <intake-ledger.jsonl>
 *        [--exempt-ids <ids.json|ids.txt>]
 *        [--write-flagged-copy <new-path-outside-repo>]
 * Dry-run counts only by default. The queue file read is NEVER
 * written; a flagged copy must be a new path outside this repo and
 * distinct from every input. Exit 0 ok, 2 usage/refusal. */
if (require.main === module) {
  const fs = require("node:fs");
  const path = require("node:path");
  const args = process.argv.slice(2);
  const positional = [];
  let exemptFile = null, writeCopy = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--exempt-ids" && args[i + 1]) exemptFile = args[++i];
    else if (args[i] === "--write-flagged-copy" && args[i + 1])
      writeCopy = args[++i];
    else if (!args[i].startsWith("--")) positional.push(args[i]);
    else { console.error("unexpected argument: " + args[i]); process.exit(2); }
  }
  if (positional.length !== 2) {
    console.error("usage: node tools/queue-protection.js <queue.json> " +
      "<intake-ledger.jsonl> [--exempt-ids <file>] " +
      "[--write-flagged-copy <new-path>]");
    process.exit(2);
  }
  const repoRoot = path.resolve(__dirname, "..");
  const insideRepo = p => {
    const r = path.resolve(p);
    return r === repoRoot || r.startsWith(repoRoot + path.sep);
  };
  const [queueFile, ledgerFile] = positional;
  for (const f of [queueFile, ledgerFile, exemptFile].filter(Boolean)) {
    if (insideRepo(f)) {
      console.error("refused: input inside repository; queue/ledger " +
        "data must never be committed");
      process.exit(2);
    }
  }
  let queue, ledgerRows, exemptIds;
  try {
    queue = JSON.parse(fs.readFileSync(path.resolve(queueFile), "utf8"));
    ledgerRows = fs.readFileSync(path.resolve(ledgerFile), "utf8")
      .split("\n").filter(l => l.trim()).map(l => JSON.parse(l));
    if (exemptFile) {
      const raw = fs.readFileSync(path.resolve(exemptFile), "utf8");
      exemptIds = raw.trim().startsWith("[")
        ? JSON.parse(raw)
        : raw.split("\n").map(s => s.trim()).filter(Boolean);
    }
  } catch (e) {
    console.error("refused: unreadable input (" + e.message + ")");
    process.exit(2);
  }
  const result = writeCopy
    ? applyProtectionFlags(queue, ledgerRows, exemptIds)
    : planProtection(queue, ledgerRows, exemptIds);
  if (!result.ok) {
    console.log(JSON.stringify({ ok: false, version: VERSION,
      errors: result.errors, counts: result.counts || null }, null, 2));
    process.exit(2);
  }
  let wrote = null;
  if (writeCopy) {
    const dest = path.resolve(writeCopy);
    const inputs = [queueFile, ledgerFile, exemptFile].filter(Boolean)
      .map(f => path.resolve(f));
    if (insideRepo(dest) || inputs.indexOf(dest) >= 0 ||
        fs.existsSync(dest)) {
      console.error("refused: flagged copy must be a new path outside " +
        "the repo, distinct from inputs, not overwriting anything");
      process.exit(2);
    }
    const tmp = dest + ".tmp-" + process.pid;
    fs.writeFileSync(tmp, JSON.stringify(result.flagged, null, 2) + "\n",
      { flag: "wx" });
    fs.renameSync(tmp, dest);
    wrote = "flagged copy written to a new workspace path (path not echoed)";
  }
  console.log(JSON.stringify({ ok: true, version: VERSION,
    counts: result.counts, wrote, limits: result.limits }, null, 2));
}
