"use strict";
/* B17: labeller securing prep — practice/calibration set, async
   runbook, ranked fallback routes. Pins packet completeness and
   blindness (candidate file carries no answers; sealed key is separate,
   hash-bound and balanced), and that the runbook cannot drift into
   claiming labellers, contacting anyone, spending, or weakening the
   B13/B14 independence + anchoring rules. No labellers are secured. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const hal = require("../site/assets/human-audit-labelling.js");
const ce = require("../site/assets/competitive-engine.js");
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const practiceRaw = () =>
  read("docs/independent-labelling-practice-packet.json");
const practice = () => JSON.parse(practiceRaw());
const sealed = () =>
  JSON.parse(read("docs/independent-labelling-practice-answers.sealed.json"));
const runbook = () => read("docs/independent-labelling-async-runbook-b17.md");

function allKeys(x, out) {
  out = out || [];
  if (x && typeof x === "object") {
    Object.keys(x).forEach((k) => { out.push(k); allKeys(x[k], out); });
  }
  return out;
}

test("practice packet is labelled practice, burned, and a valid blind B13 packet", () => {
  const w = practice();
  assert.equal(w.kind, "apexvoidx-labelling-practice-packet");
  assert.match(w.purpose, /PRACTICE/);
  assert.match(w.purpose, /burned for evaluation/i);
  assert.equal(w.burnedForEvaluation, true);
  assert.match(w.candidateInstructions, /practice/i);
  assert.match(w.candidateInstructions, /only the passages shown/i);
  assert.match(w.candidateInstructions, /20-30 minutes/);
  // Inner packet passes the B13 verifier unchanged: exact blind schema,
  // frozen definitions, passage hashes, packet hash.
  const packet = hal.verifyPacket(w.packet);
  assert.equal(packet.cases.length, 12);
  assert.deepEqual(packet.definitions, hal.DEFINITIONS);
  assert.deepEqual(packet.labelVocabulary,
    ["supported", "contradicted", "uncertain"]);
  const refs = new Set();
  for (const c of packet.cases) {
    assert.deepEqual(Object.keys(c).sort(),
      ["caseRef", "claim", "evidence"]);
    assert.ok(!refs.has(c.caseRef), "duplicate ref " + c.caseRef);
    refs.add(c.caseRef);
    assert.equal(c.evidence.length, 2, c.caseRef + " evidence count");
    for (const e of c.evidence) {
      assert.deepEqual(Object.keys(e).sort(),
        ["locator", "passage", "passageHash", "retrievedAt", "source", "url"]);
      assert.match(e.url, /^https:\/\//);
      // Passages are honest paraphrases, never dressed as quotations.
      assert.match(e.locator, /paraphrase/i);
      assert.match(e.locator, /not a verbatim quotation/i);
      assert.equal(e.passageHash, ce.sha256Hex(e.passage));
    }
  }
  // Template generation covers exactly the 12 practice cases.
  const tpl = hal.labelTemplate(packet, "labeller");
  assert.equal(tpl.labels.length, 12);
  assert.deepEqual(tpl.labels.map((l) => l.caseRef).sort(),
    [...refs].sort());
  assert.equal(tpl.packetHash, packet.packetHash);
  // Tampering with a claim breaks the packet hash on verification.
  const tampered = JSON.parse(JSON.stringify(packet));
  tampered.cases[0].claim += " (edited)";
  assert.throws(() => hal.verifyPacket(tampered), /hash mismatch/);
});

test("candidate packet is blind: no answers, verdicts or key material", () => {
  const raw = practiceRaw();
  const keys = allKeys(practice());
  for (const banned of ["expectedLabel", "resolution", "systemVerdict",
    "answersHash", "passBar", "skill", "whyPassagesGiveThatLabel",
    "coordinator", "seed", "gold", "outcome", "grade", "arm"])
    assert.ok(!keys.includes(banned), "banned key in practice packet: " + banned);
  const s = sealed();
  // No sealed resolution/rationale text leaks into the candidate file.
  for (const a of s.answers) {
    assert.ok(!raw.includes(a.resolution), "resolution leaked: " + a.caseRef);
    assert.ok(!raw.includes(a.whyPassagesGiveThatLabel),
      "answer rationale leaked: " + a.caseRef);
  }
  assert.ok(!raw.includes(s.answersHash), "answersHash in candidate packet");
});

test("sealed answers are complete, balanced, hash-bound and burned", () => {
  const w = practice();
  const s = sealed();
  assert.match(s.status, /OWNER ONLY/);
  assert.match(s.status, /DO NOT SEND/);
  assert.equal(s.burnedForEvaluation, true);
  assert.equal(s.packetId, w.packet.packetId);
  assert.equal(s.packetHash, w.packet.packetHash);
  // answersHash recomputes over the unsigned record; editing the key
  // without recomputing is detectable.
  const unsigned = Object.assign({}, s);
  delete unsigned.answersHash;
  assert.equal(s.answersHash,
    ce.sha256Hex("b17-practice-answers:" + hal.canonical(unsigned)));
  const edited = JSON.parse(JSON.stringify(unsigned));
  edited.answers[0].expectedLabel =
    edited.answers[0].expectedLabel === "supported"
      ? "contradicted" : "supported";
  assert.notEqual(s.answersHash,
    ce.sha256Hex("b17-practice-answers:" + hal.canonical(edited)));
  // Exactly one answer per packet case, balanced 4/4/4 so a single-label
  // strategy scores 4/12 and fails the pre-registered bar.
  const refs = w.packet.cases.map((c) => c.caseRef).sort();
  assert.deepEqual(s.answers.map((a) => a.caseRef).sort(), refs);
  const counts = { supported: 0, contradicted: 0, uncertain: 0 };
  for (const a of s.answers) {
    assert.ok(a.expectedLabel in counts, a.caseRef);
    counts[a.expectedLabel]++;
    assert.ok(a.skill.length >= 8, a.caseRef + " skill");
    assert.ok(a.resolution.length >= 20, a.caseRef + " resolution");
    assert.ok(a.whyPassagesGiveThatLabel.length >= 20, a.caseRef + " why");
  }
  assert.deepEqual(counts, { supported: 4, contradicted: 4, uncertain: 4 });
  assert.deepEqual(
    { minCorrect: s.passBar.minCorrect, total: s.passBar.total,
      minPerLabelClass: s.passBar.minPerLabelClass },
    { minCorrect: 10, total: 12, minPerLabelClass: 3 });
  // Practice claims are disjoint from the real-record benchmark cases:
  // burned practice material must not contaminate evaluation sets.
  const bench = JSON.parse(read("tests/real-record-benchmark.cases.json"));
  const norm = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const benchClaims = new Set(bench.cases.map((c) => norm(c.claim)));
  for (const c of w.packet.cases)
    assert.ok(!benchClaims.has(norm(c.claim)),
      "practice claim reuses benchmark case: " + c.claim);
});

test("runbook is prep-only and claims no labellers, contact or spend", () => {
  const d = runbook();
  assert.match(d, /Milestone B17/);
  assert.match(d, /No labellers are secured/);
  assert.match(d, /nobody has been contacted/i);
  assert.match(d, /no spending is authorized/i);
  assert.match(d, /B6 remains BLOCKED \(owner\)/);
  assert.match(d, /rating remains 3\.8\/5/i);
  assert.match(d, /same-model reviewers/i);
  assert.doesNotMatch(d,
    /(?<!No )labellers are (?:secured|recruited|engaged|hired)/i);
  assert.doesNotMatch(d,
    /labellers (?:were|have been) (?:secured|recruited|engaged|hired)/i);
  assert.doesNotMatch(d, /invitations? (?:were|have been) sent/i);
  // Illegitimate shortcuts are named as voiding independence.
  for (const re of [/owner labelling/i, /paying per (?:label|agreement)/i,
    /undisclosed subcontractors/i, /lowering the screening bar/i])
    assert.match(d, re, String(re));
});

test("fallback routes are ranked with independence risks each", () => {
  const d = runbook();
  const r1 = d.search(/Route 1 — Owner network/);
  const r2 = d.search(/Route 2 — Academic \/ community/);
  const r3 = d.search(/Route 3 — Paid labelling/);
  assert.ok(r1 >= 0 && r2 > r1 && r3 > r2, "routes ranked 1<2<3 in order");
  assert.equal((d.match(/Independence risks:/g) || []).length, 3,
    "each route carries its independence risks");
  assert.match(d, /social-conflict/i);
  assert.match(d, /voluntary/i);
  assert.match(d, /owner spend decision/i);
  assert.match(d, /platform quality scores/i);
  assert.match(d, /never lower\s+the eligibility bar/i);
  // Payment-free vs paid is an owner decision, never outcome-contingent.
  assert.match(d, /Payment-free \(volunteer\)/);
  assert.match(d, /Flat honorarium/);
  assert.match(d, /not be contingent/i);
  assert.match(d, /no rate is recommended/i);
});

test("async runbook pins screening, practice gate, handoff and time", () => {
  const d = runbook();
  for (const re of [
    /conflict-of-interest screen/i, /prior exposure/i,
    /financial interest/i, /pseudonymous/i, /consent is agreed in writing/i,
    /never send the sealed answers/i, /10\/12/, /burned for evaluation/i,
    /2-4 minutes per case/, /20-30 min/, /n=20/, /n=30/, /n=60/,
    /estimates for planning/i, /not promises/i,
    /coordinator record never leaves/i, /leak-check/i,
    /never edit labels owner-side/i, /kappa pre-adjudication/i,
    /Wilson 95%/, /abstentions separate/i, /kappa below 0\.40/i,
    /must not use the A31 panel/i, /asynchronous/i,
  ]) assert.match(d, re, String(re));
  // Practice precedes audit export; adjudicator only after kappa anchor.
  const steps = [/Practice gate:/, /Freeze and export the audit packet/,
    /Anchor before sending/, /Collect independently:/, /Assess:/,
    /Anchor, then adjudicate:/, /Import and report honestly/];
  let last = -1;
  for (const re of steps) {
    const i = d.search(re);
    assert.ok(i > last, "runbook step out of order: " + re);
    last = i;
  }
});

test("hash anchoring order matches B14 and method stays owner's", () => {
  const d = runbook();
  assert.match(d, /A7[^.\n]*owner decision/i);
  assert.match(d, /hashes only/i);
  const steps = [
    /Anchor `packetHash` and `coordinatorHash` before the packet is sent/,
    /Anchor each labeller `submissionHash` on receipt, before assess/,
    /Anchor the assess record digest before the adjudicator is engaged/,
    /Anchor the adjudicator `submissionHash` on receipt, before import/,
    /Anchor the final import record digest after import/,
  ];
  let last = -1;
  for (const re of steps) {
    const i = d.search(re);
    assert.ok(i > last, "anchoring step out of order: " + re);
    last = i;
  }
});

test("protocol and register point at B17 without unblocking B6/A7", () => {
  const proto = read("docs/independent-labelling-protocol.md");
  assert.match(proto, /independent-labelling-async-runbook-b17\.md/);
  assert.match(proto, /No labellers secured yet/);
  const reg = read("docs/architecture/MILESTONE-REGISTER.md");
  const b17 = reg.split("\n").find((l) => l.startsWith("| B17 |"));
  assert.ok(b17, "B17 register row");
  assert.match(b17, /IMPLEMENTED — UNVERIFIED/);
  assert.match(b17, /no labellers secured/i);
  assert.match(b17, /no deploy/i);
  const b6 = reg.split("\n").find((l) => l.startsWith("| B6 |"));
  assert.match(b6, /BLOCKED \(owner\)/);
  const a7 = reg.split("\n").find((l) => l.startsWith("| A7 |"));
  assert.match(a7, /BLOCKED \(owner decision\)/);
});
