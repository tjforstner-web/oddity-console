"use strict";
/* B63 synthetic fixtures only: every packet/labeller/seed is
 * generated in-code by the tool. No real cohort or queue claim
 * content is read here (counts only: 51/60 included, 3 excluded,
 * queue 60, resolved N=0, labellers unsecured). */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const b63 = require("../tools/labeller-distribution-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/labeller-distribution-b63.md"), "utf8");
const toolSrc = fs.readFileSync(path.join(__dirname, "..",
  "tools/labeller-distribution-dry-run.js"), "utf8");
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const clone = v => JSON.parse(JSON.stringify(v));
function reseal(p) {
  p.manifest = b63.sealManifest(p.manifest);
  p.variants = p.variants.map(v => b63.sealVariant(v));
  b63.refreshVariantRefs(p);
  b63.fillAckReceipts(p);
  return p;
}
const happy = () => b63.buildPacket({ events: b63.happyEvents(),
  asOf: "2027-01-12T12:00:00Z" });

test("B63 simulate: all scenarios, honesty pins, determinism", () => {
  const out = b63.simulate();
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  for (const k of ["verified", "independenceProven",
      "labellersSecured", "gatePass", "ratingChange"])
    assert.strictEqual(out[k], false, k + " pinned false");
  assert.match(out.notice, /SYNTHETIC/);
  assert.match(out.notice, /no real packet/);
  assert.match(out.gateB, /FAIL\/BLOCKED/);
  assert.match(out.rating, /3\.8\/5 frozen/);
  assert.strictEqual(out.summary.allPassed, true,
    JSON.stringify(out.scenarios.filter(s => !s.pass)));
  assert.ok(out.summary.total >= 30);
  assert.deepStrictEqual(b63.simulate(), out);
  const text = JSON.stringify(out);
  assert.ok(!/BARROW/.test(text));
  assert.ok(!/synthetic-b63-case-/.test(text),
    "report carries hashes/counts, not case ref lists");
});

test("B63 hand-verified seed/case-set/order hashes", () => {
  /* Independent recomputation with node:crypto over manually
   * constructed canonical strings (not via the tool's hashOf):
   * canonical(string) is its JSON form; canonical(array of
   * strings) is the compact JSON array. */
  const V = b63.VERSION;
  const seed = "b63-synthetic-seed-one";
  assert.strictEqual(
    sha(V + ":seed:" + JSON.stringify(seed)),
    "75a897ac81a929e739430b1ca4cb1d326779b7da9ba270f4c9e75cafa8b4b116");
  const refs = b63.syntheticCaseRefs(60);
  const canon = "[" + refs.slice().sort()
    .map(r => JSON.stringify(r)).join(",") + "]";
  assert.strictEqual(sha(V + ":case-set:" + canon),
    "b17dd77ca1d199bcc3ab0a535d102cc982b74692a5a32e455654bcd1e2bb4e8b");
  assert.strictEqual(b63.caseSetHashFor(refs),
    "b17dd77ca1d199bcc3ab0a535d102cc982b74692a5a32e455654bcd1e2bb4e8b");
  /* Shuffle hand-check: sort refs by sha256(V:shuffle:seed:ref)
   * computed here; first three and the order hash are pinned. */
  const order = refs.slice().sort((a, b) => {
    const ha = sha(V + ":shuffle:" + seed + ":" + a);
    const hb = sha(V + ":shuffle:" + seed + ":" + b);
    return ha < hb ? -1 : 1;
  });
  assert.deepStrictEqual(order.slice(0, 3),
    ["synthetic-b63-case-052", "synthetic-b63-case-039",
     "synthetic-b63-case-009"]);
  assert.deepStrictEqual(b63.shuffleOrder(seed, refs), order);
  const p = happy();
  assert.strictEqual(p.variants[0].seedHash,
    "75a897ac81a929e739430b1ca4cb1d326779b7da9ba270f4c9e75cafa8b4b116");
  assert.strictEqual(p.variants[0].orderHash,
    "2e126a9cfe33017411badfcf04a069df449a2ebb66c521bdb96de655cb596f74");
  assert.strictEqual(p.manifest.caseSetHash,
    p.variants[0].caseSetHash);
  assert.strictEqual(p.manifest.caseSetHash,
    p.variants[1].caseSetHash);
  assert.notStrictEqual(p.variants[0].orderHash,
    p.variants[1].orderHash);
});

test("B63 partition accounting hand-verified (happy + replacement)", () => {
  const h = b63.validateDistribution(happy());
  assert.strictEqual(h.status, "COMPLETE_BOTH_RETURNED");
  /* Hand partition: 2 dispatched, both acked, both returned. */
  assert.deepStrictEqual(h.partition, { dispatched: 2,
    acknowledged: 2, returned: 2, voided: 0, active: 0,
    overdue: 0 });
  const r = b63.validateDistribution(
    b63.buildPacket(b63.replacementSpec()));
  /* Hand partition: labeller2 voided pre-labels, replacement
   * dispatched+acked+returned, labeller1 returned:
   * dispatched 3 = returned 2 + voided 1 + active 0;
   * acknowledged 3 (all three acked before void/return). */
  assert.deepStrictEqual(r.partition, { dispatched: 3,
    acknowledged: 3, returned: 2, voided: 1, active: 0,
    overdue: 0 });
  assert.strictEqual(r.partition.dispatched,
    r.partition.returned + r.partition.voided + r.partition.active);
  assert.strictEqual(r.labelsReturnedTotal, 120);
  for (const k of ["verified", "independenceProven",
      "labellersSecured", "gatePass", "ratingChange"])
    assert.strictEqual(r[k], false);
});

test("B63 overdue surfaces, never auto-substitutes", () => {
  const out = b63.validateDistribution(b63.buildPacket({
    events: b63.happyEvents().slice(0, 5),
    asOf: "2027-01-20T12:00:00Z" }));
  assert.strictEqual(out.status, "OVERDUE_ESCALATE_OWNER");
  assert.strictEqual(out.partition.overdue, 1);
  assert.strictEqual(out.autoSubstituteOnOverdue, false);
  assert.strictEqual(out.overduePackets[0].action,
    "ESCALATE_OWNER_NEVER_AUTO_SUBSTITUTE");
  assert.strictEqual(out.overduePackets[0].slot, "labeller2");
  const p = happy();
  p.policy.autoSubstituteOnOverdue = true;
  assert.throws(() => b63.validateDistribution(reseal(p)),
    /never auto-substitute/);
});

test("B63 replacement only before any labels returned", () => {
  const spec = b63.replacementSpec();
  spec.events = b63.happyEvents().slice(0, 4).concat([
    { type: "partial-return",
      packetInstanceId: "synthetic-instance-2", slot: "labeller2",
      labellerId: b63.DEFAULT_ROLES.labeller2,
      variantId: "synthetic-variant-2",
      at: "2027-01-11T08:00:00Z", labelsReturnedCount: 17 },
    { type: "void", packetInstanceId: "synthetic-instance-2",
      slot: "labeller2", labellerId: b63.DEFAULT_ROLES.labeller2,
      variantId: "synthetic-variant-2",
      at: "2027-01-11T09:00:00Z",
      reasonCode: "withdrew-before-labelling",
      labelsReturnedCountAtVoid: 0, packetAccounted: true,
      ownerAuthorizationHash: b63.hashOf("synthetic-owner-auth", "v") },
  ]);
  spec.asOf = "2027-01-11T12:00:00Z";
  assert.throws(() =>
    b63.validateDistribution(b63.buildPacket(spec)),
    /refused\/escalate/);
  /* Fresh packet/person for replacement: reuse is refused. */
  const reuse = b63.replacementSpec();
  reuse.variants[2].seed = "b63-synthetic-seed-two";
  assert.throws(() =>
    b63.validateDistribution(b63.buildPacket(reuse)), /fresh/);
  const same = b63.replacementSpec();
  same.variants[2].labellerId = b63.DEFAULT_ROLES.labeller2;
  same.events.forEach(e => {
    if (e.packetInstanceId === "synthetic-instance-3")
      e.labellerId = b63.DEFAULT_ROLES.labeller2;
  });
  assert.throws(() =>
    b63.validateDistribution(b63.buildPacket(same)), /exactly one initial|fresh person/);
});

test("B63 blindness/content/role weakening refused even resealed", () => {
  const cases = [
    [p => { p.variants[0].includesLabels = true; }, /blindness/],
    [p => { p.variants[0].includesArms = true; }, /blindness/],
    [p => { p.variants[0].blind = false; }, /blindness/],
    [p => { p.manifest.claim = "x"; }, /content-bearing/],
    [p => { p.variants[0].grades = []; }, /content-bearing/],
    [p => { p.roles.adjudicator = p.roles.scorer; },
      /role separation/],
    [p => { p.roles.labeller2 = p.roles.tuner; },
      /role separation/],
    [p => { p.manifest.caseCount = 47; }, /caseCount/],
    [p => {
      const o = p.variants[0].order;
      const t = o[0]; o[0] = o[1]; o[1] = t;
    }, /shuffle/],
    [p => { p.events[0].returnDeadlineAt = "2027-03-01T13:00:00Z"; },
      /deadline window/],
    [p => { p.verified = true; }, /honesty claim/],
    [p => { p.labellersSecured = true; }, /honesty claim/],
  ];
  for (const [mutate, pattern] of cases) {
    const p = happy();
    mutate(p);
    assert.throws(() => b63.validateDistribution(reseal(p)),
      pattern);
  }
});

test("B63 receipt chain: ack binding, order, tamper fail closed", () => {
  const wrong = happy();
  wrong.events.find(e => e.type === "acknowledge").receiptHash =
    "0".repeat(64);
  b63.rechainEvents(wrong);
  assert.throws(() => b63.validateDistribution(wrong),
    /dispatch receipt/);
  const tampered = happy();
  tampered.events[4].labelsReturnedCount = 59;
  assert.throws(() => b63.validateDistribution(tampered),
    /eventHash mismatch/);
  assert.throws(() => b63.validateDistribution(b63.buildPacket({
    events: [b63.happyEvents()[0], b63.happyEvents()[1],
      b63.happyEvents()[4]],
    asOf: "2027-01-12T12:00:00Z" })), /never acknowledged/);
  const gap = happy();
  gap.events[2].seq = 7;
  b63.fillAckReceipts(gap);
  assert.throws(() => b63.validateDistribution(gap), /seq/);
});

test("B63 claimed partition discrepancy is surfaced, not hidden", () => {
  const out = b63.validateDistribution(b63.buildPacket({
    events: b63.happyEvents(), asOf: "2027-01-12T12:00:00Z",
    claimedPartition: { dispatched: 2, acknowledged: 2,
      returned: 2, voided: 1, active: 0, overdue: 0 } }));
  assert.strictEqual(out.verdict, "FAIL-DISCREPANCY");
  assert.deepStrictEqual(out.discrepancy.voided,
    { claimed: 1, recomputed: 0 });
  assert.strictEqual(out.verified, false);
});

test("B63 CLI simulate exits 0; no file-input mode", () => {
  const r = spawnSync(process.execPath,
    [path.join(__dirname, "..", "tools",
      "labeller-distribution-dry-run.js"), "simulate"],
    { encoding: "utf8" });
  assert.strictEqual(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.summary.allPassed, true);
  const bad = spawnSync(process.execPath,
    [path.join(__dirname, "..", "tools",
      "labeller-distribution-dry-run.js"), "validate", "x.json"],
    { encoding: "utf8" });
  assert.strictEqual(bad.status, 2, "no file-input mode exists");
});

test("B63 doc states limits; tool reads no files, no real packet", () => {
  assert.match(doc, /SYNTHETIC-ONLY/);
  assert.match(doc, /never\s+auto-substitute/i);
  assert.match(doc, /before any labels\s+returned/i);
  assert.match(doc, /labellers \*\*unsecured\*\*/i);
  assert.match(doc, /3\.8\/5/);
  assert.ok(!/readFileSync/.test(toolSrc),
    "tool reads no files at all: synthetic generation only");
  assert.ok(!/BARROW/.test(toolSrc + doc));
  const p = clone(happy());
  p.synthetic = false;
  assert.throws(() => b63.validateDistribution(reseal(p)),
    /non-synthetic/);
});
