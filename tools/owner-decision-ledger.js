"use strict";
/* ApexVoidX B52: owner-decision deadline/blocker ledger validator.
 *
 * Pure, deterministic, offline, COUNTS/METADATA ONLY. This module
 * opens no real cohort, queue, claim, label or ledger content,
 * makes no owner decision, resolves nothing, labels nothing,
 * contacts nobody (no labellers contacted or claimed), publishes/
 * deploys nothing, spends nothing and changes no scoring. It
 * cross-checks one structured ledger snapshot covering:
 *
 *   - the seven Gate B blockers named by B51
 *     (tools/gate-b-crosscheck.js), whose counts are delegated to
 *     B51's own cross-check, never re-derived here: partition
 *     74 = 64 + 5 + 4 + 1, cohort 51 included / 3 excluded /
 *     target 60, queue 60 pending, 57 protected / 3 unprotected,
 *     expiry candidates 0; and
 *   - the Gate A / owner items A6 route/React #418, A7 ledger
 *     anchoring, A8 physical UAT, A59 browser download, deploy
 *     go/no-go, DS-08 option, A92 orphan prune, A106 JPEG trim,
 *     B33/B34 seeds, B37 comparator and labeller route/pay.
 *     DS-08, seeds, B37 and labellers are the same items as four
 *     of the Gate B blockers, so they appear once each, mapped by
 *     gateBBlockerId, never double-counted: 14 items total.
 *
 * Every item is classified owner-only, agent-unblocked or
 * time-bound, carries a deadline or an explicitly empty deadline
 * list (deadlineKind "none" -- silence is never consent and an
 * absent deadline is never invented), a consequence-of-no-decision
 * code whose text lives in the registry below, and earliest/
 * latest bounds where known. Bounds are BOUNDS, not forecasts:
 * cohort earliest bound 2026-12-29, gate20 earliest bound
 * 2027-03-13, gate50 earliest bound 2027-06-03, latest bounds
 * explicitly null where unbounded/unknown. Hard decision clocks:
 * B37 strictly before 2027-01-18T15:00:00Z (first flagged
 * deadline; later per-record deadlines are not in the counts-only
 * record, so deadlinesComplete is false), seed deadlines
 * 2027-02-28, 2027-03-17, 2027-03-17 and 2028-02-29.
 *
 * Current honest shape: 11 owner-only items, 3 time-bound items
 * and 0 agent-unblocked closures -- no remaining item can be
 * closed by an agent alone. The validator still supports the
 * agent-unblocked class and refuses such an item with no next
 * milestone, and refuses reclassifying a registry owner-only item
 * as agent-unblocked to make the ledger look closable.
 *
 * Fail closed, following the B51 pattern: input is a strict
 * allowlist of counts, dates, enums, slugs and one optional hash,
 * checked field by field at every nesting level. Any other field
 * -- claim, label, proposition, text, passage, grade, source,
 * name, anything -- is refused whole and its value is never
 * echoed. The only arrays are the item list and each item's
 * deadline list (dates only, no per-record content). Free text
 * cannot be smuggled through slug fields. Inconsistent counts
 * (via B51), a deadline in the past presented as future, an item
 * marked decided without an owner-decision record hash (or with
 * a decision dated after its deadline or in the future), an
 * agent-unblocked item with no next milestone, registry drift in
 * actor/deadline/bounds/consequence, and any PASS verdict claimed
 * from counts are all refused, never repaired. The strongest
 * verdict this tool can return is COUNTS-CONSISTENT-ONLY, and
 * only when no owner/agent item is open, no time-bound blocker
 * is active and B51 names no blocker; otherwise BLOCKED. The rating is never computed or awarded (frozen
 * 3.8/5). Same-model work is not independent verification. */

const b51 = require("./gate-b-crosscheck.js");

const VERSION = "owner-decision-ledger-v1-2026-12-28";
const RATING_FROZEN = "3.8/5";

/* Canonical registry: structured metadata only. Consequence text
 * is the no-decision consequence at the canonical counts; it is
 * registry text, never supplied input, so no content field can
 * ride in through it. affectedCount for count-derived items is
 * cross-checked against the B51 counts (see derivedAffected);
 * the rest are pinned metadata counts. */
const REGISTRY = Object.freeze([
  Object.freeze({
    id: "resolved-n-below-gate20", gateBBlockerId:
      "resolved-n-below-gate20", actorClass: "time-bound",
    deadlineKind: "none", deadlines: Object.freeze([]),
    deadlinesComplete: true, earliestBound: "2027-03-13",
    latestBound: null, affectedUnit: "resolved-n-gap-to-20",
    pinnedAffectedCount: null,
    consequenceCode: "gate20-n-stays-below-20",
    consequence: "Resolved N stays below 20 under the current " +
      "documented-only accounting until executed checks at/after " +
      "record deadlines; earliest bound 2027-03-13 is a bound, " +
      "not a forecast, and the latest bound is unbounded.",
  }),
  Object.freeze({
    id: "resolved-n-below-gate50", gateBBlockerId:
      "resolved-n-below-gate50", actorClass: "time-bound",
    deadlineKind: "none", deadlines: Object.freeze([]),
    deadlinesComplete: true, earliestBound: "2027-06-03",
    latestBound: null, affectedUnit: "resolved-n-gap-to-50",
    pinnedAffectedCount: null,
    consequenceCode: "gate50-n-stays-below-50",
    consequence: "Resolved N stays below 50 under the current " +
      "documented-only accounting until executed checks at/after " +
      "record deadlines; earliest bound 2027-06-03 is a bound, " +
      "not a forecast, and the latest bound is unbounded.",
  }),
  Object.freeze({
    id: "flagged-records-earn-no-gate-n", gateBBlockerId:
      "flagged-records-earn-no-gate-n", actorClass: "owner-only",
    deadlineKind: "strictly-before",
    deadlines: Object.freeze(["2027-01-18T15:00:00Z"]),
    deadlinesComplete: false, earliestBound: null,
    latestBound: null, affectedUnit: "flagged-records",
    pinnedAffectedCount: null,
    consequenceCode: "flagged-earn-no-gate-n-exclusion-only-after",
    consequence: "The 5 flagged records earn no gate N; the B37 " +
      "decision for the first flagged record must be recorded " +
      "strictly before 2027-01-18T15:00:00Z, after which only " +
      "exclusion remains for that record; later per-record " +
      "deadlines are not in the counts-only record.",
  }),
  Object.freeze({
    id: "refused-seeds-earn-no-gate-n", gateBBlockerId:
      "refused-seeds-earn-no-gate-n", actorClass: "owner-only",
    deadlineKind: "before-date",
    deadlines: Object.freeze(["2027-02-28", "2027-03-17",
      "2027-03-17", "2028-02-29"]),
    deadlinesComplete: true, earliestBound: null,
    latestBound: null, affectedUnit: "refused-seeds",
    pinnedAffectedCount: null,
    consequenceCode: "seeds-excluded-by-refusal-options-die",
    consequence: "The 4 refused seeds earn no gate N (exclusion " +
      "by refusal); after each seed deadline (2027-02-28, " +
      "2027-03-17, 2027-03-17, 2028-02-29) the prospective/" +
      "fixed options die for that seed and no later decision " +
      "revives it.",
  }),
  Object.freeze({
    id: "cohort-below-target", gateBBlockerId:
      "cohort-below-target", actorClass: "time-bound",
    deadlineKind: "none", deadlines: Object.freeze([]),
    deadlinesComplete: true, earliestBound: "2026-12-29",
    latestBound: null,
    affectedUnit: "cohort-records-to-target",
    pinnedAffectedCount: null,
    consequenceCode: "cohort-below-target-unsealed",
    consequence: "Cohort stays below the 60 target (51/60, " +
      "48-minimum met) and unsealed; earliest bound 2026-12-29 " +
      "at the daily cap is a bound, not a forecast, the latest " +
      "bound is unbounded, and sealing still needs secured " +
      "labellers plus owner authorization.",
  }),
  Object.freeze({
    id: "labellers-unsecured", gateBBlockerId:
      "labellers-unsecured", actorClass: "owner-only",
    deadlineKind: "none", deadlines: Object.freeze([]),
    deadlinesComplete: true, earliestBound: null,
    latestBound: null,
    affectedUnit: "secured-labellers-plus-adjudicator",
    pinnedAffectedCount: null,
    consequenceCode: "gate-b-blocked-cohort-unsealed-no-contact",
    consequence: "Independent labellers stay unsecured, Gate B " +
      "stays FAIL/BLOCKED and the cohort stays unsealed; route " +
      "and pay are the owner's decision, nobody is contacted " +
      "and no spend is authorized by this ledger.",
  }),
  Object.freeze({
    id: "queue-ds08-escalated", gateBBlockerId:
      "queue-ds08-escalated", actorClass: "owner-only",
    deadlineKind: "none", deadlines: Object.freeze([]),
    deadlinesComplete: true, earliestBound: null,
    latestBound: null,
    affectedUnit: "net-reduction-to-clear-ds08",
    pinnedAffectedCount: null,
    consequenceCode: "queue-stays-escalated-expiry-cannot-clear",
    consequence: "Queue stays 60 pending over the DS-08 " +
      "threshold 50 (57 protected / 3 unprotected, expiry " +
      "candidates 0); expiry alone cannot clear it, net " +
      "reduction 11 is needed with at least 8 from the " +
      "protected pool, and cohort sealing changes the queue " +
      "by 0.",
  }),
  Object.freeze({
    id: "a6-route-react418", gateBBlockerId: null,
    actorClass: "owner-only", deadlineKind: "none",
    deadlines: Object.freeze([]), deadlinesComplete: true,
    earliestBound: null, latestBound: null,
    affectedUnit: "legacy-routes-with-react418",
    pinnedAffectedCount: 7,
    consequenceCode: "react418-and-duplicates-stay-pinned",
    consequence: "7 legacy routes keep the contained React " +
      "#418 and the 6 duplicate route pairs stay pinned in " +
      "the release gate; Gate A stays CONDITIONAL FAIL on A6 " +
      "and nothing is replaced, merged or deleted.",
  }),
  Object.freeze({
    id: "a7-ledger-anchoring", gateBBlockerId: null,
    actorClass: "owner-only", deadlineKind: "none",
    deadlines: Object.freeze([]), deadlinesComplete: true,
    earliestBound: null, latestBound: null,
    affectedUnit: "ledger", pinnedAffectedCount: 1,
    consequenceCode: "ledger-stays-self-attested-gap-grows",
    consequence: "The ledger stays a self-attested hash chain " +
      "and Gate A stays CONDITIONAL FAIL on A7; later " +
      "anchoring proves less as the gap grows and no method " +
      "gives retroactive proof.",
  }),
  Object.freeze({
    id: "a8-physical-uat", gateBBlockerId: null,
    actorClass: "owner-only", deadlineKind: "none",
    deadlines: Object.freeze([]), deadlinesComplete: true,
    earliestBound: null, latestBound: null,
    affectedUnit: "device-classes", pinnedAffectedCount: 3,
    consequenceCode: "physical-behaviour-stays-unverified",
    consequence: "Physical phone/Chrome/Edge behaviour (and " +
      "screen reader) stays UNVERIFIED on headless evidence " +
      "only; Gate A stays CONDITIONAL FAIL on A8.",
  }),
  Object.freeze({
    id: "a59-browser-download", gateBBlockerId: null,
    actorClass: "owner-only", deadlineKind: "none",
    deadlines: Object.freeze([]), deadlinesComplete: true,
    earliestBound: null, latestBound: null,
    affectedUnit: "harness-assertions-not-run",
    pinnedAffectedCount: 37,
    consequenceCode: "a59-stays-blocked-zero-assertions",
    consequence: "A59 stays BLOCKED with 0 assertions run and " +
      "no screenshots; due-queue panel evidence stays the " +
      "A61 no-browser verification, which is not a browser " +
      "pass and not physical UAT.",
  }),
  Object.freeze({
    id: "deploy-go-no-go", gateBBlockerId: null,
    actorClass: "owner-only", deadlineKind: "none",
    deadlines: Object.freeze([]), deadlinesComplete: true,
    earliestBound: null, latestBound: null,
    affectedUnit: "successor-commit-decision",
    pinnedAffectedCount: 1,
    consequenceCode: "no-deploy-silence-is-not-a-go",
    consequence: "No deploy happens; silence is not a go, " +
      "production stays as-is, and a go must name the exact " +
      "successor commit after re-prep or the gate stays " +
      "closed.",
  }),
  Object.freeze({
    id: "a92-orphan-prune", gateBBlockerId: null,
    actorClass: "owner-only", deadlineKind: "none",
    deadlines: Object.freeze([]), deadlinesComplete: true,
    earliestBound: null, latestBound: null,
    affectedUnit: "pinned-unreferenced-files",
    pinnedAffectedCount: 8,
    consequenceCode: "orphans-ship-as-is-nothing-deleted",
    consequence: "All 8 pinned unreferenced files (894,535 B) " +
      "ship as-is and nothing is deleted or relinked; the " +
      "release gate fails closed on any new orphan or silent " +
      "growth.",
  }),
  Object.freeze({
    id: "a106-jpeg-trim", gateBBlockerId: null,
    actorClass: "owner-only", deadlineKind: "none",
    deadlines: Object.freeze([]), deadlinesComplete: true,
    earliestBound: null, latestBound: null,
    affectedUnit: "jpeg-trailing-padding-bytes",
    pinnedAffectedCount: 6612,
    consequenceCode: "jpeg-padding-ships-as-is-nothing-trimmed",
    consequence: "6,612 B of JPEG trailing padding across 2 " +
      "files ships as-is and nothing is trimmed; the release " +
      "gate fails closed on padding growth, shrinkage or an " +
      "unpinned trim.",
  }),
]);
const REGISTRY_BY_ID = {};
for (const item of REGISTRY) REGISTRY_BY_ID[item.id] = item;

const ACTOR_CLASSES = ["owner-only", "agent-unblocked",
  "time-bound"];
const DEADLINE_KINDS = ["none", "strictly-before", "before-date"];
const ITEM_FIELDS = ["id", "gateBBlockerId", "actorClass",
  "status", "deadlineKind", "deadlines", "deadlinesComplete",
  "deadlineState", "earliestBound", "latestBound",
  "affectedCount", "affectedUnit", "consequenceCode",
  "decisionRecordHash", "decidedAt", "nextMilestone"];
const TOP_FIELDS = ["asOf", "counts", "items", "ratingFrozen",
  "claimedVerdict"];
const SLUG = /^[a-z0-9][a-z0-9-]{1,63}$/;
const HASH = /^[0-9a-f]{64}$/;

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function validDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return false;
  }
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) &&
    d.toISOString().slice(0, 10) === s;
}
function validInstant(s) {
  if (typeof s !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(s)) {
    return false;
  }
  const d = new Date(s);
  return !Number.isNaN(d.getTime()) &&
    d.toISOString().replace(".000Z", "Z") === s;
}
function validDateOrInstant(s) {
  return validDate(s) || validInstant(s);
}
/* Reference instant for an asOf date: start of that UTC day, so a
 * strictly-before deadline later that day is still future and a
 * before-date deadline on that date is still open. */
function deadlineStateAt(item, asOf) {
  if (!item.deadlines || item.deadlines.length === 0) return "none";
  const first = item.deadlines[0];
  if (item.deadlineKind === "before-date") {
    return asOf > first ? "past" : "future";
  }
  return (asOf + "T00:00:00Z") >= first ? "past" : "future";
}
function daysBetween(fromDate, toDateOrInstant) {
  const to = toDateOrInstant.slice(0, 10);
  return Math.round((Date.parse(to + "T00:00:00Z") -
    Date.parse(fromDate + "T00:00:00Z")) / 86400000);
}

/* Count-derived affected counts, cross-checked against the B51
 * counts so the ledger cannot drift from the partition/cohort/
 * queue accountings. Returns null for pinned-metadata items. */
function derivedAffected(id, counts) {
  const p = counts.b49, c = counts.b50, q = counts.a88,
    lab = counts.labellers;
  switch (id) {
    case "resolved-n-below-gate20":
      return Math.max(0, p.gate20.target - p.resolvedN);
    case "resolved-n-below-gate50":
      return Math.max(0, p.gate50.target - p.resolvedN);
    case "flagged-records-earn-no-gate-n": return p.flagged;
    case "refused-seeds-earn-no-gate-n": return p.refusedSeeds;
    case "cohort-below-target": return c.toTarget;
    case "labellers-unsecured":
      return lab.labellerCount + lab.adjudicatorCount;
    case "queue-ds08-escalated":
      return q.pending >= q.threshold
        ? q.pending - q.threshold + 1 : 0;
    default: return null;
  }
}

function canonicalLedger() {
  const counts = JSON.parse(JSON.stringify(b51.CANONICAL_COUNTS));
  return {
    asOf: counts.asOf,
    counts,
    ratingFrozen: RATING_FROZEN,
    items: REGISTRY.map(reg => ({
      id: reg.id,
      gateBBlockerId: reg.gateBBlockerId,
      actorClass: reg.actorClass,
      status: "open",
      deadlineKind: reg.deadlineKind,
      deadlines: reg.deadlines.slice(),
      deadlinesComplete: reg.deadlinesComplete,
      deadlineState: deadlineStateAt(reg, counts.asOf),
      earliestBound: reg.earliestBound,
      latestBound: reg.latestBound,
      affectedCount: reg.pinnedAffectedCount !== null
        ? reg.pinnedAffectedCount
        : derivedAffected(reg.id, counts),
      affectedUnit: reg.affectedUnit,
      consequenceCode: reg.consequenceCode,
      decisionRecordHash: null,
      decidedAt: null,
      nextMilestone: null,
    })),
  };
}
const CANONICAL_LEDGER = canonicalLedger();

function checkItemShape(item, index, errors) {
  const where = "items[" + index + "]";
  if (!isPlainObject(item)) {
    errors.push(where + " must be a metadata object (arrays and " +
      "per-record lists are refused)");
    return;
  }
  for (const key of Object.keys(item)) {
    if (ITEM_FIELDS.indexOf(key) < 0) {
      /* Name the refused field, never echo its value. */
      errors.push("refused field " + where + "." + key +
        ": metadata-only allowlist (content/label/claim fields " +
        "are refused, value not echoed)");
    }
  }
  for (const key of ITEM_FIELDS) {
    if (!(key in item)) {
      errors.push("missing required metadata " + where + "." + key);
    }
  }
  if ("id" in item &&
      (typeof item.id !== "string" || !SLUG.test(item.id))) {
    errors.push(where + ".id must be a slug (free text refused)");
  }
  if ("gateBBlockerId" in item && item.gateBBlockerId !== null &&
      (typeof item.gateBBlockerId !== "string" ||
       !SLUG.test(item.gateBBlockerId))) {
    errors.push(where + ".gateBBlockerId must be a slug or null");
  }
  if ("actorClass" in item &&
      ACTOR_CLASSES.indexOf(item.actorClass) < 0) {
    errors.push(where + ".actorClass must be one of " +
      ACTOR_CLASSES.join("/"));
  }
  if ("status" in item &&
      ["open", "decided"].indexOf(item.status) < 0) {
    errors.push(where + ".status must be open or decided");
  }
  if ("deadlineKind" in item &&
      DEADLINE_KINDS.indexOf(item.deadlineKind) < 0) {
    errors.push(where + ".deadlineKind must be one of " +
      DEADLINE_KINDS.join("/"));
  }
  if ("deadlines" in item) {
    if (!Array.isArray(item.deadlines)) {
      errors.push(where + ".deadlines must be an array of dates " +
        "(empty array = explicitly no deadline)");
    } else {
      for (const d of item.deadlines) {
        if (!validDateOrInstant(d)) {
          errors.push(where + ".deadlines entries must be " +
            "YYYY-MM-DD dates or YYYY-MM-DDTHH:MM:SSZ instants");
          break;
        }
      }
      const sorted = item.deadlines.slice().sort();
      if (JSON.stringify(sorted) !==
          JSON.stringify(item.deadlines)) {
        errors.push(where + ".deadlines must be in ascending " +
          "order (earliest decision clock first)");
      }
    }
  }
  if ("deadlinesComplete" in item &&
      typeof item.deadlinesComplete !== "boolean") {
    errors.push(where + ".deadlinesComplete must be a boolean");
  }
  if ("deadlineState" in item &&
      ["future", "past", "none"].indexOf(item.deadlineState) < 0) {
    errors.push(where +
      ".deadlineState must be future, past or none");
  }
  for (const key of ["earliestBound", "latestBound"]) {
    if (key in item && item[key] !== null &&
        !validDateOrInstant(item[key])) {
      errors.push(where + "." + key + " must be a date/instant " +
        "or null (null = explicitly unbounded/unknown)");
    }
  }
  if (validDateOrInstant(item.earliestBound) &&
      validDateOrInstant(item.latestBound) &&
      item.earliestBound > item.latestBound) {
    errors.push(where + " bounds inverted: earliestBound " +
      item.earliestBound + " is after latestBound " +
      item.latestBound);
  }
  if ("affectedCount" in item &&
      (!Number.isInteger(item.affectedCount) ||
       item.affectedCount < 0)) {
    errors.push(where +
      ".affectedCount must be a non-negative integer count");
  }
  for (const key of ["affectedUnit", "consequenceCode"]) {
    if (key in item &&
        (typeof item[key] !== "string" || !SLUG.test(item[key]))) {
      errors.push(where + "." + key +
        " must be a slug code (free text refused)");
    }
  }
  if ("decisionRecordHash" in item &&
      item.decisionRecordHash !== null &&
      (typeof item.decisionRecordHash !== "string" ||
       !HASH.test(item.decisionRecordHash))) {
    errors.push(where + ".decisionRecordHash must be a " +
      "64-hex owner-decision record hash or null");
  }
  if ("decidedAt" in item && item.decidedAt !== null &&
      !validDateOrInstant(item.decidedAt)) {
    errors.push(where + ".decidedAt must be a date/instant or null");
  }
  if ("nextMilestone" in item && item.nextMilestone !== null &&
      (typeof item.nextMilestone !== "string" ||
       !SLUG.test(item.nextMilestone))) {
    errors.push(where + ".nextMilestone must be a slug code " +
      "or null (free text refused)");
  }
  /* Deadline presence and kind must agree, explicitly. */
  if (Array.isArray(item.deadlines) &&
      DEADLINE_KINDS.indexOf(item.deadlineKind) >= 0) {
    if (item.deadlines.length === 0 &&
        item.deadlineKind !== "none") {
      errors.push(where + " has no deadlines but deadlineKind " +
        item.deadlineKind + ": no deadline must be explicit " +
        "(deadlineKind none, empty deadlines)");
    }
    if (item.deadlines.length > 0 &&
        item.deadlineKind === "none") {
      errors.push(where + " lists deadlines but deadlineKind " +
        "none: a deadline cannot be hidden as none");
    }
  }
  /* Actor class rules, independent of the registry so a
   * reclassification attempt fails on its own terms too. */
  if (item.actorClass === "agent-unblocked" &&
      !item.nextMilestone) {
    errors.push(where + " (" + item.id + ") is agent-unblocked " +
      "with no nextMilestone: an agent-unblocked item must name " +
      "its next milestone");
  }
  if ((item.actorClass === "owner-only" ||
       item.actorClass === "time-bound") && item.nextMilestone) {
    errors.push(where + " (" + item.id + ") is " +
      item.actorClass + " but names nextMilestone " +
      item.nextMilestone + ": an agent milestone cannot close " +
      "an owner-only or time-bound item");
  }
  /* Decided requires the owner-decision record, dated. */
  if (item.status === "decided") {
    if (!item.decisionRecordHash) {
      errors.push(where + " (" + item.id + ") is marked decided " +
        "without an owner-decision record hash: decided " +
        "without a hash-bound owner record is refused");
    }
    if (!item.decidedAt) {
      errors.push(where + " (" + item.id + ") is marked decided " +
        "without decidedAt");
    }
  }
  if (item.status === "open" &&
      (item.decisionRecordHash || item.decidedAt)) {
    errors.push(where + " (" + item.id + ") is open but carries " +
      "a decision hash/date: inconsistent, fail closed");
  }
}

function validateLedger(input) {
  const errors = [];
  const base = {
    version: VERSION, ok: false, verdict: "BLOCKED",
    gateA: "BLOCKED", gateB: "FAIL/BLOCKED",
    ratingFrozen: RATING_FROZEN, errors, blockers: [],
    boundsNotForecasts: true,
    note: "counts/metadata-only owner-decision ledger; bounds " +
      "are bounds, not forecasts; no decision is made, nobody " +
      "is contacted, and a consistent ledger is not a gate pass",
  };
  if (!isPlainObject(input)) {
    errors.push("input must be a counts/metadata-only object");
    return base;
  }
  for (const key of Object.keys(input)) {
    if (TOP_FIELDS.indexOf(key) < 0) {
      errors.push("refused field " + key + ": metadata-only " +
        "allowlist (content/label/claim fields are refused, " +
        "value not echoed)");
    }
  }
  for (const key of ["asOf", "counts", "items", "ratingFrozen"]) {
    if (!(key in input)) {
      errors.push("missing required metadata " + key);
    }
  }
  if ("asOf" in input && !validDate(input.asOf)) {
    errors.push("asOf must be a valid YYYY-MM-DD date");
  }
  if ("ratingFrozen" in input &&
      input.ratingFrozen !== RATING_FROZEN) {
    errors.push("ratingFrozen must be " + RATING_FROZEN +
      ": the rating is frozen and never awarded from counts");
  }
  if ("claimedVerdict" in input) {
    if (typeof input.claimedVerdict !== "string" ||
        /PASS/i.test(input.claimedVerdict)) {
      errors.push("claimedVerdict PASS refused: counts/metadata " +
        "can never award a pass (maximum " +
        "COUNTS-CONSISTENT-ONLY, otherwise BLOCKED)");
    }
  }
  if ("items" in input && !Array.isArray(input.items)) {
    errors.push("items must be the ledger item array");
  }
  if (errors.length) return base;

  /* Counts: delegated whole to B51 (partition/cohort/queue
   * arithmetic, content allowlist, blocker naming). */
  if (!isPlainObject(input.counts)) {
    errors.push("counts must be the B51 counts-only object");
    return base;
  }
  if (input.counts.asOf !== input.asOf) {
    errors.push("counts.asOf " + input.counts.asOf +
      " does not equal ledger asOf " + input.asOf +
      ": one snapshot date, fail closed");
  }
  const cross = b51.crossCheckGateB(input.counts);
  if (!cross.ok) {
    for (const e of cross.errors) {
      errors.push("B51 counts cross-check refused: " + e);
    }
  }

  /* Items: shape, then registry identity, then cross-rules. */
  const seen = {};
  input.items.forEach((item, i) =>
    checkItemShape(item, i, errors));
  for (const item of input.items) {
    if (!isPlainObject(item) || typeof item.id !== "string") {
      continue;
    }
    if (seen[item.id]) {
      errors.push("duplicate ledger item " + item.id);
    }
    seen[item.id] = true;
    const reg = REGISTRY_BY_ID[item.id];
    if (!reg) {
      errors.push("unknown ledger item " + item.id +
        ": not in the B52 registry (items cannot be invented " +
        "or renamed)");
      continue;
    }
    const pin = (field, supplied, expected) => {
      if (JSON.stringify(supplied) !== JSON.stringify(expected)) {
        errors.push(item.id + "." + field + " drifted from the " +
          "registry: supplied " + JSON.stringify(supplied) +
          ", registry " + JSON.stringify(expected) +
          " (fail closed, never repaired)");
      }
    };
    pin("gateBBlockerId", item.gateBBlockerId, reg.gateBBlockerId);
    pin("actorClass", item.actorClass, reg.actorClass);
    pin("deadlineKind", item.deadlineKind, reg.deadlineKind);
    pin("deadlines", item.deadlines, reg.deadlines);
    pin("deadlinesComplete", item.deadlinesComplete,
      reg.deadlinesComplete);
    pin("earliestBound", item.earliestBound, reg.earliestBound);
    pin("latestBound", item.latestBound, reg.latestBound);
    pin("affectedUnit", item.affectedUnit, reg.affectedUnit);
    pin("consequenceCode", item.consequenceCode,
      reg.consequenceCode);
    if (cross.ok) {
      const expected = reg.pinnedAffectedCount !== null
        ? reg.pinnedAffectedCount
        : derivedAffected(reg.id, input.counts);
      if (item.affectedCount !== expected) {
        errors.push(item.id + ".affectedCount inconsistent: " +
          "supplied " + item.affectedCount + ", cross-checked " +
          expected + " from the counts/registry (fail closed)");
      }
    }
    /* Deadline state is derived, never asserted. */
    const derivedState = deadlineStateAt(item, input.asOf);
    if (item.deadlineState !== derivedState) {
      errors.push(item.id + ".deadlineState presented as " +
        item.deadlineState + " but the earliest deadline " +
        (item.deadlines && item.deadlines[0]) + " is " +
        derivedState + " at asOf " + input.asOf +
        ": a deadline in the past cannot be presented as future");
    }
    /* A recorded decision must predate its deadline and asOf. */
    if (item.status === "decided" && item.decidedAt) {
      if (item.decidedAt.slice(0, 10) > input.asOf) {
        errors.push(item.id + ".decidedAt " + item.decidedAt +
          " is after asOf " + input.asOf +
          ": a future-dated decision record is refused");
      }
      if (item.deadlines && item.deadlines.length) {
        const first = item.deadlines[0];
        const late = item.deadlineKind === "before-date"
          ? item.decidedAt.slice(0, 10) > first
          : (item.decidedAt.length === 10
              ? item.decidedAt + "T00:00:00Z"
              : item.decidedAt) >= first;
        if (late) {
          errors.push(item.id + ".decidedAt " + item.decidedAt +
            " is not before its deadline " + first +
            ": a post-deadline decision cannot revive the " +
            "expired option");
        }
      }
    }
  }
  for (const reg of REGISTRY) {
    if (!seen[reg.id]) {
      errors.push("missing ledger item " + reg.id +
        ": every Gate B blocker and owner item must be carried, " +
        "none silently dropped");
    }
  }
  if (input.items.length !== REGISTRY.length) {
    errors.push("ledger carries " + input.items.length +
      " items, registry has " + REGISTRY.length);
  }

  /* Cross-rules: counts that cleared an owner blocker without a
   * recorded owner decision are an unrecorded decision. The
   * converse is not an error: an exclusion decision leaves the
   * flagged/seed counts in the partition, and a labeller route/
   * pay decision precedes anyone being secured. */
  if (cross.ok) {
    const byId = {};
    for (const item of input.items) {
      if (isPlainObject(item)) byId[item.id] = item;
    }
    const cleared = (id, condition, what) => {
      if (byId[id] && byId[id].status === "open" && condition) {
        errors.push(id + " is open but the counts show " + what +
          ": cleared without a recorded owner decision, " +
          "fail closed");
      }
    };
    cleared("flagged-records-earn-no-gate-n",
      input.counts.b49.flagged === 0, "flagged = 0");
    cleared("refused-seeds-earn-no-gate-n",
      input.counts.b49.refusedSeeds === 0, "refusedSeeds = 0");
    cleared("labellers-unsecured",
      input.counts.labellers.secured === true,
      "labellers secured");
    cleared("queue-ds08-escalated",
      input.counts.a88.pending < input.counts.a88.threshold,
      "queue below the DS-08 threshold");
    /* Every blocker B51 names must be mapped in the ledger. */
    for (const blocker of cross.blockers) {
      const mapped = input.items.some(item =>
        isPlainObject(item) &&
        item.gateBBlockerId === blocker.id);
      if (!mapped) {
        errors.push("Gate B blocker " + blocker.id +
          " named by B51 is not mapped to any ledger item");
      }
    }
  }
  if (errors.length) return base;

  const activeBlockerIds = cross.blockers.map(b => b.id);
  const items = input.items.map(item => {
    const reg = REGISTRY_BY_ID[item.id];
    const state = deadlineStateAt(item, input.asOf);
    return Object.assign({}, item, {
      consequence: reg.consequence,
      blockerActive: item.gateBBlockerId !== null &&
        activeBlockerIds.indexOf(item.gateBBlockerId) >= 0,
      expired: item.status === "open" && state === "past",
      daysToEarliestDeadline: item.deadlines.length
        ? daysBetween(input.asOf, item.deadlines[0]) : null,
      daysToEarliestBound: item.earliestBound
        ? daysBetween(input.asOf, item.earliestBound) : null,
      boundNotForecast: item.earliestBound !== null ||
        item.latestBound !== null,
    });
  });
  const open = items.filter(i => i.status === "open");
  const gateAIds = ["a6-route-react418", "a7-ledger-anchoring",
    "a8-physical-uat", "a59-browser-download"];
  const gateAOpen = items.filter(i =>
    gateAIds.indexOf(i.id) >= 0 && i.status === "open");
  /* Time-bound items are never "decided": they stop blocking
   * when the counts clear their blocker, not by a decision
   * record. Owner-only/agent-unblocked items block while open. */
  const blockingOpen = open.filter(i =>
    i.actorClass !== "time-bound" || i.blockerActive);
  const verdict = blockingOpen.length === 0 &&
      activeBlockerIds.length === 0
    ? "COUNTS-CONSISTENT-ONLY" : "BLOCKED";
  if ("claimedVerdict" in input &&
      input.claimedVerdict !== verdict) {
    errors.push("claimedVerdict " + input.claimedVerdict +
      " does not equal the derived verdict " + verdict);
    return base;
  }
  const withDeadline = items.filter(i => i.deadlines.length);
  const nextDeadline = withDeadline
    .filter(i => i.status === "open" &&
      i.deadlineState === "future")
    .sort((a, b) =>
      a.deadlines[0] < b.deadlines[0] ? -1 : 1)[0] || null;

  return Object.assign({}, base, {
    ok: true, errors: [], verdict,
    gateA: gateAOpen.length ? "BLOCKED"
      : "COUNTS-CONSISTENT-ONLY",
    gateB: cross.gateB,
    asOf: input.asOf,
    summary: {
      totalItems: items.length,
      ownerOnly: items.filter(i =>
        i.actorClass === "owner-only").length,
      agentUnblocked: items.filter(i =>
        i.actorClass === "agent-unblocked").length,
      timeBound: items.filter(i =>
        i.actorClass === "time-bound").length,
      open: open.length,
      decided: items.length - open.length,
      withDeadline: withDeadline.length,
      explicitlyNoDeadline: items.length - withDeadline.length,
      expiredOpen: items.filter(i => i.expired).length,
      gateBBlockersActive: activeBlockerIds.length,
      gateAItemsOpen: gateAOpen.length,
      nextDeadline: nextDeadline ? {
        itemId: nextDeadline.id,
        deadline: nextDeadline.deadlines[0],
        deadlineKind: nextDeadline.deadlineKind,
        daysFromAsOf: nextDeadline.daysToEarliestDeadline,
      } : null,
    },
    counts: cross.crossChecked,
    gateBBlockers: cross.blockers,
    items,
    blockers: blockingOpen.map(i => ({
      id: i.id, actorClass: i.actorClass,
      deadlineState: i.deadlineState,
      earliestDeadline: i.deadlines[0] || null,
      earliestBound: i.earliestBound,
      consequenceCode: i.consequenceCode,
    })),
  });
}

module.exports = { VERSION, RATING_FROZEN, REGISTRY,
  CANONICAL_LEDGER, validateLedger };

/* CLI (offline, reads only the named ledger file, writes
 * nothing):
 *   node tools/owner-decision-ledger.js canonical
 *   node tools/owner-decision-ledger.js check <ledger.json>
 * Exit 0 = ledger consistent (the verdict in the output may
 * still be BLOCKED -- exit 0 is never a gate pass); 1 =
 * refused/inconsistent; 2 = usage/parse. */
if (require.main === module) {
  const fs = require("node:fs");
  const args = process.argv.slice(2);
  let parsed = null;
  if (args.length === 1 && args[0] === "canonical") {
    parsed = CANONICAL_LEDGER;
  } else if (args.length === 2 && args[0] === "check") {
    try {
      parsed = JSON.parse(fs.readFileSync(args[1], "utf8"));
    } catch (e) {
      console.error("cannot read/parse " + args[1] + ": " +
        e.message);
      process.exit(2);
    }
  } else {
    console.error("usage: node tools/owner-decision-ledger.js " +
      "canonical | check <ledger.json>");
    process.exit(2);
  }
  const out = validateLedger(parsed);
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  process.exit(out.ok ? 0 : 1);
}
