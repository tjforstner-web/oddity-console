"use strict";
/* B30: labeller onboarding dry run. Synthetic personas only, built
 * on the owner side from the burned B17 practice key; no cohort or
 * queue content, no real candidate, nobody contacted. Pins practice
 * scoring arithmetic (incl. per-class gate), the onboarding gate,
 * hand-derived kappa through B13 assess/import, refusal modes, CLI
 * behaviour, and that no output leaks the sealed key or claims
 * labellers/Gate B/rating progress. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const b30 = require("../tools/labeller-onboarding-dry-run.js");
const hal = require("../site/assets/human-audit-labelling.js");
const ce = require("../site/assets/competitive-engine.js");
const root = path.join(__dirname, "..");
const wrapper = () => JSON.parse(fs.readFileSync(path.join(root,
  "docs/independent-labelling-practice-packet.json"), "utf8"));
const sealed = () => JSON.parse(fs.readFileSync(path.join(root,
  "docs/independent-labelling-practice-answers.sealed.json"), "utf8"));
const doc = fs.readFileSync(path.join(root,
  "docs/labeller-onboarding-dry-run-b30.md"), "utf8");
const LABELS = ["supported", "contradicted", "uncertain"];
const next = l => LABELS[(LABELS.indexOf(l) + 1) % 3];

function persona(id, mutate, rationale) {
  const w = wrapper(), s = sealed();
  const labels = {};
  for (const a of s.answers) labels[a.caseRef] = a.expectedLabel;
  if (mutate) mutate(labels, s);
  return hal.sealSubmission({
    kind: hal.LABELS_KIND, version: hal.VERSION,
    packetId: w.packet.packetId, packetHash: w.packet.packetHash,
    role: "labeller", labellerId: id,
    submittedAt: "2026-12-27T18:00:00Z",
    attestations: { human: true, independent: true, blind: true },
    labels: w.packet.cases.map(c => ({
      caseRef: c.caseRef, label: labels[c.caseRef],
      rationale: rationale === undefined
        ? "Synthetic rationale citing the passages shown."
        : rationale,
    })),
  });
}
const score = (sub, check) => b30.scorePractice(
  wrapper(), sealed(), sub, { ownerRationaleCheck: check });

test("B30 simulate: all scenarios pass, labelled synthetic, Gate B unchanged", () => {
  const w = wrapper(), s = sealed();
  const before = JSON.stringify([w, s]);
  const r = b30.simulate(w, s);
  assert.strictEqual(JSON.stringify([w, s]), before, "inputs unmutated");
  assert.deepStrictEqual(b30.simulate(wrapper(), sealed()), r,
    "deterministic");
  assert.strictEqual(r.synthetic, true);
  assert.strictEqual(r.evidenceClass, "synthetic-mechanism-only");
  assert.strictEqual(r.labellersSecured, false);
  assert.match(r.notice, /SYNTHETIC/);
  assert.match(r.notice, /no labellers are secured/);
  assert.match(r.gateB, /BLOCKED \(owner\)/);
  assert.match(r.gateB, /51\/60/);
  assert.match(r.gateB, /resolved N=0/);
  assert.match(r.gateB, /3\.8\/5 frozen/);
  assert.strictEqual(r.summary.allPassed, true,
    JSON.stringify(r.scenarios.filter(x => !x.pass)));
  assert.strictEqual(r.summary.total, 20);
  assert.strictEqual(r.summary.passed, 20);
  /* Hand arithmetic: agreement 21/24 = 0.875; both marginals
   * 8/8/8 so pe = 1/3; kappa = (0.875-1/3)/(2/3) = 0.8125. */
  assert.strictEqual(r.audit.preAdjudication.n, 24);
  assert.strictEqual(r.audit.preAdjudication.rawAgreement, 0.875);
  assert.strictEqual(r.audit.preAdjudication.kappa, 0.8125);
  assert.strictEqual(r.audit.preAdjudication.disagreementCount, 3);
  assert.strictEqual(r.audit.preAdjudication.conditionalCap, false);
  assert.strictEqual(r.audit.importAudit.errors, 2);
  assert.strictEqual(r.audit.importAudit.decided, 24);
  assert.ok(Math.abs(r.audit.importAudit.errorRate - 2 / 24) < 1e-12);
  assert.ok(r.audit.importAudit.wilson95[0] < 2 / 24 &&
    r.audit.importAudit.wilson95[1] > 2 / 24);
  assert.strictEqual(r.stageOrder.ok, true);
  assert.strictEqual(r.stageOrder.stagesPresent.length, 11);
});

test("B30 practice scoring: pass bar, per-class gate, rationale gate", () => {
  const perfect = score(persona("synthetic-t-perfect"), "pass");
  assert.strictEqual(perfect.verdict, "PASS");
  assert.strictEqual(perfect.correct, 12);
  assert.strictEqual(perfect.eligibleForAuditPacket, true);
  for (const l of LABELS)
    assert.deepStrictEqual(perfect.perClass[l],
      { correct: 4, total: 4 });

  /* Counts alone never pass: owner rationale read still pending. */
  const pending = b30.scorePractice(wrapper(), sealed(),
    persona("synthetic-t-pending"), {});
  assert.strictEqual(pending.verdict,
    "PENDING_OWNER_RATIONALE_REVIEW");
  assert.strictEqual(pending.mechanicalPass, true);
  assert.strictEqual(pending.eligibleForAuditPacket, false);
  assert.strictEqual(score(persona("synthetic-t-ratfail"), "fail")
    .verdict, "FAIL");

  /* 10/12 with classes 3/3/4 passes; 10/12 with a 2/4 class fails:
   * the per-class gate bites independently of the total. */
  const nearMiss = score(persona("synthetic-t-near", (labels, s) => {
    for (const l of ["supported", "contradicted"]) {
      const a = s.answers.find(x => x.expectedLabel === l);
      labels[a.caseRef] = next(labels[a.caseRef]);
    }
  }), "pass");
  assert.strictEqual(nearMiss.correct, 10);
  assert.strictEqual(nearMiss.verdict, "PASS");
  const perClass = score(persona("synthetic-t-perclass", (labels, s) => {
    for (const a of s.answers
      .filter(x => x.expectedLabel === "uncertain").slice(0, 2))
      labels[a.caseRef] = next(labels[a.caseRef]);
  }), "pass");
  assert.strictEqual(perClass.correct, 10);
  assert.strictEqual(perClass.perClass.uncertain.correct, 2);
  assert.strictEqual(perClass.countsPass, false);
  assert.strictEqual(perClass.verdict, "FAIL");

  /* Single-label strategy scores exactly the class size, 4/12. */
  const single = score(persona("synthetic-t-single", labels => {
    for (const r of Object.keys(labels)) labels[r] = "supported";
  }), "pass");
  assert.strictEqual(single.correct, 4);
  assert.strictEqual(single.verdict, "FAIL");

  /* Perfect labels with empty rationales fail mechanically. */
  const noRat = score(persona("synthetic-t-norat", null, ""), "pass");
  assert.strictEqual(noRat.correct, 12);
  assert.strictEqual(noRat.rationalePresent, 0);
  assert.strictEqual(noRat.verdict, "FAIL");
});

test("B30 score output leaks no key material", () => {
  const s = sealed();
  const out = JSON.stringify(score(persona("synthetic-t-leak"), "pass"));
  for (const banned of ['"expectedLabel"', '"resolution"',
    '"whyPassagesGiveThatLabel"', '"answersHash"', '"skill"'])
    assert.ok(!out.includes(banned), "leaked field " + banned);
  for (const a of s.answers) {
    assert.ok(!out.includes(a.resolution));
    assert.ok(!out.includes(a.whyPassagesGiveThatLabel));
  }
  assert.ok(!out.includes(s.answersHash));
});

test("B30 onboarding gate admits only practice PASS", () => {
  assert.strictEqual(b30.onboardingGate(
    score(persona("synthetic-t-g1"), "pass")).eligible, true);
  assert.strictEqual(b30.onboardingGate(
    score(persona("synthetic-t-g2", labels => {
      for (const r of Object.keys(labels)) labels[r] = "uncertain";
    }), "pass")).eligible, false);
  assert.strictEqual(b30.onboardingGate(
    b30.scorePractice(wrapper(), sealed(),
      persona("synthetic-t-g3"), {})).eligible, false,
    "pending rationale review is not eligible");
  assert.strictEqual(b30.onboardingGate(null).eligible, false);
  assert.strictEqual(b30.onboardingGate({}).eligible, false);
  assert.match(b30.onboardingGate(null).reason, /practice gate/);
});

test("B30 refusals fail closed: tampering, weakened bar, wrong packet", () => {
  const tampered = JSON.parse(JSON.stringify(
    persona("synthetic-t-tamper")));
  tampered.labels[0].label = next(tampered.labels[0].label);
  assert.throws(() => score(tampered, "pass"), /hash mismatch/);

  const unsealed = JSON.parse(JSON.stringify(
    persona("synthetic-t-unsealed")));
  delete unsealed.submissionHash;
  assert.throws(() => score(unsealed, "pass"), /unsealed/);

  /* Weakened bar refused even with a recomputed answersHash. */
  const weak = sealed();
  weak.passBar.minCorrect = 6;
  weak.passBar.minPerLabelClass = 1;
  const unsigned = Object.assign({}, weak);
  delete unsigned.answersHash;
  weak.answersHash = ce.sha256Hex(
    "b17-practice-answers:" + hal.canonical(unsigned));
  assert.throws(() => b30.verifyPracticeBundle(wrapper(), weak),
    /pre-registered B17 floor/);

  const edited = sealed();
  edited.answers[0].expectedLabel = next(edited.answers[0].expectedLabel);
  assert.throws(() => b30.verifyPracticeBundle(wrapper(), edited),
    /answersHash mismatch/);

  const wrongPacket = JSON.parse(JSON.stringify(
    persona("synthetic-t-wrong")));
  delete wrongPacket.submissionHash;
  wrongPacket.packetId = "packet-other";
  const resealed = hal.sealSubmission(wrongPacket);
  assert.throws(() => score(resealed, "pass"), /different packet/);

  const noAttest = JSON.parse(JSON.stringify(
    persona("synthetic-t-attest")));
  noAttest.attestations.blind = false;
  delete noAttest.submissionHash;
  assert.throws(() => score(hal.sealSubmission(noAttest), "pass"),
    /attestation 'blind'/);
});

test("B30 stage order: kappa before adjudicator, anchoring before sealing", () => {
  assert.strictEqual(b30.validateStageOrder({
    practiceScored: "2026-12-27T18:00:00Z",
    kappaRecorded: "2026-12-27T19:35:00Z",
    adjudicatorEngaged: "2026-12-27T19:40:00Z",
  }).ok, true);
  assert.throws(() => b30.validateStageOrder({
    kappaRecorded: "2026-12-27T20:00:00Z",
    adjudicatorEngaged: "2026-12-27T19:00:00Z",
  }), /stage order violated/);
  assert.throws(() => b30.validateStageOrder({
    packetAnchored: "2026-12-27T19:00:00Z",
    labeller1Sealed: "2026-12-27T18:00:00Z",
  }), /stage order violated/);
  assert.throws(() => b30.validateStageOrder({ bogusStage: "x" }),
    /unknown stage/);
});

test("B30 CLI: simulate exits 0; score-practice aggregates only", () => {
  const cli = path.join(root, "tools/labeller-onboarding-dry-run.js");
  const sim = spawnSync(process.execPath, [cli, "simulate"],
    { encoding: "utf8" });
  assert.strictEqual(sim.status, 0, sim.stderr);
  const report = JSON.parse(sim.stdout);
  assert.strictEqual(report.summary.allPassed, true);
  assert.strictEqual(report.synthetic, true);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b30-"));
  try {
    const subFile = path.join(dir, "submission.json");
    fs.writeFileSync(subFile,
      JSON.stringify(persona("synthetic-t-cli")));
    const pending = spawnSync(process.execPath,
      [cli, "score-practice", subFile], { encoding: "utf8" });
    assert.strictEqual(pending.status, 1,
      "pending rationale review is not a pass exit");
    assert.strictEqual(JSON.parse(pending.stdout).verdict,
      "PENDING_OWNER_RATIONALE_REVIEW");
    const passed = spawnSync(process.execPath,
      [cli, "score-practice", subFile,
        "--rationale-check", "pass"], { encoding: "utf8" });
    assert.strictEqual(passed.status, 0, passed.stderr);
    assert.strictEqual(JSON.parse(passed.stdout).correct, 12);
    assert.ok(!passed.stdout.includes("expectedLabel"));
    const usage = spawnSync(process.execPath, [cli],
      { encoding: "utf8" });
    assert.strictEqual(usage.status, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("B30 doc states synthetic limits and owner blockers plainly", () => {
  assert.match(doc, /SYNTHETIC/);
  assert.match(doc, /labellers\s+\*\*unsecured \(owner-blocked\)\*\*/i);
  assert.match(doc, /51\/60/);
  assert.match(doc, /resolved\s+N=0/);
  assert.match(doc, /3\.8\/5/);
  assert.match(doc, /burned/i);
  assert.match(doc, /kappa = 0\.8125/);
  assert.match(doc, /never audit evidence/i);
  assert.match(doc, /nobody (was|has been) contacted/i);
  assert.doesNotMatch(doc, /Gate B (is )?(passed|ready)/i);
});
