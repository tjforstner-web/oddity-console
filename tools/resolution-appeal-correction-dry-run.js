"use strict";
/* ApexVoidX B60: resolution appeal / correction protocol
 * validator + synthetic dry run (Gate B readiness).
 *
 * Why: B56 sequences the executed check, B57 binds the captured
 * source, B58 binds checker independence and B59 seals an
 * outcome by dual-checker agreement or blind adjudication.
 * None of them models what happens AFTER sealing when a sealed
 * outcome is credibly challenged — a capture that does not
 * support the outcome, a locked rule misapplied, a procedural
 * breach, a transcription error. Without a binding for that,
 * a "correction" could quietly rewrite the sealed outcome,
 * flip a binary result (or manufacture/erase gate N by moving
 * a record between binary and void/tie) with no trace, be
 * filed serially until one lands, or be decided by a prior
 * participant shopping for a friendlier reviewer. This tool
 * defines that appeal + independent-review packet shape and
 * proves its refusals offline on synthetic fixtures, reusing
 * the B59 determination/adjudication validators unchanged and
 * the B58 canonical-JSON hash convention.
 *
 * Model (all of it, or refused, never counted):
 *   the ORIGINAL sealed outcome is derived, never asserted:
 *     two accepted B59 determinations that agree, or that
 *     disagree under one accepted non-abstaining B59
 *     adjudication. Abstention, disagreement without a valid
 *     adjudication, and missing determinations have no final
 *     outcome to appeal — an appeal cannot re-route an
 *     abstention or substitute for a missing check.
 *   an appeal (resolution-appeal-v1) is append-only: it binds
 *     the exact determination hashes and adjudication hash
 *     (null for agreement), the derived original outcome, a
 *     recognized grounds category, the SHA-256 of the
 *     workspace-only grounds evidence (the validator never
 *     receives its content), and a requested outcome that
 *     differs from the original. The original envelopes are
 *     never edited; a correction supersedes for counting only
 *     and the original outcome/kind stays on the record.
 *   standing (rehearsal standard): only one of the two
 *     checkers may appeal. The locker, grader and adjudicator
 *     may not appeal their own record, and an outsider has no
 *     standing. Mere disagreement and new evidence alone are
 *     not recognized grounds: source-capture-error,
 *     rule-misapplication, procedural-error and
 *     transcription-error only.
 *   timing: filed strictly after the final seal (agreement:
 *     the later determination seal; adjudication: decidedAt)
 *     and no later than a required appeal window in days
 *     (fail-closed if the window is missing/invalid — its real
 *     length is an owner decision, not made here). Exactly one
 *     accepted appeal per record: a second is refused serial
 *     appeal-shopping even on different grounds. Prior refused
 *     attempts are counted, retained, and do not block a
 *     corrected filing.
 *   review (resolution-appeal-decision-v1) is by ONE reviewer
 *     distinct from both checkers, the adjudicator, the
 *     locker, the grader and the appellant, bound to the exact
 *     appeal hash and original seals, with strict-true
 *     declarations (saw locked rules/captures and the grounds
 *     evidence; blind to checker identities and to
 *     grade/comparator; no prior role). Disposition is
 *     "uphold" (original stands, no corrected outcome),
 *     "correct" (corrected outcome differs from the original;
 *     it may also differ from the requested outcome — the
 *     reviewer decides independently) or "abstain" (cites no
 *     rule). Decided strictly after filing and within the same
 *     window length after filing. Exactly one accepted
 *     decision per record, including after an abstention: no
 *     reviewer-shopping.
 *   counting is fail-closed: an appealed record with no
 *     accepted decision (pending) or an abstaining reviewer
 *     counts toward NEITHER gate N nor void/tie and blocks
 *     completion — a contested outcome is never counted clean
 *     and never guessed. Uphold restores the original bucket;
 *     correct moves the record to the corrected bucket
 *     (binary<->void/tie corrections therefore change gate N
 *     by exactly the transition, reported as gateNDelta
 *     against the pre-appeal B59 gate N). Exact disjoint
 *     partition, re-asserted before any report:
 *       due = missingDue + originalUnresolved + finalBinary
 *             + finalVoidTie + appealPending + appealAbstained
 *       finalBinary = noAppealBinary + upheldBinary
 *                     + correctedBinary
 *       finalVoidTie = noAppealVoidTie + upheldVoidTie
 *                      + correctedVoidTie
 *       gateN = finalBinary
 *     Correction rate = corrected / (upheld + corrected),
 *     null when no appeal has been decided — 0/0 never guessed.
 *
 * Honesty limits, by construction: SYNTHETIC ONLY in the dry
 * run; an upheld outcome is not thereby true and a corrected
 * outcome is not thereby proven — checkers, adjudicator,
 * appellant and reviewer can all err, and a valid packet
 * proves only internal binding since hashing. Identity strings
 * are self-asserted, not authentication; declarations are
 * self-asserted; timestamps are self-asserted (impossible
 * orderings are refused, a clock cannot be proven). verified,
 * resolvedReal, gatePass, ratingChange and correctionProven
 * are pinned false in every output. Real state unchanged:
 * resolved N=0, cohort 51/60 (counts only — no cohort claim
 * content was inspected), queue 60 pending, labellers
 * unsecured, Gate B FAIL/BLOCKED, rating 3.8/5 frozen, frozen
 * grader/scoring untouched. Real ledger/cohort/queue files are
 * not read. Nothing is resolved, corrected for real,
 * published, pushed, deployed, contacted or spent. Output
 * carries counts and hashes only: no raw ids, identities,
 * propositions, passages, URLs, grounds text or locked text
 * are ever echoed (errors are codes, not values). Inputs are
 * never mutated. Same-model work is IMPLEMENTED-UNVERIFIED,
 * not independent verification. Whether appeals exist at all
 * for real resolutions, who has standing, the window length,
 * and whether new evidence may ever qualify are OWNER
 * DECISIONS this milestone does not make. */
const crypto = require("node:crypto");
const pl = require("../site/assets/prediction-ledger.js");
const ind = require("./resolution-checker-independence-dry-run.js");
const adj = require("./resolution-adjudication-dry-run.js");

const VERSION = "resolution-appeal-correction-dry-run-v1-2026-12-28";
const APPEAL_SCHEMA = "resolution-appeal-v1";
const DECISION_SCHEMA = "resolution-appeal-decision-v1";
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B60): records, determinations, " +
  "adjudications, appeals, review decisions and numbers are " +
  "generated in-code and validated against the real B59 " +
  "sealing/adjudication validators plus append-only appeal " +
  "and independent-review binding. An upheld outcome is not " +
  "thereby true and a corrected outcome is not thereby " +
  "proven: this resolves and corrects nothing real, is not " +
  "VERIFIED, not a Gate B pass, and not a rating input " +
  "(rating 3.8/5 frozen). Whether appeals exist for real " +
  "resolutions, who has standing, and the window length are " +
  "owner decisions not made here. Real state unchanged: " +
  "resolved N=0, cohort 51/60, queue 60, labellers " +
  "unsecured, Gate B FAIL/BLOCKED.";
const VERDICTS = ["SYNTHETIC-ONLY", "FAIL-DISCREPANCY"];
const REAL_STATE = adj.REAL_STATE;
const APPEAL_FIELDS = [
  "schema", "predictionId", "recordHash", "appellantId",
  "lockerId", "graderId", "determinationSha256s",
  "adjudicationSha256", "originalOutcome", "grounds",
  "groundsEvidenceSha256", "requestedOutcome", "filedAt",
  "appealSha256",
];
const DECISION_FIELDS = [
  "schema", "predictionId", "recordHash", "reviewerId",
  "lockerId", "graderId", "appealSha256",
  "determinationSha256s", "adjudicationSha256",
  "originalOutcome", "disposition", "correctedOutcome",
  "ruleCitationSha256", "declarations", "decidedAt",
  "decisionSha256",
];
const DECLARATION_FIELDS = [
  "sawLockedRulesAndCaptures", "sawAppealGroundsEvidence",
  "blindToCheckerIdentities", "blindToGradeAndComparator",
  "noPriorRoleInRecord",
];
const GROUNDS = [
  "source-capture-error", "rule-misapplication",
  "procedural-error", "transcription-error",
];
const DISPOSITIONS = ["uphold", "correct", "abstain"];
/* Fields that would carry content if smuggled into an
 * envelope. Refused by name, even rehashed; the value is
 * never echoed. Extends the B59 list with appeal content. */
const CONTENT_BEARING_FIELDS = adj.CONTENT_BEARING_FIELDS.concat([
  "groundsText", "groundsEvidence", "appealText",
  "correctionRationale", "reviewerNotes", "evidenceText",
  "newEvidence", "sourceText", "appellantNotes",
]);
const OUTCOMES = [0, 1, "void", "tie"];
const DAY_MS = 24 * 60 * 60 * 1000;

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
/* Envelope hash: SHA-256 of canonical JSON (B58 convention)
 * of every field except the hash field itself. */
function computeEnvelopeHash(obj, hashField) {
  if (!isObject(obj)) return null;
  const rest = {};
  Object.keys(obj).forEach(k => {
    if (k !== hashField) rest[k] = obj[k];
  });
  return sha256(ind.canonicalJson(rest));
}
function computeAppealHash(appeal) {
  return computeEnvelopeHash(appeal, "appealSha256");
}
function computeDecisionHash(decision) {
  return computeEnvelopeHash(decision, "decisionSha256");
}
function groundsEvidenceHash(text) { return sha256(text); }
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
function windowMs(opts, errors) {
  const d = opts ? opts.appealWindowDays : undefined;
  if (!Number.isInteger(d) || d < 1 || d > 90) {
    errors.push("appeal-window-days-invalid-unprovable");
    return null;
  }
  return d * DAY_MS;
}
function checkRoster(env, record, opts, errors) {
  if (env.lockerId !== undefined) {
    if (!substantive(env.lockerId, 2))
      errors.push("locker-identity-missing-unprovable");
    else if (normIdentity(env.lockerId) !==
        normIdentity(record.lockedBy))
      errors.push("roster-locker-mismatch");
  }
  if (env.graderId !== undefined) {
    if (!substantive(env.graderId, 2))
      errors.push("grader-identity-missing-unprovable");
    else if (substantive(opts.graderId, 2) &&
        normIdentity(env.graderId) !==
          normIdentity(opts.graderId))
      errors.push("roster-grader-mismatch");
  }
}
function checkSealBinding(env, original, errors) {
  if (env.determinationSha256s !== undefined) {
    if (!Array.isArray(env.determinationSha256s) ||
        env.determinationSha256s.length !== 2 ||
        !env.determinationSha256s.every(isHash))
      errors.push("determination-hashes-malformed");
    else {
      if (!isSorted(env.determinationSha256s))
        errors.push("determination-hashes-not-hash-sorted");
      if (original && !sameStringSet(
          env.determinationSha256s,
          original.determinationSha256s))
        errors.push("determination-hash-binding-mismatch");
    }
  }
  if (env.adjudicationSha256 !== undefined && original) {
    if (env.adjudicationSha256 !== original.adjudicationSha256)
      errors.push("adjudication-hash-binding-mismatch");
  }
  if (env.originalOutcome !== undefined && original &&
      env.originalOutcome !== original.finalOutcome)
    errors.push("original-outcome-mismatch");
}

/* Exact disjoint partition arithmetic, re-asserted before
 * any report is emitted (B45/B56-B59 style). Throws on
 * mismatch: fail closed, a pending/abstained appeal is never
 * counted clean, void/tie never inflate gate N, and a
 * correction moves exactly one record between buckets. */
function assertAppealPartition(c) {
  if (c.due !== c.missingDue + c.originalUnresolved +
      c.finalBinary + c.finalVoidTie + c.appealPending +
      c.appealAbstained)
    throw new Error("appeal due partition does not " +
      "reconcile: " + c.due + " !== " + c.missingDue +
      " + " + c.originalUnresolved + " + " + c.finalBinary +
      " + " + c.finalVoidTie + " + " + c.appealPending +
      " + " + c.appealAbstained);
  if (c.finalBinary !== c.noAppealBinary + c.upheldBinary +
      c.correctedBinary)
    throw new Error("final binary partition does not " +
      "reconcile");
  if (c.finalVoidTie !== c.noAppealVoidTie +
      c.upheldVoidTie + c.correctedVoidTie)
    throw new Error("final void/tie partition does not " +
      "reconcile; void/tie are accounted, never gate N");
  if (c.gateN !== c.finalBinary)
    throw new Error("gate N must equal final binary; " +
      "pending/abstained appeals and void/tie must never " +
      "inflate gate N");
  if (c.gateNDelta !== c.gateN - c.originalGateN)
    throw new Error("gate N delta must equal gate N minus " +
      "pre-appeal gate N");
  if (c.appealedRecords !== c.upheld + c.corrected +
      c.appealPending + c.appealAbstained)
    throw new Error("appealed partition does not reconcile: " +
      "every accepted appeal is decided, pending or " +
      "abstained, never dropped");
  if (c.upheld !== c.upheldBinary + c.upheldVoidTie ||
      c.corrected !== c.correctedBinary + c.correctedVoidTie)
    throw new Error("upheld/corrected partition does not " +
      "reconcile");
  const t = c.correctionTransitions;
  if (c.corrected !== t.binaryToBinary + t.binaryToVoidTie +
      t.voidTieToBinary + t.voidTieToVoidTie)
    throw new Error("correction transitions do not " +
      "reconcile with corrected count");
  if (c.decidedAppeals !== c.upheld + c.corrected)
    throw new Error("decided appeals partition does not " +
      "reconcile");
  if (c.appealsSubmitted !== c.appealsAccepted +
      c.appealsRefused)
    throw new Error("appeals submitted partition does not " +
      "reconcile");
  if (c.decisionsSubmitted !== c.decisionsAccepted +
      c.decisionsRefused)
    throw new Error("decisions submitted partition does " +
      "not reconcile");
  if (c.decidedAppeals > 0 &&
      (c.correctionRate === null || c.upholdRate === null ||
       Math.abs(c.correctionRate + c.upholdRate - 1) >
         0.000001))
    throw new Error("correction + uphold rates must sum " +
      "to 1 over decided appeals");
  if (c.decidedAppeals === 0 &&
      (c.correctionRate !== null || c.upholdRate !== null))
    throw new Error("rates over zero decided appeals must " +
      "be null, never guessed");
  return true;
}
function rate(n, d) {
  return d === 0 ? null : Math.round((n / d) * 1e6) / 1e6;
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

/* Derive the sealed original outcome from the B59 envelopes,
 * validated unchanged. Returns null (with errors) when there
 * is no final outcome to appeal: missing/duplicate checkers,
 * disagreement without a valid adjudication, or an abstaining
 * adjudicator (final in B59; an appeal must not re-route it). */
function deriveOriginal(record, determinations, adjudication,
    opts) {
  const errors = [];
  const dets = Array.isArray(determinations)
    ? determinations : [];
  if (!Array.isArray(determinations))
    errors.push("determinations-not-array");
  if (dets.length < 2)
    errors.push("no-final-outcome-missing-determinations");
  if (dets.length > 2)
    errors.push("too-many-determinations");
  const detResults = dets.slice(0, 2).map(d =>
    adj.validateDetermination(record, d,
      { asOf: opts.asOf, graderId: opts.graderId }));
  detResults.forEach(v => {
    if (!v.accepted)
      v.errors.forEach(e => errors.push("determination-" + e));
  });
  const checkers = dets.slice(0, 2)
    .map(d => isObject(d) ? normIdentity(d.checkerId) : "");
  if (dets.length === 2 && checkers[0] &&
      checkers[0] === checkers[1])
    errors.push("same-checker-both-determinations-refused");
  if (errors.length) return { original: null, errors };
  const base = {
    checkers,
    determinationSha256s: sortedCopy(
      dets.map(d => d.determinationSha256)),
    adjudicator: null, adjudicationSha256: null,
  };
  if (dets[0].outcome === dets[1].outcome) {
    if (adjudication !== null && adjudication !== undefined)
      return { original: null, errors: [
        "original-adjudication-present-despite-agreement"] };
    return { errors: [], original: Object.assign(base, {
      finalOutcome: dets[0].outcome, basis: "agreed",
      finalSealedMs: Math.max(isoMs(dets[0].sealedAt),
        isoMs(dets[1].sealedAt)),
    }) };
  }
  if (!isObject(adjudication))
    return { original: null, errors: [
      "no-final-outcome-unresolved"] };
  const v = adj.validateAdjudication(record, dets,
    adjudication, { asOf: opts.asOf, graderId: opts.graderId });
  if (!v.accepted)
    return { original: null, errors: v.errors.map(e =>
      "adjudication-" + e) };
  if (adjudication.decision === "abstain")
    return { original: null, errors: [
      "no-final-outcome-abstention-final"] };
  return { errors: [], original: Object.assign(base, {
    finalOutcome: adjudication.decision, basis: "adjudicated",
    adjudicator: normIdentity(adjudication.adjudicatorId),
    adjudicationSha256: adjudication.adjudicationSha256,
    finalSealedMs: isoMs(adjudication.decidedAt),
  }) };
}

function refusedAppeal(record, appeal, errors) {
  return {
    accepted: false, refused: true, accounted: false,
    correctionProven: false, countsTowardGateN: false,
    idHash: record && record.id != null ? hash12(record.id)
      : appeal && appeal.predictionId != null
        ? hash12(appeal.predictionId) : null,
    appellantHash: appeal && substantive(appeal.appellantId, 2)
      ? hash12(normIdentity(appeal.appellantId)) : null,
    appealHash12: appeal && isHash(appeal.appealSha256)
      ? appeal.appealSha256.slice(0, 12) : null,
    priorRefusedAttempts: 0, errors, warnings: [],
  };
}

/* Validate one appeal against the sealed original. opts:
 * {asOf, graderId (required), appealWindowDays (required
 * integer 1..90), existingAppeals?}. */
function validateAppeal(record, determinations, adjudication,
    appeal, opts) {
  opts = opts || {};
  const errors = [];
  const asOfMs = isoMs(opts.asOf);
  if (asOfMs === null) errors.push("asof-not-full-iso");
  if (!substantive(opts.graderId, 2))
    errors.push("grader-identity-missing-unprovable");
  const winMs = windowMs(opts, errors);
  if (!checkRecordShape(record, errors))
    return refusedAppeal(record, appeal, errors);
  if (!isObject(appeal)) {
    errors.push("appeal-missing");
    return refusedAppeal(record, appeal, errors);
  }
  checkAllowlist(appeal, APPEAL_FIELDS, "appeal", errors);
  if (appeal.schema !== undefined &&
      appeal.schema !== APPEAL_SCHEMA)
    errors.push("appeal-schema-mismatch");
  if (appeal.predictionId !== undefined &&
      String(appeal.predictionId) !== String(record.id))
    errors.push("appeal-prediction-id-mismatch");
  if (appeal.recordHash !== undefined &&
      appeal.recordHash !== record.hash)
    errors.push("appeal-record-hash-mismatch");
  checkRoster(appeal, record, opts, errors);

  const derived = deriveOriginal(record, determinations,
    adjudication, opts);
  derived.errors.forEach(e => errors.push(e));
  const original = derived.original;
  checkSealBinding(appeal, original, errors);

  /* Standing: a checker only; locker/grader/adjudicator may
   * not appeal their own record, outsiders have no standing. */
  const appellant = normIdentity(appeal.appellantId);
  if (!substantive(appeal.appellantId, 2))
    errors.push("appellant-identity-missing");
  if (appellant && substantive(record.lockedBy, 2) &&
      appellant === normIdentity(record.lockedBy))
    errors.push("appellant-equals-locker");
  if (appellant && substantive(opts.graderId, 2) &&
      appellant === normIdentity(opts.graderId))
    errors.push("appellant-equals-grader");
  if (appellant && original && original.adjudicator &&
      appellant === original.adjudicator)
    errors.push("appellant-equals-adjudicator");
  if (appellant && original &&
      !original.checkers.includes(appellant))
    errors.push("appellant-no-standing-not-a-checker");

  if (appeal.grounds !== undefined &&
      !GROUNDS.includes(appeal.grounds))
    errors.push("appeal-grounds-not-recognized");
  if (appeal.groundsEvidenceSha256 !== undefined &&
      !isHash(appeal.groundsEvidenceSha256))
    errors.push("grounds-evidence-sha256-malformed");
  if (appeal.requestedOutcome !== undefined &&
      !OUTCOMES.includes(appeal.requestedOutcome))
    errors.push("requested-outcome-invalid");
  if (original && OUTCOMES.includes(appeal.requestedOutcome) &&
      appeal.requestedOutcome === original.finalOutcome)
    errors.push("requested-outcome-equals-original");

  /* Window: strictly after the final seal, no later than
   * finalSealed + window (inclusive), never future-dated. */
  const filedMs = isoMs(appeal.filedAt);
  if (appeal.filedAt !== undefined && filedMs === null)
    errors.push("filed-at-not-full-iso");
  if (filedMs !== null && original &&
      filedMs <= original.finalSealedMs)
    errors.push("appeal-filed-before-final-seal");
  if (filedMs !== null && original && winMs !== null &&
      filedMs > original.finalSealedMs + winMs)
    errors.push("appeal-filed-after-window-late");
  if (filedMs !== null && asOfMs !== null && filedMs > asOfMs)
    errors.push("filed-after-asof-future-dated");

  if (appeal.appealSha256 !== undefined) {
    if (!isHash(appeal.appealSha256))
      errors.push("appeal-sha256-malformed");
    else if (computeAppealHash(appeal) !== appeal.appealSha256)
      errors.push("appeal-hash-mismatch");
  }

  /* Exactly once per record: a prior accepted appeal refuses
   * any later one (serial appeal-shopping), whatever its
   * grounds. Prior refused attempts counted and retained. */
  let priorRefusedAttempts = 0;
  if (Array.isArray(opts.existingAppeals)) {
    let priorAccepted = 0;
    opts.existingAppeals.forEach(prior => {
      if (!isObject(prior) ||
          String(prior.predictionId) !== String(record.id))
        return;
      const v = validateAppeal(record, determinations,
        adjudication, prior, {
          asOf: opts.asOf, graderId: opts.graderId,
          appealWindowDays: opts.appealWindowDays });
      if (v.accepted) priorAccepted++;
      else priorRefusedAttempts++;
    });
    if (priorAccepted > 0)
      errors.push("duplicate-appeal-refused");
  }

  if (errors.length)
    return refusedAppeal(record, appeal, errors);
  return {
    accepted: true, refused: false, accounted: true,
    correctionProven: false, countsTowardGateN: false,
    pendingReview: true,
    idHash: hash12(record.id),
    appellantHash: hash12(appellant),
    appealHash12: appeal.appealSha256.slice(0, 12),
    originalOutcomeKind: outcomeKind(original.finalOutcome),
    requestedOutcomeKind: outcomeKind(appeal.requestedOutcome),
    grounds: appeal.grounds, basis: original.basis,
    priorRefusedAttempts, errors: [],
    warnings: priorRefusedAttempts
      ? ["prior-refused-attempts-retained"] : [],
  };
}

function refusedDecision(record, decision, errors) {
  return {
    accepted: false, refused: true, accounted: false,
    correctionProven: false, countsTowardGateN: false,
    disposition: null, unresolved: false,
    idHash: record && record.id != null ? hash12(record.id)
      : decision && decision.predictionId != null
        ? hash12(decision.predictionId) : null,
    reviewerHash: decision &&
        substantive(decision.reviewerId, 2)
      ? hash12(normIdentity(decision.reviewerId)) : null,
    decisionHash12: decision && isHash(decision.decisionSha256)
      ? decision.decisionSha256.slice(0, 12) : null,
    priorRefusedAttempts: 0, errors, warnings: [],
  };
}

/* Validate one independent review decision against the
 * accepted appeal and sealed original. opts as validateAppeal
 * plus existingDecisions?. The appeal itself must validate:
 * a decision cannot ride an invalid appeal. */
function validateAppealDecision(record, determinations,
    adjudication, appeal, decision, opts) {
  opts = opts || {};
  const errors = [];
  const asOfMs = isoMs(opts.asOf);
  if (asOfMs === null) errors.push("asof-not-full-iso");
  if (!substantive(opts.graderId, 2))
    errors.push("grader-identity-missing-unprovable");
  const winMs = windowMs(opts, errors);
  if (!checkRecordShape(record, errors))
    return refusedDecision(record, decision, errors);
  if (!isObject(decision)) {
    errors.push("appeal-decision-missing");
    return refusedDecision(record, decision, errors);
  }
  checkAllowlist(decision, DECISION_FIELDS, "appeal-decision",
    errors);
  if (decision.schema !== undefined &&
      decision.schema !== DECISION_SCHEMA)
    errors.push("appeal-decision-schema-mismatch");
  if (decision.predictionId !== undefined &&
      String(decision.predictionId) !== String(record.id))
    errors.push("appeal-decision-prediction-id-mismatch");
  if (decision.recordHash !== undefined &&
      decision.recordHash !== record.hash)
    errors.push("appeal-decision-record-hash-mismatch");
  checkRoster(decision, record, opts, errors);

  const derived = deriveOriginal(record, determinations,
    adjudication, opts);
  derived.errors.forEach(e => errors.push(e));
  const original = derived.original;
  checkSealBinding(decision, original, errors);

  let appealValid = false;
  if (!isObject(appeal)) {
    errors.push("decision-without-accepted-appeal");
  } else {
    const av = validateAppeal(record, determinations,
      adjudication, appeal, {
        asOf: opts.asOf, graderId: opts.graderId,
        appealWindowDays: opts.appealWindowDays });
    appealValid = av.accepted;
    if (!av.accepted)
      av.errors.forEach(e => errors.push("appeal-" + e));
    if (decision.appealSha256 !== undefined &&
        decision.appealSha256 !== appeal.appealSha256)
      errors.push("appeal-hash-binding-mismatch");
  }

  /* Reviewer independence from every prior role. */
  const reviewer = normIdentity(decision.reviewerId);
  if (!substantive(decision.reviewerId, 2))
    errors.push("reviewer-identity-missing");
  if (reviewer && original &&
      original.checkers.includes(reviewer))
    errors.push("reviewer-equals-checker");
  if (reviewer && isObject(appeal) &&
      reviewer === normIdentity(appeal.appellantId))
    errors.push("reviewer-equals-appellant");
  if (reviewer && original && original.adjudicator &&
      reviewer === original.adjudicator)
    errors.push("reviewer-equals-adjudicator");
  if (reviewer && substantive(record.lockedBy, 2) &&
      reviewer === normIdentity(record.lockedBy))
    errors.push("reviewer-equals-locker");
  if (reviewer && substantive(opts.graderId, 2) &&
      reviewer === normIdentity(opts.graderId))
    errors.push("reviewer-equals-grader");

  const decl = isObject(decision.declarations)
    ? decision.declarations : null;
  if (!decl) {
    if (decision.declarations !== undefined)
      errors.push("review-declarations-not-object");
  } else {
    checkAllowlist(decl, DECLARATION_FIELDS,
      "review-declaration", errors);
    DECLARATION_FIELDS.forEach(k => {
      if (decl[k] !== undefined && decl[k] !== true)
        errors.push("review-declaration-not-true-" + k);
    });
  }

  /* Disposition semantics, citation bound by hash: uphold
   * cites the original outcome's rule and corrects nothing;
   * correct cites the corrected outcome's rule and must
   * differ from the original (it may differ from the
   * requested outcome too); abstain cites no rule. */
  const disposition = decision.disposition;
  if (disposition !== undefined &&
      !DISPOSITIONS.includes(disposition))
    errors.push("disposition-invalid");
  if (disposition === "uphold") {
    if (decision.correctedOutcome !== undefined &&
        decision.correctedOutcome !== null)
      errors.push("uphold-must-not-correct-outcome");
    if (original && decision.ruleCitationSha256 !== undefined &&
        decision.ruleCitationSha256 !==
          adj.ruleCitationHash(record, original.finalOutcome))
      errors.push("rule-citation-hash-mismatch");
  } else if (disposition === "correct") {
    if (decision.correctedOutcome !== undefined &&
        !OUTCOMES.includes(decision.correctedOutcome))
      errors.push("corrected-outcome-invalid");
    if (original &&
        OUTCOMES.includes(decision.correctedOutcome) &&
        decision.correctedOutcome === original.finalOutcome)
      errors.push("corrected-outcome-equals-original");
    if (OUTCOMES.includes(decision.correctedOutcome) &&
        decision.ruleCitationSha256 !== undefined &&
        decision.ruleCitationSha256 !==
          adj.ruleCitationHash(record,
            decision.correctedOutcome))
      errors.push("rule-citation-hash-mismatch");
  } else if (disposition === "abstain") {
    if (decision.correctedOutcome !== undefined &&
        decision.correctedOutcome !== null)
      errors.push("abstention-must-not-correct-outcome");
    if (decision.ruleCitationSha256 !== undefined &&
        decision.ruleCitationSha256 !== null)
      errors.push("abstention-must-cite-no-rule");
  }

  /* Ordering: strictly after filing, within the same window
   * length after filing (inclusive), never future-dated. */
  const decidedMs = isoMs(decision.decidedAt);
  const filedMs = isObject(appeal) ? isoMs(appeal.filedAt)
    : null;
  if (decision.decidedAt !== undefined && decidedMs === null)
    errors.push("decided-at-not-full-iso");
  if (decidedMs !== null && filedMs !== null &&
      decidedMs <= filedMs)
    errors.push("decision-before-appeal-filed");
  if (decidedMs !== null && filedMs !== null &&
      winMs !== null && decidedMs > filedMs + winMs)
    errors.push("decision-after-window-late");
  if (decidedMs !== null && asOfMs !== null &&
      decidedMs > asOfMs)
    errors.push("decided-after-asof-future-dated");

  if (decision.decisionSha256 !== undefined) {
    if (!isHash(decision.decisionSha256))
      errors.push("decision-sha256-malformed");
    else if (computeDecisionHash(decision) !==
        decision.decisionSha256)
      errors.push("decision-hash-mismatch");
  }

  /* Exactly once, including after an abstention or uphold:
   * no reviewer-shopping. Prior refused counted, retained. */
  let priorRefusedAttempts = 0;
  if (Array.isArray(opts.existingDecisions)) {
    let priorAccepted = 0;
    opts.existingDecisions.forEach(prior => {
      if (!isObject(prior) ||
          String(prior.predictionId) !== String(record.id))
        return;
      const v = validateAppealDecision(record, determinations,
        adjudication, appeal, prior, {
          asOf: opts.asOf, graderId: opts.graderId,
          appealWindowDays: opts.appealWindowDays });
      if (v.accepted) priorAccepted++;
      else priorRefusedAttempts++;
    });
    if (priorAccepted > 0)
      errors.push("duplicate-appeal-decision-refused");
  }

  if (errors.length || !appealValid)
    return refusedDecision(record, decision, errors);
  const finalOutcome = disposition === "correct"
    ? decision.correctedOutcome
    : disposition === "uphold" ? original.finalOutcome : null;
  return {
    accepted: true, refused: false, accounted: true,
    correctionProven: false,
    countsTowardGateN: outcomeKind(finalOutcome) === "binary",
    disposition, unresolved: disposition === "abstain",
    idHash: hash12(record.id), reviewerHash: hash12(reviewer),
    decisionHash12: decision.decisionSha256.slice(0, 12),
    appealHash12: appeal.appealSha256.slice(0, 12),
    originalOutcomeKind: outcomeKind(original.finalOutcome),
    finalOutcomeKind: outcomeKind(finalOutcome),
    correctedOutcomeKind: disposition === "correct"
      ? outcomeKind(decision.correctedOutcome) : null,
    priorRefusedAttempts, errors: [],
    warnings: priorRefusedAttempts
      ? ["prior-refused-attempts-retained"] : [],
  };
}

/* Validate a batch against the whole locked set. B59
 * determinations/adjudications are accepted in submission
 * order exactly as in B59; appeals then decisions likewise.
 * Selective exclusion, original-unresolved, pending and
 * abstained records refuse completion. */
function validateAppealBatch(records, determinations,
    adjudications, appeals, decisions, opts) {
  opts = opts || {};
  const errors = [];
  [["records", records], ["determinations", determinations],
   ["adjudications", adjudications], ["appeals", appeals],
   ["decisions", decisions]].forEach(([name, v]) => {
    if (!Array.isArray(v)) errors.push(name + "-not-array");
  });
  records = Array.isArray(records) ? records : [];
  determinations = Array.isArray(determinations)
    ? determinations : [];
  adjudications = Array.isArray(adjudications)
    ? adjudications : [];
  appeals = Array.isArray(appeals) ? appeals : [];
  decisions = Array.isArray(decisions) ? decisions : [];
  const asOfMs = isoMs(opts.asOf);
  if (asOfMs === null) errors.push("asof-not-full-iso");
  if (!substantive(opts.graderId, 2))
    errors.push("grader-identity-missing-unprovable");
  windowMs(opts, errors);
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
  const ledgerBad = !verification.ok || duplicateRecordIds;
  const isDue = r => asOfMs !== null && r &&
    !isNaN(Date.parse(r.deadline)) &&
    Date.parse(r.deadline) <= asOfMs;
  const baseOpts = {
    asOf: opts.asOf, graderId: opts.graderId,
    appealWindowDays: opts.appealWindowDays,
  };

  /* Pre-appeal B59 state, for gateNDelta and cross-check. */
  const originalBatch = adj.validateAdjudicationBatch(records,
    determinations, adjudications,
    { asOf: opts.asOf, graderId: opts.graderId });

  const detResults = [], seenDets = [], acceptedDetsById = {};
  let orphanDeterminations = 0;
  determinations.forEach(det => {
    const id = det && det.predictionId != null
      ? String(det.predictionId) : null;
    const record = id ? byId[id] : null;
    if (!record) {
      orphanDeterminations++;
      detResults.push({ accepted: false, refused: true,
        errors: ["unknown-id-orphan-refused"] });
      return;
    }
    if (ledgerBad || !isDue(record)) {
      detResults.push({ accepted: false, refused: true,
        errors: [ledgerBad ? "ledger-unverified"
          : "record-not-due-at-asof"] });
      seenDets.push(det);
      return;
    }
    const v = adj.validateDetermination(record, det, {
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
  adjudications.forEach(a => {
    const id = a && a.predictionId != null
      ? String(a.predictionId) : null;
    const record = id ? byId[id] : null;
    if (!record) {
      orphanAdjudications++;
      adjResults.push({ accepted: false, refused: true,
        errors: ["unknown-id-orphan-refused"] });
      return;
    }
    if (ledgerBad || !isDue(record)) {
      adjResults.push({ accepted: false, refused: true,
        errors: [ledgerBad ? "ledger-unverified"
          : "record-not-due-at-asof"] });
      seenAdjs.push(a);
      return;
    }
    const v = adj.validateAdjudication(record,
      acceptedDetsById[id] || [], a, {
        asOf: opts.asOf, graderId: opts.graderId,
        existingAdjudications: seenAdjs.filter(s => s &&
          String(s.predictionId) === id),
      });
    seenAdjs.push(a);
    adjResults.push(v);
    if (v.accepted) acceptedAdjById[id] = a;
  });

  const appealResults = [], seenAppeals = [],
    acceptedAppealById = {};
  let orphanAppeals = 0;
  appeals.forEach(appeal => {
    const id = appeal && appeal.predictionId != null
      ? String(appeal.predictionId) : null;
    const record = id ? byId[id] : null;
    if (!record) {
      orphanAppeals++;
      appealResults.push(refusedAppeal(null, appeal,
        ["unknown-id-orphan-refused"]));
      return;
    }
    if (ledgerBad || !isDue(record)) {
      appealResults.push(refusedAppeal(record, appeal,
        [ledgerBad ? "ledger-unverified"
          : "record-not-due-at-asof"]));
      seenAppeals.push(appeal);
      return;
    }
    const v = validateAppeal(record,
      acceptedDetsById[id] || [],
      acceptedAdjById[id] || null, appeal, Object.assign({},
        baseOpts, { existingAppeals: seenAppeals.filter(s =>
          s && String(s.predictionId) === id) }));
    seenAppeals.push(appeal);
    appealResults.push(v);
    if (v.accepted) acceptedAppealById[id] = appeal;
  });

  const decisionResults = [], seenDecisions = [],
    acceptedDecisionById = {};
  let orphanDecisions = 0;
  decisions.forEach(decision => {
    const id = decision && decision.predictionId != null
      ? String(decision.predictionId) : null;
    const record = id ? byId[id] : null;
    if (!record) {
      orphanDecisions++;
      decisionResults.push(refusedDecision(null, decision,
        ["unknown-id-orphan-refused"]));
      return;
    }
    if (ledgerBad || !isDue(record)) {
      decisionResults.push(refusedDecision(record, decision,
        [ledgerBad ? "ledger-unverified"
          : "record-not-due-at-asof"]));
      seenDecisions.push(decision);
      return;
    }
    const v = validateAppealDecision(record,
      acceptedDetsById[id] || [],
      acceptedAdjById[id] || null,
      acceptedAppealById[id] || null, decision,
      Object.assign({}, baseOpts,
        { existingDecisions: seenDecisions.filter(s => s &&
            String(s.predictionId) === id) }));
    seenDecisions.push(decision);
    decisionResults.push(v);
    if (v.accepted) acceptedDecisionById[id] = decision;
  });

  /* One disjoint bucket per due record. The original outcome
   * is preserved on every result; correction supersedes for
   * counting only, pending/abstained count nowhere. */
  const dueRecords = records.filter(isDue);
  const results = [];
  let missingDue = 0, originalUnresolved = 0,
    noAppealBinary = 0, noAppealVoidTie = 0,
    upheldBinary = 0, upheldVoidTie = 0,
    correctedBinary = 0, correctedVoidTie = 0,
    appealPending = 0, appealAbstained = 0;
  const transitions = { binaryToBinary: 0,
    binaryToVoidTie: 0, voidTieToBinary: 0,
    voidTieToVoidTie: 0 };
  dueRecords.forEach(record => {
    const id = String(record.id);
    const dets = acceptedDetsById[id] || [];
    const appeal = acceptedAppealById[id] || null;
    const decision = acceptedDecisionById[id] || null;
    let category, originalKind = null, finalKind = null,
      counts = false;
    if (dets.length !== 2) {
      category = "missing-due"; missingDue++;
    } else {
      const derived = deriveOriginal(record, dets,
        acceptedAdjById[id] || null, baseOpts);
      if (!derived.original) {
        category = "original-unresolved";
        originalUnresolved++;
      } else {
        const original = derived.original;
        originalKind = outcomeKind(original.finalOutcome);
        if (!appeal) {
          finalKind = originalKind;
          if (finalKind === "binary") {
            category = "no-appeal-binary";
            noAppealBinary++; counts = true;
          } else {
            category = "no-appeal-" + finalKind;
            noAppealVoidTie++;
          }
        } else if (!decision) {
          category = "appeal-pending"; appealPending++;
        } else if (decision.disposition === "abstain") {
          category = "appeal-abstained"; appealAbstained++;
        } else if (decision.disposition === "uphold") {
          finalKind = originalKind;
          if (finalKind === "binary") {
            category = "appeal-upheld-binary";
            upheldBinary++; counts = true;
          } else {
            category = "appeal-upheld-" + finalKind;
            upheldVoidTie++;
          }
        } else {
          finalKind = outcomeKind(decision.correctedOutcome);
          const from = originalKind === "binary"
            ? "binary" : "voidTie";
          const to = finalKind === "binary"
            ? "Binary" : "VoidTie";
          transitions[from + "To" + to]++;
          if (finalKind === "binary") {
            category = "appeal-corrected-binary";
            correctedBinary++; counts = true;
          } else {
            category = "appeal-corrected-" + finalKind;
            correctedVoidTie++;
          }
        }
      }
    }
    results.push({
      idHash: hash12(record.id), category,
      originalOutcomeKind: originalKind,
      finalOutcomeKind: finalKind,
      countsTowardGateN: counts,
      disposition: decision ? decision.disposition : null,
      appellantHash: appeal
        ? hash12(normIdentity(appeal.appellantId)) : null,
      reviewerHash: decision
        ? hash12(normIdentity(decision.reviewerId)) : null,
      appealHash12: appeal
        ? appeal.appealSha256.slice(0, 12) : null,
      decisionHash12: decision
        ? decision.decisionSha256.slice(0, 12) : null,
      determinationHash12s: dets.map(d =>
        d.determinationSha256.slice(0, 12)),
      adjudicationHash12: acceptedAdjById[id]
        ? acceptedAdjById[id].adjudicationSha256.slice(0, 12)
        : null,
    });
  });
  const finalBinary = noAppealBinary + upheldBinary +
    correctedBinary;
  const finalVoidTie = noAppealVoidTie + upheldVoidTie +
    correctedVoidTie;
  const upheld = upheldBinary + upheldVoidTie;
  const corrected = correctedBinary + correctedVoidTie;
  const decidedAppeals = upheld + corrected;
  const counts = {
    locked: records.length, due: dueRecords.length,
    missingDue, originalUnresolved,
    noAppealBinary, noAppealVoidTie,
    noAppeal: noAppealBinary + noAppealVoidTie,
    upheldBinary, upheldVoidTie, upheld,
    correctedBinary, correctedVoidTie, corrected,
    correctionTransitions: transitions,
    finalBinary, finalVoidTie,
    appealPending, appealAbstained,
    appealedRecords: upheld + corrected + appealPending +
      appealAbstained,
    decidedAppeals,
    correctionRate: rate(corrected, decidedAppeals),
    upholdRate: rate(upheld, decidedAppeals),
    originalGateN: originalBatch.counts.gateN,
    gateN: finalBinary,
    gateNDelta: finalBinary - originalBatch.counts.gateN,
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
    appealsSubmitted: appealResults.length,
    appealsAccepted:
      appealResults.filter(r => r.accepted).length,
    appealsRefused:
      appealResults.filter(r => r.refused).length,
    decisionsSubmitted: decisionResults.length,
    decisionsAccepted:
      decisionResults.filter(r => r.accepted).length,
    decisionsRefused:
      decisionResults.filter(r => r.refused).length,
    orphanDeterminations, orphanAdjudications,
    orphanAppeals, orphanDecisions,
  };
  assertAppealPartition(counts);
  const complete = verification.ok && !duplicateRecordIds &&
    asOfMs !== null && counts.missingDue === 0 &&
    counts.originalUnresolved === 0 &&
    counts.appealPending === 0 && counts.appealAbstained === 0;
  const gateClaimBlocked = !complete ||
    counts.orphanDeterminations > 0 ||
    counts.orphanAdjudications > 0 ||
    counts.orphanAppeals > 0 || counts.orphanDecisions > 0;
  return {
    version: VERSION,
    ok: errors.length === 0 &&
      counts.determinationsRefused === 0 &&
      counts.adjudicationsRefused === 0 &&
      counts.appealsRefused === 0 &&
      counts.decisionsRefused === 0 &&
      complete && !gateClaimBlocked,
    complete, gateClaimBlocked,
    selectiveExclusion: counts.missingDue > 0,
    ledgerVerified: verification.ok,
    correctionProven: false,
    counts,
    pendingIdHashes: results
      .filter(r => r.category === "appeal-pending" ||
        r.category === "appeal-abstained")
      .map(r => r.idHash).sort(),
    results, appealResults, decisionResults, errors,
    interpretation: "A sealed outcome stands unless a " +
      "checker appeals on recognized grounds within the " +
      "window and an independent reviewer corrects it; the " +
      "original seal is preserved and correction supersedes " +
      "for counting only. Pending or abstained appeals count " +
      "nowhere and block any gate claim; void/tie are " +
      "accounted only. Uphold is not truth, correction is " +
      "not proof, and no rating is awarded.",
  };
}

/* ---- Synthetic fixture (B59 records/determinations/
 * adjudications; invented appellant/reviewer identities —
 * real labellers remain unsecured and nobody is contacted).
 * Hand-verified before assertion (see tests/doc):
 *   record 3 adjudicated 1 (final seal 2027-02-01T09:30Z),
 *     checker B appeals 2027-02-03T09:00Z (1d 23.5h after
 *     the seal, inside the 14-day window ending
 *     2027-02-15T09:30Z) on source-capture-error requesting
 *     0; reviewer corrects to 0 on 2027-02-05T09:00Z
 *     (2 days after filing, inside the window ending
 *     2027-02-17T09:00Z). Binary-to-binary flip: gate
 *     unchanged.
 *   record 4 agreed void (final seal 2027-02-01T09:10Z, the
 *     later determination seal), checker A appeals
 *     2027-02-03T09:00Z on rule-misapplication requesting 1;
 *     reviewer upholds void 2027-02-05T09:00Z.
 *   main partition: due 5 = 0 missing + 0 original-
 *     unresolved + 3 finalBinary (2 no-appeal + 0 upheld +
 *     1 corrected) + 2 finalVoidTie (1 no-appeal tie + 1
 *     upheld void + 0 corrected) + 0 pending + 0 abstained;
 *     gate N = 3 = pre-appeal gate N 3, delta 0;
 *     appeals 2 = 2 + 0, decisions 2 = 2 + 0;
 *     correction rate 1/2 = 0.5, uphold rate 0.5.
 *   as-of 2027-02-20T10:00Z is after both windows close. */
const REVIEWER = "appeal-reviewer-synthetic";
const APPEAL_WINDOW_DAYS = 14;
const FILED_AT = "2027-02-03T09:00:00Z";
const APPEAL_DECIDED_AT = "2027-02-05T09:00:00Z";
const AS_OF = "2027-02-20T10:00:00Z";

function derivedOutcome(determinations, adjudication) {
  if (determinations.length === 2 &&
      determinations[0].outcome === determinations[1].outcome)
    return determinations[0].outcome;
  return adjudication ? adjudication.decision : null;
}
function completeAppeal(record, determinations, adjudication,
    over) {
  over = over || {};
  const base = {
    schema: APPEAL_SCHEMA,
    predictionId: record.id, recordHash: record.hash,
    appellantId: adj.CHECKER_B,
    lockerId: adj.LOCKER, graderId: adj.GRADER,
    determinationSha256s: sortedCopy(determinations.map(d =>
      d.determinationSha256)),
    adjudicationSha256: adjudication
      ? adjudication.adjudicationSha256 : null,
    originalOutcome: derivedOutcome(determinations,
      adjudication),
    grounds: "source-capture-error",
    groundsEvidenceSha256: groundsEvidenceHash(
      "synthetic-grounds-evidence"),
    requestedOutcome: 0,
    filedAt: FILED_AT,
  };
  const merged = Object.assign(base, over);
  if (over.appealSha256 === undefined)
    merged.appealSha256 = computeAppealHash(merged);
  return merged;
}
function completeAppealDecision(record, determinations,
    adjudication, appeal, disposition, correctedOutcome,
    over) {
  over = over || {};
  const originalOutcome = derivedOutcome(determinations,
    adjudication);
  const citationOutcome = disposition === "correct"
    ? correctedOutcome
    : disposition === "uphold" ? originalOutcome : null;
  const base = {
    schema: DECISION_SCHEMA,
    predictionId: record.id, recordHash: record.hash,
    reviewerId: REVIEWER,
    lockerId: adj.LOCKER, graderId: adj.GRADER,
    appealSha256: appeal ? appeal.appealSha256 : null,
    determinationSha256s: sortedCopy(determinations.map(d =>
      d.determinationSha256)),
    adjudicationSha256: adjudication
      ? adjudication.adjudicationSha256 : null,
    originalOutcome, disposition,
    correctedOutcome: correctedOutcome === undefined
      ? null : correctedOutcome,
    ruleCitationSha256: citationOutcome === null ||
        citationOutcome === undefined
      ? null : adj.ruleCitationHash(record, citationOutcome),
    declarations: {
      sawLockedRulesAndCaptures: true,
      sawAppealGroundsEvidence: true,
      blindToCheckerIdentities: true,
      blindToGradeAndComparator: true,
      noPriorRoleInRecord: true,
    },
    decidedAt: APPEAL_DECIDED_AT,
  };
  const baseDecl = base.declarations;
  const merged = Object.assign(base, over);
  if (over.declarations)
    merged.declarations = Object.assign({}, baseDecl,
      over.declarations);
  if (over.decisionSha256 === undefined)
    merged.decisionSha256 = computeDecisionHash(merged);
  return merged;
}
function syntheticFixture() {
  const f = adj.syntheticFixture();
  const detsFor = i => f.determinations.slice(i * 2, i * 2 + 2);
  const adjFor = i => i === 2 ? f.adjudications[0]
    : i === 4 ? f.adjudications[1] : null;
  const appeal3 = completeAppeal(f.recs[2], detsFor(2),
    adjFor(2), {
      appellantId: adj.CHECKER_B,
      grounds: "source-capture-error", requestedOutcome: 0,
      groundsEvidenceSha256: groundsEvidenceHash(
        "synthetic-grounds-evidence-record-3"),
    });
  const appeal4 = completeAppeal(f.recs[3], detsFor(3),
    adjFor(3), {
      appellantId: adj.CHECKER_A,
      grounds: "rule-misapplication", requestedOutcome: 1,
      groundsEvidenceSha256: groundsEvidenceHash(
        "synthetic-grounds-evidence-record-4"),
    });
  const decision3 = completeAppealDecision(f.recs[2],
    detsFor(2), adjFor(2), appeal3, "correct", 0);
  const decision4 = completeAppealDecision(f.recs[3],
    detsFor(3), adjFor(3), appeal4, "uphold", null);
  return {
    recs: f.recs, specs: f.specs,
    determinations: f.determinations,
    adjudications: f.adjudications,
    appeals: [appeal3, appeal4],
    decisions: [decision3, decision4],
  };
}
function batchOpts() {
  return { asOf: AS_OF, graderId: adj.GRADER,
    appealWindowDays: APPEAL_WINDOW_DAYS };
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
  const batch = validateAppealBatch(f.recs, f.determinations,
    f.adjudications, f.appeals, f.decisions, batchOpts());
  const detsFor = i => f.determinations.slice(i * 2, i * 2 + 2);
  const adjFor = i => i === 2 ? f.adjudications[0]
    : i === 4 ? f.adjudications[1] : null;
  const appealFor = i => i === 2 ? f.appeals[0]
    : i === 3 ? f.appeals[1] : null;
  const oneAppeal = (i, over) => validateAppeal(f.recs[i],
    detsFor(i), adjFor(i),
    completeAppeal(f.recs[i], detsFor(i), adjFor(i),
      Object.assign({
        appellantId: appealFor(i)
          ? appealFor(i).appellantId : adj.CHECKER_B,
        grounds: appealFor(i) ? appealFor(i).grounds
          : "source-capture-error",
        requestedOutcome: appealFor(i)
          ? appealFor(i).requestedOutcome : 0,
      }, over || {})), batchOpts());
  const oneDecision = (i, disposition, corrected, over) =>
    validateAppealDecision(f.recs[i], detsFor(i), adjFor(i),
      appealFor(i),
      completeAppealDecision(f.recs[i], detsFor(i), adjFor(i),
        appealFor(i), disposition, corrected, over || {}),
      batchOpts());
  const code = v => v.accepted ? "accepted"
    : "refused:" + v.errors[0];
  const has = (v, c) => v.accepted ? "accepted"
    : v.errors.includes(c) ? "refused:" + c
      : "refused:" + v.errors[0];
  const batchWith = (dets, adjs, appeals, decisions) =>
    validateAppealBatch(f.recs, dets, adjs, appeals, decisions,
      batchOpts());
  const summarize = out => {
    const c = out.counts;
    return "due" + c.due + " finalBinary" + c.finalBinary +
      " finalVoidTie" + c.finalVoidTie + " pending" +
      c.appealPending + " abstained" + c.appealAbstained +
      " missing" + c.missingDue + " gate" + c.gateN +
      " delta" + c.gateNDelta + " complete " + out.complete;
  };
  const scenarios = [];
  scenarios.push(scenario("main-batch-complete-partition",
    "due5 finalBinary3 finalVoidTie2 pending0 abstained0 " +
      "missing0 gate3 delta0 complete true",
    () => summarize(batch)));
  scenarios.push(scenario("correction-flip-original-preserved",
    "corrected1 upheld1 binaryToBinary1 gate3 delta0 " +
      "originalKind binary finalKind binary",
    () => { const c = batch.counts;
      const r = batch.results[2];
      return "corrected" + c.corrected + " upheld" + c.upheld +
        " binaryToBinary" +
        c.correctionTransitions.binaryToBinary + " gate" +
        c.gateN + " delta" + c.gateNDelta + " originalKind " +
        r.originalOutcomeKind + " finalKind " +
        r.finalOutcomeKind; }));
  scenarios.push(scenario("uphold-preserves-void",
    "category appeal-upheld-void gate3 correctionRate0.5 " +
      "upholdRate0.5",
    () => "category " + batch.results[3].category + " gate" +
      batch.counts.gateN + " correctionRate" +
      batch.counts.correctionRate + " upholdRate" +
      batch.counts.upholdRate));
  scenarios.push(scenario("corrected-void-to-binary-gate-up",
    "due5 finalBinary4 finalVoidTie1 pending0 abstained0 " +
      "missing0 gate4 delta1 complete true",
    () => summarize(batchWith(f.determinations,
      f.adjudications, f.appeals, [f.decisions[0],
        completeAppealDecision(f.recs[3], detsFor(3),
          adjFor(3), appealFor(3), "correct", 1)]))));
  scenarios.push(scenario("corrected-binary-to-void-gate-down",
    "due5 finalBinary2 finalVoidTie3 pending0 abstained0 " +
      "missing0 gate2 delta-1 complete true",
    () => { const appeal = completeAppeal(f.recs[0],
        detsFor(0), null, { appellantId: adj.CHECKER_B,
          grounds: "transcription-error",
          requestedOutcome: "void" });
      return summarize(batchWith(f.determinations,
        f.adjudications, [appeal],
        [completeAppealDecision(f.recs[0], detsFor(0), null,
          appeal, "correct", "void")])); }));
  scenarios.push(scenario("corrected-differs-from-requested",
    "due5 finalBinary2 finalVoidTie3 pending0 abstained0 " +
      "missing0 gate2 delta-1 complete true",
    () => summarize(batchWith(f.determinations,
      f.adjudications, f.appeals, [
        completeAppealDecision(f.recs[2], detsFor(2),
          adjFor(2), appealFor(2), "correct", "void"),
        f.decisions[1]]))));
  scenarios.push(scenario("appeal-pending-blocks-gate",
    "due5 finalBinary2 finalVoidTie2 pending1 abstained0 " +
      "missing0 gate2 delta-1 complete false",
    () => summarize(batchWith(f.determinations,
      f.adjudications, f.appeals, [f.decisions[1]]))));
  scenarios.push(scenario("reviewer-abstention-blocks-gate",
    "due5 finalBinary2 finalVoidTie2 pending0 abstained1 " +
      "missing0 gate2 delta-1 complete false",
    () => summarize(batchWith(f.determinations,
      f.adjudications, f.appeals, [
        completeAppealDecision(f.recs[2], detsFor(2),
          adjFor(2), appealFor(2), "abstain", null),
        f.decisions[1]]))));
  scenarios.push(scenario("no-appeals-rates-null",
    "appealed0 decided0 correction null uphold null gate3 " +
      "complete true",
    () => { const out = batchWith(f.determinations,
        f.adjudications, [], []);
      const c = out.counts;
      return "appealed" + c.appealedRecords + " decided" +
        c.decidedAppeals + " correction " + c.correctionRate +
        " uphold " + c.upholdRate + " gate" + c.gateN +
        " complete " + out.complete; }));
  scenarios.push(scenario("late-appeal-refused",
    "refused:appeal-filed-after-window-late",
    () => has(oneAppeal(2,
      { filedAt: "2027-02-16T09:00:00Z" }),
      "appeal-filed-after-window-late")));
  scenarios.push(scenario("appeal-at-window-deadline-accepted",
    "accepted",
    () => code(oneAppeal(2,
      { filedAt: "2027-02-15T09:30:00Z" }))));
  scenarios.push(scenario("appeal-before-final-seal-refused",
    "refused:appeal-filed-before-final-seal",
    () => has(oneAppeal(2,
      { filedAt: "2027-02-01T09:30:00Z" }),
      "appeal-filed-before-final-seal")));
  scenarios.push(scenario("appellant-outsider-no-standing",
    "refused:appellant-no-standing-not-a-checker",
    () => has(oneAppeal(2,
      { appellantId: "outsider-synthetic" }),
      "appellant-no-standing-not-a-checker")));
  scenarios.push(scenario("appellant-equals-locker-refused",
    "refused:appellant-equals-locker",
    () => has(oneAppeal(2, { appellantId: adj.LOCKER }),
      "appellant-equals-locker")));
  scenarios.push(scenario("appellant-equals-grader-refused",
    "refused:appellant-equals-grader",
    () => has(oneAppeal(2, { appellantId: adj.GRADER }),
      "appellant-equals-grader")));
  scenarios.push(scenario("appellant-equals-adjudicator-refused",
    "refused:appellant-equals-adjudicator",
    () => has(oneAppeal(2, { appellantId: adj.ADJUDICATOR }),
      "appellant-equals-adjudicator")));
  scenarios.push(scenario("grounds-disagreement-only-refused",
    "refused:appeal-grounds-not-recognized",
    () => has(oneAppeal(2, { grounds: "disagreement-only" }),
      "appeal-grounds-not-recognized")));
  scenarios.push(scenario("grounds-new-evidence-refused",
    "refused:appeal-grounds-not-recognized",
    () => has(oneAppeal(2, { grounds: "new-evidence" }),
      "appeal-grounds-not-recognized")));
  scenarios.push(scenario("requested-equals-original-refused",
    "refused:requested-outcome-equals-original",
    () => has(oneAppeal(2, { requestedOutcome: 1 }),
      "requested-outcome-equals-original")));
  scenarios.push(scenario("original-outcome-mismatch-refused",
    "refused:original-outcome-mismatch",
    () => has(oneAppeal(2, { originalOutcome: 0 }),
      "original-outcome-mismatch")));
  scenarios.push(scenario("appeal-bound-to-wrong-seals",
    "refused:determination-hash-binding-mismatch",
    () => has(oneAppeal(2, { determinationSha256s:
        sortedCopy(["0".repeat(64),
          detsFor(2)[0].determinationSha256]) }),
      "determination-hash-binding-mismatch")));
  scenarios.push(scenario("appeal-bound-to-wrong-adjudication",
    "refused:adjudication-hash-binding-mismatch",
    () => has(oneAppeal(2, { adjudicationSha256: null }),
      "adjudication-hash-binding-mismatch")));
  scenarios.push(scenario("content-bearing-appeal-field",
    "refused:content-bearing-field-refused-groundsText",
    () => { const a = completeAppeal(f.recs[2], detsFor(2),
        adjFor(2), { appellantId: adj.CHECKER_B,
          requestedOutcome: 0 });
      a.groundsText = "synthetic content that must not ride";
      a.appealSha256 = computeAppealHash(a);
      return has(validateAppeal(f.recs[2], detsFor(2),
        adjFor(2), a, batchOpts()),
        "content-bearing-field-refused-groundsText"); }));
  scenarios.push(scenario("appeal-tampered-after-filing",
    "refused:appeal-hash-mismatch",
    () => { const a = JSON.parse(JSON.stringify(
        appealFor(2)));
      a.requestedOutcome = "void";
      return has(validateAppeal(f.recs[2], detsFor(2),
        adjFor(2), a, batchOpts()), "appeal-hash-mismatch"); }));
  scenarios.push(scenario("duplicate-appeal-serial-refused",
    "appeals3 accepted2 refused1 gate3",
    () => { const second = completeAppeal(f.recs[2],
        detsFor(2), adjFor(2), { appellantId: adj.CHECKER_A,
          grounds: "procedural-error",
          requestedOutcome: "void",
          filedAt: "2027-02-04T09:00:00Z" });
      const out = batchWith(f.determinations, f.adjudications,
        f.appeals.concat([second]), f.decisions);
      const c = out.counts;
      return "appeals" + c.appealsSubmitted + " accepted" +
        c.appealsAccepted + " refused" + c.appealsRefused +
        " gate" + c.gateN; }));
  scenarios.push(scenario("corrected-appeal-after-refused",
    "accepted priorRefused1",
    () => { const bad = completeAppeal(f.recs[2], detsFor(2),
        adjFor(2), { appellantId: adj.CHECKER_B,
          grounds: "disagreement-only", requestedOutcome: 0 });
      const v = validateAppeal(f.recs[2], detsFor(2),
        adjFor(2), appealFor(2), Object.assign(batchOpts(),
          { existingAppeals: [bad] }));
      return code(v) + " priorRefused" +
        v.priorRefusedAttempts; }));
  scenarios.push(scenario("reviewer-equals-appellant-refused",
    "refused:reviewer-equals-appellant",
    () => has(oneDecision(2, "correct", 0,
      { reviewerId: adj.CHECKER_B }),
      "reviewer-equals-appellant")));
  scenarios.push(scenario("reviewer-equals-adjudicator-refused",
    "refused:reviewer-equals-adjudicator",
    () => has(oneDecision(2, "correct", 0,
      { reviewerId: " Adjudicator-Synthetic " }),
      "reviewer-equals-adjudicator")));
  scenarios.push(scenario("reviewer-equals-locker-refused",
    "refused:reviewer-equals-locker",
    () => has(oneDecision(2, "correct", 0,
      { reviewerId: adj.LOCKER }), "reviewer-equals-locker")));
  scenarios.push(scenario("reviewer-equals-grader-refused",
    "refused:reviewer-equals-grader",
    () => has(oneDecision(2, "correct", 0,
      { reviewerId: adj.GRADER }), "reviewer-equals-grader")));
  scenarios.push(scenario("decision-before-appeal-filed",
    "refused:decision-before-appeal-filed",
    () => has(oneDecision(2, "correct", 0,
      { decidedAt: "2027-02-03T08:00:00Z" }),
      "decision-before-appeal-filed")));
  scenarios.push(scenario("decision-after-window-late",
    "refused:decision-after-window-late",
    () => has(oneDecision(2, "correct", 0,
      { decidedAt: "2027-02-18T09:00:00Z" }),
      "decision-after-window-late")));
  scenarios.push(scenario("decision-at-window-deadline-accepted",
    "accepted",
    () => code(oneDecision(2, "correct", 0,
      { decidedAt: "2027-02-17T09:00:00Z" }))));
  scenarios.push(scenario("decision-bound-to-wrong-appeal",
    "refused:appeal-hash-binding-mismatch",
    () => has(oneDecision(2, "correct", 0,
      { appealSha256: "0".repeat(64) }),
      "appeal-hash-binding-mismatch")));
  scenarios.push(scenario("duplicate-decision-shopping-refused",
    "decisions3 accepted2 refused1 gate3",
    () => { const second = completeAppealDecision(f.recs[2],
        detsFor(2), adjFor(2), appealFor(2), "uphold", null,
        { reviewerId: "appeal-reviewer-2-synthetic",
          decidedAt: "2027-02-06T09:00:00Z" });
      const out = batchWith(f.determinations, f.adjudications,
        f.appeals, f.decisions.concat([second]));
      const c = out.counts;
      return "decisions" + c.decisionsSubmitted + " accepted" +
        c.decisionsAccepted + " refused" + c.decisionsRefused +
        " gate" + c.gateN; }));
  scenarios.push(scenario("reviewer-abstention-is-final",
    "decisions3 accepted2 refused1 abstained1 gate2",
    () => { const out = batchWith(f.determinations,
        f.adjudications, f.appeals, [
          completeAppealDecision(f.recs[2], detsFor(2),
            adjFor(2), appealFor(2), "abstain", null),
          f.decisions[1],
          completeAppealDecision(f.recs[2], detsFor(2),
            adjFor(2), appealFor(2), "correct", 0,
            { reviewerId: "appeal-reviewer-2-synthetic",
              decidedAt: "2027-02-06T09:00:00Z" })]);
      const c = out.counts;
      return "decisions" + c.decisionsSubmitted + " accepted" +
        c.decisionsAccepted + " refused" + c.decisionsRefused +
        " abstained" + c.appealAbstained + " gate" + c.gateN; }));
  scenarios.push(scenario("uphold-must-not-correct",
    "refused:uphold-must-not-correct-outcome",
    () => has(oneDecision(3, "uphold", 0),
      "uphold-must-not-correct-outcome")));
  scenarios.push(scenario("correct-to-original-refused",
    "refused:corrected-outcome-equals-original",
    () => has(oneDecision(2, "correct", 1),
      "corrected-outcome-equals-original")));
  scenarios.push(scenario("wrong-rule-citation-refused",
    "refused:rule-citation-hash-mismatch",
    () => has(oneDecision(2, "correct", 0,
      { ruleCitationSha256: "0".repeat(64) }),
      "rule-citation-hash-mismatch")));
  scenarios.push(scenario("review-declaration-not-true",
    "refused:review-declaration-not-true-" +
      "blindToGradeAndComparator",
    () => has(oneDecision(2, "correct", 0, { declarations: {
        blindToGradeAndComparator: false } }),
      "review-declaration-not-true-" +
        "blindToGradeAndComparator")));
  scenarios.push(scenario("orphan-appeal-refused",
    "orphanAppeal1 gate3 blocked true",
    () => { const orphan = completeAppeal(f.recs[2],
        detsFor(2), adjFor(2), { appellantId: adj.CHECKER_B,
          requestedOutcome: 0,
          predictionId: "b60-unknown-1" });
      const out = batchWith(f.determinations, f.adjudications,
        f.appeals.concat([orphan]), f.decisions);
      return "orphanAppeal" + out.counts.orphanAppeals +
        " gate" + out.counts.gateN + " blocked " +
        out.gateClaimBlocked; }));
  scenarios.push(scenario("orphan-decision-refused",
    "orphanDecision1 gate3 blocked true",
    () => { const orphan = completeAppealDecision(f.recs[2],
        detsFor(2), adjFor(2), appealFor(2), "correct", 0,
        { predictionId: "b60-unknown-1" });
      const out = batchWith(f.determinations, f.adjudications,
        f.appeals, f.decisions.concat([orphan]));
      return "orphanDecision" + out.counts.orphanDecisions +
        " gate" + out.counts.gateN + " blocked " +
        out.gateClaimBlocked; }));
  scenarios.push(scenario("appeal-of-abstention-refused",
    "refused:no-final-outcome-abstention-final",
    () => { const abstain = adj.completeAdjudication(
        f.recs[2], detsFor(2), "abstain");
      const appeal = completeAppeal(f.recs[2], detsFor(2),
        abstain, { appellantId: adj.CHECKER_B,
          requestedOutcome: 0, originalOutcome: 1 });
      return has(validateAppeal(f.recs[2], detsFor(2),
        abstain, appeal, batchOpts()),
        "no-final-outcome-abstention-final"); }));
  scenarios.push(scenario("appeal-of-unresolved-refused",
    "refused:no-final-outcome-unresolved",
    () => { const appeal = completeAppeal(f.recs[2],
        detsFor(2), null, { appellantId: adj.CHECKER_B,
          requestedOutcome: 0, originalOutcome: 1 });
      return has(validateAppeal(f.recs[2], detsFor(2), null,
        appeal, batchOpts()), "no-final-outcome-unresolved"); }));
  scenarios.push(scenario("selective-exclusion-blocked",
    "due5 finalBinary1 finalVoidTie0 pending0 abstained0 " +
      "missing4 gate1 delta0 complete false",
    () => summarize(batchWith(detsFor(0), [], [], []))));
  scenarios.push(scenario("window-missing-fail-closed",
    "refused:appeal-window-days-invalid-unprovable",
    () => has(validateAppeal(f.recs[2], detsFor(2), adjFor(2),
      appealFor(2), { asOf: AS_OF, graderId: adj.GRADER }),
      "appeal-window-days-invalid-unprovable")));
  scenarios.push(scenario("partition-arithmetic-exact",
    "5=0+0+3+2+0+0 gate3 rates0.5+0.5=1",
    () => { const c = batch.counts;
      return c.due + "=" + c.missingDue + "+" +
        c.originalUnresolved + "+" + c.finalBinary + "+" +
        c.finalVoidTie + "+" + c.appealPending + "+" +
        c.appealAbstained + " gate" + c.gateN + " rates" +
        c.correctionRate + "+" + c.upholdRate + "=1"; }));

  const passed = scenarios.filter(x => x.pass).length;
  return {
    version: VERSION,
    kind: "apexvoidx-resolution-appeal-correction-dry-run",
    synthetic: true, evidenceClass: "synthetic-plumbing-only",
    verdict: passed === scenarios.length
      ? "SYNTHETIC-ONLY" : "FAIL-DISCREPANCY",
    notice: SYNTHETIC_NOTICE, realState: REAL_STATE,
    verified: false, resolvedReal: false, gatePass: false,
    ratingChange: false, correctionProven: false,
    mainWalk: {
      counts: batch.counts, complete: batch.complete,
      gateClaimBlocked: batch.gateClaimBlocked,
      pendingIdHashes: batch.pendingIdHashes,
      records: batch.results,
    },
    scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: [
      "Synthetic plumbing only: no real check was executed, " +
        "no real outcome was appealed or corrected, nobody " +
        "was contacted, real resolved N=0, labellers remain " +
        "unsecured, Gate B FAIL/BLOCKED, and the 3.8/5 " +
        "rating cannot move on synthetic results.",
      "Uphold is not truth and correction is not proof: " +
        "checkers, adjudicator, appellant and reviewer can " +
        "all err; a pending or abstained appeal leaves the " +
        "record counted nowhere — never guessed, never " +
        "counted clean.",
      "Standing, grounds, identity and declarations are " +
        "self-asserted with intact hash binding, not proven " +
        "facts: identity strings are not authentication, " +
        "the validator never receives grounds content, and " +
        "timestamps are self-asserted (impossible orderings " +
        "are refused; a clock cannot be proven).",
      "Whether appeals exist for real resolutions, who has " +
        "standing, the window length, whether new evidence " +
        "may ever qualify, and whether an abstention may be " +
        "re-routed are owner decisions this milestone does " +
        "not make; the rehearsal standard here is checker-" +
        "only standing, four grounds, one appeal, one " +
        "decision, abstention final.",
      "Same-model work is IMPLEMENTED-UNVERIFIED; " +
        "independent verification has not happened. Nothing " +
        "was contacted, spent, published, pushed or " +
        "deployed; real ledgers were not read.",
    ],
  };
}

module.exports = {
  VERSION, APPEAL_SCHEMA, DECISION_SCHEMA, VERDICTS,
  SYNTHETIC_NOTICE, REAL_STATE, APPEAL_FIELDS, DECISION_FIELDS,
  DECLARATION_FIELDS, GROUNDS, DISPOSITIONS,
  CONTENT_BEARING_FIELDS, computeAppealHash,
  computeDecisionHash, groundsEvidenceHash, deriveOriginal,
  assertAppealPartition, validateAppeal,
  validateAppealDecision, validateAppealBatch,
  syntheticFixture, completeAppeal, completeAppealDecision,
  simulate, hash12, AS_OF, REVIEWER, APPEAL_WINDOW_DAYS,
  FILED_AT, APPEAL_DECIDED_AT,
};

/* CLI (offline; synthetic only, no write mode, reads no files):
 *   node tools/resolution-appeal-correction-dry-run.js simulate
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
        "resolution-appeal-correction-dry-run.js simulate");
      process.exit(2);
    }
  } catch (e) {
    console.error("refused: " + e.message);
    process.exit(2);
  }
}
