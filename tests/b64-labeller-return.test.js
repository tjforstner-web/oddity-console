"use strict";
/* B64 synthetic fixtures only: every case/labeller/label code is
 * generated in-code by the tool. No real cohort or queue claim
 * content is read here (counts only: 51/60 included, 3 excluded,
 * queue 60, resolved N=0, labellers unsecured). */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const b64 = require("../tools/labeller-return-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/labeller-return-b64.md"), "utf8");
const toolSrc = fs.readFileSync(path.join(__dirname, "..",
  "tools/labeller-return-dry-run.js"), "utf8");
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const clone = v => JSON.parse(JSON.stringify(v));

test("B64 simulate: all scenarios, honesty pins, determinism", () => {
  const out = b64.simulate();
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  for (const k of ["verified", "independenceProven",
      "labellersSecured", "gatePass", "ratingChange"])
    assert.strictEqual(out[k], false, k + " pinned false");
  assert.match(out.notice, /SYNTHETIC/);
  assert.match(out.notice, /no real\s+labels exist/);
  assert.match(out.gateB, /FAIL\/BLOCKED/);
  assert.match(out.rating, /3\.8\/5 frozen/);
  assert.strictEqual(out.summary.allPassed, true,
    JSON.stringify(out.scenarios.filter(s => !s.pass)));
  assert.ok(out.summary.total >= 40);
  assert.deepStrictEqual(b64.simulate(), out);
  const text = JSON.stringify(out);
  assert.ok(!/BARROW/.test(text));
  assert.ok(!/synthetic-b64-case-/.test(text),
    "report carries hashes/counts, not case ref lists");
});

test("B64 hand-verified kappa fixture arithmetic", () => {
  /* Independent hand computation, not via the tool:
   * contingency S:20/3/2 C:2/15/1 U:1/2/8 -> n=54, agree=43,
   * marginals L1 25/18/11, L2 23/20/11,
   * po=43/54, pe=(575+360+121)/2916=1056/2916,
   * kappa=(43/54-1056/2916)/(1-1056/2916)=1266/1860=211/310. */
  const po = 43 / 54, pe = 1056 / 2916;
  assert.strictEqual(Number(po.toFixed(4)), 0.7963);
  assert.strictEqual(Number(pe.toFixed(4)), 0.3621);
  assert.strictEqual(Number(((po - pe) / (1 - pe)).toFixed(4)),
    0.6806);
  assert.strictEqual(Number((211 / 310).toFixed(4)), 0.6806);
  const agg = b64.computeAgreement(b64.fixturePairs());
  assert.deepStrictEqual(
    { n: agg.n, agree: agg.agree, agreement: agg.agreement,
      pe: agg.pe, kappa: agg.kappa },
    { n: 54, agree: 43, agreement: 0.7963, pe: 0.3621,
      kappa: 0.6806 });
  assert.deepStrictEqual(agg.contingency, {
    supported: { supported: 20, contradicted: 3, uncertain: 2 },
    contradicted: { supported: 2, contradicted: 15, uncertain: 1 },
    uncertain: { supported: 1, contradicted: 2, uncertain: 8 },
  });
});

test("B64 hand-verified case-set hash + happy partition", () => {
  const refs = b64.syntheticCaseRefs(60);
  const canon = "[" + refs.slice().sort()
    .map(r => JSON.stringify(r)).join(",") + "]";
  assert.strictEqual(sha(b64.VERSION + ":case-set:" + canon),
    "0b56b8b71e37d8247d83f354142560603ebabf0a46303e8217b9bc6056fca693");
  const out = b64.validateReturn(b64.buildRecord({}));
  assert.strictEqual(out.status, "COMPLETE_ADJUDICATED");
  assert.strictEqual(out.caseSetHash,
    "0b56b8b71e37d8247d83f354142560603ebabf0a46303e8217b9bc6056fca693");
  /* Hand partition: 60 = agreed 43 + adjudicatedDecided 13 +
   * unresolvedAbstain 4 (3 both-abstain + 1 adjudicator). */
  assert.deepStrictEqual(out.partition, {
    cases: 60, agreed: 43, disagreements: 11, singleAbstain: 3,
    bothAbstain: 3, kappaPairs: 54, adjudicationSet: 14,
    adjudicatedDecided: 13, adjudicatorAbstained: 1,
    unresolvedAbstain: 4, finalDecided: 56,
  });
  assert.deepStrictEqual(out.abstentions, {
    labeller1: 5, labeller2: 4, singleAbstain: 3, bothAbstain: 3,
    adjudicatorAbstained: 1, unresolvedAbstain: 4, guessed: false,
  });
  assert.deepStrictEqual(out.submissions.map(s => s.counts), [
    { supported: 25, contradicted: 19, uncertain: 11, abstain: 5 },
    { supported: 25, contradicted: 20, uncertain: 11, abstain: 4 },
  ]);
  for (const k of ["verified", "independenceProven",
      "labellersSecured", "gatePass", "ratingChange"])
    assert.strictEqual(out[k], false, k + " pinned false");
});

test("B64 stages: labels -> kappa sealed -> adjudicated", () => {
  const labels = b64.validateReturn(
    b64.buildRecord({ stage: "labels" }));
  assert.strictEqual(labels.status, "LABELS_SEALED_AWAITING_KAPPA");
  assert.strictEqual(labels.kappa, null);
  const kappa = b64.validateReturn(
    b64.buildRecord({ stage: "kappa" }));
  assert.strictEqual(kappa.status,
    "KAPPA_SEALED_AWAITING_ADJUDICATION");
  assert.strictEqual(kappa.kappa.kappa, 0.6806);
  assert.strictEqual(kappa.adjudicationHash, null);
});

test("B64 tamper/out-of-order/same-person/selective refusals", () => {
  const happy = b64.buildRecord({});
  const cases = [
    [r => { r.kappaSeal.kappa = 0.99; }, /kappa seal values disagree/],
    [r => { r.adjudication.startedAt = "2027-01-12T11:30:00Z"; },
      /before kappa was sealed/],
    [r => { r.roles.adjudicator = r.roles.labeller1; },
      /pairwise distinct/],
    [r => { r.submissions[0].entries.pop(); },
      /selective exclusion/],
    [r => { r.adjudication.decisions.push(
        { caseRef: "synthetic-b64-case-059",
          decision: "supported" }); }, /never guessed/],
    [r => { r.submissions[0].claim = "x"; },
      /content-bearing field 'claim'/],
  ];
  for (const [fn, re] of cases) {
    const r = clone(happy);
    fn(r);
    b64.resealAll(r);
    assert.throws(() => b64.validateReturn(r), re);
  }
  /* Adjudication with no kappa seal at all. */
  const noKappa = clone(happy);
  noKappa.kappaSeal = null;
  assert.throws(() => b64.validateReturn(noKappa),
    /adjudication before kappa sealed/);
  /* Content value is never echoed in the refusal. */
  const leak = clone(happy);
  leak.submissions[0].claim = "SECRET-CONTENT-VALUE";
  try {
    b64.validateReturn(leak);
    assert.fail("must refuse");
  } catch (e) {
    assert.ok(!/SECRET-CONTENT-VALUE/.test(e.message));
  }
});

test("B64 CLI simulate exits 0; bad usage exits 2", () => {
  const cli = path.join(__dirname, "..", "tools",
    "labeller-return-dry-run.js");
  const ok = spawnSync(process.execPath, [cli, "simulate"],
    { encoding: "utf8" });
  assert.strictEqual(ok.status, 0, ok.stderr);
  assert.strictEqual(JSON.parse(ok.stdout).summary.allPassed, true);
  const bad = spawnSync(process.execPath, [cli, "real-labels.json"],
    { encoding: "utf8" });
  assert.strictEqual(bad.status, 2);
});

test("B64 doc + tool carry the honesty state, no Barrow", () => {
  for (const text of [doc, toolSrc]) {
    assert.match(text, /51\/60/);
    assert.match(text, /resolved (predictions )?N=0/);
    assert.match(text, /3\.8\/5 frozen/);
    assert.match(text, /SYNTHETIC-ONLY/);
    assert.ok(!/BARROW/.test(text));
  }
  assert.match(doc, /211\/310/);
  assert.match(doc, /milestone\/b64-dryrun/);
});
