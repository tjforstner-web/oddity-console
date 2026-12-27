"use strict";
/* ApexVoidX A64: DS-08 draft-queue triage (read-only, counts only).
 *
 * Gap this closes: the draft queue reached 60 (DS-08 escalates at
 * >=50 pending; B28 docs/gate-b-readiness-b28.md), yet the repo had
 * no tooling to triage it — counts were hand-carried into docs, and
 * the split that decides owner action (age, undated, cohort-
 * accounted / exempt, past the 3-day draft-expiry window) had to be
 * re-derived by eye each time. Hand counts drift; this computes
 * them deterministically from the queue file itself.
 *
 * Hard limits, enforced in code:
 *  - READ-ONLY. Nothing here releases, archives, deletes, publishes
 *    or edits a record. "Expiry candidate" is a count for the
 *    owner's decision, never an action. The human-publication gate
 *    is untouched: clearing DS-08 still needs owner review/release
 *    (or an owner expiry-policy decision), exactly as B28 states.
 *  - COUNTS ONLY. Only allowlisted metadata is read per record
 *    (status, a queued/created date, an expiry date, boolean
 *    cohortAccounted/exempt flags, and id solely to count
 *    duplicates). Claim text, propositions, grades, urls and every
 *    other field are never read into the output, and ids are never
 *    echoed. A test pins a content marker absent from the output.
 *  - NO SILENT DROPS. Malformed records are counted, undated and
 *    future-dated records get their own buckets, and totals
 *    reconcile: total = pending + otherStatus + malformed, and the
 *    age buckets sum to pending. A queue that cannot be parsed is
 *    refused (ok:false), never reported as empty — an unreadable
 *    queue must not read as "DS-08 clear".
 *  - Queue data never belongs in git: the CLI refuses a queue file
 *    located inside this repository.
 *
 * Same-model work is not independent verification. Rating is never
 * computed or awarded here (frozen 3.8/5 untouched). */

const VERSION = "queue-triage-v1-2026-12-27";
const DS08_THRESHOLD = 50;      /* escalate at >=50 pending (B28) */
const DRAFT_EXPIRY_DAYS = 3;    /* owner-approved draft expiry */
const PENDING_STATUSES = ["draft-awaiting-tyson", "draft", "pending"];
/* filedAt is the real queue schema field (55/60 records carry it;
 * the other 5 are genuinely undated). reviewBy is counted
 * separately as review-due, never as expiry. */
const DATE_FIELDS = ["queuedAt", "createdAt", "draftedAt", "filedAt", "date"];
const DAY_MS = 86400000;

function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/* Accept a bare array or a wrapper object. Anything else is a
 * refusal, not an empty queue. */
function extractRecords(input) {
  if (Array.isArray(input)) return { records: input };
  if (plainObject(input)) {
    for (const k of ["records", "queue", "items", "drafts"]) {
      if (Array.isArray(input[k])) return { records: input[k] };
    }
    return { error: "queue object has no records/queue/items/drafts array" };
  }
  return { error: "queue input must be an array or an object wrapping one" };
}

function recordDate(rec) {
  for (const f of DATE_FIELDS) {
    if (typeof rec[f] === "string" && rec[f].trim()) {
      const t = Date.parse(rec[f]);
      return isNaN(t) ? { invalid: true } : { t };
    }
  }
  return { missing: true };
}

/* triageQueue(input, {asOf, ds08Threshold, draftExpiryDays})
 * Pure and deterministic: same input + same asOf => same output. */
function triageQueue(input, opts) {
  opts = opts || {};
  const errors = [];
  const threshold = opts.ds08Threshold === undefined
    ? DS08_THRESHOLD : opts.ds08Threshold;
  const expiryDays = opts.draftExpiryDays === undefined
    ? DRAFT_EXPIRY_DAYS : opts.draftExpiryDays;
  if (!Number.isInteger(threshold) || threshold < 1)
    errors.push("ds08Threshold must be a positive integer");
  if (!(typeof expiryDays === "number" && expiryDays >= 0))
    errors.push("draftExpiryDays must be a non-negative number");
  const asOfMs = opts.asOf === undefined ? Date.now()
    : Date.parse(opts.asOf);
  if (isNaN(asOfMs)) errors.push("asOf must be a parseable date/time");

  const extracted = extractRecords(input);
  if (extracted.error) errors.push(extracted.error);
  if (errors.length) {
    return { ok: false, version: VERSION, errors,
      ds08: null, counts: null,
      note: "refused: an unreadable queue is never reported as " +
        "empty or DS-08-clear" };
  }

  const records = extracted.records;
  const byStatus = {};
  const ageBuckets = { "0-1d": 0, "2-3d": 0, "4-7d": 0, "8d+": 0,
    undated: 0, invalidDate: 0, futureDated: 0 };
  let pending = 0, otherStatus = 0, malformed = 0;
  let cohortAccounted = 0, exempt = 0, expiryCandidates = 0;
  let protectionFlagged = 0;
  let expiredByDate = 0, reviewDue = 0, missingId = 0, duplicateIds = 0;
  const seenIds = new Set();

  for (const rec of records) {
    if (!plainObject(rec) || typeof rec.status !== "string" ||
        !rec.status.trim()) { malformed++; continue; }
    const status = rec.status.trim().toLowerCase();
    byStatus[status] = (byStatus[status] || 0) + 1;

    if (typeof rec.id === "string" && rec.id.trim()) {
      if (seenIds.has(rec.id)) duplicateIds++;
      else seenIds.add(rec.id);
    } else missingId++;

    if (PENDING_STATUSES.indexOf(status) < 0) { otherStatus++; continue; }
    pending++;
    const isCohort = rec.cohortAccounted === true;
    const isExempt = rec.exempt === true;
    if (isCohort) cohortAccounted++;
    if (isExempt) exempt++;
    if (typeof rec.cohortAccounted === "boolean" ||
        typeof rec.exempt === "boolean") protectionFlagged++;

    const d = recordDate(rec);
    let ageDays = null;
    if (d.missing) ageBuckets.undated++;
    else if (d.invalid) ageBuckets.invalidDate++;
    else if (d.t > asOfMs) ageBuckets.futureDated++;
    else {
      ageDays = (asOfMs - d.t) / DAY_MS;
      if (ageDays <= 1) ageBuckets["0-1d"]++;
      else if (ageDays <= 3) ageBuckets["2-3d"]++;
      else if (ageDays <= 7) ageBuckets["4-7d"]++;
      else ageBuckets["8d+"]++;
    }

    /* Expiry candidate = pending, past the expiry window, and not
     * protected. Cohort-accounted records are never candidates:
     * archiving must not orphan cohort intake records (B28 §4).
     * Undated/invalid/future-dated records are never candidates —
     * unknown age is a hygiene flag, not expiry evidence. An
     * explicit past expiresAt also counts, same protections. */
    let pastWindow = ageDays !== null && ageDays > expiryDays;
    if (typeof rec.expiresAt === "string" && rec.expiresAt.trim()) {
      const exp = Date.parse(rec.expiresAt);
      if (!isNaN(exp) && exp <= asOfMs) {
        expiredByDate++;
        pastWindow = true;
      }
    }
    if (pastWindow && !isCohort && !isExempt) expiryCandidates++;
    if (typeof rec.reviewBy === "string" && rec.reviewBy.trim()) {
      const rb = Date.parse(rec.reviewBy);
      if (!isNaN(rb) && rb <= asOfMs) reviewDue++;
    }
  }

  const sortedByStatus = {};
  Object.keys(byStatus).sort().forEach(k => { sortedByStatus[k] = byStatus[k]; });

  const escalated = pending >= threshold;
  const overBy = escalated ? pending - threshold : 0;
  /* To clear, pending must fall to threshold-1: at 60/50 that is a
   * net reduction of 11 (B28), not 10. Stopping intake alone never
   * clears an already-escalated queue. */
  const netReductionToClear = escalated ? pending - (threshold - 1) : 0;

  return {
    ok: true,
    version: VERSION,
    asOf: new Date(asOfMs).toISOString(),
    counts: {
      total: records.length,
      pending, otherStatus, malformed,
      byStatus: sortedByStatus,
      ageBucketsPending: ageBuckets,
      cohortAccountedPending: cohortAccounted,
      exemptPending: exempt,
      protectionFlaggedPending: protectionFlagged,
      expiryCandidates,
      expiredByDatePending: expiredByDate,
      reviewDuePending: reviewDue,
      missingId, duplicateIds,
      reconciles: records.length === pending + otherStatus + malformed &&
        pending === Object.values(ageBuckets)
          .reduce((a, b) => a + b, 0),
    },
    ds08: {
      threshold, pending, escalated, overBy, netReductionToClear,
      expiryCandidatesWouldClear:
        escalated && expiryCandidates >= netReductionToClear,
      rule: "DS-08 escalates at >=" + threshold + " pending drafts; " +
        "clearing needs pending <= " + (threshold - 1) +
        " (net reduction " + netReductionToClear + " at current count). " +
        "Stopping new drafts alone does not clear it.",
    },
    ownerAction: escalated
      ? "Owner decision required: review/release at least " +
        netReductionToClear + " net (releases/archivals minus new " +
        "drafts), or set expiry policy. This tool releases, " +
        "archives and publishes nothing."
      : "No DS-08 escalation at current count. This tool releases, " +
        "archives and publishes nothing.",
    limits: [
      "counts only: claim content and ids are never echoed",
      "expiryCandidates are candidates for owner decision, not " +
        "archived or released by this tool",
      "cohort-accounted and exempt records are never expiry candidates",
      "undated/invalid/future-dated records need hygiene review, " +
        "not expiry",
      "counts prove nothing about claim quality or any gate",
      ...(protectionFlagged === 0 && pending > 0 ? [
        "WARNING: no pending record carries cohortAccounted/exempt " +
        "flags, so expiryCandidates are unprotected by flag — " +
        "cohort-accounted records recorded elsewhere may be among " +
        "them; owner must check before any archival"] : []),
    ],
  };
}

module.exports = { VERSION, DS08_THRESHOLD, DRAFT_EXPIRY_DAYS,
  PENDING_STATUSES, triageQueue };

/* CLI (offline, read-only):
 *   node tools/queue-triage.js <queue.json> [--as-of <ISO>]
 * Exit 0 = triaged (escalated or not; escalation is in the JSON),
 * 2 = usage/parse/refusal. Refuses a queue file inside this repo:
 * queue data must never be committed. Writes nothing, ever. */
if (require.main === module) {
  const fs = require("node:fs");
  const path = require("node:path");
  const args = process.argv.slice(2);
  let file = null, asOf;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--as-of" && args[i + 1]) asOf = args[++i];
    else if (!file) file = args[i];
    else { console.error("unexpected argument: " + args[i]); process.exit(2); }
  }
  if (!file) {
    console.error("usage: node tools/queue-triage.js <queue.json> " +
      "[--as-of <ISO>]");
    process.exit(2);
  }
  const repoRoot = path.resolve(__dirname, "..");
  const resolved = path.resolve(file);
  if (resolved === repoRoot ||
      resolved.startsWith(repoRoot + path.sep)) {
    console.error("refused: queue file is inside the repository; " +
      "queue data must never be committed — point at the " +
      "workspace copy instead");
    process.exit(2);
  }
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(resolved, "utf8")); }
  catch (e) {
    console.error("cannot read/parse queue file: " + e.message);
    process.exit(2);
  }
  const out = triageQueue(parsed, { asOf });
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  process.exit(out.ok ? 0 : 2);
}
