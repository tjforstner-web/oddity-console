"use strict";
/* Step 1 recon B (scope B only):
   (2) stewardship backup/quarantine restore coverage — predicate
       support for quarantine/corrupt key patterns, preview warnings
       for dotted/timestamped patterns;
   (4) legacy learning-experiment decision compatibility — exact
       pre-demotion retain/verified-improvement decisions load
       demoted to unverified wording, no data loss, no migration.
   Mechanism only: nothing here proves learning improved, publishes,
   deploys, or moves the 3.8/5 rating; the grader is untouched. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const S = require("../site/assets/stewardship.js");
const A = require("../site/assets/atomic-store.js");
const le = require("../site/assets/learning-experiment.js");
const ce = require("../site/assets/competitive-engine.js");

const NOW = "2026-12-28T18:00:00.000Z";
const LEARN_Q = "oddity-intelligence-vault-v1.quarantine.20261228120000";
const LEARN_Q2 = "oddity-learning-v1.quarantine.20261228120100.2";
const ACI_Q_TS = "apexvoidx.aci.v1.quarantine.20261228120200.10";
const NATIVE_Q = "apexvoidx.native-store.v1.corrupt.3";
const ACI_Q = "apexvoidx.aci.v1.corrupt.2";
/* The predicate stewardship-ui passes: anchored recognisers only. */
const predicate = (name) =>
  A.isKnownStoreName(name) === true || S.isQuarantineKey(name) === true;
const opts = (extra) => Object.assign(
  { allowedStoreNames: A.backupAllowlist(),
    allowedStoreNamePredicate: predicate, now: NOW }, extra || {});

function mapStorage(map, hooks) {
  hooks = hooks || {};
  return {
    getItem: (k) => {
      if (hooks.get) hooks.get(k);
      return map.has(k) ? map.get(k) : null;
    },
    setItem: (k, v) => {
      if (hooks.set) hooks.set(k, String(v));
      map.set(k, String(v));
    },
    removeItem: (k) => map.delete(k),
    key: (i) => [...map.keys()][i] ?? null,
    get length() { return map.size; },
  };
}
function quarantineBackup(extraStores) {
  return S.exportBackupFile(Object.assign({
    [LEARN_Q]: { __corruptRaw: "{corrupt vault bytes" },
    [LEARN_Q2]: { __corruptRaw: "garbage{" },
    [NATIVE_Q]: { __corruptRaw: "{native corrupt" },
    [ACI_Q]: { __corruptRaw: "{aci corrupt" },
  }, extraStores || {}), { now: NOW });
}

/* ---------- (2) pattern recognition ---------- */

test("recon-b: quarantine patterns accept producer shapes, reject lookalikes/traversal", () => {
  for (const k of [LEARN_Q, LEARN_Q2, ACI_Q_TS, NATIVE_Q, ACI_Q,
      "apexvoidx.native-store.v1.corrupt",
      "apexvoidx.native-store.v1.corrupt.100",
      "apexvoidx.aci.v1.corrupt",
      "apexvoidx.aci.v1.corrupt.100",
      "apexvoidx-ce-assessments-v1.corrupt.2",
      "apexvoidx-clr-ledger-v1-quarantine",
      "apexvoidx.aci.v1.corrupt-backup"])
    assert.equal(S.isQuarantineKey(k), true, k);
  assert.equal(S.isLearningQuarantineKey(LEARN_Q), true);
  assert.equal(S.isNativeStoreQuarantineKey(NATIVE_Q), true);
  assert.equal(S.isAciQuarantineKey(ACI_Q), true);
  assert.equal(S.isLegacyPreservationKey("apexvoidx-clr-ledger-v1-quarantine"), true);

  for (const k of [
      // numbered slots producers never create
      "apexvoidx.native-store.v1.corrupt.1",
      "apexvoidx.native-store.v1.corrupt.101",
      "apexvoidx.aci.v1.corrupt.0",
      "apexvoidx.aci.v1.corrupt.01",
      // timestamp shape is exact: 14 digits, optional positive suffix
      "oddity-intelligence-vault-v1.quarantine.2026122812000",
      "oddity-intelligence-vault-v1.quarantine.202612281200000",
      "oddity-intelligence-vault-v1.quarantine.20261228120000.0",
      "oddity-intelligence-vault-v1.quarantine.20261228120000.01",
      "oddity-intelligence-vault-v1.quarantine.abcdefghijklmn",
      "oddity-intelligence-vault-v1.quarantine.",
      // unknown bases / prefix-suffix smuggling (remote loose-prefix
      // preservation pattern deliberately not ported)
      "evil.quarantine.20261228120000",
      "oddity-intelligence-vault-v1.quarantine.20261228120000.evil",
      "xoddity-intelligence-vault-v1.quarantine.20261228120000",
      "apexvoidxXnative-storeXv1.corrupt.3", // dots are not wildcards
      "apexvoidx.native-store.v1.corrupt.3.evil",
      "apexvoidx-clr-ledger-v1-quarantine.2",
      "apexvoidx.aci.v1.corrupt-backup.2",
      // traversal / unsafe shapes
      "../" + LEARN_Q, LEARN_Q + "/../evil", "..\\" + LEARN_Q,
      "a..b", ".hidden", "trailing.", "has space", "__proto__",
      "constructor", "", null, undefined, 42, {}])
    assert.equal(S.isQuarantineKey(k), false, String(k));
  for (const k of ["../evil", "a/b", "a\\b", "__proto__", "constructor",
      "prototype", "a..b", ".x", "x.", "a b", "a\tb", ""])
    assert.equal(S.isSafeStoreName(k), false, k);
  assert.equal(S.isSafeStoreName(LEARN_Q), true);
});

test("recon-b: backup-only learning-quarantine refused by static allowlist, restored byte-exact via predicate", () => {
  const file = quarantineBackup();
  // The defect: recognised by atomic, absent from the static list.
  assert.equal(A.isKnownStoreName(LEARN_Q), true);
  assert.equal(A.backupAllowlist().includes(LEARN_Q), false);
  assert.throws(() => S.inspectBackupFile(file.content,
    { allowedStoreNames: A.backupAllowlist(), now: NOW }),
    /unknown store name/);

  const preview = S.inspectBackupFile(file.content, opts());
  assert.deepEqual(preview.stores.map((s) => s.name).sort(),
    [ACI_Q, LEARN_Q, LEARN_Q2, NATIVE_Q].sort());
  const warnings = preview.warnings.join("\n");
  assert.match(warnings, /learning quarantine evidence/);
  assert.match(warnings, /native-store quarantine evidence/);
  assert.match(warnings, /ACI quarantine evidence/);

  const fresh = new Map();
  const restored = S.restoreBackupToStorage(
    mapStorage(fresh), file.content, opts({ ownerApproved: true }));
  assert.equal(restored.status, "restored");
  assert.equal(fresh.get(LEARN_Q), "{corrupt vault bytes");
  assert.equal(fresh.get(LEARN_Q2), "garbage{");
  assert.equal(fresh.get(NATIVE_Q), "{native corrupt");
  assert.equal(fresh.get(ACI_Q), "{aci corrupt");

  // Predicate-only (no static array) also works; array-only still
  // restores statically-listed numbered slots (back-compat).
  const planned = S.restoreBackupFile(file.content, {},
    { ownerApproved: true, allowedStoreNamePredicate: predicate, now: NOW });
  assert.ok(planned.writes.some((w) => w.key === LEARN_Q &&
    w.value === "{corrupt vault bytes"));
  const nativeOnly = S.exportBackupFile(
    { [NATIVE_Q]: { __corruptRaw: "x{" } }, { now: NOW });
  assert.equal(S.inspectBackupFile(nativeOnly.content,
    { allowedStoreNames: A.backupAllowlist(), now: NOW })
    .stores[0].name, NATIVE_Q);
});

test("recon-b: preview warnings label parseable dotted/timestamped quarantine, not implausible shape", () => {
  const file = S.exportBackupFile({
    [LEARN_Q]: { tampered: true },
    [NATIVE_Q]: [1, 2],
    [ACI_Q]: "scalar-evidence",
    "apexvoidx-clr-ledger-v1-quarantine": { old: true },
  }, { now: NOW });
  const warnings = S.inspectBackupFile(file.content, opts())
    .warnings.join("\n");
  assert.match(warnings, new RegExp(
    LEARN_Q.replace(/\./g, "\\.") +
    " is a learning quarantine key holding parseable object"));
  assert.match(warnings, /native-store quarantine key holding parseable array/);
  assert.match(warnings, /ACI quarantine key holding parseable scalar/);
  assert.match(warnings, /legacy quarantine key holding parseable object/);
  assert.doesNotMatch(warnings, /shape implausible/);
});

test("recon-b: predicate fails closed — unknown, traversal, throwing, truthy, non-function", () => {
  const unknown = S.exportBackupFile(
    { "evil-store-v1": [1] }, { now: NOW });
  assert.throws(() => S.inspectBackupFile(unknown.content, opts()),
    /unknown store name.*evil-store-v1/);
  // Even a permissive predicate cannot allow traversal/proto names.
  // (Forged hash-valid files: export itself cannot represent a
  // "__proto__" store name, so build the file bytes directly.)
  const forgeHash = (s) => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
      Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
      Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") +
      (h1 >>> 0).toString(16).padStart(8, "0"); };
  const forgeCanon = (v) => Array.isArray(v)
    ? "[" + v.map(forgeCanon).join(",") + "]"
    : v && typeof v === "object"
      ? "{" + Object.keys(v).sort().map((k) =>
          JSON.stringify(k) + ":" + forgeCanon(v[k])).join(",") + "}"
      : JSON.stringify(v);
  for (const bad of ["../evil", "a/b", "__proto__", "a..b"]) {
    const stores = JSON.parse("{" + JSON.stringify(bad) + ":[1]}");
    const manifest = JSON.parse("{" + JSON.stringify(bad) +
      ":{\"count\":1,\"hash\":" +
      JSON.stringify(forgeHash(forgeCanon([1]))) + "}}");
    const content = JSON.stringify({ version: S.VERSION, createdAt: NOW,
      manifest, stores,
      integrity: forgeHash(forgeCanon({ createdAt: NOW, manifest })) });
    // "__proto__" is refused even earlier, at parse; the rest at
    // the allowlist gate. Either way: refused, never restored.
    assert.throws(() => S.inspectBackupFile(content,
      { allowedStoreNamePredicate: () => true, now: NOW }),
      /unknown store name|backup file refused/, bad);
  }
  const file = quarantineBackup();
  assert.throws(() => S.inspectBackupFile(file.content,
    { allowedStoreNamePredicate: () => { throw new Error("boom"); },
      now: NOW }), /allowedStoreNamePredicate failed.*failing closed/);
  assert.throws(() => S.inspectBackupFile(file.content,
    { allowedStoreNamePredicate: () => "yes", now: NOW }),
    /unknown store name/);
  assert.throws(() => S.inspectBackupFile(file.content,
    { allowedStoreNamePredicate: "isQuarantineKey", now: NOW }),
    /allowedStoreNamePredicate must be a function/);
  assert.throws(() => S.inspectBackupFile(file.content,
    { allowedStoreNames: [], now: NOW }),
    /allowedStoreNames must be a non-empty array/);

  // Failure injection: throwing predicate on restore writes nothing.
  const live = new Map([["oddity-learning-v1", "[]"]]);
  assert.throws(() => S.restoreBackupToStorage(mapStorage(live),
    file.content, { ownerApproved: true, now: NOW,
      allowedStoreNamePredicate: () => { throw new Error("down"); } }),
    /failing closed/);
  assert.deepEqual([...live.entries()], [["oddity-learning-v1", "[]"]]);
});

test("recon-b: recorded-absent quarantine key deletes via predicate; unknown absence refused", () => {
  const backup = S.createBackup({ "oddity-learning-v1": [] },
    { now: NOW, absentStores: [LEARN_Q] });
  const file = S.serializeBackupFile(backup);
  assert.throws(() => S.inspectBackupFile(file.content,
    { allowedStoreNames: A.backupAllowlist(), now: NOW }),
    /unknown store name/);
  const preview = S.inspectBackupFile(file.content, opts());
  assert.deepEqual(preview.absentStores, [LEARN_Q]);
  assert.match(preview.warnings.join("\n"),
    /recorded absent.*DELETES live/);

  const live = new Map([[LEARN_Q, "old corrupt"], ["oddity-learning-v1", "[1]"]]);
  const restored = S.restoreBackupToStorage(
    mapStorage(live), file.content, opts({ ownerApproved: true }));
  assert.equal(restored.status, "restored");
  assert.equal(live.has(LEARN_Q), false);
  assert.equal(live.get("oddity-learning-v1"), "[]");

  const evilAbsent = S.serializeBackupFile(S.createBackup(
    { "oddity-learning-v1": [] }, { now: NOW, absentStores: ["../evil"] }));
  assert.throws(() => S.inspectBackupFile(evilAbsent.content,
    { allowedStoreNamePredicate: () => true, now: NOW }),
    /unknown store name/);
});

test("recon-b: rollback of a quarantine overwrite restores original bytes via predicate threading", () => {
  const file = quarantineBackup();
  const live = new Map([[LEARN_Q, "ORIGINAL corrupt bytes"]]);
  const restored = S.restoreBackupToStorage(
    mapStorage(live), file.content, opts({ ownerApproved: true }));
  assert.equal(restored.status, "restored");
  assert.equal(live.get(LEARN_Q), "{corrupt vault bytes");
  assert.ok(restored.rollbackFile, "rollback offered");
  // The rollback file itself contains the backup-only key: it must
  // preview and restore through the same predicate path.
  const back = S.restoreBackupToStorage(mapStorage(live),
    restored.rollbackFile.content, opts({ ownerApproved: true }));
  assert.equal(back.status, "restored");
  assert.equal(live.get(LEARN_Q), "ORIGINAL corrupt bytes");
  assert.equal(live.has(LEARN_Q2), false,
    "rollback removes quarantine keys the restore created");
});

test("recon-b: unreadable live quarantine key refuses pre-write, nothing overwritten", () => {
  const file = quarantineBackup({ "oddity-learning-v1": [{ id: 1 }] });
  const live = new Map([[LEARN_Q, "live corrupt"],
    ["oddity-learning-v1", "[]"]]);
  const storage = mapStorage(live, { get: (k) => {
    if (k === LEARN_Q) throw new Error("read denied");
  } });
  assert.throws(() => S.restoreBackupToStorage(storage, file.content,
    opts({ ownerApproved: true })), /could not be read/);
  assert.equal(live.get("oddity-learning-v1"), "[]");
  assert.equal(live.get(LEARN_Q), "live corrupt");
});

test("recon-b: stewardship-ui passes anchored predicate, keeps static allowlist", () => {
  const ui = fs.readFileSync(path.join(__dirname,
    "../site/assets/stewardship-ui.js"), "utf8");
  assert.match(ui, /backupAllowlist\(\)/);
  assert.match(ui, /allowedStoreNamePredicate/);
  assert.match(ui, /isKnownStoreName\(name\) === true/);
  assert.match(ui, /isQuarantineKey\(name\) === true/);
  assert.match(ui, /inspectBackupFile\(content,\s*restoreOpts\(\)\)/);
  assert.match(ui, /restoreOpts\(\{ ownerApproved: true \}\)/);
});

/* ---------- (4) legacy experiment decisions ---------- */

function clock(startIso) {
  let t = Date.parse(startIso || "2026-12-27T01:00:00Z");
  return () => { const v = new Date(t).toISOString(); t += 60000; return v; };
}
function spec(over) {
  return Object.assign({
    id: "exp-1",
    hypothesis: "Candidate lesson retrieval improves held-out action choice",
    candidateId: "candidate-v2",
    frozenBaselineId: "fixed-policy-v1",
    comparators: {
      fixed: { id: "fixed-policy-v1",
        description: "Frozen fixed policy, no learned strategies" },
      sham: { id: "sham-deranged-v1",
        description: "Deranged-retrieval sham arm",
        method: "deterministic case-id-hash derangement, sealed seeds" },
    },
    heldOutCaseIds: Array.from({ length: 10 }, (_, i) => "held-" + i),
    trainingCaseIds: ["train-0"],
    burnedCaseIds: ["burned-0"],
    successBar: { metric: "correct-cases", minCases: 8,
      minMarginVsFixed: 2, minMarginVsSham: 2 },
    multiplicity: { note: "single candidate, first attempt on this holdout",
      candidatesTested: 1, priorAttempts: 0 },
    dataKind: "real",
  }, over || {});
}
function rows(candidate, fixed, sham) {
  return Array.from({ length: 10 }, (_, i) => ({
    caseId: "held-" + i, candidateCorrect: i < candidate,
    fixedCorrect: i < fixed, shamCorrect: i < sham,
  }));
}
function decided(over, kind, resultRows) {
  const h = le.createHarness({ now: clock() });
  h.registerExperiment(spec(over));
  const decision = h.recordResults("exp-1",
    { dataKind: kind || "real", cases: resultRows || rows(9, 5, 5) });
  return { h, decision, serialized: h.serialize() };
}
function resign(env) {
  delete env.integrityHash;
  env.integrityHash = ce.sha256Hex(
    le.VERSION + ":store:" + le.canonical(env));
  return JSON.stringify(env);
}
/* Exact pre-demotion shape, derived from the current decision the
   way the old computeDecision emitted it. */
function toLegacy(decision) {
  const d = JSON.parse(JSON.stringify(decision));
  const barMetReal = d.barMet && d.dataKind === "real";
  delete d.evidenceClass; delete d.provenance;
  delete d.suppliedLabels; delete d.evidenceLabel;
  d.decision = barMetReal ? "retain" : "reject";
  d.status = barMetReal ? "verified-improvement"
    : d.barMet ? d.dataKind + "-bar-met-not-verified" : "not-verified";
  d.verifiedImprovement = barMetReal;
  if (barMetReal) d.reasons = d.reasons.filter((r) =>
    !/supplied correctness labels/.test(r));
  const bar = d.effectiveBar;
  d.rule = "retain only if real results on exactly the sealed " +
    "held-out set (n>=" + bar.minCases + ") beat fixed by >=" +
    bar.minMarginVsFixed + " and sham by >=" + bar.minMarginVsSham +
    " correct case(s) (pre-registered margins plus multiplicity " +
    "adjustment " + bar.multiplicityAdjustmentCases + ")";
  return d;
}
function legacyStore(serialized, mutateLegacy) {
  const env = JSON.parse(serialized);
  env.entries[0].decision = toLegacy(env.entries[0].decision);
  if (mutateLegacy) mutateLegacy(env.entries[0].decision, env);
  return resign(env);
}
const reload = (serialized) =>
  le.createHarness({ now: clock("2026-12-28T03:00:00Z"), serialized });

test("recon-b: legacy retain/verified-improvement loads demoted, no data loss", () => {
  const { decision, serialized } = decided();
  const legacy = legacyStore(serialized);
  assert.match(legacy, /"verified-improvement"/);
  const h = reload(legacy);
  const view = h.getExperiment("exp-1");
  assert.equal(view.status, "decided");
  assert.deepEqual(view.decision, decision,
    "demoted decision is exactly the current unverified decision");
  assert.equal(view.decision.decision, "retain-unverified-supplied-labels");
  assert.equal(view.decision.status, "caller-asserted-bar-met-unverified");
  assert.equal(view.decision.verifiedImprovement, false);
  assert.equal(view.decision.evidenceClass, "caller-asserted");
  assert.match(view.decision.evidenceLabel, /unverified/);
  // Registration + results preserved; results-once still enforced.
  assert.equal(view.results.n, 10);
  assert.equal(view.results.resultsHash, decision.resultsHash);
  assert.equal(le.verifyRegistration(view.registration), true);
  assert.throws(() => h.recordResults("exp-1",
    { dataKind: "real", cases: rows(10, 0, 0) }),
    /already has recorded results/);
  // Serialize emits current shape; that round-trips byte-stable.
  const reserialized = h.serialize();
  assert.doesNotMatch(reserialized, /"verified-improvement"/);
  assert.equal(reload(reserialized).serialize(), reserialized);
  assert.equal(reserialized, serialized,
    "demoted store equals the store current code would have written");
});

test("recon-b: legacy reject / synthetic / mixed / multiplicity decisions load demoted", () => {
  const cases = [
    decided({}, "real", rows(6, 5, 5)),                    // reject
    decided({ dataKind: "synthetic" }, "synthetic", rows(10, 0, 0)),
    decided({ dataKind: "mixed" }, "mixed", rows(10, 0, 0)),
    decided({ multiplicity: { note: "four candidates, one prior attempt",
      candidatesTested: 4, priorAttempts: 1 } }, "real", rows(10, 0, 0)),
  ];
  for (const { decision, serialized } of cases) {
    const h = reload(legacyStore(serialized));
    assert.deepEqual(h.getExperiment("exp-1").decision, decision);
    assert.equal(h.getExperiment("exp-1").decision.verifiedImprovement,
      false);
    assert.equal(h.serialize(), serialized);
  }
});

test("recon-b: mixed legacy + current + registered entries load together; deserialize atomic", () => {
  const a = decided();
  const h = le.createHarness({ now: clock() });
  h.registerExperiment(spec({ id: "exp-2" }));
  const env = JSON.parse(a.serialized);
  env.entries[0].decision = toLegacy(env.entries[0].decision);
  env.entries.push(JSON.parse(h.serialize()).entries[0]);
  const legacy = resign(env);
  const empty = le.createHarness({ now: clock() });
  assert.equal(empty.deserialize(legacy), 2);
  assert.equal(empty.getExperiment("exp-1").decision.status,
    "caller-asserted-bar-met-unverified");
  assert.equal(empty.getExperiment("exp-2").status, "registered");
  assert.throws(() => empty.deserialize(legacy), /already holds/);

  // Failure injection: one tampered entry refuses the whole store
  // and leaves the receiving harness untouched.
  const tampered = JSON.parse(legacy);
  tampered.entries[1].registration.hypothesis = "Edited hypothesis text here";
  const victim = le.createHarness({ now: clock() });
  assert.throws(() => victim.deserialize(resign(tampered)),
    /persisted store refused/);
  assert.deepEqual(victim.listExperiments(), []);
});

test("recon-b: near-legacy tampering still refused whole (resigned hashes)", () => {
  const { serialized } = decided();
  const synth = decided({ dataKind: "synthetic" }, "synthetic",
    rows(10, 0, 0));
  const reject = decided({}, "real", rows(6, 5, 5));
  const mutations = [
    ["legacy + extra field", serialized, (d) => { d.note = "trust me"; }],
    ["legacy missing a field", serialized, (d) => { delete d.barMet; }],
    ["legacy hybrid honesty field", serialized,
      (d) => { d.evidenceClass = "caller-asserted"; }],
    ["legacy margin restated", serialized,
      (d) => { d.marginVsFixed += 1; }],
    ["legacy reason edited", serialized,
      (d) => { d.reasons = ["verified by hand"]; }],
    ["legacy rule edited", serialized,
      (d) => { d.rule = "retain always"; }],
    ["legacy decidedAt moved", serialized,
      (d) => { d.decidedAt = "2026-12-27T09:00:00.000Z"; }],
    ["legacy verified flipped off", serialized,
      (d) => { d.verifiedImprovement = false; }],
    ["legacy decision flipped", serialized,
      (d) => { d.decision = "reject"; }],
    ["current wording but verified true", serialized, (d) => {
      const cur = decided().decision;
      Object.assign(d, cur, { verifiedImprovement: true });
    }],
    ["synthetic legacy relabelled verified", synth.serialized, (d) => {
      d.decision = "retain"; d.status = "verified-improvement";
      d.verifiedImprovement = true; d.dataKind = "real";
      d.syntheticLabel = null;
    }],
    ["reject legacy upgraded to retain", reject.serialized, (d) => {
      d.decision = "retain"; d.status = "verified-improvement";
      d.verifiedImprovement = true;
    }],
  ];
  for (const [name, base, mutate] of mutations)
    assert.throws(() => reload(legacyStore(base, mutate)),
      /persisted store refused:.*decision recomputed/, name);
});
