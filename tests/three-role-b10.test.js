"use strict";
const test = require("node:test");
const assert = require("node:assert");
const tr = require("../site/assets/three-role.js");
const ce = require("../site/assets/competitive-engine.js");

function ev(passage, stance, root) {
  return { passage, source: root, url: "https://" + root + "/a",
    retrievedAt: "2026-12-27T00:00:00Z", locator: "p1", stance, root,
    passageHash: ce.sha256Hex(passage) };
}
function artifact() {
  return { claim: "The reservoir level rose in December 2026",
    counterSearch: "searched for falling-level reports",
    evidence: [ev("Gauge records show the reservoir level rose in December.", "supporting", "gauge.example"),
               ev("A regional report says levels fell at one inlet.", "contradicting", "news.example")] };
}
const actors = (fam) => ({
  discoverer: { id: "d1", modelFamily: fam || "fam-a" },
  investigator: { id: "i1", modelFamily: fam || "fam-b" },
  verifier: { id: "v1", modelFamily: fam || "fam-c" } });
const out = (v) => ({ verdict: v || "supported", confidence: 0.7, rationale: "r" });

test("blind packet strips conclusions and identities", () => {
  const p = tr.createPipeline(actors());
  const packet = p.discover(artifact(), out());
  const s = JSON.stringify(packet);
  assert.ok(!s.includes("supported") || s.includes('"stance"'));
  assert.ok(!s.includes("d1") && !s.includes("confidence") && !s.includes("verdict"));
});

test("stages seal in order, once, reveal only after all three", () => {
  const p = tr.createPipeline(actors());
  assert.throws(() => p.investigate(out()), /before discoverer/);
  p.discover(artifact(), out());
  assert.throws(() => p.verify(out()), /before investigator/);
  assert.throws(() => p.reveal(), /cannot reveal/);
  p.investigate(out());
  assert.throws(() => p.investigate(out()), /already sealed/);
  p.verify(out());
  const r = p.reveal();
  assert.equal(r.verdict, "supported"); assert.equal(r.independent, true);
  assert.equal(r.abstain, false);
});

test("same actor cannot fill two roles", () => {
  const a = actors(); a.verifier.id = "d1";
  assert.throws(() => tr.createPipeline(a), /role separation/);
});

test("same-model agreement is conditional, never independent", () => {
  const p = tr.createPipeline(actors("same-family"));
  p.discover(artifact(), out()); p.investigate(out()); p.verify(out());
  const r = p.reveal();
  assert.equal(r.independent, false); assert.equal(r.conditional, true);
  assert.match(r.disclosure, /not independent corroboration/);
  assert.ok(r.reasons.includes("same-model-roles-not-independent"));
});

test("disagreement forces abstain", () => {
  const p = tr.createPipeline(actors());
  p.discover(artifact(), out()); p.investigate(out("contradicted")); p.verify(out());
  const r = p.reveal();
  assert.equal(r.verdict, "abstain"); assert.ok(r.reasons.includes("role-disagreement"));
});

test("deterministic check failure forces abstain (bad hash, single root)", () => {
  const bad = artifact(); bad.evidence[0].passageHash = "0".repeat(64);
  const p = tr.createPipeline(actors());
  p.discover(bad, out()); p.investigate(out()); p.verify(out());
  assert.equal(p.reveal().verdict, "abstain");
  const single = artifact(); single.evidence = [single.evidence[0]];
  const q = tr.createPipeline(actors());
  q.discover(single, out()); q.investigate(out()); q.verify(out());
  const r = q.reveal();
  assert.equal(r.verdict, "abstain");
  assert.ok(r.reasons.includes("single-independent-root"));
});

test("kappa: perfect, chance, single-category undefined", () => {
  assert.equal(tr.kappa([["a","a"],["b","b"],["a","a"],["b","b"]]).kappa, 1);
  assert.equal(tr.kappa([["a","a"],["a","a"]]).kappa, null);
  const k = tr.kappa([["a","a"],["a","b"],["b","a"],["b","b"]]);
  assert.equal(k.raw, 0.5); assert.ok(Math.abs(k.kappa) < 1e-9);
});

test("decorrelation: identical errors phi=1, effective votes ~1", () => {
  const cases = [];
  for (let i = 0; i < 10; i++) {
    const gold = i < 5 ? "supported" : "contradicted";
    const v = i < 8 ? gold : "uncertain"; // all roles err together on 2
    cases.push({ gold, verdicts: { discoverer: v, investigator: v, verifier: v } });
  }
  const d = tr.decorrelation(cases);
  assert.ok(Math.abs(d.meanErrorPhi - 1) < 1e-9);
  assert.ok(Math.abs(d.effectiveIndependentVotes - 1) < 1e-9);
});

test("decorrelation: independent errors give more effective votes", () => {
  const cases = [];
  for (let i = 0; i < 12; i++) {
    const gold = "supported";
    const err = (r) => (i % 3 === r ? "contradicted" : gold);
    cases.push({ gold, verdicts: { discoverer: err(0), investigator: err(1), verifier: err(2) } });
  }
  const d = tr.decorrelation(cases);
  assert.ok(d.meanErrorPhi < 0);
  assert.equal(d.effectiveIndependentVotes, 3);
});

test("human audit: deterministic sample, error rate + Wilson, unknown when unlabelled", () => {
  const items = Array.from({ length: 100 }, (_, i) => ({ id: "case-" + i }));
  const s1 = tr.auditSample(items, 0.2, "seed1").map(x => x.id);
  const s2 = tr.auditSample(items, 0.2, "seed1").map(x => x.id);
  assert.deepEqual(s1, s2); assert.ok(s1.length > 5 && s1.length < 40);
  assert.equal(tr.auditErrorRate([]).errorRate, null);
  const rows = [
    { systemVerdict: "supported", humanVerdict: "supported" },
    { systemVerdict: "supported", humanVerdict: "contradicted" },
    { systemVerdict: "abstain", humanVerdict: "supported" },
    { systemVerdict: "contradicted", humanVerdict: "contradicted" }];
  const a = tr.auditErrorRate(rows);
  assert.equal(a.decided, 3); assert.equal(a.errors, 1); assert.equal(a.abstains, 1);
  assert.ok(Math.abs(a.errorRate - 1/3) < 1e-9);
  assert.ok(a.wilson95[0] < a.errorRate && a.wilson95[1] > a.errorRate);
});
