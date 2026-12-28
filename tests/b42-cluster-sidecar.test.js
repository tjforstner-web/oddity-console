"use strict";
/* B42 cluster-metadata sidecar validator: synthetic records and
 * sidecars only. No real ledger content, no real sidecar, no
 * network. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { validateClusterSidecar, SCHEMA } =
  require("../tools/cluster-metadata-sidecar.js");

const SECRET = "SYNTHETIC-SECRET-TEXT-NEVER-ECHO";
const NOW = "2026-12-29T00:00:00.000Z";
const HASH = (c) => c.repeat(64);

/* 4 synthetic records: locked 2026-12-28, deadline 2027-06-30. */
function records(over) {
  return [1, 2, 3, 4].map((n) => Object.assign({
    id: "synth-" + n,
    proposition: SECRET + " variant " + n,
    lockedAt: "2026-12-28T00:00:00.000Z",
    deadline: "2027-06-30T23:59:00Z",
    hash: HASH(String(n)),
  }, (over && over[n]) || {}));
}
function decl(n, over) {
  return Object.assign({
    recordId: "synth-" + n,
    recordHash: HASH(String(n)),
    clusterId: n <= 2 ? "cluster-a" : "cluster-b",
    correlationLinks: n === 1 ? ["synth-2"] : n === 2 ? ["synth-1"] : [],
    macro: n === 3,
    declaredAt: "2026-12-28T12:00:00.000Z", // after lock, before deadline
    basis: "retrospective-disclosed",
    declarerRole: "integrator",
  }, over || {});
}
function sidecar(declarations, over) {
  return Object.assign({ schema: SCHEMA, declarations }, over || {});
}
function full(over) {
  return sidecar([1, 2, 3, 4].map((n) =>
    decl(n, over && over[n])));
}
function run(recs, sc, over) {
  return validateClusterSidecar(Object.assign(
    { records: recs, sidecar: sc, now: NOW }, over || {}));
}
function codes(r) { return r.findings.map((f) => f.code); }

test("B42 complete retrospective sidecar validates as form, counts only", () => {
  const recs = records();
  const before = JSON.stringify(recs);
  const r = run(recs, full(), { expectedRecordCount: 4 });
  assert.strictEqual(JSON.stringify(recs), before, "read-only, no mutation");
  assert.strictEqual(r.ok, true, JSON.stringify(r.findings));
  assert.strictEqual(r.coverage.status, "complete");
  assert.strictEqual(r.coverage.uncoveredUnknown, 0);
  assert.strictEqual(r.counts.validDeclarations, 4);
  assert.strictEqual(r.counts.distinctClustersDeclared, 2);
  assert.deepStrictEqual(r.counts.byClusterDeclared,
    { "cluster-a": 2, "cluster-b": 2 });
  assert.strictEqual(r.counts.clusterHhi, 0.5); // 2/4, 2/4
  assert.strictEqual(r.counts.largestClusterShare, 0.5);
  assert.strictEqual(r.counts.macroTrueDeclared, 1);
  assert.strictEqual(r.counts.macroShare, 0.25);
  assert.strictEqual(r.counts.macroUnknown, 0);
  assert.strictEqual(r.counts.correlationLinksUndirected, 1);
  assert.strictEqual(r.counts.asymmetricLinks, 0);
  assert.strictEqual(r.counts.basisSummary, "all-retrospective-disclosed");
  assert.strictEqual(r.counts.hashBoundDeclarations, 4);
  assert.match(r.sidecarCanonicalSha256, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(r).includes(SECRET));
  assert.deepStrictEqual(run(records(), full(),
    { expectedRecordCount: 4 }), r, "deterministic");
});

test("B42 incomplete coverage is UNKNOWN remainder, never zero", () => {
  const partial = run(records(), sidecar([decl(1), decl(2)]));
  assert.strictEqual(partial.ok, true, "form-valid partial coverage");
  assert.strictEqual(partial.coverage.status, "partial-unknown");
  assert.strictEqual(partial.coverage.complete, false);
  assert.strictEqual(partial.coverage.uncoveredUnknown, 2);
  assert.deepStrictEqual(partial.uncoveredUnknownIds,
    ["synth-3", "synth-4"]);
  assert.strictEqual(partial.counts.clusterHhi, null);
  assert.strictEqual(partial.counts.largestClusterShare, null);
  assert.strictEqual(partial.counts.macroShare, null);
  assert.strictEqual(partial.counts.macroUnknown, 2);
  const strict = run(records(), sidecar([decl(1), decl(2)]),
    { requireComplete: true });
  assert.strictEqual(strict.ok, false);
  assert.ok(codes(strict).includes("coverage-incomplete-unknown-remainder"));
  const empty = run(records(), sidecar([]));
  assert.strictEqual(empty.ok, false);
  assert.ok(codes(empty).includes("sidecar-declarations-empty"));
  assert.strictEqual(empty.coverage.status, "unknown");
  assert.strictEqual(empty.counts.clusterHhi, null);
  assert.strictEqual(empty.counts.macroUnknown, 4);
});

test("B42 unknown/duplicate ids and override fields refused", () => {
  const cases = [
    ["declaration-unknown-record", decl(1, { recordId: "synth-99" })],
    ["declaration-override-field", decl(1, { probability: 0.41 })],
    ["declaration-override-field",
      decl(1, { comparatorProbability: 0.5 })],
    ["declaration-override-field", decl(1, { outcome: true })],
    ["declaration-override-field", decl(1, { gateCountable: true })],
    ["declaration-override-field",
      decl(1, { proposition: SECRET + " smuggled" })],
    ["declaration-unknown-field", decl(1, { rationale: SECRET })],
    ["declaration-cluster-id-reserved", decl(1, { clusterId: "unknown" })],
    ["declaration-cluster-id-reserved",
      decl(1, { clusterId: "independent" })],
    ["declaration-cluster-id-invalid", decl(1, { clusterId: "Cluster A!" })],
    ["declaration-macro-not-boolean", decl(1, { macro: "yes" })],
    ["declaration-macro-cluster-inconsistent",
      decl(1, { clusterId: "macro", macro: false })],
    ["declaration-basis-unsupported", decl(1, { basis: "prospective" })],
    ["declaration-declarer-role-unsupported",
      decl(1, { declarerRole: "anonymous" })],
    ["declaration-record-hash-mismatch",
      decl(1, { recordHash: HASH("f") })],
    ["declaration-missing-field",
      (() => { const d = decl(1); delete d.macro; return d; })()],
  ];
  for (const [code, entry] of cases) {
    const r = run(records(),
      sidecar([entry, decl(2), decl(3), decl(4)]));
    assert.strictEqual(r.ok, false, code);
    assert.ok(codes(r).includes(code), code + " in " + codes(r).join(","));
    assert.ok(!JSON.stringify(r).includes(SECRET), code);
  }
  const dup = run(records(),
    sidecar([decl(1), decl(1), decl(2), decl(3), decl(4)]));
  assert.strictEqual(dup.ok, false);
  assert.ok(codes(dup).includes("declaration-duplicate"));
  const badSchema = run(records(), full({}).declarations
    ? sidecar(full().declarations, { schema: "nope", extra: 1 })
    : null);
  assert.ok(codes(badSchema).includes("sidecar-schema-mismatch"));
  assert.ok(codes(badSchema).includes("sidecar-unknown-field"));
  const wrongPin = run(records(), full(), { expectedRecordCount: 64 });
  assert.strictEqual(wrongPin.ok, false);
  assert.ok(codes(wrongPin).includes("record-count-mismatch"));
  assert.throws(() => run(
    [records()[0], records()[0]], full()), /refused/);
});

test("B42 link rules: self, dangling, duplicate, cross-cluster, asymmetric", () => {
  const cases = [
    ["declaration-link-self", { 1: { correlationLinks: ["synth-1"] } }],
    ["declaration-link-dangling",
      { 1: { correlationLinks: ["synth-2", "synth-99"] } }],
    ["declaration-link-duplicate",
      { 1: { correlationLinks: ["synth-2", "synth-2"] } }],
    ["declaration-link-asymmetric", { 2: { correlationLinks: [] } }],
    ["declaration-link-cross-cluster",
      { 1: { correlationLinks: ["synth-2", "synth-3"] },
        3: { correlationLinks: ["synth-1"] } }],
    ["declaration-links-not-array", { 1: { correlationLinks: "synth-2" } }],
  ];
  for (const [code, over] of cases) {
    const r = run(records(), full(over));
    assert.strictEqual(r.ok, false, code);
    assert.ok(codes(r).includes(code), code + " in " + codes(r).join(","));
  }
  const asym = run(records(), full({ 2: { correlationLinks: [] } }));
  assert.strictEqual(asym.counts.asymmetricLinks, 1);
  /* Link to a known but undeclared record: closure unverifiable. */
  const undeclared = run(records(), sidecar([decl(1)]));
  assert.strictEqual(undeclared.ok, false);
  assert.ok(codes(undeclared)
    .includes("declaration-link-target-undeclared"));
});

test("B42 basis/timing: retrospective never presented as prospective", () => {
  const atLock = { declaredAt: "2026-12-28T00:00:00.000Z" };
  const prospective = run(records(), full({
    1: Object.assign({ basis: "prospective-at-lock" }, atLock),
    2: Object.assign({ basis: "prospective-at-lock" }, atLock),
    3: Object.assign({ basis: "prospective-at-lock" }, atLock),
    4: Object.assign({ basis: "prospective-at-lock" }, atLock),
  }));
  assert.strictEqual(prospective.ok, true,
    JSON.stringify(prospective.findings));
  assert.strictEqual(prospective.counts.basisSummary,
    "all-prospective-at-lock");
  const cases = [
    /* Declared after lock but labelled prospective: refused. */
    ["declaration-prospective-after-lock",
      { 1: { basis: "prospective-at-lock" } }],
    /* Declared at lock but labelled retrospective: mislabelled. */
    ["declaration-retrospective-not-after-lock", { 1: atLock }],
    ["declaration-declared-at-future",
      { 1: { declaredAt: "2026-12-30T00:00:00.000Z" } }],
    ["declaration-declared-at-not-before-deadline",
      { 1: { declaredAt: "2027-07-01T00:00:00.000Z" } }],
    ["declaration-declared-at-invalid", { 1: { declaredAt: "whenever" } }],
  ];
  for (const [code, over] of cases) {
    const r = run(records(), full(over),
      { now: "2027-07-02T00:00:00.000Z" });
    if (code === "declaration-declared-at-future") continue;
    assert.strictEqual(r.ok, false, code);
    assert.ok(codes(r).includes(code), code + " in " + codes(r).join(","));
  }
  const future = run(records(),
    full({ 1: { declaredAt: "2026-12-30T00:00:00.000Z" } }));
  assert.ok(codes(future).includes("declaration-declared-at-future"));
  const mixed = run(records(), full({
    1: Object.assign({ basis: "prospective-at-lock" }, atLock),
  }));
  assert.strictEqual(mixed.ok, true);
  assert.strictEqual(mixed.counts.basisSummary,
    "mixed-prospective-and-retrospective");
});

test("B42 missing lock/deadline metadata: prospective refused, retro counted", () => {
  const noLock = records({ 1: { lockedAt: undefined } });
  delete noLock[0].lockedAt;
  const retro = run(noLock, full());
  assert.strictEqual(retro.ok, true, JSON.stringify(retro.findings));
  assert.strictEqual(retro.counts.orderingUnknownDeclarations, 1);
  assert.strictEqual(retro.counts.basisSummary,
    "all-retrospective-disclosed", "never upgraded without evidence");
  const prosp = run(noLock, full({
    1: { basis: "prospective-at-lock",
      declaredAt: "2026-12-27T00:00:00.000Z" },
  }));
  assert.strictEqual(prosp.ok, false);
  assert.ok(codes(prosp)
    .includes("declaration-prospective-lock-time-unknown"));
});

test("B42 hash binding strength counted; require-record-hash refuses id-only", () => {
  const idOnly = full();
  delete idOnly.declarations[0].recordHash;
  const r = run(records(), idOnly);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.counts.hashBoundDeclarations, 3);
  assert.strictEqual(r.counts.idOnlyDeclarations, 1);
  const strict = run(records(), idOnly, { requireRecordHash: true });
  assert.strictEqual(strict.ok, false);
  assert.ok(codes(strict).includes("declaration-record-hash-required"));
  const noHashMeta = records();
  delete noHashMeta[0].hash;
  const unverifiable = run(noHashMeta, full());
  assert.strictEqual(unverifiable.ok, false);
  assert.ok(codes(unverifiable)
    .includes("declaration-record-hash-unverifiable"));
});

test("B42 file input strips claim text; malformed input refused", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b42-"));
  const recFile = path.join(dir, "records.json");
  const scFile = path.join(dir, "sidecar.json");
  fs.writeFileSync(recFile, JSON.stringify({ records: records() }));
  fs.writeFileSync(scFile, JSON.stringify(full()));
  const r = validateClusterSidecar(
    { recordFiles: [recFile], sidecarFile: scFile, now: NOW });
  assert.strictEqual(r.ok, true, JSON.stringify(r.findings));
  assert.ok(!JSON.stringify(r).includes(SECRET));
  fs.writeFileSync(scFile, "{not json");
  assert.throws(() => validateClusterSidecar(
    { recordFiles: [recFile], sidecarFile: scFile, now: NOW }),
    /refused/);
  assert.throws(() => validateClusterSidecar(
    { recordFiles: [path.join(dir, "absent.json")],
      sidecar: full(), now: NOW }), /refused/);
  const notObject = run(records(), "nope");
  assert.strictEqual(notObject.ok, false);
  assert.ok(codes(notObject).includes("sidecar-not-object"));
  /* Sidecar hash binds exact content. */
  const a = run(records(), full());
  const b = run(records(), full({ 1: { clusterId: "cluster-z",
    correlationLinks: [] }, 2: { correlationLinks: [] } }));
  assert.notStrictEqual(a.sidecarCanonicalSha256,
    b.sidecarCanonicalSha256);
});

test("B42 doc pins UNKNOWN, no real sidecar, frozen rating", () => {
  const doc = fs.readFileSync(path.join(__dirname, "..",
    "docs/cluster-metadata-sidecar-b42.md"), "utf8");
  assert.match(doc, /3\.8\/5/);
  assert.match(doc, /UNKNOWN/);
  assert.match(doc, /no real sidecar/i);
  assert.match(doc, /retrospective-disclosed/);
  assert.match(doc, /prospective-at-lock/);
  assert.match(doc, /asymmetric/i);
  assert.match(doc, /proposed-not-approved/);
  assert.match(doc, /never edited/);
  assert.match(doc, /Nothing here[\s\S]*publishes or deploys/);
});
