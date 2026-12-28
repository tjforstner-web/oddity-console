"use strict";
/* ApexVoidX B58: resolution checker independence/attestation
 * validator + synthetic dry run (Gate B readiness).
 *
 * Why: B27 validates an executed check for completeness, B56
 * rehearses the operator sequence and B57 binds the captured
 * source (canonical URL, passage, retrieval instant,
 * checker/locker identities, checker != locker where required).
 * None of them binds *who the checker is relative to everyone
 * else*, or *when the checker committed to checking*: a checker
 * could be the grader, the claim author, the owner or a cohort
 * labeller; could attest only after the deadline, when the
 * outcome is already knowable; could have seen the grade or
 * comparator; or could carry an undisclosed interest — and the
 * B57 packet would still look complete. Labeller conflict
 * screening exists (B17/B30) and comparator attestation exists
 * (B37), but no resolution-checker independence attestation
 * exists. This tool defines that packet and proves its refusals
 * offline on synthetic fixtures, reusing the B57 validator
 * unchanged (with checker/locker separation always required
 * for an independence claim).
 *
 * Attestation binding (all of it, or refused, never counted):
 *   schema is exactly resolution-checker-independence-
 *     attestation-v1, strict field allowlists at every level —
 *     an outcome/passage/URL field smuggled into the attestation
 *     is refused, so the attestation is outcome-blind by shape;
 *   predictionId / recordHash equal the locked record's;
 *     checkerId equals the B57 packet's checkedBy and
 *     sourceCapture.checkerId (case/whitespace-normalized, so
 *     trivial respelling is not separation);
 *   a complete role roster is named (locker, grader, claim
 *     author, owner, labeller ids) — a missing role identity
 *     makes independence unprovable and is refused, never
 *     assumed; roster locker equals the locked record's
 *     lockedBy; the checker differs from every roster identity;
 *   declarations are strict booleans, all true: no financial
 *     interest, no outcome knowledge at attestation, blind to
 *     grade and comparator, no locker discussion of the
 *     outcome, will use the locked rule only; conflict
 *     disclosure is exactly "none" — a disclosed conflict is
 *     refused here and needs owner adjudication, it is never
 *     waved through by this validator;
 *   timing is a pre-commitment: attestedAt is full ISO, at/
 *     after the lock and strictly before the locked deadline
 *     (attesting at/after the deadline, when the outcome is
 *     knowable, is refused however honest), before retrieval;
 *     validUntil covers resolvedAt and is at most 180 days
 *     after attestedAt (no stale open-ended attestations);
 *   attestationSha256 is the exact SHA-256 of the canonical
 *     JSON of every other field, so any post-hoc edit breaks
 *     the binding;
 *   the paired B57 capture packet must itself be accepted —
 *     an attestation cannot rescue a refused check.
 * Batch: every due record needs an accepted packet + accepted
 * attestation or stays missingDue (id hashes only), blocking
 * any gate claim; duplicate after accepted, unknown-id orphan
 * and packet-without-attestation are refused/counted; a prior
 * refused attestation does not block a corrected one but stays
 * counted. Partition arithmetic is re-asserted before any
 * report: due = binary + void/tie + missing, submitted =
 * accepted + refused, gate N = binary only.
 *
 * Honesty limits, by construction: SYNTHETIC ONLY in the dry
 * run; an accepted attestation is a self-asserted declaration
 * with intact binding, NOT proven independence —
 * independenceProven, verified, resolvedReal, gatePass and
 * ratingChange are pinned false in every output. Identity
 * strings are not authentication. Whether this attestation
 * standard is required for real checks, and who the real
 * checker/grader/author/owner/labeller identities are, remain
 * owner/operator decisions — this validator enforces the
 * rehearsal standard, it does not invent real identities and
 * contacts nobody. Real state unchanged: resolved N=0, cohort
 * 51/60 (counts only — no cohort claim content was inspected),
 * queue 60 pending, labellers unsecured, Gate B FAIL/BLOCKED,
 * rating 3.8/5 frozen, frozen grader/scoring untouched. Real
 * ledger/cohort/queue files are not read. Nothing is resolved,
 * published, pushed, deployed, contacted or spent. Output
 * carries counts and hashes only: no raw ids, identities,
 * disclosures or locked text are ever echoed (errors are
 * codes, not values). Inputs are never mutated. Same-model
 * work is IMPLEMENTED-UNVERIFIED, not independent
 * verification. */
const crypto = require("node:crypto");
const pl = require("../site/assets/prediction-ledger.js");
const cap = require("./resolution-source-capture-dry-run.js");

const VERSION = "resolution-checker-independence-dry-run-v1-2026-12-28";
const SCHEMA = "resolution-checker-independence-attestation-v1";
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B58): records, packets, attestations and " +
  "numbers are generated in-code and validated against the real " +
  "B57 capture validator plus checker independence/attestation " +
  "binding. An accepted attestation is a bound self-declaration, " +
  "not proven independence: it resolves nothing real, is not " +
  "VERIFIED, not a Gate B pass, and not a rating input (rating " +
  "3.8/5 frozen). Real state unchanged: resolved N=0, cohort " +
  "51/60, queue 60, labellers unsecured, Gate B FAIL/BLOCKED.";
const VERDICTS = ["SYNTHETIC-ONLY", "FAIL-DISCREPANCY"];
const REAL_STATE = Object.freeze({
  resolvedN: 0, cohort: "51/60", cohortExcluded: 3,
  queuePending: 60, labellersSecured: false,
  gateB: "FAIL/BLOCKED", rating: "3.8/5 frozen",
});
const ATTESTATION_FIELDS = [
  "schema", "predictionId", "recordHash", "checkerId",
  "roleRoster", "declarations", "attestedAt", "validUntil",
  "attestationSha256",
];
const ROSTER_FIELDS = [
  "lockerId", "graderId", "claimAuthorId", "ownerId",
  "labellerIds",
];
const ROSTER_ROLES = [
  ["lockerId", "locker"], ["graderId", "grader"],
  ["claimAuthorId", "claim-author"], ["ownerId", "owner"],
];
const DECLARATION_FIELDS = [
  "noFinancialInterest", "noOutcomeKnowledgeAtAttestation",
  "blindToGradeAndComparator", "noLockerOutcomeDiscussion",
  "willUseLockedRuleOnly", "conflictDisclosure",
];
const BOOLEAN_DECLARATIONS = DECLARATION_FIELDS.slice(0, 5);
const MAX_VALIDITY_MS = 180 * 24 * 60 * 60 * 1000;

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
function isObject(v) {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

/* Canonical JSON: object keys sorted recursively, arrays in
 * order. The attestation hash binds every field except itself,
 * so any post-hoc edit — a widened validity window, a swapped
 * roster identity, a softened declaration — breaks it. */
function canonicalJson(v) {
  if (Array.isArray(v))
    return "[" + v.map(canonicalJson).join(",") + "]";
  if (isObject(v))
    return "{" + Object.keys(v).sort().map(k =>
      JSON.stringify(k) + ":" + canonicalJson(v[k])).join(",") +
      "}";
  return JSON.stringify(v);
}
function computeAttestationHash(attestation) {
  if (!isObject(attestation)) return null;
  const rest = {};
  Object.keys(attestation).forEach(k => {
    if (k !== "attestationSha256") rest[k] = attestation[k];
  });
  return crypto.createHash("sha256").update(canonicalJson(rest))
    .digest("hex");
}

/* Exact partition arithmetic, re-asserted before any report is
 * emitted (B45/B56/B57 style). Throws on mismatch: fail closed,
 * void/tie never inflate gate N. */
function assertIndependencePartition(c) {
  if (c.due !== c.acceptedBinary + c.acceptedVoidTie +
      c.missingDue)
    throw new Error("independence due partition does not " +
      "reconcile: " + c.due + " !== " + c.acceptedBinary +
      " + " + c.acceptedVoidTie + " + " + c.missingDue);
  if (c.submitted !== c.accepted + c.refused)
    throw new Error("independence submitted partition does " +
      "not reconcile: " + c.submitted + " !== " + c.accepted +
      " + " + c.refused);
  if (c.accepted !== c.acceptedBinary + c.acceptedVoidTie)
    throw new Error("independence accepted partition does " +
      "not reconcile; void/tie are accounted, never gate N");
  if (c.gateN !== c.acceptedBinary)
    throw new Error("gate N must equal accepted binary count; " +
      "void/tie must never inflate gate N");
  return true;
}

function refusedAttestation(record, attestation, errors) {
  return {
    accepted: false, refused: true, accounted: false,
    attestationAccepted: false, independenceProven: false,
    countsTowardGateN: false, outcomeKind: null,
    idHash: record && record.id != null ? hash12(record.id)
      : attestation && attestation.predictionId != null
        ? hash12(attestation.predictionId) : null,
    checkerHash: attestation &&
      substantive(attestation.checkerId, 2)
      ? hash12(normIdentity(attestation.checkerId)) : null,
    attestationHash12: attestation &&
      /^[0-9a-f]{64}$/.test(
        String(attestation.attestationSha256 || ""))
      ? attestation.attestationSha256.slice(0, 12) : null,
    prohibitedIdentityCount: 0, priorRefusedAttempts: 0,
    errors, warnings: [],
  };
}

/* Validate one independence attestation paired with its B57
 * capture packet against the locked record. opts: {asOf
 * (required, full ISO), existingAttestations?}. Accepted binary
 * counts toward gate N; accepted void/tie is accounted only.
 * Output is counts/hashes/codes only, and independenceProven
 * is pinned false: a bound declaration is not proof. */
function validateAttestation(record, packet, attestation, opts) {
  opts = opts || {};
  const errors = [];
  const asOfMs = isoMs(opts.asOf);
  if (asOfMs === null) errors.push("asof-not-full-iso");
  if (!isObject(record)) {
    errors.push("locked-record-missing");
    return refusedAttestation(record, attestation, errors);
  }
  ["id", "hash", "deadline", "lockedAt", "lockedBy"].forEach(k => {
    if (!substantive(record[k], 1))
      errors.push("locked-record-missing-" + k);
  });
  if (!isObject(attestation)) {
    errors.push("attestation-missing");
    return refusedAttestation(record, attestation, errors);
  }
  Object.keys(attestation).forEach(k => {
    if (!ATTESTATION_FIELDS.includes(k))
      errors.push("attestation-unknown-field-" + k);
  });
  ATTESTATION_FIELDS.forEach(k => {
    if (attestation[k] === undefined)
      errors.push("attestation-missing-" + k);
  });
  if (attestation.schema !== undefined &&
      attestation.schema !== SCHEMA)
    errors.push("attestation-schema-mismatch");
  if (attestation.predictionId !== undefined &&
      String(attestation.predictionId) !== String(record.id))
    errors.push("attestation-prediction-id-mismatch");
  if (attestation.recordHash !== undefined &&
      attestation.recordHash !== record.hash)
    errors.push("attestation-record-hash-mismatch");

  /* Checker binding: attestation, packet and capture must name
   * the same checker, normalized. */
  const checker = normIdentity(attestation.checkerId);
  if (!substantive(attestation.checkerId, 2))
    errors.push("checker-identity-missing");
  const packetChecker = isObject(packet)
    ? normIdentity(packet.checkedBy) : "";
  const captureChecker = isObject(packet) &&
    isObject(packet.sourceCapture)
    ? normIdentity(packet.sourceCapture.checkerId) : "";
  if (checker && packetChecker && checker !== packetChecker)
    errors.push("checker-binding-mismatch-packet");
  if (checker && captureChecker && checker !== captureChecker)
    errors.push("checker-binding-mismatch-capture");

  /* Role roster: complete or unprovable. The checker must
   * differ from every named prohibited identity. */
  const roster = isObject(attestation.roleRoster)
    ? attestation.roleRoster : null;
  let prohibitedIdentityCount = 0;
  if (!roster) {
    errors.push("role-roster-missing");
  } else {
    Object.keys(roster).forEach(k => {
      if (!ROSTER_FIELDS.includes(k))
        errors.push("roster-unknown-field-" + k);
    });
    ROSTER_ROLES.forEach(([field, role]) => {
      if (!substantive(roster[field], 2)) {
        errors.push("independence-unprovable-missing-" + role);
        return;
      }
      prohibitedIdentityCount++;
      if (checker && checker === normIdentity(roster[field]))
        errors.push("checker-equals-" + role);
    });
    if (substantive(roster.lockerId, 2) &&
        substantive(record.lockedBy, 2) &&
        normIdentity(roster.lockerId) !==
          normIdentity(record.lockedBy))
      errors.push("roster-locker-mismatch");
    if (!Array.isArray(roster.labellerIds)) {
      errors.push("independence-unprovable-missing-labellers");
    } else {
      roster.labellerIds.forEach(id => {
        if (!substantive(id, 2)) {
          errors.push("labeller-identity-missing");
          return;
        }
        prohibitedIdentityCount++;
        if (checker && checker === normIdentity(id))
          errors.push("checker-equals-labeller");
      });
    }
  }

  /* Declarations: strict booleans, all true; a disclosed
   * conflict is refused for owner adjudication, never waved
   * through. */
  const decl = isObject(attestation.declarations)
    ? attestation.declarations : null;
  if (!decl) {
    errors.push("declarations-missing");
  } else {
    Object.keys(decl).forEach(k => {
      if (!DECLARATION_FIELDS.includes(k))
        errors.push("declaration-unknown-field-" + k);
    });
    BOOLEAN_DECLARATIONS.forEach(k => {
      if (decl[k] !== true)
        errors.push("declaration-not-true-" + k);
    });
    if (decl.conflictDisclosure === undefined ||
        !substantive(decl.conflictDisclosure, 4))
      errors.push("conflict-disclosure-missing");
    else if (normText(decl.conflictDisclosure).toLowerCase() !==
        "none")
      errors.push(
        "disclosed-conflict-requires-owner-adjudication");
  }

  /* Timing: pre-commitment strictly before the deadline,
   * covering the resolution, bounded validity. */
  const attestedMs = isoMs(attestation.attestedAt);
  const validUntilMs = isoMs(attestation.validUntil);
  const deadlineMs = isoMs(record.deadline);
  const lockedMs = isoMs(record.lockedAt);
  const retrievedMs = isObject(packet)
    ? isoMs(packet.sourceRetrievedAt) : null;
  const resolvedMs = isObject(packet)
    ? isoMs(packet.resolvedAt) : null;
  if (attestation.attestedAt !== undefined && attestedMs === null)
    errors.push("attested-at-not-full-iso");
  if (attestation.validUntil !== undefined &&
      validUntilMs === null)
    errors.push("valid-until-not-full-iso");
  if (attestedMs !== null && lockedMs !== null &&
      attestedMs < lockedMs)
    errors.push("attested-before-lock");
  if (attestedMs !== null && deadlineMs !== null &&
      attestedMs >= deadlineMs)
    errors.push("attested-not-before-deadline");
  if (attestedMs !== null && retrievedMs !== null &&
      attestedMs >= retrievedMs)
    errors.push("attested-not-before-retrieval");
  if (attestedMs !== null && asOfMs !== null &&
      attestedMs > asOfMs)
    errors.push("attested-after-asof-future-dated");
  if (validUntilMs !== null && attestedMs !== null &&
      validUntilMs <= attestedMs)
    errors.push("valid-until-not-after-attested");
  if (validUntilMs !== null && resolvedMs !== null &&
      validUntilMs < resolvedMs)
    errors.push("attestation-expired-before-resolution");
  if (validUntilMs !== null && attestedMs !== null &&
      validUntilMs - attestedMs > MAX_VALIDITY_MS)
    errors.push("attestation-validity-too-long");

  /* Hash binding over every other field. */
  if (attestation.attestationSha256 !== undefined) {
    if (!/^[0-9a-f]{64}$/.test(
        String(attestation.attestationSha256)))
      errors.push("attestation-sha256-malformed");
    else if (computeAttestationHash(attestation) !==
        attestation.attestationSha256)
      errors.push("attestation-hash-mismatch");
  }

  /* The paired B57 packet must itself be accepted, with
   * checker/locker separation always required here. An
   * attestation cannot rescue a refused check. */
  const capture = cap.validateCapturePacket(record, packet, {
    asOf: opts.asOf, requireCheckerDistinctFromLocker: true,
  });
  if (!capture.accepted)
    capture.errors.forEach(e => errors.push("capture-" + e));

  /* Exactly once: a prior accepted attestation for this record
   * refuses any later one; a prior refused attempt is counted
   * and retained, never blocking a corrected attestation. */
  let priorRefusedAttempts = 0;
  if (Array.isArray(opts.existingAttestations)) {
    let priorAccepted = 0;
    opts.existingAttestations.forEach(prior => {
      if (!isObject(prior) ||
          String(prior.predictionId) !== String(record.id))
        return;
      const v = validateAttestation(record, packet, prior,
        { asOf: opts.asOf });
      if (v.accepted) priorAccepted++; else priorRefusedAttempts++;
    });
    if (priorAccepted > 0)
      errors.push("duplicate-attestation-refused");
  }

  if (errors.length)
    return refusedAttestation(record, attestation, errors);
  return {
    accepted: true, refused: false, accounted: true,
    attestationAccepted: true, independenceProven: false,
    countsTowardGateN: capture.countsTowardGateN,
    outcomeKind: capture.outcomeKind,
    idHash: hash12(record.id),
    checkerHash: hash12(checker),
    attestationHash12:
      attestation.attestationSha256.slice(0, 12),
    prohibitedIdentityCount,
    declarationCount: DECLARATION_FIELDS.length,
    priorRefusedAttempts,
    errors: [],
    warnings: priorRefusedAttempts
      ? ["prior-refused-attempts-retained"] : [],
  };
}

/* Validate a batch: packets and attestations paired by
 * predictionId against the whole locked set. Selective
 * exclusion refuses completion: every due record needs an
 * accepted pair or stays missingDue, blocking any gate claim.
 * Attestations are processed in submission order. */
function validateIndependenceBatch(records, packets,
    attestations, opts) {
  opts = opts || {};
  const errors = [];
  if (!Array.isArray(records)) errors.push("records-not-array");
  if (!Array.isArray(packets)) errors.push("packets-not-array");
  if (!Array.isArray(attestations))
    errors.push("attestations-not-array");
  records = Array.isArray(records) ? records : [];
  packets = Array.isArray(packets) ? packets : [];
  attestations = Array.isArray(attestations) ? attestations : [];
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
  const packetById = {};
  let duplicatePackets = 0;
  packets.forEach(p => {
    if (!p || p.predictionId == null) return;
    const id = String(p.predictionId);
    if (packetById[id]) duplicatePackets++;
    else packetById[id] = p;
  });

  const results = [], seen = [], acceptedIds = {};
  let binary = 0, voidTie = 0, orphanAttestations = 0;
  attestations.forEach(att => {
    const id = att && att.predictionId != null
      ? String(att.predictionId) : null;
    const record = id ? byId[id] : null;
    if (!record) {
      orphanAttestations++;
      results.push(refusedAttestation(null, att,
        ["unknown-id-orphan-refused"]));
      return;
    }
    if (!verification.ok || duplicateRecordIds) {
      results.push(refusedAttestation(record, att,
        ["ledger-unverified"]));
      seen.push(att);
      return;
    }
    const packet = packetById[id];
    if (!packet) {
      results.push(refusedAttestation(record, att,
        ["attestation-without-capture-packet"]));
      seen.push(att);
      return;
    }
    const v = validateAttestation(record, packet, att, {
      asOf: opts.asOf,
      existingAttestations: seen.filter(s => s &&
        String(s.predictionId) === id),
    });
    seen.push(att);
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
  const attestedIds = {};
  attestations.forEach(a => {
    if (a && a.predictionId != null)
      attestedIds[String(a.predictionId)] = true;
  });
  const packetsWithoutAttestation = Object.keys(packetById)
    .filter(id => byId[id] && !attestedIds[id]).length;
  const counts = {
    locked: records.length, due: dueRecords.length,
    packetsSubmitted: packets.length,
    duplicatePackets,
    submitted: results.length,
    accepted: results.filter(r => r.accepted).length,
    refused: results.filter(r => r.refused).length,
    acceptedBinary: binary, acceptedVoidTie: voidTie,
    gateN: binary, missingDue: missingDueIdHashes.length,
    orphanAttestations, packetsWithoutAttestation,
  };
  assertIndependencePartition(counts);
  const complete = verification.ok && !duplicateRecordIds &&
    asOfMs !== null && counts.missingDue === 0;
  const gateClaimBlocked = !complete ||
    counts.orphanAttestations > 0 ||
    counts.packetsWithoutAttestation > 0 ||
    counts.duplicatePackets > 0;
  return {
    version: VERSION,
    ok: errors.length === 0 && counts.refused === 0 &&
      complete && !gateClaimBlocked,
    complete, gateClaimBlocked,
    selectiveExclusion: counts.missingDue > 0,
    ledgerVerified: verification.ok,
    independenceProven: false,
    counts, missingDueIdHashes, results, errors,
    interpretation: "Only accepted binary pairs count toward " +
      "gate N; accepted void/tie pairs are accounted only; " +
      "refused pairs count toward nothing and due records " +
      "without an accepted pair stay unresolved-due. An " +
      "accepted attestation is a bound self-declaration, not " +
      "proven independence, and no rating is awarded.",
  };
}

/* ---- Synthetic fixture (B57 records/packets, checker made
 * distinct on every record; invented roster identities — real
 * labellers remain unsecured and nobody is contacted).
 * Hand-verified before assertion (see tests/doc): partition
 * due 5 = 3 binary + 1 void + 1 tie + 0 missing; submitted
 * 5 = 5 + 0; gate N = 3; prohibited identities per attestation
 * 6 = locker + grader + author + owner + 2 labellers. */
const CHECKER = "checker-synthetic";
const ROSTER = Object.freeze({
  lockerId: "locker-synthetic",
  graderId: "grader-synthetic",
  claimAuthorId: "author-synthetic",
  ownerId: "owner-synthetic",
  labellerIds: ["labeller-synthetic-1", "labeller-synthetic-2"],
});
function syntheticFixture() {
  const f = cap.syntheticFixture();
  const packets = f.recs.map((r, i) =>
    cap.completePacket(r, f.specs[i], {
      checkedBy: CHECKER,
      sourceCapture: { checkerId: CHECKER },
    }));
  return { recs: f.recs, specs: f.specs, packets };
}
function completeAttestation(record, packet, over) {
  over = over || {};
  const deadlineMs = Date.parse(record.deadline);
  const resolvedMs = Date.parse(packet.resolvedAt);
  const base = {
    schema: SCHEMA,
    predictionId: record.id,
    recordHash: record.hash,
    checkerId: CHECKER,
    roleRoster: {
      lockerId: ROSTER.lockerId, graderId: ROSTER.graderId,
      claimAuthorId: ROSTER.claimAuthorId,
      ownerId: ROSTER.ownerId,
      labellerIds: ROSTER.labellerIds.slice(),
    },
    declarations: {
      noFinancialInterest: true,
      noOutcomeKnowledgeAtAttestation: true,
      blindToGradeAndComparator: true,
      noLockerOutcomeDiscussion: true,
      willUseLockedRuleOnly: true,
      conflictDisclosure: "none",
    },
    attestedAt: new Date(deadlineMs - 24 * 60 * 60 * 1000)
      .toISOString().replace(".000Z", "Z"),
    validUntil: new Date(resolvedMs + 14 * 24 * 60 * 60 * 1000)
      .toISOString().replace(".000Z", "Z"),
  };
  const baseRoster = base.roleRoster;
  const baseDeclarations = base.declarations;
  const merged = Object.assign(base, over);
  if (over.roleRoster)
    merged.roleRoster = Object.assign({}, baseRoster,
      over.roleRoster);
  if (over.declarations)
    merged.declarations = Object.assign({}, baseDeclarations,
      over.declarations);
  if (over.attestationSha256 === undefined)
    merged.attestationSha256 = computeAttestationHash(merged);
  return merged;
}
function allAttestations(f) {
  return f.recs.map((r, i) =>
    completeAttestation(r, f.packets[i]));
}
const AS_OF = cap.AS_OF;

/* ---- Scenario walk (CLI simulate) ---- */
function scenario(name, expected, fn) {
  let actual;
  try { actual = fn(); }
  catch (e) { actual = "refused: " + e.message; }
  return { name, expected, actual, pass: actual === expected };
}
function simulate() {
  const f = syntheticFixture();
  const atts = allAttestations(f);
  const batch = validateIndependenceBatch(f.recs, f.packets,
    atts, { asOf: AS_OF });
  const one = (i, over, packetOver, opts) => {
    const packet = packetOver
      ? cap.completePacket(f.recs[i], f.specs[i], packetOver)
      : f.packets[i];
    return validateAttestation(f.recs[i], packet,
      completeAttestation(f.recs[i], packet, over),
      Object.assign({ asOf: AS_OF }, opts || {}));
  };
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
  scenarios.push(scenario("prohibited-identities-counted",
    "prohibited6 declarations6 proven false",
    () => { const v = one(0);
      return "prohibited" + v.prohibitedIdentityCount +
        " declarations" + v.declarationCount +
        " proven " + v.independenceProven; }));
  scenarios.push(scenario("checker-equals-locker-refused",
    "refused:checker-equals-locker",
    () => code(one(0, { checkerId: " Locker-Synthetic " },
      { checkedBy: "locker-synthetic",
        sourceCapture: { checkerId: "locker-synthetic" } }))));
  scenarios.push(scenario("checker-equals-grader-refused",
    "refused:checker-equals-grader",
    () => code(one(0, { checkerId: "grader-synthetic" },
      { checkedBy: "grader-synthetic",
        sourceCapture: { checkerId: "grader-synthetic" } }))));
  scenarios.push(scenario("checker-equals-claim-author-refused",
    "refused:checker-equals-claim-author",
    () => code(one(0, { checkerId: "author-synthetic" },
      { checkedBy: "author-synthetic",
        sourceCapture: { checkerId: "author-synthetic" } }))));
  scenarios.push(scenario("checker-equals-owner-refused",
    "refused:checker-equals-owner",
    () => code(one(0, { checkerId: "owner-synthetic" },
      { checkedBy: "owner-synthetic",
        sourceCapture: { checkerId: "owner-synthetic" } }))));
  scenarios.push(scenario("checker-equals-labeller-refused",
    "refused:checker-equals-labeller",
    () => code(one(0, { checkerId: " Labeller-Synthetic-2 " },
      { checkedBy: "labeller-synthetic-2",
        sourceCapture: {
          checkerId: "labeller-synthetic-2" } }))));
  scenarios.push(scenario("missing-roster-role-unprovable",
    "refused:independence-unprovable-missing-grader",
    () => { const a = completeAttestation(f.recs[0],
        f.packets[0]);
      delete a.roleRoster.graderId;
      a.attestationSha256 = computeAttestationHash(a);
      return code(validateAttestation(f.recs[0], f.packets[0],
        a, { asOf: AS_OF })); }));
  scenarios.push(scenario("roster-locker-mismatch-refused",
    "refused:roster-locker-mismatch",
    () => code(one(0, { roleRoster: {
      lockerId: "other-locker-synthetic" } }))));
  scenarios.push(scenario("checker-binding-mismatch-refused",
    "refused:checker-binding-mismatch-packet",
    () => code(one(0, { checkerId: "other-checker-synthetic" }))));
  scenarios.push(scenario("record-hash-mismatch-refused",
    "refused:attestation-record-hash-mismatch",
    () => code(one(0, { recordHash: "0".repeat(64) }))));
  scenarios.push(scenario("attested-after-deadline-refused",
    "refused:attested-not-before-deadline",
    () => code(one(0, {
      attestedAt: "2027-01-20T12:00:00Z" }))));
  scenarios.push(scenario("attested-at-deadline-refused",
    "refused:attested-not-before-deadline",
    () => code(one(0, {
      attestedAt: "2027-01-06T12:00:00Z" }))));
  scenarios.push(scenario("attested-before-lock-refused",
    "refused:attested-before-lock",
    () => code(one(0, {
      attestedAt: "2026-12-01T12:00:00Z" }))));
  scenarios.push(scenario("expired-before-resolution-refused",
    "refused:attestation-expired-before-resolution",
    () => code(one(0, {
      validUntil: "2027-01-20T12:00:00Z" }))));
  scenarios.push(scenario("validity-too-long-refused",
    "refused:attestation-validity-too-long",
    () => code(one(0, {
      validUntil: "2027-12-31T12:00:00Z" }))));
  scenarios.push(scenario("naive-timestamp-refused",
    "refused:attested-at-not-full-iso",
    () => code(one(0, { attestedAt: "2027-01-05 12:00:00" }))));
  scenarios.push(scenario("financial-interest-refused",
    "refused:declaration-not-true-noFinancialInterest",
    () => code(one(0, { declarations: {
      noFinancialInterest: false } }))));
  scenarios.push(scenario("outcome-knowledge-refused",
    "refused:declaration-not-true-" +
      "noOutcomeKnowledgeAtAttestation",
    () => code(one(0, { declarations: {
      noOutcomeKnowledgeAtAttestation: false } }))));
  scenarios.push(scenario("grade-blindness-refused",
    "refused:declaration-not-true-blindToGradeAndComparator",
    () => code(one(0, { declarations: {
      blindToGradeAndComparator: false } }))));
  scenarios.push(scenario("disclosed-conflict-refused",
    "refused:disclosed-conflict-requires-owner-adjudication",
    () => code(one(0, { declarations: {
      conflictDisclosure:
        "Checker knows the locker socially" } }))));
  scenarios.push(scenario("outcome-field-smuggled-refused",
    "refused:attestation-unknown-field-outcome",
    () => { const a = completeAttestation(f.recs[0],
        f.packets[0]);
      a.outcome = 1;
      a.attestationSha256 = computeAttestationHash(a);
      return code(validateAttestation(f.recs[0], f.packets[0],
        a, { asOf: AS_OF })); }));
  scenarios.push(scenario("hash-tamper-refused",
    "refused:attestation-hash-mismatch",
    () => { const a = completeAttestation(f.recs[0],
        f.packets[0]);
      a.validUntil = "2027-02-16T09:00:00Z";
      return code(validateAttestation(f.recs[0], f.packets[0],
        a, { asOf: AS_OF })); }));
  scenarios.push(scenario("hash-malformed-refused",
    "refused:attestation-sha256-malformed",
    () => code(one(0, { attestationSha256: "XYZ" }))));
  scenarios.push(scenario("refused-capture-not-rescued",
    "refused:capture-passage-hash-mismatch",
    () => code(one(0, {}, { checkedBy: CHECKER,
      sourceCapture: { checkerId: CHECKER,
        passageSha256: "0".repeat(64) } }))));
  scenarios.push(scenario("duplicate-attestation-refused",
    "submitted6 accepted5 refused1 gate3",
    () => { const out = validateIndependenceBatch(f.recs,
        f.packets, atts.concat([atts[0]]), { asOf: AS_OF });
      return "submitted" + out.counts.submitted + " accepted" +
        out.counts.accepted + " refused" + out.counts.refused +
        " gate" + out.counts.gateN; }));
  scenarios.push(scenario("selective-batch-blocked",
    "complete false blocked true missing4",
    () => { const out = validateIndependenceBatch(f.recs,
        f.packets, [atts[0]], { asOf: AS_OF });
      return "complete " + out.complete + " blocked " +
        out.gateClaimBlocked + " missing" +
        out.counts.missingDue; }));
  scenarios.push(scenario("packet-without-attestation-counted",
    "missing1 withoutAttestation1 blocked true",
    () => { const out = validateIndependenceBatch(f.recs,
        f.packets, atts.slice(0, 4), { asOf: AS_OF });
      return "missing" + out.counts.missingDue +
        " withoutAttestation" +
        out.counts.packetsWithoutAttestation + " blocked " +
        out.gateClaimBlocked; }));
  scenarios.push(scenario("unknown-id-orphan-refused",
    "accepted0 gate0 missing5 orphan1",
    () => { const orphan = completeAttestation(f.recs[0],
        f.packets[0], { predictionId: "b58-unknown-1" });
      const out = validateIndependenceBatch(f.recs, f.packets,
        [orphan], { asOf: AS_OF });
      return "accepted" + out.counts.accepted + " gate" +
        out.counts.gateN + " missing" + out.counts.missingDue +
        " orphan" + out.counts.orphanAttestations; }));
  scenarios.push(scenario("corrected-after-refused-accepted",
    "accepted priorRefused1",
    () => { const bad = completeAttestation(f.recs[0],
        f.packets[0], { declarations: {
          noFinancialInterest: false } });
      const v = validateAttestation(f.recs[0], f.packets[0],
        atts[0], { asOf: AS_OF, existingAttestations: [bad] });
      return code(v) + " priorRefused" +
        v.priorRefusedAttempts; }));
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
    kind: "apexvoidx-resolution-checker-independence-dry-run",
    synthetic: true, evidenceClass: "synthetic-plumbing-only",
    verdict: passed === scenarios.length
      ? "SYNTHETIC-ONLY" : "FAIL-DISCREPANCY",
    notice: SYNTHETIC_NOTICE, realState: REAL_STATE,
    verified: false, resolvedReal: false, gatePass: false,
    ratingChange: false, independenceProven: false,
    mainWalk: {
      counts: batch.counts, complete: batch.complete,
      gateClaimBlocked: batch.gateClaimBlocked,
      missingDueIdHashes: batch.missingDueIdHashes,
      acceptedHashes: batch.results.map(r => ({
        idHash: r.idHash, outcomeKind: r.outcomeKind,
        countsTowardGateN: r.countsTowardGateN,
        checkerHash: r.checkerHash,
        attestationHash12: r.attestationHash12,
        prohibitedIdentityCount: r.prohibitedIdentityCount,
      })),
    },
    scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: [
      "Synthetic plumbing only: no real check was executed, " +
        "nobody was contacted, real resolved N=0, labellers " +
        "remain unsecured, Gate B FAIL/BLOCKED, and the 3.8/5 " +
        "rating cannot move on synthetic results.",
      "An accepted attestation is a bound self-declaration, " +
        "not proven independence: identity strings are not " +
        "authentication, declarations cannot be verified by " +
        "this validator, and timestamps are self-asserted " +
        "(impossible orderings are refused; a clock cannot be " +
        "proven). Independence in fact remains a human/" +
        "owner verification step and has not happened.",
      "Checker/locker separation is always required for an " +
        "independence claim here, stricter than B57's " +
        "where-required rule; whether this standard is " +
        "required for real checks is an owner decision this " +
        "milestone does not make.",
      "A disclosed conflict is refused for owner " +
        "adjudication; this validator never waves one through " +
        "and never decides it.",
      "Same-model work is IMPLEMENTED-UNVERIFIED; independent " +
        "verification has not happened. Nothing was contacted, " +
        "spent, published, pushed or deployed; real ledgers " +
        "were not read.",
    ],
  };
}

module.exports = {
  VERSION, SCHEMA, VERDICTS, SYNTHETIC_NOTICE, REAL_STATE,
  ATTESTATION_FIELDS, ROSTER_FIELDS, DECLARATION_FIELDS,
  canonicalJson, computeAttestationHash,
  assertIndependencePartition, validateAttestation,
  validateIndependenceBatch, syntheticFixture,
  completeAttestation, allAttestations, simulate, hash12,
  AS_OF, CHECKER, ROSTER,
};

/* CLI (offline; synthetic only, no write mode, reads no files):
 *   node tools/resolution-checker-independence-dry-run.js simulate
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
        "resolution-checker-independence-dry-run.js simulate");
      process.exit(2);
    }
  } catch (e) {
    console.error("refused: " + e.message);
    process.exit(2);
  }
}
