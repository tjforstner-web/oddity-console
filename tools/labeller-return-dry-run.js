"use strict";
/* ApexVoidX B64: synthetic labeller label-return validation +
 * kappa sealing + adjudication dry-run validator (Gate B).
 *
 * Why: B63 rehearsed packet distribution/receipt. The next step
 * had never been rehearsed: two blind label submissions come
 * back, are validated and sealed, Cohen's kappa is computed and
 * sealed BEFORE adjudication, and only then does a distinct
 * adjudicator resolve exactly the disagreement / single-
 * abstention set. That is where a quietly dropped case
 * (selective exclusion), labels edited after kappa, kappa
 * inflated or computed over abstentions, adjudication started
 * before kappa was sealed, the adjudicator being one of the
 * labellers, or abstentions silently guessed would corrupt a
 * real Gate B read. This tool validates that step now, offline
 * and fail-closed, on SYNTHETIC label codes generated in-code.
 *
 * Real state, unchanged: cohort 51/60 included, 3 excluded,
 * queue 60 (counts only — no real claim content inspected,
 * labelled, scored or echoed), resolved predictions N=0,
 * independent labellers unsecured (owner route/pay decision
 * pending; nobody contacted, nothing spent, no real labels
 * exist), Gate B FAIL/BLOCKED, rating 3.8/5 frozen, frozen
 * grader/scoring untouched, nothing published or deployed.
 *
 * Protocol validated:
 *  - Sealed manifest, hashes/counts only; content-bearing
 *    fields (claim/passage/rationale/arm/grade/…) anywhere are
 *    refused whole, value never echoed. The only label material
 *    in the record is synthetic per-case label CODES
 *    (supported|contradicted|uncertain|abstain) keyed by
 *    synthetic case refs; reports carry hashes/counts only.
 *  - Exactly two labeller submissions + a distinct adjudicator,
 *    all pairwise distinct from intake/scorer/tuner/owner.
 *  - Each submission covers EXACTLY the sealed case set (no
 *    missing/extra/duplicate case — selective exclusion is
 *    refused even resealed), counts recomputed, hash sealed.
 *  - Labels sealed before kappa: the kappa seal binds both
 *    submission hashes and is timestamped after both
 *    submissions; kappa/agreement/contingency are recomputed
 *    from the sealed codes (cross-checked against the frozen
 *    prediction-ledger labellingAgreement) — a supplied kappa
 *    is never trusted. Abstention pairs are excluded from
 *    kappa n and accounted, never guessed or folded in.
 *  - Adjudication only after kappa sealed: adjudication binds
 *    the kappa hash, starts after the kappa seal, is performed
 *    by the distinct adjudicator, and decides EXACTLY the
 *    disagreement + single-abstention set. Agreed cases and
 *    both-abstain cases must not be adjudicated (deciding a
 *    both-abstain case would guess an abstention). The
 *    adjudicator may abstain; that case stays unresolved.
 *  - Exact partition: cases = agreed + adjudicatedDecided +
 *    unresolvedAbstain; a claimed partition that disagrees
 *    yields FAIL-DISCREPANCY with both numbers, never hidden.
 *
 * Honesty pins: best verdict SYNTHETIC-ONLY; verified,
 * independenceProven, labellersSecured, gatePass and
 * ratingChange are pinned false in every output. Input claiming
 * any of them true is refused. Same-model work is
 * IMPLEMENTED-UNVERIFIED, not independent verification; a
 * consistent rewrite of the whole record including the manifest
 * anchor is undetectable inside one record — external anchoring
 * (A7) remains an owner decision. Identity/humanity/independence
 * of any future real labeller remain caller-asserted; this tool
 * proves return/kappa/adjudication mechanics only. */

const hal = require("../site/assets/human-audit-labelling.js");
const ce = require("../site/assets/competitive-engine.js");
const pl = require("../site/assets/prediction-ledger.js");

const VERSION = "labeller-return-dry-run-v1-2026-12-28";
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B64): cases, labellers, label codes, " +
  "kappa and adjudication are generated in-code. This validates " +
  "the label-return/kappa-sealing/adjudication protocol only — " +
  "it is not VERIFIED, proves no independence, secures no " +
  "labellers, is not a Gate B pass and is not a rating input " +
  "(rating 3.8/5 frozen). Real state unchanged: cohort 51/60 " +
  "included, 3 excluded, queue 60, resolved N=0, labellers " +
  "unsecured (owner-blocked), Gate B FAIL/BLOCKED, no real " +
  "labels exist and nobody was contacted.";
const SLOTS = ["labeller1", "labeller2"];
const ROLE_KEYS = ["labeller1", "labeller2", "adjudicator",
  "intake", "scorer", "tuner", "owner"];
const LABEL_CODES = ["supported", "contradicted", "uncertain",
  "abstain"];
const DECIDED_CODES = LABEL_CODES.slice(0, 3);
const KAPPA_FLOOR = 0.40; /* B13/prediction-ledger floor */
const MIN_CASES = 48;     /* cohort frame floor (B29/B43/B63) */
const MAX_CASES = 84;
const CONTENT_FIELDS = ["claim", "claims", "proposition",
  "passage", "passages", "text", "expectedLabel", "systemVerdict",
  "verdict", "arm", "arms", "armOutputs", "grade", "grades",
  "score", "scores", "rationale", "queue", "cohortCases",
  "evidence", "url", "gold", "outcome"];
const HONESTY_CLAIMS = ["verified", "independenceProven",
  "labellersSecured", "gatePass", "ratingChange"];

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
function isSlug(v) {
  return typeof v === "string" && /^[a-z0-9][a-z0-9-]{2,63}$/.test(v);
}
function parseTime(v, what) {
  const t = Date.parse(v || "");
  if (isNaN(t)) fail(what + " must be a timestamp");
  return t;
}
function round4(x) { return x === null ? null : Number(x.toFixed(4)); }
function allowlist(obj, allowed, what) {
  if (!plainObject(obj)) fail(what + " must be an object");
  for (const k of Object.keys(obj)) {
    if (CONTENT_FIELDS.indexOf(k) >= 0)
      fail("refused content-bearing field '" + k + "' in " + what +
        ": return records carry hashes/counts and synthetic " +
        "label codes only, never claim, passage, rationale, " +
        "arm or grade material");
    if (HONESTY_CLAIMS.indexOf(k) >= 0 && obj[k] === true)
      fail("refused honesty claim '" + k + ": true' in " + what +
        ": a synthetic dry run is never verified, independence-" +
        "proven, labeller-secured, a gate pass or a rating change");
    if (allowed.indexOf(k) < 0)
      fail("refused unknown field '" + k + "' in " + what +
        ": allowlist is " + allowed.join(", "));
  }
}

/* ---- Synthetic case refs + hand-verified label fixture ---- */
function syntheticCaseRefs(n) {
  const refs = [];
  for (let i = 0; i < n; i++)
    refs.push("synthetic-b64-case-" + String(i).padStart(3, "0"));
  return refs;
}
function caseSetHashFor(refs) {
  return hashOf("case-set", refs.slice().sort());
}
/* Hand-verified 60-case fixture. Both-decided contingency
 * (labeller1 rows x labeller2 cols, S/C/U):
 *   S: 20 3 2   C: 2 15 1   U: 1 2 8   -> n=54, agree=43
 *   marginals L1 25/18/11, L2 23/20/11
 *   po = 43/54; pe = (25*23+18*20+11*11)/54^2 = 1056/2916
 *   kappa = (po-pe)/(1-pe) = 1266/1860 = 211/310 = 0.6806
 * Plus 6 abstention cases: L1 abstain/L2 supported x2,
 * L1 contradicted/L2 abstain x1, both abstain x3.
 * L1 abstains 5, L2 abstains 4, single-abstain 3, both 3.
 * Disagreements 11; adjudication set 11+3 = 14. */
const FIXTURE_BLOCKS = [
  ["supported", "supported", 20], ["supported", "contradicted", 3],
  ["supported", "uncertain", 2], ["contradicted", "supported", 2],
  ["contradicted", "contradicted", 15],
  ["contradicted", "uncertain", 1], ["uncertain", "supported", 1],
  ["uncertain", "contradicted", 2], ["uncertain", "uncertain", 8],
  ["abstain", "supported", 2], ["contradicted", "abstain", 1],
  ["abstain", "abstain", 3],
];
function fixturePairs() {
  const pairs = [];
  for (const [a, b, n] of FIXTURE_BLOCKS)
    for (let i = 0; i < n; i++) pairs.push([a, b]);
  return pairs;
}

/* ---- Kappa recomputation (never trusted from input) ---- */
function computeAgreement(pairs) {
  /* pairs: [code1, code2] per case. Abstention pairs are
   * excluded from kappa n and accounted separately. */
  const decided = pairs.filter(p =>
    p[0] !== "abstain" && p[1] !== "abstain");
  const contingency = {};
  for (const a of DECIDED_CODES) {
    contingency[a] = {};
    for (const b of DECIDED_CODES) contingency[a][b] = 0;
  }
  let agree = 0;
  for (const [a, b] of decided) {
    contingency[a][b]++;
    if (a === b) agree++;
  }
  const n = decided.length;
  let agreement = null, kappa = null, pe = null;
  if (n > 0) {
    agreement = agree / n;
    pe = 0;
    for (const c of DECIDED_CODES) {
      const row = DECIDED_CODES.reduce(
        (s, b) => s + contingency[c][b], 0);
      const col = DECIDED_CODES.reduce(
        (s, a) => s + contingency[a][c], 0);
      pe += (row / n) * (col / n);
    }
    kappa = pe === 1 ? null : (agreement - pe) / (1 - pe);
  }
  /* Cross-check against the frozen prediction-ledger engine. */
  const frozen = pl.labellingAgreement(decided);
  if (frozen.n !== n || frozen.agreement !== round4(agreement) ||
      frozen.kappa !== round4(kappa))
    fail("internal kappa cross-check against frozen " +
      "labellingAgreement disagrees (refused whole)");
  return { n, agree, agreement: round4(agreement),
    pe: round4(pe), kappa: round4(kappa), contingency };
}
function countsFor(codes) {
  const counts = {};
  for (const c of LABEL_CODES) counts[c] = 0;
  for (const c of codes) counts[c]++;
  return counts;
}
function needsAdjudication(pair) {
  const [a, b] = pair;
  if (a === "abstain" && b === "abstain") return false;
  return a !== b; /* disagreement or exactly one abstention */
}

/* ---- Sealing helpers (builder + test tamper/reseal) ---- */
function sealManifest(manifest) {
  const m = clone(manifest);
  delete m.manifestHash;
  m.manifestHash = hashOf("manifest", m);
  return m;
}
function sealSubmission(sub) {
  const s = clone(sub);
  delete s.submissionHash;
  s.submissionHash = hashOf("submission", s);
  return s;
}
function sealKappa(kappaSeal) {
  const k = clone(kappaSeal);
  delete k.kappaHash;
  k.kappaHash = hashOf("kappa-seal", k);
  return k;
}
function sealAdjudication(adj) {
  const a = clone(adj);
  delete a.adjudicationHash;
  a.adjudicationHash = hashOf("adjudication", a);
  return a;
}
/* Recompute hashes only (not counts/kappa/sets): a resealed
 * tamper must still be refused on substance by the validator. */
function resealAll(record) {
  record.manifest = sealManifest(record.manifest);
  record.submissions = record.submissions.map(sealSubmission);
  if (record.kappaSeal) {
    record.kappaSeal.submissionHashes =
      record.submissions.map(s => s.submissionHash);
    record.kappaSeal = sealKappa(record.kappaSeal);
  }
  if (record.adjudication) {
    if (record.kappaSeal)
      record.adjudication.kappaHash = record.kappaSeal.kappaHash;
    record.adjudication = sealAdjudication(record.adjudication);
  }
  return record;
}

/* ---- Synthetic record builder (in-code only) ---- */
const DEFAULT_ROLES = Object.freeze({
  labeller1: "synthetic-labeller-1",
  labeller2: "synthetic-labeller-2",
  adjudicator: "synthetic-adjudicator",
  intake: "synthetic-intake", scorer: "synthetic-scorer",
  tuner: "synthetic-tuner", owner: "synthetic-owner",
});
/* spec: {pairs, roles, stage: labels|kappa|complete,
 * adjudicatorAbstains, claimedPartition, policy} */
function buildRecord(spec) {
  spec = spec || {};
  const pairs = spec.pairs || fixturePairs();
  const caseCount = pairs.length;
  const refs = syntheticCaseRefs(caseCount);
  const roles = Object.assign({}, DEFAULT_ROLES, spec.roles || {});
  const manifest = sealManifest({
    packetId: "synthetic-b64-packet-001",
    synthetic: true, caseCount,
    caseSetHash: caseSetHashFor(refs),
    sealedAt: "2027-01-10T12:00:00Z",
  });
  const submittedAt = ["2027-01-12T10:00:00Z",
    "2027-01-12T11:00:00Z"];
  const submissions = SLOTS.map((slot, i) => sealSubmission({
    slot, labellerId: roles[slot], submittedAt: submittedAt[i],
    entries: refs.map((caseRef, j) =>
      ({ caseRef, label: pairs[j][i] })),
    counts: countsFor(pairs.map(p => p[i])),
  }));
  const stage = spec.stage || "complete";
  let kappaSeal = null, adjudication = null;
  if (stage !== "labels") {
    const agg = computeAgreement(pairs);
    kappaSeal = sealKappa({
      sealedAt: "2027-01-12T12:00:00Z",
      submissionHashes: submissions.map(s => s.submissionHash),
      labelsHash: hashOf("labels",
        submissions.map(s => s.submissionHash)),
      n: agg.n, agree: agg.agree, agreement: agg.agreement,
      kappa: agg.kappa, contingency: agg.contingency,
    });
  }
  if (stage === "complete") {
    const abstains = spec.adjudicatorAbstains === undefined
      ? 1 : spec.adjudicatorAbstains;
    let seen = 0;
    const decisions = [];
    refs.forEach((caseRef, j) => {
      if (!needsAdjudication(pairs[j])) return;
      seen++;
      const decision = seen <= abstains ? "abstain"
        : (pairs[j][0] !== "abstain" ? pairs[j][0] : pairs[j][1]);
      decisions.push({ caseRef, decision });
    });
    adjudication = sealAdjudication({
      adjudicatorId: roles.adjudicator,
      startedAt: "2027-01-13T09:00:00Z",
      completedAt: "2027-01-13T15:00:00Z",
      kappaHash: kappaSeal.kappaHash,
      decisions,
      counts: countsFor(decisions.map(d => d.decision)),
    });
  }
  const record = {
    kind: "apexvoidx-labeller-return",
    version: VERSION, synthetic: true,
    manifest, roles,
    policy: spec.policy || {
      adjudicationBeforeKappaSeal: false,
      abstentionsGuessed: false,
      selectiveExclusion: false,
    },
    submissions, kappaSeal, adjudication,
    asOf: "2027-01-13T16:00:00Z",
  };
  if (spec.claimedPartition)
    record.claimedPartition = spec.claimedPartition;
  return record;
}

/* ---- Validator ---- */
function validateReturn(record) {
  allowlist(record, ["kind", "version", "synthetic", "manifest",
    "roles", "policy", "submissions", "kappaSeal",
    "adjudication", "asOf", "claimedPartition"], "return record");
  if (record.kind !== "apexvoidx-labeller-return" ||
      record.version !== VERSION)
    fail("record kind/version must be the B64 return record");
  if (record.synthetic !== true)
    fail("refused non-synthetic record: this validator rehearses " +
      "label return on synthetic codes only; no real labels " +
      "are created or validated here");
  const asOf = parseTime(record.asOf, "asOf");

  /* Manifest: hashes/counts only, sealed, case-count floor. */
  const m = record.manifest;
  allowlist(m, ["packetId", "synthetic", "caseCount",
    "caseSetHash", "sealedAt", "manifestHash"], "manifest");
  if (!isSlug(m.packetId) || m.packetId.indexOf("synthetic-") !== 0)
    fail("manifest packetId must be a synthetic- slug");
  if (m.synthetic !== true) fail("manifest must be synthetic");
  if (!Number.isInteger(m.caseCount) ||
      m.caseCount < MIN_CASES || m.caseCount > MAX_CASES)
    fail("manifest caseCount " + m.caseCount + " refused: " +
      "return frame is " + MIN_CASES + ".." + MAX_CASES +
      " cases (floor refused even resealed)");
  if (!isHash(m.caseSetHash) || !isHash(m.manifestHash))
    fail("manifest hashes must be sha256 hex");
  const sealedAt = parseTime(m.sealedAt, "manifest sealedAt");
  if (sealManifest(m).manifestHash !== m.manifestHash)
    fail("manifestHash mismatch (manifest edited after sealing; " +
      "refused whole)");
  const refs = syntheticCaseRefs(m.caseCount);
  if (caseSetHashFor(refs) !== m.caseSetHash)
    fail("manifest caseSetHash does not bind the synthetic case " +
      "set for its caseCount (refused even resealed)");
  const refSet = new Set(refs);

  /* Policy floors, refused if weakened even resealed. */
  allowlist(record.policy, ["adjudicationBeforeKappaSeal",
    "abstentionsGuessed", "selectiveExclusion"], "policy");
  if (record.policy.adjudicationBeforeKappaSeal !== false)
    fail("weakened policy refused even resealed: adjudication " +
      "only after kappa is sealed");
  if (record.policy.abstentionsGuessed !== false)
    fail("weakened policy refused even resealed: abstentions " +
      "are accounted, never guessed");
  if (record.policy.selectiveExclusion !== false)
    fail("weakened policy refused even resealed: every sealed " +
      "case must be accounted, none selectively excluded");

  /* Roles: exactly two labellers + adjudicator, pairwise
   * distinct from intake/scorer/tuner/owner. */
  allowlist(record.roles, ROLE_KEYS, "roles");
  for (const k of ROLE_KEYS) {
    if (!isSlug(record.roles[k]) ||
        record.roles[k].indexOf("synthetic-") !== 0)
      fail("role " + k + " must be a synthetic- slug (no real " +
        "person is named or contacted by this dry run)");
  }
  const roleValues = ROLE_KEYS.map(k => record.roles[k]);
  if (new Set(roleValues).size !== ROLE_KEYS.length)
    fail("role separation violated: labeller1, labeller2, " +
      "adjudicator, intake, scorer, tuner and owner must be " +
      "pairwise distinct people (same-person refused even " +
      "resealed)");

  /* Submissions: exactly two, exact case set, sealed. */
  if (!Array.isArray(record.submissions) ||
      record.submissions.length !== 2)
    fail("exactly two labeller submissions are required");
  const bySlot = {};
  for (const s of record.submissions) {
    allowlist(s, ["slot", "labellerId", "submittedAt", "entries",
      "counts", "submissionHash"], "submission");
    if (SLOTS.indexOf(s.slot) < 0 || bySlot[s.slot])
      fail("submissions must be exactly one per labeller slot");
    bySlot[s.slot] = s;
    if (s.labellerId !== record.roles[s.slot])
      fail("submission " + s.slot + " labellerId does not match " +
        "the sealed role for that slot");
    if (parseTime(s.submittedAt, "submittedAt") <= sealedAt)
      fail("submission " + s.slot + " predates the sealed " +
        "manifest (out-of-order refused even resealed)");
    if (!Array.isArray(s.entries) ||
        s.entries.length !== m.caseCount)
      fail("submission " + s.slot + " must cover exactly the " +
        m.caseCount + " sealed cases (short/over return is " +
        "selective exclusion, refused even resealed)");
    const seen = new Set();
    for (const e of s.entries) {
      allowlist(e, ["caseRef", "label"], "label entry");
      if (!refSet.has(e.caseRef))
        fail("submission " + s.slot + " carries a case ref " +
          "outside the sealed case set (refused even resealed)");
      if (seen.has(e.caseRef))
        fail("submission " + s.slot + " duplicates a case " +
          "(refused even resealed)");
      seen.add(e.caseRef);
      if (LABEL_CODES.indexOf(e.label) < 0)
        fail("submission " + s.slot + " label code must be " +
          LABEL_CODES.join("|"));
    }
    allowlist(s.counts, LABEL_CODES, "submission counts");
    const recomputed = countsFor(s.entries.map(e => e.label));
    if (hal.canonical(recomputed) !== hal.canonical(s.counts))
      fail("submission " + s.slot + " counts disagree with its " +
        "sealed label codes (refused even resealed)");
    if (!isHash(s.submissionHash) ||
        sealSubmission(s).submissionHash !== s.submissionHash)
      fail("submission " + s.slot + " hash mismatch (labels " +
        "edited after sealing; refused whole)");
  }
  const labelOf = {};
  for (const slot of SLOTS) {
    labelOf[slot] = {};
    for (const e of bySlot[slot].entries)
      labelOf[slot][e.caseRef] = e.label;
  }
  const pairs = refs.map(r =>
    [labelOf.labeller1[r], labelOf.labeller2[r]]);
  const agg = computeAgreement(pairs);
  const partition = {
    cases: m.caseCount,
    agreed: pairs.filter(p => p[0] === p[1] &&
      p[0] !== "abstain").length,
    disagreements: pairs.filter(p => p[0] !== p[1] &&
      p[0] !== "abstain" && p[1] !== "abstain").length,
    singleAbstain: pairs.filter(p =>
      (p[0] === "abstain") !== (p[1] === "abstain")).length,
    bothAbstain: pairs.filter(p => p[0] === "abstain" &&
      p[1] === "abstain").length,
    kappaPairs: agg.n,
    adjudicationSet: pairs.filter(needsAdjudication).length,
    adjudicatedDecided: 0,
    adjudicatorAbstained: 0,
    unresolvedAbstain: 0,
    finalDecided: 0,
  };

  /* Kappa seal: after both submissions, binds their hashes,
   * values recomputed — never trusted. */
  let kappaOut = null;
  if (record.kappaSeal !== null) {
    const k = record.kappaSeal;
    allowlist(k, ["sealedAt", "submissionHashes", "labelsHash",
      "n", "agree", "agreement", "kappa", "contingency",
      "kappaHash"], "kappa seal");
    const kAt = parseTime(k.sealedAt, "kappa sealedAt");
    for (const slot of SLOTS)
      if (kAt <= parseTime(bySlot[slot].submittedAt, "submittedAt"))
        fail("kappa sealed before both label submissions were " +
          "sealed (labels sealed before kappa; out-of-order " +
          "refused even resealed)");
    const expectedHashes = SLOTS.map(
      slot => bySlot[slot].submissionHash);
    if (hal.canonical(k.submissionHashes) !==
        hal.canonical(expectedHashes))
      fail("kappa seal does not bind both sealed submission " +
        "hashes (labels edited after kappa, or kappa computed " +
        "over other labels; refused even resealed)");
    if (k.labelsHash !== hashOf("labels", expectedHashes))
      fail("kappa labelsHash mismatch (refused even resealed)");
    if (k.n !== agg.n || k.agree !== agg.agree ||
        k.agreement !== agg.agreement || k.kappa !== agg.kappa ||
        hal.canonical(k.contingency) !==
          hal.canonical(agg.contingency))
      fail("kappa seal values disagree with recomputation from " +
        "the sealed label codes: recomputed n=" + agg.n +
        " agree=" + agg.agree + " agreement=" + agg.agreement +
        " kappa=" + agg.kappa + " (abstention pairs excluded " +
        "from n; inflated kappa/n refused even resealed)");
    if (!isHash(k.kappaHash) ||
        sealKappa(k).kappaHash !== k.kappaHash)
      fail("kappaHash mismatch (kappa seal edited; refused whole)");
    kappaOut = { n: agg.n, agree: agg.agree,
      agreement: agg.agreement, pe: agg.pe, kappa: agg.kappa,
      kappaFloor: KAPPA_FLOOR,
      kappaBelowFloor: agg.kappa === null || agg.kappa < KAPPA_FLOOR,
      contingency: agg.contingency, kappaHash: k.kappaHash,
      labelsHash: k.labelsHash };
  }

  /* Adjudication: only after kappa sealed, exact set. */
  if (record.adjudication !== null) {
    if (record.kappaSeal === null)
      fail("adjudication before kappa sealed refused: kappa " +
        "must be computed and sealed from the sealed labels " +
        "before any adjudication");
    const a = record.adjudication;
    allowlist(a, ["adjudicatorId", "startedAt", "completedAt",
      "kappaHash", "decisions", "counts", "adjudicationHash"],
      "adjudication");
    if (a.adjudicatorId !== record.roles.adjudicator)
      fail("adjudication must be by the distinct adjudicator, " +
        "never a labeller/intake/scorer/tuner/owner (same-" +
        "person refused even resealed)");
    const started = parseTime(a.startedAt, "adjudication startedAt");
    const completed = parseTime(a.completedAt,
      "adjudication completedAt");
    if (started <= parseTime(record.kappaSeal.sealedAt,
        "kappa sealedAt"))
      fail("adjudication started before kappa was sealed " +
        "(out-of-order refused even resealed)");
    if (completed < started || completed > asOf)
      fail("adjudication completion is out of order vs start/asOf");
    if (a.kappaHash !== record.kappaSeal.kappaHash)
      fail("adjudication does not bind the sealed kappa hash " +
        "(refused even resealed)");
    if (!Array.isArray(a.decisions))
      fail("adjudication decisions must be an array");
    const expectedSet = new Set(refs.filter((r, j) =>
      needsAdjudication(pairs[j])));
    const seen = new Set();
    for (const d of a.decisions) {
      allowlist(d, ["caseRef", "decision"], "adjudication decision");
      if (LABEL_CODES.indexOf(d.decision) < 0)
        fail("adjudication decision code must be " +
          LABEL_CODES.join("|"));
      if (seen.has(d.caseRef))
        fail("adjudication duplicates a case (refused even " +
          "resealed)");
      seen.add(d.caseRef);
      if (!expectedSet.has(d.caseRef)) {
        const pair = pairs[refs.indexOf(d.caseRef)];
        if (pair && pair[0] === "abstain" && pair[1] === "abstain")
          fail("adjudication of a both-abstain case refused: " +
            "abstentions are accounted, never guessed");
        fail("adjudication decides a case outside the " +
          "disagreement/single-abstention set (agreed cases " +
          "must not be re-decided; refused even resealed)");
      }
    }
    if (seen.size !== expectedSet.size)
      fail("adjudication must decide exactly the " +
        expectedSet.size + "-case disagreement/single-" +
        "abstention set (missing case is selective exclusion, " +
        "refused even resealed)");
    allowlist(a.counts, LABEL_CODES, "adjudication counts");
    const recomputed = countsFor(a.decisions.map(d => d.decision));
    if (hal.canonical(recomputed) !== hal.canonical(a.counts))
      fail("adjudication counts disagree with its decisions " +
        "(refused even resealed)");
    if (!isHash(a.adjudicationHash) ||
        sealAdjudication(a).adjudicationHash !== a.adjudicationHash)
      fail("adjudicationHash mismatch (edited after sealing; " +
        "refused whole)");
    partition.adjudicatedDecided =
      a.decisions.filter(d => d.decision !== "abstain").length;
    partition.adjudicatorAbstained =
      a.decisions.filter(d => d.decision === "abstain").length;
  }
  partition.unresolvedAbstain = partition.bothAbstain +
    partition.adjudicatorAbstained;
  partition.finalDecided = partition.agreed +
    partition.adjudicatedDecided;
  if (record.adjudication !== null &&
      partition.cases !== partition.finalDecided +
        partition.unresolvedAbstain)
    fail("partition does not reconcile: cases must equal " +
      "agreed + adjudicatedDecided + unresolvedAbstain");
  if (partition.cases !== partition.agreed +
      partition.disagreements + partition.singleAbstain +
      partition.bothAbstain)
    fail("partition does not reconcile: cases must equal " +
      "agreed + disagreements + singleAbstain + bothAbstain");

  const status = record.adjudication !== null
    ? "COMPLETE_ADJUDICATED"
    : record.kappaSeal !== null
      ? "KAPPA_SEALED_AWAITING_ADJUDICATION"
      : "LABELS_SEALED_AWAITING_KAPPA";
  let verdict = "SYNTHETIC-ONLY";
  let discrepancy = null;
  if (record.claimedPartition !== undefined) {
    allowlist(record.claimedPartition,
      Object.keys(partition), "claimedPartition");
    const diffs = {};
    for (const k of Object.keys(partition))
      if (record.claimedPartition[k] !== partition[k])
        diffs[k] = { claimed: record.claimedPartition[k],
          recomputed: partition[k] };
    if (Object.keys(diffs).length) {
      verdict = "FAIL-DISCREPANCY";
      discrepancy = diffs;
    }
  }

  return {
    version: VERSION,
    kind: "apexvoidx-labeller-return-dry-run",
    synthetic: true,
    evidenceClass: "synthetic-mechanism-only",
    notice: SYNTHETIC_NOTICE,
    verdict, status,
    verified: false, independenceProven: false,
    labellersSecured: false, gatePass: false,
    ratingChange: false,
    gateB: "FAIL/BLOCKED unchanged: labellers unsecured " +
      "(owner route/pay decision pending), cohort 51/60 " +
      "counts only, queue 60, resolved N=0",
    rating: "3.8/5 frozen; this dry run cannot move it",
    packetId: m.packetId, caseCount: m.caseCount,
    caseSetHash: m.caseSetHash, manifestHash: m.manifestHash,
    submissions: SLOTS.map(slot => ({
      slot, labellerId: bySlot[slot].labellerId,
      counts: bySlot[slot].counts,
      submissionHash: bySlot[slot].submissionHash,
    })),
    abstentions: {
      labeller1: bySlot.labeller1.counts.abstain,
      labeller2: bySlot.labeller2.counts.abstain,
      singleAbstain: partition.singleAbstain,
      bothAbstain: partition.bothAbstain,
      adjudicatorAbstained: partition.adjudicatorAbstained,
      unresolvedAbstain: partition.unresolvedAbstain,
      guessed: false,
    },
    kappa: kappaOut,
    adjudicationHash: record.adjudication
      ? record.adjudication.adjudicationHash : null,
    partition, discrepancy,
    limits: [
      "Synthetic mechanism only: no real labels exist, nobody " +
        "was contacted, and no labeller is secured; identity/" +
        "humanity/independence remain caller-asserted.",
      "Label codes here are synthetic and generated in-code; " +
        "reports carry hashes/counts only. A consistent rewrite " +
        "of the whole record including the manifest anchor is " +
        "undetectable inside one record — external anchoring " +
        "(A7) is an owner decision, not performed here.",
      "Kappa is pre-adjudication over both-decided pairs only; " +
        "abstentions are excluded from n and accounted, never " +
        "guessed. Kappa at/above the 0.40 floor on synthetic " +
        "codes proves arithmetic, not labelling reliability.",
      "Gate B stays blocked on securing real independent " +
        "labellers + adjudicator and cohort completion; " +
        "resolved N=0 and the 3.8/5 rating are untouched.",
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
  return validateReturn(r).status;
}
function simulate() {
  const happy = buildRecord({});
  const happyOut = validateReturn(happy);
  const scenarios = [];
  scenarios.push(scenario("happy-complete-adjudicated-synthetic",
    "COMPLETE_ADJUDICATED", () => happyOut.status));
  scenarios.push(scenario("labels-sealed-awaiting-kappa",
    "LABELS_SEALED_AWAITING_KAPPA", () =>
      validateReturn(buildRecord({ stage: "labels" })).status));
  scenarios.push(scenario("kappa-sealed-awaiting-adjudication",
    "KAPPA_SEALED_AWAITING_ADJUDICATION", () =>
      validateReturn(buildRecord({ stage: "kappa" })).status));
  scenarios.push(scenario("claimed-partition-discrepancy",
    "FAIL-DISCREPANCY", () => validateReturn(buildRecord({
      claimedPartition: Object.assign({}, happyOut.partition,
        { agreed: happyOut.partition.agreed + 1 }),
    })).verdict));
  /* Low-kappa and single-category synthetic variants: valid
   * mechanics, kappa flagged below floor / null, never a pass. */
  const lowPairs = [];
  for (let i = 0; i < 60; i++)
    lowPairs.push(i % 2 ? ["supported", "contradicted"]
      : ["contradicted", "supported"]);
  scenarios.push(scenario("low-kappa-flagged-below-floor",
    "kappaBelowFloor=true", () => {
      const out = validateReturn(buildRecord({ pairs: lowPairs }));
      return "kappaBelowFloor=" + out.kappa.kappaBelowFloor;
    }));
  const singlePairs = Array.from({ length: 60 },
    () => ["supported", "supported"]);
  scenarios.push(scenario("single-category-kappa-null",
    "kappa=null", () => {
      const out = validateReturn(buildRecord(
        { pairs: singlePairs, adjudicatorAbstains: 0 }));
      return "kappa=" + out.kappa.kappa;
    }));

  const refusals = [
    ["content-field-in-submission", r => {
      r.submissions[0].claim = "synthetic-content"; }, false],
    ["rationale-in-adjudication-decision", r => {
      r.adjudication.decisions[0].rationale = "because"; }, true],
    ["honesty-claim-verified", r => { r.verified = true; }, false],
    ["non-synthetic-record", r => { r.synthetic = false; }, false],
    ["case-count-below-floor-resealed", r => {
      r.manifest.caseCount = 47; }, true],
    ["adjudicator-is-labeller1-resealed", r => {
      r.roles.adjudicator = r.roles.labeller1; }, true],
    ["labeller-is-scorer-resealed", r => {
      r.roles.labeller2 = r.roles.scorer; }, true],
    ["adjudicator-is-owner-resealed", r => {
      r.roles.adjudicator = r.roles.owner; }, true],
    ["submission-labeller-mismatch-resealed", r => {
      r.submissions[0].labellerId = r.roles.labeller2; }, true],
    ["third-submission", r => {
      r.submissions.push(clone(r.submissions[0])); }, false],
    ["missing-case-selective-exclusion-resealed", r => {
      r.submissions[0].entries.pop(); }, true],
    ["extra-unknown-case-resealed", r => {
      r.submissions[0].entries[0].caseRef =
        "synthetic-b64-case-999"; }, true],
    ["duplicate-case-resealed", r => {
      r.submissions[1].entries[1].caseRef =
        r.submissions[1].entries[0].caseRef; }, true],
    ["invalid-label-code-resealed", r => {
      r.submissions[0].entries[0].label = "probably"; }, true],
    ["submission-counts-inflated-resealed", r => {
      r.submissions[0].counts.supported++; }, true],
    ["label-edited-after-sealing-unresealed", r => {
      r.submissions[0].entries[0].label = "contradicted"; }, false],
    ["labels-edited-after-kappa-resealed-submission", r => {
      /* Reseal only the submission: kappa seal still binds the
       * old hash, so the edit is caught. */
      r.submissions[0].entries[0].label = "contradicted";
      r.submissions[0] = sealSubmission(r.submissions[0]);
    }, false],
    ["kappa-inflated-resealed", r => {
      r.kappaSeal.kappa = 0.99; }, true],
    ["kappa-n-includes-abstentions-resealed", r => {
      r.kappaSeal.n = 60; }, true],
    ["kappa-sealed-before-second-submission-resealed", r => {
      r.kappaSeal.sealedAt = "2027-01-12T10:30:00Z"; }, true],
    ["submission-before-manifest-resealed", r => {
      r.submissions[0].submittedAt = "2027-01-10T11:00:00Z";
    }, true],
    ["adjudication-before-kappa-seal", r => {
      r.kappaSeal = null; }, false],
    ["adjudication-started-before-kappa-resealed", r => {
      r.adjudication.startedAt = "2027-01-12T11:30:00Z"; }, true],
    ["adjudication-wrong-kappa-hash-resealed", r => {
      r.adjudication.kappaHash = hashOf("kappa-seal", "other");
      r.adjudication = sealAdjudication(r.adjudication);
    }, false],
    ["adjudicator-is-labeller-in-record-resealed", r => {
      r.adjudication.adjudicatorId = r.roles.labeller1; }, true],
    ["adjudication-missing-disagreement-resealed", r => {
      r.adjudication.decisions.pop(); }, true],
    ["adjudication-decides-agreed-case-resealed", r => {
      r.adjudication.decisions.push(
        { caseRef: "synthetic-b64-case-000",
          decision: "supported" }); }, true],
    ["adjudication-guesses-both-abstain-resealed", r => {
      r.adjudication.decisions.push(
        { caseRef: "synthetic-b64-case-059",
          decision: "supported" }); }, true],
    ["adjudication-duplicate-decision-resealed", r => {
      r.adjudication.decisions.push(
        clone(r.adjudication.decisions[0])); }, true],
    ["adjudication-invalid-decision-resealed", r => {
      r.adjudication.decisions[0].decision = "probably"; }, true],
    ["adjudication-counts-inflated-resealed", r => {
      r.adjudication.counts.supported++; }, true],
    ["policy-abstentions-guessed-weakened", r => {
      r.policy.abstentionsGuessed = true; }, false],
    ["policy-adjudication-before-kappa-weakened", r => {
      r.policy.adjudicationBeforeKappaSeal = true; }, false],
    ["policy-selective-exclusion-weakened", r => {
      r.policy.selectiveExclusion = true; }, false],
    ["manifest-hash-tamper-unresealed", r => {
      r.manifest.caseCount = 59; }, false],
    ["case-set-hash-mismatch-resealed", r => {
      r.manifest.caseSetHash = hashOf("case-set", "other");
    }, true],
    ["kappa-hash-tamper-unresealed", r => {
      r.kappaSeal.agree = 54; }, false],
  ];
  for (const [id, fn, reseal] of refusals)
    scenarios.push(scenario(id, "refused",
      () => mutated(happy, fn, reseal)));

  const passed = scenarios.filter(s => s.pass).length;
  return {
    version: VERSION,
    kind: "apexvoidx-labeller-return-dry-run",
    synthetic: true,
    evidenceClass: "synthetic-mechanism-only",
    notice: SYNTHETIC_NOTICE,
    verdict: "SYNTHETIC-ONLY",
    verified: false, independenceProven: false,
    labellersSecured: false, gatePass: false,
    ratingChange: false,
    gateB: happyOut.gateB, rating: happyOut.rating,
    happyWalk: { status: happyOut.status,
      partition: happyOut.partition,
      abstentions: happyOut.abstentions,
      kappa: happyOut.kappa,
      partitionArithmetic: "cases 60 = agreed 43 + " +
        "adjudicatedDecided 13 + unresolvedAbstain 4 " +
        "(hand-verified); kappa n=54 agree=43 kappa=0.6806 " +
        "(211/310, hand-verified)" },
    scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: happyOut.limits,
  };
}

module.exports = {
  VERSION, SYNTHETIC_NOTICE, SLOTS, ROLE_KEYS, LABEL_CODES,
  DECIDED_CODES, KAPPA_FLOOR, MIN_CASES, MAX_CASES,
  DEFAULT_ROLES, FIXTURE_BLOCKS, syntheticCaseRefs,
  caseSetHashFor, fixturePairs, computeAgreement, countsFor,
  needsAdjudication, hashOf, sealManifest, sealSubmission,
  sealKappa, sealAdjudication, resealAll, buildRecord,
  validateReturn, simulate,
};

/* CLI (offline, no file input — synthetic only):
 *   node tools/labeller-return-dry-run.js simulate
 * Exit 0 only if every scenario matches its expectation. */
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length !== 1 || args[0] !== "simulate") {
    console.error("usage: node tools/" +
      "labeller-return-dry-run.js simulate");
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
