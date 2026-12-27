"use strict";
/* ApexVoidX B27: January resolution executed-check readiness packet.
 *
 * Pure, deterministic, offline. This module NEVER resolves anything
 * itself, fetches no outcome, downloads nothing, publishes nothing,
 * and changes no scoring: it (a) emits per-due-record check
 * instructions derived only from locked ledger fields, and (b)
 * validates a completed check record for completeness before that
 * check may count toward gate N. A refused check is never counted
 * and never silently dropped: the record stays unresolved-due and
 * blocks any gate claim.
 *
 * Stricter than prediction-ledger.scoreResolved by design (it does
 * not change it): an executed check dated before the locked
 * deadline is refused outright here, even if it carries
 * earlyResolutionEvidence. The first executed checks (2027-01-05,
 * 2027-01-06, 2027-01-18 per docs/gate-b-readiness-b26.md) are
 * prepared in advance as preview instructions, but nothing is
 * resolvable before its deadline.
 *
 * Completeness is not truth: validation proves the check is bound
 * to the locked record hash, names its source and evidence, cites
 * the locked rule it applied, and is neither early nor a duplicate.
 * It cannot prove the named source actually says what the checker
 * claims; that remains a human/independent verification step.
 * Same-model work is not independent verification. Rating is never
 * computed or awarded here.
 *
 * Packet output copies locked proposition/rule text so a checker
 * can work from it: treat generated packets as workspace-only
 * operator records, never commit them. */
const pl = require("../site/assets/prediction-ledger.js");

const VERSION = "resolution-check-packet-v1-2026-12-27";
const SELECTIVE_EXCLUSION_WARNING =
  "Selective exclusion refused: every record due at the as-of date " +
  "must be checked or remain listed unresolved-due. Checking only " +
  "favourable due records, skipping an unfavourable one, or " +
  "excluding a due record outside its locked void/tie rule blocks " +
  "any gate claim until every due record is accounted for.";
const REQUIRED_CHECK_FIELDS = [
  "predictionId", "outcome", "executedCheck", "recordHash",
  "resolvedAt", "checkedBy", "checkSource", "sourceLocator",
  "sourceRetrievedAt", "outcomeEvidence",
];
const EVIDENCE_FIELDS_REQUIRED = [
  "checkSource (the locked source of truth actually consulted)",
  "sourceLocator (URL or archive locator for the exact release/page)",
  "sourceRetrievedAt (full ISO timestamp, at/after the deadline)",
  "outcomeEvidence (what the source showed, >= 20 chars)",
  "checkedBy (who executed the check)",
];
const CHECK_FIELD_ALLOWLIST = REQUIRED_CHECK_FIELDS.concat([
  "id", "resolutionType", "resolutionRuleCitation", "ruleCitation",
  "ruleConditionEvidence", "earlyResolutionEvidence", "excluded",
  "exclusionReason",
]);

function isDate(s) { return typeof s === "string" && !isNaN(Date.parse(s)); }
function parseAsOf(s) {
  if (typeof s !== "string" || !s.trim()) return null;
  s = s.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const ms = Date.parse(s + "T23:59:59.999Z");
    if (isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== s)
      return null;
    return ms;
  }
  const t = Date.parse(s);
  return isNaN(t) ? null : t;
}
function iso(ms) {
  return ms === null || ms === undefined ? null : new Date(ms).toISOString();
}
function normRule(s) {
  return String(s == null ? "" : s).trim().replace(/\s+/g, " ");
}
function substantive(v, min) {
  return typeof v === "string" && v.trim().length >= min;
}
function byDeadlineThenId(a, b) {
  const da = isDate(a.deadline) ? Date.parse(a.deadline) : Infinity;
  const db = isDate(b.deadline) ? Date.parse(b.deadline) : Infinity;
  if (da !== db) return da - db;
  return String(a.id) < String(b.id) ? -1 :
    String(a.id) > String(b.id) ? 1 : 0;
}
/* Existing checks may be an array of check records or an object
 * keyed by prediction id (the scoreResolved resolutions shape). */
function normalizeChecks(checks) {
  if (checks === undefined || checks === null) return [];
  if (Array.isArray(checks)) return checks.slice();
  if (typeof checks === "object")
    return Object.keys(checks).sort().map(k => {
      const c = checks[k];
      return c && typeof c === "object" && c.predictionId === undefined &&
        c.id === undefined ? Object.assign({ predictionId: k }, c) : c;
    });
  return null;
}
function checkId(c) {
  if (!c || typeof c !== "object") return null;
  const id = c.predictionId !== undefined ? c.predictionId : c.id;
  return id === undefined || id === null ? null : String(id);
}

function instruction(record, resolvable) {
  return {
    id: record.id,
    recordHash: record.hash,
    deadline: iso(Date.parse(record.deadline)),
    timezone: record.timezone || null,
    subject: record.subject || null,
    status: resolvable ? "due" : "preview-not-yet-due",
    resolvable,
    lockedFields: {
      proposition: record.proposition,
      resolutionTest: record.resolutionTest,
      sourceOfTruth: record.sourceOfTruth,
      tieRule: record.tieRule,
      voidRule: record.voidRule,
    },
    instruction: resolvable
      ? "Execute the check now against the locked source of truth " +
        "and record every required field; a deadline passing alone " +
        "resolves nothing."
      : "Preview only: prepare the source lookup, but do not execute " +
        "or record an outcome before the deadline; an early check " +
        "is refused.",
    outcomeOptions: [0, 1, "void", "tie"],
    requiredCheckFields: REQUIRED_CHECK_FIELDS.slice(),
    evidenceFieldsRequired: EVIDENCE_FIELDS_REQUIRED.slice(),
    ruleCitationRequired: {
      binary: "resolutionRuleCitation must reproduce the locked " +
        "resolutionTest exactly (whitespace-normalized)",
      void: "ruleCitation must reproduce the locked voidRule " +
        "exactly, plus ruleConditionEvidence stating how the " +
        "pre-registered void condition occurred",
      tie: "ruleCitation must reproduce the locked tieRule " +
        "exactly, plus ruleConditionEvidence stating how the " +
        "pre-registered tie condition occurred",
    },
    refusals: [
      "early resolution: resolvedAt or sourceRetrievedAt before " +
        "the locked deadline is refused, with or without " +
        "earlyResolutionEvidence",
      "duplicate resolution: a second check for a record that " +
        "already has an accepted check is refused, whatever " +
        "outcome it claims",
      "incomplete check: missing source, locator, retrieval time, " +
        "outcome evidence, checker, record-hash binding or rule " +
        "citation is refused and never counts toward gate N",
      "post-hoc void/tie: a void/tie the locked rule does not " +
        "authorize, or without its exact citation and condition " +
        "evidence, is refused and stays unresolved-due",
      "exclusion is not a check outcome: excluded:true is refused",
    ],
    selectiveExclusionWarning: SELECTIVE_EXCLUSION_WARNING,
  };
}

/* Validate one completed check record against its locked record.
 * opts: {asOf (required), existingChecks?}. Accepted binary checks
 * count toward gate N; accepted void/tie checks are accounted but
 * never count toward gate N. Anything refused counts toward
 * nothing and leaves the record unresolved. */
function validateCheckRecord(record, check, opts) {
  opts = opts || {};
  const errors = [], warnings = [];
  const asOfMs = parseAsOf(opts.asOf);
  if (asOfMs === null)
    errors.push("explicit asOf date is required (YYYY-MM-DD or ISO " +
      "date-time); no implicit today");
  if (!record || typeof record !== "object" || Array.isArray(record))
    errors.push("locked record must be an object");
  else {
    ["id", "hash", "deadline", "lockedAt", "resolutionTest",
      "sourceOfTruth", "tieRule", "voidRule"].forEach(k => {
      if (!substantive(record[k], 1))
        errors.push("locked record missing " + k);
    });
    if (record.status !== undefined && record.status !== "locked")
      errors.push("locked record status is not locked");
    if (substantive(record.deadline, 1) && !isDate(record.deadline))
      errors.push("locked record deadline unparseable");
  }
  if (!check || typeof check !== "object" || Array.isArray(check)) {
    errors.push("check record must be an object");
    return refused(record, check, errors, warnings);
  }
  Object.keys(check).forEach(k => {
    if (CHECK_FIELD_ALLOWLIST.indexOf(k) < 0)
      warnings.push("unknown check field ignored: " + k);
  });
  const id = checkId(check);
  if (!id) errors.push("check missing predictionId");
  else if (record && id !== String(record.id))
    errors.push("check predictionId does not match locked record id");
  if (check.executedCheck !== true)
    errors.push("executedCheck must be true: a scheduled date " +
      "without an executed check is not a resolution");
  if (record && check.recordHash !== record.hash)
    errors.push("recordHash must bind the check to the locked " +
      "record hash exactly");
  if (!substantive(check.checkedBy, 2))
    errors.push("checkedBy must name who executed the check");
  if (!substantive(check.checkSource, 8))
    errors.push("checkSource must name the resolution source " +
      "actually consulted (locked sourceOfTruth)");
  if (!substantive(check.sourceLocator, 8))
    errors.push("sourceLocator must give the URL or archive " +
      "locator of the exact release/page consulted");
  if (!substantive(check.outcomeEvidence, 20))
    errors.push("outcomeEvidence must state what the source " +
      "showed (>= 20 chars)");
  if (check.excluded)
    errors.push("excluded:true refused: exclusion is not a check " +
      "outcome; use the locked void/tie rule or leave the record " +
      "unresolved-due");

  const deadlineMs = record && isDate(record.deadline)
    ? Date.parse(record.deadline) : null;
  const resolvedMs = isDate(check.resolvedAt)
    ? Date.parse(check.resolvedAt) : null;
  if (resolvedMs === null)
    errors.push("resolvedAt must be a full ISO timestamp of the " +
      "executed check");
  else {
    if (deadlineMs !== null && resolvedMs < deadlineMs)
      errors.push("early resolution refused: resolvedAt " +
        iso(resolvedMs) + " is before the locked deadline " +
        iso(deadlineMs) + "; earlyResolutionEvidence does not " +
        "override this packet");
    if (record && isDate(record.lockedAt) &&
        resolvedMs < Date.parse(record.lockedAt))
      errors.push("resolvedAt precedes the lock time");
    if (asOfMs !== null && resolvedMs > asOfMs)
      errors.push("resolvedAt is after the as-of date " +
        "(future-dated check refused)");
  }
  const retrievedMs = isDate(check.sourceRetrievedAt)
    ? Date.parse(check.sourceRetrievedAt) : null;
  if (retrievedMs === null)
    errors.push("sourceRetrievedAt must be a full ISO timestamp");
  else {
    if (deadlineMs !== null && retrievedMs < deadlineMs)
      errors.push("early resolution refused: sourceRetrievedAt " +
        iso(retrievedMs) + " is before the locked deadline " +
        iso(deadlineMs));
    if (resolvedMs !== null && retrievedMs > resolvedMs)
      errors.push("sourceRetrievedAt is after resolvedAt: evidence " +
        "must be retrieved before the check is recorded");
  }

  let kind = null;
  if (check.outcome === "void" || check.outcome === "tie")
    kind = check.outcome;
  else if (check.outcome !== 0 && check.outcome !== 1)
    errors.push("outcome must be 0, 1, \"void\" or \"tie\"");
  if (check.resolutionType !== undefined &&
      check.resolutionType !== null) {
    if (["binary", "void", "tie"].indexOf(check.resolutionType) < 0)
      errors.push("unknown resolutionType; outcome must be 0, 1, " +
        "void or tie");
    else if (kind && check.resolutionType !== kind)
      errors.push("conflicting resolutionType and outcome");
    else if (!kind && check.resolutionType !== "binary")
      errors.push("conflicting resolutionType and binary outcome");
  }
  if (kind && record) {
    const rule = kind === "void" ? record.voidRule : record.tieRule;
    if (!pl.ruleAuthorizes(kind, rule))
      errors.push("locked " + kind + "Rule does not authorize a " +
        kind + " resolution; post-hoc " + kind + " refused");
    if (normRule(check.ruleCitation) !== normRule(rule))
      errors.push(kind + " check must cite the locked " + kind +
        "Rule exactly in ruleCitation");
    if (!substantive(check.ruleConditionEvidence, 20))
      errors.push(kind + " check must state how the " +
        "pre-registered condition occurred " +
        "(ruleConditionEvidence >= 20 chars)");
  } else if (!kind && record &&
      (check.outcome === 0 || check.outcome === 1)) {
    if (normRule(check.resolutionRuleCitation) !==
        normRule(record.resolutionTest))
      errors.push("binary check must cite the locked " +
        "resolutionTest exactly in resolutionRuleCitation");
  }

  /* Duplicate refusal: an already-accepted check for this record
   * blocks any second check. Refused prior attempts do not block a
   * corrected check, but they must stay on record and are counted. */
  const existing = normalizeChecks(opts.existingChecks);
  if (existing === null)
    errors.push("existingChecks must be an array or an object " +
      "keyed by prediction id");
  else if (record) {
    let priorRefused = 0, priorAccepted = 0;
    existing.forEach(c => {
      if (checkId(c) !== String(record.id)) return;
      const v = validateCheckRecord(record, c, { asOf: opts.asOf });
      if (v.accepted) priorAccepted++; else priorRefused++;
    });
    if (priorAccepted > 0)
      errors.push("duplicate resolution refused: this record " +
        "already has an accepted check; a second check never " +
        "replaces it");
    if (priorRefused > 0)
      warnings.push(priorRefused + " prior refused attempt(s) for " +
        "this record must be retained and disclosed alongside " +
        "any corrected check");
  }

  if (errors.length) return refused(record, check, errors, warnings);
  const resolution = {
    predictionId: String(record.id),
    outcome: check.outcome,
    executedCheck: true,
    recordHash: record.hash,
    resolvedAt: iso(resolvedMs),
    checkedBy: check.checkedBy.trim(),
    checkSource: check.checkSource.trim(),
    sourceLocator: check.sourceLocator.trim(),
    sourceRetrievedAt: iso(retrievedMs),
    outcomeEvidence: check.outcomeEvidence.trim(),
  };
  if (kind) {
    resolution.ruleCitation = normRule(check.ruleCitation);
    resolution.ruleConditionEvidence =
      check.ruleConditionEvidence.trim();
  } else {
    resolution.resolutionRuleCitation =
      normRule(check.resolutionRuleCitation);
  }
  return {
    ok: true, accepted: true, refused: false,
    id: String(record.id), outcome: check.outcome,
    outcomeKind: kind || "binary",
    accounted: true,
    countsTowardGateN: !kind,
    errors: [], warnings, resolution,
    interpretation: kind
      ? "Complete " + kind + " check accepted as accounted only: " +
        "it never counts toward gate N."
      : "Complete binary check accepted as countable toward gate " +
        "N only; completeness is not proof the source says what " +
        "the checker claims, and no rating is awarded.",
  };
}
function refused(record, check, errors, warnings) {
  return {
    ok: false, accepted: false, refused: true,
    id: checkId(check) ||
      (record && record.id != null ? String(record.id) : null),
    outcome: check && check.outcome !== undefined
      ? check.outcome : null,
    outcomeKind: null, accounted: false, countsTowardGateN: false,
    errors, warnings: warnings || [], resolution: null,
    interpretation: "Check refused and never counted; the record " +
      "stays unresolved and, if due, blocks any gate claim.",
  };
}

/* Build the readiness packet. opts: {asOf (required), dueThrough?,
 * now?, existingChecks?}. Due records get resolvable instructions;
 * records due after asOf but at/before dueThrough get preview
 * instructions marked not resolvable. A backdated asOf (earlier
 * than the latest lockedAt, existing-check resolvedAt, or caller
 * now) is refused and the packet is computed at that floor so due
 * records are never hidden (same rule as B24). */
function buildCheckPacket(records, opts) {
  opts = opts || {};
  const errors = [], warnings = [];
  if (!Array.isArray(records))
    errors.push("records must be an array of locked ledger records");
  records = Array.isArray(records) ? records : [];
  const requestedMs = parseAsOf(opts.asOf);
  if (requestedMs === null)
    errors.push("explicit asOf date is required (YYYY-MM-DD or " +
      "ISO date-time); no implicit today");
  let dueThroughMs = null;
  if (opts.dueThrough !== undefined) {
    dueThroughMs = parseAsOf(opts.dueThrough);
    if (dueThroughMs === null)
      errors.push("dueThrough must be a parseable date/date-time");
  }
  const existing = normalizeChecks(opts.existingChecks);
  if (existing === null)
    errors.push("existingChecks must be an array or an object " +
      "keyed by prediction id");

  let floorMs = null, floorReasons = [];
  function raiseFloor(ms, why) {
    if (ms === null || isNaN(ms)) return;
    if (floorMs === null || ms > floorMs) {
      floorMs = ms; floorReasons = [why];
    } else if (ms === floorMs) floorReasons.push(why);
  }
  records.forEach(r => {
    if (r && isDate(r.lockedAt))
      raiseFloor(Date.parse(r.lockedAt), "latest lockedAt");
  });
  (existing || []).forEach(c => {
    if (c && isDate(c.resolvedAt))
      raiseFloor(Date.parse(c.resolvedAt),
        "latest existing-check resolvedAt");
  });
  if (opts.now !== undefined) {
    const ms = parseAsOf(opts.now);
    if (ms === null) errors.push("now must be a parseable date/date-time");
    else raiseFloor(ms, "caller-supplied now");
  }
  let refusedBackdatedAsOf = false, effectiveMs = requestedMs;
  if (requestedMs !== null && floorMs !== null &&
      requestedMs < floorMs) {
    refusedBackdatedAsOf = true;
    effectiveMs = floorMs;
    errors.push("backdated asOf " + iso(requestedMs) + " refused: " +
      "earlier than " + floorReasons.join("/") + " " + iso(floorMs) +
      "; packet computed at the floor date so due records are " +
      "not hidden");
  }
  if (effectiveMs === null) effectiveMs = floorMs;

  const verification = pl.verifyLedger(records);
  const ledgerVerified = verification.ok;
  if (!ledgerVerified)
    errors.push("ledger failed verification; no check instruction " +
      "is resolvable: " + verification.errors.join("; "));

  const byId = {};
  records.forEach(r => { if (r && r.id != null) byId[String(r.id)] = r; });
  const alreadyChecked = [], priorRefusedAttempts = [];
  const acceptedIds = {};
  if (ledgerVerified && existing && effectiveMs !== null) {
    const ordered = existing.slice().sort((a, b) => {
      const ia = String(checkId(a)), ib = String(checkId(b));
      if (ia !== ib) return ia < ib ? -1 : 1;
      const ra = isDate(a && a.resolvedAt) ? a.resolvedAt : "";
      const rb = isDate(b && b.resolvedAt) ? b.resolvedAt : "";
      return ra < rb ? -1 : ra > rb ? 1 : 0;
    });
    const seen = [];
    ordered.forEach(c => {
      const id = checkId(c);
      const record = id ? byId[id] : null;
      if (!record) {
        priorRefusedAttempts.push({ id, errors: [
          "existing check for unknown prediction id; never counted"] });
        return;
      }
      const v = validateCheckRecord(record, c,
        { asOf: iso(effectiveMs), existingChecks: seen });
      seen.push(c);
      if (v.accepted) {
        acceptedIds[id] = true;
        alreadyChecked.push({ id, deadline: iso(Date.parse(record.deadline)),
          outcome: v.outcome, countsTowardGateN: v.countsTowardGateN });
      } else {
        priorRefusedAttempts.push({ id, errors: v.errors });
      }
    });
  }

  const resolvable = [], preview = [], dueOutsideWindow = [],
    upcoming = [];
  let due = 0;
  const sorted = records.slice().sort(byDeadlineThenId);
  sorted.forEach(r => {
    if (!r || !isDate(r.deadline) || effectiveMs === null) return;
    const deadlineMs = Date.parse(r.deadline);
    const inWindow = dueThroughMs === null || deadlineMs <= dueThroughMs;
    if (deadlineMs <= effectiveMs) {
      due++;
      if (acceptedIds[String(r.id)]) return;
      if (!ledgerVerified) return;
      if (inWindow) resolvable.push(instruction(r, true));
      else dueOutsideWindow.push(
        { id: r.id, deadline: iso(deadlineMs) });
    } else if (inWindow && dueThroughMs !== null) {
      if (ledgerVerified) preview.push(instruction(r, false));
    } else {
      upcoming.push({ id: r.id, deadline: iso(deadlineMs) });
    }
  });
  if (dueOutsideWindow.length)
    warnings.push(dueOutsideWindow.length + " due record(s) fall " +
      "after dueThrough and have no instruction in this packet; " +
      "they remain unresolved-due and block any gate claim");
  const nextUpcoming = sorted.filter(r => r && isDate(r.deadline) &&
    effectiveMs !== null && Date.parse(r.deadline) > effectiveMs &&
    !acceptedIds[String(r.id)])[0];

  return {
    version: VERSION,
    ok: errors.length === 0,
    errors, warnings,
    asOf: iso(requestedMs), effectiveAsOf: iso(effectiveMs),
    refusedBackdatedAsOf,
    dueThrough: iso(dueThroughMs),
    ledgerVerified, ledgerCount: records.length,
    counts: {
      locked: records.length, due,
      resolvable: resolvable.length, preview: preview.length,
      upcoming: upcoming.length,
      alreadyChecked: alreadyChecked.length,
      priorRefusedAttempts: priorRefusedAttempts.length,
      dueOutsideWindow: dueOutsideWindow.length,
    },
    resolvable, preview, dueOutsideWindow, upcoming, alreadyChecked,
    priorRefusedAttempts,
    nextDueDate: nextUpcoming ? iso(Date.parse(nextUpcoming.deadline))
      : null,
    selectiveExclusionWarning: SELECTIVE_EXCLUSION_WARNING,
    interpretation: "Readiness packet only: instructions resolve " +
      "nothing, preview records are not resolvable before their " +
      "deadline, and a due record without an accepted executed " +
      "check stays unresolved-due. Locked is not resolved; this " +
      "packet awards no rating.",
  };
}

/* Validate a batch of completed checks against the whole ledger.
 * Checks are processed in submission order; a duplicate after an
 * accepted check is refused. `complete` requires every record due
 * at asOf to have an accepted check (no selective exclusion). */
function validateCheckBatch(records, checks, opts) {
  opts = opts || {};
  const errors = [], warnings = [];
  if (!Array.isArray(records))
    errors.push("records must be an array of locked ledger records");
  records = Array.isArray(records) ? records : [];
  const list = normalizeChecks(checks);
  if (list === null)
    errors.push("checks must be an array or an object keyed by " +
      "prediction id");
  const asOfMs = parseAsOf(opts.asOf);
  if (asOfMs === null)
    errors.push("explicit asOf date is required (YYYY-MM-DD or " +
      "ISO date-time); no implicit today");
  const verification = pl.verifyLedger(records);
  if (!verification.ok)
    errors.push("ledger failed verification; no check counts: " +
      verification.errors.join("; "));

  const byId = {};
  records.forEach(r => { if (r && r.id != null) byId[String(r.id)] = r; });
  const results = [], seen = [], acceptedIds = {};
  let gateN = 0, voidTie = 0;
  (list || []).forEach(c => {
    const id = checkId(c);
    const record = id ? byId[id] : null;
    if (!record) {
      results.push(refused(null, c,
        ["check for unknown prediction id; never counted"], []));
      return;
    }
    if (!verification.ok) {
      results.push(refused(record, c,
        ["ledger failed verification; check never counted"], []));
      return;
    }
    const v = validateCheckRecord(record, c,
      { asOf: opts.asOf, existingChecks: seen });
    seen.push(c);
    results.push(v);
    if (v.accepted) {
      acceptedIds[id] = true;
      if (v.countsTowardGateN) gateN++; else voidTie++;
    }
  });

  const dueIds = asOfMs === null ? [] : records
    .filter(r => r && isDate(r.deadline) &&
      Date.parse(r.deadline) <= asOfMs)
    .sort(byDeadlineThenId).map(r => String(r.id));
  const missingDueIds = dueIds.filter(id => !acceptedIds[id]);
  const refusedCount = results.filter(r => r.refused).length;
  if (missingDueIds.length)
    warnings.push(SELECTIVE_EXCLUSION_WARNING + " Missing due: " +
      missingDueIds.join(", "));
  const complete = verification.ok && asOfMs !== null &&
    missingDueIds.length === 0;
  return {
    version: VERSION,
    ok: errors.length === 0 && refusedCount === 0,
    complete,
    /* A disclosed refused attempt that was corrected does not block
     * a gate claim forever; incomplete due accounting does. The
     * refusal still makes ok:false and must stay on record. */
    gateClaimBlocked: !complete,
    errors, warnings,
    asOf: iso(asOfMs),
    ledgerVerified: verification.ok,
    counts: {
      locked: records.length, submitted: results.length,
      accepted: results.filter(r => r.accepted).length,
      refused: refusedCount,
      countsTowardGateN: gateN, voidTie,
      due: dueIds.length, missingDue: missingDueIds.length,
    },
    dueIds, missingDueIds, results,
    selectiveExclusionWarning: SELECTIVE_EXCLUSION_WARNING,
    interpretation: "Only accepted binary checks count toward " +
      "gate N; accepted void/tie checks are accounted only; " +
      "refused checks count toward nothing. Completeness is not " +
      "proof of outcome truth and no rating is awarded.",
  };
}

module.exports = {
  VERSION, SELECTIVE_EXCLUSION_WARNING, REQUIRED_CHECK_FIELDS,
  EVIDENCE_FIELDS_REQUIRED, buildCheckPacket, validateCheckRecord,
  validateCheckBatch,
};

/* CLI (offline, reads only the named file, prints JSON):
 *   node tools/resolution-check-packet.js packet <input.json>
 *     input: {records, asOf, dueThrough?, now?, existingChecks?}
 *   node tools/resolution-check-packet.js validate <input.json>
 *     input: {records, checks, asOf}
 * Exit 0 only when the packet is ok / the batch is ok and complete
 * (every due record accounted for); 1 when refused or incomplete;
 * 2 on usage/parse errors. Packet output copies locked text:
 * keep it workspace-only, never commit it. */
if (require.main === module) {
  const fs = require("node:fs");
  const args = process.argv.slice(2);
  if (args.length !== 2 ||
      ["packet", "validate"].indexOf(args[0]) < 0) {
    console.error("usage: node tools/resolution-check-packet.js " +
      "packet|validate <input.json>");
    process.exit(2);
  }
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(args[1], "utf8")); }
  catch (e) {
    console.error("cannot read/parse " + args[1] + ": " + e.message);
    process.exit(2);
  }
  const out = args[0] === "packet"
    ? buildCheckPacket(parsed.records, parsed)
    : validateCheckBatch(parsed.records, parsed.checks, parsed);
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  process.exit(out.ok && (args[0] === "packet" || out.complete)
    ? 0 : 1);
}
