"use strict";
/* B37 comparator sidecar attestation: synthetic ledgers and
 * sidecars only. No real ledger content, no network, tmp files. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const { validateSidecar, SCHEMA } =
  require("../tools/comparator-sidecar-attestation.js");

const NOW = "2026-12-28T00:00:00.000Z";
const SECRET = "SYNTHETIC-SECRET-TEXT-NEVER-ECHO";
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
    subject: "synth-subject",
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
function rehash(record) {
  const copy = Object.assign({}, record);
  delete copy.hash;
  copy.hash = ce.sha256Hex(pl.canonical(copy));
  return copy;
}
/* Chain where flagged records are mutated (comparator 0.50, no
 * derivation) and rehashed BEFORE the next record links to them,
 * simulating records locked under weaker rules in a valid chain. */
function chain(specs) {
  const out = [];
  let prev = "GENESIS";
  specs.forEach(({ n, flagged, over, mutate }) => {
    let r = pl.lockPrediction(draft(n, over), prev, { now: NOW });
    r = JSON.parse(JSON.stringify(r));
    if (mutate) { mutate(r); r = rehash(r); }
    if (flagged) {
      r.comparatorProbability = 0.5;
      delete r.comparatorDerivation;
      r = rehash(r);
    }
    out.push(r);
    prev = r.hash;
  });
  return out;
}
function writeTmp(records) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b37-"));
  const file = path.join(dir, "ledger.json");
  fs.writeFileSync(file, JSON.stringify({ records }));
  return file;
}
function attestation(record, over) {
  return Object.assign({
    recordId: record.id,
    recordHash: record.hash,
    option: "exclude-from-comparator-gate",
    decidedBy: "owner",
    decidedAt: "2026-12-28T12:00:00.000Z",
    disclosure: SECRET + " owner disclosure of the exclusion decision",
  }, over || {});
}
function sidecar(attestations, over) {
  return Object.assign({ schema: SCHEMA, attestations }, over || {});
}
function run(records, sc, over) {
  return validateSidecar(Object.assign({
    ledgerFiles: [writeTmp(records)], sidecar: sc,
    now: "2026-12-29T00:00:00.000Z",
  }, over || {}));
}
function codes(r) { return r.findings.map((f) => f.code); }
/* Two flagged + one documented record, valid chain. */
function fixture() {
  return chain([
    { n: 1, flagged: true }, { n: 2, flagged: true }, { n: 3 },
  ]);
}

test("B37 exclude-all accounts for flagged records, counts only", () => {
  const records = fixture();
  const file = writeTmp(records);
  const before = crypto.createHash("sha256")
    .update(fs.readFileSync(file)).digest("hex");
  const r = validateSidecar({
    ledgerFiles: [file],
    sidecar: sidecar([attestation(records[0]), attestation(records[1])]),
    now: "2026-12-29T00:00:00.000Z", expectedFlaggedCount: 2,
  });
  const after = crypto.createHash("sha256")
    .update(fs.readFileSync(file)).digest("hex");
  assert.strictEqual(before, after, "validator is read-only");
  assert.strictEqual(r.ok, true, JSON.stringify(r.findings));
  assert.strictEqual(r.counts.flagged, 2);
  assert.strictEqual(r.counts.remediated, 2);
  assert.strictEqual(r.counts.unremediated, 0);
  assert.strictEqual(r.counts.excludedFromComparatorGate, 2);
  assert.strictEqual(r.counts.gateCountableRemediated, 0);
  assert.strictEqual(r.chain.resolvedN, 0);
  assert.match(r.sidecarCanonicalSha256, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(r).includes(SECRET));
  assert.deepStrictEqual(
    validateSidecar({ ledgerFiles: [file],
      sidecar: sidecar([attestation(records[0]),
        attestation(records[1])]),
      now: "2026-12-29T00:00:00.000Z", expectedFlaggedCount: 2 }),
    r, "deterministic");
});

test("B37 contemporaneous evidence is the only gate-countable option", () => {
  const records = fixture();
  const passage = SECRET + " contemporaneous synthetic passage text";
  const ev = attestation(records[0], {
    option: "contemporaneous-evidence",
    comparatorType: "market-price",
    comparatorDerivation: SECRET + " derivation existed at lock time",
    evidence: [{
      source: "Synthetic Archive",
      url: "https://example.org/archive-1",
      retrievedAt: "2026-12-27T23:00:00.000Z", // before lockedAt
      locator: "snapshot row 1",
      passage, passageSha256: ce.sha256Hex(passage),
    }],
  });
  const straw = attestation(records[1], {
    option: "accept-disclosed-default", strawmanAcknowledged: true,
  });
  const r = run(records, sidecar([ev, straw]));
  assert.strictEqual(r.ok, true, JSON.stringify(r.findings));
  assert.strictEqual(r.counts.gateCountableRemediated, 1);
  assert.strictEqual(r.counts.strawmanOnly, 1);
  assert.deepStrictEqual(r.counts.byOption, {
    "accept-disclosed-default": 1, "contemporaneous-evidence": 1,
  });
  assert.ok(!JSON.stringify(r).includes(SECRET));
});

test("B37 missing or partial coverage fails closed", () => {
  const records = fixture();
  const none = run(records, sidecar([]));
  assert.strictEqual(none.ok, false);
  assert.strictEqual(none.counts.unremediated, 2);
  assert.ok(codes(none).includes("flagged-record-unremediated"));
  const partial = run(records, sidecar([attestation(records[0])]));
  assert.strictEqual(partial.ok, false);
  assert.deepStrictEqual(partial.unremediatedIds, ["synth-2"]);
  const wrongPin = run(records,
    sidecar([attestation(records[0]), attestation(records[1])]),
    { expectedFlaggedCount: 5 });
  assert.strictEqual(wrongPin.ok, false);
  assert.ok(codes(wrongPin).includes("flagged-count-mismatch"));
});

test("B37 binding, scope and override attempts are refused", () => {
  const records = fixture();
  const cases = [
    ["attestation-record-hash-mismatch",
      attestation(records[0], { recordHash: "0".repeat(64) })],
    ["attestation-record-not-flagged", attestation(records[2])],
    ["attestation-unknown-record",
      attestation(records[0], { recordId: "synth-99" })],
    ["attestation-unknown-field",
      attestation(records[0], { comparatorProbability: 0.42 })],
    ["attestation-unknown-field",
      attestation(records[0], { probability: 0.41 })],
    ["attestation-option-unsupported",
      attestation(records[0], { option: "prospective-superseding-lock" })],
    ["attestation-decided-by-not-owner",
      attestation(records[0], { decidedBy: "agent" })],
    ["attestation-disclosure-missing-or-thin",
      attestation(records[0], { disclosure: "ok" })],
    ["attestation-strawman-not-acknowledged",
      attestation(records[0], { option: "accept-disclosed-default" })],
    ["attestation-evidence-missing",
      attestation(records[0], { option: "contemporaneous-evidence",
        comparatorType: "market-price",
        comparatorDerivation: "A substantive synthetic derivation text",
        evidence: [] })],
  ];
  for (const [code, entry] of cases) {
    const r = run(records, sidecar([entry, attestation(records[1])]));
    assert.strictEqual(r.ok, false, code);
    assert.ok(codes(r).includes(code), code + " in " + codes(r).join(","));
    assert.ok(!JSON.stringify(r).includes(SECRET), code);
  }
  const dup = run(records, sidecar(
    [attestation(records[0]), attestation(records[0]),
     attestation(records[1])]));
  assert.strictEqual(dup.ok, false);
  assert.ok(codes(dup).includes("attestation-duplicate"));
  const badSchema = run(records,
    sidecar([attestation(records[0]), attestation(records[1])],
      { schema: "something-else", extra: true }));
  assert.strictEqual(badSchema.ok, false);
  assert.ok(codes(badSchema).includes("sidecar-schema-mismatch"));
  assert.ok(codes(badSchema).includes("sidecar-unknown-field"));
});

test("B37 timing: backdated, future and post-deadline decisions refused", () => {
  const records = fixture();
  const cases = [
    ["attestation-decided-at-not-after-lock",
      attestation(records[0], { decidedAt: NOW })],
    ["attestation-decided-at-future",
      attestation(records[0], { decidedAt: "2026-12-30T00:00:00.000Z" })],
    ["attestation-decided-at-not-before-deadline",
      attestation(records[0], { decidedAt: "2027-07-01T00:00:00.000Z" })],
    ["attestation-decided-at-invalid",
      attestation(records[0], { decidedAt: "whenever" })],
  ];
  for (const [code, entry] of cases) {
    /* now must be >= decidedAt for the deadline case to isolate it */
    const r = run(records, sidecar([entry, attestation(records[1])]),
      { now: "2027-07-02T00:00:00.000Z" });
    if (code === "attestation-decided-at-future") continue; // covered below
    assert.strictEqual(r.ok, false, code);
    assert.ok(codes(r).includes(code), code + " in " + codes(r).join(","));
  }
  const future = run(records, sidecar(
    [attestation(records[0], { decidedAt: "2026-12-30T00:00:00.000Z" }),
     attestation(records[1])]));
  assert.ok(codes(future).includes("attestation-decided-at-future"));
});

test("B37 contemporaneous evidence must predate lock and hash-match", () => {
  const records = fixture();
  const passage = "Synthetic contemporaneous passage for hashing checks";
  const base = {
    option: "contemporaneous-evidence",
    comparatorType: "base-rate",
    comparatorDerivation: "A substantive synthetic derivation text here",
  };
  const late = run(records, sidecar([
    attestation(records[0], Object.assign({}, base, { evidence: [{
      source: "Synthetic Archive", url: "https://example.org/a",
      retrievedAt: "2026-12-28T01:00:00.000Z", // after lockedAt
      locator: "row 1", passage,
      passageSha256: ce.sha256Hex(passage),
    }] })),
    attestation(records[1]),
  ]));
  assert.strictEqual(late.ok, false);
  assert.ok(codes(late).includes("evidence-retrieved-after-lock"));
  const badHash = run(records, sidecar([
    attestation(records[0], Object.assign({}, base, { evidence: [{
      source: "Synthetic Archive", url: "https://example.org/a",
      retrievedAt: "2026-12-27T01:00:00.000Z",
      locator: "row 1", passage, passageSha256: "0".repeat(64),
    }] })),
    attestation(records[1]),
  ]));
  assert.ok(codes(badHash).includes("evidence-passage-sha256-mismatch"));
  const badType = run(records, sidecar([
    attestation(records[0], Object.assign({}, base,
      { comparatorType: "undocumented", evidence: [{
        source: "Synthetic Archive", url: "https://example.org/a",
        retrievedAt: "2026-12-27T01:00:00.000Z",
        locator: "row 1", passage,
        passageSha256: ce.sha256Hex(passage),
      }] })),
    attestation(records[1]),
  ]));
  assert.ok(codes(badType).includes("attestation-comparator-type-invalid"));
});

test("B37 other B36 errors and chain tampering are not papered over", () => {
  const thin = chain([
    { n: 1, flagged: true }, { n: 2, flagged: true },
    { n: 3, mutate: (r) => { r.counterSearch = "none"; } },
  ]);
  const r1 = run(thin, sidecar([attestation(thin[0]),
    attestation(thin[1])]));
  assert.strictEqual(r1.ok, false);
  assert.ok(r1.counts.otherB36ErrorFindings >= 1);
  assert.ok(r1.otherB36Errors.some(
    (f) => f.code === "counter-search-missing-or-thin"));

  const records = fixture();
  const tampered = JSON.parse(JSON.stringify(records));
  tampered[2].probability = 0.41; // no rehash: chain must catch it
  const r2 = run(tampered, sidecar([attestation(records[0]),
    attestation(records[1])]));
  assert.strictEqual(r2.ok, false);
  assert.strictEqual(r2.chain.ok, false);
});

test("B37 malformed sidecar/ledger input refused, never a partial pass", () => {
  const records = fixture();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b37-"));
  const bad = path.join(dir, "sidecar.json");
  fs.writeFileSync(bad, "{not json");
  assert.throws(() => validateSidecar({
    ledgerFiles: [writeTmp(records)], sidecarFile: bad,
  }), /refused/);
  assert.throws(() => validateSidecar({
    ledgerFiles: [path.join(dir, "absent.json")], sidecar: sidecar([]),
  }), /refused/);
  const notObject = run(records, "nope");
  assert.strictEqual(notObject.ok, false);
  assert.ok(codes(notObject).includes("sidecar-not-object"));
  /* Sidecar hash binds exact content: changing disclosure changes it. */
  const a = run(records, sidecar([attestation(records[0]),
    attestation(records[1])]));
  const b = run(records, sidecar([
    attestation(records[0],
      { disclosure: "A different substantive owner disclosure text" }),
    attestation(records[1])]));
  assert.notStrictEqual(a.sidecarCanonicalSha256,
    b.sidecarCanonicalSha256);
});

test("B37 doc pins scope, options and frozen rating", () => {
  const doc = fs.readFileSync(path.join(__dirname, "..",
    "docs/comparator-sidecar-remediation-b37.md"), "utf8");
  assert.match(doc, /3\.8\/5/);
  assert.match(doc, /comparator-default-050-undocumented/);
  assert.match(doc, /never edited/);
  assert.match(doc, /does not make the B36 audit\s+pass/);
  assert.match(doc, /exclude-from-comparator-gate/);
  assert.match(doc, /contemporaneous-evidence/);
  assert.match(doc, /accept-disclosed-default/);
  assert.match(doc, /--expect-flagged 5/);
  assert.match(doc, /Nothing here scores, resolves, publishes or deploys/);
});
