/* Mission006 workstream D — vault import integrity.
   Imported records are untrusted: grader-shaped checks with a
   required base, originalScore === score, semantic-duplicate
   fingerprinting, full idempotent conflict preservation,
   claimRecord/history bounds, weights/events never adopted
   (calibration only as recomputed from records), atomic-ish
   snapshot rollback, and corrupt-existing quarantine.
   Grader frozen: known grade outputs asserted unchanged. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const store = new Map();
let failPredicate = null;
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => {
    if (failPredicate && failPredicate(k)) throw new Error("injected write failure: " + k);
    store.set(k, String(v));
  },
  removeItem: (k) => store.delete(k),
};
const grader = require("../site/assets/grader.js");
const ef = require("../site/assets/evidence-foundation.js");
const learning = require("../site/assets/learning.js");

const VAULT_KEY = "oddity-intelligence-vault-v1";
const LEARN_KEY = "oddity-learning-v1";
const ACI_KEY = "apexvoidx.aci.v1";

function reset() {
  store.clear();
  /* Test reset removes the append-only journal along with the projections. */
  store.delete("apexvoidx-vault-event-log-v1");
  failPredicate = null;
  delete global.ApexACI;
  global.OddityGrader = grader;
  global.ApexEvidenceFoundation = ef;
}

/* A grader-shaped record exactly as the Scanner files it. */
function validEntry(over) {
  const claim = (over && over.claim) || "Water boils at 100C at sea level";
  const graded = grader.grade({ claim, subject: "news", source: "reporting",
    corroboration: 1, extraordinary: "ordinary", flags: [] }, null);
  return Object.assign({
    id: "e1", claim, subject: "news", score: graded.score, band: graded.band,
    checks: graded.checks, filedAt: "2026-12-20T00:00:00.000Z",
    outcome: null, originalScore: graded.score,
    history: [{ type: "filed", at: "2026-12-20T00:00:00.000Z",
                score: graded.score, system: "claim" }],
  }, over || {});
}
function payload(vault, extra) {
  return Object.assign({ schemaVersion: 1, vault, learning: null }, extra || {});
}

test("grader frozen: known outputs unchanged", () => {
  assert.strictEqual(grader.grade({ claim: "x", subject: "news",
    source: "reporting", corroboration: 0, flags: [] }).score, 52);
  assert.strictEqual(validEntry().score, 66);
  assert.strictEqual(validEntry().band, "Leaning true");
});

test("valid import, then idempotent re-import (no new history)", () => {
  reset();
  const p = payload([validEntry()]);
  const first = learning.importState(structuredClone(p));
  assert.strictEqual(first.added, 1);
  assert.strictEqual(first.duplicates, 0);
  const afterFirst = store.get(VAULT_KEY);
  const second = learning.importState(structuredClone(p));
  assert.strictEqual(second.added, 0);
  assert.strictEqual(second.duplicates, 1);
  assert.strictEqual(second.conflicts.length, 0);
  assert.strictEqual(store.get(VAULT_KEY), afterFirst);
  // Payload objects are never mutated by import.
  const untouched = payload([validEntry({ id: "e2" })]);
  const snapshot = structuredClone(untouched);
  learning.importState(untouched);
  assert.deepStrictEqual(untouched, snapshot);
});

test("originalScore must equal score within 2-98", () => {
  reset();
  for (const bad of [98, 2, 0, 99, 66.5, "66", null]) {
    const e = validEntry({ originalScore: bad });
    assert.throws(() => learning.importState(payload([e])),
      /originalScore must equal score/, String(bad));
  }
  assert.strictEqual(learning.vault().length, 0);
  // Absent originalScore is normalized to the score, not trusted blind.
  const e = validEntry(); delete e.originalScore;
  learning.importState(payload([e]));
  assert.strictEqual(learning.vault()[0].originalScore, 66);
});

test("base check required; exactly one source/corr; sum and band enforced", () => {
  reset();
  const noChecks = validEntry({ checks: [] });
  assert.throws(() => learning.importState(payload([noChecks])),
    /structural integrity/);
  const noBase = validEntry();
  noBase.checks = noBase.checks.filter((c) => !c.base);
  noBase.score = noBase.checks.reduce((a, c) => a + c.points, 0);
  noBase.originalScore = noBase.score; noBase.band = grader.band(noBase.score);
  assert.throws(() => learning.importState(payload([noBase])),
    /exactly one base check/);
  const twoBase = validEntry();
  twoBase.checks = twoBase.checks.concat([{ key: "base:news", label: "again", points: 0, base: true }]);
  assert.throws(() => learning.importState(payload([twoBase])),
    /duplicate check keys|exactly one base check/);
  const wrongPrior = validEntry();
  wrongPrior.checks[0] = { ...wrongPrior.checks[0], points: 55 };
  wrongPrior.score += 5; wrongPrior.originalScore = wrongPrior.score;
  wrongPrior.band = grader.band(wrongPrior.score);
  assert.throws(() => learning.importState(payload([wrongPrior])),
    /base points do not match the grader prior/);
  const wrongBand = validEntry({ band: "Likely true" });
  assert.throws(() => learning.importState(payload([wrongBand])),
    /band inconsistent with score/);
  const wrongSum = validEntry({ score: 70, originalScore: 70, band: grader.band(70) });
  assert.throws(() => learning.importState(payload([wrongSum])),
    /do not sum to the score/);
  const tamperedSource = validEntry();
  tamperedSource.checks = tamperedSource.checks.map((c) =>
    c.key === "source:reporting" ? { ...c, points: 22 } : c);
  tamperedSource.score += 12; tamperedSource.originalScore = tamperedSource.score;
  tamperedSource.band = grader.band(tamperedSource.score);
  assert.throws(() => learning.importState(payload([tamperedSource])),
    /source check points/);
  const unknownKey = validEntry();
  unknownKey.checks = unknownKey.checks.concat([{ key: "vibes", label: "v", points: 0 }]);
  assert.throws(() => learning.importState(payload([unknownKey])),
    /unknown check key/);
  const noCorr = validEntry();
  noCorr.checks = noCorr.checks.filter((c) => c.key !== "corr:1");
  noCorr.score -= 6; noCorr.originalScore = noCorr.score;
  noCorr.band = grader.band(noCorr.score);
  assert.throws(() => learning.importState(payload([noCorr])),
    /exactly one corroboration check/);
  assert.strictEqual(learning.vault().length, 0);
});

test("grader clamp check imports; fake clamp rejected", () => {
  reset();
  const graded = grader.grade({ claim: "x", subject: "science", source: "primary",
    corroboration: 3, extraordinary: "ordinary", flags: ["dated", "falsifiable"] }, null);
  assert.strictEqual(graded.score, 98);
  const e = { id: "clamp1", claim: "x", subject: "science", score: 98,
    band: graded.band, checks: graded.checks, outcome: null,
    filedAt: "2026-12-20T00:00:00.000Z", originalScore: 98, history: [] };
  assert.strictEqual(learning.importState(payload([e])).added, 1);
  const fake = validEntry({ id: "clamp2" });
  fake.checks = fake.checks.concat([{ label: "Score held inside 2–98 — never absolute certainty", points: 0 }]);
  assert.throws(() => learning.importState(payload([fake])),
    /clamp check does not explain/);
});

test("structural fallback without grader: shape/sum/band still enforced", () => {
  reset();
  delete global.OddityGrader;
  try {
    assert.strictEqual(learning.importState(payload([validEntry()])).added, 1);
    const wrongBand = validEntry({ id: "s2", band: "Likely false" });
    assert.throws(() => learning.importState(payload([wrongBand])),
      /band inconsistent/);
    const baseOutOfRange = validEntry({ id: "s3" });
    baseOutOfRange.checks[0] = { ...baseOutOfRange.checks[0], points: 90 };
    baseOutOfRange.score += 40; baseOutOfRange.originalScore = baseOutOfRange.score;
    baseOutOfRange.band = "Likely true";
    assert.throws(() => learning.importState(payload([baseOutOfRange])),
      /base points do not match the grader prior|score outside/);
    const noBase = validEntry({ id: "s4", checks: [] });
    assert.throws(() => learning.importState(payload([noBase])),
      /structural integrity/);
  } finally {
    global.OddityGrader = grader;
  }
});

test("semantic duplicate fingerprint: different id, normalized claim", () => {
  reset();
  const a = validEntry({ id: "a" });
  const b = validEntry({ id: "b", claim: "  water boils at 100C at sea level. " });
  const res = learning.importState(payload([a, b]));
  assert.strictEqual(res.added, 1);
  assert.strictEqual(res.duplicates, 1);
  assert.strictEqual(learning.vault().length, 1);
  // Re-import under yet another id is still a duplicate.
  const c = validEntry({ id: "c" });
  const res2 = learning.importState(payload([c]));
  assert.strictEqual(res2.added, 0);
  assert.strictEqual(res2.duplicates, 1);
  // Same claim re-filed at a different time is a new verdict.
  const d = validEntry({ id: "d", filedAt: "2026-12-21T00:00:00.000Z" });
  assert.strictEqual(learning.importState(payload([d])).added, 1);
  // Stripping filedAt cannot smuggle a duplicate past the fingerprint.
  const e = validEntry({ id: "e" }); delete e.filedAt;
  const res3 = learning.importState(payload([e]));
  assert.strictEqual(res3.added, 0);
  assert.strictEqual(res3.duplicates, 1);
});

test("divergent semantic duplicate becomes a preserved conflict, not a record", () => {
  reset();
  learning.importState(payload([validEntry({ id: "a" })]));
  const divergent = validEntry({ id: "b", outcome: true,
    resolvedAt: "2026-12-22T00:00:00.000Z" });
  const res = learning.importState(payload([divergent]));
  assert.strictEqual(res.added, 0);
  assert.strictEqual(res.conflicts.length, 1);
  assert.strictEqual(res.conflicts[0].matchedByIdentity, true);
  assert.strictEqual(res.conflicts[0].matchedId, "a");
  const entry = learning.vault().find((x) => x.id === "a");
  assert.strictEqual(entry.outcome, null); // existing kept
  const preserved = entry.history.find((h) => h.type === "import-conflict");
  assert.deepStrictEqual(preserved.incoming, divergent); // full record
});

test("conflict preservation is full and idempotent; checks-only divergence counts", () => {
  reset();
  const original = validEntry({ id: "a" });
  learning.importState(payload([original]));
  const tampered = validEntry({ id: "a", outcome: true,
    claimRecord: ef.createClaimRecord({ claim: original.claim,
      assertedCorroboration: 1,
      investigation: { searched: false, counterSearched: false } }),
    history: [{ type: "filed", at: "2026-12-20T00:00:00.000Z", score: 66 },
              { type: "outcome", at: "2026-12-22T00:00:00.000Z",
                from: null, to: true, scoreAtMarking: 66 }] });
  const res = learning.importState(payload([structuredClone(tampered)]));
  assert.strictEqual(res.conflicts.length, 1);
  assert.strictEqual(res.conflicts[0].alreadyPreserved, false);
  let entry = learning.vault().find((x) => x.id === "a");
  assert.strictEqual(entry.outcome, null);
  assert.strictEqual(entry.claimRecord, undefined);
  const preserved = entry.history.filter((h) => h.type === "import-conflict");
  assert.strictEqual(preserved.length, 1);
  assert.deepStrictEqual(preserved[0].incoming, tampered);
  const historyLength = entry.history.length;
  // Same divergent copy again: reported, but history does not grow.
  const res2 = learning.importState(payload([structuredClone(tampered)]));
  assert.strictEqual(res2.conflicts.length, 1);
  assert.strictEqual(res2.conflicts[0].alreadyPreserved, true);
  entry = learning.vault().find((x) => x.id === "a");
  assert.strictEqual(entry.history.length, historyLength);
  // Checks-only divergence (same claim/score/outcome) is a conflict too:
  // a different grader-shaped check set summing to the same 66
  // (science 55, social -6, corr:3 +17). A learned check can no
  // longer be used for this — it is rejected on import (below).
  const checksOnly = validEntry({ id: "a", subject: "science" });
  checksOnly.checks = grader.grade({ claim: checksOnly.claim,
    subject: "science", source: "social", corroboration: 3,
    extraordinary: "ordinary", flags: [] }, null).checks;
  assert.strictEqual(checksOnly.checks.reduce((a, c) => a + c.points, 0), 66);
  const res3 = learning.importState(payload([checksOnly]));
  assert.strictEqual(res3.conflicts.length, 1);
  assert.strictEqual(res3.added, 0);
});

test("claimRecord validation and bounds", () => {
  reset();
  const good = validEntry({ id: "cr1" });
  good.claimRecord = ef.createClaimRecord({ claim: good.claim,
    assertedCorroboration: 1,
    investigation: { searched: false, counterSearched: false } });
  assert.strictEqual(learning.importState(payload([good])).added, 1);

  const mismatch = validEntry({ id: "cr2" });
  mismatch.claimRecord = ef.createClaimRecord({ claim: "A different claim entirely" });
  assert.throws(() => learning.importState(payload([mismatch])),
    /claimRecord claim does not match/);

  const tamperedState = validEntry({ id: "cr3" });
  tamperedState.claimRecord = ef.createClaimRecord({ claim: tamperedState.claim });
  tamperedState.claimRecord.evidenceState = "supported";
  assert.throws(() => learning.importState(payload([tamperedState])),
    /claimRecord/);

  const oversized = validEntry({ id: "cr4" });
  oversized.claimRecord = ef.createClaimRecord({ claim: oversized.claim });
  oversized.claimRecord.sources = Array.from({ length: 51 },
    (_, i) => ({ id: "s" + i, url: "https://x.example/" + i }));
  assert.throws(() => learning.importState(payload([oversized])),
    /claimRecord sources out of bounds/);

  const badCorroboration = validEntry({ id: "cr5" });
  badCorroboration.claimRecord = ef.createClaimRecord({ claim: badCorroboration.claim });
  badCorroboration.claimRecord.assertedCorroboration = 99;
  assert.throws(() => learning.importState(payload([badCorroboration])),
    /assertedCorroboration out of bounds/);
});

test("history and record bounds", () => {
  reset();
  const cases = [
    [{ history: "nope" }, /history must be a list/],
    [{ history: Array.from({ length: 1001 }, () => ({ type: "filed" })) },
     /history must be a list/],
    [{ history: [{ type: "filed", at: "not-a-date" }] }, /timestamp invalid/],
    [{ history: [{ type: "outcome", from: "yes", to: true }] },
     /outcome field malformed/],
    [{ history: [{ type: "regrade", fromScore: 66, toScore: 999 }] },
     /score field out of bounds/],
    [{ currentScore: 999 }, /currentScore outside/],
    [{ currentScore: 30, currentBand: "Likely true" },
     /currentBand inconsistent/],
    [{ filedAt: "2999-01-01T00:00:00.000Z" }, /filedAt invalid/],
    [{ claim: "x".repeat(20001) }, /claim malformed/],
  ];
  cases.forEach(([over, pattern], i) => {
    assert.throws(() => learning.importState(payload([validEntry({ id: "h" + i, ...over })])),
      pattern, JSON.stringify(Object.keys(over)));
  });
  // Prototype-polluting keys anywhere in the record are rejected.
  const poisoned = JSON.parse(JSON.stringify(validEntry({ id: "hp" })));
  poisoned.decision = JSON.parse('{"evidence":[],"policyVersions":{},"__proto__":{"polluted":true}}');
  assert.throws(() => learning.importState(payload([poisoned])),
    /dangerous keys/);
  assert.strictEqual({}.polluted, undefined);
  assert.throws(() => learning.importState(
    { schemaVersion: 1, vault: Array(10001).fill(null), learning: null }),
    /too many records/);
  assert.strictEqual(learning.vault().length, 0);
});

test("weights/events never adopted; calibration only as recomputed", () => {
  reset();
  const resolved = validEntry({ id: "w1", outcome: true,
    resolvedAt: "2026-12-22T00:00:00.000Z" });
  const p = payload([resolved], { learning: {
    weights: { "corr:1": 12, "source:reporting": -12 },
    resolved: 1, brierSum: 0.1156, events: 999 } });
  const res = learning.importState(p);
  assert.strictEqual(res.adoptedLearning, true);
  assert.strictEqual(res.weightsAdopted, false);
  assert.strictEqual(res.eventsAdopted, false);
  const cal = learning.calibration();
  assert.deepStrictEqual(cal.weights, {});
  assert.strictEqual(cal.events, 0);
  assert.strictEqual(cal.resolved, 1);
  assert.strictEqual(cal.brier, 0.116); // (1-0.66)^2 recomputed
  // Fabricated calibration with no resolved records adopts nothing.
  reset();
  const fab = payload([validEntry()], { learning: {
    weights: { "corr:1": 12 }, resolved: 100, brierSum: 0, events: 100 } });
  assert.strictEqual(learning.importState(fab).adoptedLearning, false);
  assert.strictEqual(store.has(LEARN_KEY), false);
  // A device with its own learning history is never overwritten.
  reset();
  store.set(LEARN_KEY, JSON.stringify(
    { weights: { "corr:1": 2 }, resolved: 3, brierSum: 0.5, events: 4 }));
  const res3 = learning.importState(payload([resolved]));
  assert.strictEqual(res3.adoptedLearning, false);
  assert.strictEqual(learning.calibration().resolved, 3);
  assert.strictEqual(learning.calibration().weights["corr:1"], 2);
});

test("atomic-ish rollback: failed save restores every key", () => {
  reset();
  learning.importState(payload([validEntry({ id: "keep" })]));
  const vaultBefore = store.get(VAULT_KEY);
  // Learning write fails mid-import: vault must roll back too.
  failPredicate = (k) => k === LEARN_KEY;
  const resolved = validEntry({ id: "new1", claim: "Another claim entirely",
    outcome: false, resolvedAt: "2026-12-22T00:00:00.000Z" });
  assert.throws(() => learning.importState(payload([resolved])),
    /previous state was restored/);
  assert.strictEqual(store.get(VAULT_KEY), vaultBefore);
  assert.strictEqual(store.has(LEARN_KEY), false);
  // Vault write fails: nothing changes.
  failPredicate = (k) => k === VAULT_KEY;
  assert.throws(() => learning.importState(payload([validEntry({ id: "new2" })])),
    /previous state was restored/);
  assert.strictEqual(store.get(VAULT_KEY), vaultBefore);
  failPredicate = null;
  // ACI write fails: vault and learning roll back with it.
  global.ApexACI = { importState: () => ({ kind: "apexvoidx-aci", events: [] }) };
  failPredicate = (k) => k === ACI_KEY;
  const withAci = payload([resolved], { aci: { kind: "apexvoidx-aci" } });
  assert.throws(() => learning.importState(withAci),
    /previous state was restored/);
  assert.strictEqual(store.get(VAULT_KEY), vaultBefore);
  assert.strictEqual(store.has(LEARN_KEY), false);
  assert.strictEqual(store.has(ACI_KEY), false);
  failPredicate = null;
  delete global.ApexACI;
});

test("corrupt existing vault is quarantined, never silently overwritten", () => {
  reset();
  store.set(VAULT_KEY, "{not json at all");
  const res = learning.importState(payload([validEntry()]));
  assert.strictEqual(res.added, 1);
  assert.strictEqual(res.quarantined.length, 1);
  assert.strictEqual(store.get(res.quarantined[0]), "{not json at all");
  assert.strictEqual(learning.vault().length, 1);

  reset();
  store.set(VAULT_KEY, JSON.stringify({ not: "a list" }));
  const res2 = learning.importState(payload([validEntry()]));
  assert.strictEqual(res2.quarantined.length, 1);
  assert.strictEqual(store.get(res2.quarantined[0]),
    JSON.stringify({ not: "a list" }));

  // Duplicate ids / malformed entries in the existing vault:
  // quarantined byte-for-byte, valid unique records kept.
  reset();
  const existing = [validEntry({ id: "dup" }), validEntry({ id: "dup" }),
                    { nope: true }, validEntry({ id: "solo", claim: "Solo claim" })];
  store.set(VAULT_KEY, JSON.stringify(existing));
  const res3 = learning.importState(payload([validEntry({ id: "fresh",
    claim: "Fresh claim" })]));
  assert.strictEqual(res3.quarantined.length, 1);
  assert.strictEqual(store.get(res3.quarantined[0]), JSON.stringify(existing));
  assert.strictEqual(res3.droppedExistingInvalid, 2);
  assert.deepStrictEqual(learning.vault().map((e) => e.id).sort(),
    ["dup", "fresh", "solo"]);

  // If quarantine itself cannot be written, import aborts untouched.
  reset();
  store.set(VAULT_KEY, "{corrupt");
  failPredicate = (k) => k.includes(".quarantine.");
  assert.throws(() => learning.importState(payload([validEntry()])),
    /could not be quarantined/);
  assert.strictEqual(store.get(VAULT_KEY), "{corrupt");
  failPredicate = null;
});

test("corrupt existing learning state quarantined before calibration adoption", () => {
  reset();
  store.set(LEARN_KEY, "garbage{");
  const resolved = validEntry({ outcome: true,
    resolvedAt: "2026-12-22T00:00:00.000Z" });
  const res = learning.importState(payload([resolved]));
  assert.strictEqual(res.adoptedLearning, true);
  assert.strictEqual(res.quarantined.length, 1);
  assert.strictEqual(store.get(res.quarantined[0]), "garbage{");
  assert.strictEqual(learning.calibration().resolved, 1);
});

test("recomputeClickCalibration: bounds, originalScore, dedupe", () => {
  const a = validEntry({ id: "a", outcome: true });
  const dupId = validEntry({ id: "a", outcome: true });
  const dupIdentity = validEntry({ id: "b", outcome: true });
  const outOfBounds = validEntry({ id: "c", outcome: true });
  outOfBounds.score = 999; outOfBounds.originalScore = 999;
  const divergent = validEntry({ id: "d", outcome: true, originalScore: 98 });
  const out = learning.recomputeClickCalibration(
    [a, dupId, dupIdentity, outOfBounds, divergent]);
  assert.strictEqual(out.resolved, 1);
  assert.ok(Math.abs(out.brierSum - 0.1156) < 1e-9);
});

test("Scanner-shaped record with claimRecord/decision/evidenceCapture round-trips", () => {
  reset();
  const e = validEntry({ id: "scan1" });
  e.claimRecord = ef.createClaimRecord({ claim: e.claim,
    assertedCorroboration: 1,
    investigation: { searched: false, counterSearched: false } });
  e.evidenceCapture = { counterSourceStatus: "absent-unrecorded",
    stance: "unknown", contested: null, rawSources: null,
    independentSources: null,
    basis: "Scanner captures no original/counter source" };
  e.decision = { kind: "apexvoidx-decision-record", version: "hode-v1",
    recordId: "scan1", score: e.score, band: e.band,
    policyVersions: { grader: "grader-v1", aci: null, hode: "hode-v1" },
    evidence: [{ label: "Scanner source tier: reporting", stance: "unknown",
                 sourceRole: "unspecified",
                 provenance: "operator-selected tier, not fetched, UNVERIFIED" }],
    counterEvidenceStatus: "absent-unrecorded" };
  assert.strictEqual(learning.importState(payload([e])).added, 1);
  const exported = learning.exportState();
  reset();
  const res = learning.importState(structuredClone(exported));
  assert.strictEqual(res.added, 1);
  assert.strictEqual(learning.vault()[0].decision.recordId, "scan1");
});

test("conflict history survives export and re-import to a fresh device", () => {
  reset();
  learning.importState(payload([validEntry({ id: "a" })]));
  learning.importState(payload([validEntry({ id: "a", outcome: true,
    resolvedAt: "2026-12-22T00:00:00.000Z" })]));
  const exported = learning.exportState();
  reset();
  const res = learning.importState(structuredClone(exported));
  assert.strictEqual(res.added, 1);
  const entry = learning.vault()[0];
  assert.ok(entry.history.some((h) => h.type === "import-conflict" &&
    h.incoming.outcome === true));
  const again = learning.importState(structuredClone(exported));
  assert.strictEqual(again.added, 0);
  assert.strictEqual(again.duplicates, 1);
  assert.strictEqual(again.conflicts.length, 0);
});

test("corrupt existing ACI quarantined before adoption; non-empty ACI kept", () => {
  reset();
  global.ApexACI = { importState: () => ({ kind: "apexvoidx-aci",
    quarantined: true, events: [] }) };
  store.set(ACI_KEY, "{corrupt aci");
  const res = learning.importState(payload([validEntry()],
    { aci: { kind: "apexvoidx-aci" } }));
  assert.strictEqual(res.adoptedAci, true);
  assert.strictEqual(res.quarantined.length, 1);
  assert.strictEqual(store.get(res.quarantined[0]), "{corrupt aci");
  // Earned ACI memory is never overwritten by a later import.
  store.set(ACI_KEY, JSON.stringify({ events: [{ id: "earned" }],
    strategies: [] }));
  const res2 = learning.importState(payload([validEntry({ id: "a2",
    claim: "Second claim" })], { aci: { kind: "apexvoidx-aci" } }));
  assert.strictEqual(res2.adoptedAci, false);
  assert.strictEqual(JSON.parse(store.get(ACI_KEY)).events[0].id, "earned");
  delete global.ApexACI;
});

/* ---- Mission006 challenger blockers (2026-12-23) ---- */

test("challenger: contested evidence state imports and round-trips", () => {
  reset();
  const passage = "The agency published the full measured series with " +
    "methodology, raw values and uncertainty bounds for independent review.";
  const e = validEntry({ id: "contested1", claim: "Z exceeded 5 in 2026" });
  e.claimRecord = ef.createClaimRecord({ claim: e.claim,
    sources: [
      { id: "a", url: "https://a.example/x", role: "reporting" },
      { id: "b", url: "https://b.example/y", role: "primary" }],
    evidence: [
      { sourceId: "a", stance: "supporting", passage, quality: "reporting" },
      { sourceId: "b", stance: "contradicting", passage, quality: "primary" }],
    investigation: { searched: true, counterSearched: true,
      searchedAt: "2026-12-20T00:00:00.000Z", query: "z exceeded 5",
      counterQuery: "z did not exceed 5", coder: "operator" } });
  assert.strictEqual(e.claimRecord.evidenceState, "contested");
  assert.strictEqual(learning.importState(payload([e])).added, 1);
  const exported = learning.exportState();
  reset();
  assert.strictEqual(learning.importState(structuredClone(exported)).added, 1);
  assert.strictEqual(learning.vault()[0].claimRecord.evidenceState, "contested");
});

test("challenger: learned check rejected; extra checks mutually exclusive", () => {
  reset();
  // Learned adjustment inflating the score within its old cap.
  const learned = validEntry({ id: "l1" });
  learned.checks = learned.checks.concat(
    [{ key: "learned", label: "Learned adjustment", points: 15 }]);
  learned.score += 15; learned.originalScore = learned.score;
  learned.band = grader.band(learned.score);
  assert.throws(() => learning.importState(payload([learned])),
    /learned adjustment check is not importable/);
  // Even a zero/negative learned check is not grader output anymore.
  const learnedZero = validEntry({ id: "l2" });
  learnedZero.checks = learnedZero.checks.concat(
    [{ key: "learned", label: "Learned adjustment", points: 0 }]);
  assert.throws(() => learning.importState(payload([learnedZero])),
    /learned adjustment check is not importable/);
  // extraordinary (-18) AND surprising (-8) stacked: grader emits XOR.
  const bothExtra = validEntry({ id: "x1" });
  bothExtra.checks = bothExtra.checks.concat([
    { key: "extra:extraordinary", label: "Extraordinary claim", points: -18 },
    { key: "extra:surprising", label: "Surprising claim", points: -8 }]);
  bothExtra.score -= 26; bothExtra.originalScore = bothExtra.score;
  bothExtra.band = grader.band(bothExtra.score);
  assert.throws(() => learning.importState(payload([bothExtra])),
    /mutually exclusive/);
  // Either one alone still imports.
  const oneExtra = validEntry({ id: "x2", claim: "A surprising thing happened" });
  oneExtra.checks = grader.grade({ claim: oneExtra.claim, subject: "news",
    source: "reporting", corroboration: 1, extraordinary: "surprising",
    flags: [] }, null).checks;
  oneExtra.score = oneExtra.checks.reduce((a, c) => a + c.points, 0);
  oneExtra.originalScore = oneExtra.score;
  oneExtra.band = grader.band(oneExtra.score);
  assert.strictEqual(learning.importState(payload([oneExtra])).added, 1);
  // Duplicate flag keys cannot stack either.
  const dupFlag = validEntry({ id: "x3" });
  dupFlag.checks = dupFlag.checks.concat([
    { key: "flag:dated", label: "Dated", points: 7 },
    { key: "flag:dated", label: "Dated again", points: 7 }]);
  dupFlag.score += 14; dupFlag.originalScore = dupFlag.score;
  dupFlag.band = grader.band(dupFlag.score);
  assert.throws(() => learning.importState(payload([dupFlag])),
    /duplicate check keys/);
});

test("challenger: exact priors embedded — no range, no unknown subject", () => {
  reset();
  delete global.OddityGrader;
  try {
    // news prior is exactly 50; 55 was inside the old 35-55 range.
    const wrongPrior = validEntry({ id: "p1" });
    wrongPrior.checks[0] = { ...wrongPrior.checks[0], points: 55 };
    wrongPrior.score += 5; wrongPrior.originalScore = wrongPrior.score;
    wrongPrior.band = "Leaning true";
    assert.throws(() => learning.importState(payload([wrongPrior])),
      /base points do not match the grader prior/);
    // Unknown subject with plausible points is rejected outright.
    const unknown = validEntry({ id: "p2", subject: "astrology" });
    unknown.checks[0] = { key: "base:astrology",
      label: "Base rate for astrology claims", points: 50, base: true };
    assert.throws(() => learning.importState(payload([unknown])),
      /unknown base subject/);
    // Every frozen prior imports exactly without the grader loaded.
    for (const [subject, prior] of Object.entries(grader.PRIORS)) {
      const e = validEntry({ id: "prior-" + subject, subject,
        claim: "Prior claim for " + subject });
      e.checks = [
        { key: "base:" + subject, label: "Base rate", points: prior, base: true },
        { key: "source:reporting", label: "Reporting", points: 10 },
        { key: "corr:1", label: "1 corroboration", points: 6 }];
      e.score = prior + 16; e.originalScore = e.score;
      e.band = grader.band(e.score);
      assert.strictEqual(learning.importState(payload([e])).added, 1, subject);
    }
  } finally {
    global.OddityGrader = grader;
  }
});

test("challenger: fingerprint punctuation/quote-insensitive + filedAt day tolerance", () => {
  reset();
  const a = validEntry({ id: "a",
    claim: "Don't trust the “well-known” claim, officials said!" });
  assert.strictEqual(learning.importState(payload([a])).added, 1);
  // Same claim restyled: quotes, apostrophe, hyphen, punctuation, case.
  const b = validEntry({ id: "b",
    claim: "dont trust the well known claim officials said" });
  const resB = learning.importState(payload([b]));
  assert.strictEqual(resB.added, 0);
  assert.strictEqual(resB.duplicates, 1);
  // Same verdict, filedAt shifted within the day (time-of-day /
  // date-only stamp): duplicate, not a second record.
  const c = validEntry({ id: "c", claim: a.claim,
    filedAt: "2026-12-20T23:59:59.000Z" });
  assert.strictEqual(learning.importState(payload([c])).duplicates, 1);
  const d = validEntry({ id: "d", claim: a.claim, filedAt: "2026-12-20" });
  assert.strictEqual(learning.importState(payload([d])).duplicates, 1);
  // Same id with only a within-day filedAt shift: duplicate, no conflict.
  const sameId = validEntry({ id: "a", claim: a.claim,
    filedAt: "2026-12-20T06:00:00.000Z" });
  const resSame = learning.importState(payload([sameId]));
  assert.strictEqual(resSame.duplicates, 1);
  assert.strictEqual(resSame.conflicts.length, 0);
  // A full day or more later is a genuine re-filing: new verdict.
  const e = validEntry({ id: "e", claim: a.claim,
    filedAt: "2026-12-21T00:00:00.000Z" });
  assert.strictEqual(learning.importState(payload([e])).added, 1);
  // Numbers still distinguish claims (3.5 is not 35).
  reset();
  const n1 = validEntry({ id: "n1", claim: "Rate hit 3.5 percent" });
  const n2 = validEntry({ id: "n2", claim: "Rate hit 35 percent" });
  assert.strictEqual(learning.importState(payload([n1, n2])).added, 2);
  // Calibration dedupe uses the same fingerprint + day tolerance.
  const resolved = (id, claim, filedAt) =>
    validEntry({ id, claim, filedAt, outcome: true });
  const cal = learning.recomputeClickCalibration([
    resolved("r1", "Water boils at 100C!", "2026-12-20T01:00:00.000Z"),
    resolved("r2", "water boils at 100c", "2026-12-20T22:00:00.000Z")]);
  assert.strictEqual(cal.resolved, 1);
});

test("challenger: grandfathered unchecked excluded from calibration adoption", () => {
  reset();
  // Pre-existing vault: an unchecked resolved record (no checks,
  // score 98, held) that would fabricate near-perfect calibration.
  const unchecked = { id: "legacy", claim: "Legacy unchecked claim",
    score: 98, originalScore: 98, outcome: true, checks: [],
    filedAt: "2026-12-01T00:00:00.000Z" };
  store.set(VAULT_KEY, JSON.stringify([unchecked]));
  const resolved = validEntry({ id: "w1", outcome: true,
    resolvedAt: "2026-12-22T00:00:00.000Z" });
  const res = learning.importState(payload([resolved]));
  assert.strictEqual(res.adoptedLearning, true);
  // Only the checked imported record counts: resolved 1, not 2.
  assert.strictEqual(learning.calibration().resolved, 1);
  assert.strictEqual(learning.calibration().brier, 0.116);
  // The grandfathered record itself is kept, not destroyed.
  assert.ok(learning.vault().some((e) => e.id === "legacy"));
  // Direct recompute also excludes unchecked / learned-check records.
  const learned = validEntry({ id: "l9", outcome: true });
  learned.checks = learned.checks.concat(
    [{ key: "learned", label: "Learned", points: 0 }]);
  assert.strictEqual(
    learning.recomputeClickCalibration([unchecked, learned]).resolved, 0);
  // Unchecked-only existing vault + unresolved import adopts nothing.
  reset();
  store.set(VAULT_KEY, JSON.stringify([unchecked]));
  const res2 = learning.importState(payload([validEntry({ id: "u1" })]));
  assert.strictEqual(res2.adoptedLearning, false);
  assert.strictEqual(store.has(LEARN_KEY), false);
});

test("challenger: conflict history capped and round-trips", () => {
  reset();
  learning.importState(payload([validEntry({ id: "a" })]));
  // 60 divergent copies of the same id: preservation caps at 50.
  let last;
  for (let i = 0; i < 60; i++) {
    last = learning.importState(payload([validEntry({ id: "a",
      outcome: i % 2 === 0,
      resolvedAt: "2026-12-22T00:00:00.000Z",
      history: [{ type: "filed", at: "2026-12-20T00:00:00.000Z", score: 66 },
                { type: "outcome", at: "2026-12-22T00:00:00.000Z",
                  from: null, to: i % 2 === 0, scoreAtMarking: 66 },
                { type: "note-" + i, at: "2026-12-22T00:00:00.000Z" }] })]));
    assert.strictEqual(last.conflicts.length, 1);
  }
  assert.strictEqual(last.conflicts[0].capReached, true);
  assert.strictEqual(last.conflicts[0].preserved, false);
  const entry = learning.vault().find((e) => e.id === "a");
  const conflictEvents = entry.history.filter(
    (h) => h.type === "import-conflict");
  assert.strictEqual(conflictEvents.length, 50);
  // Export -> fresh device re-import succeeds (round-trip) and is
  // then idempotent.
  const exported = learning.exportState();
  reset();
  assert.strictEqual(learning.importState(structuredClone(exported)).added, 1);
  const again = learning.importState(structuredClone(exported));
  assert.strictEqual(again.duplicates, 1);
  assert.strictEqual(again.conflicts.length, 0);
  // A crafted import arriving over the cap is rejected.
  const overCap = validEntry({ id: "over" });
  overCap.history = Array.from({ length: 51 }, (_, i) => ({
    type: "import-conflict", fingerprint: "f" + i,
    incoming: validEntry({ id: "in" + i, claim: "Incoming " + i }) }));
  assert.throws(() => learning.importState(payload([overCap])),
    /import-conflict history exceeds cap/);
  // An oversized divergent copy is preserved fingerprint-only
  // (disclosed), never embedded whole, and still round-trips.
  reset();
  learning.importState(payload([validEntry({ id: "a" })]));
  const oversized = validEntry({ id: "a", outcome: true,
    history: Array.from({ length: 900 }, (_, i) => ({
      type: "note", at: "2026-12-22T00:00:00.000Z",
      reason: "x".repeat(490) + i })) });
  const resOver = learning.importState(payload([oversized]));
  assert.strictEqual(resOver.conflicts[0].fingerprintOnly, true);
  assert.strictEqual(resOver.conflicts[0].preserved, false);
  const marker = learning.vault()[0].history.find(
    (h) => h.type === "import-conflict");
  assert.strictEqual(marker.incoming, undefined);
  assert.strictEqual(marker.incomingOmitted, "oversized-incoming-capped");
  const exportedOver = learning.exportState();
  reset();
  assert.strictEqual(
    learning.importState(structuredClone(exportedOver)).added, 1);
  // Nested conflict copies are reduced to a disclosed marker when
  // preserved, so depth never grows across devices.
  reset();
  learning.importState(payload([validEntry({ id: "a" })]));
  const nested = validEntry({ id: "a", outcome: true,
    resolvedAt: "2026-12-22T00:00:00.000Z",
    history: [{ type: "import-conflict", fingerprint: "inner",
      incoming: validEntry({ id: "inner", claim: "Inner divergent" }) }] });
  learning.importState(payload([nested]));
  const kept = learning.vault().find((e) => e.id === "a");
  const preserved = kept.history.find((h) => h.type === "import-conflict");
  const innerEvent = preserved.incoming.history.find(
    (h) => h.type === "import-conflict");
  assert.strictEqual(innerEvent.incoming, undefined);
  assert.strictEqual(innerEvent.incomingOmitted,
    "nested-conflict-history-capped");
  const exported2 = learning.exportState();
  reset();
  assert.strictEqual(learning.importState(structuredClone(exported2)).added, 1);
});

test("challenger: published/status/approval stripped on vault import", () => {
  reset();
  const e = validEntry({ id: "pub1", published: true, status: "Published",
    approval: { actor: "owner-local", action: "promote-local",
      at: "2026-12-22T00:00:00.000Z", priorStatus: "Draft" },
    history: [{ type: "import-conflict", fingerprint: "x",
      incoming: validEntry({ id: "inner", claim: "Inner claim",
        published: true, status: "Published",
        approval: { actor: "owner-local" } }) }] });
  assert.strictEqual(learning.importState(payload([e])).added, 1);
  const stored = learning.vault()[0];
  assert.strictEqual("published" in stored, false);
  assert.strictEqual("status" in stored, false);
  assert.strictEqual("approval" in stored, false);
  const inner = stored.history[0].incoming;
  assert.strictEqual("published" in inner, false);
  assert.strictEqual("status" in inner, false);
  assert.strictEqual("approval" in inner, false);
  // Re-importing the same published-claiming payload is a duplicate,
  // not a conflict: stripped fields carry no trusted meaning.
  const again = learning.importState(payload([structuredClone(e)]));
  assert.strictEqual(again.duplicates, 1);
  assert.strictEqual(again.conflicts.length, 0);
  // A divergent copy's preserved conflict record is stripped too.
  const divergent = validEntry({ id: "pub1", outcome: true,
    published: true, status: "Published",
    approval: { actor: "owner-local" } });
  const res = learning.importState(payload([divergent]));
  assert.strictEqual(res.conflicts.length, 1);
  const preserved = learning.vault()[0].history.find(
    (h) => h.type === "import-conflict" && h.incoming);
  assert.strictEqual("published" in preserved.incoming, false);
  assert.strictEqual("status" in preserved.incoming, false);
  assert.strictEqual("approval" in preserved.incoming, false);
});

function loadRanking(withEvidenceFoundation) {
  const el = () => ({ addEventListener() {}, textContent: "", className: "",
    dataset: {}, classList: { toggle() {} }, setAttribute() {},
    appendChild() {}, append() {}, querySelectorAll: () => [] });
  const sandbox = { console, URL, Date, JSON, Map, Set, Array, Object,
    Promise, setTimeout,
    document: { getElementById: () => el(), querySelector: () => null, querySelectorAll: () => [],
      createElement: () => el(), body: el() },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: async () => { throw new Error("offline in test"); } };
  sandbox.window = sandbox;
  if (withEvidenceFoundation) sandbox.ApexEvidenceFoundation = ef;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(
    path.join(__dirname, "..", "site/assets/intelligence.js"), "utf8"),
    sandbox);
  return sandbox.window.OddityVaultRanking;
}

test("challenger: priority recomputed/bounded at ranking in intelligence.js", () => {
  const ranking = loadRanking(true);
  // Tampered stored priority (9999) on a vague claim must not pin it
  // above a genuinely specific, falsifiable claim stored as priority 1.
  const vague = { id: "vague", claim: "Something big will happen soon",
    outcome: null, filedAt: "2026-12-01T00:00:00.000Z",
    priority: { total: 9999, specificity: 999 },
    claimRecord: { evidenceState: "contested",
      priority: { total: 9999, specificity: { score: 999 } } } };
  const specific = { id: "specific",
    claim: "Central Bank raised rates 0.25% on 2026-12-01 and will " +
      "exceed 5% by 2027-06-01",
    outcome: null, filedAt: "2026-12-02T00:00:00.000Z",
    priority: { total: 1 } };
  const vaguePriority = ranking.priorityOf(vague);
  assert.ok(vaguePriority.total <= 100);
  assert.strictEqual(vaguePriority.recomputed, true);
  // Stored "contested" label buys nothing: evidence state is
  // recomputed from the (absent) evidence, not trusted.
  assert.strictEqual(vaguePriority.total, ef.priorityFor({
    claim: vague.claim,
    evidenceState: ef.evidenceStateOf(vague.claimRecord) }).total);
  const sorted = ranking.sortVaultEntries([vague, specific]);
  assert.strictEqual(sorted[0].id, "specific");
  // Without the evidence foundation, stored priority is hard-bounded.
  const bare = loadRanking(false);
  const bounded = bare.priorityOf(vague);
  assert.strictEqual(bounded.total, 100);
  assert.strictEqual(bounded.recomputed, false);
  const bareSorted = bare.sortVaultEntries([
    { id: "neg", claim: "x", outcome: null, priority: { total: -50 } },
    { id: "over", claim: "y", outcome: null,
      priority: { total: 5000, specificity: 999 } },
    { id: "mid", claim: "z", outcome: null, priority: { total: 50 } }]);
  assert.deepStrictEqual(bareSorted.map((e) => e.id),
    ["over", "mid", "neg"]);
});

/* ---- Mission006 final blockers (2026-12-23) ---- */

test("final: recordOutcome/recordRegrade refuse grandfathered unchecked records", () => {
  reset();
  const unchecked = { id: "legacy", claim: "Legacy unchecked claim",
    score: 98, originalScore: 98, outcome: null, checks: [],
    filedAt: "2026-12-01T00:00:00.000Z" };
  const noChecks = { id: "nochecks", claim: "No checks at all",
    score: 98, originalScore: 98, outcome: true,
    filedAt: "2026-12-01T00:00:00.000Z" };
  const learned = validEntry({ id: "learned" });
  learned.checks = learned.checks.concat(
    [{ key: "learned", label: "Learned adjustment", points: 0 }]);
  const tamperedSum = validEntry({ id: "tampersum", score: 98,
    originalScore: 98, band: "Likely true" });
  const wrongPrior = validEntry({ id: "wrongprior" });
  wrongPrior.checks[0] = { ...wrongPrior.checks[0], points: 55 };
  wrongPrior.score += 5; wrongPrior.originalScore = wrongPrior.score;
  wrongPrior.band = grader.band(wrongPrior.score);
  const corrRestyled = validEntry({ id: "corrrestyled" });
  corrRestyled.checks = corrRestyled.checks.map((c) =>
    c.key === "corr:1" ? { ...c, key: "corr:01" } : c);
  const valid = validEntry({ id: "valid", claim: "A valid checked claim" });
  store.set(VAULT_KEY, JSON.stringify(
    [unchecked, noChecks, learned, tamperedSum, wrongPrior,
     corrRestyled, valid]));
  const vaultBefore = store.get(VAULT_KEY);
  for (const id of ["legacy", "nochecks", "learned", "tampersum",
                    "wrongprior", "corrrestyled"]) {
    assert.strictEqual(learning.recordOutcome(id, true), null, id);
    assert.strictEqual(learning.recordOutcome(id, false), null, id);
    assert.strictEqual(learning.recordOutcome(id, null), null, id);
    assert.strictEqual(learning.recordRegrade(id,
      { score: 30, band: "Leaning false", reason: "new evidence" }),
      null, id);
  }
  // Refusal is total: no vault mutation, no learning state created,
  // so no calibration or weights can be fabricated by marking.
  assert.strictEqual(store.get(VAULT_KEY), vaultBefore);
  assert.strictEqual(store.has(LEARN_KEY), false);
  assert.strictEqual(learning.calibration().resolved, 0);
  // A grader-shaped record in the same vault still marks/regrades.
  assert.ok(learning.recordOutcome("valid", true));
  assert.strictEqual(learning.calibration().resolved, 1);
  assert.strictEqual(learning.calibration().brier, 0.116);
  assert.ok(learning.recordRegrade("valid",
    { score: 30, band: "Leaning false", reason: "new evidence" }));
  assert.strictEqual(
    learning.vault().find((e) => e.id === "valid").currentScore, 30);
  // A revision band inconsistent with its score is refused too,
  // leaving the record valid for later marking.
  assert.strictEqual(learning.recordRegrade("valid",
    { score: 30, band: "Likely true" }), null);
  assert.ok(learning.recordOutcome("valid", false));
});

test("final: fingerprint symbol/degree normalization", () => {
  const equivalent = [
    ["Water boils at 100°C", "Water boils at 100C"],
    ["Water boils at 100 °C", "Water boils at 100 degrees Celsius"],
    ["Water boils at 100℃", "Water boils at 100 degrees C"],
    ["It is 72°F outside", "It is 72 degrees Fahrenheit outside"],
    ["It is 72F outside", "It is 72 ° F outside"],
    ["Angle is 90°", "Angle is 90 degrees"],
    ["Price hit $100 today", "Price hit 100 dollars today"],
    ["Price hit $100 million", "Price hit 100 million dollars"],
    ["Price hit USD 100", "Price hit $100"],
    ["It cost 50¢", "It cost 50 cents"],
    ["Rate hit 5%", "Rate hit 5 percent"],
    ["Rate hit 5%", "Rate hit 5 per cent"],
    ["A & B rose", "A and B rose"],
    ["C++ rose", "C plus plus rose"],
    ["C# rose", "C sharp rose"],
    ["Count was <5", "Count was less than 5"],
    ["Count was >5", "Count was greater than 5"],
    ["Count was ≤5", "Count was at most 5"],
    ["Count was ≥5", "Count was at least 5"],
    ["Temp fell to -5°C", "Temp fell to minus 5 degrees Celsius"],
    ["Growth was +5", "Growth was plus 5"],
    ["Area is 3×5", "Area is 3 times 5"],
    ["Area is 3x5", "Area is 3×5"],
    ["Ratio is 10÷2", "Ratio is 10 divided by 2"],
    ["Share was ½", "Share was 1 over 2"],
    ["Share was 1/2", "Share was 1 over 2"],
    ["It ranked #1", "It ranked number 1"],
    ["@user posted", "at user posted"],
    ["α particles rose", "alpha particles rose"],
    ["Value is π", "Value is pi"],
    ["Ω is 5", "ohm is 5"],
    ["Count is ≈5", "Count is approximately 5"],
    ["A ≠ B", "A not equal to B"],
    ["A → B", "A to B"],
    ["Rate hit 3.5 percent", "Rate hit 3 point 5 percent"],
    ["Total was 1,000 units", "Total was 1000 units"],
    ["Share rose 5‰", "Share rose 5 permille"],
    ["Temp reached 100K", "Temp reached 100 kelvin"],
    ["Water boils at 100&deg;C", "Water boils at 100C"],
    ["Count was &le;5", "Count was at most 5"],
  ];
  for (const [a, b] of equivalent) {
    reset();
    const res = learning.importState(payload(
      [validEntry({ id: "a", claim: a }),
       validEntry({ id: "b", claim: b })]));
    assert.strictEqual(res.added, 1, a + " ~ " + b);
    assert.strictEqual(res.duplicates, 1, a + " ~ " + b);
    assert.strictEqual(learning.vault().length, 1, a + " ~ " + b);
  }
  // Symbols are normalized, never erased: meaning-bearing
  // differences stay distinct verdicts.
  const distinct = [
    ["Water boils at 100°C", "Water boils at 100°F"],
    ["Price hit $100", "Price hit €100"],
    ["Price hit $100", "Price hit 100"],
    ["Rate hit 5%", "Rate hit 5"],
    ["Count was <5", "Count was >5"],
    ["Count was ≤5", "Count was <5"],
    ["Temp was -5", "Temp was 5"],
    ["Rate hit 3.5 percent", "Rate hit 35 percent"],
    ["Rate hit 3.5 percent", "Rate hit 3 5 percent"],
    ["Star ★ rose", "Star ♥ rose"],
    ["C++ rose", "C# rose"],
  ];
  for (const [a, b] of distinct) {
    reset();
    const res = learning.importState(payload(
      [validEntry({ id: "a", claim: a }),
       validEntry({ id: "b", claim: b })]));
    assert.strictEqual(res.added, 2, a + " != " + b);
    assert.strictEqual(res.duplicates, 0, a + " != " + b);
  }
});

test("final: canonical check keys only — corr:0-3 exact, no restylings", () => {
  reset();
  // Every exact corroboration key imports with its frozen points.
  const corrPoints = [-8, 6, 12, 17];
  for (let corr = 0; corr <= 3; corr++) {
    const e = validEntry({ id: "corr" + corr,
      claim: "Canonical corr claim " + corr,
      filedAt: "2026-12-2" + corr + "T00:00:00.000Z" });
    e.checks = e.checks.map((c) => c.key === "corr:1"
      ? { ...c, key: "corr:" + corr, points: corrPoints[corr] } : c);
    e.score = e.checks.reduce((a, c) => a + c.points, 0);
    e.originalScore = e.score;
    e.band = grader.band(e.score);
    assert.strictEqual(learning.importState(payload([e])).added, 1,
      "corr:" + corr);
  }
  // Numeric restylings of a corr key are rejected even when the
  // points match the number they spell: they are a second key
  // spelling for fingerprinting and learned weights.
  const restyled = [
    ["corr:01", 6], ["corr:+1", 6], ["corr:1.0", 6], ["corr:1e0", 6],
    ["corr:0x1", 6], ["corr: 1", 6], ["corr:1 ", 6], ["corr:1.00", 6],
    ["corr:00", -8], ["corr:-0", -8], ["corr:0.0", -8], ["corr:", -8],
    ["corr:02", 12], ["corr:03", 17], ["corr:4", 17], ["corr:-1", -8],
  ];
  for (const [key, points] of restyled) {
    const e = validEntry({ id: "bad-" + key, claim: "Restyled " + key });
    e.checks = e.checks.map((c) => c.key === "corr:1"
      ? { ...c, key, points } : c);
    e.score = e.checks.reduce((a, c) => a + c.points, 0);
    e.originalScore = e.score;
    e.band = grader.band(e.score);
    assert.throws(() => learning.importState(payload([e])),
      /structural integrity/, key);
  }
  // The other key families are exact-match only too: case,
  // whitespace, sign or extra-segment restylings never enter.
  const variants = [];
  const sourceCase = validEntry({ id: "v-source-case" });
  sourceCase.checks = sourceCase.checks.map((c) =>
    c.key === "source:reporting" ? { ...c, key: "source:Reporting" } : c);
  variants.push(sourceCase);
  const sourceSpace = validEntry({ id: "v-source-space" });
  sourceSpace.checks = sourceSpace.checks.map((c) =>
    c.key === "source:reporting" ? { ...c, key: "source:reporting " } : c);
  variants.push(sourceSpace);
  const baseCase = validEntry({ id: "v-base-case" });
  baseCase.checks[0] = { ...baseCase.checks[0], key: "base:News" };
  variants.push(baseCase);
  const flagSpace = validEntry({ id: "v-flag-space" });
  flagSpace.checks = flagSpace.checks.concat(
    [{ key: "flag:dated ", label: "Dated", points: 7 }]);
  flagSpace.score += 7; flagSpace.originalScore = flagSpace.score;
  flagSpace.band = grader.band(flagSpace.score);
  variants.push(flagSpace);
  const extraCase = validEntry({ id: "v-extra-case" });
  extraCase.checks = extraCase.checks.concat(
    [{ key: "extra:Surprising", label: "Surprising", points: -8 }]);
  extraCase.score -= 8; extraCase.originalScore = extraCase.score;
  extraCase.band = grader.band(extraCase.score);
  variants.push(extraCase);
  const secrecySpace = validEntry({ id: "v-secrecy-space" });
  secrecySpace.checks = secrecySpace.checks.concat(
    [{ key: "secrecy ", label: "Secrecy", points: -8 }]);
  secrecySpace.score -= 8; secrecySpace.originalScore = secrecySpace.score;
  secrecySpace.band = grader.band(secrecySpace.score);
  variants.push(secrecySpace);
  const corrExtraSegment = validEntry({ id: "v-corr-segment" });
  corrExtraSegment.checks = corrExtraSegment.checks.map((c) =>
    c.key === "corr:1" ? { ...c, key: "corr:1:0" } : c);
  variants.push(corrExtraSegment);
  const baseFlagRestyled = validEntry({ id: "v-base-flag" });
  baseFlagRestyled.checks[0] = { ...baseFlagRestyled.checks[0], base: 1 };
  variants.push(baseFlagRestyled);
  for (const e of variants) {
    assert.throws(() => learning.importState(payload([e])),
      /structural integrity/, e.id);
  }
  // Only the four canonical corr records ever entered.
  assert.strictEqual(learning.vault().length, 4);
});
