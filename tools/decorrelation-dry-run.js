"use strict";
/* ApexVoidX B54: synthetic three-role decorrelation measurement
 * dry run.
 *
 * Why: the three-role pipeline (discoverer -> investigator ->
 * verifier, site/assets/three-role.js) only adds evidence if the
 * roles are actually decorrelated: three copies of the same model
 * agreeing is one vote echoed three times, not three independent
 * votes. three-role.js already defines the measurement vocabulary
 * (pairwise Cohen kappa, error phi coefficient vs human/gold
 * labels, effective independent votes, human-audit error rate with
 * Wilson interval, abstentions reported separately). No real
 * measurement exists: cohort 51/60, resolved N=0, labellers
 * unsecured, Gate B FAIL/BLOCKED, and no claim content from the
 * real cohort/queue was inspected for this milestone. This tool
 * rehearses the measurement now, offline, on a SYNTHETIC sealed
 * packet generated in-code, so actor-collision, mirror-risk,
 * selective-exclusion and arithmetic failures surface before any
 * real packet exists.
 *
 * The rehearsed protocol, in strict order (out-of-order refused):
 *   1. verify-seals             manifest hashes/counts vs sections
 *   2. check-actor-separation   same actor in two roles refused;
 *                               same model family caps the verdict
 *   3. compute-agreement-kappa  pairwise raw agreement + Cohen
 *                               kappa, verifier abstains excluded
 *                               from denominators, reported apart
 *   4. compute-error-phi        pairwise phi between roles' error
 *                               indicators vs human-audit labels,
 *                               mean phi, effective independent
 *                               votes = 3 / (1 + 2*clamp(meanPhi))
 *   5. compute-human-audit      verifier error rate vs human
 *                               labels, Wilson 95% interval,
 *                               audited abstentions separate
 *   6. verdict                  claimed vs recomputed, mirror
 *                               risk, caps, pinned honesty fields
 *
 * Input discipline (fail closed, never silently repaired):
 *  - Every field at every level is allowlisted; any content field
 *    (claim, proposition, passage, text, rationale, name, ...) is
 *    refused whole and its value is never echoed. Stage outcomes
 *    are numeric codes (0/1/2) only; ids are slugs. No text can
 *    enter, so no real claim content can be smuggled in.
 *  - The same actorId in any two of discoverer/investigator/
 *    verifier is refused, as is a human auditor who is also a
 *    role actor. Two roles sharing a modelFamily do not refuse
 *    the arithmetic but cap the verdict at
 *    CONDITIONAL-SYNTHETIC-ONLY with independent:false — same-
 *    model agreement is not corroboration.
 *  - Verifier abstain ("abstain") is allowed and is never counted
 *    as agreement, disagreement or error: pairwise denominators
 *    involving the verifier and the human-audit error rate exclude
 *    abstentions, which are reported as their own count.
 *    Discoverer/investigator abstention is refused (the pipeline
 *    requires those stages to decide; only the verifier may pass).
 *  - Selective exclusion is refused: declared total/audited/
 *    abstention counts must reconcile exactly with the cases
 *    present, caseIds must be unique, and the manifest counts
 *    must match section lengths — even in a fully resealed packet.
 *  - Out-of-order sealing is refused twice over: the packet step
 *    list must equal the canonical protocol order, and every
 *    case's sealSeq must satisfy discover < investigate < verify
 *    (a verifier outcome sealed before the investigator's is not
 *    a blind verification).
 *  - Mirror risk: any pairwise raw agreement >= 0.98 together
 *    with human-audit coverage < 0.20 raises mirrorRisk and caps
 *    the verdict at CONDITIONAL-SYNTHETIC-ONLY. Near-perfect
 *    agreement that almost nobody human-checked is exactly what
 *    one model mirroring itself looks like; the flag is a dry-run
 *    heuristic threshold, not an owner-approved bar.
 *  - A claimed metric that disagrees with recomputation beyond
 *    1e-6 is NOT refused or hidden: it yields a FAIL-DISCREPANCY
 *    verdict with both numbers reported. A claimed metric of
 *    null means "unclaimed" and is not compared. Claiming a
 *    VERIFIED / independent / pass verdict is refused outright.
 *
 * Honesty limits, by construction:
 *  - SYNTHETIC ONLY. The fixture packet, personas and numbers are
 *    generated in-code. The best possible verdict is
 *    SYNTHETIC-ONLY; verified, independent, independenceEstablished
 *    and ratingChange are pinned false in every output, and the
 *    verdict vocabulary has no VERIFIED/independence value.
 *    Decorrelation measured on synthetic outcomes proves the
 *    arithmetic and the refusals, nothing about real roles.
 *  - Kappa is null (undefined, never 1) when pe = 1 (single
 *    category); a phi pair is null when its denominator is 0
 *    (e.g. a role with no errors in the audited set); means are
 *    taken over defined pairs only and say how many. Nothing
 *    undefined is silently reported as 0.
 *  - Hashes prove internal consistency of the packet as received,
 *    not that it is an original sealed packet: external anchoring
 *    (A7) is not performed here and remains an owner decision.
 *  - No real records were opened: cohort/queue/prediction content
 *    is untouched (counts only: cohort 51/60, resolved N=0).
 *    Labellers remain unsecured; nobody is contacted or claimed.
 *    Rating stays 3.8/5 frozen; the frozen grader/scoring is
 *    untouched; nothing is published, pushed or deployed. */

const hal = require("../site/assets/human-audit-labelling.js");
const ce = require("../site/assets/competitive-engine.js");

const VERSION = "decorrelation-dry-run-v1-2026-12-28";
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B54): the sealed packet, personas and " +
  "numbers are generated in-code. Decorrelation arithmetic here " +
  "proves the measurement protocol only — it is not independence, " +
  "not VERIFIED, not a Gate B pass, and not a rating input " +
  "(rating 3.8/5 frozen). Real state unchanged: cohort 51/60, " +
  "resolved N=0, labellers unsecured, Gate B FAIL/BLOCKED.";

const STEPS = Object.freeze([
  "verify-seals",
  "check-actor-separation",
  "compute-agreement-kappa",
  "compute-error-phi",
  "compute-human-audit",
  "verdict",
]);

const ROLES = Object.freeze(["discoverer", "investigator", "verifier"]);
const PAIRS = Object.freeze([
  ["discoverer", "investigator"],
  ["discoverer", "verifier"],
  ["investigator", "verifier"],
]);
const STAGE_OF_ROLE = Object.freeze({
  discoverer: "discover", investigator: "investigate",
  verifier: "verify",
});
const CODES = [0, 1, 2]; /* supported/contradicted/uncertain */
const SECTION_KINDS = ["actors", "cases", "claimed"];
const ACTOR_KINDS = ["synthetic-persona", "same-model-agent",
  "external-human"];
/* Dry-run heuristic thresholds (not owner-approved bars): mirror
 * risk = near-perfect agreement almost nobody human-checked. */
const MIRROR_AGREEMENT_MIN = 0.98;
const MIRROR_COVERAGE_MAX = 0.20; /* coverage strictly below this */
const TOLERANCE = 1e-6; /* claimed-vs-recomputed match tolerance */
const WILSON_Z = 1.96;
const VERDICTS = ["SYNTHETIC-ONLY", "CONDITIONAL-SYNTHETIC-ONLY",
  "FAIL-DISCREPANCY"];
const CLAIMED_METRICS = ["meanRawAgreement", "meanKappa",
  "meanErrorPhi", "effectiveIndependentVotes", "humanAuditErrorRate"];

function fail(msg) { throw new Error(msg); }
function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function hashOf(tag, value) {
  return ce.sha256Hex(VERSION + ":" + tag + ":" + hal.canonical(value));
}
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
const HEX64 = /^[0-9a-f]{64}$/;

function allowlist(obj, allowed, where) {
  if (!plainObject(obj)) fail(where + " must be an object (refused)");
  for (const k of Object.keys(obj))
    if (allowed.indexOf(k) < 0)
      fail(where + " field refused (hashes/counts/codes only, " +
        "content never enters): " + k);
  for (const k of allowed)
    if (!(k in obj)) fail(where + " missing required field: " + k);
}
function slug(v, where) {
  if (typeof v !== "string" || !SLUG.test(v))
    fail(where + " must be a slug id (free text refused)");
  return v;
}
function count(v, where) {
  if (!Number.isInteger(v) || v < 0)
    fail(where + " must be a non-negative integer count");
  return v;
}

/* ---- Packet shape validation (allowlist at every level) ---- */
function validateActor(a, where) {
  allowlist(a, ["actorId", "modelFamily", "kind"], where);
  slug(a.actorId, where + ".actorId");
  slug(a.modelFamily, where + ".modelFamily");
  if (ACTOR_KINDS.indexOf(a.kind) < 0)
    fail(where + ".kind refused: " + String(a.kind));
}
function validateCase(c, i) {
  const where = "cases[" + i + "]";
  allowlist(c, ["caseId", "discover", "investigate", "verify",
    "sealSeq", "humanLabel"], where);
  slug(c.caseId, where + ".caseId");
  for (const stage of ["discover", "investigate"]) {
    if (c[stage] === "abstain")
      fail(where + "." + stage + " abstain refused: only the " +
        "verifier may abstain");
    if (CODES.indexOf(c[stage]) < 0)
      fail(where + "." + stage + " must be a numeric code 0/1/2");
  }
  if (c.verify !== "abstain" && CODES.indexOf(c.verify) < 0)
    fail(where + ".verify must be a numeric code 0/1/2 or abstain");
  if (c.humanLabel !== null && CODES.indexOf(c.humanLabel) < 0)
    fail(where + ".humanLabel must be null or a numeric code 0/1/2");
  allowlist(c.sealSeq, ["discover", "investigate", "verify"],
    where + ".sealSeq");
  for (const stage of ["discover", "investigate", "verify"])
    count(c.sealSeq[stage], where + ".sealSeq." + stage);
  if (!(c.sealSeq.discover < c.sealSeq.investigate &&
        c.sealSeq.investigate < c.sealSeq.verify))
    fail(where + " out-of-order sealing refused: sealSeq must " +
      "satisfy discover < investigate < verify");
}
function validatePacketShape(p) {
  allowlist(p, ["kind", "version", "synthetic", "steps", "manifest",
    "manifestHash", "declared", "sections", "claimedVerdict"],
    "packet");
  if (p.kind !== "apexvoidx-sealed-decorrelation-packet" ||
      p.version !== VERSION)
    fail("packet kind/version refused");
  if (p.synthetic !== true)
    fail("non-synthetic packet refused: this dry run measures " +
      "synthetic outcomes only");
  if (!Array.isArray(p.steps) ||
      JSON.stringify(p.steps) !== JSON.stringify(STEPS))
    fail("out-of-order steps refused: protocol order is " +
      STEPS.join(" -> "));
  if (VERDICTS.indexOf(p.claimedVerdict) < 0)
    fail("claimedVerdict refused: synthetic verdict vocabulary " +
      "only (no VERIFIED/independent/pass value exists)");
  allowlist(p.declared, ["totalCases", "auditedCases",
    "verifierAbstentions"], "declared");
  for (const k of Object.keys(p.declared))
    count(p.declared[k], "declared." + k);
  allowlist(p.manifest, SECTION_KINDS, "manifest");
  for (const kind of SECTION_KINDS) {
    allowlist(p.manifest[kind], ["sha256", "count"],
      "manifest." + kind);
    if (typeof p.manifest[kind].sha256 !== "string" ||
        !HEX64.test(p.manifest[kind].sha256))
      fail("manifest." + kind + ".sha256 must be a hex seal");
    count(p.manifest[kind].count, "manifest." + kind + ".count");
  }
  if (typeof p.manifestHash !== "string" ||
      !HEX64.test(p.manifestHash))
    fail("manifestHash must be a hex seal");
  allowlist(p.sections, SECTION_KINDS, "sections");
  const actors = p.sections.actors;
  allowlist(actors, ROLES.concat(["humanAuditor"]), "sections.actors");
  for (const role of ROLES) validateActor(actors[role], "actors." + role);
  validateActor(actors.humanAuditor, "actors.humanAuditor");
  if (!Array.isArray(p.sections.cases) || p.sections.cases.length === 0)
    fail("sections.cases must be a non-empty array (empty set is " +
      "refused, never reported as 0.0 agreement)");
  p.sections.cases.forEach(validateCase);
  const claimed = p.sections.claimed;
  allowlist(claimed, CLAIMED_METRICS, "sections.claimed");
  for (const k of CLAIMED_METRICS)
    if (claimed[k] !== null &&
        (typeof claimed[k] !== "number" || !Number.isFinite(claimed[k])))
      fail("claimed." + k + " must be null (unclaimed) or a " +
        "finite number");
  return p;
}

/* ---- Seal / partition / separation checks ---- */
function sectionCount(kind, section) {
  if (kind === "cases") return section.length;
  if (kind === "actors") return ROLES.length + 1;
  return CLAIMED_METRICS.length;
}
function verifySeals(p) {
  for (const kind of SECTION_KINDS) {
    if (p.manifest[kind].count !== sectionCount(kind, p.sections[kind]))
      fail("manifest count mismatch for " + kind +
        " (selective exclusion refused)");
    if (p.manifest[kind].sha256 !== hashOf(kind, p.sections[kind]))
      fail("seal hash mismatch for " + kind + " (tamper refused)");
  }
  if (p.manifestHash !== hashOf("manifest", p.manifest))
    fail("manifestHash mismatch (tamper refused)");
  const cases = p.sections.cases;
  const ids = new Set();
  for (const c of cases) {
    if (ids.has(c.caseId))
      fail("duplicate caseId refused (selective exclusion / " +
        "double-counting): " + c.caseId);
    ids.add(c.caseId);
  }
  const audited = cases.filter(c => c.humanLabel !== null).length;
  const abstentions = cases.filter(c => c.verify === "abstain").length;
  if (p.declared.totalCases !== cases.length)
    fail("declared totalCases " + p.declared.totalCases +
      " != cases present " + cases.length +
      " (selective exclusion refused)");
  if (p.declared.auditedCases !== audited)
    fail("declared auditedCases " + p.declared.auditedCases +
      " != human-labelled cases " + audited +
      " (selective exclusion refused)");
  if (p.declared.verifierAbstentions !== abstentions)
    fail("declared verifierAbstentions " +
      p.declared.verifierAbstentions + " != abstentions present " +
      abstentions + " (abstentions are counted, never hidden)");
}
function checkActorSeparation(actors) {
  const seen = {};
  for (const role of ROLES) {
    const id = actors[role].actorId;
    if (seen[id])
      fail("same actor in two roles refused: " + id + " is both " +
        seen[id] + " and " + role);
    seen[id] = role;
  }
  if (seen[actors.humanAuditor.actorId])
    fail("human auditor is also the " +
      seen[actors.humanAuditor.actorId] +
      " (audit independence refused)");
  const sharedFamilies = [];
  for (const [a, b] of PAIRS)
    if (actors[a].modelFamily === actors[b].modelFamily)
      sharedFamilies.push({ pair: [a, b],
        modelFamily: actors[a].modelFamily });
  return sharedFamilies;
}

/* ---- Measurement arithmetic ---- */
function outcome(c, role) { return c[STAGE_OF_ROLE[role]]; }
function pairwiseAgreement(cases) {
  return PAIRS.map(([a, b]) => {
    const rows = cases.filter(c =>
      outcome(c, a) !== "abstain" && outcome(c, b) !== "abstain");
    const n = rows.length;
    const agreements = rows.filter(c =>
      outcome(c, a) === outcome(c, b)).length;
    let pe = null, kappa = null;
    if (n > 0) {
      pe = CODES.reduce((s, code) => {
        const pa = rows.filter(c => outcome(c, a) === code).length / n;
        const pb = rows.filter(c => outcome(c, b) === code).length / n;
        return s + pa * pb;
      }, 0);
      /* pe = 1 (single category): kappa undefined, never 1. */
      kappa = pe >= 1 ? null : (agreements / n - pe) / (1 - pe);
    }
    return { pair: [a, b], n, agreements,
      disagreements: n - agreements,
      rawAgreement: n ? agreements / n : null, pe, kappa };
  });
}
function errorPhi(cases) {
  const audited = cases.filter(c => c.humanLabel !== null);
  const pairs = PAIRS.map(([a, b]) => {
    const rows = audited.filter(c =>
      outcome(c, a) !== "abstain" && outcome(c, b) !== "abstain");
    let both = 0, onlyA = 0, onlyB = 0, neither = 0;
    for (const c of rows) {
      const ea = outcome(c, a) !== c.humanLabel;
      const eb = outcome(c, b) !== c.humanLabel;
      if (ea && eb) both++;
      else if (ea) onlyA++;
      else if (eb) onlyB++;
      else neither++;
    }
    const den = Math.sqrt((both + onlyA) * (onlyB + neither) *
      (both + onlyB) * (onlyA + neither));
    return { pair: [a, b], n: rows.length,
      bothError: both, onlyFirstError: onlyA,
      onlySecondError: onlyB, neitherError: neither,
      /* Denominator 0 (a role never / always errs in the audited
       * set): phi undefined, never silently 0. */
      phi: den ? (both * neither - onlyA * onlyB) / den : null };
  });
  const defined = pairs.filter(p => p.phi !== null);
  const meanPhi = defined.length
    ? defined.reduce((s, p) => s + p.phi, 0) / defined.length : null;
  return { auditedN: audited.length, pairs,
    definedPairs: defined.length, meanErrorPhi: meanPhi,
    effectiveIndependentVotes: meanPhi === null ? null
      : 3 / (1 + 2 * Math.max(0, Math.min(1, meanPhi))) };
}
function humanAudit(cases) {
  const audited = cases.filter(c => c.humanLabel !== null);
  const decided = audited.filter(c => c.verify !== "abstain");
  const errors = decided.filter(c =>
    c.verify !== c.humanLabel).length;
  const n = decided.length;
  const p = n ? errors / n : null;
  let wilson95 = null;
  if (n) {
    const z = WILSON_Z, den = 1 + z * z / n;
    const centre = (p + z * z / (2 * n)) / den;
    const half = z * Math.sqrt(p * (1 - p) / n +
      z * z / (4 * n * n)) / den;
    wilson95 = [Math.max(0, centre - half),
      Math.min(1, centre + half)];
  }
  return { auditedN: audited.length, decidedN: n,
    abstentions: audited.length - n, errors,
    errorRate: p, wilson95,
    coverage: cases.length ? audited.length / cases.length : null,
    note: "verifier error rate over decided audited cases only; " +
      "audited abstentions reported separately, never as errors " +
      "or as correct" };
}
function meanOf(values) {
  const defined = values.filter(v => v !== null);
  return { mean: defined.length
      ? defined.reduce((s, v) => s + v, 0) / defined.length : null,
    defined: defined.length };
}

/* ---- Main measurement ---- */
function measureDecorrelation(packet) {
  const p = validatePacketShape(clone(packet));
  const stepsCompleted = [];
  verifySeals(p); stepsCompleted.push("verify-seals");
  const sharedFamilies = checkActorSeparation(p.sections.actors);
  stepsCompleted.push("check-actor-separation");
  const cases = p.sections.cases;
  const pairwise = pairwiseAgreement(cases);
  const unanimousRows = cases.filter(c => c.verify !== "abstain");
  const unanimous = unanimousRows.filter(c =>
    c.discover === c.investigate && c.investigate === c.verify).length;
  stepsCompleted.push("compute-agreement-kappa");
  const phi = errorPhi(cases);
  stepsCompleted.push("compute-error-phi");
  const audit = humanAudit(cases);
  stepsCompleted.push("compute-human-audit");

  const raw = meanOf(pairwise.map(x => x.rawAgreement));
  const kap = meanOf(pairwise.map(x => x.kappa));
  const recomputed = {
    meanRawAgreement: raw.mean,
    meanKappa: kap.mean,
    meanErrorPhi: phi.meanErrorPhi,
    effectiveIndependentVotes: phi.effectiveIndependentVotes,
    humanAuditErrorRate: audit.errorRate,
  };
  const discrepancies = [];
  for (const k of CLAIMED_METRICS) {
    const claimed = p.sections.claimed[k];
    if (claimed === null) continue; /* unclaimed: not compared */
    const got = recomputed[k];
    if (got === null || Math.abs(claimed - got) > TOLERANCE)
      discrepancies.push({ metric: k, claimed, recomputed: got });
  }
  const maxAgreement = Math.max.apply(null,
    pairwise.map(x => x.rawAgreement === null ? -1 : x.rawAgreement));
  const mirrorRisk = maxAgreement >= MIRROR_AGREEMENT_MIN &&
    audit.coverage < MIRROR_COVERAGE_MAX;
  const caps = [];
  if (sharedFamilies.length)
    caps.push("same-model-family: " + sharedFamilies.map(s =>
      s.pair.join("/") + " share " + s.modelFamily).join("; ") +
      " — same-model agreement is not corroboration");
  if (mirrorRisk)
    caps.push("mirror-risk: max pairwise agreement " +
      maxAgreement + " >= " + MIRROR_AGREEMENT_MIN +
      " with human-audit coverage " + audit.coverage + " < " +
      MIRROR_COVERAGE_MAX);
  stepsCompleted.push("verdict");
  const verdict = discrepancies.length ? "FAIL-DISCREPANCY"
    : caps.length ? "CONDITIONAL-SYNTHETIC-ONLY" : "SYNTHETIC-ONLY";
  return {
    version: VERSION, kind: "apexvoidx-decorrelation-dry-run",
    synthetic: true, evidenceClass: "synthetic-plumbing-only",
    notice: SYNTHETIC_NOTICE, stepsCompleted,
    counts: { totalCases: cases.length,
      verifierAbstentions: cases.filter(c =>
        c.verify === "abstain").length,
      auditedCases: audit.auditedN },
    pairwise,
    meanRawAgreement: raw.mean, meanKappa: kap.mean,
    definedKappaPairs: kap.defined,
    unanimousAgreement: { n: unanimousRows.length, unanimous,
      rate: unanimousRows.length
        ? unanimous / unanimousRows.length : null },
    errorPhi: phi,
    humanAudit: audit,
    mirrorRisk,
    mirrorThresholds: { agreementMin: MIRROR_AGREEMENT_MIN,
      coverageBelow: MIRROR_COVERAGE_MAX },
    sharedModelFamilies: sharedFamilies,
    caps, discrepancies,
    claimedVerdict: p.claimedVerdict,
    verdict,
    /* Pinned honesty fields: no synthetic outcome can move these. */
    verified: false, independent: false,
    independenceEstablished: false, ratingChange: false,
    realState: { cohort: "51/60", resolvedN: 0,
      labellersSecured: false, gateB: "FAIL/BLOCKED",
      rating: "3.8/5 frozen" },
  };
}

/* ---- Synthetic fixture (hand-verified; see docs) ----
 * 20 cases, binary codes. Decided (verifier not abstaining) type
 * counts (discover,investigate,verify): 111x6 110x1 101x1 100x1
 * 011x1 010x1 001x1 000x6, plus 11/abstain and 00/abstain.
 * Human labels on 10 decided cases realise error patterns:
 * all-three-err x1, discover-only x1, investigate-only x1,
 * verify-only x1, none x6. */
function syntheticSections() {
  const types = [
    /* [discover, investigate, verify, humanLabel|null] */
    [0, 0, 0, 1],            /* all three err */
    [0, 1, 1, 1],            /* discover only errs */
    [1, 0, 1, 1],            /* investigator only errs */
    [1, 1, 0, 1],            /* verifier only errs */
    [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1],   /* none err */
    [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0],   /* none err */
    [1, 1, 1, null], [1, 1, 1, null], [1, 1, 1, null],
    [0, 0, 0, null], [0, 0, 0, null],
    [1, 0, 0, null],
    [0, 1, 0, null],
    [0, 0, 1, null],
    [1, 1, "abstain", null],
    [0, 0, "abstain", null],
  ];
  const cases = types.map((t, i) => ({
    caseId: "synthetic-case-" + String(i + 1).padStart(2, "0"),
    discover: t[0], investigate: t[1], verify: t[2],
    sealSeq: { discover: 3 * i + 1, investigate: 3 * i + 2,
      verify: 3 * i + 3 },
    humanLabel: t[3],
  }));
  return {
    actors: {
      discoverer: { actorId: "synthetic-discoverer",
        modelFamily: "synthetic-family-a",
        kind: "synthetic-persona" },
      investigator: { actorId: "synthetic-investigator",
        modelFamily: "synthetic-family-b",
        kind: "synthetic-persona" },
      verifier: { actorId: "synthetic-verifier",
        modelFamily: "synthetic-family-c",
        kind: "synthetic-persona" },
      humanAuditor: { actorId: "synthetic-human-auditor",
        modelFamily: "human",
        kind: "synthetic-persona" },
    },
    cases,
    claimed: {
      /* Hand-verified in docs/decorrelation-dry-run-b54.md. */
      meanRawAgreement: 106 / 135,
      meanKappa: 77 / 135,
      meanErrorPhi: 0.375,
      effectiveIndependentVotes: 12 / 7,
      humanAuditErrorRate: 0.2,
    },
  };
}
function sealPacket(sections, declared, claimedVerdict) {
  const s = clone(sections);
  const manifest = {};
  for (const kind of SECTION_KINDS)
    manifest[kind] = { sha256: hashOf(kind, s[kind]),
      count: sectionCount(kind, s[kind]) };
  const cases = s.cases;
  return {
    kind: "apexvoidx-sealed-decorrelation-packet",
    version: VERSION, synthetic: true, steps: STEPS.slice(),
    manifest, manifestHash: hashOf("manifest", manifest),
    declared: declared || {
      totalCases: cases.length,
      auditedCases: cases.filter(c => c.humanLabel !== null).length,
      verifierAbstentions: cases.filter(c =>
        c.verify === "abstain").length,
    },
    sections: s,
    claimedVerdict: claimedVerdict || "SYNTHETIC-ONLY",
  };
}
function syntheticPacket() { return sealPacket(syntheticSections()); }

/* ---- Scenario walk (CLI simulate) ---- */
function scenario(name, expect, fn) {
  try {
    const got = fn();
    return { name, expect, got, pass: got === expect };
  } catch (e) {
    return { name, expect, got: "refused: " + e.message,
      pass: expect === "refused" };
  }
}
function mutated(fn, declared) {
  const s = syntheticSections();
  for (const k of CLAIMED_METRICS) s.claimed[k] = null;
  fn(s);
  return sealPacket(s, declared);
}
function mirrorSections(auditedCount) {
  const cases = [];
  for (let i = 0; i < 50; i++) {
    const code = i % 2;
    cases.push({
      caseId: "synthetic-mirror-" + String(i + 1).padStart(2, "0"),
      discover: code, investigate: code,
      verify: i === 0 ? 1 - code : code,
      sealSeq: { discover: 3 * i + 1, investigate: 3 * i + 2,
        verify: 3 * i + 3 },
      humanLabel: i < auditedCount ? code : null,
    });
  }
  const s = syntheticSections();
  s.cases = cases;
  for (const k of CLAIMED_METRICS) s.claimed[k] = null;
  return s;
}
function simulate() {
  const main = measureDecorrelation(syntheticPacket());
  const scenarios = [];
  scenarios.push(scenario("main-walk-synthetic-only",
    "SYNTHETIC-ONLY", () => main.verdict));
  scenarios.push(scenario("same-actor-two-roles-refused", "refused",
    () => measureDecorrelation(mutated(s => {
      s.actors.verifier.actorId = s.actors.discoverer.actorId;
    })).verdict));
  scenarios.push(scenario("auditor-is-role-actor-refused", "refused",
    () => measureDecorrelation(mutated(s => {
      s.actors.humanAuditor.actorId = s.actors.verifier.actorId;
    })).verdict));
  scenarios.push(scenario("same-model-family-capped-conditional",
    "CONDITIONAL-SYNTHETIC-ONLY",
    () => measureDecorrelation(mutated(s => {
      s.actors.verifier.modelFamily =
        s.actors.investigator.modelFamily;
    })).verdict));
  scenarios.push(scenario("mirror-risk-flagged-and-capped",
    "CONDITIONAL-SYNTHETIC-ONLY mirrorRisk=true",
    () => {
      const out = measureDecorrelation(
        sealPacket(mirrorSections(5)));
      return out.verdict + " mirrorRisk=" + out.mirrorRisk;
    }));
  scenarios.push(scenario("high-agreement-audited-no-mirror-flag",
    "SYNTHETIC-ONLY mirrorRisk=false",
    () => {
      const out = measureDecorrelation(
        sealPacket(mirrorSections(25)));
      return out.verdict + " mirrorRisk=" + out.mirrorRisk;
    }));
  scenarios.push(scenario("selective-exclusion-refused", "refused",
    () => measureDecorrelation(mutated(s => {
      s.cases = s.cases.slice(0, 19);
    }, { totalCases: 20, auditedCases: 10,
      verifierAbstentions: 2 })).verdict));
  scenarios.push(scenario("content-bearing-input-refused", "refused",
    () => measureDecorrelation(mutated(s => {
      s.cases[0].claim = "synthetic placeholder text";
    })).verdict));
  scenarios.push(scenario("out-of-order-sealing-refused", "refused",
    () => measureDecorrelation(mutated(s => {
      const t = s.cases[0].sealSeq.investigate;
      s.cases[0].sealSeq.investigate = s.cases[0].sealSeq.verify;
      s.cases[0].sealSeq.verify = t;
    })).verdict));
  scenarios.push(scenario("out-of-order-steps-refused", "refused",
    () => {
      const p = syntheticPacket();
      const t = p.steps[2]; p.steps[2] = p.steps[3]; p.steps[3] = t;
      return measureDecorrelation(p).verdict;
    }));
  scenarios.push(scenario("tampered-case-refused", "refused",
    () => {
      const p = syntheticPacket();
      p.sections.cases[0].verify = 1;
      return measureDecorrelation(p).verdict;
    }));
  scenarios.push(scenario("claimed-metric-mismatch-discrepancy",
    "FAIL-DISCREPANCY",
    () => measureDecorrelation(mutated(s => {
      s.claimed.meanKappa = 0.99;
    })).verdict));
  scenarios.push(scenario("claimed-verified-refused", "refused",
    () => measureDecorrelation(
      sealPacket(syntheticSections(), null, "VERIFIED")).verdict));
  scenarios.push(scenario("discoverer-abstain-refused", "refused",
    () => measureDecorrelation(mutated(s => {
      s.cases[0].discover = "abstain";
    })).verdict));
  scenarios.push(scenario("non-synthetic-packet-refused", "refused",
    () => {
      const p = syntheticPacket(); p.synthetic = false;
      return measureDecorrelation(p).verdict;
    }));
  const passed = scenarios.filter(s => s.pass).length;
  return {
    version: VERSION, kind: "apexvoidx-decorrelation-dry-run",
    synthetic: true, evidenceClass: "synthetic-plumbing-only",
    notice: SYNTHETIC_NOTICE, steps: STEPS,
    realState: { cohort: "51/60", resolvedN: 0,
      labellersSecured: false, gateB: "FAIL/BLOCKED",
      rating: "3.8/5 frozen" },
    mainWalk: main, scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: [
      "Synthetic plumbing only: no real three-role outcomes were " +
        "measured, nobody labelled, and same-model work is " +
        "UNVERIFIED, not corroboration.",
      "Agreement/kappa/phi on synthetic outcomes say nothing " +
        "about whether real roles are decorrelated; that needs " +
        "real sealed stage outcomes plus secured human labellers.",
      "Mirror-risk thresholds (agreement >= 0.98, coverage < " +
        "0.20) are dry-run heuristics, not owner-approved bars.",
      "Hashes prove internal packet consistency, not originality: " +
        "external anchoring (A7) is not performed and remains an " +
        "owner decision.",
      "Nothing was contacted, spent, published, pushed or " +
        "deployed; the frozen grader and 3.8/5 rating are untouched.",
    ],
  };
}

module.exports = {
  VERSION, STEPS, ROLES, PAIRS, VERDICTS, SYNTHETIC_NOTICE,
  MIRROR_AGREEMENT_MIN, MIRROR_COVERAGE_MAX, TOLERANCE,
  validatePacketShape, measureDecorrelation,
  pairwiseAgreement, errorPhi, humanAudit,
  syntheticSections, sealPacket, syntheticPacket, simulate,
};

/* CLI (offline; synthetic only):
 *   node tools/decorrelation-dry-run.js simulate
 *   node tools/decorrelation-dry-run.js check <packet.json>
 * Exit 0 = scenarios all as expected / synthetic verdict;
 * 1 = FAIL-DISCREPANCY or scenario mismatch; 2 = usage/refused. */
if (require.main === module) {
  const fs = require("node:fs");
  const args = process.argv.slice(2);
  try {
    if (args.length === 1 && args[0] === "simulate") {
      const out = simulate();
      process.stdout.write(JSON.stringify(out, null, 2) + "\n");
      process.exit(out.summary.allPassed ? 0 : 1);
    } else if (args.length === 2 && args[0] === "check") {
      const packet = JSON.parse(fs.readFileSync(args[1], "utf8"));
      const out = measureDecorrelation(packet);
      process.stdout.write(JSON.stringify(out, null, 2) + "\n");
      process.exit(out.verdict === "FAIL-DISCREPANCY" ? 1 : 0);
    } else {
      console.error("usage: node tools/decorrelation-dry-run.js " +
        "simulate | check <packet.json>");
      process.exit(2);
    }
  } catch (e) {
    console.error("refused: " + e.message);
    process.exit(2);
  }
}
