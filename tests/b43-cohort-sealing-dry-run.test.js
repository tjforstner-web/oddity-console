"use strict";
/* B43 synthetic fixtures only: every case/label/persona is
 * generated in-code by the tool. No real cohort or queue claim
 * content is read here (counts only: 51/60 included, 3 excluded). */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const b43 = require("../tools/cohort-sealing-dry-run.js");
const b29 = require("../tools/cohort-sealing-readiness.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/cohort-sealing-dry-run-b43.md"), "utf8");
const toolSrc = fs.readFileSync(path.join(__dirname, "..",
  "tools/cohort-sealing-dry-run.js"), "utf8");

test("B43 bars are the frozen B29 bars, never weakened", () => {
  assert.strictEqual(b43.BARS.target, 60);
  assert.strictEqual(b43.BARS.maxN, 84);
  assert.strictEqual(b43.BARS.labelClassFloor, 8);
  assert.strictEqual(b43.BARS.subjectShareCap, 0.6);
  assert.strictEqual(b43.BARS.target, b29.TARGET);
  assert.strictEqual(b43.BARS.maxN, b29.MAX_N);
  for (const bad of [{ target: 50 }, { maxN: 200 },
      { labelClassFloor: 4 }, { subjectShareCap: 0.9 },
      { kappaFloor: 0 }])
    assert.throws(() => b43.createPipeline(bad), /frozen/);
});

test("B43 content-bearing or unknown config is refused whole", () => {
  for (const bad of [{ claim: "x" }, { labels: [] },
      { armOutputs: [] }, { queue: [] }, { nonsense: 1 }])
    assert.throws(() => b43.simulate(bad), /refused/);
});

test("B43 main walk: 51->60 stops, kappa 0.85 hand-verified", () => {
  const out = b43.simulate();
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.evidenceClass, "synthetic-plumbing-only");
  assert.strictEqual(out.labellersSecured, false);
  assert.match(out.notice, /SYNTHETIC/);
  assert.match(out.notice, /plumbing proof only/);
  assert.match(out.gateB, /FAIL\/BLOCKED/);
  assert.match(out.rating, /3\.8\/5 frozen/);
  const m = out.mainWalk;
  assert.strictEqual(m.included, 60);
  assert.strictEqual(m.extensionCheck.triggered, false);
  assert.strictEqual(m.extensionCheck.smallestLabelClassCount, 20);
  /* Hand arithmetic: labeller 2 flips 6 of 60 (2 per class,
   * marginals stay 20/20/20): agreement 54/60 = 0.9,
   * pe = 3*(1/3)^2 = 1/3, kappa = (0.9-1/3)/(2/3) = 0.85. */
  assert.strictEqual(m.rawAgreement, 0.9);
  assert.strictEqual(m.disagreementCount, 6);
  assert.strictEqual(m.kappa, 0.85);
  assert.strictEqual(m.adjudicationResolved, 6);
  assert.strictEqual(m.armOutputs.included, 60);
  assert.strictEqual(m.armOutputs.b29State, "SEALED_READY_FOR_ARMS");
  for (const h of [m.caseListFreezeHash, m.packetHash,
      m.labelsSealedHash, m.extensionCheck.checkHash])
    assert.match(h, /^[0-9a-f]{64}$/);
  assert.strictEqual(out.summary.allPassed, true,
    JSON.stringify(out.scenarios.filter(s => !s.pass)));
  assert.ok(out.summary.total >= 25);
  /* Deterministic: same run, byte-identical report. */
  assert.deepStrictEqual(b43.simulate(), out);
});

test("B43 report carries counts/hashes only, no claim text", () => {
  const text = JSON.stringify(b43.simulate());
  assert.ok(!/dry-run claim/.test(text), "no synthetic claim text");
  assert.ok(!/Synthetic passage/.test(text), "no passage text");
  assert.ok(!/example\.invalid/.test(text), "no fixture urls");
  assert.ok(!/BARROW/.test(text));
});

test("B43 intake stops at 60; 61st refused, batch atomic", () => {
  const p = b43.createPipeline();
  p.intake(b43.syntheticCases(60));
  assert.strictEqual(p.state.stage, "STOPPED_AT_60");
  assert.throws(() => p.intake(b43.syntheticCases(61).slice(60)),
    /stop/);
  assert.strictEqual(p.state.cases.length, 60, "nothing added");
  const q = b43.createPipeline();
  assert.throws(() => q.intake(b43.syntheticCases(61)), /stop/);
  assert.strictEqual(q.state.cases.length, 0, "batch refused whole");
  assert.throws(() => q.intake([{ id: "real-1", synthetic: false,
    subject: "s", syntheticLabel: "supported" }]), /synthetic/);
  const c = b43.syntheticCases(1)[0];
  c.claim = "smuggled";
  assert.throws(() => q.intake([c]), /content-bearing/);
});

test("B43 extension: strict trigger, owner auth bound to hash", () => {
  const trig = i => i < 30 ? "supported"
    : i < 53 ? "contradicted" : "uncertain"; /* 30/23/7 */
  const p = b43.createPipeline();
  p.intake(b43.syntheticCases(60, trig));
  const check = p.runExtensionCheck();
  assert.strictEqual(check.triggered, true);
  assert.strictEqual(check.smallestLabelClassCount, 7);
  assert.throws(() => p.freezeCaseList(), /owner/);
  assert.throws(() => p.authorizeExtension(null), /authorizes nothing/);
  assert.throws(() => p.authorizeExtension({
    authorizedBy: b43.ROLES.ownerAuthorizer,
    authorizedAt: "2027-01-10T13:00:00Z",
    extensionCheckHash: "0".repeat(64), maxIncluded: 72 }),
    /extension refused/);
  assert.throws(() => p.authorizeExtension({
    authorizedBy: b43.ROLES.ownerAuthorizer,
    authorizedAt: "2027-01-10T13:00:00Z",
    extensionCheckHash: check.checkHash, maxIncluded: 85 }),
    /extension refused/);
  p.authorizeExtension({
    authorizedBy: b43.ROLES.ownerAuthorizer,
    authorizedAt: "2027-01-10T13:00:00Z",
    extensionCheckHash: check.checkHash, maxIncluded: 72 });
  p.intake(b43.syntheticCases(72, trig).slice(60));
  assert.strictEqual(p.state.cases.length, 72);
  assert.throws(() => p.intake(b43.syntheticCases(73).slice(72)),
    /stop/);
  /* Boundaries are strict: class exactly 8 / subject exactly
   * 60% do NOT trigger; 37/60 subject share does. */
  const at8 = b43.createPipeline();
  at8.intake(b43.syntheticCases(60, i => i < 26 ? "supported"
    : i < 52 ? "contradicted" : "uncertain"));
  assert.strictEqual(at8.runExtensionCheck().triggered, false);
  const at60 = b43.createPipeline();
  at60.intake(b43.syntheticCases(60, null,
    i => i < 36 ? "synthetic-subject-a"
      : i < 48 ? "synthetic-subject-b" : "synthetic-subject-c"));
  assert.strictEqual(at60.runExtensionCheck().triggered, false);
  const at37 = b43.createPipeline();
  at37.intake(b43.syntheticCases(60, null,
    i => i < 37 ? "synthetic-subject-a"
      : i < 49 ? "synthetic-subject-b" : "synthetic-subject-c"));
  const c37 = at37.runExtensionCheck();
  assert.strictEqual(c37.triggered, true);
  assert.strictEqual(c37.subjectTrigger, true);
});

test("B43 arm gate: refused before adjudication sealing", () => {
  const p = b43.createPipeline();
  p.intake(b43.syntheticCases(60));
  assert.throws(() => p.requestArmOutputs(), /arm outputs refused/);
  p.runExtensionCheck();
  p.freezeCaseList();
  assert.throws(() => p.requestArmOutputs(), /arm outputs refused/);
  p.submitLabels("labeller1", b43.ROLES.labeller1,
    c => c.syntheticLabel, "2027-01-11T12:00:00Z");
  p.submitLabels("labeller2", b43.ROLES.labeller2,
    c => c.syntheticLabel, "2027-01-11T13:00:00Z");
  p.sealLabels();
  assert.throws(() => p.requestArmOutputs(), /arm outputs refused/,
    "label sealing alone does not release arms");
  const kappa = p.recordKappa();
  assert.strictEqual(kappa.kappa, 1);
  assert.throws(() => p.requestArmOutputs(), /arm outputs refused/);
  p.adjudicate(b43.ROLES.adjudicator, c => c.syntheticLabel,
    "2027-01-11T14:00:00Z");
  const arms = p.requestArmOutputs();
  assert.strictEqual(arms.synthetic, true);
  assert.strictEqual(arms.included, 60);
});

test("B43 role separation and tamper fail closed", () => {
  const p = b43.createPipeline();
  p.intake(b43.syntheticCases(60));
  p.runExtensionCheck();
  p.freezeCaseList();
  /* Blind packet: no verdicts reach labellers. */
  for (const c of p.state.packet.cases)
    assert.ok(!("systemVerdict" in c));
  p.submitLabels("labeller1", "synthetic-same-person",
    c => c.syntheticLabel, "2027-01-11T12:00:00Z");
  assert.throws(() => p.submitLabels("labeller2",
    "synthetic-same-person", c => c.syntheticLabel,
    "2027-01-11T13:00:00Z"), /both labellers/);
  assert.throws(() => p.submitLabels("labeller2",
    b43.ROLES.adjudicator, c => c.syntheticLabel,
    "2027-01-11T13:00:00Z"), /separated role/);
  p.submitLabels("labeller2", b43.ROLES.labeller2,
    c => c.syntheticLabel, "2027-01-11T13:00:00Z");
  assert.throws(() => p.recordKappa(), /out of order/);
  p.sealLabels();
  const tampered = JSON.parse(JSON.stringify(
    p.state.submissions.labeller1));
  tampered.labels[0].label =
    tampered.labels[0].label === "uncertain" ? "supported" : "uncertain";
  p.state.submissions.labeller1 = tampered;
  assert.throws(() => p.recordKappa(), /hash|mismatch|edited/i);
});

test("B43 CLI simulate exits 0 and labels output synthetic", () => {
  const r = spawnSync(process.execPath,
    [path.join(__dirname, "..", "tools",
      "cohort-sealing-dry-run.js"), "simulate"],
    { encoding: "utf8" });
  assert.strictEqual(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.summary.allPassed, true);
  const bad = spawnSync(process.execPath,
    [path.join(__dirname, "..", "tools",
      "cohort-sealing-dry-run.js"), "assess", "x.json"],
    { encoding: "utf8" });
  assert.strictEqual(bad.status, 2, "no file-input mode exists");
});

test("B43 doc states limits; tool reads no cohort/queue files", () => {
  assert.match(doc, /synthetic plumbing proof only/i);
  assert.match(doc, /no human\s+skill/i);
  assert.match(doc, /B6\/B3 remain blocked/);
  assert.match(doc, /3\.8\/5/);
  assert.match(doc, /kappa = 0\.85|kappa 0\.85/);
  assert.ok(!/readFileSync/.test(toolSrc),
    "tool reads no files at all: synthetic generation only");
  assert.ok(!/BARROW/.test(toolSrc + doc));
});
