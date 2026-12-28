"use strict";
/* ApexVoidX B63: synthetic labeller packet distribution / receipt
 * dry-run validator (Gate B readiness).
 *
 * Why: B13 (labelling mechanism), B14/B17 (recruitment packet,
 * async runbook), B30 (labeller onboarding dry run), B43 (cohort
 * sealing dry run) and B61 (cohort arm-execution dry run) exist,
 * but the DISTRIBUTION step between sealing and labelling had
 * never been rehearsed: a sealed packet manifest is turned into
 * two per-labeller blind variants, dispatched, acknowledged,
 * returned by a deadline — or voided and replaced. That step is
 * where a variant quietly carrying labels/arms/grades, both
 * labellers receiving the identical case order, a dispatch with
 * no acknowledgement chain, an overdue packet silently
 * substituted, or a replacement engaged after partial labels
 * came back would corrupt a real Gate B read before labelling
 * even starts. This tool validates that step now, offline and
 * fail-closed, on SYNTHETIC packets generated in-code.
 *
 * Real state, unchanged: cohort 51/60 included, 3 excluded,
 * queue 60 (counts only — no real claim content inspected,
 * labelled, scored or echoed), resolved predictions N=0,
 * independent labellers unsecured (owner route/pay decision
 * pending; nobody contacted, nothing spent, no real packet
 * created), Gate B FAIL/BLOCKED, rating 3.8/5 frozen, frozen
 * grader/scoring untouched, nothing published or deployed.
 *
 * Protocol validated:
 *  - Sealed packet manifest: hashes/counts only. Any
 *    content-bearing field (claim/passage/labels/arms/grades/…)
 *    anywhere in the packet is refused whole, value never echoed.
 *  - Exactly two labeller slots + a distinct adjudicator, all
 *    distinct from intake/scorer/tuner/owner (pairwise).
 *  - Per-labeller blind variants: case order shuffled per
 *    labeller by a recorded seed (seedHash bound in the variant;
 *    the owner-side validator recomputes the shuffle from the
 *    seed, so a tampered order is refused even fully resealed),
 *    same case set proven by caseSetHash equality with the
 *    manifest, orders distinct from each other and from the
 *    canonical order, blind=true and includesLabels/Arms/Grades
 *    =false as floors (weakened blindness refused even resealed).
 *  - Dispatch receipt + acknowledgement hash chain: events are
 *    seq-ordered, prevHash-chained from the manifest hash, every
 *    eventHash recomputed; an acknowledgement must bind the
 *    exact dispatch receipt hash; return requires prior ack.
 *  - Return deadline + overdue surfacing: dispatch carries an
 *    ack deadline and a return deadline inside frozen windows;
 *    an active packet past its return deadline at asOf is
 *    surfaced OVERDUE_ESCALATE_OWNER. Overdue NEVER
 *    auto-substitutes (policy floor, refused if weakened).
 *  - Replacement protocol (stricter than B14 §6, per B63 spec):
 *    only before ANY labels have been returned (partial return
 *    by anyone, or a full return by the other labeller, makes
 *    void/replacement refused — escalate to owner). The prior
 *    packet must be voided and accounted (owner authorization
 *    hash, reason code, packetAccounted=true) and the
 *    replacement gets a FRESH blind variant (new person, new
 *    seed, new order, same case set).
 *  - Exact partition accounting: dispatched = returned +
 *    voided + active, with acknowledged/overdue counted
 *    exactly; a claimed partition that disagrees yields
 *    FAIL-DISCREPANCY with both numbers, never hidden.
 *
 * Honesty pins: best verdict SYNTHETIC-ONLY; verified,
 * independenceProven, labellersSecured, gatePass and
 * ratingChange are pinned false in every output. Input claiming
 * any of them true is refused. Same-model work is
 * IMPLEMENTED-UNVERIFIED, not independent verification; a
 * consistent rewrite of the whole packet including the manifest
 * anchor is undetectable inside one packet — external anchoring
 * (A7) remains an owner decision. Identity/humanity/independence
 * of any future real labeller remain caller-asserted; this tool
 * proves distribution mechanics only. */

const hal = require("../site/assets/human-audit-labelling.js");
const ce = require("../site/assets/competitive-engine.js");

const VERSION = "labeller-distribution-dry-run-v1-2026-12-28";
const SYNTHETIC_NOTICE =
  "SYNTHETIC dry run (B63): packets, labellers, seeds and " +
  "receipts are generated in-code. This validates the packet " +
  "distribution/receipt protocol only — it is not VERIFIED, " +
  "proves no independence, secures no labellers, is not a " +
  "Gate B pass and is not a rating input (rating 3.8/5 " +
  "frozen). Real state unchanged: cohort 51/60 included, " +
  "3 excluded, queue 60, resolved N=0, labellers unsecured " +
  "(owner-blocked), Gate B FAIL/BLOCKED, no real packet " +
  "created and nobody contacted.";
const SLOTS = ["labeller1", "labeller2"];
const ROLE_KEYS = ["labeller1", "labeller2", "adjudicator",
  "intake", "scorer", "tuner", "owner"];
const EVENT_TYPES = ["dispatch", "acknowledge", "partial-return",
  "return", "void"];
const VOID_REASONS = ["withdrew-before-labelling",
  "unreachable", "conflict-discovered"];
/* Frozen floors/windows — a packet weaker than these is refused
 * even fully resealed. Case count mirrors the cohort frame
 * (48 minimum, 84 hard cap; B29/B43). Return window: at least
 * 48h to label blind without rushing, at most 14d so an overdue
 * packet surfaces promptly. Ack window: 1h..72h. */
const MIN_CASES = 48;
const MAX_CASES = 84;
const ACK_WINDOW_MS = [3600e3, 72 * 3600e3];
const RETURN_WINDOW_MS = [48 * 3600e3, 14 * 24 * 3600e3];
const CONTENT_FIELDS = ["claim", "claims", "proposition",
  "passage", "passages", "text", "label", "labels", "caseLabels",
  "expectedLabel", "systemVerdict", "verdict", "arm", "arms",
  "armOutputs", "grade", "grades", "score", "scores",
  "rationale", "queue", "cohortCases", "evidence", "url"];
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
function isHash(v) { return typeof v === "string" && /^[0-9a-f]{64}$/.test(v); }
function isSlug(v) {
  return typeof v === "string" && /^[a-z0-9][a-z0-9-]{2,63}$/.test(v);
}
function parseTime(v, what) {
  const t = Date.parse(v || "");
  if (isNaN(t)) fail(what + " must be a timestamp");
  return t;
}
/* Allowlist check: content fields and honesty claims get their
 * own refusal wording; unknown fields refused; values of refused
 * fields are never echoed. */
function allowlist(obj, allowed, what) {
  if (!plainObject(obj)) fail(what + " must be an object");
  for (const k of Object.keys(obj)) {
    if (CONTENT_FIELDS.indexOf(k) >= 0)
      fail("refused content-bearing field '" + k + "' in " + what +
        ": distribution records carry hashes/counts only, never " +
        "claim, label, arm or grade material");
    if (HONESTY_CLAIMS.indexOf(k) >= 0 && obj[k] === true)
      fail("refused honesty claim '" + k + ": true' in " + what +
        ": a synthetic dry run is never verified, independence-" +
        "proven, labeller-secured, a gate pass or a rating change");
    if (allowed.indexOf(k) < 0)
      fail("refused unknown field '" + k + "' in " + what +
        ": allowlist is " + allowed.join(", "));
  }
}

/* ---- Case refs, case-set hash, per-labeller shuffle ---- */
function syntheticCaseRefs(n) {
  const refs = [];
  for (let i = 0; i < n; i++)
    refs.push("synthetic-b63-case-" + String(i).padStart(3, "0"));
  return refs;
}
function caseSetHashFor(refs) {
  return hashOf("case-set", refs.slice().sort());
}
/* Deterministic shuffle: sort refs by sha256(seed:ref). The seed
 * is recorded owner-side and bound by seedHash; recomputing the
 * order from the seed is what makes a tampered/resealed order
 * detectable. */
function shuffleOrder(seed, refs) {
  return refs.slice().sort((a, b) => {
    const ha = ce.sha256Hex(VERSION + ":shuffle:" + seed + ":" + a);
    const hb = ce.sha256Hex(VERSION + ":shuffle:" + seed + ":" + b);
    return ha < hb ? -1 : ha > hb ? 1 : (a < b ? -1 : 1);
  });
}

/* ---- Sealing helpers (builder + test tamper/reseal) ---- */
function sealManifest(manifest) {
  const m = clone(manifest);
  delete m.manifestHash;
  m.manifestHash = hashOf("manifest", m);
  return m;
}
function sealVariant(variant) {
  const v = clone(variant);
  v.seedHash = hashOf("seed", v.seed);
  v.orderHash = hashOf("order", v.order);
  v.caseSetHash = caseSetHashFor(v.order);
  delete v.variantHash;
  v.variantHash = hashOf("variant", v);
  return v;
}
function sealEvent(event, prevHash) {
  const e = clone(event);
  e.prevHash = prevHash;
  delete e.eventHash;
  e.eventHash = hashOf("event", e);
  return e;
}
/* Recompute the whole receipt chain in place (seq preserved).
 * Used by the builder and by tests that reseal a tampered packet
 * to prove the validator still refuses it on substance. */
function rechainEvents(packet) {
  let prev = packet.manifest.manifestHash;
  packet.events = packet.events.map(e => {
    const sealed = sealEvent(e, prev);
    prev = sealed.eventHash;
    return sealed;
  });
  return packet;
}
/* Fill ack receipt bindings and rechain to a fixed point:
 * filling an ack changes its hash, which shifts later dispatch
 * hashes in the chain, so iterate until dispatch hashes are
 * stable (bounded; synthetic chains are short). */
function fillAckReceipts(packet) {
  for (let i = 0; i < 10; i++) {
    rechainEvents(packet);
    const dh = {};
    for (const e of packet.events)
      if (e.type === "dispatch") dh[e.packetInstanceId] = e.eventHash;
    let changed = false;
    for (const e of packet.events)
      if (e.type === "acknowledge" && dh[e.packetInstanceId] &&
          e.receiptHash !== dh[e.packetInstanceId]) {
        e.receiptHash = dh[e.packetInstanceId];
        changed = true;
      }
    if (!changed) break;
  }
  rechainEvents(packet);
  return packet;
}
function refreshVariantRefs(packet) {
  const byId = {};
  for (const v of packet.variants) byId[v.variantId] = v;
  for (const e of packet.events)
    if (byId[e.variantId]) e.variantHash = byId[e.variantId].variantHash;
  return packet;
}

/* ---- Synthetic packet builder (in-code only) ---- */
const DEFAULT_ROLES = Object.freeze({
  labeller1: "synthetic-labeller-1",
  labeller2: "synthetic-labeller-2",
  adjudicator: "synthetic-adjudicator",
  intake: "synthetic-intake", scorer: "synthetic-scorer",
  tuner: "synthetic-tuner", owner: "synthetic-owner",
});
function buildVariant(variantId, slot, labellerId, seed, refs) {
  return sealVariant({
    variantId, slot, labellerId, seed,
    order: shuffleOrder(seed, refs),
    caseCount: refs.length,
    blind: true, includesLabels: false, includesArms: false,
    includesGrades: false,
  });
}
/* spec: {caseCount, roles, variants:[{variantId,slot,labellerId,
 * seed}], events:[event fields minus seq/prevHash/eventHash;
 * acknowledge events get receiptHash filled from their dispatch
 * unless explicitly given], asOf, claimedPartition, policy} */
function buildPacket(spec) {
  spec = spec || {};
  const caseCount = spec.caseCount || 60;
  const refs = syntheticCaseRefs(caseCount);
  const roles = Object.assign({}, DEFAULT_ROLES, spec.roles || {});
  const manifest = sealManifest({
    packetId: "synthetic-b63-packet-001",
    synthetic: true, caseCount,
    caseSetHash: caseSetHashFor(refs),
    sealedAt: spec.sealedAt || "2027-01-10T12:00:00Z",
  });
  const variantSpecs = spec.variants || [
    { variantId: "synthetic-variant-1", slot: "labeller1",
      labellerId: roles.labeller1, seed: "b63-synthetic-seed-one" },
    { variantId: "synthetic-variant-2", slot: "labeller2",
      labellerId: roles.labeller2, seed: "b63-synthetic-seed-two" },
  ];
  const variants = variantSpecs.map(v =>
    buildVariant(v.variantId, v.slot, v.labellerId, v.seed, refs));
  const variantById = {};
  for (const v of variants) variantById[v.variantId] = v;
  const events = (spec.events || []).map((e, i) => {
    const ev = Object.assign({ seq: i + 1 }, clone(e));
    if (!ev.variantHash && variantById[ev.variantId])
      ev.variantHash = variantById[ev.variantId].variantHash;
    return ev;
  });
  const packet = {
    kind: "apexvoidx-labeller-distribution",
    version: VERSION, synthetic: true,
    manifest, roles, variants,
    policy: spec.policy || {
      autoSubstituteOnOverdue: false,
      replacementAfterLabelsReturned: false,
    },
    events, asOf: spec.asOf || "2027-01-12T12:00:00Z",
  };
  if (spec.claimedPartition)
    packet.claimedPartition = spec.claimedPartition;
  fillAckReceipts(packet);
  return packet;
}

/* Standard synthetic event scripts (deterministic clock). */
function dispatchEvent(instance, slot, labellerId, variantId, at, extra) {
  const t = Date.parse(at);
  return Object.assign({
    type: "dispatch", packetInstanceId: instance, slot,
    labellerId, variantId, at,
    ackDeadlineAt: new Date(t + 24 * 3600e3).toISOString(),
    returnDeadlineAt: new Date(t + 7 * 24 * 3600e3).toISOString(),
  }, extra || {});
}
function happyEvents() {
  return [
    dispatchEvent("synthetic-instance-1", "labeller1",
      DEFAULT_ROLES.labeller1, "synthetic-variant-1",
      "2027-01-10T13:00:00Z"),
    dispatchEvent("synthetic-instance-2", "labeller2",
      DEFAULT_ROLES.labeller2, "synthetic-variant-2",
      "2027-01-10T13:05:00Z"),
    { type: "acknowledge", packetInstanceId: "synthetic-instance-1",
      slot: "labeller1", labellerId: DEFAULT_ROLES.labeller1,
      variantId: "synthetic-variant-1", at: "2027-01-10T14:00:00Z" },
    { type: "acknowledge", packetInstanceId: "synthetic-instance-2",
      slot: "labeller2", labellerId: DEFAULT_ROLES.labeller2,
      variantId: "synthetic-variant-2", at: "2027-01-10T14:30:00Z" },
    { type: "return", packetInstanceId: "synthetic-instance-1",
      slot: "labeller1", labellerId: DEFAULT_ROLES.labeller1,
      variantId: "synthetic-variant-1", at: "2027-01-12T10:00:00Z",
      labelsReturnedCount: 60,
      submissionHash: hashOf("synthetic-submission", "one") },
    { type: "return", packetInstanceId: "synthetic-instance-2",
      slot: "labeller2", labellerId: DEFAULT_ROLES.labeller2,
      variantId: "synthetic-variant-2", at: "2027-01-12T11:00:00Z",
      labelsReturnedCount: 60,
      submissionHash: hashOf("synthetic-submission", "two") },
  ];
}
function replacementSpec() {
  const events = happyEvents().slice(0, 4);
  events.push({
    type: "void", packetInstanceId: "synthetic-instance-2",
    slot: "labeller2", labellerId: DEFAULT_ROLES.labeller2,
    variantId: "synthetic-variant-2", at: "2027-01-11T09:00:00Z",
    reasonCode: "withdrew-before-labelling",
    labelsReturnedCountAtVoid: 0, packetAccounted: true,
    ownerAuthorizationHash: hashOf("synthetic-owner-auth", "void-2"),
  });
  events.push(dispatchEvent("synthetic-instance-3", "labeller2",
    "synthetic-labeller-3", "synthetic-variant-3",
    "2027-01-11T10:00:00Z", {
      replacesPacketInstanceId: "synthetic-instance-2",
      ownerAuthorizationHash: hashOf("synthetic-owner-auth", "repl-2"),
    }));
  events.push({ type: "acknowledge",
    packetInstanceId: "synthetic-instance-3", slot: "labeller2",
    labellerId: "synthetic-labeller-3",
    variantId: "synthetic-variant-3", at: "2027-01-11T11:00:00Z" });
  events.push({ type: "return",
    packetInstanceId: "synthetic-instance-1", slot: "labeller1",
    labellerId: DEFAULT_ROLES.labeller1,
    variantId: "synthetic-variant-1", at: "2027-01-12T10:00:00Z",
    labelsReturnedCount: 60,
    submissionHash: hashOf("synthetic-submission", "one") });
  events.push({ type: "return",
    packetInstanceId: "synthetic-instance-3", slot: "labeller2",
    labellerId: "synthetic-labeller-3",
    variantId: "synthetic-variant-3", at: "2027-01-13T10:00:00Z",
    labelsReturnedCount: 60,
    submissionHash: hashOf("synthetic-submission", "three") });
  return {
    variants: [
      { variantId: "synthetic-variant-1", slot: "labeller1",
        labellerId: DEFAULT_ROLES.labeller1,
        seed: "b63-synthetic-seed-one" },
      { variantId: "synthetic-variant-2", slot: "labeller2",
        labellerId: DEFAULT_ROLES.labeller2,
        seed: "b63-synthetic-seed-two" },
      { variantId: "synthetic-variant-3", slot: "labeller2",
        labellerId: "synthetic-labeller-3",
        seed: "b63-synthetic-seed-three" },
    ],
    events, asOf: "2027-01-13T12:00:00Z",
  };
}

/* ---- Validator ---- */
const EVENT_FIELDS = {
  dispatch: ["seq", "type", "packetInstanceId", "slot",
    "labellerId", "variantId", "variantHash", "at",
    "ackDeadlineAt", "returnDeadlineAt",
    "replacesPacketInstanceId", "ownerAuthorizationHash",
    "prevHash", "eventHash"],
  acknowledge: ["seq", "type", "packetInstanceId", "slot",
    "labellerId", "variantId", "variantHash", "at", "receiptHash",
    "prevHash", "eventHash"],
  "partial-return": ["seq", "type", "packetInstanceId", "slot",
    "labellerId", "variantId", "variantHash", "at",
    "labelsReturnedCount", "prevHash", "eventHash"],
  return: ["seq", "type", "packetInstanceId", "slot",
    "labellerId", "variantId", "variantHash", "at",
    "labelsReturnedCount", "submissionHash", "prevHash",
    "eventHash"],
  void: ["seq", "type", "packetInstanceId", "slot", "labellerId",
    "variantId", "variantHash", "at", "reasonCode",
    "labelsReturnedCountAtVoid", "packetAccounted",
    "ownerAuthorizationHash", "prevHash", "eventHash"],
};

function validateDistribution(packet) {
  allowlist(packet, ["kind", "version", "synthetic", "manifest",
    "roles", "variants", "policy", "events", "asOf",
    "claimedPartition"], "distribution packet");
  if (packet.kind !== "apexvoidx-labeller-distribution" ||
      packet.version !== VERSION)
    fail("packet kind/version must be the B63 distribution packet");
  if (packet.synthetic !== true)
    fail("refused non-synthetic packet: this validator rehearses " +
      "distribution on synthetic packets only; no real packet " +
      "is created or validated here");
  const asOf = parseTime(packet.asOf, "asOf");

  /* Manifest: hashes/counts only, sealed, case-count floor. */
  const m = packet.manifest;
  allowlist(m, ["packetId", "synthetic", "caseCount",
    "caseSetHash", "sealedAt", "manifestHash"], "manifest");
  if (!isSlug(m.packetId) || m.packetId.indexOf("synthetic-") !== 0)
    fail("manifest packetId must be a synthetic- slug");
  if (m.synthetic !== true) fail("manifest must be synthetic");
  if (!Number.isInteger(m.caseCount) ||
      m.caseCount < MIN_CASES || m.caseCount > MAX_CASES)
    fail("manifest caseCount " + m.caseCount + " refused: " +
      "distribution frame is " + MIN_CASES + ".." + MAX_CASES +
      " cases (floor refused even resealed)");
  if (!isHash(m.caseSetHash) || !isHash(m.manifestHash))
    fail("manifest hashes must be sha256 hex");
  const sealedAt = parseTime(m.sealedAt, "manifest sealedAt");
  if (sealManifest(m).manifestHash !== m.manifestHash)
    fail("manifestHash mismatch (manifest edited after sealing; " +
      "refused whole)");

  /* Policy floors: overdue never auto-substitutes; replacement
   * after labels returned is never permitted. */
  allowlist(packet.policy, ["autoSubstituteOnOverdue",
    "replacementAfterLabelsReturned"], "policy");
  if (packet.policy.autoSubstituteOnOverdue !== false)
    fail("weakened policy refused even resealed: overdue packets " +
      "surface to the owner, never auto-substitute");
  if (packet.policy.replacementAfterLabelsReturned !== false)
    fail("weakened policy refused even resealed: replacement " +
      "after any labels returned is refused/escalated");

  /* Roles: exactly two labellers + adjudicator, pairwise
   * distinct from intake/scorer/tuner/owner. */
  allowlist(packet.roles, ROLE_KEYS, "roles");
  for (const k of ROLE_KEYS) {
    if (!isSlug(packet.roles[k]) ||
        packet.roles[k].indexOf("synthetic-") !== 0)
      fail("role " + k + " must be a synthetic- slug (no real " +
        "person is named or contacted by this dry run)");
  }
  const roleValues = ROLE_KEYS.map(k => packet.roles[k]);
  if (new Set(roleValues).size !== ROLE_KEYS.length)
    fail("role separation violated: labeller1, labeller2, " +
      "adjudicator, intake, scorer, tuner and owner must be " +
      "pairwise distinct people");

  /* Variants: blind, shuffled per labeller, same case set. */
  if (!Array.isArray(packet.variants) ||
      packet.variants.length < 2 || packet.variants.length > 4)
    fail("variants must carry the two initial blind variants " +
      "plus at most two replacement variants");
  const variants = {};
  const seedsSeen = new Set(), ordersSeen = new Set();
  let canonicalOrder = null;
  for (const v of packet.variants) {
    allowlist(v, ["variantId", "slot", "labellerId", "seed",
      "seedHash", "order", "orderHash", "caseSetHash",
      "caseCount", "blind", "includesLabels", "includesArms",
      "includesGrades", "variantHash"], "variant");
    if (!isSlug(v.variantId) || variants[v.variantId])
      fail("variantId must be a unique slug");
    if (SLOTS.indexOf(v.slot) < 0)
      fail("variant slot must be labeller1|labeller2: exactly " +
        "two labeller slots exist");
    if (!isSlug(v.labellerId) ||
        v.labellerId.indexOf("synthetic-") !== 0)
      fail("variant labellerId must be a synthetic- slug");
    if (typeof v.seed !== "string" || !v.seed)
      fail("variant seed must be recorded (owner-side) so the " +
        "shuffle can be recomputed");
    if (v.blind !== true || v.includesLabels !== false ||
        v.includesArms !== false || v.includesGrades !== false)
      fail("weakened blindness refused even resealed: variant " +
        v.variantId + " must be blind with no labels, arms or " +
        "grades in the packet");
    if (v.caseCount !== m.caseCount)
      fail("variant " + v.variantId + " caseCount differs from " +
        "the sealed manifest");
    if (!Array.isArray(v.order) || v.order.length !== m.caseCount)
      fail("variant " + v.variantId + " order must list exactly " +
        "the manifest case count");
    for (const ref of v.order)
      if (typeof ref !== "string" ||
          !/^synthetic-b63-case-\d{3}$/.test(ref))
        fail("variant order refs must be synthetic case refs " +
          "(hashes/counts/refs only, never claim content)");
    if (new Set(v.order).size !== v.order.length)
      fail("variant " + v.variantId + " order duplicates a case");
    if (caseSetHashFor(v.order) !== m.caseSetHash ||
        v.caseSetHash !== m.caseSetHash)
      fail("variant " + v.variantId + " case set differs from " +
        "the sealed manifest caseSetHash (same case set must be " +
        "proven by hash)");
    if (v.seedHash !== hashOf("seed", v.seed))
      fail("variant " + v.variantId + " seedHash does not bind " +
        "the recorded seed");
    if (v.orderHash !== hashOf("order", v.order))
      fail("variant " + v.variantId + " orderHash mismatch");
    const expected = shuffleOrder(v.seed, v.order);
    if (hal.canonical(expected) !== hal.canonical(v.order))
      fail("variant " + v.variantId + " order is not the shuffle " +
        "of its recorded seed (tampered order refused even " +
        "resealed)");
    if (!canonicalOrder) canonicalOrder = v.order.slice().sort();
    if (hal.canonical(v.order) === hal.canonical(canonicalOrder))
      fail("variant " + v.variantId + " order is the canonical " +
        "unshuffled order (weakened blindness refused)");
    if (seedsSeen.has(v.seed) || seedsSeen.has(v.seedHash))
      fail("variant seeds must be fresh per labeller/replacement");
    if (ordersSeen.has(v.orderHash))
      fail("variant orders must differ per labeller (identical " +
        "order refused even resealed)");
    seedsSeen.add(v.seed); seedsSeen.add(v.seedHash);
    ordersSeen.add(v.orderHash);
    const resealed = sealVariant(v);
    if (resealed.variantHash !== v.variantHash)
      fail("variant " + v.variantId + " variantHash mismatch " +
        "(edited after sealing; refused whole)");
    variants[v.variantId] = v;
  }
  for (const slot of SLOTS) {
    const initial = packet.variants.filter(v =>
      v.slot === slot && v.labellerId === packet.roles[slot]);
    if (initial.length !== 1)
      fail("exactly one initial blind variant per labeller slot " +
        "required (" + slot + ")");
  }

  /* Events: receipt hash chain + distribution state machine. */
  if (!Array.isArray(packet.events) || !packet.events.length)
    fail("events must carry the dispatch/receipt chain");
  const instances = {};       /* packetInstanceId -> record */
  const slotActive = {};      /* slot -> instanceId or null */
  const slotDispatched = { labeller1: 0, labeller2: 0 };
  const dispatchedVariants = new Set();
  const labellersSeen = new Set([packet.roles.labeller1,
    packet.roles.labeller2]);
  let labelsReturnedTotal = 0;
  let prevHash = m.manifestHash, prevAt = sealedAt;
  packet.events.forEach((e, i) => {
    if (!plainObject(e) || EVENT_TYPES.indexOf(e.type) < 0)
      fail("event type must be dispatch|acknowledge|" +
        "partial-return|return|void");
    allowlist(e, EVENT_FIELDS[e.type], e.type + " event");
    if (e.seq !== i + 1)
      fail("event seq must be contiguous from 1 (gap/reorder " +
        "refused even resealed)");
    if (e.prevHash !== prevHash)
      fail("receipt chain broken at seq " + e.seq +
        ": prevHash does not bind the previous receipt");
    if (sealEvent(e, e.prevHash).eventHash !== e.eventHash)
      fail("eventHash mismatch at seq " + e.seq +
        " (receipt edited after sealing; refused whole)");
    prevHash = e.eventHash;
    const at = parseTime(e.at, "event at");
    if (at < prevAt)
      fail("event timestamps must not go backwards (seq " +
        e.seq + ")");
    prevAt = at;
    if (SLOTS.indexOf(e.slot) < 0) fail("event slot invalid");
    const variant = variants[e.variantId];
    if (!variant) fail("event references unknown variant");
    if (variant.slot !== e.slot || variant.labellerId !== e.labellerId)
      fail("event labeller/variant does not match the blind " +
        "variant for slot " + e.slot);
    if (e.variantHash !== variant.variantHash)
      fail("event variantHash does not bind variant " +
        e.variantId);

    if (e.type === "dispatch") {
      if (!isSlug(e.packetInstanceId) || instances[e.packetInstanceId])
        fail("dispatch packetInstanceId must be a fresh slug");
      if (dispatchedVariants.has(e.variantId))
        fail("variant " + e.variantId + " dispatched twice: " +
          "every dispatch is a fresh blind packet instance");
      if (slotActive[e.slot])
        fail("slot " + e.slot + " already has an active packet " +
          slotActive[e.slot] + ": void and account it before " +
          "any replacement dispatch");
      const isReplacement = slotDispatched[e.slot] > 0;
      if (!isReplacement) {
        if (e.labellerId !== packet.roles[e.slot])
          fail("initial dispatch for " + e.slot + " must go to " +
            "the named labeller");
        if (e.replacesPacketInstanceId !== undefined)
          fail("initial dispatch cannot claim to replace a packet");
      } else {
        /* Replacement protocol. */
        const prior = instances[e.replacesPacketInstanceId];
        if (!prior || prior.slot !== e.slot ||
            prior.status !== "voided")
          fail("replacement dispatch must replace a voided, " +
            "accounted packet in the same slot");
        if (!isHash(e.ownerAuthorizationHash))
          fail("replacement requires an owner authorization hash");
        if (labelsReturnedTotal > 0)
          fail("replacement refused/escalate: labels have " +
            "already been returned; replacement is only before " +
            "any labels returned");
        if (labellersSeen.has(e.labellerId) ||
            roleValues.indexOf(e.labellerId) >= 0)
          fail("replacement labeller must be a fresh person, " +
            "distinct from both labellers, the adjudicator and " +
            "intake/scorer/tuner/owner");
        const priorVariant = variants[prior.variantId];
        if (variant.seedHash === priorVariant.seedHash ||
            variant.orderHash === priorVariant.orderHash)
          fail("replacement must receive a fresh blind packet " +
            "(new seed and new order), never the voided packet");
        labellersSeen.add(e.labellerId);
      }
      const ackBy = parseTime(e.ackDeadlineAt, "ackDeadlineAt");
      const returnBy = parseTime(e.returnDeadlineAt,
        "returnDeadlineAt");
      if (ackBy - at < ACK_WINDOW_MS[0] ||
          ackBy - at > ACK_WINDOW_MS[1])
        fail("ack deadline window refused even resealed: " +
          "acknowledgement is due 1h..72h after dispatch");
      if (returnBy - at < RETURN_WINDOW_MS[0] ||
          returnBy - at > RETURN_WINDOW_MS[1])
        fail("return deadline window refused even resealed: " +
          "return is due 48h..14d after dispatch");
      instances[e.packetInstanceId] = {
        packetInstanceId: e.packetInstanceId, slot: e.slot,
        labellerId: e.labellerId, variantId: e.variantId,
        status: "dispatched", dispatchedAt: e.at,
        ackDeadlineAt: e.ackDeadlineAt,
        returnDeadlineAt: e.returnDeadlineAt,
        dispatchReceiptHash: e.eventHash,
        acknowledged: false, ackLate: false,
        labelsReturnedCount: 0,
      };
      slotActive[e.slot] = e.packetInstanceId;
      slotDispatched[e.slot]++;
      dispatchedVariants.add(e.variantId);
      return;
    }

    const inst = instances[e.packetInstanceId];
    if (!inst) fail(e.type + " for undispatched packet " +
      e.packetInstanceId);
    if (inst.slot !== e.slot || inst.labellerId !== e.labellerId ||
        inst.variantId !== e.variantId)
      fail(e.type + " does not match the dispatched packet " +
        e.packetInstanceId);
    if (e.type === "acknowledge") {
      if (inst.status !== "dispatched")
        fail("acknowledgement refused: packet " +
          e.packetInstanceId + " is " + inst.status +
          " (duplicate or out-of-order ack)");
      if (e.receiptHash !== inst.dispatchReceiptHash)
        fail("acknowledgement does not bind the dispatch " +
          "receipt hash (receipt chain refused even resealed)");
      inst.status = "acknowledged";
      inst.acknowledged = true;
      inst.ackAt = e.at;
      inst.ackLate = at > Date.parse(inst.ackDeadlineAt);
    } else if (e.type === "partial-return") {
      if (inst.status !== "acknowledged" &&
          inst.status !== "partial-returned")
        fail("partial return requires a prior acknowledgement");
      if (!Number.isInteger(e.labelsReturnedCount) ||
          e.labelsReturnedCount <= inst.labelsReturnedCount ||
          e.labelsReturnedCount >= m.caseCount)
        fail("partial-return count must increase and stay below " +
          "the full case count");
      labelsReturnedTotal +=
        e.labelsReturnedCount - inst.labelsReturnedCount;
      inst.labelsReturnedCount = e.labelsReturnedCount;
      inst.status = "partial-returned";
    } else if (e.type === "return") {
      if (inst.status !== "acknowledged" &&
          inst.status !== "partial-returned")
        fail("return refused: packet " + e.packetInstanceId +
          " was never acknowledged (dispatch receipt + ack " +
          "chain required before return)");
      if (e.labelsReturnedCount !== m.caseCount)
        fail("return must carry exactly the full case count (" +
          m.caseCount + "); a short return is a partial return, " +
          "never silently completed");
      if (!isHash(e.submissionHash))
        fail("return must bind the sealed submission hash " +
          "(hash only; labels never enter this record)");
      labelsReturnedTotal +=
        e.labelsReturnedCount - inst.labelsReturnedCount;
      inst.labelsReturnedCount = e.labelsReturnedCount;
      inst.status = "returned";
      inst.returnedAt = e.at;
      inst.returnLate = at > Date.parse(inst.returnDeadlineAt);
      slotActive[e.slot] = null;
    } else if (e.type === "void") {
      if (inst.status === "returned" || inst.status === "voided")
        fail("void refused: packet " + e.packetInstanceId +
          " is already " + inst.status);
      if (labelsReturnedTotal > 0 ||
          inst.labelsReturnedCount > 0)
        fail("void/replacement refused/escalate: labels have " +
          "already been returned (partial or by the other " +
          "labeller); the owner decides, nothing is substituted");
      if (VOID_REASONS.indexOf(e.reasonCode) < 0)
        fail("void reasonCode must be " + VOID_REASONS.join("|"));
      if (e.labelsReturnedCountAtVoid !== 0)
        fail("void must record labelsReturnedCountAtVoid 0");
      if (e.packetAccounted !== true)
        fail("voided packet must be accounted " +
          "(packetAccounted=true) refused even resealed");
      if (!isHash(e.ownerAuthorizationHash))
        fail("void requires an owner authorization hash");
      inst.status = "voided";
      inst.voidedAt = e.at;
      slotActive[e.slot] = null;
    }
  });
  if (asOf < prevAt)
    fail("asOf predates the last receipt (overdue state cannot " +
      "be backdated)");
  for (const slot of SLOTS)
    if (slotDispatched[slot] === 0)
      fail("distribution incomplete: slot " + slot +
        " was never dispatched (exactly two labellers)");

  /* Exact partition accounting + overdue surfacing. */
  const list = Object.values(instances);
  const partition = {
    dispatched: list.length,
    acknowledged: list.filter(x => x.acknowledged).length,
    returned: list.filter(x => x.status === "returned").length,
    voided: list.filter(x => x.status === "voided").length,
    active: list.filter(x => x.status !== "returned" &&
      x.status !== "voided").length,
    overdue: 0,
  };
  const overdue = list.filter(x =>
    x.status !== "returned" && x.status !== "voided" &&
    asOf > Date.parse(x.returnDeadlineAt));
  partition.overdue = overdue.length;
  if (partition.dispatched !==
      partition.returned + partition.voided + partition.active)
    fail("partition does not reconcile: dispatched must equal " +
      "returned + voided + active");
  const awaitingReplacement = SLOTS.filter(slot =>
    !slotActive[slot] &&
    !list.some(x => x.slot === slot && x.status === "returned"));
  const status = overdue.length ? "OVERDUE_ESCALATE_OWNER"
    : partition.returned === 2 ? "COMPLETE_BOTH_RETURNED"
    : awaitingReplacement.length ? "AWAITING_REPLACEMENT"
    : "IN_PROGRESS";

  let verdict = "SYNTHETIC-ONLY";
  let discrepancy = null;
  if (packet.claimedPartition !== undefined) {
    allowlist(packet.claimedPartition,
      ["dispatched", "acknowledged", "returned", "voided",
       "active", "overdue"], "claimedPartition");
    const diffs = {};
    for (const k of Object.keys(partition))
      if (packet.claimedPartition[k] !== partition[k])
        diffs[k] = { claimed: packet.claimedPartition[k],
          recomputed: partition[k] };
    if (Object.keys(diffs).length) {
      verdict = "FAIL-DISCREPANCY";
      discrepancy = diffs;
    }
  }

  return {
    version: VERSION,
    kind: "apexvoidx-labeller-distribution-dry-run",
    synthetic: true,
    evidenceClass: "synthetic-mechanism-only",
    notice: SYNTHETIC_NOTICE,
    verdict, status,
    verified: false, independenceProven: false,
    labellersSecured: false, gatePass: false,
    ratingChange: false,
    autoSubstituteOnOverdue: false,
    gateB: "FAIL/BLOCKED unchanged: labellers unsecured " +
      "(owner route/pay decision pending), cohort 51/60 " +
      "counts only, queue 60, resolved N=0",
    rating: "3.8/5 frozen; this dry run cannot move it",
    packetId: m.packetId, caseCount: m.caseCount,
    caseSetHash: m.caseSetHash, manifestHash: m.manifestHash,
    variants: packet.variants.map(v => ({
      variantId: v.variantId, slot: v.slot,
      labellerId: v.labellerId, seedHash: v.seedHash,
      orderHash: v.orderHash, caseSetHash: v.caseSetHash,
    })),
    partition, discrepancy,
    overduePackets: overdue.map(x => ({
      packetInstanceId: x.packetInstanceId, slot: x.slot,
      labellerId: x.labellerId,
      returnDeadlineAt: x.returnDeadlineAt,
      action: "ESCALATE_OWNER_NEVER_AUTO_SUBSTITUTE",
    })),
    ackLateCount: list.filter(x => x.ackLate).length,
    returnLateCount: list.filter(x => x.returnLate).length,
    labelsReturnedTotal,
    receiptChainHead: prevHash,
    limits: [
      "Synthetic mechanism only: no real packet was created, " +
        "nobody was contacted, and no labeller is secured; " +
        "identity/humanity/independence remain caller-asserted.",
      "The seed is recorded owner-side so the shuffle can be " +
        "recomputed; a consistent rewrite of the whole packet " +
        "including the manifest anchor is undetectable inside " +
        "one packet — external anchoring (A7) is an owner " +
        "decision, not performed here.",
      "Replacement here is stricter than B14 §6: only before " +
        "any labels returned; after partial/full return the " +
        "validator refuses and escalates to the owner.",
      "Overdue surfacing is as-of the packet timestamp; real " +
        "delivery/ack evidence depends on the owner's channel.",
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
  const p = clone(base);
  fn(p);
  if (reseal) {
    p.manifest = sealManifest(p.manifest);
    p.variants = p.variants.map(v => sealVariant(v));
    refreshVariantRefs(p);
    fillAckReceipts(p);
  }
  return p;
}

function simulate() {
  const scenarios = [];
  const happy = buildPacket({ events: happyEvents(),
    asOf: "2027-01-12T12:00:00Z" });
  const happyOut = validateDistribution(happy);
  scenarios.push(scenario("happy-both-returned-synthetic",
    "SYNTHETIC-ONLY COMPLETE_BOTH_RETURNED dispatched=2 " +
    "acknowledged=2 returned=2 voided=0 active=0 overdue=0",
    () => {
      const p = happyOut.partition;
      return happyOut.verdict + " " + happyOut.status +
        " dispatched=" + p.dispatched +
        " acknowledged=" + p.acknowledged +
        " returned=" + p.returned + " voided=" + p.voided +
        " active=" + p.active + " overdue=" + p.overdue;
    }));
  scenarios.push(scenario("in-progress-acked-not-overdue",
    "IN_PROGRESS active=2 overdue=0", () => {
      const out = validateDistribution(buildPacket({
        events: happyEvents().slice(0, 4),
        asOf: "2027-01-12T12:00:00Z" }));
      return out.status + " active=" + out.partition.active +
        " overdue=" + out.partition.overdue;
    }));
  scenarios.push(scenario("overdue-surfaces-never-substitutes",
    "OVERDUE_ESCALATE_OWNER overdue=1 autoSubstitute=false",
    () => {
      const events = happyEvents().slice(0, 5); /* labeller2 open */
      const out = validateDistribution(buildPacket({ events,
        asOf: "2027-01-20T12:00:00Z" }));
      return out.status + " overdue=" + out.partition.overdue +
        " autoSubstitute=" + out.autoSubstituteOnOverdue;
    }));
  const repl = buildPacket(replacementSpec());
  const replOut = validateDistribution(repl);
  scenarios.push(scenario("replacement-before-labels-synthetic",
    "COMPLETE_BOTH_RETURNED dispatched=3 acknowledged=3 " +
    "returned=2 voided=1 active=0", () => {
      const p = replOut.partition;
      return replOut.status + " dispatched=" + p.dispatched +
        " acknowledged=" + p.acknowledged +
        " returned=" + p.returned + " voided=" + p.voided +
        " active=" + p.active;
    }));
  scenarios.push(scenario("awaiting-replacement-after-void",
    "AWAITING_REPLACEMENT voided=1 active=1", () => {
      const spec = replacementSpec();
      spec.events = spec.events.slice(0, 5);
      spec.asOf = "2027-01-11T12:00:00Z";
      const out = validateDistribution(buildPacket(spec));
      return out.status + " voided=" + out.partition.voided +
        " active=" + out.partition.active;
    }));

  const refuse = (id, packet) =>
    scenarios.push(scenario(id, "refused", () => {
      validateDistribution(packet);
      return "accepted";
    }));
  /* Replacement after partial / after other labeller returned. */
  refuse("refuse-replacement-after-partial-return", (() => {
    const spec = replacementSpec();
    spec.events = happyEvents().slice(0, 4).concat([
      { type: "partial-return",
        packetInstanceId: "synthetic-instance-2", slot: "labeller2",
        labellerId: DEFAULT_ROLES.labeller2,
        variantId: "synthetic-variant-2",
        at: "2027-01-11T08:00:00Z", labelsReturnedCount: 17 },
      { type: "void", packetInstanceId: "synthetic-instance-2",
        slot: "labeller2", labellerId: DEFAULT_ROLES.labeller2,
        variantId: "synthetic-variant-2",
        at: "2027-01-11T09:00:00Z",
        reasonCode: "withdrew-before-labelling",
        labelsReturnedCountAtVoid: 0, packetAccounted: true,
        ownerAuthorizationHash: hashOf("synthetic-owner-auth", "v") },
    ]);
    spec.asOf = "2027-01-11T12:00:00Z";
    return buildPacket(spec);
  })());
  refuse("refuse-void-after-other-labeller-returned", (() => {
    const spec = replacementSpec();
    spec.events = happyEvents().slice(0, 5).concat([
      { type: "void", packetInstanceId: "synthetic-instance-2",
        slot: "labeller2", labellerId: DEFAULT_ROLES.labeller2,
        variantId: "synthetic-variant-2",
        at: "2027-01-12T12:00:00Z", reasonCode: "unreachable",
        labelsReturnedCountAtVoid: 0, packetAccounted: true,
        ownerAuthorizationHash: hashOf("synthetic-owner-auth", "v") },
    ]);
    spec.asOf = "2027-01-12T13:00:00Z";
    return buildPacket(spec);
  })());
  refuse("refuse-void-unaccounted-resealed",
    mutated(repl, p => {
      p.events.find(e => e.type === "void").packetAccounted = false;
    }, true));
  refuse("refuse-void-without-owner-auth", (() => {
    const spec = replacementSpec();
    delete spec.events.find(e => e.type === "void")
      .ownerAuthorizationHash;
    return buildPacket(spec);
  })());
  refuse("refuse-replacement-same-person", (() => {
    const spec = replacementSpec();
    spec.variants[2].labellerId = DEFAULT_ROLES.labeller2;
    spec.events.forEach(e => {
      if (e.packetInstanceId === "synthetic-instance-3")
        e.labellerId = DEFAULT_ROLES.labeller2;
    });
    return buildPacket(spec);
  })());
  refuse("refuse-replacement-is-adjudicator", (() => {
    const spec = replacementSpec();
    spec.variants[2].labellerId = DEFAULT_ROLES.adjudicator;
    spec.events.forEach(e => {
      if (e.packetInstanceId === "synthetic-instance-3")
        e.labellerId = DEFAULT_ROLES.adjudicator;
    });
    return buildPacket(spec);
  })());
  refuse("refuse-replacement-reuses-seed", (() => {
    const spec = replacementSpec();
    spec.variants[2].seed = "b63-synthetic-seed-two";
    return buildPacket(spec);
  })());
  refuse("refuse-role-collision-adjudicator-intake",
    mutated(happy, p => { p.roles.adjudicator = p.roles.intake; },
      true));
  refuse("refuse-role-collision-labeller-owner",
    mutated(happy, p => { p.roles.labeller1 = p.roles.owner; },
      true));
  refuse("refuse-manifest-content-field",
    mutated(happy, p => { p.manifest.claim = "smuggled"; }, true));
  refuse("refuse-variant-labels-field",
    mutated(happy, p => { p.variants[0].labels = []; }, true));
  refuse("refuse-weakened-blindness-includes-grades-resealed",
    mutated(happy, p => { p.variants[0].includesGrades = true; },
      true));
  refuse("refuse-weakened-blindness-blind-false-resealed",
    mutated(happy, p => { p.variants[1].blind = false; }, true));
  refuse("refuse-order-tamper-resealed",
    mutated(happy, p => {
      const o = p.variants[0].order;
      const tmp = o[0]; o[0] = o[1]; o[1] = tmp;
    }, true));
  refuse("refuse-identical-orders-resealed",
    mutated(happy, p => {
      p.variants[1].seed = p.variants[0].seed;
      p.variants[1].order = p.variants[0].order.slice();
    }, true));
  refuse("refuse-case-set-mismatch-resealed",
    mutated(happy, p => {
      p.variants[0].order[0] = "synthetic-b63-case-999";
    }, true));
  refuse("refuse-ack-receipt-binding-wrong-resealed", (() => {
    const p = clone(happy);
    p.events.find(e => e.type === "acknowledge").receiptHash =
      "0".repeat(64);
    rechainEvents(p);
    return p;
  })());
  refuse("refuse-return-before-ack", buildPacket({
    events: [happyEvents()[0], happyEvents()[1], happyEvents()[4]],
    asOf: "2027-01-12T12:00:00Z" }));
  refuse("refuse-duplicate-ack", buildPacket({
    events: happyEvents().slice(0, 3).concat([happyEvents()[2]]),
    asOf: "2027-01-12T12:00:00Z" }));
  refuse("refuse-receipt-chain-tamper",
    mutated(happy, p => {
      p.events[2].at = "2027-01-10T15:00:00Z";
    }, false));
  refuse("refuse-event-seq-gap-resealed", (() => {
    const p = clone(happy);
    p.events[3].seq = 9;
    rechainEvents(p);
    return p;
  })());
  refuse("refuse-return-deadline-window-weakened-resealed",
    mutated(happy, p => {
      p.events[0].returnDeadlineAt = "2027-03-01T13:00:00Z";
    }, true));
  refuse("refuse-dispatch-before-manifest-sealed", buildPacket({
    events: [dispatchEvent("synthetic-instance-1", "labeller1",
      DEFAULT_ROLES.labeller1, "synthetic-variant-1",
      "2027-01-10T11:00:00Z"), happyEvents()[1]],
    asOf: "2027-01-12T12:00:00Z" }));
  refuse("refuse-case-count-below-floor-resealed",
    mutated(happy, p => { p.manifest.caseCount = 47; }, true));
  refuse("refuse-auto-substitute-policy-resealed",
    mutated(happy, p => {
      p.policy.autoSubstituteOnOverdue = true;
    }, true));
  refuse("refuse-claimed-verified",
    mutated(happy, p => { p.verified = true; }, true));
  refuse("refuse-short-return-as-full", (() => {
    const events = happyEvents();
    events[4].labelsReturnedCount = 59;
    return buildPacket({ events, asOf: "2027-01-12T12:00:00Z" });
  })());
  refuse("refuse-second-dispatch-while-active", buildPacket({
    events: happyEvents().slice(0, 2).concat([
      dispatchEvent("synthetic-instance-9", "labeller1",
        DEFAULT_ROLES.labeller1, "synthetic-variant-1",
        "2027-01-10T15:00:00Z")]),
    asOf: "2027-01-12T12:00:00Z" }));
  refuse("refuse-non-synthetic-packet",
    mutated(happy, p => { p.synthetic = false; }, true));
  scenarios.push(scenario("claimed-partition-discrepancy",
    "FAIL-DISCREPANCY returned claimed=1 recomputed=2", () => {
      const out = validateDistribution(buildPacket({
        events: happyEvents(), asOf: "2027-01-12T12:00:00Z",
        claimedPartition: { dispatched: 2, acknowledged: 2,
          returned: 1, voided: 0, active: 0, overdue: 0 } }));
      const d = out.discrepancy.returned;
      return out.verdict + " returned claimed=" + d.claimed +
        " recomputed=" + d.recomputed;
    }));

  const passed = scenarios.filter(s => s.pass).length;
  return {
    version: VERSION,
    kind: "apexvoidx-labeller-distribution-dry-run",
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
      caseSetHash: happyOut.caseSetHash,
      manifestHash: happyOut.manifestHash,
      variants: happyOut.variants,
      receiptChainHead: happyOut.receiptChainHead },
    replacementWalk: { status: replOut.status,
      partition: replOut.partition,
      partitionArithmetic: "dispatched 3 = returned 2 + " +
        "voided 1 + active 0 (hand-verified)" },
    scenarios,
    summary: { passed, total: scenarios.length,
      allPassed: passed === scenarios.length },
    limits: happyOut.limits,
  };
}

module.exports = {
  VERSION, SYNTHETIC_NOTICE, SLOTS, ROLE_KEYS, EVENT_TYPES,
  MIN_CASES, MAX_CASES, ACK_WINDOW_MS, RETURN_WINDOW_MS,
  DEFAULT_ROLES, syntheticCaseRefs, caseSetHashFor, shuffleOrder,
  hashOf, sealManifest, sealVariant, sealEvent, rechainEvents,
  refreshVariantRefs, fillAckReceipts, buildPacket, buildVariant, dispatchEvent,
  happyEvents, replacementSpec, validateDistribution, simulate,
};

/* CLI (offline, no file input — synthetic only):
 *   node tools/labeller-distribution-dry-run.js simulate
 * Exit 0 only if every scenario matches its expectation. */
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length !== 1 || args[0] !== "simulate") {
    console.error("usage: node tools/" +
      "labeller-distribution-dry-run.js simulate");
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
