"use strict";
/* Milestone A19: Competitive Engine lexical stance-mismatch quarantine.
   A directional label whose passage lexically points the other way
   (negation/antonym flip, quoted or framed denial, mixed clauses),
   is substantively irrelevant, or is explicitly ambiguous must be
   stance-quarantined: zero weight, never a counted independent root,
   assessment abstains, headlineProbability null, probability stays
   labelled uncalibrated-evidence-balance. Double negation, negated
   antonyms, idiom negators and contrast-number negation must NOT be
   false-flagged. Synthetic lexical probes only — no real-world
   accuracy, rating or publication claim. */
const test = require("node:test"), assert = require("node:assert");
const ce = require("../site/assets/competitive-engine.js");

const CLAIM = "Revenue rose 5% in 2026";
function ev(id, passage, stance, src, extra) {
  return Object.assign({
    id, passage, exactPassage: true, stance, quality: "primary",
    source: src, author: "A. Reporter " + src,
    url: "https://" + src + ".example.test/filing",
    retrievedAt: "2026-12-26T12:00:00Z", locator: "paragraph 1",
    passageSha256: ce.passageHash(passage)
  }, extra || {});
}
/* Two independent roots carrying the same proposition in different words. */
function pair(passage, stance) {
  const variant = passage
    .replace(/audited/g, "reviewed").replace(/company/g, "firm")
    .replace(/Company/g, "Firm").replace(/according to/g, "per");
  return [ev("a", passage, stance, "alpha"), ev("b", variant, stance, "beta")];
}
function assess(passage, stance, claim) {
  return ce.assess({ claim: claim || CLAIM, evidence: pair(passage, stance) },
    { now: "2026-12-26T13:00:00Z" });
}
function assertQuarantined(a, n) {
  assert.strictEqual(a.stanceQuarantinedEvidence, n == null ? 2 : n);
  assert.strictEqual(a.independentRoots, 0);
  assert.strictEqual(a.supportWeight, 0);
  assert.strictEqual(a.contradictionWeight, 0);
  assert.strictEqual(a.abstain, true);
  assert.strictEqual(a.headlineProbability, null);
  assert.strictEqual(a.probabilityKind, "uncalibrated-evidence-balance");
  assert.ok(a.evidenceAudit.every(e =>
    e.stanceQuarantined && e.effectiveWeight === 0 && !e.counted));
  assert.ok(a.abstainReasons.some(r => /stance-quarantined/.test(r)));
  assert.strictEqual(a.stanceQuarantine.length, n == null ? 2 : n);
}
function assertCounted(a, stance) {
  assert.strictEqual(a.stanceQuarantinedEvidence, 0);
  assert.strictEqual(a.independentRoots, 2);
  assert.strictEqual(a.abstain, false);
  assert.strictEqual(typeof a.headlineProbability, "number");
  assert.strictEqual(a.probabilityKind, "uncalibrated-evidence-balance");
  if (stance === "supporting") assert.ok(a.supportWeight > 0 && a.contradictionWeight === 0);
  else assert.ok(a.contradictionWeight > 0 && a.supportWeight === 0);
}

test("A19 negation flip labelled supporting is quarantined, never settled", () => {
  const p = "Company revenue did not rise 5% in 2026 according to the audited filing";
  assertQuarantined(assess(p, "supporting"));
  /* The same passage honestly labelled contradicting counts normally. */
  const honest = assess(p, "contradicting");
  assertCounted(honest, "contradicting");
  assert.strictEqual(honest.state, "contradicted");
  /* Antonym flip and never-negation behave the same. */
  assertQuarantined(assess(
    "Company revenue fell 5% in 2026 according to the audited filing", "supporting"));
  assertQuarantined(assess(
    "Company revenue never rose 5% in 2026 according to the audited filing", "supporting"));
  /* Supporting passage mislabelled contradicting is quarantined too:
     flipped labels must not manufacture a settled contradiction. */
  const flipped = assess(
    "Company revenue rose 5% in 2026 according to the audited filing", "contradicting");
  assertQuarantined(flipped);
  assert.strictEqual(flipped.state, "insufficient-evidence");
});

test("A19 double negation cancels; triple negation flips", () => {
  assertCounted(assess(
    "Company revenue did not fail to rise 5% in 2026 according to the audited filing",
    "supporting"), "supporting");
  assertCounted(assess(
    "It is not true that company revenue did not rise 5% in 2026, auditors confirmed",
    "supporting"), "supporting");
  assertQuarantined(assess(
    "It is not true that company revenue did not fail to rise 5% in 2026",
    "supporting"));
  /* Negated antonym asserts the claim direction. */
  assertCounted(assess(
    "Company revenue did not fall in 2026; revenue rose 5% according to the audited filing",
    "supporting"), "supporting");
  assertCounted(assess(
    "Officials denied that company revenue fell in 2026 and reported revenue rose 5%",
    "supporting"), "supporting");
});

test("A19 quoted denial and denial framing flip the quoted proposition", () => {
  const quoted = "\"Revenue rose 5% in 2026,\" company officials denied in the audited filing statement";
  assertQuarantined(assess(quoted, "supporting"));
  assertCounted(assess(quoted, "contradicting"), "contradicting");
  assertQuarantined(assess(
    "The claim that revenue rose 5% in 2026 is false, auditors found", "supporting"));
  assertQuarantined(assess(
    "\"Revenue rose 5% in 2026.\" That statement is false.", "supporting"));
  /* A quoted denial rebutted by an endorsed assertion in the same
     passage is not a mismatch: the filing, not the critics, is the
     passage's own direction. */
  const rebutted = assess(
    "Critics said \"revenue did not rise in 2026,\" but the audited filing shows revenue rose 5% in 2026",
    "supporting");
  assert.strictEqual(rebutted.stanceQuarantinedEvidence, 0);
  assert.ok(rebutted.supportWeight > 0);
  assert.strictEqual(rebutted.contradictionWeight, 0);
});

test("A19 irrelevant passage is quarantined under either label", () => {
  const ocean = "Ocean temperature anomaly measured by the buoy network across the northern Pacific basin";
  assertQuarantined(assess(ocean, "supporting"));
  assertQuarantined(assess(ocean, "contradicting"));
  /* One shared topical word is not relevance. */
  assertQuarantined(assess(
    "Revenue accounting policy changed after regulators issued new guidance for listed companies",
    "supporting"));
  const a = assess(ocean, "supporting");
  assert.ok(a.warningDetails.some(w => w.code === "stance-passage-irrelevant"));
  assert.strictEqual(a.evidenceAudit[0].direction.lexicalDirection, "irrelevant");
});

test("A19 mixed clauses and ambiguous phrasing cannot carry a one-sided label", () => {
  assertQuarantined(assess(
    "Revenue rose 5% in 2026 in one division but revenue fell sharply across the wider company",
    "supporting"));
  const elliptical = ce.passageDirection(CLAIM,
    "Revenue rose in Europe but fell in Asia during 2026 overall");
  assert.strictEqual(elliptical.lexicalDirection, "mixed");
  /* A different subject's fall is not mixed evidence about revenue. */
  const other = ce.passageDirection(CLAIM,
    "Revenue rose 5% in 2026 but unemployment fell to 4% in 2026");
  assert.strictEqual(other.lexicalDirection, "supporting");
  /* Absence of evidence is not directional under either label. */
  const noEvidence = "There is no evidence that company revenue rose 5% in 2026 in the audited filing";
  assertQuarantined(assess(noEvidence, "supporting"));
  assertQuarantined(assess(noEvidence, "contradicting"));
  assertQuarantined(assess(
    "It is not proven that revenue rose 5% in 2026 according to auditors", "supporting"));
});

test("A19 idiom, contrast-number and distant negators are not flips", () => {
  assertCounted(assess(
    "There is no doubt company revenue rose 5% in 2026 according to the audited filing",
    "supporting"), "supporting");
  assertCounted(assess(
    "Company revenue rose 5% in 2026, not 9%, according to the audited filing",
    "supporting"), "supporting");
  const distant = assess(
    "Company revenue rose 5% in 2026, a result not seen since the previous decade",
    "supporting");
  assert.strictEqual(distant.stanceQuarantinedEvidence, 0);
  assert.ok(distant.supportWeight > 0);
  const without = ce.passageDirection(CLAIM,
    "Company revenue rose 5% in 2026 without interruption according to the filing");
  assert.strictEqual(without.lexicalDirection, "supporting");
});

test("A19 quarantined evidence cannot tip an otherwise settled result", () => {
  const a = ce.assess({ claim: CLAIM, evidence: [
    ev("g1", "Company revenue rose 5% in 2026 according to the audited filing", "supporting", "alpha"),
    ev("g2", "Auditors reported revenue rose 5% in fiscal 2026 in the annual report", "supporting", "beta"),
    ev("bad", "Company revenue did not rise 5% in 2026 according to the reviewed filing", "supporting", "gamma")
  ] }, { now: "2026-12-26T13:00:00Z" });
  assert.strictEqual(a.independentRoots, 2);
  assert.ok(a.supportWeight > 0);
  assert.strictEqual(a.contradictionWeight, 0);
  assert.strictEqual(a.stanceQuarantinedEvidence, 1);
  assert.deepStrictEqual(a.stanceQuarantine.map(q => q.id), ["bad"]);
  /* Good roots alone would settle; the unresolved flip forces abstention. */
  assert.strictEqual(a.abstain, true);
  assert.strictEqual(a.headlineProbability, null);
  assert.strictEqual(a.probabilityKind, "uncalibrated-evidence-balance");
  const bad = a.evidenceAudit.find(e => e.id === "bad");
  assert.strictEqual(bad.effectiveWeight, 0);
  assert.strictEqual(bad.counted, false);
});

test("A19 negated claim polarity is honoured both ways", () => {
  const negClaim = "Revenue did not rise in 2026";
  assertCounted(assess(
    "Company revenue fell in 2026 according to the audited filing",
    "supporting", negClaim), "supporting");
  assertQuarantined(assess(
    "Company revenue rose in 2026 according to the audited filing",
    "supporting", negClaim));
});

test("A19 numeric magnitude conflict discounts and abstains, not quarantine", () => {
  /* "rose 9%" supports the direction of "rose 5%"; the quantity
     discrepancy is flagged and abstain-contributing, but it is not a
     stance flip, so the root still counts at discounted weight. */
  const a = assess(
    "Company revenue rose 9% in 2026 according to the audited filing", "supporting");
  assert.strictEqual(a.stanceQuarantinedEvidence, 0);
  assert.strictEqual(a.independentRoots, 2);
  assert.ok(a.supportWeight > 0 && a.supportWeight < 1);
  assert.strictEqual(a.abstain, true);
  assert.strictEqual(a.headlineProbability, null);
  assert.ok(a.warningDetails.some(w => w.code === "stance-numeric-conflict"));
});

test("A19 validateEvidence exposes stance quarantine at zero weight", () => {
  const passage = "Company revenue did not rise 5% in 2026 according to the audited filing";
  const v = ce.validateEvidence(ev("x", passage, "supporting", "alpha"), CLAIM,
    { now: "2026-12-26T13:00:00Z" });
  assert.strictEqual(v.stanceMismatch, true);
  assert.strictEqual(v.stanceQuarantined, true);
  assert.strictEqual(v.stanceFactor, 0);
  assert.strictEqual(v.effectiveWeight, 0);
  assert.strictEqual(v.status, "incomplete");
  assert.strictEqual(v.direction.lexicalDirection, "contradicting");
  assert.ok(v.issues.some(i => i.code === "stance-passage-contradiction"));
});
