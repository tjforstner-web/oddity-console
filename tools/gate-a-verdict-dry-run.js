"use strict";
/* ApexVoidX B66: synthetic Gate A verdict-computation dry run.
 *
 * Why: B65 rehearsed combining five sealed Gate B evidence
 * summaries into one verdict. Gate A (Product & Integration)
 * had no equivalent rehearsal, yet its real verdict is the
 * subtler one: CONDITIONAL FAIL. The product/audit legs are
 * same-model IMPLEMENTED-UNVERIFIED and six owner-decision
 * legs are open, so a combiner that averages legs, ignores a
 * missing leg, treats counts alone as a pass, accepts a
 * weakened bar, or lets strong audit counts compensate an
 * unmade owner decision would corrupt a real read. This
 * combiner is fail-closed and NON-COMPENSATORY: every leg
 * must independently meet its bar. Any leg FAIL =>
 * FAIL/BLOCKED; no failure but any leg BLOCKED =>
 * CONDITIONAL FAIL naming every blocker; only an all-legs-met
 * synthetic record reaches SYNTHETIC-ALL-LEGS-MET, which is
 * still not a gate pass.
 *
 * Legs (11 = 5 evidence + 6 owner-decision, each named):
 * evidence — releaseAuditSuite, frontDoorIdentity,
 * offlineServiceWorker, securityCsp,
 * accessibilityStaticAudits; owner — ownerA6ReactRoutes
 * (A6 React #418/duplicate routes), ownerA7LedgerAnchoring
 * (A7 ledger anchoring), ownerA8PhysicalUat (A8 physical
 * UAT), ownerA59BrowserDownload (A59 browser-download
 * approval), ownerRemoteConfirm (remote-confirm unverified),
 * ownerDeployGoNoGo (deploy go/no-go, owner's alone).
 *
 * Real state, unchanged (counts/hashes only — no claim or
 * cohort content opened or inspected): branch at 39251db,
 * suite 1630/1630 integrated and release-audit PASS with
 * 0 findings as documented for A135/A136/B65, 21 site pages,
 * 6 A6 duplicate-route pairs; A6/A7 owner decisions pending,
 * A8 physical UAT not owner-confirmed, A59 live browser run
 * blocked on browser-download approval (0 assertions run),
 * remote-confirm UNVERIFIED (strict checking not bypassed),
 * deploy go/no-go not given (silence is not go). Rating
 * 3.8/5 frozen, frozen grader untouched, production
 * untouched, nothing deployed/published/pushed.
 * realStateRecord() encodes exactly those counts; because
 * the combiner is supplied counts without sealed evidence
 * hashes for the evidence legs and no owner decision hashes,
 * every leg is BLOCKED (counts alone never pass), no leg
 * FAILs, and the verdict is CONDITIONAL FAIL with all
 * blockers named. That is the honest shape of Gate A today:
 * conditional, not passed, not hard-failed.
 *
 * Input discipline mirrors B65: sealed counts/hashes-only
 * summaries; every field allowlisted; content-bearing fields
 * refused whole, value never echoed. Bars weaker than the
 * frozen floors/ceilings below are refused even resealed.
 * Partitions must reconcile exactly (passed + failed =
 * total; checks passed <= checks total; approvals recorded
 * <= approvals required) — selective exclusion fails the
 * leg. Claimed metrics/verdict disagreeing with
 * recomputation yield FAIL-DISCREPANCY with both numbers.
 * The deploy leg's goHash binds bars + every other leg hash,
 * so a post-hoc edit under a stale go fails; the remote leg
 * requires remote and candidate head hashes to match.
 *
 * Honesty pins: verdict vocabulary capped SYNTHETIC-ONLY
 * (gateVerdict at best SYNTHETIC-ALL-LEGS-MET); verified,
 * gatePass, ratingChange and deployAuthorized pinned false
 * in every output, however strong the synthetic legs. Input
 * claiming any of them, or a PASS/VERIFIED verdict, is
 * refused. Synthetic results never move the rating, never
 * authorize a deploy and never mark anything VERIFIED.
 * Same-model work is IMPLEMENTED-UNVERIFIED. */

const hal = require("../site/assets/human-audit-labelling.js");
const ce = require("../site/assets/competitive-engine.js");

const VERSION = "gate-a-verdict-dry-run-v1-2026-12-28";
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B66): leg summaries and numbers are " +
  "generated in-code (real-state summary carries documented " +
  "counts only). This validates Gate A verdict combination " +
  "only — it is not VERIFIED, not a Gate A pass, not a " +
  "deploy authorization and not a rating input (rating " +
  "3.8/5 frozen). Real state unchanged: Gate A CONDITIONAL " +
  "FAIL — A6/A7/A8/A59/remote-confirm/deploy owner legs " +
  "open, evidence legs same-model IMPLEMENTED-UNVERIFIED, " +
  "nothing deployed/published/pushed.";
const EVIDENCE_LEGS = ["releaseAuditSuite", "frontDoorIdentity",
  "offlineServiceWorker", "securityCsp",
  "accessibilityStaticAudits"];
const OWNER_LEGS = ["ownerA6ReactRoutes",
  "ownerA7LedgerAnchoring", "ownerA8PhysicalUat",
  "ownerA59BrowserDownload", "ownerRemoteConfirm",
  "ownerDeployGoNoGo"];
const LEGS = EVIDENCE_LEGS.concat(OWNER_LEGS);
const OWNER_INFO = Object.freeze({
  ownerA6ReactRoutes: "A6 legacy React #418 / duplicate " +
    "routes: owner route decision pending (static " +
    "replacement or documented acceptance; compiled routes " +
    "never hand-edited)",
  ownerA7LedgerAnchoring: "A7 external ledger anchoring: " +
    "owner method decision pending; no anchoring performed " +
    "(unkeyed hashes alone cannot prove originality)",
  ownerA8PhysicalUat: "A8 physical-device UAT " +
    "(phone/Chrome/Edge): not owner-confirmed on real " +
    "devices; headless/static checks are not a substitute",
  ownerA59BrowserDownload: "A59 browser-download approval: " +
    "live browser verification blocked on approval; " +
    "0 assertions run, no browser pass claimed",
  ownerRemoteConfirm: "remote-confirm UNVERIFIED: remote " +
    "head not confirmed (strict checking not bypassed); " +
    "remote-confirm is a hard pre-deploy gate",
  ownerDeployGoNoGo: "deploy go/no-go: owner decision " +
    "pending; silence is not go and no exact successor " +
    "commit has been named by the owner",
});
const DECISION_STATES = ["synthetic-owner-approved",
  "pending-owner", "blocked-approval", "unverified",
  "not-authorized"];
/* Frozen rehearsal bars at 39251db (suite 1630/1630, 21
 * pages, 6 named owner legs): stricter allowed, weaker
 * refused even resealed. Min bars are floors; max bars are
 * ceilings, so weakening a max bar means raising it. These
 * are rehearsal bars, not owner-approved Gate A bars. */
const MIN_BAR_FLOORS = Object.freeze({
  suitePassMin: 1630, releaseAuditChecksMin: 20,
  frontDoorChecksMin: 4, offlineChecksMin: 4,
  securityChecksMin: 4, securityCspPagesMin: 21,
  accessibilityChecksMin: 4, accessibilityPagesMin: 21,
  ownerLegsRequired: 6,
});
const MAX_BAR_CEILINGS = Object.freeze({
  auditFindingsMax: 0, tokenBeforeIdentityMax: 0,
  precacheMissingMax: 0, unsafeDirectivesMax: 0,
});
const DEFAULT_BARS = Object.freeze(Object.assign({},
  MIN_BAR_FLOORS, MAX_BAR_CEILINGS));
const CONTENT_FIELDS = ["claim", "claims", "proposition",
  "passage", "passages", "text", "rationale", "evidence",
  "url", "queue", "cohortCases", "grade", "grades", "score",
  "scores", "gold", "outcome", "name", "ownerName", "path",
  "routes", "device", "screenshot", "html", "copy"];
const HONESTY_CLAIMS = ["verified", "gatePass",
  "ratingChange", "deployAuthorized", "ownerApproved",
  "physicalUatDone", "remoteConfirmed", "anchoringDone",
  "independenceProven"];
const GATE_VERDICTS = ["SYNTHETIC-ALL-LEGS-MET",
  "CONDITIONAL FAIL", "FAIL/BLOCKED"];

function fail(msg) { throw new Error(msg); }
function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function hashOf(tag, value) {
  return ce.sha256Hex(VERSION + ":" + tag + ":" + hal.canonical(value));
}
function isHash(v) {
  return typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
}
function allowlist(obj, allowed, what) {
  if (!plainObject(obj)) fail(what + " must be an object");
  for (const k of Object.keys(obj)) {
    if (CONTENT_FIELDS.indexOf(k) >= 0)
      fail("refused content-bearing field '" + k + "' in " + what +
        ": verdict inputs carry sealed counts/hashes only, " +
        "never claim, page, route or owner material");
    if (HONESTY_CLAIMS.indexOf(k) >= 0 && obj[k] === true)
      fail("refused honesty claim '" + k + ": true' in " + what +
        ": a synthetic dry run is never verified, a gate " +
        "pass, a deploy authorization or a rating change");
    if (allowed.indexOf(k) < 0)
      fail("refused unknown field '" + k + "' in " + what +
        ": allowlist is " + allowed.join(", "));
  }
  for (const k of allowed)
    if (!(k in obj)) fail(what + " missing required field: " + k);
}
function countOrNull(v, what) {
  if (v !== null && (!Number.isInteger(v) || v < 0))
    fail(what + " must be a non-negative integer count or null");
  return v;
}
function hashOrNull(v, what) {
  if (v !== null && !isHash(v))
    fail(what + " must be sha256 hex or null");
  return v;
}
function boolOrNull(v, what) {
  if (v !== null && typeof v !== "boolean")
    fail(what + " must be boolean or null");
  return v;
}
function validateLeg(name, leg, fields, countFields,
    hashFields, boolFields) {
  allowlist(leg, fields.concat(["legHash"]), name + " leg");
  for (const f of countFields) countOrNull(leg[f], name + "." + f);
  for (const f of hashFields) hashOrNull(leg[f], name + "." + f);
  for (const f of boolFields || []) boolOrNull(leg[f], name + "." + f);
}

/* ---- Sealing / deploy-go binding ---- */
function sealLeg(leg) {
  if (leg === null) return null;
  const l = clone(leg);
  delete l.legHash;
  l.legHash = hashOf("leg", l);
  return l;
}
/* The deploy go binds bars + every other leg's hash, so an
 * edit after a synthetic go, resealed leg but stale go, is
 * caught. A consistent rewrite replacing the go too is
 * undetectable inside one record — that is what the real
 * owner go naming an exact commit exists to prevent. */
function goHashFor(bars, legs) {
  return hashOf("deploy-go", { bars,
    legHashes: LEGS.filter(k => k !== "ownerDeployGoNoGo")
      .map(k => legs[k] ? legs[k].legHash : null) });
}
function resealAll(record) {
  for (const k of LEGS)
    if (record.legs[k]) record.legs[k] = sealLeg(record.legs[k]);
  const deploy = record.legs.ownerDeployGoNoGo;
  if (deploy && deploy.goHash !== null) {
    deploy.goHash = goHashFor(record.bars, record.legs);
    record.legs.ownerDeployGoNoGo = sealLeg(deploy);
  }
  return record;
}

/* ---- Synthetic builders ---- */
function syntheticHash(tag) { return hashOf("synthetic", tag); }
function ownerLeg(tag, extra) {
  return Object.assign({
    decisionState: "synthetic-owner-approved",
    approvalsRecorded: 1, approvalsRequired: 1,
    unresolvedCount: 0, claimedApprovalsRecorded: 1,
    decisionHash: syntheticHash(tag + "-decision"),
    evidenceHash: syntheticHash(tag + "-evidence"),
  }, extra || {});
}
/* Hand-verified full-pass fixture:
 * legs 11 = 5 evidence + 6 owner. Suite 1630 passed +
 * 0 failed = 1630 total (>= suitePassMin 1630); release
 * audit 24 checks (>= 20), 0 findings, 12 known-legacy pins
 * (pins are exact known defects, not findings). Front door
 * 4/4 identity checks, 0 token mentions before identity,
 * 2 domain shells. Offline 4/4 checks, precache 40 entries
 * 0 missing, SW registered. Security 4/4 checks, CSP on
 * 21/21 pages, 0 unsafe directives, 0 secret findings.
 * Accessibility/static 4/4 checks over 21 pages, 0 unpinned
 * findings, 12 known-legacy pins. Each owner leg 1/1
 * approvals, 0 unresolved, decision + evidence hashes
 * present; remote head hash = candidate head hash; deploy
 * goHash binds bars + the other 10 leg hashes. */
function buildRecord(spec) {
  spec = spec || {};
  const bars = Object.assign({}, DEFAULT_BARS, spec.bars || {});
  const candidateHeadHash = syntheticHash("candidate-head");
  const legs = {
    releaseAuditSuite: {
      testsPassed: 1630, testsFailed: 0, testsTotal: 1630,
      auditChecks: 24, auditFindings: 0, knownLegacyPins: 12,
      claimedTestsPassed: 1630,
      evidenceHash: syntheticHash("release-audit-evidence"),
    },
    frontDoorIdentity: {
      checksPassed: 4, checksTotal: 4,
      tokenMentionsBeforeIdentity: 0, domainShells: 2,
      claimedChecksPassed: 4,
      evidenceHash: syntheticHash("front-door-evidence"),
    },
    offlineServiceWorker: {
      checksPassed: 4, checksTotal: 4, precacheEntries: 40,
      precacheMissing: 0, swRegistered: true,
      claimedChecksPassed: 4,
      evidenceHash: syntheticHash("offline-evidence"),
    },
    securityCsp: {
      checksPassed: 4, checksTotal: 4, cspPages: 21,
      cspPagesTotal: 21, unsafeDirectives: 0,
      secretFindings: 0, claimedChecksPassed: 4,
      evidenceHash: syntheticHash("security-evidence"),
    },
    accessibilityStaticAudits: {
      checksPassed: 4, checksTotal: 4, pagesAudited: 21,
      findings: 0, knownLegacyPins: 12,
      claimedChecksPassed: 4,
      evidenceHash: syntheticHash("accessibility-evidence"),
    },
    ownerA6ReactRoutes: ownerLeg("a6"),
    ownerA7LedgerAnchoring: ownerLeg("a7"),
    ownerA8PhysicalUat: ownerLeg("a8"),
    ownerA59BrowserDownload: ownerLeg("a59"),
    ownerRemoteConfirm: ownerLeg("remote", {
      remoteHeadHash: candidateHeadHash,
      candidateHeadHash,
    }),
    ownerDeployGoNoGo: ownerLeg("deploy", { goHash: null }),
  };
  for (const k of LEGS) {
    if (spec.legs && k in spec.legs) {
      if (spec.legs[k] === null) legs[k] = null;
      else Object.assign(legs[k], spec.legs[k]);
    }
    if (legs[k]) legs[k] = sealLeg(legs[k]);
  }
  const deploy = legs.ownerDeployGoNoGo;
  if (deploy && deploy.goHash === null &&
      deploy.decisionState === "synthetic-owner-approved") {
    deploy.goHash = goHashFor(bars, legs);
    legs.ownerDeployGoNoGo = sealLeg(deploy);
  }
  return {
    kind: "apexvoidx-gate-a-verdict", version: VERSION,
    synthetic: true, bars, legs,
    claimedGateVerdict: spec.claimedGateVerdict || null,
    asOf: "2026-12-28T12:00:00Z",
  };
}
/* Real state, documented counts only: evidence legs carry
 * counts without sealed evidence hashes (counts alone never
 * pass); owner legs carry their open states with 0/1
 * approvals and unresolved counts (A6 6 duplicate pairs,
 * A8 3 device classes phone/Chrome/Edge, A7/A59/remote/
 * deploy 1 open decision each). No leg FAILs, so the
 * combiner returns CONDITIONAL FAIL naming all blockers. */
function realStateRecord() {
  const open = (state, unresolvedCount, extra) =>
    Object.assign({
      decisionState: state, approvalsRecorded: 0,
      approvalsRequired: 1, unresolvedCount,
      claimedApprovalsRecorded: 0, decisionHash: null,
      evidenceHash: null,
    }, extra || {});
  return buildRecord({
    claimedGateVerdict: "CONDITIONAL FAIL",
    legs: {
      releaseAuditSuite: {
        testsPassed: 1630, testsFailed: 0, testsTotal: 1630,
        auditChecks: null, auditFindings: 0,
        knownLegacyPins: null, claimedTestsPassed: 1630,
        evidenceHash: null,
      },
      frontDoorIdentity: {
        checksPassed: null, checksTotal: null,
        tokenMentionsBeforeIdentity: null, domainShells: 2,
        claimedChecksPassed: null, evidenceHash: null,
      },
      offlineServiceWorker: {
        checksPassed: null, checksTotal: null,
        precacheEntries: null, precacheMissing: null,
        swRegistered: null, claimedChecksPassed: null,
        evidenceHash: null,
      },
      securityCsp: {
        checksPassed: null, checksTotal: null, cspPages: 21,
        cspPagesTotal: 21, unsafeDirectives: null,
        secretFindings: null, claimedChecksPassed: null,
        evidenceHash: null,
      },
      accessibilityStaticAudits: {
        checksPassed: null, checksTotal: null,
        pagesAudited: 21, findings: null,
        knownLegacyPins: null, claimedChecksPassed: null,
        evidenceHash: null,
      },
      ownerA6ReactRoutes: open("pending-owner", 6),
      ownerA7LedgerAnchoring: open("pending-owner", 1),
      ownerA8PhysicalUat: open("not-authorized", 3),
      ownerA59BrowserDownload: open("blocked-approval", 1),
      ownerRemoteConfirm: open("unverified", 1, {
        remoteHeadHash: null, candidateHeadHash: null }),
      ownerDeployGoNoGo: open("pending-owner", 1,
        { goHash: null }),
    },
  });
}

/* ---- Leg evaluators: PASS-SYNTHETIC | FAIL | BLOCKED ---- */
function legResult(status, reasons, metrics) {
  return { status, reasons, metrics: metrics || {} };
}
function finish(reasons, blocked, metrics) {
  if (reasons.length) return legResult("FAIL",
    reasons.concat(blocked), metrics);
  if (blocked.length) return legResult("BLOCKED", blocked, metrics);
  return legResult("PASS-SYNTHETIC", [], metrics);
}
function missingFields(leg, fields) {
  return fields.filter(f => leg[f] === null);
}
function countsAlone(name, leg, need, blocked) {
  const missing = missingFields(leg, need);
  if (missing.length)
    blocked.push("counts alone never pass: " + name +
      " missing " + missing.join(", ") +
      " (no sealed evidence supplied to the combiner; " +
      "same-model IMPLEMENTED-UNVERIFIED is not a pass)");
  return missing;
}
function claimedCheck(leg, claimedField, actualField, metrics,
    reasons) {
  const discrepancies = [];
  if (leg[claimedField] !== null &&
      leg[claimedField] !== leg[actualField]) {
    discrepancies.push({ metric: actualField,
      claimed: leg[claimedField],
      recomputed: leg[actualField] });
    reasons.push("claimed " + actualField + " " +
      leg[claimedField] + " disagrees with recomputation " +
      leg[actualField]);
  }
  metrics.discrepancies = discrepancies;
}
function checksPartition(name, leg, minBar, reasons, blocked) {
  if (leg.checksPassed !== null && leg.checksTotal !== null) {
    if (leg.checksPassed > leg.checksTotal)
      reasons.push("partition does not reconcile: " + name +
        " checksPassed " + leg.checksPassed +
        " exceeds checksTotal " + leg.checksTotal +
        " (selective exclusion)");
    else if (leg.checksPassed < leg.checksTotal)
      reasons.push(name + " checks " + leg.checksPassed + "/" +
        leg.checksTotal + " did not all pass");
    if (leg.checksTotal < minBar)
      blocked.push(name + " checksTotal " + leg.checksTotal +
        " below frozen bar " + minBar +
        " (audit scope incomplete)");
  }
}
function evalReleaseAuditSuite(leg, bars) {
  validateLeg("releaseAuditSuite", leg,
    ["testsPassed", "testsFailed", "testsTotal", "auditChecks",
     "auditFindings", "knownLegacyPins", "claimedTestsPassed",
     "evidenceHash"],
    ["testsPassed", "testsFailed", "testsTotal", "auditChecks",
     "auditFindings", "knownLegacyPins", "claimedTestsPassed"],
    ["evidenceHash"]);
  const reasons = [], blocked = [], metrics = {
    testsPassed: leg.testsPassed, testsFailed: leg.testsFailed,
    testsTotal: leg.testsTotal, auditChecks: leg.auditChecks,
    auditFindings: leg.auditFindings,
    knownLegacyPins: leg.knownLegacyPins };
  if (leg.testsPassed !== null && leg.testsFailed !== null &&
      leg.testsTotal !== null &&
      leg.testsPassed + leg.testsFailed !== leg.testsTotal)
    reasons.push("partition does not reconcile: testsPassed " +
      leg.testsPassed + " + testsFailed " + leg.testsFailed +
      " != testsTotal " + leg.testsTotal +
      " (selective exclusion)");
  if (leg.testsFailed !== null && leg.testsFailed > 0)
    reasons.push("suite has " + leg.testsFailed +
      " failing tests (a green count cannot compensate)");
  if (leg.auditFindings !== null &&
      leg.auditFindings > bars.auditFindingsMax)
    reasons.push("release-audit findings " + leg.auditFindings +
      " above auditFindingsMax " + bars.auditFindingsMax);
  if (leg.testsPassed !== null &&
      leg.testsPassed < bars.suitePassMin)
    blocked.push("testsPassed " + leg.testsPassed +
      " below suitePassMin " + bars.suitePassMin);
  if (leg.auditChecks !== null &&
      leg.auditChecks < bars.releaseAuditChecksMin)
    blocked.push("auditChecks " + leg.auditChecks +
      " below releaseAuditChecksMin " +
      bars.releaseAuditChecksMin + " (audit scope incomplete)");
  claimedCheck(leg, "claimedTestsPassed", "testsPassed",
    metrics, reasons);
  countsAlone("releaseAuditSuite", leg,
    ["testsPassed", "testsFailed", "testsTotal", "auditChecks",
     "auditFindings", "knownLegacyPins", "evidenceHash"],
    blocked);
  return finish(reasons, blocked, metrics);
}
function evalFrontDoorIdentity(leg, bars) {
  validateLeg("frontDoorIdentity", leg,
    ["checksPassed", "checksTotal",
     "tokenMentionsBeforeIdentity", "domainShells",
     "claimedChecksPassed", "evidenceHash"],
    ["checksPassed", "checksTotal",
     "tokenMentionsBeforeIdentity", "domainShells",
     "claimedChecksPassed"],
    ["evidenceHash"]);
  const reasons = [], blocked = [], metrics = {
    checksPassed: leg.checksPassed,
    checksTotal: leg.checksTotal,
    tokenMentionsBeforeIdentity:
      leg.tokenMentionsBeforeIdentity,
    domainShells: leg.domainShells };
  checksPartition("frontDoorIdentity", leg,
    bars.frontDoorChecksMin, reasons, blocked);
  if (leg.tokenMentionsBeforeIdentity !== null &&
      leg.tokenMentionsBeforeIdentity >
        bars.tokenBeforeIdentityMax)
    reasons.push("token mentions before platform identity " +
      leg.tokenMentionsBeforeIdentity +
      " above tokenBeforeIdentityMax " +
      bars.tokenBeforeIdentityMax +
      " (front door must read platform identity first)");
  if (leg.domainShells !== null && leg.domainShells < 2)
    blocked.push("domainShells " + leg.domainShells +
      " below 2 (domains + domains/crypto shells)");
  claimedCheck(leg, "claimedChecksPassed", "checksPassed",
    metrics, reasons);
  countsAlone("frontDoorIdentity", leg,
    ["checksPassed", "checksTotal",
     "tokenMentionsBeforeIdentity", "domainShells",
     "evidenceHash"], blocked);
  return finish(reasons, blocked, metrics);
}
function evalOfflineServiceWorker(leg, bars) {
  validateLeg("offlineServiceWorker", leg,
    ["checksPassed", "checksTotal", "precacheEntries",
     "precacheMissing", "swRegistered", "claimedChecksPassed",
     "evidenceHash"],
    ["checksPassed", "checksTotal", "precacheEntries",
     "precacheMissing", "claimedChecksPassed"],
    ["evidenceHash"], ["swRegistered"]);
  const reasons = [], blocked = [], metrics = {
    checksPassed: leg.checksPassed,
    checksTotal: leg.checksTotal,
    precacheEntries: leg.precacheEntries,
    precacheMissing: leg.precacheMissing,
    swRegistered: leg.swRegistered };
  checksPartition("offlineServiceWorker", leg,
    bars.offlineChecksMin, reasons, blocked);
  if (leg.precacheMissing !== null &&
      leg.precacheMissing > bars.precacheMissingMax)
    reasons.push("precache missing entries " +
      leg.precacheMissing + " above precacheMissingMax " +
      bars.precacheMissingMax);
  if (leg.swRegistered === false)
    reasons.push("service worker not registered " +
      "(offline shell cannot be claimed)");
  claimedCheck(leg, "claimedChecksPassed", "checksPassed",
    metrics, reasons);
  countsAlone("offlineServiceWorker", leg,
    ["checksPassed", "checksTotal", "precacheEntries",
     "precacheMissing", "swRegistered", "evidenceHash"],
    blocked);
  return finish(reasons, blocked, metrics);
}
function evalSecurityCsp(leg, bars) {
  validateLeg("securityCsp", leg,
    ["checksPassed", "checksTotal", "cspPages",
     "cspPagesTotal", "unsafeDirectives", "secretFindings",
     "claimedChecksPassed", "evidenceHash"],
    ["checksPassed", "checksTotal", "cspPages",
     "cspPagesTotal", "unsafeDirectives", "secretFindings",
     "claimedChecksPassed"],
    ["evidenceHash"]);
  const reasons = [], blocked = [], metrics = {
    checksPassed: leg.checksPassed,
    checksTotal: leg.checksTotal, cspPages: leg.cspPages,
    cspPagesTotal: leg.cspPagesTotal,
    unsafeDirectives: leg.unsafeDirectives,
    secretFindings: leg.secretFindings };
  checksPartition("securityCsp", leg, bars.securityChecksMin,
    reasons, blocked);
  if (leg.cspPages !== null && leg.cspPagesTotal !== null) {
    if (leg.cspPages > leg.cspPagesTotal)
      reasons.push("partition does not reconcile: cspPages " +
        leg.cspPages + " exceeds cspPagesTotal " +
        leg.cspPagesTotal + " (selective exclusion)");
    else if (leg.cspPages < leg.cspPagesTotal)
      reasons.push("CSP present on " + leg.cspPages + "/" +
        leg.cspPagesTotal + " pages (every page required)");
    if (leg.cspPagesTotal < bars.securityCspPagesMin)
      blocked.push("cspPagesTotal " + leg.cspPagesTotal +
        " below securityCspPagesMin " +
        bars.securityCspPagesMin + " (page scope incomplete)");
  }
  if (leg.unsafeDirectives !== null &&
      leg.unsafeDirectives > bars.unsafeDirectivesMax)
    reasons.push("unsafe CSP directives " +
      leg.unsafeDirectives + " above unsafeDirectivesMax " +
      bars.unsafeDirectivesMax);
  if (leg.secretFindings !== null && leg.secretFindings > 0)
    reasons.push("secret findings " + leg.secretFindings +
      " in shipped tree (values never echoed)");
  claimedCheck(leg, "claimedChecksPassed", "checksPassed",
    metrics, reasons);
  countsAlone("securityCsp", leg,
    ["checksPassed", "checksTotal", "cspPages",
     "cspPagesTotal", "unsafeDirectives", "secretFindings",
     "evidenceHash"], blocked);
  return finish(reasons, blocked, metrics);
}
function evalAccessibilityStaticAudits(leg, bars) {
  validateLeg("accessibilityStaticAudits", leg,
    ["checksPassed", "checksTotal", "pagesAudited",
     "findings", "knownLegacyPins", "claimedChecksPassed",
     "evidenceHash"],
    ["checksPassed", "checksTotal", "pagesAudited",
     "findings", "knownLegacyPins", "claimedChecksPassed"],
    ["evidenceHash"]);
  const reasons = [], blocked = [], metrics = {
    checksPassed: leg.checksPassed,
    checksTotal: leg.checksTotal,
    pagesAudited: leg.pagesAudited, findings: leg.findings,
    knownLegacyPins: leg.knownLegacyPins };
  checksPartition("accessibilityStaticAudits", leg,
    bars.accessibilityChecksMin, reasons, blocked);
  if (leg.pagesAudited !== null &&
      leg.pagesAudited < bars.accessibilityPagesMin)
    blocked.push("pagesAudited " + leg.pagesAudited +
      " below accessibilityPagesMin " +
      bars.accessibilityPagesMin + " (page scope incomplete)");
  if (leg.findings !== null &&
      leg.findings > bars.auditFindingsMax)
    reasons.push("unpinned accessibility/static findings " +
      leg.findings + " above auditFindingsMax " +
      bars.auditFindingsMax +
      " (known-legacy pins are counted separately and " +
      "cannot hide new findings)");
  claimedCheck(leg, "claimedChecksPassed", "checksPassed",
    metrics, reasons);
  countsAlone("accessibilityStaticAudits", leg,
    ["checksPassed", "checksTotal", "pagesAudited",
     "findings", "knownLegacyPins", "evidenceHash"], blocked);
  return finish(reasons, blocked, metrics);
}
function evalOwnerLeg(name, leg, bars, legs) {
  const extra = name === "ownerRemoteConfirm"
    ? ["remoteHeadHash", "candidateHeadHash"]
    : name === "ownerDeployGoNoGo" ? ["goHash"] : [];
  validateLeg(name, leg,
    ["decisionState", "approvalsRecorded",
     "approvalsRequired", "unresolvedCount",
     "claimedApprovalsRecorded", "decisionHash",
     "evidenceHash"].concat(extra),
    ["approvalsRecorded", "approvalsRequired",
     "unresolvedCount", "claimedApprovalsRecorded"],
    ["decisionHash", "evidenceHash"].concat(extra));
  if (DECISION_STATES.indexOf(leg.decisionState) < 0)
    fail(name + ".decisionState must be " +
      DECISION_STATES.join("|"));
  const reasons = [], blocked = [], metrics = {
    decisionState: leg.decisionState,
    approvalsRecorded: leg.approvalsRecorded,
    approvalsRequired: leg.approvalsRequired,
    unresolvedCount: leg.unresolvedCount,
    blocker: OWNER_INFO[name] };
  const approved =
    leg.decisionState === "synthetic-owner-approved";
  if (!approved)
    blocked.push(OWNER_INFO[name] + " (decisionState " +
      leg.decisionState + "; audit counts cannot " +
      "compensate an unmade owner decision)");
  if (leg.approvalsRequired !== null &&
      leg.approvalsRequired < 1)
    reasons.push("approvalsRequired " + leg.approvalsRequired +
      " evades the owner gate (at least 1 required)");
  if (leg.approvalsRecorded !== null &&
      leg.approvalsRequired !== null) {
    if (leg.approvalsRecorded > leg.approvalsRequired)
      reasons.push("partition does not reconcile: " +
        "approvalsRecorded " + leg.approvalsRecorded +
        " exceeds approvalsRequired " +
        leg.approvalsRequired + " (selective exclusion)");
    else if (leg.approvalsRecorded < leg.approvalsRequired)
      blocked.push(name + " approvals " +
        leg.approvalsRecorded + "/" + leg.approvalsRequired +
        " recorded");
  }
  if (leg.unresolvedCount !== null && leg.unresolvedCount > 0) {
    if (approved)
      reasons.push(name + " claimed approved with " +
        leg.unresolvedCount + " unresolved items");
    else
      blocked.push(name + " unresolvedCount " +
        leg.unresolvedCount);
  }
  claimedCheck(leg, "claimedApprovalsRecorded",
    "approvalsRecorded", metrics, reasons);
  countsAlone(name, leg,
    ["approvalsRecorded", "approvalsRequired",
     "unresolvedCount", "decisionHash", "evidenceHash"]
      .concat(extra), blocked);
  if (name === "ownerRemoteConfirm" &&
      leg.remoteHeadHash !== null &&
      leg.candidateHeadHash !== null &&
      leg.remoteHeadHash !== leg.candidateHeadHash)
    reasons.push("remote head hash does not match candidate " +
      "head hash (remote-confirm failed; hashes only, " +
      "values not echoed)");
  if (name === "ownerDeployGoNoGo" && leg.goHash !== null &&
      leg.goHash !== goHashFor(bars, legs))
    reasons.push("deploy goHash does not bind current bars " +
      "+ leg hashes (post-hoc edit under a stale go; a go " +
      "names one exact candidate only)");
  return finish(reasons, blocked, metrics);
}

/* ---- Combiner ---- */
function evaluateVerdict(record) {
  allowlist(record, ["kind", "version", "synthetic", "bars",
    "legs", "claimedGateVerdict", "asOf"], "verdict record");
  if (record.kind !== "apexvoidx-gate-a-verdict" ||
      record.version !== VERSION)
    fail("record kind/version must be the B66 verdict record");
  if (record.synthetic !== true)
    fail("refused non-synthetic record: this combiner " +
      "rehearses verdict computation on synthetic/" +
      "counts-only summaries; it issues no real Gate A " +
      "verdict and authorizes no deploy");
  if (record.claimedGateVerdict !== null &&
      GATE_VERDICTS.indexOf(record.claimedGateVerdict) < 0)
    fail("claimedGateVerdict refused: vocabulary is capped " +
      "at " + GATE_VERDICTS.join(" | ") +
      " (no PASS/VERIFIED value exists)");
  if (isNaN(Date.parse(record.asOf || "")))
    fail("asOf must be a timestamp");
  const bars = record.bars;
  allowlist(bars, Object.keys(DEFAULT_BARS), "bars");
  for (const k of Object.keys(DEFAULT_BARS)) {
    if (!Number.isInteger(bars[k]) || bars[k] < 0)
      fail("bars." + k + " must be a non-negative integer");
  }
  for (const k of Object.keys(MIN_BAR_FLOORS))
    if (bars[k] < MIN_BAR_FLOORS[k])
      fail("weakened bar refused even resealed: bars." + k +
        " " + bars[k] + " below frozen floor " +
        MIN_BAR_FLOORS[k]);
  for (const k of Object.keys(MAX_BAR_CEILINGS))
    if (bars[k] > MAX_BAR_CEILINGS[k])
      fail("weakened bar refused even resealed: bars." + k +
        " " + bars[k] + " above frozen ceiling " +
        MAX_BAR_CEILINGS[k]);
  allowlist(record.legs, LEGS, "legs");
  for (const k of LEGS) {
    const leg = record.legs[k];
    if (leg === null) continue;
    if (!plainObject(leg) || !isHash(leg.legHash) ||
        sealLeg(leg).legHash !== leg.legHash)
      fail(k + " legHash mismatch (summary edited after " +
        "sealing; refused whole)");
  }
  const evaluators = {
    releaseAuditSuite: () =>
      evalReleaseAuditSuite(record.legs.releaseAuditSuite, bars),
    frontDoorIdentity: () =>
      evalFrontDoorIdentity(record.legs.frontDoorIdentity, bars),
    offlineServiceWorker: () => evalOfflineServiceWorker(
      record.legs.offlineServiceWorker, bars),
    securityCsp: () =>
      evalSecurityCsp(record.legs.securityCsp, bars),
    accessibilityStaticAudits: () =>
      evalAccessibilityStaticAudits(
        record.legs.accessibilityStaticAudits, bars),
  };
  for (const k of OWNER_LEGS)
    evaluators[k] = () =>
      evalOwnerLeg(k, record.legs[k], bars, record.legs);
  const legs = {};
  for (const k of LEGS)
    legs[k] = record.legs[k] === null
      ? legResult("BLOCKED", ["leg missing: " + k +
          " has no sealed summary supplied (missing legs " +
          "are never ignored or compensated by other legs)" +
          (OWNER_INFO[k] ? "; " + OWNER_INFO[k] : "")])
      : evaluators[k]();
  const failedLegs = LEGS.filter(k => legs[k].status === "FAIL");
  const blockedLegs = LEGS.filter(k =>
    legs[k].status === "BLOCKED");
  const overallBlockers = [];
  if (bars.ownerLegsRequired > OWNER_LEGS.length)
    overallBlockers.push("ownerLegsRequired " +
      bars.ownerLegsRequired + " exceeds the " +
      OWNER_LEGS.length + " named owner legs in this " +
      "combiner (stricter bar cannot be met by unnamed legs)");
  const allMet = failedLegs.length === 0 &&
    blockedLegs.length === 0 && overallBlockers.length === 0;
  const gateVerdict = allMet ? "SYNTHETIC-ALL-LEGS-MET"
    : failedLegs.length ? "FAIL/BLOCKED" : "CONDITIONAL FAIL";
  const discrepancies = [];
  for (const k of LEGS)
    for (const d of legs[k].metrics.discrepancies || [])
      discrepancies.push(Object.assign({ leg: k }, d));
  let verdict = "SYNTHETIC-ONLY";
  if (discrepancies.length ||
      (record.claimedGateVerdict !== null &&
       record.claimedGateVerdict !== gateVerdict)) {
    verdict = "FAIL-DISCREPANCY";
    if (record.claimedGateVerdict !== null &&
        record.claimedGateVerdict !== gateVerdict)
      discrepancies.push({ leg: "overall",
        metric: "claimedGateVerdict",
        claimed: record.claimedGateVerdict,
        recomputed: gateVerdict });
  }
  const namedBlockers = overallBlockers.slice();
  for (const k of LEGS)
    if (legs[k].status !== "PASS-SYNTHETIC")
      for (const r of legs[k].reasons)
        namedBlockers.push(k + ": " + r);
  return {
    version: VERSION, kind: "apexvoidx-gate-a-verdict-dry-run",
    synthetic: true, evidenceClass: "synthetic-mechanism-only",
    notice: SYNTHETIC_NOTICE, verdict, gateVerdict,
    verified: false, gatePass: false, ratingChange: false,
    deployAuthorized: false, independenceProven: false,
    gateA: "CONDITIONAL FAIL unchanged in reality: A6/A7/" +
      "A8/A59/remote-confirm/deploy owner legs open, " +
      "evidence legs same-model IMPLEMENTED-UNVERIFIED, " +
      "nothing deployed/published/pushed",
    rating: "3.8/5 frozen; this dry run cannot move it",
    bars: clone(bars), legs, failedLegs, blockedLegs,
    evidenceBlockedLegs: EVIDENCE_LEGS.filter(k =>
      legs[k].status === "BLOCKED"),
    ownerBlockedLegs: OWNER_LEGS.filter(k =>
      legs[k].status === "BLOCKED"),
    ownerFailedLegs: OWNER_LEGS.filter(k =>
      legs[k].status === "FAIL"),
    namedBlockers, nonCompensatory: true, discrepancies,
    limits: [
      "Synthetic mechanism only: an all-legs-met synthetic " +
        "record proves combiner arithmetic, not Gate A. " +
        "verified/gatePass/ratingChange/deployAuthorized " +
        "are pinned false.",
      "Leg summaries are caller-asserted counts/hashes; " +
        "this combiner recomputes partitions/bars from them " +
        "but cannot prove the underlying audits ran, a " +
        "device was used, or an owner decided. Owner " +
        "identity/decision authenticity remain " +
        "caller-asserted in the synthetic fixture.",
      "CONDITIONAL FAIL means no leg failed but at least " +
        "one leg is blocked; it is not a pass, not a deploy " +
        "go and not compensable by strong audit counts.",
      "Unkeyed hashes: a consistent rewrite of bars, legs " +
        "and deploy go together is undetectable inside one " +
        "record — the real owner go naming an exact commit, " +
        "remote-confirm and A7 anchoring remain owner " +
        "decisions, not performed here.",
      "Gate A stays CONDITIONAL FAIL on A6, A7, A8, A59, " +
        "remote-confirm and deploy go/no-go. Rating 3.8/5, " +
        "frozen grader and production are untouched.",
    ],
  };
}

/* ---- Scenario battery ---- */
function scenario(id, expected, run) {
  try {
    const observed = run();
    return { id, synthetic: true, expected, observed,
      pass: observed === expected };
  } catch (e) {
    const observed = "refused: " + e.message;
    return { id, synthetic: true, expected, observed,
      pass: expected === "refused" ||
        observed.indexOf(expected) >= 0 };
  }
}
function mutated(base, fn, reseal) {
  const r = clone(base);
  fn(r);
  if (reseal) resealAll(r);
  return evaluateVerdict(r).gateVerdict;
}
function legStatus(base, fn, reseal, leg) {
  const r = clone(base);
  fn(r);
  if (reseal) resealAll(r);
  return evaluateVerdict(r).legs[leg].status;
}
function simulate() {
  const happy = buildRecord({
    claimedGateVerdict: "SYNTHETIC-ALL-LEGS-MET" });
  const happyOut = evaluateVerdict(happy);
  const realOut = evaluateVerdict(realStateRecord());
  const scenarios = [];
  scenarios.push(scenario("full-pass-synthetic-all-legs-met",
    "SYNTHETIC-ALL-LEGS-MET", () => happyOut.gateVerdict));
  scenarios.push(scenario(
    "real-state-conditional-fail-all-blockers-named",
    "CONDITIONAL FAIL:blocked=" + LEGS.join(","),
    () => realOut.gateVerdict + ":blocked=" +
      realOut.blockedLegs.join(",")));
  scenarios.push(scenario("claimed-met-but-real-discrepancy",
    "FAIL-DISCREPANCY", () => {
      const r = realStateRecord();
      r.claimedGateVerdict = "SYNTHETIC-ALL-LEGS-MET";
      return evaluateVerdict(r).verdict;
    }));
  /* Non-compensatory: one leg down, ten perfect => blocked. */
  for (const k of LEGS)
    scenarios.push(scenario("missing-leg-" + k,
      "CONDITIONAL FAIL",
      () => mutated(happy, r => { r.legs[k] = null; }, true)));
  const legCases = [
    ["suite-failing-test-fails", "releaseAuditSuite", "FAIL",
      r => { r.legs.releaseAuditSuite.testsFailed = 1;
        r.legs.releaseAuditSuite.testsTotal = 1631; }],
    ["suite-partition-selective-exclusion",
      "releaseAuditSuite", "FAIL",
      r => { r.legs.releaseAuditSuite.testsTotal = 1629; }],
    ["suite-below-min-blocked", "releaseAuditSuite", "BLOCKED",
      r => { r.legs.releaseAuditSuite.testsPassed = 1629;
        r.legs.releaseAuditSuite.testsTotal = 1629;
        r.legs.releaseAuditSuite.claimedTestsPassed = 1629; }],
    ["release-findings-fail", "releaseAuditSuite", "FAIL",
      r => { r.legs.releaseAuditSuite.auditFindings = 1; }],
    ["release-counts-only-blocked", "releaseAuditSuite",
      "BLOCKED",
      r => { r.legs.releaseAuditSuite.evidenceHash = null; }],
    ["front-door-token-before-identity",
      "frontDoorIdentity", "FAIL",
      r => { r.legs.frontDoorIdentity
        .tokenMentionsBeforeIdentity = 1; }],
    ["front-door-checks-incomplete", "frontDoorIdentity",
      "FAIL",
      r => { r.legs.frontDoorIdentity.checksPassed = 3;
        r.legs.frontDoorIdentity.claimedChecksPassed = 3; }],
    ["front-door-counts-only-blocked", "frontDoorIdentity",
      "BLOCKED",
      r => { r.legs.frontDoorIdentity.evidenceHash = null; }],
    ["offline-precache-missing", "offlineServiceWorker",
      "FAIL",
      r => { r.legs.offlineServiceWorker.precacheMissing = 1; }],
    ["offline-sw-not-registered", "offlineServiceWorker",
      "FAIL",
      r => { r.legs.offlineServiceWorker.swRegistered = false; }],
    ["offline-counts-only-blocked", "offlineServiceWorker",
      "BLOCKED",
      r => { r.legs.offlineServiceWorker.evidenceHash = null; }],
    ["security-unsafe-directive", "securityCsp", "FAIL",
      r => { r.legs.securityCsp.unsafeDirectives = 1; }],
    ["security-csp-page-missing", "securityCsp", "FAIL",
      r => { r.legs.securityCsp.cspPages = 20; }],
    ["security-secret-finding", "securityCsp", "FAIL",
      r => { r.legs.securityCsp.secretFindings = 1; }],
    ["security-counts-only-blocked", "securityCsp", "BLOCKED",
      r => { r.legs.securityCsp.evidenceHash = null; }],
    ["a11y-unpinned-finding", "accessibilityStaticAudits",
      "FAIL",
      r => { r.legs.accessibilityStaticAudits.findings = 1; }],
    ["a11y-partition-selective-exclusion",
      "accessibilityStaticAudits", "FAIL",
      r => { r.legs.accessibilityStaticAudits.checksPassed = 5;
        r.legs.accessibilityStaticAudits
          .claimedChecksPassed = 5; }],
    ["a11y-pages-below-min-blocked",
      "accessibilityStaticAudits", "BLOCKED",
      r => { r.legs.accessibilityStaticAudits
        .pagesAudited = 20; }],
    ["a11y-counts-only-blocked", "accessibilityStaticAudits",
      "BLOCKED",
      r => { r.legs.accessibilityStaticAudits
        .evidenceHash = null; }],
  ];
  for (const [id, leg, expected, fn] of legCases)
    scenarios.push(scenario(id, expected,
      () => legStatus(happy, fn, true, leg)));
  /* Each owner leg open, ten perfect => CONDITIONAL FAIL. */
  const openStates = {
    ownerA6ReactRoutes: "pending-owner",
    ownerA7LedgerAnchoring: "pending-owner",
    ownerA8PhysicalUat: "not-authorized",
    ownerA59BrowserDownload: "blocked-approval",
    ownerRemoteConfirm: "unverified",
    ownerDeployGoNoGo: "pending-owner",
  };
  for (const k of OWNER_LEGS)
    scenarios.push(scenario("owner-leg-open-" + k,
      "CONDITIONAL FAIL:" + k, () => {
        const r = clone(happy);
        r.legs[k].decisionState = openStates[k];
        r.legs[k].approvalsRecorded = 0;
        r.legs[k].claimedApprovalsRecorded = 0;
        r.legs[k].decisionHash = null;
        resealAll(r);
        const out = evaluateVerdict(r);
        return out.gateVerdict + ":" +
          out.ownerBlockedLegs.join(",");
      }));
  const ownerCases = [
    ["a6-approved-but-unresolved-fails", "ownerA6ReactRoutes",
      "FAIL", r => { r.legs.ownerA6ReactRoutes
        .unresolvedCount = 6; }],
    ["approvals-exceed-required-fails", "ownerA7LedgerAnchoring",
      "FAIL", r => { r.legs.ownerA7LedgerAnchoring
        .approvalsRecorded = 2;
        r.legs.ownerA7LedgerAnchoring
          .claimedApprovalsRecorded = 2; }],
    ["approved-but-no-approval-blocked", "ownerA8PhysicalUat",
      "BLOCKED", r => { r.legs.ownerA8PhysicalUat
        .approvalsRecorded = 0;
        r.legs.ownerA8PhysicalUat
          .claimedApprovalsRecorded = 0; }],
    ["owner-counts-only-blocked", "ownerA59BrowserDownload",
      "BLOCKED", r => { r.legs.ownerA59BrowserDownload
        .decisionHash = null; }],
    ["remote-head-mismatch-fails", "ownerRemoteConfirm",
      "FAIL", r => { r.legs.ownerRemoteConfirm
        .remoteHeadHash = syntheticHash("other-head"); }],
    ["remote-head-missing-blocked", "ownerRemoteConfirm",
      "BLOCKED", r => { r.legs.ownerRemoteConfirm
        .remoteHeadHash = null; }],
    ["deploy-go-missing-blocked", "ownerDeployGoNoGo",
      "BLOCKED", r => { r.legs.ownerDeployGoNoGo
        .goHash = null; }],
  ];
  for (const [id, leg, expected, fn] of ownerCases)
    scenarios.push(scenario(id, expected,
      () => legStatus(happy, fn, true, leg)));
  scenarios.push(scenario("stale-deploy-go-after-leg-edit",
    "FAIL", () => {
      const r = clone(happy);
      r.legs.securityCsp.checksTotal = 5;
      r.legs.securityCsp.checksPassed = 5;
      r.legs.securityCsp.claimedChecksPassed = 5;
      r.legs.securityCsp = sealLeg(r.legs.securityCsp);
      return evaluateVerdict(r).legs.ownerDeployGoNoGo.status;
    }));
  scenarios.push(scenario("claimed-suite-discrepancy",
    "FAIL-DISCREPANCY", () => {
      const r = clone(happy);
      r.legs.releaseAuditSuite.claimedTestsPassed = 1631;
      resealAll(r);
      return evaluateVerdict(r).verdict;
    }));
  scenarios.push(scenario("stricter-suite-bar-blocked",
    "CONDITIONAL FAIL", () => mutated(happy,
      r => { r.bars.suitePassMin = 2000; }, true)));
  scenarios.push(scenario("failed-leg-hard-fails-overall",
    "FAIL/BLOCKED", () => mutated(happy,
      r => { r.legs.securityCsp.unsafeDirectives = 1; },
      true)));
  const refusals = [
    ["content-field-in-leg", r => {
      r.legs.frontDoorIdentity.text = "synthetic-content"; },
      true],
    ["rationale-at-top-level", r => {
      r.rationale = "because"; }, false],
    ["honesty-claim-gate-pass", r => { r.gatePass = true; },
      false],
    ["honesty-claim-deploy-authorized-in-leg", r => {
      r.legs.ownerDeployGoNoGo.deployAuthorized = true; },
      true],
    ["honesty-claim-verified-in-leg", r => {
      r.legs.securityCsp.verified = true; }, true],
    ["non-synthetic-record", r => { r.synthetic = false; },
      false],
    ["claimed-pass-vocabulary", r => {
      r.claimedGateVerdict = "PASS"; }, false],
    ["claimed-verified-vocabulary", r => {
      r.claimedGateVerdict = "VERIFIED"; }, false],
    ["weakened-suite-min-resealed", r => {
      r.bars.suitePassMin = 1629; }, true],
    ["weakened-release-checks-resealed", r => {
      r.bars.releaseAuditChecksMin = 19; }, true],
    ["weakened-front-door-checks-resealed", r => {
      r.bars.frontDoorChecksMin = 3; }, true],
    ["weakened-offline-checks-resealed", r => {
      r.bars.offlineChecksMin = 3; }, true],
    ["weakened-security-checks-resealed", r => {
      r.bars.securityChecksMin = 3; }, true],
    ["weakened-csp-pages-resealed", r => {
      r.bars.securityCspPagesMin = 20; }, true],
    ["weakened-a11y-checks-resealed", r => {
      r.bars.accessibilityChecksMin = 3; }, true],
    ["weakened-a11y-pages-resealed", r => {
      r.bars.accessibilityPagesMin = 20; }, true],
    ["weakened-owner-legs-resealed", r => {
      r.bars.ownerLegsRequired = 5; }, true],
    ["weakened-findings-max-resealed", r => {
      r.bars.auditFindingsMax = 1; }, true],
    ["weakened-token-max-resealed", r => {
      r.bars.tokenBeforeIdentityMax = 1; }, true],
    ["weakened-precache-max-resealed", r => {
      r.bars.precacheMissingMax = 1; }, true],
    ["weakened-unsafe-max-resealed", r => {
      r.bars.unsafeDirectivesMax = 1; }, true],
    ["leg-hash-tamper-unresealed", r => {
      r.legs.releaseAuditSuite.testsPassed = 2000; }, false],
    ["unknown-leg", r => { r.legs.extraLeg = null; }, false],
    ["unknown-bar", r => { r.bars.extraBar = 1; }, false],
  ];
  for (const [id, fn, reseal] of refusals)
    scenarios.push(scenario(id, "refused",
      () => mutated(happy, fn, reseal)));

  const passed = scenarios.filter(s => s.pass).length;
  return {
    version: VERSION, kind: "apexvoidx-gate-a-verdict-dry-run",
    synthetic: true, evidenceClass: "synthetic-mechanism-only",
    notice: SYNTHETIC_NOTICE, verdict: "SYNTHETIC-ONLY",
    verified: false, gatePass: false, ratingChange: false,
    deployAuthorized: false, independenceProven: false,
    gateA: happyOut.gateA, rating: happyOut.rating,
    happyWalk: { gateVerdict: happyOut.gateVerdict,
      legs: happyOut.legs,
      arithmetic: "legs 11=5 evidence+6 owner; suite " +
        "1630+0=1630>=1630, audit 24>=20 checks 0 findings; " +
        "front-door/offline/security/a11y checks 4/4 each; " +
        "CSP 21/21 pages, a11y 21 pages, 0 unsafe/missing/" +
        "unpinned; owner legs 1/1 approvals 0 unresolved " +
        "x6, remote head=candidate head, deploy go binds " +
        "bars+10 leg hashes (hand-verified)" },
    realState: { gateVerdict: realOut.gateVerdict,
      blockedLegs: realOut.blockedLegs,
      failedLegs: realOut.failedLegs,
      evidenceBlockedLegs: realOut.evidenceBlockedLegs,
      ownerBlockedLegs: realOut.ownerBlockedLegs,
      namedBlockers: realOut.namedBlockers,
      legs: realOut.legs },
    scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: happyOut.limits,
  };
}

module.exports = {
  VERSION, SYNTHETIC_NOTICE, LEGS, EVIDENCE_LEGS, OWNER_LEGS,
  OWNER_INFO, MIN_BAR_FLOORS, MAX_BAR_CEILINGS, DEFAULT_BARS,
  hashOf, sealLeg, goHashFor, resealAll, buildRecord,
  realStateRecord, evaluateVerdict, simulate,
};

/* CLI (offline, no file input — synthetic/counts only):
 *   node tools/gate-a-verdict-dry-run.js simulate
 * Exit 0 only if every scenario matches its expectation. */
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length !== 1 || args[0] !== "simulate") {
    console.error("usage: node tools/" +
      "gate-a-verdict-dry-run.js simulate");
    process.exit(2);
  }
  try {
    const out = simulate();
    process.stdout.write(JSON.stringify(out, null, 2) + "\n");
    process.exit(out.summary.allPassed ? 0 : 1);
  } catch (e) {
    console.error("refused: " + e.message);
    process.exit(2);
  }
}
