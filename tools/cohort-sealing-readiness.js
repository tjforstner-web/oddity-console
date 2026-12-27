"use strict";
/* ApexVoidX B29: cohort-completion + sealing readiness packet.
 *
 * Pure, deterministic, offline, COUNTS ONLY. This module never reads
 * claim content, never sees a label attached to a case, contacts
 * nobody, runs no arm, scores nothing, publishes/deploys nothing,
 * and changes no scoring. It (a) places the cohort in an explicit
 * state machine from 51/60 to stop-at-60 and beyond, (b) evaluates
 * the blind extension-check trigger from aggregate counts only,
 * (c) validates sealing order (labels sealed before any arm output
 * is seen) and role separation (intake != labeller != scorer !=
 * tuner), and (d) refuses — never silently repairs — any state that
 * breaks the stop rule, the extension cap, or the sealing order.
 *
 * The extension check can NEVER self-authorize: this tool reports
 * whether the pre-registered trigger is met and whether a valid
 * external authorization record exists. Extending intake past 60
 * requires that record (evaluator-held counts, hashed before any
 * arm output, owner authorization); a trigger alone authorizes
 * nothing, and this tool grants nothing.
 *
 * Content discipline is enforced, not requested: the input is an
 * allowlist of counts, role ids, timestamps and hash strings. Any
 * other field (claim text, proposition, per-case labels, passages,
 * grades, arm outputs) is refused, so content cannot be smuggled
 * into a counts-only packet. Aggregate label-class counts and
 * subject-category counts are the extension-check inputs; they are
 * evaluator-held and must never be reported back to intake/tuning
 * beyond the trigger verdict. Same-model work is not independent
 * verification. Rating is never computed or awarded here. */

const VERSION = "cohort-sealing-readiness-v1-2026-12-27";
const TARGET = 60;        /* intake stops here, unconditionally */
const MINIMUM = 48;       /* cohort minimum (deadline 2027-02-15) */
const MAX_N = 84;         /* hard cap even under authorized extension */
const LABEL_CLASS_FLOOR = 8;   /* trigger: any label class count < 8 */
const SUBJECT_SHARE_CAP = 0.6; /* trigger: any subject share > 60% */

const STATES = [
  "INTAKE_OPEN_BELOW_MINIMUM",
  "INTAKE_OPEN_MINIMUM_MET",
  "STOPPED_AT_60_EXTENSION_CHECK_PENDING",
  "STOPPED_AT_60_EXTENSION_TRIGGERED_AWAITING_AUTHORIZATION",
  "STOPPED_AT_60_NO_EXTENSION_SEALING",
  "EXTENSION_AUTHORIZED_INTAKE",
  "EXTENSION_COMPLETE_SEALING",
  "SEALED_READY_FOR_ARMS",
  "BLOCKED",
];
const INPUT_ALLOWLIST = [
  "included", "excluded", "queueCount",
  "roles", "extensionCheck", "extensionAuthorization",
  "sealing", "asOf",
];
const ROLE_KEYS = ["intake", "labeller1", "labeller2", "adjudicator",
  "scorer", "tuner", "evaluator", "ownerAuthorizer"];
const EXTENSION_CHECK_KEYS = ["labelClassCounts", "subjectCounts",
  "evaluatorHeld", "checkHash", "hashedAt", "armsSeenBeforeHash"];
const AUTHORIZATION_KEYS = ["authorizedBy", "authorizedAt",
  "extensionCheckHash", "maxIncluded"];
const SEALING_KEYS = ["intakeStoppedAt", "caseListFreezeHash",
  "caseListFrozenAt", "labelsSealedHash", "labelsSealedAt",
  "kappaRecordedAt", "adjudicationSealedAt", "armOutputsSeenAt"];
const CONTENT_WARNING =
  "Counts only: claim content, per-case labels, passages, grades " +
  "and arm outputs are refused as input and must never be shown " +
  "to intake or anyone tuning the system before labels are sealed.";

function isCount(v) { return Number.isInteger(v) && v >= 0; }
function isDate(s) { return typeof s === "string" && !isNaN(Date.parse(s)); }
function isHash(s) { return typeof s === "string" && /^[0-9a-f]{64}$/i.test(s); }
function isId(s) { return typeof s === "string" && s.trim().length >= 2; }
function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function rejectUnknown(obj, allow, where, errors) {
  Object.keys(obj).forEach(k => {
    if (allow.indexOf(k) < 0)
      errors.push("refused field " + where + "." + k +
        ": counts-only packet accepts only " + allow.join(", ") +
        " (claim content / per-case labels / arm outputs never enter)");
  });
}
/* Aggregate count map: {categoryCode: count}. Category codes are
 * short opaque keys; values must be counts summing to included. */
function countMap(v, where, errors) {
  if (!plainObject(v) || !Object.keys(v).length) {
    errors.push(where + " must be a non-empty object of aggregate counts");
    return null;
  }
  let sum = 0, max = 0, min = Infinity, ok = true;
  Object.keys(v).sort().forEach(k => {
    if (k.length > 40 || /\s/.test(k)) {
      errors.push(where + " key \"" + k + "\" is not a short category code");
      ok = false;
    }
    if (!isCount(v[k])) {
      errors.push(where + "." + k + " must be a non-negative integer count");
      ok = false;
    } else {
      sum += v[k];
      if (v[k] > max) max = v[k];
      if (v[k] < min) min = v[k];
    }
  });
  return ok ? { sum, max, min, classes: Object.keys(v).length } : null;
}

/* Blind extension trigger from aggregate counts only. Evaluated
 * only at exactly TARGET included: earlier is not blind-complete,
 * later means the stop rule was already broken. Returns the verdict
 * and the arithmetic; authorizes nothing by itself. */
function extensionTrigger(check, included) {
  const errors = [];
  if (!plainObject(check)) {
    return { evaluated: false, triggered: null, errors:
      ["extensionCheck (evaluator-held aggregate counts) is required " +
       "at 60 included before any extension or sealing decision"] };
  }
  rejectUnknown(check, EXTENSION_CHECK_KEYS, "extensionCheck", errors);
  if (included !== TARGET)
    errors.push("extension check is valid only at exactly " + TARGET +
      " included (got " + included + "); intake stops at " + TARGET +
      " first, then the blind check runs");
  if (check.evaluatorHeld !== true)
    errors.push("extensionCheck.evaluatorHeld must be true: aggregate " +
      "label/subject counts are held by the evaluator, never by " +
      "intake, scorer or tuner");
  if (!isHash(check.checkHash))
    errors.push("extensionCheck.checkHash must be a sha256 hex hash " +
      "of the evaluator-held counts record");
  if (!isDate(check.hashedAt))
    errors.push("extensionCheck.hashedAt must be an ISO timestamp: " +
      "the check is hashed before any arm output is seen");
  if (check.armsSeenBeforeHash !== false)
    errors.push("extensionCheck.armsSeenBeforeHash must be false: " +
      "a check hashed after arm outputs were seen is not blind");
  const labels = countMap(check.labelClassCounts,
    "extensionCheck.labelClassCounts", errors);
  const subjects = countMap(check.subjectCounts,
    "extensionCheck.subjectCounts", errors);
  if (labels && labels.sum !== included)
    errors.push("labelClassCounts sum " + labels.sum +
      " != included " + included + "; aggregate counts must account " +
      "for every included case exactly once");
  if (subjects && subjects.sum !== included)
    errors.push("subjectCounts sum " + subjects.sum +
      " != included " + included + "; aggregate counts must account " +
      "for every included case exactly once");
  if (errors.length || !labels || !subjects)
    return { evaluated: false, triggered: null, errors };
  const labelTrigger = labels.min < LABEL_CLASS_FLOOR;
  const maxSubjectShare = subjects.max / included;
  const subjectTrigger = maxSubjectShare > SUBJECT_SHARE_CAP;
  return {
    evaluated: true,
    triggered: labelTrigger || subjectTrigger,
    labelTrigger, subjectTrigger,
    smallestLabelClassCount: labels.min,
    labelClasses: labels.classes,
    largestSubjectCount: subjects.max,
    largestSubjectShare: Number(maxSubjectShare.toFixed(4)),
    subjectCategories: subjects.classes,
    rule: "extend only if any label class count < " + LABEL_CLASS_FLOOR +
      " OR any subject share > " + (SUBJECT_SHARE_CAP * 100) +
      "%; trigger alone authorizes nothing (owner authorization " +
      "record required, cap " + MAX_N + ")",
    errors: [],
  };
}

function validateRoles(roles, errors, warnings) {
  if (roles === undefined) {
    warnings.push("roles not supplied: separation unverified; " +
      "labellers unsecured remains owner-blocked until named");
    return {};
  }
  if (!plainObject(roles)) {
    errors.push("roles must be an object of role ids");
    return {};
  }
  rejectUnknown(roles, ROLE_KEYS, "roles", errors);
  const seen = {};
  ROLE_KEYS.forEach(k => {
    if (roles[k] === undefined) return;
    if (!isId(roles[k])) {
      errors.push("roles." + k + " must name who holds the role");
      return;
    }
    seen[k] = roles[k].trim();
  });
  /* intake != labeller != scorer != tuner, pairwise; adjudicator
   * distinct from both labellers; evaluator (holds extension
   * counts) distinct from intake/scorer/tuner. Labeller1 !=
   * labeller2 (independence). Owner authorizer may be the owner
   * only, and never the tuner/scorer authorizing their own run. */
  const mustDiffer = [
    ["intake", "labeller1"], ["intake", "labeller2"],
    ["intake", "scorer"], ["intake", "tuner"], ["intake", "evaluator"],
    ["labeller1", "labeller2"], ["labeller1", "scorer"],
    ["labeller1", "tuner"], ["labeller2", "scorer"],
    ["labeller2", "tuner"], ["scorer", "tuner"],
    ["adjudicator", "labeller1"], ["adjudicator", "labeller2"],
    ["evaluator", "scorer"], ["evaluator", "tuner"],
    ["ownerAuthorizer", "scorer"], ["ownerAuthorizer", "tuner"],
    ["ownerAuthorizer", "intake"],
  ];
  mustDiffer.forEach(([a, b]) => {
    if (seen[a] && seen[b] && seen[a] === seen[b])
      errors.push("role separation violated: " + a + " and " + b +
        " are the same person (" + seen[a] + "); intake != labeller " +
        "!= scorer != tuner, adjudicator and evaluator distinct");
  });
  return seen;
}

function validateAuthorization(auth, check, trigger, roles, errors) {
  if (auth === undefined || auth === null) return null;
  if (!plainObject(auth)) {
    errors.push("extensionAuthorization must be an object");
    return null;
  }
  rejectUnknown(auth, AUTHORIZATION_KEYS, "extensionAuthorization", errors);
  if (!trigger || !trigger.evaluated || !trigger.triggered)
    errors.push("extension authorization refused: the blind trigger " +
      "is not met (or not evaluated); extension without the " +
      "pre-registered trigger is prohibited, whoever asks");
  if (!isId(auth.authorizedBy))
    errors.push("extensionAuthorization.authorizedBy must name the owner authorizer");
  else if (roles.ownerAuthorizer &&
      auth.authorizedBy.trim() !== roles.ownerAuthorizer)
    errors.push("extensionAuthorization.authorizedBy does not match " +
      "roles.ownerAuthorizer; the tool and its operator never " +
      "self-authorize an extension");
  if (!isDate(auth.authorizedAt))
    errors.push("extensionAuthorization.authorizedAt must be an ISO timestamp");
  else if (check && isDate(check.hashedAt) &&
      Date.parse(auth.authorizedAt) < Date.parse(check.hashedAt))
    errors.push("authorization precedes the hashed extension check: " +
      "the check is hashed first, authorization follows the verdict");
  if (!check || auth.extensionCheckHash !== check.checkHash)
    errors.push("extensionAuthorization.extensionCheckHash must bind " +
      "to the hashed extension check exactly");
  if (!Number.isInteger(auth.maxIncluded) ||
      auth.maxIncluded <= TARGET || auth.maxIncluded > MAX_N)
    errors.push("extensionAuthorization.maxIncluded must be an " +
      "integer in (" + TARGET + ", " + MAX_N + "]; the hard cap is " +
      MAX_N + " included, no authorization exceeds it");
  return auth;
}

/* Sealing order: intake stops -> case list frozen/hashed ->
 * extension check hashed -> labels sealed -> kappa recorded ->
 * adjudication sealed -> only then may arm outputs be seen.
 * Labels sealed strictly before arm outputs is the load-bearing
 * inequality; every supplied timestamp pair is checked. */
function validateSealing(sealing, check, errors) {
  const order = [];
  if (sealing === undefined) return order;
  if (!plainObject(sealing)) {
    errors.push("sealing must be an object of timestamps/hashes");
    return order;
  }
  rejectUnknown(sealing, SEALING_KEYS, "sealing", errors);
  [["caseListFreezeHash"], ["labelsSealedHash"]].forEach(([k]) => {
    if (sealing[k] !== undefined && !isHash(sealing[k]))
      errors.push("sealing." + k + " must be a sha256 hex hash");
  });
  const t = {};
  ["intakeStoppedAt", "caseListFrozenAt", "labelsSealedAt",
    "kappaRecordedAt", "adjudicationSealedAt", "armOutputsSeenAt"]
    .forEach(k => {
      if (sealing[k] === undefined) return;
      if (!isDate(sealing[k]))
        errors.push("sealing." + k + " must be an ISO timestamp");
      else t[k] = Date.parse(sealing[k]);
    });
  if (check && isDate(check.hashedAt))
    t.extensionCheckHashedAt = Date.parse(check.hashedAt);
  const chain = ["intakeStoppedAt", "caseListFrozenAt",
    "extensionCheckHashedAt", "labelsSealedAt", "kappaRecordedAt",
    "adjudicationSealedAt", "armOutputsSeenAt"];
  for (let i = 0; i < chain.length; i++) {
    if (t[chain[i]] === undefined) continue;
    order.push(chain[i]);
    for (let j = i + 1; j < chain.length; j++) {
      if (t[chain[j]] === undefined) continue;
      const strict = chain[j] === "armOutputsSeenAt" &&
        chain[i] !== "armOutputsSeenAt";
      if (strict ? t[chain[i]] >= t[chain[j]]
                 : t[chain[i]] > t[chain[j]])
        errors.push("sealing order violated: " + chain[i] + " must be " +
          (strict ? "strictly before " : "at or before ") + chain[j] +
          (chain[j] === "armOutputsSeenAt"
            ? " — labels are sealed before any arm output is seen"
            : ""));
    }
  }
  if (t.armOutputsSeenAt !== undefined &&
      t.labelsSealedAt === undefined)
    errors.push("arm outputs seen with no labelsSealedAt: unsealed " +
      "labels plus seen outputs burns the cohort for arm comparison");
  if (t.adjudicationSealedAt !== undefined &&
      t.kappaRecordedAt === undefined)
    errors.push("adjudication sealed with no kappaRecordedAt: kappa " +
      "is recorded pre-adjudication, always");
  return order;
}

function checklistFor(state, ctx) {
  const base = [
    "Report counts only; claim content never reaches intake/tuning",
    "Consecutive intake under the frozen eligibility rule; " +
      "exclusions recorded with counts, never swapped post-hoc",
  ];
  switch (state) {
    case "INTAKE_OPEN_BELOW_MINIMUM":
    case "INTAKE_OPEN_MINIMUM_MET":
      return base.concat([
        "Continue intake: " + ctx.toTarget + " more included to " +
          "reach " + TARGET + " (minimum " + MINIMUM +
          (ctx.minimumMet ? " met" : " not yet met") + ")",
        "STOP intake the moment included reaches " + TARGET +
          "; do not pre-collect extension cases",
        "Secure two independent labellers + distinct adjudicator " +
          "(owner-blocked until named; nobody is contacted by this tool)",
        "At " + TARGET + ": freeze case list, hash it, evaluator " +
          "runs the blind extension check from aggregate counts",
      ]);
    case "STOPPED_AT_60_EXTENSION_CHECK_PENDING":
      return [
        "Intake stays stopped at " + TARGET,
        "Evaluator (not intake/scorer/tuner) computes aggregate " +
          "label-class and subject counts, hashes the check record " +
          "before any arm output exists",
        "Report only the trigger verdict outward; counts stay evaluator-held",
      ];
    case "STOPPED_AT_60_EXTENSION_TRIGGERED_AWAITING_AUTHORIZATION":
      return [
        "Intake stays stopped: a met trigger authorizes nothing by itself",
        "Owner decides on the hashed check; authorization record " +
          "names ownerAuthorizer, binds extensionCheckHash, caps " +
          "maxIncluded <= " + MAX_N,
        "No arm output is generated or seen while awaiting the decision",
      ];
    case "STOPPED_AT_60_NO_EXTENSION_SEALING":
    case "EXTENSION_COMPLETE_SEALING":
      return [
        "Freeze final case list and hash it",
        "Labellers label independently, blind to system verdicts/arms",
        "Seal + hash each submission on receipt; record kappa " +
          "pre-adjudication; adjudicator only after kappa",
        "Labels sealed before any arm output is seen — no exceptions",
      ];
    case "EXTENSION_AUTHORIZED_INTAKE":
      return base.concat([
        "Extend consecutive intake only to the authorized " +
          "maxIncluded (hard cap " + MAX_N + "), then stop again",
        "No second extension check: one blind check, one authorization",
        "Arm outputs remain unseen until labels are sealed",
      ]);
    case "SEALED_READY_FOR_ARMS":
      return [
        "Verify every seal hash against its anchored receipt",
        "Scorer (not intake/labeller/tuner) runs arms against sealed labels",
        "Report result as-is; failure is evidence, scoring unchanged",
      ];
    default:
      return ["STOP: resolve every refusal below in writing before " +
        "any intake, labelling, arm run or scoring; a blocked state " +
        "is never repaired by editing counts after the fact"];
  }
}

/* Assess one counts-only cohort state. Deterministic: same input,
 * same packet; input is never mutated. */
function assessCohort(input) {
  const errors = [], warnings = [];
  if (!plainObject(input)) {
    return { version: VERSION, ok: false, state: "BLOCKED",
      errors: ["input must be a counts-only object"], warnings,
      checklist: checklistFor("BLOCKED", {}),
      contentWarning: CONTENT_WARNING,
      interpretation: "Refused input proves nothing and authorizes nothing." };
  }
  rejectUnknown(input, INPUT_ALLOWLIST, "input", errors);
  const included = input.included, excluded = input.excluded;
  if (!isCount(included))
    errors.push("included must be a non-negative integer count");
  if (!isCount(excluded))
    errors.push("excluded must be a non-negative integer count");
  if (input.queueCount !== undefined && !isCount(input.queueCount))
    errors.push("queueCount must be a non-negative integer count " +
      "(draft queue is not cohort intake and closes no gap by itself)");
  if (input.asOf !== undefined && !isDate(input.asOf))
    errors.push("asOf must be an ISO date/timestamp when supplied");

  const roles = validateRoles(input.roles, errors, warnings);
  const sealingOrder = validateSealing(input.sealing,
    input.extensionCheck, errors);

  let trigger = null;
  if (input.extensionCheck !== undefined && isCount(included)) {
    trigger = extensionTrigger(input.extensionCheck,
      Math.min(included, TARGET) === TARGET && included === TARGET
        ? TARGET : included);
    /* At >60 the check that mattered was the one at 60; validate
     * its shape against 60 so an authorized extension can proceed. */
    if (included > TARGET && trigger.errors.length) {
      const at60 = extensionTrigger(input.extensionCheck, TARGET);
      if (!at60.errors.length) trigger = at60;
    }
    trigger.errors.forEach(e => errors.push(e));
  }
  const auth = validateAuthorization(input.extensionAuthorization,
    input.extensionCheck, trigger, roles, errors);

  const ctx = {
    toTarget: isCount(included) ? Math.max(0, TARGET - included) : null,
    toMinimum: isCount(included) ? Math.max(0, MINIMUM - included) : null,
    minimumMet: isCount(included) && included >= MINIMUM,
  };

  /* Stop-rule enforcement. */
  if (isCount(included) && included > MAX_N)
    errors.push("included " + included + " exceeds hard cap " + MAX_N +
      ": stop rule broken beyond any authorization; cohort is " +
      "blocked pending owner/protocol review, arms must not run");
  else if (isCount(included) && included > TARGET && !auth)
    errors.push("included " + included + " > " + TARGET +
      " with no valid extension authorization: intake should have " +
      "stopped at " + TARGET + "; over-intake blocks arms until " +
      "owner/protocol review (never retro-authorized by this tool)");
  else if (isCount(included) && auth &&
      Number.isInteger(auth.maxIncluded) &&
      included > auth.maxIncluded)
    errors.push("included " + included + " exceeds authorized " +
      "maxIncluded " + auth.maxIncluded + "; stop rule broken");

  let state;
  if (errors.length) state = "BLOCKED";
  else if (included < MINIMUM) state = "INTAKE_OPEN_BELOW_MINIMUM";
  else if (included < TARGET) state = "INTAKE_OPEN_MINIMUM_MET";
  else if (included === TARGET) {
    if (!trigger || !trigger.evaluated)
      state = "STOPPED_AT_60_EXTENSION_CHECK_PENDING";
    else if (trigger.triggered && !auth)
      state = "STOPPED_AT_60_EXTENSION_TRIGGERED_AWAITING_AUTHORIZATION";
    else if (trigger.triggered && auth)
      state = "EXTENSION_AUTHORIZED_INTAKE";
    else state = "STOPPED_AT_60_NO_EXTENSION_SEALING";
  } else if (auth && included < auth.maxIncluded)
    state = "EXTENSION_AUTHORIZED_INTAKE";
  else state = "EXTENSION_COMPLETE_SEALING";

  const sealed = plainObject(input.sealing) &&
    isHash(input.sealing.labelsSealedHash) &&
    isDate(input.sealing.labelsSealedAt) &&
    isDate(input.sealing.kappaRecordedAt);
  if (!errors.length && sealed &&
      (state === "STOPPED_AT_60_NO_EXTENSION_SEALING" ||
       state === "EXTENSION_COMPLETE_SEALING"))
    state = "SEALED_READY_FOR_ARMS";
  if (sealed && isCount(included) && included < TARGET)
    warnings.push("labels sealed below " + TARGET + " included: " +
      "sealing early freezes an incomplete cohort; confirm this " +
      "was the pre-registered intent before any arm run");

  return {
    version: VERSION,
    ok: errors.length === 0,
    state,
    counts: {
      included: isCount(included) ? included : null,
      excluded: isCount(excluded) ? excluded : null,
      queueCount: isCount(input.queueCount) ? input.queueCount : null,
      target: TARGET, minimum: MINIMUM, maxN: MAX_N,
      toMinimum: ctx.toMinimum, toTarget: ctx.toTarget,
      minimumMet: ctx.minimumMet,
      stopIntakeNow: isCount(included) && included >= TARGET &&
        !(auth && included < auth.maxIncluded),
    },
    extension: trigger ? {
      evaluated: trigger.evaluated, triggered: trigger.triggered,
      labelTrigger: trigger.labelTrigger === true,
      subjectTrigger: trigger.subjectTrigger === true,
      smallestLabelClassCount:
        trigger.smallestLabelClassCount === undefined
          ? null : trigger.smallestLabelClassCount,
      largestSubjectShare:
        trigger.largestSubjectShare === undefined
          ? null : trigger.largestSubjectShare,
      rule: trigger.rule || null,
      authorized: !!auth && errors.length === 0,
      selfAuthorization: "never: trigger + owner authorization " +
        "record on the hashed check are both required",
    } : null,
    rolesSeparated: !errors.some(e => /role separation/.test(e)),
    sealingOrder,
    errors, warnings,
    checklist: checklistFor(state, ctx),
    contentWarning: CONTENT_WARNING,
    interpretation: state === "BLOCKED"
      ? "Blocked: every refusal above must be resolved in writing; " +
        "no intake past the stop rule, no arms, no scoring, and " +
        "this packet authorizes nothing."
      : "Readiness state only: counts prove no label correct, no " +
        "arm superior and no gate met; resolved N and the frozen " +
        "rating are untouched by this packet.",
  };
}

module.exports = {
  VERSION, TARGET, MINIMUM, MAX_N, LABEL_CLASS_FLOOR,
  SUBJECT_SHARE_CAP, STATES, CONTENT_WARNING,
  extensionTrigger, assessCohort,
};

/* CLI (offline, reads only the named file, prints JSON):
 *   node tools/cohort-sealing-readiness.js assess <input.json>
 * Exit 0 only when the state is not BLOCKED; 1 when blocked;
 * 2 on usage/parse errors. Input is counts only — a file carrying
 * claim content is refused field by field. */
if (require.main === module) {
  const fs = require("node:fs");
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== "assess") {
    console.error("usage: node tools/cohort-sealing-readiness.js " +
      "assess <input.json>");
    process.exit(2);
  }
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(args[1], "utf8")); }
  catch (e) {
    console.error("cannot read/parse " + args[1] + ": " + e.message);
    process.exit(2);
  }
  const out = assessCohort(parsed);
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  process.exit(out.ok ? 0 : 1);
}
