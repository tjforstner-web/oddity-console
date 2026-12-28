"use strict";
/* B36 prediction provenance/comparator audit: synthetic ledgers and
 * mutations only. No real ledger content, no network, tmp files. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const { auditLedgers } = require("../tools/prediction-provenance-audit.js");

const NOW = "2026-12-28T00:00:00.000Z";
const SECRET = "SYNTHETIC-PROPOSITION-TEXT-NEVER-ECHO";
function draft(n, over) {
  const passage = "Synthetic evidence passage number " + n +
    " with enough length to audit properly.";
  return Object.assign({
    id: "synth-" + n,
    proposition: SECRET + " variant " + n + " resolves yes by deadline",
    resolutionTest: "Official synthetic register entry checked at deadline",
    sourceOfTruth: "Synthetic official register",
    deadline: "2027-06-30T23:59:00Z",
    timezone: "UTC",
    tieRule: "A tie resolves false deterministically at the deadline",
    voidRule: "Void only if the synthetic event is cancelled outright",
    subject: n % 2 ? "synth-alpha" : "synth-beta",
    probability: 0.4,
    comparatorProbability: 0.55,
    comparatorDerivation: "Synthetic market price 55 percent at lock time",
    probabilityRationale: "Synthetic rationale shading below the market",
    counterSearch: "Searched synthetic counter-evidence and found none decisive",
    independenceRoots: ["root-a-" + n, "root-b-" + n],
    notAlreadyResolved: true,
    duplicateCheck: "passed",
    evidence: [{
      passage,
      source: "Synthetic Source " + n,
      url: "https://example.org/item-" + n,
      retrievedAt: "2026-12-27T12:00:00.000Z",
      locator: "paragraph 1",
      passageSha256: ce.sha256Hex(passage),
    }, {
      passage: passage + " Second item.",
      source: "Synthetic Other " + n,
      url: "https://example.net/item-" + n,
      retrievedAt: "2026-12-27T12:05:00.000Z",
      locator: "table row 2",
      passageSha256: ce.sha256Hex(passage + " Second item."),
    }],
  }, over || {});
}
function chain(drafts) {
  const out = [];
  let prev = "GENESIS";
  drafts.forEach((d) => {
    const r = pl.lockPrediction(d, prev, { now: NOW });
    out.push(JSON.parse(JSON.stringify(r)));
    prev = r.hash;
  });
  return out;
}
/* Rehash a mutated record so the audit's own checks (not only the
 * chain hash) are what is exercised — simulates a record locked
 * under weaker rules. */
function rehash(record) {
  const copy = Object.assign({}, record);
  delete copy.hash;
  copy.hash = ce.sha256Hex(pl.canonical(copy));
  return copy;
}
function writeTmp(records, extra) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b36-"));
  const file = path.join(dir, "ledger.json");
  fs.writeFileSync(file, JSON.stringify(
    Object.assign({ records }, extra || {})));
  return file;
}
function codes(report) { return report.findings.map((f) => f.code); }

test("B36 clean synthetic chain passes, counts only, no text echoed", () => {
  const file = writeTmp(chain([draft(1), draft(2), draft(3)]));
  const before = crypto.createHash("sha256")
    .update(fs.readFileSync(file)).digest("hex");
  const r = auditLedgers([file]);
  const after = crypto.createHash("sha256")
    .update(fs.readFileSync(file)).digest("hex");
  assert.strictEqual(before, after, "audit is read-only");
  assert.strictEqual(r.ok, true, JSON.stringify(r.findings));
  assert.strictEqual(r.chain.records, 3);
  assert.strictEqual(r.chain.resolvedN, 0);
  assert.strictEqual(r.counts.evidenceItems, 6);
  assert.deepStrictEqual(r.counts.comparatorTypes,
    { "documented-derivation": 3 });
  assert.deepStrictEqual(r.counts.fetchProvenance, { unknown: 6 },
    "absent fetch fields are unknown, never invented");
  assert.strictEqual(r.counts.domainUnknownRecords, 3);
  assert.strictEqual(r.counts.distinctSubjects, 2);
  assert.strictEqual(r.counts.largestSubjectCluster, 2);
  assert.deepStrictEqual(r.counts.voidRuleClasses,
    { "authorizes-unscored": 3 });
  assert.deepStrictEqual(r.counts.tieRuleClasses,
    { "deterministic-or-silent": 3 });
  assert.ok(!JSON.stringify(r).includes(SECRET));
  assert.ok(!JSON.stringify(r).includes("Synthetic evidence passage"));
  assert.deepStrictEqual(auditLedgers([file]), r, "deterministic");
});

test("B36 explicit comparator type and fetch modes classified as-is", () => {
  const d1 = draft(1, { comparatorType: "market-price" });
  d1.evidence[0].fetchMode = "direct-fetch";
  d1.evidence[1].fetchMode = "search-excerpt";
  const r = auditLedgers([writeTmp(chain([d1]))]);
  assert.strictEqual(r.ok, true, JSON.stringify(r.findings));
  assert.deepStrictEqual(r.counts.comparatorTypes,
    { "explicit:market-price": 1 });
  assert.deepStrictEqual(r.counts.fetchProvenance,
    { "direct-fetch": 1, "excerpt-level": 1 });
});

test("B36 exact 0.50 comparator: undocumented errors, documented warns", () => {
  const undoc = chain([draft(1)])[0];
  undoc.comparatorProbability = 0.5;
  delete undoc.comparatorDerivation;
  delete undoc.probabilityRationale;
  const r1 = auditLedgers([writeTmp([rehash(undoc)])]);
  assert.strictEqual(r1.ok, false);
  assert.ok(codes(r1).includes("comparator-default-050-undocumented"));
  assert.strictEqual(r1.counts.comparatorExact050, 1);

  const doc = chain([draft(2, { comparatorProbability: 0.5 })]);
  const r2 = auditLedgers([writeTmp(doc)]);
  assert.strictEqual(r2.ok, true, JSON.stringify(r2.findings));
  assert.ok(codes(r2).includes("comparator-exact-050-documented"));
});

test("B36 provenance mutations each fail closed with named findings", () => {
  const base = chain([draft(1)])[0];
  const mutations = [
    ["evidence-source-missing", (r) => { r.evidence[0].source = ""; }],
    ["evidence-url-missing", (r) => { delete r.evidence[0].url; }],
    ["evidence-url-invalid", (r) => { r.evidence[0].url = "not a url"; }],
    ["evidence-retrieved-at-invalid",
      (r) => { r.evidence[0].retrievedAt = "whenever"; }],
    ["evidence-retrieved-after-lock",
      (r) => { r.evidence[0].retrievedAt = "2027-01-01T00:00:00.000Z"; }],
    ["evidence-locator-missing", (r) => { r.evidence[0].locator = ""; }],
    ["evidence-passage-sha256-malformed",
      (r) => { r.evidence[0].passageSha256 = "abc"; }],
    ["evidence-passage-sha256-mismatch",
      (r) => { r.evidence[0].passageSha256 = "0".repeat(64); }],
    ["evidence-missing", (r) => { r.evidence = []; }],
    ["counter-search-missing-or-thin", (r) => { r.counterSearch = "none"; }],
    ["independence-roots-missing", (r) => { r.independenceRoots = []; }],
    ["tie-rule-missing-or-thin", (r) => { r.tieRule = "tie"; }],
    ["void-rule-missing-or-thin", (r) => { delete r.voidRule; }],
    ["probability-outside-open-band-002-098",
      (r) => { r.probability = 0.02; }],
    ["probability-outside-open-band-002-098",
      (r) => { r.probability = 0.99; }],
    ["comparator-outside-open-band-002-098",
      (r) => { r.comparatorProbability = 0.98; }],
    ["comparator-missing-or-non-numeric",
      (r) => { delete r.comparatorProbability; }],
    ["record-not-locked", (r) => { r.status = "draft"; }],
  ];
  for (const [code, mutate] of mutations) {
    const rec = JSON.parse(JSON.stringify(base));
    mutate(rec);
    const r = auditLedgers([writeTmp([rehash(rec)])]);
    assert.strictEqual(r.ok, false, code);
    assert.ok(codes(r).includes(code),
      code + " in " + codes(r).join(","));
    assert.ok(!JSON.stringify(r).includes(SECRET), code);
  }
});

test("B36 warnings: non-canonical URL, duplicate roots, single evidence", () => {
  const rec = chain([draft(1)])[0];
  rec.evidence = [Object.assign({}, rec.evidence[0],
    { url: "https://example.org/item-1?utm_source=x#frag" })];
  rec.independenceRoots = ["root-a-1", "root-a-1"];
  const r = auditLedgers([writeTmp([rehash(rec)])]);
  assert.ok(codes(r).includes("evidence-single-item"));
  assert.ok(codes(r).includes("independence-roots-duplicated-within-record"));
  assert.ok(codes(r).some((c) => c.startsWith("evidence-url-non-canonical-")));
});

test("B36 duplicates and tampering fail; missing predecessor refused", () => {
  const records = chain([draft(1), draft(2)]);
  const dupFile = writeTmp(records);
  const rDup = auditLedgers([dupFile, dupFile]);
  assert.strictEqual(rDup.ok, false);
  assert.strictEqual(rDup.chain.duplicateIdGroups, 2);
  assert.strictEqual(rDup.chain.duplicateHashGroups, 2);
  assert.strictEqual(rDup.chain.duplicatePropositionGroups, 2);
  assert.ok(codes(rDup).includes("chain-verification-failed"));

  const tampered = JSON.parse(JSON.stringify(records));
  tampered[0].probability = 0.41; // no rehash: chain must catch it
  const rTam = auditLedgers([writeTmp(tampered)]);
  assert.strictEqual(rTam.ok, false);
  assert.strictEqual(rTam.chain.ok, false);

  const tranche = writeTmp([records[1]],
    { prevLedgerHead: records[0].hash });
  assert.strictEqual(auditLedgers([tranche]).ok, false,
    "tranche without supplied predecessor is not countable");
  const whole = auditLedgers([writeTmp([records[0]]), tranche]);
  assert.strictEqual(whole.ok, true, JSON.stringify(whole.findings));
});

test("B36 malformed input refused, never a partial pass", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b36-"));
  const bad = path.join(dir, "bad.json");
  fs.writeFileSync(bad, "{not json");
  assert.throws(() => auditLedgers([bad]), /refused/);
  assert.throws(() => auditLedgers([]), /refused/);
  assert.throws(() => auditLedgers([path.join(dir, "absent.json")]),
    /refused/);
});

test("B36 doc pins scope, limits and frozen rating", () => {
  const doc = fs.readFileSync(path.join(__dirname, "..",
    "docs/prediction-provenance-audit-b36.md"), "utf8");
  assert.match(doc, /3\.8\/5/);
  assert.match(doc, /comparator-default-050-undocumented/);
  assert.match(doc, /never invented/);
  assert.match(doc, /read-only/i);
  assert.match(doc, /Nothing here scores, resolves,\s+publishes or deploys/);
});
