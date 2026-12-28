"use strict";
/* ApexVoidX B59: resolution adjudication validator + synthetic
 * dry run (Gate B readiness).
 *
 * Why: B56 sequences the executed check, B57 binds the captured
 * source and B58 binds checker independence for a single
 * checker. None of them models what happens when TWO independent
 * checkers determine the same locked record and disagree: whose
 * outcome seals, who may break the disagreement, what that
 * person may see, and how agreement / disagreement / abstention
 * are counted without inflating gate N or quietly dropping due
 * records. This tool defines that dual-check + adjudication
 * packet shape and proves its refusals offline on synthetic
 * fixtures, reusing the B57 capture validator unchanged (with
 * checker/locker separation always required) and the B58
 * canonical-JSON hash convention. Whether dual-checking is
 * required for real resolutions at all is an OWNER DECISION
 * this milestone does not make.
 *
 * Model (all of it, or refused, never counted):
 *   each checker submits a sealed determination: a B57 capture
 *     packet (outcome 0/1/"void"/"tie" with source capture)
 *     wrapped in a strict-allowlist envelope binding
 *     predictionId, recordHash, checkerId, outcome,
 *     packetSha256 (SHA-256 of the canonical packet) and
 *     sealedAt, the whole envelope bound by
 *     determinationSha256. Changing the outcome after sealing
 *     breaks the envelope hash and/or the packet hash; a
 *     rehashed changed outcome from the same checker is a
 *     refused duplicate — a sealed determination is accepted
 *     exactly once and never replaced. Exactly two accepted
 *     determinations, from two distinct checkers (normalized
 *     identities), neither the locker nor the grader.
 *   agreement (identical outcomes) seals that outcome; an
 *     adjudication submitted despite agreement is refused.
 *   disagreement routes to ONE blind adjudicator, who must not
 *     be either checker, the locker or the grader.
 *   BLINDNESS, precisely: the adjudicator sees the proposition,
 *     the locked resolution/tie/void rules and source of truth,
 *     and both source captures (passage, locator, canonical
 *     URL, retrieval instant) presented as Capture A / Capture B
 *     in capture-hash order. The adjudicator does NOT see
 *     checker identities, which checker submitted which
 *     capture, either checker's outcome conclusion, the grade /
 *     probability / comparator, or locker/grader identities.
 *     The validator never receives that content: the
 *     adjudication envelope carries only hashes of the blind
 *     packet (propositionSha256, lockedRulesSha256,
 *     blindedCaptureSha256s in hash-sorted order, so list order
 *     encodes no checker order) plus strict-true blindness
 *     declarations. Content-bearing or unblinding fields
 *     (proposition, passage, URL, rationale, checker identities
 *     or conclusions, grade) in the envelope are refused, even
 *     rehashed. Locker/grader/adjudicator identities live in
 *     the operator-side envelope for separation checks only;
 *     they are not part of the blind packet.
 *   the adjudicator makes an independent determination
 *     (0/1/"void"/"tie", bound to the locked rule citation by
 *     hash) — blind to both conclusions, the decision is NOT
 *     restricted to a checker outcome and may differ from both.
 *     "abstain" is accepted exactly once and is final:
 *     unresolved, never guessed, and a second adjudication
 *     after an accepted one (including an abstention) is
 *     refused adjudicator-shopping.
 *   ordering: decidedAt must be strictly after BOTH sealedAt
 *     instants (adjudication before both checks are sealed is
 *     refused), sealedAt at/after the packet resolution, all
 *     instants full ISO and not after the as-of.
 *   exact disjoint partition, re-asserted before any report:
 *     due = agreedBinary + adjudicatedBinary + voidTie
 *           + unresolved + missingDue
 *     voidTie = agreedVoidTie + adjudicatedVoidTie
 *     agreed = agreedBinary + agreedVoidTie
 *     disagreed = adjudicatedBinary + adjudicatedVoidTie
 *                 + unresolved
 *     dualChecked = agreed + disagreed; due = dualChecked
 *                   + missingDue
 *     gateN = agreedBinary + adjudicatedBinary
 *   Void/tie are accounted, never gate N. Unresolved =
 *   abstained + disagreement without a valid adjudication.
 *   Missing = due records without two valid sealed
 *   determinations. Selective exclusion (missing > 0) and any
 *   unresolved record refuse completion and block any gate
 *   claim. Agreement rate = agreed/dualChecked and
 *   disagreement rate = disagreed/dualChecked (pre-adjudication
 *   rates); both are null when dualChecked = 0 — 0/0 is never
 *   guessed as 0 or 1.
 *
 * Honesty limits, by construction: SYNTHETIC ONLY in the dry
 * run; agreement is not truth and adjudication is not proof —
 * two checkers can agree wrongly and a blind adjudicator can
 * err. Identity strings are self-asserted, not authentication;
 * blindness declarations are self-asserted (the validator
 * binds their shape and hashes, it cannot prove what a human
 * saw); timestamps are self-asserted (impossible orderings are
 * refused, a clock cannot be proven). verified, resolvedReal,
 * gatePass, ratingChange and adjudicationProven are pinned
 * false in every output. Real state unchanged: resolved N=0,
 * cohort 51/60 (counts only — no cohort claim content was
 * inspected), queue 60 pending, labellers unsecured, Gate B
 * FAIL/BLOCKED, rating 3.8/5 frozen, frozen grader/scoring
 * untouched. Real ledger/cohort/queue files are not read.
 * Nothing is resolved, published, pushed, deployed, contacted
 * or spent. Output carries counts and hashes only: no raw ids,
 * identities, propositions, passages, URLs or locked text are
 * ever echoed (errors are codes, not values). Inputs are never
 * mutated. Same-model work is IMPLEMENTED-UNVERIFIED, not
 * independent verification. */
const crypto = require("node:crypto");
const pl = require("../site/assets/prediction-ledger.js");
const cap = require("./resolution-source-capture-dry-run.js");
const ind = require("./resolution-checker-independence-dry-run.js");

const VERSION = "resolution-adjudication-dry-run-v1-2026-12-28";
const DETERMINATION_SCHEMA = "resolution-determination-v1";
const ADJUDICATION_SCHEMA = "resolution-adjudication-v1";
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B59): records, determinations, " +
  "adjudications and numbers are generated in-code and " +
  "validated against the real B57 capture validator plus " +
  "dual-checker sealing and blind-adjudication binding. " +
  "Agreement is not truth and adjudication is not proof: this " +
  "resolves nothing real, is not VERIFIED, not a Gate B pass, " +
  "and not a rating input (rating 3.8/5 frozen). Whether " +
  "dual-checking is required for real resolutions is an owner " +
  "decision not made here. Real state unchanged: resolved " +
  "N=0, cohort 51/60, queue 60, labellers unsecured, Gate B " +
  "FAIL/BLOCKED.";
const VERDICTS = ["SYNTHETIC-ONLY", "FAIL-DISCREPANCY"];
const REAL_STATE = Object.freeze({
  resolvedN: 0, cohort: "51/60", cohortExcluded: 3,
  queuePending: 60, labellersSecured: false,
  gateB: "FAIL/BLOCKED", rating: "3.8/5 frozen",
});
const DETERMINATION_FIELDS = [
  "schema", "predictionId", "recordHash", "checkerId",
  "outcome", "packet", "packetSha256", "sealedAt",
  "determinationSha256",
];
const ADJUDICATION_FIELDS = [
  "schema", "predictionId", "recordHash", "adjudicatorId",
  "lockerId", "graderId", "determinationSha256s",
  "blindPacket", "decision", "ruleCitationSha256",
  "decidedAt", "adjudicationSha256",
];
const BLIND_PACKET_FIELDS = [
  "propositionSha256", "lockedRulesSha256",
  "blindedCaptureSha256s", "declarations",
];
const BLIND_DECLARATION_FIELDS = [
  "sawPropositionAndLockedRules", "sawBothSourceCaptures",
  "blindToCheckerIdentities", "blindToCheckerConclusions",
  "blindToGradeAndComparator",
];
/* Fields that would carry content, or unblind the adjudicator,
 * if smuggled into an envelope. Refused by name, even rehashed;
 * the value is never echoed. */
const CONTENT_BEARING_FIELDS = [
  "proposition", "passage", "url", "canonicalUrl", "locator",
  "passageLocator", "rationale", "reasoning", "evidence",
  "outcomeEvidence", "ruleCitation", "resolutionTest",
  "tieRule", "voidRule", "sourceOfTruth", "checkerId",
  "checkerIds", "checkerOutcome", "checkerOutcomes",
  "checkedBy", "grade", "probability",
  "comparatorProbability", "lockedBy", "notes", "comment",
];
const OUTCOMES = [0, 1, "void", "tie"];

function sha256(s) {
  return crypto.createHash("sha256").update(String(s))
    .digest("hex");
}
function hash12(v) { return sha256(v).slice(0, 12); }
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
function isHash(v) { return /^[0-9a-f]{64}$/.test(String(v || "")); }
function outcomeKind(o) {
  return o === "void" || o === "tie" ? o
    : o === 0 || o === 1 ? "binary" : null;
}
function fieldCode(prefix, k) {
  return /^[A-Za-z][A-Za-z0-9]{0,39}$/.test(k)
    ? prefix + "-" + k : prefix;
}
function checkAllowlist(obj, fields, prefix, errors) {
  Object.keys(obj).forEach(k => {
    if (fields.includes(k)) return;
    if (CONTENT_BEARING_FIELDS.includes(k))
      errors.push(fieldCode("content-bearing-field-refused", k));
    else errors.push(fieldCode(prefix + "-unknown-field", k));
  });
  fields.forEach(k => {
    if (obj[k] === undefined)
      errors.push(prefix + "-missing-" + k);
  });
}
/* Envelope hash: SHA-256 of canonical JSON (B58 convention) of
 * every field except the hash field itself. */
function computeEnvelopeHash(obj, hashField) {
  if (!isObject(obj)) return null;
  const rest = {};
  Object.keys(obj).forEach(k => {
    if (k !== hashField) rest[k] = obj[k];
  });
  return sha256(ind.canonicalJson(rest));
}
function computePacketHash(packet) {
  return isObject(packet) ? sha256(ind.canonicalJson(packet))
    : null;
}
function computeDeterminationHash(det) {
  return computeEnvelopeHash(det, "determinationSha256");
}
function computeAdjudicationHash(adj) {
  return computeEnvelopeHash(adj, "adjudicationSha256");
}
function propositionHash(record) {
  return record && substantive(record.proposition, 1)
    ? sha256(record.proposition) : null;
}
function lockedRulesHash(record) {
  if (!record) return null;
  return sha256(ind.canonicalJson({
    resolutionTest: record.resolutionTest,
    sourceOfTruth: record.sourceOfTruth,
    tieRule: record.tieRule, voidRule: record.voidRule,
  }));
}
function ruleCitationHash(record, decision) {
  if (!record) return null;
  if (decision === 0 || decision === 1)
    return sha256(record.resolutionTest);
  if (decision === "void") return sha256(record.voidRule);
  if (decision === "tie") return sha256(record.tieRule);
  return null;
}
function sortedCopy(a) { return a.slice().sort(); }
function sameStringSet(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) ||
      a.length !== b.length) return false;
  const x = sortedCopy(a.map(String));
  const y = sortedCopy(b.map(String));
  return x.every((v, i) => v === y[i]);
}
function isSorted(a) {
  return a.every((v, i) => i === 0 || String(a[i - 1]) <=
    String(v));
}

/* Exact disjoint partition arithmetic, re-asserted before any
 * report is emitted (B45/B56/B57/B58 style). Throws on
 * mismatch: fail closed, void/tie never inflate gate N,
 * unresolved/missing are never silently dropped. */
function assertAdjudicationPartition(c) {
  if (c.due !== c.agreedBinary + c.adjudicatedBinary +
      c.voidTie + c.unresolved + c.missingDue)
    throw new Error("adjudication due partition does not " +
      "reconcile: " + c.due + " !== " + c.agreedBinary +
      " + " + c.adjudicatedBinary + " + " + c.voidTie +
      " + " + c.unresolved + " + " + c.missingDue);
  if (c.voidTie !== c.agreedVoidTie + c.adjudicatedVoidTie)
    throw new Error("void/tie partition does not reconcile; " +
      "void/tie are accounted, never gate N");
  if (c.agreed !== c.agreedBinary + c.agreedVoidTie)
    throw new Error("agreed partition does not reconcile");
  if (c.disagreed !== c.adjudicatedBinary +
      c.adjudicatedVoidTie + c.unresolved)
    throw new Error("disagreed partition does not reconcile: " +
      "every disagreement is adjudicated or unresolved, " +
      "never guessed or dropped");
  if (c.unresolved !== c.abstained +
      c.withoutValidAdjudication)
    throw new Error("unresolved partition does not reconcile");
  if (c.dualChecked !== c.agreed + c.disagreed)
    throw new Error("dual-checked partition does not " +
      "reconcile");
  if (c.due !== c.dualChecked + c.missingDue)
    throw new Error("due must equal dual-checked + missing; " +
      "selective exclusion cannot hide in the arithmetic");
  if (c.gateN !== c.agreedBinary + c.adjudicatedBinary)
    throw new Error("gate N must equal agreed binary + " +
      "adjudicated binary; void/tie must never inflate gate N");
  if (c.determinationsSubmitted !==
      c.determinationsAccepted + c.determinationsRefused)
    throw new Error("determinations submitted partition does " +
      "not reconcile");
  if (c.adjudicationsSubmitted !==
      c.adjudicationsAccepted + c.adjudicationsRefused)
    throw new Error("adjudications submitted partition does " +
      "not reconcile");
  if (c.dualChecked > 0 &&
      (c.agreementRate === null ||
       c.disagreementRate === null ||
       Math.abs(c.agreementRate + c.disagreementRate - 1) >
         0.000001))
    throw new Error("agreement + disagreement rates must " +
      "sum to 1 over dual-checked records");
  if (c.dualChecked === 0 &&
      (c.agreementRate !== null ||
       c.disagreementRate !== null))
    throw new Error("rates over zero dual-checked records " +
      "must be null, never guessed");
  return true;
}
function rate(n, d) {
  return d === 0 ? null : Math.round((n / d) * 1e6) / 1e6;
}

function refusedDetermination(record, det, errors) {
  return {
    accepted: false, refused: true, accounted: false,
    countsTowardGateN: false, outcomeKind: null,
    idHash: record && record.id != null ? hash12(record.id)
      : det && det.predictionId != null
        ? hash12(det.predictionId) : null,
    checkerHash: det && substantive(det.checkerId, 2)
      ? hash12(normIdentity(det.checkerId)) : null,
    determinationHash12: det && isHash(det.determinationSha256)
      ? det.determinationSha256.slice(0, 12) : null,
    priorRefusedAttempts: 0, errors, warnings: [],
  };
}
function checkRecordShape(record, errors) {
  if (!isObject(record)) {
    errors.push("locked-record-missing");
    return false;
  }
  ["id", "hash", "deadline", "lockedAt", "lockedBy",
   "proposition", "resolutionTest", "sourceOfTruth",
   "tieRule", "voidRule"].forEach(k => {
    if (!substantive(record[k], 1))
      errors.push("locked-record-missing-" + k);
  });
  return true;
}

/* Validate one sealed checker determination. opts: {asOf
 * (required full ISO), graderId (required — checker/grader
 * separation unprovable without it), existingDeterminations?}.
 * The embedded B57 packet must itself be accepted with
 * checker/locker separation always required. */
function validateDetermination(record, det, opts) {
  opts = opts || {};
  const errors = [];
  const asOfMs = isoMs(opts.asOf);
  if (asOfMs === null) errors.push("asof-not-full-iso");
  if (!substantive(opts.graderId, 2))
    errors.push("grader-identity-missing-unprovable");
  if (!checkRecordShape(record, errors))
    return refusedDetermination(record, det, errors);
  if (!isObject(det)) {
    errors.push("determination-missing");
    return refusedDetermination(record, det, errors);
  }
  checkAllowlist(det, DETERMINATION_FIELDS, "determination",
    errors);
  if (det.schema !== undefined &&
      det.schema !== DETERMINATION_SCHEMA)
    errors.push("determination-schema-mismatch");
  if (det.predictionId !== undefined &&
      String(det.predictionId) !== String(record.id))
    errors.push("determination-prediction-id-mismatch");
  if (det.recordHash !== undefined &&
      det.recordHash !== record.hash)
    errors.push("determination-record-hash-mismatch");
  const checker = normIdentity(det.checkerId);
  if (!substantive(det.checkerId, 2))
    errors.push("checker-identity-missing");
  if (checker && substantive(record.lockedBy, 2) &&
      checker === normIdentity(record.lockedBy))
    errors.push("checker-equals-locker");
  if (checker && substantive(opts.graderId, 2) &&
      checker === normIdentity(opts.graderId))
    errors.push("checker-equals-grader");
  if (det.outcome !== undefined &&
      !OUTCOMES.includes(det.outcome))
    errors.push("determination-outcome-invalid");

  /* Packet binding: the envelope outcome/checker/record must be
   * the packet's, and packetSha256 must bind the exact packet,
   * so an outcome changed after sealing cannot pass quietly. */
  const packet = isObject(det.packet) ? det.packet : null;
  if (det.packet !== undefined && !packet)
    errors.push("determination-packet-not-object");
  if (packet) {
    if (String(packet.predictionId) !== String(record.id))
      errors.push("packet-prediction-id-binding-mismatch");
    if (packet.recordHash !== record.hash)
      errors.push("packet-record-hash-binding-mismatch");
    if (checker && normIdentity(packet.checkedBy) !== checker)
      errors.push("checker-binding-mismatch-packet");
    const captureChecker = isObject(packet.sourceCapture)
      ? normIdentity(packet.sourceCapture.checkerId) : "";
    if (checker && captureChecker !== checker)
      errors.push("checker-binding-mismatch-capture");
    if (det.outcome !== undefined &&
        packet.outcome !== det.outcome)
      errors.push("outcome-binding-mismatch-packet");
  }
  if (det.packetSha256 !== undefined) {
    if (!isHash(det.packetSha256))
      errors.push("packet-sha256-malformed");
    else if (packet &&
        computePacketHash(packet) !== det.packetSha256)
      errors.push("packet-hash-mismatch");
  }
  if (det.determinationSha256 !== undefined) {
    if (!isHash(det.determinationSha256))
      errors.push("determination-sha256-malformed");
    else if (computeDeterminationHash(det) !==
        det.determinationSha256)
      errors.push("determination-hash-mismatch");
  }

  /* Sealing order: at/after the packet resolution (hence after
   * the deadline), never future-dated past the as-of. */
  const sealedMs = isoMs(det.sealedAt);
  const resolvedMs = packet ? isoMs(packet.resolvedAt) : null;
  if (det.sealedAt !== undefined && sealedMs === null)
    errors.push("sealed-at-not-full-iso");
  if (sealedMs !== null && resolvedMs !== null &&
      sealedMs < resolvedMs)
    errors.push("sealed-before-resolution");
  if (sealedMs !== null && asOfMs !== null && sealedMs > asOfMs)
    errors.push("sealed-after-asof-future-dated");

  /* The B57 packet must itself be accepted; a seal cannot
   * rescue a refused capture. */
  const capture = cap.validateCapturePacket(record, packet, {
    asOf: opts.asOf, requireCheckerDistinctFromLocker: true,
  });
  if (!capture.accepted)
    capture.errors.forEach(e => errors.push("capture-" + e));

  /* Exactly once per checker, exactly two checkers: a prior
   * accepted determination from this checker refuses any later
   * one (including a rehashed changed outcome); a third
   * distinct checker is refused; prior refused attempts are
   * counted and retained, never blocking a correction. */
  let priorRefusedAttempts = 0;
  if (Array.isArray(opts.existingDeterminations)) {
    let priorAccepted = 0, priorSameChecker = 0;
    opts.existingDeterminations.forEach(prior => {
      if (!isObject(prior) ||
          String(prior.predictionId) !== String(record.id))
        return;
      const v = validateDetermination(record, prior,
        { asOf: opts.asOf, graderId: opts.graderId });
      if (v.accepted) {
        priorAccepted++;
        if (checker &&
            normIdentity(prior.checkerId) === checker)
          priorSameChecker++;
      } else priorRefusedAttempts++;
    });
    if (priorSameChecker > 0)
      errors.push("duplicate-checker-determination-refused");
    else if (priorAccepted >= 2)
      errors.push("third-determination-refused");
  }

  if (errors.length)
    return refusedDetermination(record, det, errors);
  return {
    accepted: true, refused: false, accounted: true,
    countsTowardGateN: outcomeKind(det.outcome) === "binary",
    outcomeKind: outcomeKind(det.outcome),
    idHash: hash12(record.id), checkerHash: hash12(checker),
    determinationHash12: det.determinationSha256.slice(0, 12),
    packetHash12: det.packetSha256.slice(0, 12),
    passageSha256: capture.passageSha256,
    priorRefusedAttempts, errors: [],
    warnings: priorRefusedAttempts
      ? ["prior-refused-attempts-retained"] : [],
  };
}

function refusedAdjudication(record, adj, errors) {
  return {
    accepted: false, refused: true, accounted: false,
    adjudicationProven: false, countsTowardGateN: false,
    decisionKind: null, unresolved: false,
    idHash: record && record.id != null ? hash12(record.id)
      : adj && adj.predictionId != null
        ? hash12(adj.predictionId) : null,
    adjudicatorHash: adj && substantive(adj.adjudicatorId, 2)
      ? hash12(normIdentity(adj.adjudicatorId)) : null,
    adjudicationHash12: adj && isHash(adj.adjudicationSha256)
      ? adj.adjudicationSha256.slice(0, 12) : null,
    priorRefusedAttempts: 0, errors, warnings: [],
  };
}

/* Validate one blind adjudication against the two sealed
 * determinations. opts: {asOf, graderId (required),
 * existingAdjudications?}. Accepted abstention is final and
 * unresolved; the decision may differ from both checkers. */
function validateAdjudication(record, determinations, adj,
    opts) {
  opts = opts || {};
  const errors = [];
  const asOfMs = isoMs(opts.asOf);
  if (asOfMs === null) errors.push("asof-not-full-iso");
  if (!substantive(opts.graderId, 2))
    errors.push("grader-identity-missing-unprovable");
  if (!checkRecordShape(record, errors))
    return refusedAdjudication(record, adj, errors);
  if (!isObject(adj)) {
    errors.push("adjudication-missing");
    return refusedAdjudication(record, adj, errors);
  }
  checkAllowlist(adj, ADJUDICATION_FIELDS, "adjudication",
    errors);
  if (adj.schema !== undefined &&
      adj.schema !== ADJUDICATION_SCHEMA)
    errors.push("adjudication-schema-mismatch");
  if (adj.predictionId !== undefined &&
      String(adj.predictionId) !== String(record.id))
    errors.push("adjudication-prediction-id-mismatch");
  if (adj.recordHash !== undefined &&
      adj.recordHash !== record.hash)
    errors.push("adjudication-record-hash-mismatch");

  /* Both determinations must be present, validly sealed, from
   * distinct checkers, and in disagreement. */
  const dets = Array.isArray(determinations)
    ? determinations : [];
  if (!Array.isArray(determinations))
    errors.push("determinations-not-array");
  if (dets.length < 2)
    errors.push("adjudication-before-both-checks-sealed");
  if (dets.length > 2)
    errors.push("too-many-determinations");
  const detResults = dets.slice(0, 2).map(d =>
    validateDetermination(record, d,
      { asOf: opts.asOf, graderId: opts.graderId }));
  detResults.forEach(v => {
    if (!v.accepted)
      v.errors.forEach(e =>
        errors.push("determination-" + e));
  });
  const checkers = dets.slice(0, 2)
    .map(d => isObject(d) ? normIdentity(d.checkerId) : "");
  if (dets.length === 2 && checkers[0] &&
      checkers[0] === checkers[1])
    errors.push("same-checker-both-determinations-refused");
  if (dets.length === 2 &&
      detResults.every(v => v.accepted) &&
      dets[0].outcome === dets[1].outcome)
    errors.push("adjudication-despite-agreement-refused");

  /* Operator-side roster: locker/grader named and bound, the
   * adjudicator distinct from both checkers, locker, grader. */
  const adjudicator = normIdentity(adj.adjudicatorId);
  if (!substantive(adj.adjudicatorId, 2))
    errors.push("adjudicator-identity-missing");
  if (adj.lockerId !== undefined) {
    if (!substantive(adj.lockerId, 2))
      errors.push("locker-identity-missing-unprovable");
    else if (normIdentity(adj.lockerId) !==
        normIdentity(record.lockedBy))
      errors.push("roster-locker-mismatch");
  }
  if (adj.graderId !== undefined) {
    if (!substantive(adj.graderId, 2))
      errors.push("grader-identity-missing-unprovable");
    else if (substantive(opts.graderId, 2) &&
        normIdentity(adj.graderId) !==
          normIdentity(opts.graderId))
      errors.push("roster-grader-mismatch");
  }
  if (adjudicator && checkers.includes(adjudicator))
    errors.push("adjudicator-equals-checker");
  if (adjudicator && substantive(record.lockedBy, 2) &&
      adjudicator === normIdentity(record.lockedBy))
    errors.push("adjudicator-equals-locker");
  if (adjudicator && substantive(opts.graderId, 2) &&
      adjudicator === normIdentity(opts.graderId))
    errors.push("adjudicator-equals-grader");

  /* Determination binding, hash-sorted so list order encodes
   * no checker order; a changed/rehashed determination cannot
   * be substituted under an adjudication bound to the old
   * seals. */
  if (adj.determinationSha256s !== undefined) {
    if (!Array.isArray(adj.determinationSha256s) ||
        adj.determinationSha256s.length !== 2 ||
        !adj.determinationSha256s.every(isHash))
      errors.push("determination-hashes-malformed");
    else {
      if (!isSorted(adj.determinationSha256s))
        errors.push("determination-hashes-not-hash-sorted");
      if (dets.length === 2 && !sameStringSet(
          adj.determinationSha256s,
          dets.map(d => d && d.determinationSha256)))
        errors.push("determination-hash-binding-mismatch");
    }
  }

  /* Blind packet: hashes only, bound to this record and to
   * both captures in hash order, declarations strict-true. */
  const blind = isObject(adj.blindPacket) ? adj.blindPacket
    : null;
  if (adj.blindPacket !== undefined && !blind)
    errors.push("blind-packet-not-object");
  if (blind) {
    checkAllowlist(blind, BLIND_PACKET_FIELDS, "blind-packet",
      errors);
    if (blind.propositionSha256 !== undefined &&
        blind.propositionSha256 !== propositionHash(record))
      errors.push("blind-proposition-hash-mismatch");
    if (blind.lockedRulesSha256 !== undefined &&
        blind.lockedRulesSha256 !== lockedRulesHash(record))
      errors.push("blind-locked-rules-hash-mismatch");
    if (blind.blindedCaptureSha256s !== undefined) {
      const caps = blind.blindedCaptureSha256s;
      if (!Array.isArray(caps) || caps.length !== 2 ||
          !caps.every(isHash))
        errors.push("blinded-capture-hashes-malformed");
      else {
        if (!isSorted(caps))
          errors.push("blinded-captures-not-hash-sorted");
        const expected = dets.slice(0, 2).map(d =>
          isObject(d) && isObject(d.packet) &&
          isObject(d.packet.sourceCapture)
            ? d.packet.sourceCapture.passageSha256 : null);
        if (dets.length === 2 &&
            expected.every(isHash) &&
            !sameStringSet(caps, expected))
          errors.push("blinded-capture-hash-mismatch");
      }
    }
    const decl = isObject(blind.declarations)
      ? blind.declarations : null;
    if (!decl) {
      if (blind.declarations !== undefined)
        errors.push("blind-declarations-not-object");
    } else {
      checkAllowlist(decl, BLIND_DECLARATION_FIELDS,
        "blind-declaration", errors);
      BLIND_DECLARATION_FIELDS.forEach(k => {
        if (decl[k] !== undefined && decl[k] !== true)
          errors.push("blind-declaration-not-true-" + k);
      });
    }
  }

  /* Decision: independent determination or final abstention,
   * citation bound by hash (abstention cites nothing). */
  const decision = adj.decision;
  if (decision !== undefined && decision !== "abstain" &&
      !OUTCOMES.includes(decision))
    errors.push("adjudication-decision-invalid");
  if (decision === "abstain") {
    if (adj.ruleCitationSha256 !== undefined &&
        adj.ruleCitationSha256 !== null)
      errors.push("abstention-must-cite-no-rule");
  } else if (OUTCOMES.includes(decision)) {
    if (adj.ruleCitationSha256 !== undefined &&
        adj.ruleCitationSha256 !==
          ruleCitationHash(record, decision))
      errors.push("rule-citation-hash-mismatch");
  }

  /* Ordering: strictly after BOTH seals, not future-dated. */
  const decidedMs = isoMs(adj.decidedAt);
  if (adj.decidedAt !== undefined && decidedMs === null)
    errors.push("decided-at-not-full-iso");
  const sealedMs = dets.slice(0, 2)
    .map(d => isObject(d) ? isoMs(d.sealedAt) : null);
  if (decidedMs !== null && sealedMs.length === 2 &&
      sealedMs.every(m => m !== null) &&
      decidedMs <= Math.max(sealedMs[0], sealedMs[1]))
    errors.push("adjudication-before-both-checks-sealed");
  if (decidedMs !== null && asOfMs !== null &&
      decidedMs > asOfMs)
    errors.push("decided-after-asof-future-dated");

  if (adj.adjudicationSha256 !== undefined) {
    if (!isHash(adj.adjudicationSha256))
      errors.push("adjudication-sha256-malformed");
    else if (computeAdjudicationHash(adj) !==
        adj.adjudicationSha256)
      errors.push("adjudication-hash-mismatch");
  }

  /* Exactly once: a prior accepted adjudication (including an
   * abstention) refuses any later one — no adjudicator
   * shopping. Prior refused attempts are counted, retained. */
  let priorRefusedAttempts = 0;
  if (Array.isArray(opts.existingAdjudications)) {
    let priorAccepted = 0;
    opts.existingAdjudications.forEach(prior => {
      if (!isObject(prior) ||
          String(prior.predictionId) !== String(record.id))
        return;
      const v = validateAdjudication(record, determinations,
        prior, { asOf: opts.asOf, graderId: opts.graderId });
      if (v.accepted) priorAccepted++;
      else priorRefusedAttempts++;
    });
    if (priorAccepted > 0)
      errors.push("duplicate-adjudication-refused");
  }

  if (errors.length)
    return refusedAdjudication(record, adj, errors);
  const kind = decision === "abstain" ? "abstain"
    : outcomeKind(decision);
  return {
    accepted: true, refused: false, accounted: true,
    adjudicationProven: false,
    countsTowardGateN: kind === "binary",
    decisionKind: kind, unresolved: kind === "abstain",
    idHash: hash12(record.id),
    adjudicatorHash: hash12(adjudicator),
    adjudicationHash12: adj.adjudicationSha256.slice(0, 12),
    determinationHash12s: sortedCopy(
      adj.determinationSha256s).map(h => h.slice(0, 12)),
    blindedCaptureHash12s: sortedCopy(
      blind.blindedCaptureSha256s).map(h => h.slice(0, 12)),
    priorRefusedAttempts, errors: [],
    warnings: priorRefusedAttempts
      ? ["prior-refused-attempts-retained"] : [],
  };
}

/* Validate a batch against the whole locked set. Selective
 * exclusion refuses completion: every due record must land in
 * exactly one partition bucket. Determinations and
 * adjudications are processed in submission order. */
function validateAdjudicationBatch(records, determinations,
    adjudications, opts) {
  opts = opts || {};
  const errors = [];
  if (!Array.isArray(records)) errors.push("records-not-array");
  if (!Array.isArray(determinations))
    errors.push("determinations-not-array");
  if (!Array.isArray(adjudications))
    errors.push("adjudications-not-array");
  records = Array.isArray(records) ? records : [];
  determinations = Array.isArray(determinations)
    ? determinations : [];
  adjudications = Array.isArray(adjudications)
    ? adjudications : [];
  const asOfMs = isoMs(opts.asOf);
  if (asOfMs === null) errors.push("asof-not-full-iso");
  if (!substantive(opts.graderId, 2))
    errors.push("grader-identity-missing-unprovable");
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
  const isDue = r => asOfMs !== null && r &&
    !isNaN(Date.parse(r.deadline)) &&
    Date.parse(r.deadline) <= asOfMs;

  const detResults = [], seenDets = [], acceptedDetsById = {};
  let orphanDeterminations = 0;
  determinations.forEach(det => {
    const id = det && det.predictionId != null
      ? String(det.predictionId) : null;
    const record = id ? byId[id] : null;
    if (!record) {
      orphanDeterminations++;
      detResults.push(refusedDetermination(null, det,
        ["unknown-id-orphan-refused"]));
      return;
    }
    if (!verification.ok || duplicateRecordIds) {
      detResults.push(refusedDetermination(record, det,
        ["ledger-unverified"]));
      seenDets.push(det);
      return;
    }
    if (!isDue(record)) {
      detResults.push(refusedDetermination(record, det,
        ["record-not-due-at-asof"]));
      seenDets.push(det);
      return;
    }
    const v = validateDetermination(record, det, {
      asOf: opts.asOf, graderId: opts.graderId,
      existingDeterminations: seenDets.filter(s => s &&
        String(s.predictionId) === id),
    });
    seenDets.push(det);
    detResults.push(v);
    if (v.accepted) {
      if (!acceptedDetsById[id]) acceptedDetsById[id] = [];
      acceptedDetsById[id].push(det);
    }
  });

  const adjResults = [], seenAdjs = [], acceptedAdjById = {};
  let orphanAdjudications = 0;
  adjudications.forEach(adj => {
    const id = adj && adj.predictionId != null
      ? String(adj.predictionId) : null;
    const record = id ? byId[id] : null;
    if (!record) {
      orphanAdjudications++;
      adjResults.push(refusedAdjudication(null, adj,
        ["unknown-id-orphan-refused"]));
      return;
    }
    if (!verification.ok || duplicateRecordIds) {
      adjResults.push(refusedAdjudication(record, adj,
        ["ledger-unverified"]));
      seenAdjs.push(adj);
      return;
    }
    if (!isDue(record)) {
      adjResults.push(refusedAdjudication(record, adj,
        ["record-not-due-at-asof"]));
      seenAdjs.push(adj);
      return;
    }
    const v = validateAdjudication(record,
      acceptedDetsById[id] || [], adj, {
        asOf: opts.asOf, graderId: opts.graderId,
        existingAdjudications: seenAdjs.filter(s => s &&
          String(s.predictionId) === id),
      });
    seenAdjs.push(adj);
    adjResults.push(v);
    if (v.accepted) acceptedAdjById[id] = adj;
  });

  /* One disjoint bucket per due record. */
  const dueRecords = records.filter(isDue);
  const results = [];
  let agreedBinary = 0, agreedVoidTie = 0,
    adjudicatedBinary = 0, adjudicatedVoidTie = 0,
    abstained = 0, withoutValidAdjudication = 0, missingDue = 0;
  dueRecords.forEach(record => {
    const id = String(record.id);
    const dets = acceptedDetsById[id] || [];
    const adj = acceptedAdjById[id] || null;
    let category, kind = null, counts = false;
    if (dets.length !== 2) {
      category = "missing-due"; missingDue++;
    } else if (dets[0].outcome === dets[1].outcome) {
      kind = outcomeKind(dets[0].outcome);
      if (kind === "binary") {
        category = "agreed-binary"; agreedBinary++;
        counts = true;
      } else {
        category = "agreed-" + kind; agreedVoidTie++;
      }
    } else if (!adj) {
      category = "unresolved-no-valid-adjudication";
      withoutValidAdjudication++;
    } else if (adj.decision === "abstain") {
      category = "unresolved-abstained"; abstained++;
    } else {
      kind = outcomeKind(adj.decision);
      if (kind === "binary") {
        category = "adjudicated-binary";
        adjudicatedBinary++; counts = true;
      } else {
        category = "adjudicated-" + kind;
        adjudicatedVoidTie++;
      }
    }
    results.push({
      idHash: hash12(record.id), category,
      outcomeKind: kind, countsTowardGateN: counts,
      checkerHashes: dets.map(d =>
        hash12(normIdentity(d.checkerId))),
      determinationHash12s: dets.map(d =>
        d.determinationSha256.slice(0, 12)),
      adjudicatorHash: adj
        ? hash12(normIdentity(adj.adjudicatorId)) : null,
      adjudicationHash12: adj
        ? adj.adjudicationSha256.slice(0, 12) : null,
    });
  });
  const agreed = agreedBinary + agreedVoidTie;
  const voidTie = agreedVoidTie + adjudicatedVoidTie;
  const unresolved = abstained + withoutValidAdjudication;
  const disagreed = adjudicatedBinary + adjudicatedVoidTie +
    unresolved;
  const dualChecked = agreed + disagreed;
  const counts = {
    locked: records.length, due: dueRecords.length,
    dualChecked, agreed, disagreed,
    agreedBinary, agreedVoidTie,
    adjudicatedBinary, adjudicatedVoidTie, voidTie,
    unresolved, abstained, withoutValidAdjudication,
    missingDue, gateN: agreedBinary + adjudicatedBinary,
    agreementRate: rate(agreed, dualChecked),
    disagreementRate: rate(disagreed, dualChecked),
    determinationsSubmitted: detResults.length,
    determinationsAccepted:
      detResults.filter(r => r.accepted).length,
    determinationsRefused:
      detResults.filter(r => r.refused).length,
    adjudicationsSubmitted: adjResults.length,
    adjudicationsAccepted:
      adjResults.filter(r => r.accepted).length,
    adjudicationsRefused:
      adjResults.filter(r => r.refused).length,
    orphanDeterminations, orphanAdjudications,
  };
  assertAdjudicationPartition(counts);
  const complete = verification.ok && !duplicateRecordIds &&
    asOfMs !== null && counts.missingDue === 0 &&
    counts.unresolved === 0;
  const gateClaimBlocked = !complete ||
    counts.orphanDeterminations > 0 ||
    counts.orphanAdjudications > 0;
  return {
    version: VERSION,
    ok: errors.length === 0 &&
      counts.determinationsRefused === 0 &&
      counts.adjudicationsRefused === 0 &&
      complete && !gateClaimBlocked,
    complete, gateClaimBlocked,
    selectiveExclusion: counts.missingDue > 0,
    ledgerVerified: verification.ok,
    adjudicationProven: false,
    counts,
    missingDueIdHashes: results
      .filter(r => r.category === "missing-due")
      .map(r => r.idHash).sort(),
    unresolvedIdHashes: results
      .filter(r => r.category.startsWith("unresolved-"))
      .map(r => r.idHash).sort(),
    results, determinationResults: detResults,
    adjudicationResults: adjResults, errors,
    interpretation: "Agreement seals the outcome; " +
      "disagreement is adjudicated blind or stays unresolved " +
      "(abstention is never guessed). Only agreed/adjudicated " +
      "binary outcomes count toward gate N; void/tie are " +
      "accounted only; missing and unresolved due records " +
      "block any gate claim. Agreement is not truth, " +
      "adjudication is not proof, and no rating is awarded.",
  };
}

/* ---- Synthetic fixture (B57 records; invented checker /
 * adjudicator / grader identities — real labellers remain
 * unsecured and nobody is contacted). Hand-verified before
 * assertion (see tests/doc):
 *   plan A/B: [1,1] [0,0] [1,0->adj 1] [void,void]
 *             [tie,1->adj tie]
 *   due 5 = 2 agreedBinary + 1 adjudicatedBinary + 2 voidTie
 *           (1 agreed void + 1 adjudicated tie) + 0 unresolved
 *           + 0 missing; gate N = 3;
 *   dualChecked 5, agreed 3, disagreed 2,
 *   agreement 3/5 = 0.6, disagreement 2/5 = 0.4;
 *   determinations 10 = 10 + 0, adjudications 2 = 2 + 0;
 *   seals 09:05 / 09:10 (5 / 10 min after the 09:00
 *   resolution), adjudication 09:30 (20 min after the second
 *   seal, 30 min before the 10:00 as-of). */
const CHECKER_A = "checker-a-synthetic";
const CHECKER_B = "checker-b-synthetic";
const ADJUDICATOR = "adjudicator-synthetic";
const GRADER = "grader-synthetic";
const LOCKER = "locker-synthetic";
const SEALED_A = "2027-02-01T09:05:00Z";
const SEALED_B = "2027-02-01T09:10:00Z";
const DECIDED_AT = "2027-02-01T09:30:00Z";
const PLAN = [
  [1, 1], [0, 0], [1, 0], ["void", "void"], ["tie", 1],
];
const DECISIONS = [null, null, 1, null, "tie"];
const AS_OF = cap.AS_OF;

function makePacket(record, spec, checkerId, outcome) {
  const packet = cap.completePacket(record, spec, {
    checkedBy: checkerId, outcome,
    sourceCapture: { checkerId, outcome },
  });
  if (outcome === "void" || outcome === "tie") {
    packet.ruleCitation = outcome === "void"
      ? record.voidRule : record.tieRule;
    packet.ruleConditionEvidence = outcome === "void"
      ? "Dataset discontinued before deadline per official notice"
      : "Dataset reports exactly the threshold value for the period";
    delete packet.resolutionRuleCitation;
  } else {
    packet.resolutionRuleCitation = record.resolutionTest;
    delete packet.ruleCitation;
    delete packet.ruleConditionEvidence;
  }
  return packet;
}
function completeDetermination(record, spec, checkerId, outcome,
    over) {
  over = over || {};
  const base = {
    schema: DETERMINATION_SCHEMA,
    predictionId: record.id, recordHash: record.hash,
    checkerId, outcome,
    packet: makePacket(record, spec, checkerId, outcome),
    sealedAt: checkerId === CHECKER_B ? SEALED_B : SEALED_A,
  };
  const merged = Object.assign(base, over);
  if (over.packetSha256 === undefined)
    merged.packetSha256 = computePacketHash(merged.packet);
  if (over.determinationSha256 === undefined)
    merged.determinationSha256 =
      computeDeterminationHash(merged);
  return merged;
}
function completeAdjudication(record, determinations, decision,
    over) {
  over = over || {};
  const base = {
    schema: ADJUDICATION_SCHEMA,
    predictionId: record.id, recordHash: record.hash,
    adjudicatorId: ADJUDICATOR, lockerId: LOCKER,
    graderId: GRADER,
    determinationSha256s: sortedCopy(determinations.map(d =>
      d.determinationSha256)),
    blindPacket: {
      propositionSha256: propositionHash(record),
      lockedRulesSha256: lockedRulesHash(record),
      blindedCaptureSha256s: sortedCopy(determinations.map(d =>
        d.packet.sourceCapture.passageSha256)),
      declarations: {
        sawPropositionAndLockedRules: true,
        sawBothSourceCaptures: true,
        blindToCheckerIdentities: true,
        blindToCheckerConclusions: true,
        blindToGradeAndComparator: true,
      },
    },
    decision,
    ruleCitationSha256: decision === "abstain" ? null
      : ruleCitationHash(record, decision),
    decidedAt: DECIDED_AT,
  };
  const baseBlind = base.blindPacket;
  const baseDecl = baseBlind.declarations;
  const merged = Object.assign(base, over);
  if (over.blindPacket) {
    merged.blindPacket = Object.assign({}, baseBlind,
      over.blindPacket);
    if (over.blindPacket.declarations)
      merged.blindPacket.declarations = Object.assign({},
        baseDecl, over.blindPacket.declarations);
  }
  if (over.adjudicationSha256 === undefined)
    merged.adjudicationSha256 =
      computeAdjudicationHash(merged);
  return merged;
}
function syntheticFixture() {
  const f = cap.syntheticFixture();
  const determinations = [];
  const adjudications = [];
  f.recs.forEach((record, i) => {
    const a = completeDetermination(record, f.specs[i],
      CHECKER_A, PLAN[i][0]);
    const b = completeDetermination(record, f.specs[i],
      CHECKER_B, PLAN[i][1]);
    determinations.push(a, b);
    if (DECISIONS[i] !== null)
      adjudications.push(completeAdjudication(record, [a, b],
        DECISIONS[i]));
  });
  return { recs: f.recs, specs: f.specs, determinations,
    adjudications };
}
function batchOpts() {
  return { asOf: AS_OF, graderId: GRADER };
}

/* ---- Scenario walk (CLI simulate) ---- */
function scenario(name, expected, fn) {
  let actual;
  try { actual = fn(); }
  catch (e) { actual = "refused: " + e.message; }
  return { name, expected, actual, pass: actual === expected };
}
function simulate() {
  const f = syntheticFixture();
  const batch = validateAdjudicationBatch(f.recs,
    f.determinations, f.adjudications, batchOpts());
  const detsFor = i => f.determinations.slice(i * 2, i * 2 + 2);
  const adjFor = i => i === 2 ? f.adjudications[0]
    : i === 4 ? f.adjudications[1] : null;
  const oneDet = (i, checker, outcome, over) =>
    validateDetermination(f.recs[i],
      completeDetermination(f.recs[i], f.specs[i], checker,
        outcome, over), batchOpts());
  const oneAdj = (i, over, decision) => {
    const decisionValue = decision === undefined
      ? DECISIONS[i] : decision;
    return validateAdjudication(f.recs[i], detsFor(i),
      completeAdjudication(f.recs[i], detsFor(i),
        decisionValue, over), batchOpts());
  };
  const code = v => v.accepted ? "accepted"
    : "refused:" + v.errors[0];
  const has = (v, c) => v.accepted ? "accepted"
    : v.errors.includes(c) ? "refused:" + c
      : "refused:" + v.errors[0];
  const batchWith = (dets, adjs) =>
    validateAdjudicationBatch(f.recs, dets, adjs, batchOpts());
  const summarize = out => {
    const c = out.counts;
    return "due" + c.due + " agreedBinary" + c.agreedBinary +
      " adjBinary" + c.adjudicatedBinary + " voidTie" +
      c.voidTie + " unresolved" + c.unresolved + " missing" +
      c.missingDue + " gate" + c.gateN + " complete " +
      out.complete;
  };
  const scenarios = [];
  scenarios.push(scenario("main-batch-complete-partition",
    "due5 agreedBinary2 adjBinary1 voidTie2 unresolved0 " +
      "missing0 gate3 complete true",
    () => summarize(batch)));
  scenarios.push(scenario("agreement-disagreement-rates",
    "dual5 agreed3 disagreed2 agreement0.6 disagreement0.4",
    () => { const c = batch.counts;
      return "dual" + c.dualChecked + " agreed" + c.agreed +
        " disagreed" + c.disagreed + " agreement" +
        c.agreementRate + " disagreement" +
        c.disagreementRate; }));
  scenarios.push(scenario("void-tie-accounted-never-gate",
    "voidTie2 agreedVoidTie1 adjVoidTie1 gate3",
    () => { const c = batch.counts;
      return "voidTie" + c.voidTie + " agreedVoidTie" +
        c.agreedVoidTie + " adjVoidTie" +
        c.adjudicatedVoidTie + " gate" + c.gateN; }));
  scenarios.push(scenario("adjudicator-abstention-unresolved",
    "due5 agreedBinary2 adjBinary0 voidTie2 unresolved1 " +
      "missing0 gate2 complete false",
    () => summarize(batchWith(f.determinations, [
      completeAdjudication(f.recs[2], detsFor(2), "abstain"),
      f.adjudications[1]]))));
  scenarios.push(scenario("disagreement-without-adjudication",
    "due5 agreedBinary2 adjBinary1 voidTie1 unresolved1 " +
      "missing0 gate3 complete false",
    () => summarize(batchWith(f.determinations,
      [f.adjudications[0]]))));
  scenarios.push(scenario("same-checker-twice-refused",
    "dets10 accepted9 refused1 dual4 agreement0.75 " +
      "disagreement0.25 missing1 gate2",
    () => { const dets = f.determinations.slice();
      dets[5] = completeDetermination(f.recs[2], f.specs[2],
        CHECKER_A, 0, { sealedAt: SEALED_B });
      const out = batchWith(dets, f.adjudications);
      const c = out.counts;
      return "dets" + c.determinationsSubmitted + " accepted" +
        c.determinationsAccepted + " refused" +
        c.determinationsRefused + " dual" + c.dualChecked +
        " agreement" + c.agreementRate + " disagreement" +
        c.disagreementRate + " missing" + c.missingDue +
        " gate" + c.gateN; }));
  scenarios.push(scenario("checker-equals-locker-refused",
    "refused:checker-equals-locker",
    () => has(oneDet(0, LOCKER, 1), "checker-equals-locker")));
  scenarios.push(scenario("checker-equals-grader-refused",
    "refused:checker-equals-grader",
    () => has(oneDet(0, GRADER, 1), "checker-equals-grader")));
  scenarios.push(scenario("adjudicator-equals-checker-a-refused",
    "refused:adjudicator-equals-checker",
    () => has(oneAdj(2, { adjudicatorId: CHECKER_A }),
      "adjudicator-equals-checker")));
  scenarios.push(scenario("adjudicator-equals-checker-b-refused",
    "refused:adjudicator-equals-checker",
    () => has(oneAdj(2,
      { adjudicatorId: " Checker-B-Synthetic " }),
      "adjudicator-equals-checker")));
  scenarios.push(scenario("adjudicator-equals-locker-refused",
    "refused:adjudicator-equals-locker",
    () => has(oneAdj(2, { adjudicatorId: LOCKER }),
      "adjudicator-equals-locker")));
  scenarios.push(scenario("adjudicator-equals-grader-refused",
    "refused:adjudicator-equals-grader",
    () => has(oneAdj(2, { adjudicatorId: GRADER }),
      "adjudicator-equals-grader")));
  scenarios.push(scenario("adjudication-before-second-seal",
    "refused:adjudication-before-both-checks-sealed",
    () => has(oneAdj(2,
      { decidedAt: "2027-02-01T09:07:00Z" }),
      "adjudication-before-both-checks-sealed")));
  scenarios.push(scenario("adjudication-with-one-determination",
    "refused:adjudication-before-both-checks-sealed",
    () => has(validateAdjudication(f.recs[2],
      [detsFor(2)[0]], adjFor(2), batchOpts()),
      "adjudication-before-both-checks-sealed")));
  scenarios.push(scenario("adjudication-despite-agreement",
    "refused:adjudication-despite-agreement-refused",
    () => has(validateAdjudication(f.recs[0], detsFor(0),
      completeAdjudication(f.recs[0], detsFor(0), 1),
      batchOpts()), "adjudication-despite-agreement-refused")));
  scenarios.push(scenario("outcome-changed-after-seal-unhashed",
    "refused:determination-hash-mismatch",
    () => { const d = JSON.parse(JSON.stringify(
        detsFor(0)[0]));
      d.outcome = 0;
      return has(validateDetermination(f.recs[0], d,
        batchOpts()), "determination-hash-mismatch"); }));
  scenarios.push(scenario("packet-outcome-changed-after-seal",
    "refused:packet-hash-mismatch",
    () => { const d = JSON.parse(JSON.stringify(
        detsFor(0)[0]));
      d.packet.outcome = 0;
      d.packet.sourceCapture.outcome = 0;
      return has(validateDetermination(f.recs[0], d,
        batchOpts()), "packet-hash-mismatch"); }));
  scenarios.push(scenario("rehashed-changed-outcome-duplicate",
    "dets11 accepted10 refused1 gate3",
    () => { const changed = completeDetermination(f.recs[0],
        f.specs[0], CHECKER_A, 0,
        { sealedAt: "2027-02-01T09:20:00Z" });
      const out = batchWith(
        f.determinations.concat([changed]),
        f.adjudications);
      const c = out.counts;
      return "dets" + c.determinationsSubmitted + " accepted" +
        c.determinationsAccepted + " refused" +
        c.determinationsRefused + " gate" + c.gateN; }));
  scenarios.push(scenario("adjudication-bound-to-old-seals",
    "refused:determination-hash-binding-mismatch",
    () => { const changedB = completeDetermination(f.recs[2],
        f.specs[2], CHECKER_B, 1);
      return has(validateAdjudication(f.recs[2],
        [detsFor(2)[0], changedB], adjFor(2), batchOpts()),
        "determination-hash-binding-mismatch"); }));
  scenarios.push(scenario("blind-proposition-hash-mismatch",
    "refused:blind-proposition-hash-mismatch",
    () => has(oneAdj(2, { blindPacket: {
      propositionSha256: "0".repeat(64) } }),
      "blind-proposition-hash-mismatch")));
  scenarios.push(scenario("blinded-capture-hash-mismatch",
    "refused:blinded-capture-hash-mismatch",
    () => { const caps = sortedCopy(detsFor(2).map(d =>
        d.packet.sourceCapture.passageSha256));
      caps[0] = "0".repeat(64);
      return has(oneAdj(2, { blindPacket: {
        blindedCaptureSha256s: sortedCopy(caps) } }),
        "blinded-capture-hash-mismatch"); }));
  scenarios.push(scenario("blind-declaration-not-true",
    "refused:blind-declaration-not-true-" +
      "blindToCheckerConclusions",
    () => has(oneAdj(2, { blindPacket: { declarations: {
      blindToCheckerConclusions: false } } }),
      "blind-declaration-not-true-" +
        "blindToCheckerConclusions")));
  scenarios.push(scenario("content-bearing-adjudication-field",
    "refused:content-bearing-field-refused-proposition",
    () => { const a = completeAdjudication(f.recs[2],
        detsFor(2), 1);
      a.proposition = "synthetic content that must not ride";
      a.adjudicationSha256 = computeAdjudicationHash(a);
      return has(validateAdjudication(f.recs[2], detsFor(2),
        a, batchOpts()),
        "content-bearing-field-refused-proposition"); }));
  scenarios.push(scenario("unblinding-checker-outcomes-field",
    "refused:content-bearing-field-refused-checkerOutcomes",
    () => { const a = completeAdjudication(f.recs[2],
        detsFor(2), 1);
      a.checkerOutcomes = [1, 0];
      a.adjudicationSha256 = computeAdjudicationHash(a);
      return has(validateAdjudication(f.recs[2], detsFor(2),
        a, batchOpts()),
        "content-bearing-field-refused-checkerOutcomes"); }));
  scenarios.push(scenario("content-bearing-determination-field",
    "refused:content-bearing-field-refused-rationale",
    () => { const d = completeDetermination(f.recs[0],
        f.specs[0], CHECKER_A, 1);
      d.rationale = "synthetic reasoning that must not ride";
      d.determinationSha256 = computeDeterminationHash(d);
      return has(validateDetermination(f.recs[0], d,
        batchOpts()),
        "content-bearing-field-refused-rationale"); }));
  scenarios.push(scenario("adjudication-decision-tampered",
    "refused:adjudication-hash-mismatch",
    () => { const a = JSON.parse(JSON.stringify(adjFor(2)));
      a.decision = 0;
      return has(validateAdjudication(f.recs[2], detsFor(2),
        a, batchOpts()), "adjudication-hash-mismatch"); }));
  scenarios.push(scenario("wrong-rule-citation-hash-refused",
    "refused:rule-citation-hash-mismatch",
    () => has(oneAdj(2,
      { ruleCitationSha256: "0".repeat(64) }),
      "rule-citation-hash-mismatch")));
  scenarios.push(scenario("decision-differs-from-both-allowed",
    "due5 agreedBinary2 adjBinary0 voidTie3 unresolved0 " +
      "missing0 gate2 complete true",
    () => summarize(batchWith(f.determinations, [
      completeAdjudication(f.recs[2], detsFor(2), "void"),
      f.adjudications[1]]))));
  scenarios.push(scenario("selective-exclusion-blocked",
    "due5 agreedBinary1 adjBinary0 voidTie0 unresolved0 " +
      "missing4 gate1 complete false",
    () => summarize(batchWith(detsFor(0), []))));
  scenarios.push(scenario("orphan-determination-refused",
    "orphanDet1 gate3 blocked true",
    () => { const orphan = completeDetermination(f.recs[0],
        f.specs[0], CHECKER_A, 1,
        { predictionId: "b59-unknown-1" });
      const out = batchWith(
        f.determinations.concat([orphan]),
        f.adjudications);
      return "orphanDet" + out.counts.orphanDeterminations +
        " gate" + out.counts.gateN + " blocked " +
        out.gateClaimBlocked; }));
  scenarios.push(scenario("orphan-adjudication-refused",
    "orphanAdj1 gate3 blocked true",
    () => { const orphan = completeAdjudication(f.recs[2],
        detsFor(2), 1, { predictionId: "b59-unknown-1" });
      const out = batchWith(f.determinations,
        f.adjudications.concat([orphan]));
      return "orphanAdj" + out.counts.orphanAdjudications +
        " gate" + out.counts.gateN + " blocked " +
        out.gateClaimBlocked; }));
  scenarios.push(scenario("duplicate-adjudication-shopping",
    "adjs3 accepted2 refused1 gate3",
    () => { const second = completeAdjudication(f.recs[2],
        detsFor(2), 0,
        { adjudicatorId: "adjudicator-2-synthetic",
          decidedAt: "2027-02-01T09:40:00Z" });
      const out = batchWith(f.determinations,
        f.adjudications.concat([second]));
      const c = out.counts;
      return "adjs" + c.adjudicationsSubmitted + " accepted" +
        c.adjudicationsAccepted + " refused" +
        c.adjudicationsRefused + " gate" + c.gateN; }));
  scenarios.push(scenario("abstention-is-final",
    "adjs3 accepted2 refused1 unresolved1 gate2",
    () => { const out = batchWith(f.determinations, [
        completeAdjudication(f.recs[2], detsFor(2),
          "abstain"),
        f.adjudications[1],
        completeAdjudication(f.recs[2], detsFor(2), 1, {
          adjudicatorId: "adjudicator-2-synthetic",
          decidedAt: "2027-02-01T09:40:00Z" })]);
      const c = out.counts;
      return "adjs" + c.adjudicationsSubmitted + " accepted" +
        c.adjudicationsAccepted + " refused" +
        c.adjudicationsRefused + " unresolved" +
        c.unresolved + " gate" + c.gateN; }));
  scenarios.push(scenario("corrected-adjudication-after-refused",
    "accepted priorRefused1",
    () => { const bad = completeAdjudication(f.recs[2],
        detsFor(2), 1, { blindPacket: { declarations: {
          blindToCheckerIdentities: false } } });
      const v = validateAdjudication(f.recs[2], detsFor(2),
        adjFor(2), Object.assign(batchOpts(),
          { existingAdjudications: [bad] }));
      return code(v) + " priorRefused" +
        v.priorRefusedAttempts; }));
  scenarios.push(scenario("rates-null-without-dual-checked",
    "dual0 agreement null disagreement null missing5",
    () => { const out = batchWith([], []);
      const c = out.counts;
      return "dual" + c.dualChecked + " agreement " +
        c.agreementRate + " disagreement " +
        c.disagreementRate + " missing" + c.missingDue; }));
  scenarios.push(scenario("sealed-before-resolution-refused",
    "refused:sealed-before-resolution",
    () => has(oneDet(0, CHECKER_A, 1,
      { sealedAt: "2027-02-01T08:45:00Z" }),
      "sealed-before-resolution")));
  scenarios.push(scenario("checker-binding-mismatch-refused",
    "refused:checker-binding-mismatch-packet",
    () => has(validateDetermination(f.recs[0],
      completeDetermination(f.recs[0], f.specs[0],
        "checker-c-synthetic", 1,
        { packet: makePacket(f.recs[0], f.specs[0],
            CHECKER_A, 1) }), batchOpts()),
      "checker-binding-mismatch-packet")));
  scenarios.push(scenario("third-checker-refused",
    "dets11 accepted10 refused1 gate3",
    () => { const third = completeDetermination(f.recs[0],
        f.specs[0], "checker-c-synthetic", 1,
        { sealedAt: "2027-02-01T09:15:00Z" });
      const out = batchWith(
        f.determinations.concat([third]), f.adjudications);
      const c = out.counts;
      return "dets" + c.determinationsSubmitted + " accepted" +
        c.determinationsAccepted + " refused" +
        c.determinationsRefused + " gate" + c.gateN; }));
  scenarios.push(scenario("partition-arithmetic-exact",
    "5=2+1+2+0+0 gate3 rates0.6+0.4=1",
    () => { const c = batch.counts;
      return c.due + "=" + c.agreedBinary + "+" +
        c.adjudicatedBinary + "+" + c.voidTie + "+" +
        c.unresolved + "+" + c.missingDue + " gate" +
        c.gateN + " rates" + c.agreementRate + "+" +
        c.disagreementRate + "=1"; }));

  const passed = scenarios.filter(x => x.pass).length;
  return {
    version: VERSION,
    kind: "apexvoidx-resolution-adjudication-dry-run",
    synthetic: true, evidenceClass: "synthetic-plumbing-only",
    verdict: passed === scenarios.length
      ? "SYNTHETIC-ONLY" : "FAIL-DISCREPANCY",
    notice: SYNTHETIC_NOTICE, realState: REAL_STATE,
    verified: false, resolvedReal: false, gatePass: false,
    ratingChange: false, adjudicationProven: false,
    mainWalk: {
      counts: batch.counts, complete: batch.complete,
      gateClaimBlocked: batch.gateClaimBlocked,
      missingDueIdHashes: batch.missingDueIdHashes,
      unresolvedIdHashes: batch.unresolvedIdHashes,
      records: batch.results,
    },
    scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: [
      "Synthetic plumbing only: no real check was executed, " +
        "nobody was contacted, real resolved N=0, labellers " +
        "remain unsecured, Gate B FAIL/BLOCKED, and the 3.8/5 " +
        "rating cannot move on synthetic results.",
      "Agreement is not truth and adjudication is not proof: " +
        "two checkers can agree wrongly, a blind adjudicator " +
        "can err, and an abstention leaves the record " +
        "unresolved — never guessed.",
      "Blindness and identity are self-asserted declarations " +
        "with intact hash binding, not proven facts: identity " +
        "strings are not authentication, the validator cannot " +
        "prove what a human saw, and timestamps are " +
        "self-asserted (impossible orderings are refused; a " +
        "clock cannot be proven).",
      "Whether dual-checking is required for real " +
        "resolutions, who the real checkers/adjudicator/grader " +
        "are, and whether an abstention may be re-routed are " +
        "owner decisions this milestone does not make; the " +
        "rehearsal standard here makes abstention final.",
      "Same-model work is IMPLEMENTED-UNVERIFIED; independent " +
        "verification has not happened. Nothing was contacted, " +
        "spent, published, pushed or deployed; real ledgers " +
        "were not read.",
    ],
  };
}

module.exports = {
  VERSION, DETERMINATION_SCHEMA, ADJUDICATION_SCHEMA,
  VERDICTS, SYNTHETIC_NOTICE, REAL_STATE,
  DETERMINATION_FIELDS, ADJUDICATION_FIELDS,
  BLIND_PACKET_FIELDS, BLIND_DECLARATION_FIELDS,
  CONTENT_BEARING_FIELDS,
  computePacketHash, computeDeterminationHash,
  computeAdjudicationHash, propositionHash, lockedRulesHash,
  ruleCitationHash, assertAdjudicationPartition,
  validateDetermination, validateAdjudication,
  validateAdjudicationBatch, syntheticFixture, makePacket,
  completeDetermination, completeAdjudication, simulate,
  hash12, AS_OF, CHECKER_A, CHECKER_B, ADJUDICATOR, GRADER,
  LOCKER, PLAN, DECISIONS,
};

/* CLI (offline; synthetic only, no write mode, reads no files):
 *   node tools/resolution-adjudication-dry-run.js simulate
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
        "resolution-adjudication-dry-run.js simulate");
      process.exit(2);
    }
  } catch (e) {
    console.error("refused: " + e.message);
    process.exit(2);
  }
}
