/* HODE tests — node --test tests/*.test.js (2026-12-22).
   Decision trace integrity, cross-mission thresholds (no forced
   connections), competing hypotheses + falsification, abstention,
   self-refutation on new counter-evidence, status honesty, and the
   policy-only invariant (no score/publication effect). Synthetic
   fixtures only; mechanism, not demonstrated intelligence. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const hode = require("../site/assets/hode.js");

const failed = (id, over = {}) => ({ id, claim: "claim " + id, subject: "crypto",
  score: 85, outcome: false,
  checks: [{ key: "source:social", label: "social", points: -6 }], ...over });
const held = (id, over = {}) => failed(id, { outcome: true, ...over });

test("hode: sha256 known vectors", () => {
  assert.strictEqual(hode.sha256Hex("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.strictEqual(hode.sha256Hex(""),
    "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
});

test("hode: decision record binds evidence, counter-evidence, policy versions", () => {
  const evidence = [
    { label: "Primary doc", url: "https://a.example/x", passage: "it happened",
      stance: "supporting", capturedAt: "2026-12-22T00:00:00.000Z" },
    { label: "Counter doc", url: "https://b.example/y", passage: "it did not",
      stance: "contradicting", sourceRole: "counter-source" }];
  const rec = hode.decisionRecord({ recordId: "r1", claim: "It happened",
    score: 85, band: "Likely true", confidence: 40,
    confidenceModelVersion: "evidence-quality-v2",
    policyVersions: { grader: "grader-v1", aci: "aci-v1" },
    checks: [{ key: "source:primary", label: "Primary", points: 22 }],
    evidence, filedAt: "2026-12-22T01:00:00.000Z",
    lineage: { bundleRefSha256: "a".repeat(64), missionId: "m1", attested: false } });
  assert.strictEqual(rec.policyVersions.hode, "hode-v1");
  assert.strictEqual(rec.counterEvidenceStatus, "present");
  assert.strictEqual(rec.counterEvidence.length, 1);
  assert.ok(rec.evidence.every((e) => e.id && /^[0-9a-f]{64}$/.test(e.sha256)));
  assert.strictEqual(rec.evidence[0].capturedAt, "2026-12-22T00:00:00.000Z");
  assert.strictEqual(rec.lineage.missionId, "m1");
  assert.strictEqual(rec.scoreEffect, "none");
  assert.strictEqual(rec.publicationEffect, "none");
  assert.deepStrictEqual(hode.verifyDecisionRecord(rec, evidence),
    { ok: true, problems: [] });
  // Tampering with the conclusion or the evidence is detected.
  assert.strictEqual(hode.verifyDecisionRecord({ ...rec, score: 10 }).ok, false);
  const altered = [{ ...evidence[0], passage: "changed" }, evidence[1]];
  assert.strictEqual(hode.verifyDecisionRecord(rec, altered).ok, false);
});

test("hode: absent counter-evidence recorded as absence, never as checked", () => {
  const rec = hode.decisionRecord({ claim: "x", score: 50, evidence: [] });
  assert.strictEqual(rec.counterEvidenceStatus, "absent-unrecorded");
  assert.strictEqual(rec.evidenceStatus, "none-recorded");
  assert.strictEqual(rec.confidence, null);
});

test("hode: no forced connections below threshold; abstains when weak", () => {
  const thin = hode.discover([failed("a"), failed("b")]);
  assert.strictEqual(thin.crossMission.failurePatterns.length, 0);
  assert.strictEqual(thin.verdict, "abstain");
  assert.strictEqual(hode.discover([]).verdict, "abstain");
  assert.match(thin.crossMission.note, /no connection forced/);
});

test("hode: failure pattern + anticipatory hypothesis with falsification test", () => {
  const recs = [failed("a"), failed("b"), failed("c"), failed("d"),
    { id: "u1", claim: "pending claim", subject: "science", score: 85,
      outcome: null, resolutionDueAt: "2027-01-05T00:00:00.000Z",
      checks: [{ key: "source:social", label: "social", points: -6 }] }];
  const d = hode.discover(recs);
  assert.ok(d.crossMission.failurePatterns
    .some((p) => p.feature === "check:source:social" && p.failureRate === 1));
  const anti = d.hypotheses.find((h) => h.kind === "anticipatory");
  assert.ok(anti && anti.falsificationTest.checkBy === "2027-01-05T00:00:00.000Z");
  assert.ok(d.hypotheses.every((h) => h.falsificationTest.wouldRefuteIf));
  assert.ok(d.nextObservation);
  assert.strictEqual(d.demonstratedOnRealRecords, false);
});

test("hode: strongest hypothesis can be refuted by new counter-evidence", () => {
  const before = hode.discover([failed("a"), failed("b"), failed("c"), failed("d")]);
  const top = before.hypotheses[0];
  assert.strictEqual(top.status, "retained");
  const grown = [failed("a"), failed("b"), failed("c"), failed("d"),
    held("e"), held("f"), held("g"), held("h"), held("i")];
  const re = hode.evaluateHypotheses(before.hypotheses, grown);
  const topAfter = re.find((h) => h.id === top.id);
  assert.strictEqual(topAfter.status, "refuted");
  assert.strictEqual(topAfter.changed, true);
  assert.ok(topAfter.counter.length >= 5);
});

test("hode: contradiction yields competing abductive hypotheses, retained", () => {
  const recs = [
    { id: "x1", claim: "quantum widget launch confirmed by vendor",
      subject: "technology", score: 88, outcome: true, checks: [] },
    { id: "x2", claim: "quantum widget launch denied by vendor",
      subject: "technology", score: 30, outcome: false, checks: [] }];
  const d = hode.discover(recs);
  assert.strictEqual(d.crossMission.contradictions.length, 1);
  const abd = d.hypotheses.filter((h) => h.kind === "abductive");
  assert.strictEqual(abd.length, 3);
  assert.ok(abd.every((h) => h.competingIds.length === 2));
  assert.strictEqual(d.verdict, "abstain"); // rivals tied: no forced winner
});

test("hode: status report keeps unknown unknown and failures visible", () => {
  const r = hode.statusReport({ subsystems: [
    { name: "ACI", state: "ok", lastRunAt: "2026-12-22T00:00:00.000Z" },
    { name: "Vault", state: "failed", detail: "storage unreadable" },
    { name: "Mystery" }],
    recovery: { exportAvailable: true, restoreAvailable: true } });
  assert.strictEqual(r.subsystems[2].state, "unknown");
  assert.deepStrictEqual(r.failures, ["Vault: storage unreadable"]);
  assert.strictEqual(r.lastAutonomousRunAt, "2026-12-22T00:00:00.000Z");
  assert.match(r.publicationGate, /human-only/);
});

test("hode: deterministic; production pages load the module", () => {
  const recs = [failed("a"), failed("b"), failed("c")];
  assert.deepStrictEqual(hode.discover(recs), hode.discover(recs));
  const root = path.join(__dirname, "..");
  const home = fs.readFileSync(path.join(root, "site/index.html"), "utf8");
  assert.doesNotMatch(home, /<script[^>]+hode\\.js/,
    "HODE is not loaded on the homepage critical path");
  const intelligence = fs.readFileSync(
    path.join(root, "site/intelligence/index.html"), "utf8");
  assert.doesNotMatch(intelligence, /<script[^>]+hode\\.js/,
    "HODE is not eager-loaded on the Intelligence page");
  const loader = fs.readFileSync(
    path.join(root, "site/assets/intelligence-progressive.js"), "utf8");
  assert.match(loader, /"hode\.js"/,
    "HODE loads only after a user opens the relevant Advanced/Experimental surface");
  const consoleJs = fs.readFileSync(path.join(root, "site/assets/console.js"), "utf8");
  assert.match(consoleJs, /decisionRecord/);
});
