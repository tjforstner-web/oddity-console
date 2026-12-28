"use strict";
/* B54 synthetic fixtures only: the sealed packet, personas and
 * numbers are generated in-code by the tool. No real cohort, queue
 * or claim content is read here (counts only: cohort 51/60,
 * resolved N=0, labellers unsecured, Gate B FAIL/BLOCKED). */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const b54 = require("../tools/decorrelation-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/decorrelation-dry-run-b54.md"), "utf8");
const toolSrc = fs.readFileSync(path.join(__dirname, "..",
  "tools/decorrelation-dry-run.js"), "utf8");

const close = (a, b) => Math.abs(a - b) < 1e-9;
function mutated(fn, declared) {
  const s = b54.syntheticSections();
  for (const k of Object.keys(s.claimed)) s.claimed[k] = null;
  fn(s);
  return b54.sealPacket(s, declared);
}
function mirrorPacket(auditedCount) {
  const s = b54.syntheticSections();
  for (const k of Object.keys(s.claimed)) s.claimed[k] = null;
  s.cases = [];
  for (let i = 0; i < 50; i++) {
    const code = i % 2;
    s.cases.push({
      caseId: "synthetic-mirror-" + String(i + 1).padStart(2, "0"),
      discover: code, investigate: code,
      verify: i === 0 ? 1 - code : code,
      sealSeq: { discover: 3 * i + 1, investigate: 3 * i + 2,
        verify: 3 * i + 3 },
      humanLabel: i < auditedCount ? code : null,
    });
  }
  return b54.sealPacket(s);
}

test("B54 main walk: hand-verified synthetic arithmetic matches", () => {
  const out = b54.measureDecorrelation(b54.syntheticPacket());
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.evidenceClass, "synthetic-plumbing-only");
  assert.match(out.notice, /SYNTHETIC/);
  assert.deepStrictEqual(out.stepsCompleted, [
    "verify-seals", "check-actor-separation",
    "compute-agreement-kappa", "compute-error-phi",
    "compute-human-audit", "verdict"]);
  assert.deepStrictEqual(out.counts, { totalCases: 20,
    verifierAbstentions: 2, auditedCases: 10 });
  /* Fixture by hand: decided type counts (D,I,V) 111x6 110 101
   * 100 011 010 001 000x6, plus 11/abstain and 00/abstain.
   * D-I: agree 16/20 = 0.8 (both abstain cases agree D=I),
   * marginals 10/10 each, pe = 0.5, kappa = 0.6.
   * D-V and I-V: abstains excluded, agree 14/18 = 7/9,
   * marginals 9/9 each, pe = 0.5, kappa = 5/9.
   * Mean raw = (4/5 + 7/9 + 7/9)/3 = 106/135.
   * Mean kappa = (3/5 + 5/9 + 5/9)/3 = 77/135.
   * Unanimous decided: (111x6 + 000x6)/18 = 12/18 = 2/3. */
  const [di, dv, iv] = out.pairwise;
  assert.deepStrictEqual(di.pair, ["discoverer", "investigator"]);
  assert.strictEqual(di.n, 20);
  assert.strictEqual(di.agreements, 16);
  assert.ok(close(di.rawAgreement, 0.8));
  assert.ok(close(di.pe, 0.5));
  assert.ok(close(di.kappa, 0.6));
  for (const p of [dv, iv]) {
    assert.strictEqual(p.n, 18); /* abstains out of denominator */
    assert.strictEqual(p.agreements, 14);
    assert.ok(close(p.rawAgreement, 7 / 9));
    assert.ok(close(p.pe, 0.5));
    assert.ok(close(p.kappa, 5 / 9));
  }
  assert.ok(close(out.meanRawAgreement, 106 / 135));
  assert.ok(close(out.meanKappa, 77 / 135));
  assert.strictEqual(out.definedKappaPairs, 3);
  assert.strictEqual(out.unanimousAgreement.n, 18);
  assert.strictEqual(out.unanimousAgreement.unanimous, 12);
  assert.ok(close(out.unanimousAgreement.rate, 2 / 3));
  /* Error phi by hand: audited error patterns are all-three x1,
   * each single-role-only x1, none x6, so every pair has
   * both=1, onlyA=1, onlyB=1, neither=7 and
   * phi = (1*7 - 1*1)/sqrt(2*8*2*8) = 6/16 = 0.375.
   * Effective votes = 3/(1 + 2*0.375) = 3/1.75 = 12/7. */
  assert.strictEqual(out.errorPhi.auditedN, 10);
  for (const p of out.errorPhi.pairs) {
    assert.strictEqual(p.n, 10);
    assert.strictEqual(p.bothError, 1);
    assert.strictEqual(p.onlyFirstError, 1);
    assert.strictEqual(p.onlySecondError, 1);
    assert.strictEqual(p.neitherError, 7);
    assert.ok(close(p.phi, 0.375));
  }
  assert.ok(close(out.errorPhi.meanErrorPhi, 0.375));
  assert.ok(close(out.errorPhi.effectiveIndependentVotes, 12 / 7));
  /* Human audit by hand: verifier errs on the all-three and
   * verifier-only audited cases: 2/10 = 0.2, coverage 10/20.
   * Wilson 95 (z=1.96): den 1.38416, centre 0.39208/1.38416,
   * half 1.96*sqrt(0.025604)/1.38416
   *   -> [0.056680947980693314, 0.5098431532792765]. */
  const a = out.humanAudit;
  assert.strictEqual(a.auditedN, 10);
  assert.strictEqual(a.decidedN, 10);
  assert.strictEqual(a.abstentions, 0);
  assert.strictEqual(a.errors, 2);
  assert.ok(close(a.errorRate, 0.2));
  assert.ok(close(a.coverage, 0.5));
  assert.ok(close(a.wilson95[0], 0.056680947980693314));
  assert.ok(close(a.wilson95[1], 0.5098431532792765));
  assert.strictEqual(out.mirrorRisk, false);
  assert.deepStrictEqual(out.sharedModelFamilies, []);
  assert.deepStrictEqual(out.discrepancies, []);
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
});

test("B54 honesty pins: synthetic can never verify or establish independence", () => {
  const out = b54.measureDecorrelation(b54.syntheticPacket());
  assert.strictEqual(out.verified, false);
  assert.strictEqual(out.independent, false);
  assert.strictEqual(out.independenceEstablished, false);
  assert.strictEqual(out.ratingChange, false);
  assert.deepStrictEqual(out.realState, { cohort: "51/60",
    resolvedN: 0, labellersSecured: false, gateB: "FAIL/BLOCKED",
    rating: "3.8/5 frozen" });
  assert.deepStrictEqual(b54.VERDICTS, ["SYNTHETIC-ONLY",
    "CONDITIONAL-SYNTHETIC-ONLY", "FAIL-DISCREPANCY"]);
  for (const claimed of ["VERIFIED", "INDEPENDENT", "PASS",
      "GATE-B-PASS"])
    assert.throws(() => b54.measureDecorrelation(
      b54.sealPacket(b54.syntheticSections(), null, claimed)),
      /claimedVerdict refused/);
  const p = b54.syntheticPacket(); p.synthetic = false;
  assert.throws(() => b54.measureDecorrelation(p), /non-synthetic/);
});

test("B54 same actor in two roles refused; auditor collision refused", () => {
  assert.throws(() => b54.measureDecorrelation(mutated(s => {
    s.actors.verifier.actorId = s.actors.discoverer.actorId;
  })), /same actor in two roles refused/);
  assert.throws(() => b54.measureDecorrelation(mutated(s => {
    s.actors.investigator.actorId = s.actors.discoverer.actorId;
  })), /same actor in two roles refused/);
  assert.throws(() => b54.measureDecorrelation(mutated(s => {
    s.actors.humanAuditor.actorId = s.actors.verifier.actorId;
  })), /human auditor is also/);
});

test("B54 same model family caps verdict conditional, independent false", () => {
  const out = b54.measureDecorrelation(mutated(s => {
    s.actors.verifier.modelFamily = s.actors.investigator.modelFamily;
  }));
  assert.strictEqual(out.verdict, "CONDITIONAL-SYNTHETIC-ONLY");
  assert.strictEqual(out.independent, false);
  assert.strictEqual(out.independenceEstablished, false);
  assert.strictEqual(out.verified, false);
  assert.strictEqual(out.sharedModelFamilies.length, 1);
  assert.deepStrictEqual(out.sharedModelFamilies[0].pair,
    ["investigator", "verifier"]);
  assert.match(out.caps.join(" "), /same-model-family/);
  /* Arithmetic is still reported, not hidden by the cap. */
  assert.ok(close(out.meanKappa, 77 / 135));
});

test("B54 verifier abstain allowed, separate from agreement and error", () => {
  /* Audit one abstain case too: audited 11, decided still 10,
   * abstentions 1, error rate still 2/10, coverage 11/20. */
  const out = b54.measureDecorrelation(mutated(s => {
    const abstain = s.cases.find(c => c.verify === "abstain");
    abstain.humanLabel = 1;
  }));
  assert.strictEqual(out.counts.verifierAbstentions, 2);
  assert.strictEqual(out.humanAudit.auditedN, 11);
  assert.strictEqual(out.humanAudit.decidedN, 10);
  assert.strictEqual(out.humanAudit.abstentions, 1);
  assert.ok(close(out.humanAudit.errorRate, 0.2));
  assert.ok(close(out.humanAudit.coverage, 11 / 20));
  /* Phi pairs involving the verifier still use n=10 decided. */
  assert.strictEqual(out.errorPhi.pairs[1].n, 10);
  assert.strictEqual(out.errorPhi.pairs[2].n, 10);
  assert.strictEqual(out.errorPhi.pairs[0].n, 11);
  /* Discoverer/investigator abstention is refused. */
  assert.throws(() => b54.measureDecorrelation(mutated(s => {
    s.cases[0].discover = "abstain";
  })), /only the verifier may abstain/);
  assert.throws(() => b54.measureDecorrelation(mutated(s => {
    s.cases[0].investigate = "abstain";
  })), /only the verifier may abstain/);
});

test("B54 mirror risk: agreement >= 0.98 with low audit coverage flagged", () => {
  /* 50 cases, D=I always, V differs once: D-I agreement 1.0,
   * D-V/I-V 49/50 = 0.98. Audited 5/50 = 0.10 coverage < 0.20. */
  const low = b54.measureDecorrelation(mirrorPacket(5));
  assert.ok(close(low.pairwise[0].rawAgreement, 1));
  assert.ok(close(low.pairwise[1].rawAgreement, 0.98));
  assert.ok(close(low.humanAudit.coverage, 0.1));
  assert.strictEqual(low.mirrorRisk, true);
  assert.strictEqual(low.verdict, "CONDITIONAL-SYNTHETIC-ONLY");
  assert.match(low.caps.join(" "), /mirror-risk/);
  assert.strictEqual(low.independent, false);
  /* Same agreement, coverage 25/50 = 0.5: no flag. */
  const audited = b54.measureDecorrelation(mirrorPacket(25));
  assert.strictEqual(audited.mirrorRisk, false);
  assert.strictEqual(audited.verdict, "SYNTHETIC-ONLY");
  /* Audited roles never err here, so phi is undefined (null),
   * never silently 0, and effective votes stay null. */
  assert.strictEqual(audited.errorPhi.meanErrorPhi, null);
  assert.strictEqual(audited.errorPhi.effectiveIndependentVotes,
    null);
  assert.strictEqual(audited.errorPhi.definedPairs, 0);
});

test("B54 selective exclusion refused even when resealed", () => {
  assert.throws(() => b54.measureDecorrelation(mutated(s => {
    s.cases = s.cases.slice(0, 19);
  }, { totalCases: 20, auditedCases: 10, verifierAbstentions: 2 })),
    /selective exclusion refused/);
  assert.throws(() => b54.measureDecorrelation(mutated(s => {
    s.cases[0].humanLabel = null;
  }, { totalCases: 20, auditedCases: 10, verifierAbstentions: 2 })),
    /selective exclusion refused/);
  assert.throws(() => b54.measureDecorrelation(mutated(s => {
    s.cases[1].caseId = s.cases[0].caseId;
  })), /duplicate caseId refused/);
  /* Hiding an abstention in the declared counts is refused. */
  assert.throws(() => b54.measureDecorrelation(mutated(() => {},
    { totalCases: 20, auditedCases: 10, verifierAbstentions: 0 })),
    /abstentions are counted/);
});

test("B54 content-bearing input refused and never echoed", () => {
  const secret = "synthetic placeholder claim text xyzzy";
  let message = "";
  try {
    b54.measureDecorrelation(mutated(s => {
      s.cases[0].claim = secret;
    }));
  } catch (e) { message = e.message; }
  assert.match(message, /field refused/);
  assert.ok(!message.includes(secret));
  assert.throws(() => b54.measureDecorrelation(mutated(s => {
    s.actors.verifier.name = "someone";
  })), /field refused/);
  assert.throws(() => b54.measureDecorrelation(mutated(s => {
    s.cases[0].caseId = "free text id";
  })), /slug/);
  assert.throws(() => b54.measureDecorrelation(mutated(s => {
    s.cases[0].verify = "supported";
  })), /numeric code/);
});

test("B54 out-of-order sealing and steps refused; tamper refused", () => {
  assert.throws(() => b54.measureDecorrelation(mutated(s => {
    const t = s.cases[0].sealSeq.investigate;
    s.cases[0].sealSeq.investigate = s.cases[0].sealSeq.verify;
    s.cases[0].sealSeq.verify = t;
  })), /out-of-order sealing refused/);
  assert.throws(() => b54.measureDecorrelation(mutated(s => {
    s.cases[0].sealSeq.verify = s.cases[0].sealSeq.investigate;
  })), /out-of-order sealing refused/);
  const p = b54.syntheticPacket();
  const t = p.steps[2]; p.steps[2] = p.steps[3]; p.steps[3] = t;
  assert.throws(() => b54.measureDecorrelation(p),
    /out-of-order steps refused/);
  const tampered = b54.syntheticPacket();
  tampered.sections.cases[0].verify = 1;
  assert.throws(() => b54.measureDecorrelation(tampered),
    /seal hash mismatch/);
  const noSeal = b54.syntheticPacket();
  delete noSeal.manifest.cases;
  assert.throws(() => b54.measureDecorrelation(noSeal),
    /missing required field/);
});

test("B54 claimed-metric mismatch is FAIL-DISCREPANCY with both numbers", () => {
  const out = b54.measureDecorrelation(mutated(s => {
    s.claimed.meanKappa = 0.99;
    s.claimed.humanAuditErrorRate = 0.2; /* honest claim: no entry */
  }));
  assert.strictEqual(out.verdict, "FAIL-DISCREPANCY");
  assert.strictEqual(out.discrepancies.length, 1);
  assert.strictEqual(out.discrepancies[0].metric, "meanKappa");
  assert.strictEqual(out.discrepancies[0].claimed, 0.99);
  assert.ok(close(out.discrepancies[0].recomputed, 77 / 135));
  assert.strictEqual(out.verified, false);
  assert.strictEqual(out.ratingChange, false);
  /* Null claimed metrics are unclaimed, not discrepancies. */
  const unclaimed = b54.measureDecorrelation(mutated(() => {}));
  assert.deepStrictEqual(unclaimed.discrepancies, []);
  assert.strictEqual(unclaimed.verdict, "SYNTHETIC-ONLY");
});

test("B54 single-category kappa is null, never 1", () => {
  const out = b54.measureDecorrelation(mutated(s => {
    for (const c of s.cases) {
      c.discover = 1; c.investigate = 1;
      if (c.verify !== "abstain") c.verify = 1;
    }
  }));
  for (const p of out.pairwise) {
    assert.ok(close(p.rawAgreement, 1));
    assert.strictEqual(p.kappa, null);
  }
  assert.strictEqual(out.meanKappa, null);
  assert.strictEqual(out.definedKappaPairs, 0);
});

test("B54 simulate walk: all scenarios as expected", () => {
  const sim = b54.simulate();
  assert.strictEqual(sim.summary.allPassed, true);
  assert.strictEqual(sim.summary.total, 15);
  assert.strictEqual(sim.mainWalk.verdict, "SYNTHETIC-ONLY");
  assert.strictEqual(sim.realState.gateB, "FAIL/BLOCKED");
  assert.strictEqual(sim.realState.cohort, "51/60");
  assert.strictEqual(sim.realState.resolvedN, 0);
  assert.strictEqual(sim.realState.labellersSecured, false);
});

test("B54 CLI simulate/check exit codes", () => {
  const tool = path.join(__dirname, "..",
    "tools/decorrelation-dry-run.js");
  const sim = spawnSync(process.execPath, [tool, "simulate"],
    { encoding: "utf8" });
  assert.strictEqual(sim.status, 0);
  assert.strictEqual(JSON.parse(sim.stdout).summary.allPassed, true);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b54-"));
  try {
    const good = path.join(dir, "packet.json");
    fs.writeFileSync(good, JSON.stringify(b54.syntheticPacket()));
    const ok = spawnSync(process.execPath, [tool, "check", good],
      { encoding: "utf8" });
    assert.strictEqual(ok.status, 0);
    assert.strictEqual(JSON.parse(ok.stdout).verdict,
      "SYNTHETIC-ONLY");
    const badPacket = mutated(s => { s.claimed.meanErrorPhi = 0; });
    const bad = path.join(dir, "bad.json");
    fs.writeFileSync(bad, JSON.stringify(badPacket));
    const disc = spawnSync(process.execPath, [tool, "check", bad],
      { encoding: "utf8" });
    assert.strictEqual(disc.status, 1);
    assert.strictEqual(JSON.parse(disc.stdout).verdict,
      "FAIL-DISCREPANCY");
    const usage = spawnSync(process.execPath, [tool],
      { encoding: "utf8" });
    assert.strictEqual(usage.status, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("B54 docs and tool carry the honesty limits, no real content", () => {
  for (const needle of ["51/60", "resolved N=0",
      "labellers unsecured", "Gate B FAIL/BLOCKED", "3.8/5",
      "SYNTHETIC-ONLY", "CONDITIONAL-SYNTHETIC-ONLY",
      "FAIL-DISCREPANCY", "mirror", "106/135", "77/135", "12/7"])
    assert.ok(doc.includes(needle), "doc missing: " + needle);
  assert.ok(toolSrc.includes("synthetic-plumbing-only"));
  assert.ok(!/VERIFIED/.test(b54.VERDICTS.join(" ")));
});
