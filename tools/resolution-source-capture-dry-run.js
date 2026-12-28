"use strict";
/* ApexVoidX B57: resolution source-capture provenance validator
 * + synthetic dry run.
 *
 * Why: B27 validates an executed check for completeness (record
 * hash, source, locator, retrieval time, rule citation, not
 * early, not duplicate) and B56 rehearses the operator sequence,
 * but neither binds the captured source itself: the exact URL
 * consulted (canonicalized), the exact passage relied on (with
 * its locator and SHA-256), the retrieval instant, and who
 * checked versus who locked. Without that binding a complete-
 * looking check could cite a tracking-laden or credential-
 * bearing URL variant, a passage edited after capture, a
 * retrieval backdated to before the deadline, or the locker
 * quietly checking their own record where separation is
 * required. This tool defines that evidence packet and proves
 * its refusals offline on synthetic fixtures, reusing the real
 * validators unchanged:
 *   B27 tools/resolution-check-packet.js (core check: record
 *        hash, timing, outcome, tie/void citation, exclusion)
 *   site/assets/competitive-engine.js canonicalUrl +
 *        passageHash (the existing canonicalization/hash
 *        conventions; nothing new is invented here)
 *   site/assets/prediction-ledger.js lockPrediction /
 *        verifyLedger / ruleAuthorizes
 *
 * Packet binding (all of it, or the packet is refused):
 *   sourceCapture.predictionId / recordHash / outcome must equal
 *     the packet's and the locked record's;
 *   sourceCapture.url canonicalizes (competitive-engine rules:
 *     https only here, www/default-port/tracking-param/fragment
 *     stripped, query sorted, trailing slash trimmed) to exactly
 *     sourceCapture.canonicalUrl, with no credential/token
 *     parameter present to be laundered by stripping;
 *   sourceLocator is exactly canonicalUrl + " " +
 *     passageLocator, and checkSource reproduces the locked
 *     sourceOfTruth (no source substitution);
 *   sourceCapture.retrievedAt is the same instant as
 *     sourceRetrievedAt, at/after the locked deadline, at/after
 *     the lock, and not after resolvedAt or the as-of;
 *   passage is substantive, unpadded, and passageSha256 is its
 *     exact SHA-256 (trim convention of passageHash, made
 *     unambiguous by refusing padded passages); passageLocator
 *     is present and substantive;
 *   capture.checkerId equals checkedBy, capture.lockerId equals
 *     the locked record's lockedBy, and checker != locker
 *     wherever separation is required (locked record flag
 *     checkerMustDifferFromLocker, or caller opts) — if required
 *     separation cannot be proven from named identities, refuse;
 *   outcome is 0/1/"void"/"tie" with the B27 citation rules
 *     (binary cites resolutionTest exactly; void/tie cite the
 *     locked rule exactly, state the condition, and the locked
 *     rule must authorize that outcome).
 * Refused, never counted, record stays unresolved-due:
 * early or backdated retrieval/resolution, future-dated check,
 * canonical-URL mismatch, sensitive URL parameters, http or
 * malformed URL, passage hash mismatch, missing locator,
 * checker/locker identity mismatch or prohibited equality,
 * source substitution, uncited/unauthorized void/tie,
 * excluded:true, unknown fields, duplicate after an accepted
 * packet, unknown-id orphan, and selective batches (every due
 * record must be accounted or the batch is incomplete and any
 * gate claim is blocked).
 *
 * Honesty limits, by construction: SYNTHETIC ONLY in the dry
 * run; completeness is not truth. A valid packet proves the
 * capture is internally bound and untampered since hashing —
 * it cannot prove the URL was really fetched, that the passage
 * really appears at the locator, or that the outcome follows
 * from it. That remains a human/independent verification step,
 * and checker self-attestation limits apply. Best possible
 * verdict is SYNTHETIC-ONLY; verified, resolvedReal, gatePass
 * and ratingChange are pinned false. Real state unchanged:
 * resolved N=0, cohort 51/60 (counts only — no cohort claim
 * content was inspected), queue 60 pending, labellers
 * unsecured, Gate B FAIL/BLOCKED, rating 3.8/5 frozen, frozen
 * grader/scoring untouched. Real ledger/cohort/queue files are
 * not read. Nothing is resolved, published, pushed, deployed,
 * contacted or spent. Output carries counts and hashes only:
 * no raw ids, URLs, passages, locators, identities or locked
 * text are ever echoed (errors are codes, not values). Inputs
 * are never mutated. Same-model work is
 * IMPLEMENTED-UNVERIFIED, not independent verification. */
const crypto = require("node:crypto");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const pkt = require("./resolution-check-packet.js");

const VERSION = "resolution-source-capture-dry-run-v1-2026-12-28";
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B57): records, captures and numbers are " +
  "generated in-code and validated against the real B27 core " +
  "check plus source-capture provenance binding. This proves " +
  "packet completeness/binding only — completeness is not " +
  "truth, it resolves nothing real, is not VERIFIED, not a " +
  "Gate B pass, and not a rating input (rating 3.8/5 frozen). " +
  "Real state unchanged: resolved N=0, cohort 51/60, queue " +
  "60, labellers unsecured, Gate B FAIL/BLOCKED.";
const VERDICTS = ["SYNTHETIC-ONLY", "FAIL-DISCREPANCY"];
const REAL_STATE = Object.freeze({
  resolvedN: 0, cohort: "51/60", cohortExcluded: 3,
  queuePending: 60, labellersSecured: false,
  gateB: "FAIL/BLOCKED", rating: "3.8/5 frozen",
});
const PACKET_FIELDS = [
  "predictionId", "outcome", "executedCheck", "recordHash",
  "resolvedAt", "checkedBy", "checkSource", "sourceLocator",
  "sourceRetrievedAt", "outcomeEvidence",
  "resolutionRuleCitation", "ruleCitation",
  "ruleConditionEvidence", "excluded", "sourceCapture",
];
const CAPTURE_FIELDS = [
  "predictionId", "recordHash", "outcome", "checkerId",
  "lockerId", "url", "canonicalUrl", "retrievedAt", "passage",
  "passageLocator", "passageSha256",
];

function hash12(v) {
  return crypto.createHash("sha256").update(String(v))
    .digest("hex").slice(0, 12);
}
function normText(s) {
  return String(s == null ? "" : s).trim().replace(/\s+/g, " ");
}
function normIdentity(s) { return normText(s).toLowerCase(); }
function substantive(v, min) {
  return typeof v === "string" && v.trim().length >= min;
}
const ISO_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
function isoMs(s) {
  if (typeof s !== "string" || !ISO_RE.test(s.trim())) return null;
  const ms = Date.parse(s.trim());
  return isNaN(ms) ? null : ms;
}

/* Canonicalize a captured source URL under the existing
 * competitive-engine rules, tightened for resolution capture:
 * https only, and a URL carrying credentials or sensitive
 * parameters is refused outright rather than silently stripped
 * into a clean-looking canonical form. */
function canonicalizeSourceUrl(raw) {
  if (!substantive(raw, 8) || /\s/.test(raw.trim()))
    return { valid: false, canonicalUrl: null,
      code: "source-url-malformed" };
  const url = raw.trim();
  if (!/^https:\/\//i.test(url))
    return { valid: false, canonicalUrl: null,
      code: "source-url-not-https" };
  const canon = ce.canonicalUrl(url);
  if (!canon.valid)
    return { valid: false, canonicalUrl: null,
      code: "source-url-malformed" };
  if (canon.strippedSensitive)
    return { valid: false, canonicalUrl: null,
      code: "source-url-sensitive-parameters" };
  return { valid: true, canonicalUrl: canon.url,
    canonicalUrlHash: hash12(canon.url), code: null };
}

/* Exact partition arithmetic, re-asserted before any report is
 * emitted (B45/B56 style). Throws on mismatch: fail closed,
 * void/tie never inflate gate N. */
function assertCapturePartition(c) {
  if (c.due !== c.acceptedBinary + c.acceptedVoidTie +
      c.missingDue)
    throw new Error("capture due partition does not reconcile: " +
      c.due + " !== " + c.acceptedBinary + " + " +
      c.acceptedVoidTie + " + " + c.missingDue);
  if (c.submitted !== c.accepted + c.refused)
    throw new Error("capture submitted partition does not " +
      "reconcile: " + c.submitted + " !== " + c.accepted +
      " + " + c.refused);
  if (c.accepted !== c.acceptedBinary + c.acceptedVoidTie)
    throw new Error("capture accepted partition does not " +
      "reconcile; void/tie are accounted, never gate N");
  if (c.gateN !== c.acceptedBinary)
    throw new Error("gate N must equal accepted binary count; " +
      "void/tie must never inflate gate N");
  return true;
}

function refusedPacket(record, packet, errors) {
  const cap = packet && typeof packet === "object" &&
    packet.sourceCapture && typeof packet.sourceCapture ===
    "object" ? packet.sourceCapture : {};
  return {
    accepted: false, refused: true, accounted: false,
    countsTowardGateN: false, outcomeKind: null,
    idHash: record && record.id != null ? hash12(record.id)
      : packet && packet.predictionId != null
        ? hash12(packet.predictionId) : null,
    canonicalUrlHash: substantive(cap.canonicalUrl, 8)
      ? hash12(cap.canonicalUrl.trim()) : null,
    passageSha256: /^[0-9a-f]{64}$/.test(
      String(cap.passageSha256 || "")) ? cap.passageSha256 : null,
    errors, warnings: [],
  };
}

/* Validate one executed-check evidence packet against its
 * locked record. opts: {asOf (required, full ISO),
 * existingPackets?, requireCheckerDistinctFromLocker?}.
 * Accepted binary counts toward gate N; accepted void/tie is
 * accounted only. Output is counts/hashes/codes only. */
function validateCapturePacket(record, packet, opts) {
  opts = opts || {};
  const errors = [];
  const asOfMs = isoMs(opts.asOf);
  if (asOfMs === null) errors.push("asof-not-full-iso");
  if (!record || typeof record !== "object" ||
      Array.isArray(record)) {
    errors.push("locked-record-missing");
    return refusedPacket(record, packet, errors);
  }
  ["id", "hash", "deadline", "lockedAt", "resolutionTest",
    "sourceOfTruth", "tieRule", "voidRule"].forEach(k => {
    if (!substantive(record[k], 1))
      errors.push("locked-record-missing-" + k);
  });
  if (record.status !== undefined && record.status !== "locked")
    errors.push("locked-record-not-locked");
  if (!packet || typeof packet !== "object" ||
      Array.isArray(packet)) {
    errors.push("packet-not-object");
    return refusedPacket(record, packet, errors);
  }
  Object.keys(packet).forEach(k => {
    if (PACKET_FIELDS.indexOf(k) < 0)
      errors.push("unknown-packet-field");
  });
  const cap = packet.sourceCapture;
  if (!cap || typeof cap !== "object" || Array.isArray(cap)) {
    errors.push("source-capture-missing");
    return refusedPacket(record, packet, errors);
  }
  Object.keys(cap).forEach(k => {
    if (CAPTURE_FIELDS.indexOf(k) < 0)
      errors.push("unknown-capture-field");
  });
  CAPTURE_FIELDS.forEach(k => {
    if (cap[k] === undefined || cap[k] === null || cap[k] === "")
      errors.push("capture-missing-" + k);
  });

  /* Identity / outcome binding across packet, capture, record. */
  if (String(packet.predictionId) !== String(record.id) ||
      String(cap.predictionId) !== String(record.id))
    errors.push("prediction-id-binding-mismatch");
  if (packet.recordHash !== record.hash ||
      cap.recordHash !== record.hash)
    errors.push("record-hash-binding-mismatch");
  if (packet.executedCheck !== true)
    errors.push("executed-check-not-true");
  if (packet.excluded)
    errors.push("excluded-not-a-check-outcome");
  const kind = packet.outcome === "void" ||
    packet.outcome === "tie" ? packet.outcome : null;
  if (!kind && packet.outcome !== 0 && packet.outcome !== 1)
    errors.push("outcome-invalid");
  if (cap.outcome !== packet.outcome)
    errors.push("capture-outcome-binding-mismatch");

  /* Checker vs locker identity. Separation is required where
   * the locked record demands it or the caller does; where
   * required, both identities must be named and provably
   * different (case/whitespace-normalized, so trivial respelling
   * is not separation). */
  const separationRequired =
    record.checkerMustDifferFromLocker === true ||
    opts.requireCheckerDistinctFromLocker === true;
  if (!substantive(packet.checkedBy, 2) ||
      !substantive(cap.checkerId, 2))
    errors.push("checker-identity-missing");
  else if (normIdentity(cap.checkerId) !==
      normIdentity(packet.checkedBy))
    errors.push("checker-identity-binding-mismatch");
  if (substantive(cap.lockerId, 2) &&
      substantive(record.lockedBy, 2) &&
      normIdentity(cap.lockerId) !== normIdentity(record.lockedBy))
    errors.push("locker-identity-binding-mismatch");
  if (separationRequired) {
    if (!substantive(record.lockedBy, 2) ||
        !substantive(cap.lockerId, 2))
      errors.push("locker-identity-unprovable");
    else if (substantive(packet.checkedBy, 2) &&
        normIdentity(packet.checkedBy) ===
          normIdentity(record.lockedBy))
      errors.push("checker-equals-locker");
  }

  /* Source URL canonicalization + locator binding. */
  const canon = canonicalizeSourceUrl(cap.url);
  if (!canon.valid) errors.push(canon.code);
  else if (cap.canonicalUrl !== canon.canonicalUrl)
    errors.push("canonical-url-mismatch");
  if (!substantive(cap.passageLocator, 3))
    errors.push("passage-locator-missing");
  if (canon.valid && substantive(cap.passageLocator, 3) &&
      packet.sourceLocator !==
        canon.canonicalUrl + " " + cap.passageLocator.trim())
    errors.push("source-locator-binding-mismatch");
  if (normText(packet.checkSource) !==
      normText(record.sourceOfTruth))
    errors.push("check-source-substitution");

  /* Passage + hash. Padded passages are refused so the hash
   * convention (exact string) is unambiguous. */
  if (!substantive(cap.passage, 20))
    errors.push("passage-missing-or-too-short");
  else if (cap.passage !== cap.passage.trim())
    errors.push("passage-padded");
  else if (!/^[0-9a-f]{64}$/.test(String(cap.passageSha256 || "")))
    errors.push("passage-sha256-malformed");
  else if (ce.passageHash(cap.passage) !== cap.passageSha256)
    errors.push("passage-hash-mismatch");
  if (!substantive(packet.outcomeEvidence, 20))
    errors.push("outcome-evidence-missing");

  /* Timing: retrievedAt >= deadline, never backdated. */
  const deadlineMs = isoMs(record.deadline) !== null
    ? isoMs(record.deadline) : Date.parse(record.deadline);
  const lockedMs = Date.parse(record.lockedAt);
  const retrievedMs = isoMs(cap.retrievedAt);
  const sourceRetrievedMs = isoMs(packet.sourceRetrievedAt);
  const resolvedMs = isoMs(packet.resolvedAt);
  if (retrievedMs === null || sourceRetrievedMs === null)
    errors.push("retrieved-at-not-full-iso");
  else if (retrievedMs !== sourceRetrievedMs)
    errors.push("retrieved-at-binding-mismatch");
  if (resolvedMs === null) errors.push("resolved-at-not-full-iso");
  if (retrievedMs !== null && !isNaN(deadlineMs) &&
      retrievedMs < deadlineMs)
    errors.push("retrieved-before-deadline");
  if (resolvedMs !== null && !isNaN(deadlineMs) &&
      resolvedMs < deadlineMs)
    errors.push("resolved-before-deadline");
  if (retrievedMs !== null && !isNaN(lockedMs) &&
      retrievedMs < lockedMs)
    errors.push("retrieved-before-lock");
  if (retrievedMs !== null && resolvedMs !== null &&
      resolvedMs < retrievedMs)
    errors.push("resolved-before-retrieved-backdated");
  if (resolvedMs !== null && asOfMs !== null &&
      resolvedMs > asOfMs)
    errors.push("resolved-after-asof-future-dated");

  /* Tie/void/binary citation (B27 rules, coded here; the B27
   * delegate below re-checks the whole core check). */
  if (kind) {
    const rule = kind === "void" ? record.voidRule : record.tieRule;
    if (!pl.ruleAuthorizes(kind, rule))
      errors.push("locked-rule-does-not-authorize-" + kind);
    if (normText(packet.ruleCitation) !== normText(rule))
      errors.push(kind + "-citation-mismatch");
    if (!substantive(packet.ruleConditionEvidence, 20))
      errors.push(kind + "-condition-evidence-missing");
  } else if (packet.outcome === 0 || packet.outcome === 1) {
    if (normText(packet.resolutionRuleCitation) !==
        normText(record.resolutionTest))
      errors.push("binary-citation-mismatch");
  }

  /* Duplicate: a prior packet that itself passes full B57
   * validation blocks any second packet. Prior refused
   * attempts do not block a corrected packet. */
  const existing = opts.existingPackets === undefined ? []
    : opts.existingPackets;
  if (!Array.isArray(existing))
    errors.push("existing-packets-not-array");
  else {
    let priorAccepted = 0, priorRefused = 0;
    existing.forEach(p => {
      if (!p || String(p.predictionId) !== String(record.id))
        return;
      const v = validateCapturePacket(record, p,
        { asOf: opts.asOf,
          requireCheckerDistinctFromLocker:
            opts.requireCheckerDistinctFromLocker });
      if (v.accepted) priorAccepted++; else priorRefused++;
    });
    if (priorAccepted > 0) errors.push("duplicate-packet-refused");
    if (priorRefused > 0 && errors.length === 0) {
      /* Corrected packet may proceed; the refused attempt must
       * stay on record — surfaced as a count, not content. */
      return acceptedPacket(record, packet, cap, kind,
        priorRefused, opts);
    }
  }
  if (errors.length) return refusedPacket(record, packet, errors);
  return acceptedPacket(record, packet, cap, kind, 0, opts);
}

function acceptedPacket(record, packet, cap, kind, priorRefused,
    opts) {
  /* Belt: the unchanged B27 core validator must also accept
   * the packet stripped of its capture block. Its errors are
   * surfaced as a code only (counts/hashes output rule). */
  const core = Object.assign({}, packet);
  delete core.sourceCapture;
  const v = pkt.validateCheckRecord(record, core,
    { asOf: opts.asOf });
  if (!v.accepted)
    return refusedPacket(record, packet,
      ["b27-core-check-refused"]);
  return {
    accepted: true, refused: false, accounted: true,
    countsTowardGateN: !kind,
    outcomeKind: kind || "binary",
    idHash: hash12(record.id),
    canonicalUrlHash: hash12(cap.canonicalUrl),
    passageSha256: cap.passageSha256,
    locatorHash: hash12(cap.passageLocator.trim()),
    checkerHash: hash12(normIdentity(packet.checkedBy)),
    lockerHash: substantive(record.lockedBy, 2)
      ? hash12(normIdentity(record.lockedBy)) : null,
    priorRefusedAttempts: priorRefused,
    errors: [], warnings: priorRefused
      ? ["prior-refused-attempts-retained"] : [],
  };
}

/* Validate a batch against the whole locked set. Selective
 * exclusion refuses completion: every record due at asOf must
 * have an accepted packet or remain missingDue, blocking any
 * gate claim. Packets are processed in submission order. */
function validateCaptureBatch(records, packets, opts) {
  opts = opts || {};
  const errors = [];
  if (!Array.isArray(records)) errors.push("records-not-array");
  if (!Array.isArray(packets)) errors.push("packets-not-array");
  records = Array.isArray(records) ? records : [];
  packets = Array.isArray(packets) ? packets : [];
  const asOfMs = isoMs(opts.asOf);
  if (asOfMs === null) errors.push("asof-not-full-iso");
  const verification = pl.verifyLedger(records);
  if (!verification.ok) errors.push("ledger-unverified");
  const byId = {};
  let duplicateRecordIds = 0;
  records.forEach(r => {
    if (!r || r.id == null) return;
    if (byId[String(r.id)]) duplicateRecordIds++;
    byId[String(r.id)] = r;
  });
  if (duplicateRecordIds) errors.push("duplicate-record-ids");

  const results = [], seen = [], acceptedIds = {};
  let binary = 0, voidTie = 0;
  packets.forEach(p => {
    const id = p && p.predictionId != null
      ? String(p.predictionId) : null;
    const record = id ? byId[id] : null;
    if (!record) {
      results.push(refusedPacket(null, p,
        ["unknown-id-orphan-refused"]));
      return;
    }
    if (!verification.ok || duplicateRecordIds) {
      results.push(refusedPacket(record, p,
        ["ledger-unverified"]));
      seen.push(p);
      return;
    }
    const v = validateCapturePacket(record, p,
      { asOf: opts.asOf, existingPackets: seen,
        requireCheckerDistinctFromLocker:
          opts.requireCheckerDistinctFromLocker });
    seen.push(p);
    results.push(v);
    if (v.accepted) {
      acceptedIds[id] = true;
      if (v.countsTowardGateN) binary++; else voidTie++;
    }
  });
  const dueRecords = asOfMs === null ? [] : records.filter(r =>
    r && !isNaN(Date.parse(r.deadline)) &&
    Date.parse(r.deadline) <= asOfMs);
  const missingDueIdHashes = dueRecords
    .filter(r => !acceptedIds[String(r.id)])
    .map(r => hash12(r.id)).sort();
  const counts = {
    locked: records.length, due: dueRecords.length,
    submitted: results.length,
    accepted: results.filter(r => r.accepted).length,
    refused: results.filter(r => r.refused).length,
    acceptedBinary: binary, acceptedVoidTie: voidTie,
    gateN: binary, missingDue: missingDueIdHashes.length,
  };
  assertCapturePartition(counts);
  const complete = verification.ok && !duplicateRecordIds &&
    asOfMs !== null && counts.missingDue === 0;
  return {
    version: VERSION,
    ok: errors.length === 0 && counts.refused === 0 && complete,
    complete, gateClaimBlocked: !complete,
    selectiveExclusion: counts.missingDue > 0,
    ledgerVerified: verification.ok,
    counts, missingDueIdHashes, results, errors,
    interpretation: "Only accepted binary packets count " +
      "toward gate N; accepted void/tie packets are accounted " +
      "only; refused packets count toward nothing and due " +
      "records without an accepted packet stay unresolved-due. " +
      "Completeness is not truth and no rating is awarded.",
  };
}

/* ---- Synthetic fixture (invented propositions/passages)
 * Hand-verified before assertion (node:crypto, independent of
 * the tool's competitive-engine hash; see tests):
 *   canonicalization: https://www.example.test:443/data/
 *     ?utm_source=x&b=2&a=1#table-1
 *     -> https://example.test/data?a=1&b=2
 *     (www + default port + utm + fragment stripped, query
 *     sorted a<b, trailing slash trimmed); its 12-char hash
 *     185aa8fafa25.
 *   passage SHA-256 (exact strings below):
 *     value-12 b38d1358...db36b65, value-8 836ec115...a0fcb5f3,
 *     discontinued 25393bf4...e42, value-10 c019699d...b02fc,
 *     value-14 e547fc29...a08a77 (full values pinned in tests).
 *   partition: due 5 = 3 binary + 1 void + 1 tie + 0 missing;
 *     submitted 5 = 5 accepted + 0 refused; gate N = 3.
 *   Record 5 has checkerMustDifferFromLocker false and is
 *   checked by the locker: accepted, proving separation is
 *   enforced where required, not invented where it is not. */
const NOW = "2026-12-28T06:00:00Z";
const LOCKER = "locker-synthetic";
const CHECKER = "checker-synthetic";
function draft(over) {
  const passage =
    "Primary source states the measured value and reporting date";
  return Object.assign({
    id: "pred-b57-1",
    proposition: "Measured value exceeds 10 by the deadline date",
    resolutionTest:
      "Official dataset value exceeds 10; tie at exactly 10 counts false",
    sourceOfTruth: "Official dataset first release",
    deadline: "2027-01-06T12:00:00Z", timezone: "UTC",
    tieRule: "a tie is void and unscored",
    voidRule: "void only if dataset discontinued before deadline",
    subject: "science", probability: 0.7,
    comparatorProbability: 0.42,
    counterSearch:
      "Searched for contradicting primary measurements; none found",
    independenceRoots: ["official-dataset"],
    notAlreadyResolved: true, duplicateCheck: "passed",
    lockedBy: LOCKER, checkerMustDifferFromLocker: true,
    evidence: [{ passage, source: "Official dataset",
      url: "https://example.test/data",
      retrievedAt: "2026-12-26T12:00:00Z", locator: "table 1",
      passageSha256: ce.passageHash(passage) }],
  }, over || {});
}
/* [id, deadline, outcome, rawUrl, canonicalUrl, locator, passage,
 *  separationRequired] */
const SPECS = [
  ["b57-doc-1", "2027-01-06T12:00:00Z", 1,
    "https://www.example.test:443/data/?utm_source=x&b=2&a=1#table-1",
    "https://example.test/data?a=1&b=2", "table 1 row 2",
    "Release table reports measured value 12 for the period", true],
  ["b57-doc-2", "2027-01-20T08:00:00Z", 0,
    "https://example.test/data/release-2",
    "https://example.test/data/release-2", "table 1 row 3",
    "Release table reports measured value 8 for the period", true],
  ["b57-doc-3", "2027-01-22T06:00:00Z", 1,
    "https://example.test/data/release-5",
    "https://example.test/data/release-5", "table 1 row 5",
    "Release table reports measured value 14 for the period", false],
  ["b57-void-1", "2027-01-28T14:00:00Z", "void",
    "https://example.test/notices/discontinued",
    "https://example.test/notices/discontinued",
    "notice paragraph 1",
    "Official notice states the dataset was discontinued early",
    true],
  ["b57-tie-1", "2027-01-31T23:59:00Z", "tie",
    "https://example.test/data/release-4",
    "https://example.test/data/release-4", "table 1 row 4",
    "Release table reports measured value 10 for the period", true],
];
function syntheticFixture() {
  const recs = []; let prev = "GENESIS";
  for (const [id, deadline, , , , , , separation] of SPECS) {
    const r = pl.lockPrediction(draft({
      id, deadline, checkerMustDifferFromLocker: separation,
      proposition: "Value for " + id + " exceeds 10 by deadline",
    }), prev, { now: NOW });
    recs.push(r); prev = r.hash;
  }
  return { recs, specs: SPECS };
}
function completePacket(record, spec, over) {
  const [, , outcome, rawUrl, canonicalUrl, locator, passage,
    separation] = spec;
  const checker = separation ? CHECKER : LOCKER;
  const base = {
    predictionId: record.id, outcome, executedCheck: true,
    recordHash: record.hash,
    resolvedAt: "2027-02-01T09:00:00Z",
    checkedBy: checker,
    checkSource: record.sourceOfTruth,
    sourceLocator: canonicalUrl + " " + locator,
    sourceRetrievedAt: "2027-02-01T08:30:00Z",
    outcomeEvidence:
      "Dataset first release reports the measured value for the period",
    sourceCapture: {
      predictionId: record.id, recordHash: record.hash,
      outcome, checkerId: checker, lockerId: LOCKER,
      url: rawUrl, canonicalUrl,
      retrievedAt: "2027-02-01T08:30:00Z",
      passage, passageLocator: locator,
      passageSha256: ce.passageHash(passage),
    },
  };
  if (outcome === "void") {
    base.ruleCitation = record.voidRule;
    base.ruleConditionEvidence =
      "Dataset discontinued before deadline per official notice";
  } else if (outcome === "tie") {
    base.ruleCitation = record.tieRule;
    base.ruleConditionEvidence =
      "Dataset reports exactly the threshold value for the period";
  } else {
    base.resolutionRuleCitation = record.resolutionTest;
  }
  const baseCapture = base.sourceCapture;
  const merged = Object.assign(base, over || {});
  if (over && over.sourceCapture)
    merged.sourceCapture = Object.assign({}, baseCapture,
      over.sourceCapture);
  return merged;
}
function allPackets(f) {
  return f.recs.map((r, i) => completePacket(r, SPECS[i]));
}
const AS_OF = "2027-02-01T10:00:00Z";

/* ---- Scenario walk (CLI simulate) ---- */
function scenario(name, expected, fn) {
  let actual;
  try { actual = fn(); }
  catch (e) { actual = "refused: " + e.message; }
  return { name, expected, actual, pass: actual === expected };
}
function simulate() {
  const f = syntheticFixture();
  const batch = validateCaptureBatch(f.recs, allPackets(f),
    { asOf: AS_OF });
  const one = (i, over, opts) => validateCapturePacket(
    f.recs[i], completePacket(f.recs[i], SPECS[i], over),
    Object.assign({ asOf: AS_OF }, opts || {}));
  const code = v => v.accepted ? "accepted"
    : "refused:" + v.errors[0];
  const scenarios = [];
  scenarios.push(scenario("main-batch-complete-partition",
    "due5 binary3 voidTie2 missing0 gate3 complete true",
    () => "due" + batch.counts.due + " binary" +
      batch.counts.acceptedBinary + " voidTie" +
      batch.counts.acceptedVoidTie + " missing" +
      batch.counts.missingDue + " gate" + batch.counts.gateN +
      " complete " + batch.complete));
  scenarios.push(scenario("canonical-equivalence-accepted",
    "accepted canonHash185aa8fafa25",
    () => { const v = one(0);
      return code(v) + " canonHash" + v.canonicalUrlHash; }));
  scenarios.push(scenario("canonical-claim-mismatch-refused",
    "refused:canonical-url-mismatch",
    () => code(one(0, { sourceCapture: {
      canonicalUrl: "https://example.test/data?b=2&a=1" } }))));
  scenarios.push(scenario("sensitive-url-parameters-refused",
    "refused:source-url-sensitive-parameters",
    () => code(one(1, { sourceCapture: {
      url: "https://example.test/data/release-2?token=abc",
      canonicalUrl: "https://example.test/data/release-2" } }))));
  scenarios.push(scenario("http-url-refused",
    "refused:source-url-not-https",
    () => code(one(1, { sourceCapture: {
      url: "http://example.test/data/release-2",
      canonicalUrl: "http://example.test/data/release-2" } }))));
  scenarios.push(scenario("early-retrieval-refused",
    "refused:retrieved-before-deadline",
    () => code(one(0, {
      sourceRetrievedAt: "2027-01-06T11:00:00Z",
      sourceCapture: { retrievedAt: "2027-01-06T11:00:00Z" } }))));
  scenarios.push(scenario("early-resolution-refused",
    "refused:retrieved-before-deadline",
    () => code(one(0, {
      resolvedAt: "2027-01-06T11:30:00Z",
      sourceRetrievedAt: "2027-01-06T11:00:00Z",
      sourceCapture: { retrievedAt: "2027-01-06T11:00:00Z" } },
      { asOf: "2027-01-06T12:30:00Z" }))));
  scenarios.push(scenario("backdated-resolution-refused",
    "refused:resolved-before-retrieved-backdated",
    () => code(one(0, { resolvedAt: "2027-02-01T08:00:00Z" }))));
  scenarios.push(scenario("future-dated-refused",
    "refused:resolved-after-asof-future-dated",
    () => code(one(0, {}, { asOf: "2027-02-01T08:45:00Z" }))));
  scenarios.push(scenario("retrieved-at-binding-mismatch-refused",
    "refused:retrieved-at-binding-mismatch",
    () => code(one(0, { sourceCapture: {
      retrievedAt: "2027-02-01T08:15:00Z" } }))));
  scenarios.push(scenario("passage-hash-mismatch-refused",
    "refused:passage-hash-mismatch",
    () => code(one(0, { sourceCapture: {
      passageSha256: "0".repeat(64) } }))));
  scenarios.push(scenario("missing-locator-refused",
    "refused:capture-missing-passageLocator",
    () => { const p = completePacket(f.recs[0], SPECS[0]);
      delete p.sourceCapture.passageLocator;
      return code(validateCapturePacket(f.recs[0], p,
        { asOf: AS_OF })); }));
  scenarios.push(scenario("checker-equals-locker-where-required",
    "refused:checker-equals-locker",
    () => code(one(0, { checkedBy: " Locker-Synthetic ",
      sourceCapture: { checkerId: "locker-synthetic" } }))));
  scenarios.push(scenario("checker-equals-locker-where-not-required",
    "accepted",
    () => code(one(2))));
  scenarios.push(scenario("caller-required-separation-enforced",
    "refused:checker-equals-locker",
    () => code(one(2, {},
      { requireCheckerDistinctFromLocker: true }))));
  scenarios.push(scenario("locker-identity-mismatch-refused",
    "refused:locker-identity-binding-mismatch",
    () => code(one(0, { sourceCapture: {
      lockerId: "someone-else-synthetic" } }))));
  scenarios.push(scenario("source-substitution-refused",
    "refused:check-source-substitution",
    () => code(one(0, {
      checkSource: "A more convenient secondary summary" }))));
  scenarios.push(scenario("source-locator-unbound-refused",
    "refused:source-locator-binding-mismatch",
    () => code(one(0, {
      sourceLocator: "https://example.test/elsewhere table 9" }))));
  scenarios.push(scenario("capture-outcome-mismatch-refused",
    "refused:capture-outcome-binding-mismatch",
    () => code(one(0, { sourceCapture: { outcome: 0 } }))));
  scenarios.push(scenario("record-hash-mismatch-refused",
    "refused:record-hash-binding-mismatch",
    () => code(one(0, { recordHash: "0".repeat(64) }))));
  scenarios.push(scenario("uncited-void-refused",
    "refused:void-citation-mismatch",
    () => { const p = completePacket(f.recs[3], SPECS[3]);
      delete p.ruleCitation;
      return code(validateCapturePacket(f.recs[3], p,
        { asOf: AS_OF })); }));
  scenarios.push(scenario("miscited-binary-refused",
    "refused:binary-citation-mismatch",
    () => code(one(0, {
      resolutionRuleCitation: "Value looks high enough" }))));
  scenarios.push(scenario("duplicate-refused-exactly-once",
    "submitted6 accepted5 refused1 gate3",
    () => { const dup = completePacket(f.recs[0], SPECS[0],
        { outcome: 0, sourceCapture: { outcome: 0 } });
      const out = validateCaptureBatch(f.recs,
        allPackets(f).concat([dup]), { asOf: AS_OF });
      return "submitted" + out.counts.submitted + " accepted" +
        out.counts.accepted + " refused" + out.counts.refused +
        " gate" + out.counts.gateN; }));
  scenarios.push(scenario("selective-batch-blocked",
    "complete false blocked true missing4",
    () => { const out = validateCaptureBatch(f.recs,
        [completePacket(f.recs[0], SPECS[0])], { asOf: AS_OF });
      return "complete " + out.complete + " blocked " +
        out.gateClaimBlocked + " missing" +
        out.counts.missingDue; }));
  scenarios.push(scenario("unknown-id-orphan-refused",
    "accepted0 gate0 missing5",
    () => { const p = completePacket(f.recs[0], SPECS[0],
        { predictionId: "b57-unknown",
          sourceCapture: { predictionId: "b57-unknown" } });
      const out = validateCaptureBatch(f.recs, [p],
        { asOf: AS_OF });
      return "accepted" + out.counts.accepted + " gate" +
        out.counts.gateN + " missing" + out.counts.missingDue; }));
  scenarios.push(scenario("excluded-refused",
    "refused:excluded-not-a-check-outcome",
    () => code(one(0, { excluded: true }))));
  scenarios.push(scenario("unknown-field-refused",
    "refused:unknown-packet-field",
    () => code(one(0, { favourableNote: "trust me" }))));
  scenarios.push(scenario("corrected-after-refused-accepted",
    "accepted priorRefused1",
    () => { const bad = completePacket(f.recs[0], SPECS[0],
        { sourceCapture: { passageSha256: "0".repeat(64) } });
      const v = validateCapturePacket(f.recs[0],
        completePacket(f.recs[0], SPECS[0]),
        { asOf: AS_OF, existingPackets: [bad] });
      return code(v) + " priorRefused" + v.priorRefusedAttempts; }));
  scenarios.push(scenario("partition-arithmetic-exact",
    "5=3+2+0 5=5+0 gate3",
    () => { const c = batch.counts;
      return c.due + "=" + c.acceptedBinary + "+" +
        c.acceptedVoidTie + "+" + c.missingDue + " " +
        c.submitted + "=" + c.accepted + "+" + c.refused +
        " gate" + c.gateN; }));

  const passed = scenarios.filter(x => x.pass).length;
  return {
    version: VERSION,
    kind: "apexvoidx-resolution-source-capture-dry-run",
    synthetic: true, evidenceClass: "synthetic-plumbing-only",
    verdict: passed === scenarios.length
      ? "SYNTHETIC-ONLY" : "FAIL-DISCREPANCY",
    notice: SYNTHETIC_NOTICE, realState: REAL_STATE,
    verified: false, resolvedReal: false, gatePass: false,
    ratingChange: false,
    mainWalk: {
      counts: batch.counts, complete: batch.complete,
      gateClaimBlocked: batch.gateClaimBlocked,
      missingDueIdHashes: batch.missingDueIdHashes,
      acceptedHashes: batch.results.map(r => ({
        idHash: r.idHash, outcomeKind: r.outcomeKind,
        countsTowardGateN: r.countsTowardGateN,
        canonicalUrlHash: r.canonicalUrlHash,
        passageSha256: r.passageSha256,
        locatorHash: r.locatorHash,
        checkerHash: r.checkerHash, lockerHash: r.lockerHash,
      })),
    },
    scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: [
      "Synthetic plumbing only: no real source was fetched, " +
        "no real check was executed, real resolved N=0, Gate " +
        "B FAIL/BLOCKED, and the 3.8/5 rating cannot move on " +
        "synthetic results.",
      "Completeness is not truth: a valid packet proves the " +
        "capture is bound (canonical URL, locator, passage " +
        "hash, retrieval instant, checker/locker identities, " +
        "outcome, citation) and untampered since hashing. It " +
        "cannot prove the URL was really fetched, the passage " +
        "really appears at the locator, or the outcome " +
        "follows from it; that remains a human/independent " +
        "verification step and checker self-attestation " +
        "limits apply.",
      "Checker/locker separation is enforced only where " +
        "required (locked flag or caller opts); identity " +
        "strings are self-asserted names, not authentication.",
      "Canonicalization follows the existing " +
        "competitive-engine rules; two genuinely different " +
        "releases that canonicalize alike still need distinct " +
        "locators/passages to be distinguishable.",
      "Same-model work is IMPLEMENTED-UNVERIFIED; independent " +
        "verification has not happened. Nothing was contacted, " +
        "spent, published, pushed or deployed; real ledgers " +
        "were not read.",
    ],
  };
}

module.exports = {
  VERSION, VERDICTS, SYNTHETIC_NOTICE, REAL_STATE,
  PACKET_FIELDS, CAPTURE_FIELDS, canonicalizeSourceUrl,
  assertCapturePartition, validateCapturePacket,
  validateCaptureBatch, syntheticFixture, completePacket,
  allPackets, simulate, hash12, AS_OF,
};

/* CLI (offline; synthetic only, no write mode, reads no files):
 *   node tools/resolution-source-capture-dry-run.js simulate
 * Exit 0 = scenarios all as expected (SYNTHETIC-ONLY);
 * 1 = FAIL-DISCREPANCY / scenario mismatch; 2 = usage/refused. */
if (require.main === module) {
  const args = process.argv.slice(2);
  try {
    if (args.length === 1 && args[0] === "simulate") {
      const out = simulate();
      process.stdout.write(JSON.stringify(out, null, 2) + "\n");
      process.exit(out.summary.allPassed ? 0 : 1);
    } else {
      console.error("usage: node tools/" +
        "resolution-source-capture-dry-run.js simulate");
      process.exit(2);
    }
  } catch (e) {
    console.error("refused: " + e.message);
    process.exit(2);
  }
}
