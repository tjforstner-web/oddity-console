/* Evidence foundation + integrity benchmark (2026-12-23).
   Scoring frozen: grader outputs must be unchanged; evidence state
   and priority never alter a score. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const store = new Map();
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const ef = require("../site/assets/evidence-foundation.js");
const grader = require("../site/assets/grader.js");
global.ApexHODE = require("../site/assets/hode.js");
global.ApexVoidXEvidenceGraph = require("../site/assets/evidence-graph.js");
const scannerEvidenceCapture = require("../site/assets/scanner-evidence-capture.js");
const learning = require("../site/assets/learning.js");
const meta = { subject: "science", source: "reporting", corroboration: 1, extraordinary: "ordinary", flags: [] };

test("benchmark: negated/conflicting claims distinguished in record, grader frozen disclosed", () => {
  const a = ef.createClaimRecord({ claim: "Water boils at 100C at sea level" });
  const b = ef.createClaimRecord({ claim: "Water does not boil at 100C at sea level" });
  assert.strictEqual(a.stance, "positive");
  assert.strictEqual(b.stance, "negative");
  // Frozen grader still content-blind — disclosed, not hidden:
  assert.strictEqual(grader.grade({ claim: a.originalClaim, ...meta }).score,
                     grader.grade({ claim: b.originalClaim, ...meta }).score);
});
test("benchmark: paraphrase atoms, compound split, unverifiable state", () => {
  const c = ef.createClaimRecord({ claim: "Rates rose 2% in 2026 and unemployment fell to 4%" });
  assert.ok(c.atoms.length >= 2);
  const u = ef.createClaimRecord({ claim: "Something secret will happen soon" });
  assert.strictEqual(u.evidenceState, "not-investigated");
  assert.ok(u.priority.total < c.priority.total);
});
const INV = { searched: true, query: "claim check", searchedAt: "2026-12-23T00:00:00Z",
  coder: "operator", counterSearched: true, counterQuery: "claim false debunked" };
const PASSAGE = "The agency confirmed the measured value exceeded the stated threshold";
test("benchmark: syndicated corroboration collapses to one independent root", () => {
  const r = ef.createClaimRecord({ claim: "X will exceed 5 by 2027",
    sources: [
      { id: "wire", url: "https://wire.example/a", role: "reporting", stance: "supporting" },
      { id: "copy1", url: "https://a.example/a", syndicatedFrom: "wire", role: "reporting", stance: "supporting" },
      { id: "copy2", url: "https://b.example/a", derivedFrom: "copy1", role: "reporting", stance: "supporting" },
      { id: "same-url", url: "https://wire.example/a/", role: "reporting", stance: "supporting" },
    ],
    evidence: ["wire", "copy1", "copy2"].map((id) => (
      { sourceId: id, stance: "supporting", passage: PASSAGE, quality: "reporting" })),
    investigation: INV });
  assert.strictEqual(r.independence.rawSourceCount, 4);
  assert.strictEqual(r.independence.independentBase, 1);
  assert.strictEqual(r.evidenceSummary.qualifyingSupportingRoots, 1); // copies count once
  assert.strictEqual(r.evidenceState, "supported");
  assert.strictEqual(ef.validateClaimRecord(r).ok, true);
});
test("benchmark: counter-evidence and no-support states distinct from not-investigated", () => {
  const contra = ef.createClaimRecord({ claim: "Y happened in 2026",
    sources: [{ id: "p", url: "https://p.example", role: "primary", stance: "contradicting" }],
    evidence: [{ sourceId: "p", stance: "contradicting", passage: PASSAGE, quality: "primary" }],
    investigation: INV });
  assert.strictEqual(contra.evidenceState, "investigated-contradictory");
  const none = ef.createClaimRecord({ claim: "Y happened in 2026", investigation: INV });
  assert.strictEqual(none.evidenceState, "investigated-no-support");
  const bare = ef.createClaimRecord({ claim: "Y happened in 2026",
    investigation: { searched: true } });
  assert.strictEqual(bare.evidenceState, "not-investigated"); // bare boolean is not a search
  assert.strictEqual(ef.validateClaimRecord(bare).ok, false); // and validation flags it
  const noCounter = ef.createClaimRecord({ claim: "Y happened in 2026",
    sources: [{ id: "p", url: "https://p.example", role: "primary", stance: "supporting" }],
    evidence: [{ sourceId: "p", stance: "supporting", passage: PASSAGE, quality: "primary" }],
    investigation: { searched: true, query: "y happened", searchedAt: "2026-12-23T00:00:00Z", coder: "operator" } });
  assert.strictEqual(noCounter.evidenceState, "insufficient-evidence"); // no supported without counter-search
});
test("benchmark: ghost parent and duplicate source id warn, never silent independence", () => {
  const g = ef.independenceGraph([
    { id: "a", url: "https://a.example", derivedFrom: "ghost", stance: "supporting" },
    { id: "a", url: "https://a2.example", stance: "supporting" }]);
  assert.ok(g.warnings.length >= 2);
  assert.strictEqual(g.rawSourceCount, 1);
});
test("prioritization: specific falsifiable outranks vague sensational (F1 simulation)", () => {
  const ranked = ef.rankClaims([
    { claim: "Secret huge thing they will do soon" },
    { claim: "Central Bank raised rates 0.25% on 2026-12-01 and will exceed 5% by 2027", sourceUrl: "https://cb.example" },
    { claim: "Breaking secret insider claims massive move" }]);
  assert.match(ranked[0].item.claim, /Central Bank/);
});
test("three performance systems separated, never mixed", () => {
  assert.deepStrictEqual(Object.keys(ef.PERFORMANCE_SYSTEMS).sort(),
    ["claim", "operational", "retrospective"]);
  const cal = learning.calibration();
  assert.strictEqual(cal.kind, "vault-click-outcome-calibration");
  assert.strictEqual(cal.governedClaimBrier.n, 0);
});
test("integrity: fabricated Brier history never adopted; duplicate ids/keys rejected", () => {
  store.clear();
  const fab = { schemaVersion: 1, vault: [], learning: { weights: {}, resolved: 100, brierSum: 0, events: 100 } };
  assert.strictEqual(learning.importState(fab).adoptedLearning, false);
  const dup = { schemaVersion: 1, learning: null, vault: [
    { id: "d", claim: "x", score: 50, checks: [], outcome: null },
    { id: "d", claim: "y", score: 50, checks: [], outcome: null }] };
  assert.throws(() => learning.importState(dup), /duplicate entry ids/);
  const dupKey = { schemaVersion: 1, learning: null, vault: [
    { id: "k", claim: "x", score: 50, outcome: null,
      checks: [{ key: "corr:0", label: "a", points: 25 }, { key: "corr:0", label: "b", points: 25 }] }] };
  assert.throws(() => learning.importState(dupKey), /duplicate check keys/);
  const badSum = { schemaVersion: 1, learning: null, vault: [
    { id: "s", claim: "x", score: 50, outcome: null,
      checks: [{ key: "corr:0", label: "a", points: 999 }] }] };
  assert.throws(() => learning.importState(badSum), /structural integrity/);
});
test("integrity: import conflict explicit, existing kept, incoming preserved in history", () => {
  store.clear();
  learning.importState({ schemaVersion: 1, learning: null, vault: [
    { id: "c1", claim: "original", score: 60, checks: [{"key": "base:technology", "label": "Base rate for technology claims", "points": 52, "base": true}, {"key": "source:expert", "label": "Expert/institutional consensus behind it", "points": 16}, {"key": "corr:0", "label": "No independent corroboration", "points": -8}], outcome: null, filedAt: "2026-12-01T00:00:00Z" }] });
  const res = learning.importState({ schemaVersion: 1, learning: null, vault: [
    { id: "c1", claim: "tampered", score: 90, checks: [{"key": "base:science", "label": "Base rate for science claims", "points": 55, "base": true}, {"key": "source:primary", "label": "Primary evidence behind the claim", "points": 22}, {"key": "corr:1", "label": "1 independent corroboration(s)", "points": 6}, {"key": "flag:dated", "label": "Dated and checkable specifics", "points": 7}], outcome: true, filedAt: "2026-12-02T00:00:00Z" }] });
  assert.strictEqual(res.conflicts.length, 1);
  const entry = learning.vault().find((e) => e.id === "c1");
  assert.strictEqual(entry.claim, "original");
  assert.ok(entry.history.some((h) => h.type === "import-conflict" && h.incoming.claim === "tampered"));
});
test("integrity: append-only outcome + regrade preserve original scored forecast", () => {
  store.clear();
  learning.importState({ schemaVersion: 1, learning: null, vault: [
    { id: "r1", claim: "x", score: 80, checks: [{"key": "base:technology", "label": "Base rate for technology claims", "points": 52, "base": true}, {"key": "source:primary", "label": "Primary evidence behind the claim", "points": 22}, {"key": "corr:1", "label": "1 independent corroboration(s)", "points": 6}], outcome: null, filedAt: "2026-12-01T00:00:00Z" }] });
  learning.recordRegrade("r1", { score: 30, band: "Leaning false", reason: "new evidence" });
  let entry = learning.vault().find((e) => e.id === "r1");
  assert.strictEqual(entry.score, 80); // original forecast immutable
  assert.strictEqual(entry.currentScore, 30);
  learning.recordOutcome("r1", true);
  entry = learning.vault().find((e) => e.id === "r1");
  assert.ok(entry.history.some((h) => h.type === "regrade"));
  assert.ok(entry.history.some((h) => h.type === "outcome"));
  // click calibration recomputes from original score: (1-0.8)^2=0.04
  assert.strictEqual(learning.calibration().brier, 0.04);
});
test("Vault import rejects Scanner capture provenance tampering even when ef-v1 itself validates", () => {
  store.clear();
  const claim = "The agency confirmed the measured threshold was exceeded in 2026.";
  const capture = scannerEvidenceCapture.capture({
    claim,
    sourceUrl: "https://agency.example/report",
    sourceRole: "primary",
    sourceStance: "supporting",
    sourcePassage: "The agency confirmed the measured threshold was exceeded.",
    sourceInspected: true,
    sourceSearchQuery: "",
    counterSearched: false,
    counterQuery: "",
    assertedCorroboration: 0
  });
  assert.strictEqual(ef.validateClaimRecord(capture).ok, true);
  capture.captureAttestations.sourceAuthentication = true;
  assert.strictEqual(ef.validateClaimRecord(capture).ok, true,
    "the base EF schema does not own Scanner-specific capture attestation semantics");
  const grade = grader.grade({
    claim, subject: "science", source: "primary",
    corroboration: 0, extraordinary: "ordinary", flags: []
  }, null);
  const entry = {
    id: "scanner-capture-import-tamper",
    claim, subject: "science",
    score: grade.score, band: grade.band, checks: grade.checks,
    filedAt: new Date().toISOString(), outcome: null,
    originalScore: grade.score, claimRecord: capture
  };
  assert.throws(() => learning.importState({
    schemaVersion: 1, learning: null, vault: [entry]
  }), /Scanner capture validation/);
  assert.strictEqual(store.has("oddity-intelligence-vault-v1"), false,
    "rejected import must not write a partially trusted Vault record");
});

test("Vault import refuses marked Scanner records when the capture verifier is unavailable", () => {
  store.clear();
  const claim = "The agency confirmed the measured threshold was exceeded in 2026.";
  const capture = scannerEvidenceCapture.capture({
    claim,
    sourceUrl: "https://agency.example/report",
    sourceRole: "primary",
    sourceStance: "supporting",
    sourcePassage: "The agency confirmed the measured threshold was exceeded.",
    sourceInspected: true,
    counterSearched: false,
    counterQuery: "",
    assertedCorroboration: 0
  });
  const grade = grader.grade({
    claim, subject: "science", source: "primary",
    corroboration: 0, extraordinary: "ordinary", flags: []
  }, null);
  const entry = {
    id: "scanner-capture-verifier-missing",
    claim, subject: "science", score: grade.score,
    band: grade.band, checks: grade.checks,
    filedAt: new Date().toISOString(), outcome: null,
    originalScore: grade.score, claimRecord: capture
  };
  const savedVerifier = global.ApexVoidXScannerEvidenceCapture;
  try {
    delete global.ApexVoidXScannerEvidenceCapture;
    assert.throws(() => learning.importState({
      schemaVersion: 1, learning: null, vault: [entry]
    }), /Scanner capture verifier unavailable/);
  } finally {
    global.ApexVoidXScannerEvidenceCapture = savedVerifier;
  }
  assert.strictEqual(store.has("oddity-intelligence-vault-v1"), false);
});

test("rename sweep: no Brier-eligible label in production site", () => {
  const site = path.join(__dirname, "..", "site");
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  for (const f of walk(site).filter((f) => /\.(js|html)$/.test(f))) {
    assert.doesNotMatch(fs.readFileSync(f, "utf8"), /Brier-eligible/, f);
  }
});
test("scoring frozen: console no longer feeds click weights into grader", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "site/assets/console.js"), "utf8");
  assert.doesNotMatch(src, /adjustmentFor\(preliminary/);
  assert.match(src, /Scoring frozen/);
});

test("passage-level: source stance alone, trivial and orphaned passages never support", () => {
  const labelOnly = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    sources: [{ id: "p", url: "https://p.example", role: "primary", stance: "supporting" }],
    investigation: INV });
  assert.strictEqual(labelOnly.evidenceState, "investigated-no-support");
  const trivial = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    sources: [{ id: "p", url: "https://p.example", role: "primary" }],
    evidence: [{ sourceId: "p", stance: "supporting", passage: "yes true", quality: "primary" }],
    investigation: INV });
  assert.strictEqual(trivial.evidenceState, "investigated-no-support");
  assert.strictEqual(trivial.evidenceSummary.trivialPassages, 1);
  const orphan = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    evidence: [{ sourceId: "ghost-src", stance: "supporting", passage: PASSAGE, quality: "primary" }],
    investigation: INV });
  assert.strictEqual(orphan.evidenceState, "insufficient-evidence");
  assert.strictEqual(orphan.evidenceSummary.orphanedPassages, 1);
  assert.ok(ef.validateClaimRecord(orphan).errors.some((e) => /unknown source/.test(e)));
});
test("passage-level: anonymous/social/unknown alone insufficient, but can contest", () => {
  for (const q of ["anonymous", "social", "unknown"]) {
    const r = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
      sources: [{ id: "s", url: "https://s.example", role: q, stance: "supporting" }],
      evidence: [{ sourceId: "s", stance: "supporting", passage: PASSAGE, quality: q }],
      investigation: INV });
    assert.strictEqual(r.evidenceState, "insufficient-evidence", q);
    assert.strictEqual(r.evidenceSummary.qualifyingSupportingRoots, 0, q);
  }
  const contestedBySocial = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    sources: [
      { id: "p", url: "https://p.example", role: "reporting" },
      { id: "soc", url: "https://soc.example", role: "social" }],
    evidence: [
      { sourceId: "p", stance: "supporting", passage: PASSAGE, quality: "reporting" },
      { sourceId: "soc", stance: "contradicting", passage: PASSAGE, quality: "social" }],
    investigation: INV });
  assert.strictEqual(contestedBySocial.evidenceState, "contested"); // never supported over a contradicting passage
});
test("contested: both sides with independent-root counts", () => {
  const r = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    sources: [
      { id: "a", url: "https://a.example/x", role: "reporting" },
      { id: "a-copy", url: "https://copy.example/x", syndicatedFrom: "a", role: "reporting" },
      { id: "b", url: "https://b.example/y", role: "expert" },
      { id: "c", url: "https://c.example/z", role: "primary" }],
    evidence: [
      { sourceId: "a", stance: "supporting", passage: PASSAGE, quality: "reporting" },
      { sourceId: "a-copy", stance: "supporting", passage: PASSAGE, quality: "reporting" },
      // b and c carry genuinely distinct text: identical passage
      // content would fingerprint-collapse into a's root instead.
      { sourceId: "b", stance: "supporting", quality: "expert",
        passage: "Independent laboratory analysis reproduced the result across three separate trials" },
      { sourceId: "c", stance: "contradicting", quality: "primary",
        passage: "Official records show the figure remained below the threshold throughout the period" }],
    investigation: INV });
  assert.strictEqual(r.evidenceState, "contested");
  assert.strictEqual(r.evidenceSummary.supportingRoots, 2); // syndicated copy collapsed
  assert.strictEqual(r.evidenceSummary.contradictingRoots, 1);
  assert.strictEqual(r.evidenceSummary.qualifyingSupportingRoots, 2);
  assert.strictEqual(r.evidenceSummary.qualifyingContradictingRoots, 1);
  assert.strictEqual(ef.validateClaimRecord(r).ok, true);
});
test("ghost warnings cap supported and contradictory at insufficient", () => {
  const r = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    sources: [{ id: "p", url: "https://p.example", role: "primary", derivedFrom: "ghost" }],
    evidence: [{ sourceId: "p", stance: "supporting", passage: PASSAGE, quality: "primary" }],
    investigation: INV });
  assert.strictEqual(r.evidenceSummary.ghostCapped, true);
  assert.strictEqual(r.evidenceState, "insufficient-evidence");
  const contra = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    sources: [{ id: "p", url: "https://p.example", role: "primary", syndicatedFrom: "ghost" }],
    evidence: [{ sourceId: "p", stance: "contradicting", passage: PASSAGE, quality: "primary" }],
    investigation: INV });
  assert.strictEqual(contra.evidenceState, "insufficient-evidence");
});
test("url canonicalization: syndication variants collapse to one root", () => {
  const variants = [
    "https://wire.example/story?id=7",
    "http://www.wire.example/story/?utm_source=x&id=7#top",
    "https://m.wire.example/story/amp?id=7&fbclid=abc",
    "https://wire.example/story/index.html?id=7&gclid=xyz",
  ];
  const canon = variants.map((u) => ef.canonicalizeUrl(u));
  assert.ok(canon.every((c) => c === canon[0]), canon.join(" | "));
  const g = ef.independenceGraph(variants.map((url, i) => (
    { id: "s" + i, url, role: "reporting", stance: "supporting" })));
  assert.strictEqual(g.rawSourceCount, 4);
  assert.strictEqual(g.independentBase, 1);
  // Distinct articles / meaningful params do not collapse:
  assert.notStrictEqual(ef.canonicalizeUrl("https://wire.example/story?id=8"), canon[0]);
  assert.notStrictEqual(ef.canonicalizeUrl("https://wire.example/other?id=7"), canon[0]);
});
test("valid search/resolution records required, invalid ones flagged", () => {
  const noCoder = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    investigation: { searched: true, query: "z exceeded", searchedAt: "2026-12-23T00:00:00Z" } });
  assert.strictEqual(noCoder.evidenceState, "not-investigated");
  assert.ok(ef.validateClaimRecord(noCoder).errors.some((e) => /coder/.test(e)));
  const badDate = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    investigation: { searched: true, query: "z exceeded", searchedAt: "2026-02-30", coder: "op" } });
  assert.strictEqual(badDate.evidenceState, "not-investigated");
  const outcomeOnly = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    resolution: { outcome: true } });
  assert.notStrictEqual(outcomeOnly.evidenceState, "resolved-observable");
  assert.ok(ef.validateClaimRecord(outcomeOnly).errors.length >= 3);
  const resolved = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    resolution: { criteria: "official release shows value above 5",
      expectedObservationDate: "2026-12-20", resolvedAt: "2026-12-23T00:00:00Z", outcome: true } });
  assert.strictEqual(resolved.evidenceState, "resolved-observable");
  assert.strictEqual(ef.validateClaimRecord(resolved).ok, true);
});
test("validate recomputes atoms/independence/summary/state/priority: tampering fails", () => {
  const base = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026 and W fell 2%",
    sources: [{ id: "p", url: "https://p.example", role: "primary" }],
    evidence: [{ sourceId: "p", stance: "supporting", passage: PASSAGE, quality: "primary" }],
    investigation: INV, significance: 5, sourceUrl: "https://p.example" });
  assert.strictEqual(ef.validateClaimRecord(base).ok, true);
  const clone = () => JSON.parse(JSON.stringify(base));
  let r = clone(); r.atoms = r.atoms.slice(1);
  assert.ok(ef.validateClaimRecord(r).errors.includes("atoms mismatch"));
  r = clone(); r.independence.independentBase = 9;
  assert.ok(ef.validateClaimRecord(r).errors.includes("independence mismatch"));
  r = clone(); r.evidenceSummary.qualifyingSupportingRoots = 9;
  assert.ok(ef.validateClaimRecord(r).errors.includes("evidenceSummary mismatch"));
  r = clone(); r.evidenceState = "contested";
  assert.ok(ef.validateClaimRecord(r).errors.includes("evidenceState mismatch"));
  r = clone(); r.priority.total = 100; r.priority.components.specificity = 40;
  assert.ok(ef.validateClaimRecord(r).errors.includes("priority mismatch"));
  // Stored graph cannot launder state: state recomputes from sources.
  r = clone(); r.sources[0].derivedFrom = "ghost";
  assert.strictEqual(ef.evidenceStateOf(r), "insufficient-evidence");
});
test("priority capped at 100 and resistant to vague padding", () => {
  const max = ef.priorityFor({ claim: "Central Bank raised rates 0.25% on 2026-12-01 and will exceed 5% by 2027",
    sourceUrl: "https://cb.example", significance: 99, resolutionDate: "2027-01-01",
    evidenceState: "contested" });
  assert.strictEqual(max.total, 100);
  assert.ok(max.rawTotal > 100 && max.capped);
  const padded = "secret huge massive thing they will do soon ".repeat(30);
  const filler = "secret huge massive insider breaking " +
    Array.from({ length: 60 }, (_, i) =>
      "filler" + String.fromCharCode(97 + (i % 26)) + String.fromCharCode(97 + Math.floor(i / 26))).join(" ");
  for (const claim of [padded, filler]) {
    const p = ef.priorityFor({ claim });
    assert.ok(p.specificity.score <= 2, claim.slice(0, 40));
    assert.strictEqual(p.specificity.falsifiable, false);
    assert.ok(p.total < max.total);
  }
  // Non-URL verifiability / invalid resolution date earn nothing:
  const fake = ef.priorityFor({ claim: "Z exceeded 5", sourceUrl: "trust me",
    resolutionDate: "next Tuesday" });
  assert.strictEqual(fake.components.verifiability, 0);
  assert.strictEqual(fake.components.timeSensitivity, 0);
});

test("fingerprint: same passage syndicated across domains collapses to one root", () => {
  // No shared URL, origin or derivation link — content alone links them.
  const variants = [
    PASSAGE,
    "  THE AGENCY CONFIRMED THE MEASURED VALUE EXCEEDED THE STATED THRESHOLD!! ",
    "The agency confirmed the measured value exceeded the stated threshold — Reuters",
    "agency confirmed the measured value exceeded the stated threshold",
  ];
  const r = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    sources: variants.map((_, i) => (
      { id: "s" + i, url: "https://outlet" + i + ".example/story" + i, role: "reporting" })),
    evidence: variants.map((passage, i) => (
      { sourceId: "s" + i, stance: "supporting", passage, quality: "reporting" })),
    investigation: INV });
  assert.strictEqual(r.independence.independentBase, 4); // graph alone sees 4 sources
  assert.strictEqual(r.evidenceSummary.supportingRoots, 1); // content sees one passage
  assert.strictEqual(r.evidenceSummary.qualifyingSupportingRoots, 1);
  assert.strictEqual(r.evidenceSummary.syndicationCollapsedPassages, 3);
  assert.strictEqual(r.evidenceState, "supported");
  assert.strictEqual(ef.validateClaimRecord(r).ok, true);
  // Fingerprint itself is case/punctuation/spacing invariant:
  assert.strictEqual(ef.passageFingerprint(variants[0]), ef.passageFingerprint(variants[1]));
  // Genuinely distinct supporting passages stay independent:
  const distinct = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    sources: [
      { id: "a", url: "https://a.example", role: "reporting" },
      { id: "b", url: "https://b.example", role: "expert" }],
    evidence: [
      { sourceId: "a", stance: "supporting", passage: PASSAGE, quality: "reporting" },
      { sourceId: "b", stance: "supporting", quality: "expert",
        passage: "Independent laboratory analysis reproduced the result across three separate trials" }],
    investigation: INV });
  assert.strictEqual(distinct.evidenceSummary.qualifyingSupportingRoots, 2);
  assert.strictEqual(distinct.evidenceSummary.syndicationCollapsedPassages, 0);
});
test("trivial/orphan contradicting passage blocks supported, surfaces contested", () => {
  const base = { claim: "Z exceeded 5 in 2026",
    sources: [{ id: "p", url: "https://p.example", role: "primary" }],
    investigation: INV };
  const support = { sourceId: "p", stance: "supporting", passage: PASSAGE, quality: "primary" };
  const trivialContra = ef.createClaimRecord({ ...base, evidence: [support,
    { sourceId: "p", stance: "contradicting", passage: "no, false", quality: "primary" }] });
  assert.strictEqual(trivialContra.evidenceSummary.trivialContradictingPassages, 1);
  assert.strictEqual(trivialContra.evidenceState, "contested"); // never supported over it
  const orphanContra = ef.createClaimRecord({ ...base, evidence: [support,
    { sourceId: "nowhere", stance: "contradicting", passage: PASSAGE, quality: "primary" }] });
  assert.strictEqual(orphanContra.evidenceSummary.orphanedContradictingPassages, 1);
  assert.strictEqual(orphanContra.evidenceState, "contested");
  // Symmetric: trivial supporting passage blocks clean contradictory.
  const trivialSupp = ef.createClaimRecord({ ...base, evidence: [
    { sourceId: "p", stance: "contradicting", passage: PASSAGE, quality: "primary" },
    { sourceId: "p", stance: "supporting", passage: "yes true", quality: "primary" }] });
  assert.strictEqual(trivialSupp.evidenceState, "contested");
  // Trivial contradicting alone is insufficient, not investigated-no-support:
  const alone = ef.createClaimRecord({ ...base, evidence: [
    { sourceId: "p", stance: "contradicting", passage: "no, false", quality: "primary" }] });
  assert.strictEqual(alone.evidenceState, "insufficient-evidence");
});
test("unknown-role source cannot qualify via self-asserted primary quality", () => {
  for (const [role, quality] of [["unknown", "primary"], ["unknown", "expert"],
      ["anonymous", "primary"], ["social", "expert"], ["primary", "social"]]) {
    const r = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
      sources: [{ id: "s", url: "https://s.example", role }],
      evidence: [{ sourceId: "s", stance: "supporting", passage: PASSAGE, quality }],
      investigation: INV });
    assert.strictEqual(r.evidenceSummary.qualifyingSupportingRoots, 0, role + "/" + quality);
    assert.strictEqual(r.evidenceState, "insufficient-evidence", role + "/" + quality);
  }
  // Quality may downgrade but never upgrade; role alone still qualifies:
  for (const [role, quality] of [["reporting", "primary"], ["expert", "unknown"],
      ["primary", "unknown"], ["expert", "reporting"]]) {
    const r = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
      sources: [{ id: "s", url: "https://s.example", role }],
      evidence: [{ sourceId: "s", stance: "supporting", passage: PASSAGE, quality }],
      investigation: INV });
    assert.strictEqual(r.evidenceSummary.qualifyingSupportingRoots, 1, role + "/" + quality);
    assert.strictEqual(r.evidenceState, "supported", role + "/" + quality);
  }
});
test("resolution date consistency: cannot resolve before expected observation", () => {
  const early = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    resolution: { criteria: "official release shows value above 5",
      expectedObservationDate: "2026-12-31", resolvedAt: "2026-12-23T00:00:00Z", outcome: true } });
  assert.notStrictEqual(early.evidenceState, "resolved-observable");
  assert.ok(ef.validateClaimRecord(early).errors.some((e) => /before expectedObservationDate/.test(e)));
  const sameDay = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    resolution: { criteria: "official release shows value above 5",
      expectedObservationDate: "2026-12-23", resolvedAt: "2026-12-23", outcome: false } });
  assert.strictEqual(sameDay.evidenceState, "resolved-observable");
  assert.strictEqual(ef.validateClaimRecord(sameDay).ok, true);
  // Half-resolution and malformed pending dates are flagged;
  // clean pre-registration (criteria + future date, no outcome) is not.
  const half = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    resolution: { criteria: "official release shows value above 5",
      expectedObservationDate: "2026-12-20", resolvedAt: "2026-12-23T00:00:00Z" } });
  assert.ok(ef.validateClaimRecord(half).errors.some((e) => /resolvedAt without outcome/.test(e)));
  const pending = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    resolution: { criteria: "official release shows value above 5",
      expectedObservationDate: "2027-06-30" } });
  assert.notStrictEqual(pending.evidenceState, "resolved-observable");
  assert.strictEqual(ef.validateClaimRecord(pending).ok, true);
  const badPending = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    resolution: { expectedObservationDate: "2027-02-30" } });
  assert.ok(ef.validateClaimRecord(badPending).errors.length >= 1);
});
test("validate recomputes specificity/nodes/asserted/stance: tampering fails", () => {
  const base = ef.createClaimRecord({ claim: "Z exceeded 5 in 2026",
    sources: [{ id: "p", url: "https://p.example", role: "primary" }],
    evidence: [{ sourceId: "p", stance: "supporting", passage: PASSAGE, quality: "primary" }],
    investigation: INV, assertedCorroboration: 3, stance: "negative" });
  assert.strictEqual(base.stance, "positive"); // computed, not operator-asserted
  assert.strictEqual(base.assertedStance, "negative"); // assertion preserved separately
  assert.strictEqual(base.corroborationDiscrepancy, 2); // asserted 3 - 1 qualifying root
  assert.strictEqual(ef.validateClaimRecord(base).ok, true); // gap disclosed, not an error
  const clone = () => JSON.parse(JSON.stringify(base));
  let r = clone(); r.priority.specificity.score = 10;
  assert.ok(ef.validateClaimRecord(r).errors.includes("priority mismatch"), "specificity");
  r = clone(); r.priority.rawTotal = 999; r.priority.capped = true;
  assert.ok(ef.validateClaimRecord(r).errors.includes("priority mismatch"), "rawTotal");
  r = clone(); r.independence.nodes[0].role = "social";
  assert.ok(ef.validateClaimRecord(r).errors.includes("independence mismatch"), "nodes");
  r = clone(); r.independence.edges.push({ from: "p", to: "ghost", relation: "derivedFrom" });
  assert.ok(ef.validateClaimRecord(r).errors.includes("independence mismatch"), "edges");
  r = clone(); r.independence.rootOf.p = "elsewhere";
  assert.ok(ef.validateClaimRecord(r).errors.includes("independence mismatch"), "rootOf");
  r = clone(); r.assertedCorroboration = 99;
  assert.ok(ef.validateClaimRecord(r).errors.includes("assertedCorroboration out of bounds"));
  r = clone(); r.assertedCorroboration = 1; // in bounds, but discrepancy no longer matches
  assert.ok(ef.validateClaimRecord(r).errors.includes("corroborationDiscrepancy mismatch"));
  r = clone(); r.corroborationDiscrepancy = 0;
  assert.ok(ef.validateClaimRecord(r).errors.includes("corroborationDiscrepancy mismatch"));
  r = clone(); r.assertedCorroborationNote = "verified independent";
  assert.ok(ef.validateClaimRecord(r).errors.includes("assertedCorroborationNote mismatch"));
  r = clone(); r.stance = "negative";
  assert.ok(ef.validateClaimRecord(r).errors.includes("stance mismatch"));
  r = clone(); r.assertedStance = "bogus";
  assert.ok(ef.validateClaimRecord(r).errors.includes("assertedStance invalid"));
});

test("syndication threshold: containment >=0.70 lightly edited wire copy collapses, distinct separate", () => {
  // 15 unique words. The edited copy substitutes 3 (agency->officials,
  // confirmed->said, exceeded->passed): 12/15 = 0.80 containment of
  // the smaller word set, Jaccard only 12/18 — exactly the syndication
  // threshold, so it is one root, not corroboration.
  const wire = "The agency confirmed on Tuesday that the measured river level " +
    "exceeded the stated flood threshold near Springfield";
  const edited = "Officials said on Tuesday that the measured river level " +
    "passed the stated flood threshold near Springfield";
  const excerpt = "The agency confirmed on Tuesday that the measured river level " +
    "exceeded the stated flood threshold";
  const record = (passages) => ef.createClaimRecord({
    claim: "River level exceeded the flood threshold near Springfield in 2026",
    sources: passages.map((_, i) => (
      { id: "outlet" + i, url: "https://outlet" + i + ".example/story" + i, role: "reporting" })),
    evidence: passages.map((passage, i) => (
      { sourceId: "outlet" + i, stance: "supporting", passage, quality: "reporting" })),
    investigation: INV });
  const collapsed = record([wire, edited, excerpt]);
  assert.strictEqual(collapsed.independence.independentBase, 3); // graph sees 3 outlets
  assert.strictEqual(collapsed.evidenceSummary.supportingRoots, 1); // content sees one wire passage
  assert.strictEqual(collapsed.evidenceSummary.qualifyingSupportingRoots, 1);
  assert.strictEqual(collapsed.evidenceSummary.syndicationCollapsedPassages, 2);
  assert.strictEqual(ef.validateClaimRecord(collapsed).ok, true);

  // Below threshold stays separate: heavier rewrite under 0.70
  // containment, so the boundary does not over-collapse.
  const belowThreshold = "Officials announced Wednesday that the recorded creek depth " +
    "passed the stated flood threshold near Riverton";
  const below = record([wire, belowThreshold]);
  assert.strictEqual(below.evidenceSummary.supportingRoots, 2);
  assert.strictEqual(below.evidenceSummary.qualifyingSupportingRoots, 2);
  assert.strictEqual(below.evidenceSummary.syndicationCollapsedPassages, 0);
  assert.strictEqual(ef.validateClaimRecord(below).ok, true);

  // Genuinely distinct passage on the same topic (shared vocabulary
  // only: springfield/the/river/flood) remains an independent root.
  const distinct = record([wire,
    "Springfield residents sandbagged homes along the river after flood " +
    "warnings were issued for low lying neighbourhoods"]);
  assert.strictEqual(distinct.evidenceSummary.supportingRoots, 2);
  assert.strictEqual(distinct.evidenceSummary.qualifyingSupportingRoots, 2);
  assert.strictEqual(distinct.evidenceSummary.syndicationCollapsedPassages, 0);
  assert.strictEqual(ef.validateClaimRecord(distinct).ok, true);
});
