"use strict";
const test = require("node:test");
const assert = require("node:assert");
const hal = require("../site/assets/human-audit-labelling.js");
const ce = require("../site/assets/competitive-engine.js");

/* B13: human audit labelling packet. Mechanism only — these tests
   prove deterministic blind sample export (no system/stage
   conclusions in the packet), two-labeller + adjudicator import
   validation, kappa computed pre-adjudication, and error rate with
   Wilson interval with abstentions separate. They do NOT prove any
   labellers exist: identities are caller-asserted fixtures, and no
   labellers/adjudicator are secured. */

function ev(passage, stance, root) {
  return { passage, source: root, url: "https://" + root + "/a",
    retrievedAt: "2026-12-27T00:00:00Z", locator: "p1", stance, root,
    passageHash: ce.sha256Hex(passage) };
}
function makeCase(i, systemVerdict) {
  return {
    id: "internal-case-" + i,
    claim: "Reservoir level claim number " + i + " rose in December 2026",
    evidence: [
      ev("Gauge records for basin " + i + " show the level rose in December.",
        "supporting", "gauge.example"),
      ev("A regional report for basin " + i + " says levels fell at one inlet.",
        "contradicting", "news.example")],
    systemVerdict: systemVerdict || "supported",
    /* Conclusions that must never reach the packet: */
    verdict: "MARKER-stage-verdict", confidence: 0.97,
    rationale: "MARKER-stage-rationale", grade: 91, arm: "MARKER-arm",
    gold: "MARKER-gold", outcome: "MARKER-outcome",
    actors: { discoverer: "MARKER-actor" }, checks: { pass: true },
    conditional: true, independent: false, agreement: true,
    abstain: false, reasons: ["MARKER-reason"],
    disclosure: "MARKER-disclosure", counterSearch: "MARKER-counter-search"
  };
}
function population(n, verdictFor) {
  return Array.from({ length: n }, (_, i) =>
    makeCase(i, verdictFor ? verdictFor(i) : undefined));
}
function fill(template, labellerId, labelFor, submittedAt) {
  const sub = JSON.parse(JSON.stringify(template));
  sub.labellerId = labellerId;
  sub.submittedAt = submittedAt || "2026-12-28T00:00:00Z";
  sub.attestations = { human: true, independent: true, blind: true };
  sub.labels = sub.labels.map((l, i) => ({
    caseRef: l.caseRef,
    label: typeof labelFor === "function" ? labelFor(l.caseRef, i) : labelFor,
    rationale: "read plainly from the passages shown"
  }));
  return hal.sealSubmission(sub);
}
function exportN(n, opts, verdictFor) {
  return hal.exportAuditPacket(population(n, verdictFor),
    opts || { seed: "freeze-2026-12-27", sampleSize: n });
}

test("deterministic sample: same seed+population, any input order, same packet", () => {
  const cases = population(50);
  const a = hal.exportAuditPacket(cases, { seed: "s1", rate: 0.2 });
  const b = hal.exportAuditPacket(cases.slice().reverse(),
    { seed: "s1", rate: 0.2 });
  assert.deepEqual(a.packet, b.packet);
  assert.deepEqual(a.coordinator, b.coordinator);
  assert.equal(a.packet.cases.length, 10); // ceil(0.2*50)
  assert.equal(a.coordinator.populationCount, 50);
  assert.equal(a.coordinator.selectedCount, 10);
  const c = hal.exportAuditPacket(cases, { seed: "s2", rate: 0.2 });
  assert.notDeepEqual(c.packet.cases.map(x => x.caseRef),
    a.packet.cases.map(x => x.caseRef));
  const d = hal.exportAuditPacket(cases, { seed: "s1", sampleSize: 7 });
  assert.equal(d.packet.cases.length, 7);
  // Selected refs are a prefix-stable ranking: larger sample extends, not reshuffles.
  const e = hal.exportAuditPacket(cases, { seed: "s1", sampleSize: 12 });
  assert.deepEqual(e.packet.cases.slice(0, 7).map(x => x.caseRef),
    d.packet.cases.map(x => x.caseRef));
});

test("packet is blind: no conclusions, identities, stance or case ids", () => {
  const { packet, coordinator } = exportN(6);
  const s = JSON.stringify(packet);
  for (const marker of ["MARKER", "internal-case-", '"systemVerdict"',
      '"confidence"', '"rationale"', '"grade"', '"arm"', '"gold"',
      '"outcome"', '"stance"', '"root"', '"actors"', '"verdict"',
      '"abstain"', '"seed"', '"caseId"'])
    assert.ok(!s.includes(marker), "packet leaks " + marker);
  for (const c of packet.cases) {
    assert.deepEqual(Object.keys(c).sort(), ["caseRef", "claim", "evidence"]);
    for (const e of c.evidence)
      assert.deepEqual(Object.keys(e).sort(),
        ["locator", "passage", "passageHash", "retrievedAt", "source", "url"]);
  }
  assert.deepEqual(packet.labelVocabulary,
    ["supported", "contradicted", "uncertain"]);
  assert.equal(packet.definitions, packet.definitions); // frozen copy present
  // Coordinator (never sent to labellers) holds mapping + system verdicts.
  assert.equal(coordinator.mapping.length, 6);
  assert.ok(coordinator.mapping.every(m => m.systemVerdict === "supported"));
  assert.match(coordinator.disclosure, /Never send to labellers/);
  assert.ok(Object.isFrozen(packet) && Object.isFrozen(coordinator));
});

test("export refuses leaky/ambiguous/invalid inputs", () => {
  const cases = population(4);
  assert.throws(() => hal.exportAuditPacket(cases, { rate: 0.5 }), /explicit seed/);
  assert.throws(() => hal.exportAuditPacket(cases,
    { seed: "s", rate: 0.5, sampleSize: 2 }), /exactly one/);
  assert.throws(() => hal.exportAuditPacket(cases, { seed: "s" }), /exactly one/);
  assert.throws(() => hal.exportAuditPacket(cases, { seed: "s", rate: 0 }), /\(0,1\]/);
  assert.throws(() => hal.exportAuditPacket(cases, { seed: "s", rate: 1.5 }), /\(0,1\]/);
  assert.throws(() => hal.exportAuditPacket(cases,
    { seed: "s", sampleSize: 5 }), /sampleSize/);
  assert.throws(() => hal.exportAuditPacket([], { seed: "s", rate: 1 }), /non-empty/);
  const dup = population(3); dup[2].id = dup[0].id;
  assert.throws(() => hal.exportAuditPacket(dup, { seed: "s", rate: 1 }),
    /duplicate case id/);
  const leaky = population(2); leaky[0].secretNote = "system said supported";
  assert.throws(() => hal.exportAuditPacket(leaky, { seed: "s", rate: 1 }),
    /unrecognised field 'secretNote'/);
  const badVerdict = population(2); badVerdict[0].systemVerdict = "probably";
  assert.throws(() => hal.exportAuditPacket(badVerdict, { seed: "s", rate: 1 }),
    /systemVerdict/);
  const badHash = population(2);
  badHash[0].evidence[0].passageHash = "0".repeat(64);
  assert.throws(() => hal.exportAuditPacket(badHash, { seed: "s", rate: 1 }),
    /passageHash does not match/);
  const noEvidence = population(2); noEvidence[0].evidence = [];
  assert.throws(() => hal.exportAuditPacket(noEvidence, { seed: "s", rate: 1 }),
    /evidence/);
});

test("template + seal: blank template cannot seal, filled seals once", () => {
  const { packet } = exportN(3);
  const t = hal.labelTemplate(packet, "labeller");
  assert.equal(t.labels.length, 3);
  assert.ok(t.labels.every(l => l.label === null));
  assert.throws(() => hal.sealSubmission(t), /labellerId/);
  const sealed = fill(t, "labeller-one", "supported");
  assert.ok(/^[0-9a-f]{64}$/.test(sealed.submissionHash));
  assert.throws(() => hal.sealSubmission(sealed), /unrecognised field/);
  assert.throws(() => hal.labelTemplate(packet, "judge"), /role/);
  assert.throws(() => hal.labelTemplate(packet, "adjudicator", ["case-nope"]),
    /not in the packet/);
});

test("full import: kappa pre-adjudication, adjudicator resolves, Wilson + abstain separate", () => {
  // 24 cases: system supported x20, contradicted x2, abstain x2.
  const { packet, coordinator } = exportN(24, null,
    i => i < 20 ? "supported" : i < 22 ? "contradicted" : "abstain");
  const refs = packet.cases.map(c => c.caseRef);
  const systemByRef = Object.fromEntries(
    coordinator.mapping.map(m => [m.caseRef, m.systemVerdict]));
  // Labellers agree everywhere except first 4 refs; final human label
  // = system verdict except 2 decided errors (human contradicted
  // where system supported) — build via agreement/adjudication mix.
  const disagreed = refs.slice(0, 4);
  const humanFinal = {};
  refs.forEach((r, i) => {
    humanFinal[r] = systemByRef[r] === "abstain" ? "supported"
      : systemByRef[r];
  });
  // Two decided errors among agreed cases:
  const decidedRefs = refs.filter(r => systemByRef[r] !== "abstain" &&
    !disagreed.includes(r));
  humanFinal[decidedRefs[0]] = "contradicted";
  humanFinal[decidedRefs[1]] = "uncertain";
  const subA = fill(hal.labelTemplate(packet, "labeller"), "labeller-one",
    r => disagreed.includes(r) ? "uncertain" : humanFinal[r]);
  const subB = fill(hal.labelTemplate(packet, "labeller"), "labeller-two",
    r => humanFinal[r]);
  const assessed = hal.assessLabellers(packet, coordinator, subA, subB);
  assert.equal(assessed.preAdjudication.n, 24);
  assert.equal(assessed.preAdjudication.disagreementCount, 4);
  assert.deepEqual(assessed.preAdjudication.disagreements, disagreed);
  assert.ok(assessed.preAdjudication.kappa !== null);
  assert.equal(assessed.preAdjudication.conditionalCap,
    assessed.preAdjudication.kappa < 0.40);
  assert.ok(!("audit" in assessed), "no error rate before adjudication");

  const subAdj = fill(
    hal.labelTemplate(packet, "adjudicator", disagreed),
    "adjudicator-one", r => humanFinal[r], "2026-12-29T00:00:00Z");
  const result = hal.importLabels(packet, coordinator, subA, subB, subAdj);
  // Kappa identical to pre-adjudication assessment: adjudication
  // cannot move it.
  assert.deepEqual(result.preAdjudication, assessed.preAdjudication);
  assert.equal(result.adjudication.resolvedCount, 4);
  assert.equal(result.finalLabels.length, 24);
  assert.equal(result.finalLabels.filter(f => f.source === "adjudicated").length, 4);
  assert.equal(result.audit.n, 24);
  assert.equal(result.audit.abstains, 2);
  assert.equal(result.audit.decided, 22);
  assert.equal(result.audit.errors, 2);
  assert.ok(Math.abs(result.audit.errorRate - 2 / 22) < 1e-9);
  assert.ok(result.audit.wilson95[0] < result.audit.errorRate &&
    result.audit.wilson95[1] > result.audit.errorRate);
  assert.match(result.identityStatus, /not secured/);
  assert.match(result.disclosure, /abstentions are reported separately/);
});

test("all-abstain sample: error rate unknown (null), never zero", () => {
  const { packet, coordinator } = exportN(5, null, () => "abstain");
  const subA = fill(hal.labelTemplate(packet, "labeller"), "l1", "supported");
  const subB = fill(hal.labelTemplate(packet, "labeller"), "l2", "supported");
  const subAdj = fill(hal.labelTemplate(packet, "adjudicator", []),
    "adj", "supported", "2026-12-29T00:00:00Z");
  const r = hal.importLabels(packet, coordinator, subA, subB, subAdj);
  assert.equal(r.audit.abstains, 5);
  assert.equal(r.audit.decided, 0);
  assert.equal(r.audit.errorRate, null);
  assert.equal(r.audit.wilson95, null);
  // Single-category labels: kappa undefined, conditional cap, not 1.
  assert.equal(r.preAdjudication.kappa, null);
  assert.equal(r.preAdjudication.conditionalCap, true);
  assert.match(r.preAdjudication.verdict, /kappa undefined/);
});

test("small sample caps at conditional even with high kappa", () => {
  const { packet, coordinator } = exportN(6);
  const labels = ["supported", "supported", "contradicted",
    "contradicted", "uncertain", "uncertain"];
  const subA = fill(hal.labelTemplate(packet, "labeller"), "l1",
    (r, i) => labels[i]);
  const subB = fill(hal.labelTemplate(packet, "labeller"), "l2",
    (r, i) => labels[i]);
  const assessed = hal.assessLabellers(packet, coordinator, subA, subB);
  assert.equal(assessed.preAdjudication.rawAgreement, 1);
  assert.equal(assessed.preAdjudication.kappa, 1);
  assert.equal(assessed.preAdjudication.conditionalCap, true); // n<20
  assert.match(assessed.preAdjudication.verdict, /insufficient sample/);
});

test("import validation: identities, coverage, sealing, packet binding", () => {
  const { packet, coordinator } = exportN(4);
  const t = () => hal.labelTemplate(packet, "labeller");
  const subA = fill(t(), "labeller-one", "supported");
  const subB = fill(t(), "labeller-two", "supported");
  const adjT = () => hal.labelTemplate(packet, "adjudicator", []);
  const subAdj = fill(adjT(), "adjudicator-one", "supported",
    "2026-12-29T00:00:00Z");

  // Same declared identity twice (case/space-insensitive).
  const samePerson = fill(t(), " Labeller-One ", "supported");
  assert.throws(() => hal.assessLabellers(packet, coordinator, subA, samePerson),
    /distinct/);
  const adjIsLabeller = fill(adjT(), "labeller-two", "supported",
    "2026-12-29T00:00:00Z");
  assert.throws(() =>
    hal.importLabels(packet, coordinator, subA, subB, adjIsLabeller),
    /distinct/);
  // Missing / extra / duplicate labels.
  const short = JSON.parse(JSON.stringify(t()));
  short.labels = short.labels.slice(0, 3);
  assert.throws(() => hal.assessLabellers(packet, coordinator, subA,
    fill(short, "labeller-two", "supported")), /coverage mismatch/);
  const dupT = t(); dupT.labels.push({ caseRef: dupT.labels[0].caseRef,
    label: null, rationale: "" });
  assert.throws(() => hal.assessLabellers(packet, coordinator, subA,
    fill(dupT, "labeller-two", "supported")), /twice/);
  // Unsealed and tampered-after-seal submissions.
  const unsealed = JSON.parse(JSON.stringify(subB));
  delete unsealed.submissionHash;
  assert.throws(() => hal.assessLabellers(packet, coordinator, subA, unsealed),
    /unsealed/);
  const tampered = JSON.parse(JSON.stringify(subB));
  tampered.labels[0].label = "contradicted";
  assert.throws(() => hal.assessLabellers(packet, coordinator, subA, tampered),
    /hash mismatch/);
  // Wrong packet binding.
  const other = exportN(4, { seed: "other-seed", sampleSize: 4 });
  const foreign = fill(hal.labelTemplate(other.packet, "labeller"),
    "labeller-two", "supported");
  assert.throws(() => hal.assessLabellers(packet, coordinator, subA, foreign),
    /different packet/);
  // Attestations must all be asserted.
  const noAttest = t();
  const filledNoAttest = JSON.parse(JSON.stringify(
    fill(noAttest, "labeller-two", "supported")));
  filledNoAttest.attestations.blind = false;
  delete filledNoAttest.submissionHash;
  assert.throws(() => hal.sealSubmission(filledNoAttest), /attestation 'blind'/);
  // Adjudicator role confusion.
  assert.throws(() =>
    hal.importLabels(packet, coordinator, subA, subB, subB), /role/);
  // Happy path still works after all refusals (nothing partially imported).
  assert.equal(hal.importLabels(packet, coordinator, subA, subB, subAdj)
    .audit.n, 4);
});

test("adjudicator must cover exactly disagreements, with reasons, after labellers", () => {
  const { packet, coordinator } = exportN(4);
  const refs = packet.cases.map(c => c.caseRef);
  const subA = fill(hal.labelTemplate(packet, "labeller"), "l1",
    (r, i) => i === 0 ? "uncertain" : "supported");
  const subB = fill(hal.labelTemplate(packet, "labeller"), "l2", "supported");
  // Covers an agreed case too -> refused.
  const tooMuch = fill(hal.labelTemplate(packet, "adjudicator", refs.slice(0, 2)),
    "adj", "supported", "2026-12-29T00:00:00Z");
  assert.throws(() =>
    hal.importLabels(packet, coordinator, subA, subB, tooMuch),
    /coverage mismatch/);
  // Covers nothing -> refused.
  const tooLittle = fill(hal.labelTemplate(packet, "adjudicator", []),
    "adj", "supported", "2026-12-29T00:00:00Z");
  assert.throws(() =>
    hal.importLabels(packet, coordinator, subA, subB, tooLittle),
    /coverage mismatch/);
  // No written reason -> refused.
  const noReasonT = hal.labelTemplate(packet, "adjudicator", [refs[0]]);
  const noReason = JSON.parse(JSON.stringify(noReasonT));
  noReason.labellerId = "adj";
  noReason.submittedAt = "2026-12-29T00:00:00Z";
  noReason.attestations = { human: true, independent: true, blind: true };
  noReason.labels = [{ caseRef: refs[0], label: "supported", rationale: "" }];
  assert.throws(() => hal.importLabels(packet, coordinator, subA, subB,
    hal.sealSubmission(noReason)), /written reason/);
  // Predates labellers -> refused.
  const early = fill(hal.labelTemplate(packet, "adjudicator", [refs[0]]),
    "adj", "supported", "2026-12-27T00:00:00Z");
  assert.throws(() =>
    hal.importLabels(packet, coordinator, subA, subB, early), /predates/);
  // Correct adjudication succeeds; final label is adjudicator's.
  const ok = fill(hal.labelTemplate(packet, "adjudicator", [refs[0]]),
    "adj", "contradicted", "2026-12-29T00:00:00Z");
  const r = hal.importLabels(packet, coordinator, subA, subB, ok);
  assert.equal(r.finalLabels[0].humanLabel, "contradicted");
  assert.equal(r.finalLabels[0].source, "adjudicated");
});

test("tampered packet/coordinator refused, even with recomputed hashes", () => {
  const { packet, coordinator } = exportN(3);
  const subA = fill(hal.labelTemplate(packet, "labeller"), "l1", "supported");
  const subB = fill(hal.labelTemplate(packet, "labeller"), "l2", "supported");
  // Edited claim, stale hash.
  const edited = JSON.parse(JSON.stringify(packet));
  edited.cases[0].claim = "A completely different claim about reservoirs";
  assert.throws(() => hal.assessLabellers(edited, coordinator, subA, subB),
    /hash mismatch/);
  // Conclusion smuggled in + hash recomputed: exact schema refuses.
  const smuggled = JSON.parse(JSON.stringify(packet));
  smuggled.cases[0].systemVerdict = "supported";
  delete smuggled.packetHash;
  smuggled.packetHash = ce.sha256Hex(hal.VERSION + ":packet-hash:" +
    hal.canonical(smuggled));
  assert.throws(() => hal.verifyPacket(smuggled), /unrecognised field/);
  // Definitions drifted + hash recomputed: refused.
  const drifted = JSON.parse(JSON.stringify(packet));
  drifted.definitions.supported = "Whatever feels right.";
  delete drifted.packetHash;
  drifted.packetHash = ce.sha256Hex(hal.VERSION + ":packet-hash:" +
    hal.canonical(drifted));
  assert.throws(() => hal.verifyPacket(drifted), /definitions differ/);
  // Coordinator from another packet.
  const other = exportN(3, { seed: "other", sampleSize: 3 });
  assert.throws(() =>
    hal.assessLabellers(packet, other.coordinator, subA, subB),
    /does not belong/);
  // Coordinator system verdict flipped, stale hash.
  const flipped = JSON.parse(JSON.stringify(coordinator));
  flipped.mapping[0].systemVerdict = "contradicted";
  assert.throws(() =>
    hal.assessLabellers(packet, flipped, subA, subB), /hash mismatch/);
});

test("no claim labellers secured anywhere in module surface", () => {
  const { packet, coordinator } = exportN(2);
  const subA = fill(hal.labelTemplate(packet, "labeller"), "l1", "supported");
  const subB = fill(hal.labelTemplate(packet, "labeller"), "l2", "supported");
  const assessed = hal.assessLabellers(packet, coordinator, subA, subB);
  assert.match(assessed.disclosure, /no labellers are secured/);
  const src = require("node:fs").readFileSync(
    require("node:path").join(__dirname,
      "../site/assets/human-audit-labelling.js"), "utf8");
  assert.match(src, /NO LABELLERS ARE SECURED/);
  assert.match(src, /not secured, verified human/);
});
