"use strict";
/* Feasibility milestone: working-platform feasibility separate from
   proven native intelligence. Core schema + two non-crypto domain
   adapters + end-to-end flow (intake -> evidence -> CE assessment ->
   Vault/CE store -> ledger lock -> human review -> export bundle)
   + honest metrics + UI wiring. Fixtures are synthetic/hypothetical
   and labelled as such; nothing here is real-world accuracy
   evidence, nothing publishes, rating stays 3.8/5. Same-model
   implementation tests — unverified, not independent corroboration. */
const test = require("node:test"), assert = require("node:assert");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const core = require("../site/assets/core-schema.js");
const adapters = require("../site/assets/domain-adapters.js");
const pf = require("../site/assets/platform-flow.js");
const ceStore = require("../site/assets/ce-assessment-store.js");
const ledger = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");

const NOW = "2026-12-27T12:00:00.000Z";
const AGENT = { id: "agent-1", kind: "agent" };
const HUMAN = { id: "owner", kind: "human" };

function mockStorage(seed) {
  const map = new Map(Object.entries(seed || {}));
  return { map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k) };
}
const ECON_INPUT = { indicator: "cpi-inflation", comparator: "at-or-below",
  threshold: 2.4, period: "December 2026",
  jurisdiction: "Canada (hypothetical fixture)",
  deadline: "2027-01-20T13:30:00.000Z" };
const SCI_INPUT = { measure: "temperature-anomaly", comparator: "at-or-above",
  threshold: 1.5, period: "January 2027",
  dataset: "Hypothetical observational dataset (fixture)",
  baseline: "pre-industrial (fixture)", deadline: "2027-03-31T00:00:00.000Z" };

function runDomain(platform, domain, input) {
  const fixture = adapters.getAdapter(domain).fixtures({ now: NOW });
  const intake = platform.intakeClaim(domain, input, AGENT,
    { now: NOW, origin: "synthetic-fixture" });
  assert.strictEqual(intake.claim.id, fixture.claim.id,
    "adapter normalization is deterministic and matches its fixture");
  fixture.evidence.forEach((e) =>
    platform.addEvidence(intake.claim.id, e, AGENT, { now: NOW }));
  const assessed = platform.assessClaim(intake.claim.id, AGENT, { now: NOW });
  const locked = platform.lockPredictionForClaim(intake.claim.id, {
    probability: 0.55, comparatorProbability: 0.5,
    counterSearch: "Searched for contradicting primary evidence and revisions (fixture)",
    notAlreadyResolved: true }, AGENT, { now: NOW });
  return { fixture, intake, assessed, locked };
}

/* ---- 1) core schema ---- */
test("core schema: all six record types validate; envelope is versioned", () => {
  assert.strictEqual(core.SCHEMA_VERSION, "apexvoidx.core.v1");
  assert.deepStrictEqual(core.RECORD_TYPES,
    ["claim", "evidence", "assessment", "prediction", "resolution", "review"]);
  const claim = adapters.getAdapter("economics-official-statistics")
    .fixtures({ now: NOW }).claim;
  assert.strictEqual(core.validateRecord(claim, { now: NOW }).ok, true);
  const wrongVersion = Object.assign({}, claim, { schemaVersion: "apexvoidx.core.v99" });
  assert.strictEqual(core.validateRecord(wrongVersion).ok, false,
    "unknown schema version refused, never reinterpreted");
  const noUnknowns = Object.assign({}, claim); delete noUnknowns.unknowns;
  assert.strictEqual(core.validateRecord(noUnknowns).ok, false,
    "unknowns must be explicit");
  const published = Object.assign({}, claim, { published: true });
  assert.strictEqual(core.validateRecord(published).ok, false,
    "a core record can never carry published:true");
});

test("core schema: abstaining assessment has no headline number", () => {
  const base = { id: "asmt-x-1", claimId: "claim-0123456789abcdef",
    state: "contested", probability: 0.5, interval: [0.1, 0.9],
    independentRoots: 2, engineVersion: "ce-test", evidenceIds: [],
    provenance: { origin: "agent", actorId: "agent-1", actorKind: "agent" },
    unknowns: ["second independent root"] };
  const abstaining = core.makeRecord("assessment", Object.assign({}, base,
    { abstain: true, headlineProbability: null,
      abstainReasons: ["contested"] }), { now: NOW });
  assert.strictEqual(core.validateRecord(abstaining).ok, true);
  const quotable = Object.assign({}, abstaining, { headlineProbability: 0.5 });
  assert.strictEqual(core.validateRecord(quotable).ok, false);
  const noReasons = Object.assign({}, abstaining, { abstainReasons: [] });
  assert.strictEqual(core.validateRecord(noReasons).ok, false);
});

test("core schema: evidence provenance, hash and synthetic labelling enforced", () => {
  const ev = adapters.getAdapter("science-measurement")
    .fixtures({ now: NOW }).evidence[0];
  assert.strictEqual(core.validateRecord(ev, { now: NOW }).ok, true);
  const realLooking = JSON.parse(JSON.stringify(ev));
  realLooking.provenance.url = "https://www.nature.com/articles/fake";
  assert.strictEqual(core.validateRecord(realLooking, { now: NOW }).ok, false,
    "synthetic fixture must not wear a real-looking source URL");
  const badHash = JSON.parse(JSON.stringify(ev));
  badHash.provenance.passageSha256 = "0".repeat(64);
  assert.strictEqual(core.validateRecord(badHash, { now: NOW }).ok, false);
  const noLocator = JSON.parse(JSON.stringify(ev));
  delete noLocator.provenance.locator;
  assert.strictEqual(core.validateRecord(noLocator, { now: NOW }).ok, false);
});

test("core schema: prediction/resolution/review honesty rules", () => {
  const pred = core.makeRecord("prediction", {
    id: "pred-x-1", proposition: "Measured value exceeds 10 by 2027-03-01",
    probability: 0.6, comparatorProbability: 0.5, status: "locked",
    lockedAt: NOW, notAlreadyResolved: true,
    resolution: { test: "Official dataset value exceeds 10",
      sourceOfTruth: "Official dataset first release",
      deadline: "2027-03-01T00:00:00.000Z", timezone: "UTC",
      tieRule: "tie counts false", voidRule: "void only if discontinued" },
    provenance: { origin: "agent", actorKind: "agent" }, unknowns: [] },
    { now: NOW });
  assert.strictEqual(core.validateRecord(pred).ok, true);
  const backdated = Object.assign({}, pred, { lockedAt: "2027-03-02T00:00:00.000Z" });
  assert.strictEqual(core.validateRecord(backdated).ok, false);
  const noComparator = Object.assign({}, pred); delete noComparator.comparatorProbability;
  assert.strictEqual(core.validateRecord(noComparator).ok, false);

  const res = core.makeRecord("resolution", {
    id: "resolution-pred-x-1", predictionId: "pred-x-1",
    outcomeType: "resolved", outcome: 1, executedCheck: true,
    checkSource: "Official dataset first release",
    resolvedAt: "2027-03-02T00:00:00.000Z",
    provenance: { origin: "human", actorKind: "human" }, unknowns: [] },
    { now: NOW });
  assert.strictEqual(core.validateRecord(res).ok, true);
  assert.strictEqual(core.validateRecord(
    Object.assign({}, res, { executedCheck: false })).ok, false,
    "no executed check, no scored resolution");
  assert.strictEqual(core.validateRecord(Object.assign({}, res,
    { outcomeType: "void", outcome: 1, ruleCitation: "locked void rule" })).ok,
    false, "void is unscored");

  const review = core.makeRecord("review", {
    id: "review-x-1", subjectId: "asmt-x-1", subjectType: "assessment",
    decision: "approved", submittedBy: AGENT, reviewer: HUMAN,
    decidedAt: NOW, rationale: "Evidence and abstention are honest",
    publicationStatus: "unpublished",
    provenance: { origin: "system", actorKind: "system" }, unknowns: [] },
    { now: NOW });
  assert.strictEqual(core.validateRecord(review).ok, true);
  assert.strictEqual(core.validateRecord(Object.assign({}, review,
    { reviewer: { id: "agent-2", kind: "agent" } })).ok, false,
    "agent cannot approve");
  assert.strictEqual(core.validateRecord(Object.assign({}, review,
    { submittedBy: HUMAN })).ok, false, "no self-approval");
  assert.strictEqual(core.validateRecord(Object.assign({}, review,
    { publicationStatus: "published" })).ok, false,
    "approval is not publication");
});

/* ---- 2) domain adapters ---- */
test("adapters: interface complete for both non-crypto domains", () => {
  const list = adapters.listAdapters();
  assert.deepStrictEqual(list.map((a) => a.domain),
    ["economics-official-statistics", "science-measurement"]);
  list.forEach((a) => assert.strictEqual(a.interfaceOk, true));
  assert.strictEqual(adapters.validateAdapter({ domain: "x" }).ok, false);
  assert.strictEqual(adapters.getAdapter("crypto"), null);
});

test("adapters: normalize/requirements/resolution/validate per domain", () => {
  const econ = adapters.getAdapter("economics-official-statistics");
  const claim = econ.normalizeClaim(ECON_INPUT,
    { now: NOW, origin: "synthetic-fixture", actorKind: "system" });
  assert.match(claim.text, /CPI inflation/);
  assert.strictEqual(claim.domain, "economics-official-statistics");
  assert.strictEqual(econ.validate(claim, { now: NOW }).ok, true);
  assert.deepStrictEqual(econ.evidenceRequirements(claim).map((r) => r.role),
    ["primary", "support", "counter", "independence", "resolution"]);
  const res = econ.resolutionSource(claim, ECON_INPUT);
  assert.match(res.sourceOfTruth, /statistics agency CPI/);
  assert.match(res.tieRule, /exactly at the threshold/);
  assert.strictEqual(econ.validate(
    { indicator: "made-up", threshold: 1 }, { now: NOW }).ok, false);
  assert.strictEqual(econ.validate(
    { indicator: "cpi-inflation" }, { now: NOW }).ok, false,
    "numeric threshold required");

  const sci = adapters.getAdapter("science-measurement");
  const sClaim = sci.normalizeClaim(SCI_INPUT,
    { now: NOW, origin: "synthetic-fixture", actorKind: "system" });
  assert.match(sClaim.text, /temperature anomaly/);
  assert.strictEqual(sci.validate(sClaim, { now: NOW }).ok, true);
  assert.match(sci.resolutionSource(sClaim, SCI_INPUT).sourceOfTruth,
    /observational dataset/);
  assert.strictEqual(sci.validate(
    { measure: "made-up", threshold: 1 }, { now: NOW }).ok, false);
});

test("adapters: fixtures are synthetic/hypothetical and labelled everywhere", () => {
  for (const domain of ["economics-official-statistics", "science-measurement"]) {
    const f = adapters.getAdapter(domain).fixtures({ now: NOW });
    assert.strictEqual(f.synthetic, true);
    assert.match(f.label, /synthetic\/hypothetical/);
    assert.strictEqual(f.claim.provenance.origin, "synthetic-fixture");
    assert.strictEqual(f.claim.provenance.synthetic, true);
    f.evidence.forEach((e) => {
      assert.strictEqual(e.provenance.synthetic, true);
      assert.match(e.provenance.url, /example\.test/);
      assert.match(e.passage, /Hypothetical fixture/);
      assert.strictEqual(core.validateRecord(e, { now: NOW }).ok, true);
    });
    assert.deepStrictEqual(f.evidence.map((e) => e.stance).sort(),
      ["contradicting", "supporting"], "support and contra both present");
  }
});

test("schema reuse: both domains produce the same core record shapes", () => {
  const shapes = ["economics-official-statistics", "science-measurement"]
    .map((d) => {
      const f = adapters.getAdapter(d).fixtures({ now: NOW });
      return { claimKeys: Object.keys(f.claim).sort(),
        evidenceKeys: Object.keys(f.evidence[0]).sort(),
        schema: f.claim.schemaVersion };
    });
  assert.deepStrictEqual(shapes[0].claimKeys, shapes[1].claimKeys);
  assert.deepStrictEqual(shapes[0].evidenceKeys, shapes[1].evidenceKeys);
  assert.strictEqual(shapes[0].schema, shapes[1].schema);
});

/* ---- 3) end-to-end flow ---- */
test("end-to-end: economics claim intake -> evidence -> CE -> Vault -> ledger -> review -> bundle", () => {
  const storage = mockStorage();
  const platform = pf.createPlatform({ storage, now: NOW });
  const { intake, assessed, locked } = runDomain(platform,
    "economics-official-statistics", ECON_INPUT);
  assert.strictEqual(assessed.assessment.recordType, "assessment");
  assert.strictEqual(assessed.assessment.claimId, intake.claim.id);
  assert.strictEqual(assessed.assessment.abstain, true,
    "support+contra fixture is contested: abstention, no headline");
  assert.strictEqual(assessed.assessment.headlineProbability, null);
  assert.strictEqual(core.validateRecord(assessed.assessment).ok, true);
  /* Vault/CE store holds the append-only entry, hash-chained. */
  const history = ceStore.historyFor(storage, intake.claim.id);
  assert.strictEqual(history.length, 1);
  assert.strictEqual(history[0].hash, assessed.vaultEntry.hash);
  /* Ledger lock: future resolution, comparator, hash chain verifies. */
  assert.strictEqual(locked.ledgerRecord.status, "locked");
  assert.strictEqual(locked.ledgerRecord.comparatorProbability, 0.5);
  assert.ok(Date.parse(locked.ledgerRecord.deadline) > Date.parse(NOW));
  assert.strictEqual(ledger.verifyLedger(platform.ledgerRecords()).ok, true);
  assert.strictEqual(core.validateRecord(locked.prediction).ok, true);
  /* Review queue: pending, unpublished, human decides. */
  assert.strictEqual(assessed.review.decision, "pending");
  assert.strictEqual(assessed.review.publicationStatus, "unpublished");
  const decided = platform.decideReview(assessed.review.id, {
    decision: "request-evidence", reviewer: HUMAN,
    rationale: "Need a second independent root" }, { now: NOW });
  assert.strictEqual(decided.review.decision, "request-evidence");
  assert.strictEqual(decided.published, false);
  /* Export bundle validates and imports into an empty store. */
  const bundle = platform.exportBundle({ now: NOW });
  assert.strictEqual(bundle.publicationStatus, "unpublished");
  assert.strictEqual(pf.validateBundle(bundle, { now: NOW }).ok, true);
  const storage2 = mockStorage();
  const platform2 = pf.createPlatform({ storage: storage2, now: NOW });
  const summary = platform2.importBundle(bundle, { now: NOW });
  assert.strictEqual(summary.published, false);
  assert.strictEqual(summary.ledgerRecords, 1);
  assert.strictEqual(platform2.metrics({ now: NOW }).counts.claims, 1);
  assert.strictEqual(ceStore.historyFor(storage2, intake.claim.id).length, 1);
  /* Re-import is idempotent, never duplicating locked records. */
  const again = platform2.importBundle(bundle, { now: NOW });
  assert.strictEqual(again.ledgerRecords, 0);
  assert.strictEqual(platform2.ledgerRecords().length, 1);
});

test("end-to-end: second domain reuses the identical flow (schema reuse proof)", () => {
  const storage = mockStorage();
  const platform = pf.createPlatform({ storage, now: NOW });
  runDomain(platform, "economics-official-statistics", ECON_INPUT);
  const sci = runDomain(platform, "science-measurement", SCI_INPUT);
  assert.strictEqual(sci.intake.claim.domain, "science-measurement");
  assert.strictEqual(platform.ledgerRecords().length, 2);
  assert.strictEqual(ledger.verifyLedger(platform.ledgerRecords()).ok, true,
    "one hash-chained ledger across domains");
  const bundle = platform.exportBundle({ now: NOW });
  assert.strictEqual(pf.validateBundle(bundle, { now: NOW }).ok, true);
  assert.deepStrictEqual(bundle.claims.map((c) => c.domain).sort(),
    ["economics-official-statistics", "science-measurement"]);
});

test("review queue: agent cannot self-approve; decisions recorded once", () => {
  const storage = mockStorage();
  const platform = pf.createPlatform({ storage, now: NOW });
  const { assessed } = runDomain(platform,
    "economics-official-statistics", ECON_INPUT);
  assert.throws(() => platform.decideReview(assessed.review.id, {
    decision: "approved", reviewer: AGENT, rationale: "looks fine" },
    { now: NOW }), /human reviewer/);
  assert.throws(() => platform.decideReview(assessed.review.id, {
    decision: "approved", reviewer: { id: "agent-1", kind: "human" },
    rationale: "same id as submitter" }, { now: NOW }), /own submission/);
  const ok = platform.decideReview(assessed.review.id, {
    decision: "approved", reviewer: HUMAN,
    rationale: "Abstention and provenance are honest" }, { now: NOW });
  assert.strictEqual(ok.review.decision, "approved");
  assert.strictEqual(ok.published, false,
    "approval never publishes");
  assert.throws(() => platform.decideReview(assessed.review.id, {
    decision: "rejected", reviewer: HUMAN, rationale: "changed my mind" },
    { now: NOW }), /already decided/);
});

test("flow refusals: unknown domain/claim, bad evidence, lock without deadline", () => {
  const storage = mockStorage();
  const platform = pf.createPlatform({ storage, now: NOW });
  assert.throws(() => platform.intakeClaim("crypto", {}, AGENT, { now: NOW }),
    /unknown domain adapter/);
  const fixture = adapters.getAdapter("economics-official-statistics")
    .fixtures({ now: NOW });
  assert.throws(() => platform.addEvidence("claim-nope", fixture.evidence[0],
    AGENT, { now: NOW }), /unknown claim/);
  const intake = platform.intakeClaim("economics-official-statistics",
    { indicator: "policy-rate", comparator: "at-or-below", threshold: 2.75,
      period: "January 2027" }, AGENT, { now: NOW });
  const wrongClaim = JSON.parse(JSON.stringify(fixture.evidence[0]));
  assert.throws(() => platform.addEvidence(intake.claim.id, wrongClaim,
    AGENT, { now: NOW }), /does not match/);
  assert.throws(() => platform.lockPredictionForClaim(intake.claim.id, {
    probability: 0.6, comparatorProbability: 0.5,
    counterSearch: "Searched for contrary guidance", notAlreadyResolved: true },
    AGENT, { now: NOW }), /jurisdiction is required before locking|deadline is required/);
});

test("bundle tampering is refused on validate and import", () => {
  const storage = mockStorage();
  const platform = pf.createPlatform({ storage, now: NOW });
  runDomain(platform, "science-measurement", SCI_INPUT);
  const bundle = platform.exportBundle({ now: NOW });
  const tampered = JSON.parse(JSON.stringify(bundle));
  tampered.ledger.records[0].probability = 0.99;
  assert.strictEqual(pf.validateBundle(tampered, { now: NOW }).ok, false);
  const platform2 = pf.createPlatform({ storage: mockStorage(), now: NOW });
  assert.throws(() => platform2.importBundle(tampered, { now: NOW }),
    /import refused/);
  const published = JSON.parse(JSON.stringify(bundle));
  published.publicationStatus = "published";
  assert.strictEqual(pf.validateBundle(published, { now: NOW }).ok, false);
});

/* ---- 4) honest metrics ---- */
test("metrics: counts, resolved N, Brier null at N=0, coverage/abstention, review queue", () => {
  const storage = mockStorage();
  const platform = pf.createPlatform({ storage, now: NOW });
  const empty = platform.metrics({ now: NOW });
  assert.strictEqual(empty.resolvedN, 0);
  assert.strictEqual(empty.brier, null);
  assert.strictEqual(empty.coverage, null);
  assert.strictEqual(empty.accuracyClaim, null);
  runDomain(platform, "economics-official-statistics", ECON_INPUT);
  runDomain(platform, "science-measurement", SCI_INPUT);
  const m = platform.metrics({ now: NOW });
  assert.deepStrictEqual(m.counts, { claims: 2, evidence: 4, assessments: 2,
    vaultClaims: 2, vaultAssessments: 2, lockedPredictions: 2, reviews: 2 });
  assert.strictEqual(m.resolvedN, 0);
  assert.strictEqual(m.brier, null, "Brier null when N=0, never 0 or estimated");
  assert.strictEqual(m.comparatorBrier, null);
  assert.strictEqual(m.beatsComparator, null);
  assert.strictEqual(m.coverage, null,
    "coverage excludes synthetic fixture assessments (no real assessments)");
  assert.strictEqual(m.abstentionRate, null);
  assert.strictEqual(m.syntheticCoverage, 0);
  assert.strictEqual(m.syntheticAbstentionRate, 1);
  assert.strictEqual(m.syntheticCounts.claims, 2);
  assert.strictEqual(m.realCounts.claims, 0);
  assert.strictEqual(m.ledgerValid, true);
  assert.strictEqual(m.invalidLedger, false);
  assert.strictEqual(m.reviewQueue.pending, 2);
  assert.match(m.accuracyNote, /no accuracy claim/);
  assert.match(m.rating, /3\.8\/5.*4\.5 goal not achieved/);
});

test("metrics: cohort 45/60 is recorded static, labelled not live", () => {
  const m = pf.computeMetrics({});
  assert.strictEqual(m.cohort.included, 45);
  assert.strictEqual(m.cohort.target, 60);
  assert.strictEqual(m.cohort.live, false);
  assert.match(m.cohort.label, /recorded 2026-12-26, not live-read/);
});

/* ---- 5) UI wiring ---- */
test("UI wiring: scripts in dependency order, panel + export + honest labels in page", () => {
  const html = fs.readFileSync(path.join(__dirname, "..",
    "site/intelligence/index.html"), "utf8");
  const srcs = [...html.matchAll(/src="\.\.\/assets\/([^"]+)"/g)].map((m) => m[1]);
  const at = (n) => srcs.indexOf(n);
  for (const n of ["core-schema.js", "domain-adapters.js",
                   "platform-flow.js", "platform-ui.js"])
    assert.ok(at(n) >= 0, n + " included");
  assert.ok(at("competitive-engine.js") < at("core-schema.js"));
  assert.ok(at("ce-assessment-store.js") < at("platform-flow.js"));
  assert.ok(at("prediction-ledger.js") < at("platform-flow.js"));
  assert.ok(at("core-schema.js") < at("domain-adapters.js"));
  assert.ok(at("domain-adapters.js") < at("platform-flow.js"));
  assert.ok(at("platform-flow.js") < at("platform-ui.js"));
  for (const id of ["platform-panel", "platform-export", "platform-reviewer",
                    "platform-rationale", "platform-review-queue", "platform-note"])
    assert.ok(html.includes('id="' + id + '"'), id + " present");
  assert.match(html, /Working-platform feasibility, separate from proven native intelligence/);
  assert.match(html, /approval is not publication/);
  assert.match(html, /Brier is null while resolved N=0/);
  assert.match(html, /cohort figure is recorded, not live-read/);
  assert.match(html, /Rating remains 3\.8\/5; the 4\.5 goal is not achieved/);
});

test("UI behaviour (vm, fake DOM): panel renders honest metrics; export validates", () => {
  const root = path.join(__dirname, "..");
  const storage = mockStorage();
  /* Seed real platform state through the Node modules first. */
  const platform = pf.createPlatform({ storage, now: NOW });
  runDomain(platform, "economics-official-statistics", ECON_INPUT);
  const elements = {};
  function makeEl(id) {
    return { id, value: "", textContent: "", className: "", type: "",
      children: [], listeners: {}, firstChild: null,
      addEventListener(t, fn) { this.listeners[t] = fn; },
      appendChild(c) { this.children.push(c); this.firstChild = this.children[0]; },
      removeChild(c) { this.children = this.children.filter((x) => x !== c);
        this.firstChild = this.children[0] || null; },
      click() { if (this.listeners.click) this.listeners.click(); },
      remove() {} };
  }
  for (const id of ["platform-panel", "platform-note", "platform-review-queue",
                    "platform-export", "platform-refresh", "platform-reviewer",
                    "platform-rationale"])
    elements[id] = makeEl(id);
  const sandbox = { console, URL, TextEncoder, Blob,
    document: { getElementById: (id) => elements[id] || null,
      createElement: () => makeEl(""),
      body: { appendChild() {} } },
    localStorage: storage, setTimeout };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const name of ["claim-id.js", "atomic-store.js", "competitive-engine.js",
                      "ce-assessment-store.js", "prediction-ledger.js",
                      "core-schema.js", "domain-adapters.js",
                      "platform-flow.js", "platform-ui.js"]) {
    vm.runInContext(fs.readFileSync(path.join(root, "site/assets", name), "utf8"),
      sandbox, { filename: name });
  }
  const panel = elements["platform-panel"].textContent;
  assert.match(panel, /not proven native intelligence/);
  assert.match(panel, /Vault \(CE assessments\): 1 claim\(s\), 1 assessment\(s\)/);
  assert.match(panel, /Prediction ledger: 1 locked, resolved N=0/);
  assert.match(panel, /Brier: null \(N=0 — no accuracy claim\)/);
  assert.match(panel, /Review queue: pending 1/);
  assert.match(panel, /Cohort: 45\/60 \(minimum 48; recorded 2026-12-26, not live-read/);
  assert.match(panel, /Rating: 3\.8\/5/);
  assert.match(panel, /synthetic fixture 1 locked, synthetic resolved N=0, excluded from Brier/);
  assert.match(panel, /Ledger validity: valid/);
  assert.match(panel, /Coverage \/ abstention \(real assessments only\): null/);
  /* Pending review row rendered with decision buttons. */
  const queue = elements["platform-review-queue"];
  assert.strictEqual(queue.children.length, 1);
  /* Human decides through the UI buttons; agent id = submitter refused. */
  elements["platform-reviewer"].value = "agent-1";
  elements["platform-rationale"].value = "self approval attempt";
  const row = queue.children[0];
  const approveBtn = row.children.find((c) => c.textContent === "Approve");
  approveBtn.click();
  assert.match(elements["platform-note"].textContent, /refused/);
  elements["platform-reviewer"].value = "owner";
  elements["platform-rationale"].value = "Honest abstention; request more evidence";
  const queue2 = elements["platform-review-queue"];
  const reqBtn = queue2.children[0].children
    .find((c) => c.textContent === "Request evidence");
  reqBtn.click();
  assert.match(elements["platform-note"].textContent,
    /request-evidence recorded by owner/);
  assert.match(elements["platform-panel"].textContent, /request-evidence 1/);
});

/* ---- feasibility doc exists and keeps the two gates separate ---- */
test("feasibility doc: two-gate assessment, measured adapter cost, no rating claim", () => {
  const doc = fs.readFileSync(path.join(__dirname, "..",
    "docs/architecture/FEASIBILITY-PLATFORM-VS-INTELLIGENCE.md"), "utf8");
  assert.match(doc, /Gate 1 — working platform/);
  assert.match(doc, /Gate 2 — proven native intelligence/);
  assert.match(doc, /4\.5.*not achieved|not achieved.*4\.5/s);
  assert.match(doc, /3\.8\/5/);
  assert.match(doc, /science-measurement/);
  assert.match(doc, /127 lines|~145/);
  assert.match(doc, /Brier.*null|N=0/);
  assert.match(doc, /same-model|UNVERIFIED/i);
});

/* ---- auditor REJECT regressions (2026-12-27) ---- */
function realEconPlatform() {
  const storage = mockStorage();
  const platform = pf.createPlatform({ storage, now: NOW });
  const intake = platform.intakeClaim("economics-official-statistics", {
    indicator: "cpi-inflation", comparator: "at-or-below", threshold: 2.4,
    period: "December 2026", jurisdiction: "Canada",
    deadline: "2027-01-20T13:30:00.000Z" }, AGENT, { now: NOW });
  const mkEv = (id, passage, stance, url) => core.makeRecord("evidence", {
    id, claimId: intake.claim.id, passage, stance, quality: "institutional",
    provenance: { origin: "agent", actorId: "agent-1", actorKind: "agent",
      source: "Statistics Canada CPI release", url, retrievedAt: NOW,
      locator: "paragraph 1", exactPassage: true,
      passageSha256: ce.passageHash(passage), rootId: "root-" + id },
    unknowns: [] }, { now: NOW });
  platform.addEvidence(intake.claim.id, mkEv("ev-real-support",
    "Statistics Canada reported CPI inflation easing to 2.3 percent in the prior release.",
    "supporting", "https://www150.statcan.gc.ca/cpi-release"), AGENT, { now: NOW });
  platform.addEvidence(intake.claim.id, mkEv("ev-real-contra",
    "An independent forecast expected CPI inflation to remain at 2.6 percent for December.",
    "contradicting", "https://example-bank.ca/forecast"), AGENT, { now: NOW });
  return { storage, platform, intake };
}
function resolutionFor(record, outcome) {
  return { outcome, executedCheck: true, recordHash: record.hash,
    checkSource: record.sourceOfTruth,
    resolvedAt: "2027-01-21T00:00:00.000Z" };
}

test("auditor: reviewer id normalized trim/case; pending is not a decision", () => {
  const storage = mockStorage();
  const platform = pf.createPlatform({ storage, now: NOW });
  const { assessed } = runDomain(platform, "economics-official-statistics", ECON_INPUT);
  for (const id of [" agent-1 ", "AGENT-1", "Agent-1"]) {
    assert.throws(() => platform.decideReview(assessed.review.id, {
      decision: "approved", reviewer: { id, kind: "human" },
      rationale: "self approval in disguise" }, { now: NOW }), /own submission/, id);
  }
  const review = core.makeRecord("review", {
    id: "review-norm-1", subjectId: "asmt-x-1", subjectType: "assessment",
    decision: "approved", submittedBy: { id: " Owner ", kind: "human" },
    reviewer: { id: "OWNER", kind: "human" }, decidedAt: NOW,
    rationale: "same person, different case", publicationStatus: "unpublished",
    provenance: { origin: "system", actorKind: "system" }, unknowns: [] },
    { now: NOW });
  assert.strictEqual(core.validateRecord(review, { now: NOW }).ok, false);
  assert.throws(() => platform.decideReview(assessed.review.id, {
    decision: "pending", reviewer: HUMAN, rationale: "re-decide to pending" },
    { now: NOW }), /pending is not a decision/);
  assert.throws(() => platform.decideReview(assessed.review.id, {
    decision: " Pending ", reviewer: HUMAN, rationale: "still pending" },
    { now: NOW }), /pending is not a decision/);
  assert.strictEqual(platform.state().reviews[0].decision, "pending",
    "refused pending decision left the review untouched");
  const pendingWithReviewer = Object.assign({}, assessed.review,
    { reviewer: HUMAN, decidedAt: NOW, rationale: "smuggled decision" });
  assert.strictEqual(core.validateRecord(pendingWithReviewer, { now: NOW }).ok,
    false, "pending review cannot carry decision artefacts");
  const ok = platform.decideReview(assessed.review.id, {
    decision: " Approved ", reviewer: { id: " owner ", kind: " Human " },
    rationale: "  Honest abstention  " }, { now: NOW });
  assert.strictEqual(ok.review.decision, "approved");
  assert.strictEqual(ok.review.reviewer.id, "owner");
});

test("auditor: synthetic URL judged by parsed hostname, not substring", () => {
  const ev = adapters.getAdapter("science-measurement")
    .fixtures({ now: NOW }).evidence[0];
  const withUrl = (url) => {
    const c = JSON.parse(JSON.stringify(ev)); c.provenance.url = url; return c;
  };
  for (const bad of [
    "https://example.test@evil-corp.com/x",
    "https://example.test:pass@evil-corp.com/x",
    "https://sub.example.test.evil-corp.com/x",
    "https://evil-example.test/x",
    "https://example.test.evil-corp.com/x",
    "https://www.nature.com/articles/fake",
    "ftp://example.test/x", "https://example.test:badport/x",
    "example.test/no-scheme"]) {
    assert.strictEqual(core.validateRecord(withUrl(bad), { now: NOW }).ok,
      false, bad);
  }
  for (const good of ["https://example.test/x", "https://EXAMPLE.TEST/x",
    "https://sub.example.test:8443/x?q=1", "https://example.com./x"]) {
    assert.strictEqual(core.validateRecord(withUrl(good), { now: NOW }).ok,
      true, good);
  }
});

test("auditor: relabelling synthetic provenance is refused in both directions", () => {
  const fixture = adapters.getAdapter("economics-official-statistics")
    .fixtures({ now: NOW });
  /* Fixture evidence relabelled real, keeping example.test URL. */
  const relabelled = JSON.parse(JSON.stringify(fixture.evidence[0]));
  relabelled.provenance.origin = "agent"; delete relabelled.provenance.synthetic;
  delete relabelled.synthetic;
  assert.strictEqual(core.validateRecord(relabelled, { now: NOW }).ok, false);
  /* Fixture passage/source relabelled real with a real-looking URL. */
  const relabelled2 = JSON.parse(JSON.stringify(relabelled));
  relabelled2.provenance.url = "https://www150.statcan.gc.ca/fake";
  assert.strictEqual(core.validateRecord(relabelled2, { now: NOW }).ok, false,
    "hypothetical fixture markers cannot wear real provenance");
  /* Real evidence relabelled synthetic with a real URL. */
  const { platform, intake } = realEconPlatform();
  const realEv = platform.state().evidence[0];
  const asSynthetic = JSON.parse(JSON.stringify(realEv));
  asSynthetic.provenance.origin = "synthetic-fixture";
  asSynthetic.provenance.synthetic = true; asSynthetic.synthetic = true;
  assert.strictEqual(core.validateRecord(asSynthetic, { now: NOW }).ok, false);
  /* Synthetic evidence cannot be filed under a real claim, or vice versa. */
  const synthEv = JSON.parse(JSON.stringify(fixture.evidence[0]));
  synthEv.claimId = intake.claim.id;
  assert.throws(() => platform.addEvidence(intake.claim.id, synthEv,
    AGENT, { now: NOW }), /synthetic marking does not match/);
  const storage2 = mockStorage();
  const platform2 = pf.createPlatform({ storage: storage2, now: NOW });
  const synthIntake = platform2.intakeClaim("economics-official-statistics",
    ECON_INPUT, AGENT, { now: NOW, origin: "synthetic-fixture" });
  const realUnderSynth = JSON.parse(JSON.stringify(realEv));
  realUnderSynth.claimId = synthIntake.claim.id;
  assert.throws(() => platform2.addEvidence(synthIntake.claim.id,
    realUnderSynth, AGENT, { now: NOW }), /synthetic marking does not match/);
  /* Fixture-marker claim fields without synthetic provenance. */
  const econ = adapters.getAdapter("economics-official-statistics");
  assert.strictEqual(econ.validate(ECON_INPUT, { now: NOW }).ok, false,
    "hypothetical-fixture jurisdiction requires synthetic provenance");
});

test("auditor: synthetic marking preserved in ledger subject/evidence; lock-as-real refused", () => {
  const storage = mockStorage();
  const platform = pf.createPlatform({ storage, now: NOW });
  const fixture = adapters.getAdapter("economics-official-statistics")
    .fixtures({ now: NOW });
  const intake = platform.intakeClaim("economics-official-statistics",
    ECON_INPUT, AGENT, { now: NOW, origin: "synthetic-fixture" });
  fixture.evidence.forEach((e) =>
    platform.addEvidence(intake.claim.id, e, AGENT, { now: NOW }));
  const assessed = platform.assessClaim(intake.claim.id, AGENT, { now: NOW });
  assert.strictEqual(assessed.assessment.synthetic, true);
  assert.strictEqual(assessed.assessment.provenance.origin, "synthetic-fixture");
  assert.strictEqual(assessed.review.synthetic, true);
  assert.throws(() => platform.lockPredictionForClaim(intake.claim.id, {
    probability: 0.55, comparatorProbability: 0.5, synthetic: false,
    counterSearch: "Searched for contradicting evidence (fixture)",
    notAlreadyResolved: true }, AGENT, { now: NOW }), /cannot be locked as/);
  const locked = platform.lockPredictionForClaim(intake.claim.id, {
    probability: 0.55, comparatorProbability: 0.5,
    subject: "economics-official-statistics",
    counterSearch: "Searched for contradicting evidence (fixture)",
    notAlreadyResolved: true }, AGENT, { now: NOW });
  assert.strictEqual(locked.synthetic, true);
  assert.match(locked.ledgerRecord.subject, /^synthetic-/);
  assert.strictEqual(locked.ledgerRecord.synthetic, true);
  assert.match(locked.ledgerRecord.syntheticLabel, /synthetic\/hypothetical/);
  locked.ledgerRecord.evidence.forEach((e) => {
    assert.strictEqual(e.synthetic, true);
    assert.strictEqual(e.provenanceOrigin, "synthetic-fixture");
  });
  assert.strictEqual(locked.prediction.synthetic, true);
  assert.match(locked.prediction.subject, /^synthetic-/);
  assert.strictEqual(ledger.verifyLedger(platform.ledgerRecords()).ok, true);
  const bundle = platform.exportBundle({ now: NOW });
  assert.strictEqual(pf.validateBundle(bundle, { now: NOW }).ok, true);
  /* Stripping the label from the bundle core prediction is refused
     even with a recomputed integrity hash. */
  const stripped = JSON.parse(JSON.stringify(bundle));
  delete stripped.predictions[0].synthetic;
  stripped.predictions[0].subject = "economics-official-statistics";
  stripped.predictions[0].provenance = { origin: "system", actorKind: "system",
    source: "prediction ledger (locked record)" };
  stripped.integrity.hash = pf.bundleIntegrityHash(stripped);
  assert.strictEqual(pf.validateBundle(stripped, { now: NOW }).ok, false);
});

test("auditor: bundle integrity hash, required sections, metrics recompute, raw/core cross-check", () => {
  const storage = mockStorage();
  const platform = pf.createPlatform({ storage, now: NOW });
  runDomain(platform, "science-measurement", SCI_INPUT);
  const bundle = platform.exportBundle({ now: NOW });
  assert.match(bundle.integrity.hash, /^[0-9a-f]{64}$/);
  assert.strictEqual(pf.validateBundle(bundle, { now: NOW }).ok, true);
  const rehash = (b) => { b.integrity.hash = pf.bundleIntegrityHash(b); return b; };
  const clone = () => JSON.parse(JSON.stringify(bundle));
  /* Tamper a platform record: hash catches it. */
  let t = clone(); t.claims[0].status = "resolved";
  assert.strictEqual(pf.validateBundle(t, { now: NOW }).ok, false);
  /* Tamper metrics and rehash: recompute catches it. */
  t = rehash(clone()); t.metrics.brier = 0.01; t.metrics.resolvedN = 50;
  rehash(t);
  const mv = pf.validateBundle(t, { now: NOW });
  assert.strictEqual(mv.ok, false);
  assert.match(mv.errors.join(";"), /metrics do not recompute/);
  /* Remove a required section and rehash: required-section check. */
  for (const section of ["claims", "evidence", "assessments", "predictions",
                         "resolutions", "reviews", "vault", "ledger",
                         "metrics", "integrity", "exportedAt"]) {
    t = clone(); delete t[section]; if (section !== "integrity") rehash(t);
    assert.strictEqual(pf.validateBundle(t, { now: NOW }).ok, false, section);
  }
  /* Extra section, rehashed. */
  t = clone(); t.publishedSignals = []; rehash(t);
  assert.strictEqual(pf.validateBundle(t, { now: NOW }).ok, false);
  /* Core resolution tampered vs raw, rehashed. */
  const withRes = clone();
  const rec = withRes.ledger.records[0];
  withRes.ledger.resolutions[rec.id] = resolutionFor(rec, 1);
  withRes.resolutions = [{
    schemaVersion: core.SCHEMA_VERSION, recordType: "resolution",
    id: "resolution-" + rec.id, predictionId: rec.id, outcomeType: "resolved",
    outcome: 0, executedCheck: true, checkSource: rec.sourceOfTruth,
    resolvedAt: "2027-01-21T00:00:00.000Z", ruleCitation: null,
    recordHash: rec.hash, synthetic: true,
    provenance: { origin: "synthetic-fixture", synthetic: true,
      actorKind: "system", source: "prediction resolutions store (synthetic prediction)" },
    unknowns: ["resolution of a synthetic fixture prediction: excluded from metrics"],
    createdAt: "2027-01-21T00:00:00.000Z" }];
  withRes.metrics = pf.computeMetrics({ claims: withRes.claims,
    evidence: withRes.evidence, assessments: withRes.assessments,
    ledgerRecords: withRes.ledger.records,
    resolutions: withRes.ledger.resolutions, reviews: withRes.reviews,
    vaultClaims: [{ claimId: withRes.claims[0].id, assessments: 1 }],
    now: withRes.exportedAt });
  rehash(withRes);
  const rv = pf.validateBundle(withRes, { now: NOW });
  assert.strictEqual(rv.ok, false);
  assert.match(rv.errors.join(";"), /resolution .*outcome does not match/);
  /* Raw resolution for an unknown record, rehashed. */
  t = clone();
  t.ledger.resolutions["pred-ghost"] = resolutionFor(rec, 1);
  rehash(t);
  assert.strictEqual(pf.validateBundle(t, { now: NOW }).ok, false);
});

test("auditor: atomic import — divergence or write failure leaves no partial import", () => {
  const storage = mockStorage();
  const platform = pf.createPlatform({ storage, now: NOW });
  runDomain(platform, "economics-official-statistics", ECON_INPUT);
  const bundle = platform.exportBundle({ now: NOW });
  /* Divergent ledger in target: platform records must not land. */
  const target = mockStorage();
  const targetPlatform = pf.createPlatform({ storage: target, now: NOW });
  runDomain(targetPlatform, "science-measurement", SCI_INPUT);
  const before = JSON.stringify([...target.map.entries()].sort());
  assert.throws(() => targetPlatform.importBundle(bundle, { now: NOW }),
    /import refused/);
  assert.strictEqual(JSON.stringify([...target.map.entries()].sort()), before,
    "divergent import changed nothing");
  /* Write failure at the vault step rolls back platform+ledger. */
  const flaky = mockStorage();
  const realSet = flaky.setItem;
  flaky.setItem = (k, v) => {
    if (k === ceStore.KEY) throw new Error("injected vault write failure");
    realSet(k, v);
  };
  const flakyPlatform = pf.createPlatform({ storage: flaky, now: NOW });
  assert.throws(() => flakyPlatform.importBundle(bundle, { now: NOW }),
    /injected vault write failure/);
  assert.strictEqual(flaky.getItem(pf.PLATFORM_KEY), null,
    "platform records rolled back");
  assert.strictEqual(flaky.getItem(pf.LEDGER_KEY), null, "ledger rolled back");
  assert.strictEqual(flaky.getItem(pf.RESOLUTIONS_KEY), null);
  /* Clean import still works and is idempotent. */
  const clean = mockStorage();
  const cleanPlatform = pf.createPlatform({ storage: clean, now: NOW });
  assert.strictEqual(cleanPlatform.importBundle(bundle, { now: NOW }).claims, 1);
  assert.strictEqual(cleanPlatform.importBundle(bundle, { now: NOW }).claims, 0);
});

test("auditor: metrics exclude/label synthetic, flag invalid ledger, small-N caveat", () => {
  const storage = mockStorage();
  const platform = pf.createPlatform({ storage, now: NOW });
  const { locked } = runDomain(platform, "economics-official-statistics", ECON_INPUT);
  const resolutions = { [locked.ledgerRecord.id]:
    resolutionFor(locked.ledgerRecord, 1) };
  const m = pf.computeMetrics({ claims: platform.state().claims,
    evidence: platform.state().evidence,
    assessments: platform.state().assessments,
    ledgerRecords: platform.ledgerRecords(), resolutions,
    reviews: platform.state().reviews, now: "2027-01-22T00:00:00.000Z" });
  assert.strictEqual(m.resolvedN, 0, "synthetic resolution excluded from N");
  assert.strictEqual(m.syntheticResolvedN, 1);
  assert.strictEqual(m.brier, null);
  assert.match(m.accuracyNote, /synthetic resolution\(s\) excluded/);
  assert.strictEqual(m.syntheticCounts.lockedPredictions, 1);
  assert.strictEqual(m.realCounts.lockedPredictions, 0);
  /* Invalid ledger is flagged, never scored. */
  const tampered = JSON.parse(JSON.stringify(platform.ledgerRecords()));
  tampered[0].probability = 0.99;
  const bad = pf.computeMetrics({ ledgerRecords: tampered, resolutions,
    now: "2027-01-22T00:00:00.000Z" });
  assert.strictEqual(bad.invalidLedger, true);
  assert.strictEqual(bad.ledgerValid, false);
  assert.ok(bad.ledgerErrors.length > 0);
  assert.strictEqual(bad.brier, null);
  assert.strictEqual(bad.resolvedN, 0);
  assert.match(bad.accuracyNote, /INVALID LEDGER/);
  /* Real resolved prediction: Brier with explicit small-N caveat. */
  const real = realEconPlatform();
  real.platform.assessClaim(real.intake.claim.id, AGENT, { now: NOW });
  const realLocked = real.platform.lockPredictionForClaim(real.intake.claim.id, {
    probability: 0.6, comparatorProbability: 0.5,
    counterSearch: "Searched for contrary official guidance and revisions",
    notAlreadyResolved: true }, AGENT, { now: NOW });
  assert.strictEqual(realLocked.ledgerRecord.synthetic, false);
  assert.strictEqual(realLocked.ledgerRecord.subject,
    "economics-official-statistics");
  const rm = pf.computeMetrics({ claims: real.platform.state().claims,
    evidence: real.platform.state().evidence,
    assessments: real.platform.state().assessments,
    ledgerRecords: real.platform.ledgerRecords(),
    resolutions: { [realLocked.ledgerRecord.id]:
      resolutionFor(realLocked.ledgerRecord, 1) },
    reviews: real.platform.state().reviews,
    now: "2027-01-22T00:00:00.000Z" });
  assert.strictEqual(rm.resolvedN, 1);
  assert.strictEqual(rm.brier, 0.16);
  assert.strictEqual(rm.smallN, true);
  assert.match(rm.smallNCaveat, /Small N.*not proof of accuracy/);
  assert.match(rm.accuracyNote, /Small N is not proof/);
  assert.strictEqual(rm.coverage, 0, "real abstaining assessment counts");
  const realBundle = real.platform.exportBundle({ now: NOW });
  assert.strictEqual(pf.validateBundle(realBundle, { now: NOW }).ok, true);
});

test("auditor: adapter text/fields consistency, domain check, extra fields", () => {
  const econ = adapters.getAdapter("economics-official-statistics");
  const sci = adapters.getAdapter("science-measurement");
  const base = { indicator: "cpi-inflation", comparator: "at-or-below",
    threshold: 2.4, period: "December 2026", jurisdiction: "Canada",
    deadline: "2027-01-20T13:30:00.000Z" };
  assert.strictEqual(econ.validate(base, { now: NOW }).ok, true);
  assert.strictEqual(econ.validate(Object.assign({}, base,
    { text: "CPI inflation will be at or below 9.9% for December 2026." }),
    { now: NOW }).ok, false, "free text disagreeing with fields refused");
  assert.strictEqual(econ.validate(Object.assign({}, base,
    { text: "The moon is made of cheese and CPI does not matter." }),
    { now: NOW }).ok, false);
  const claim = econ.normalizeClaim(base, { now: NOW });
  const tamperedFields = JSON.parse(JSON.stringify(claim));
  tamperedFields.domainFields.threshold = 9.9;
  assert.strictEqual(econ.validate(tamperedFields, { now: NOW }).ok, false);
  const tamperedUnit = JSON.parse(JSON.stringify(claim));
  tamperedUnit.domainFields.unit = "ppm";
  assert.strictEqual(econ.validate(tamperedUnit, { now: NOW }).ok, false);
  const tamperedSettler = JSON.parse(JSON.stringify(claim));
  tamperedSettler.resolution.sourceOfTruth = "a blog post somewhere";
  assert.strictEqual(econ.validate(tamperedSettler, { now: NOW }).ok, false);
  /* Domain check: record and input. */
  const wrongDomain = JSON.parse(JSON.stringify(claim));
  wrongDomain.domain = "science-measurement";
  assert.strictEqual(econ.validate(wrongDomain, { now: NOW }).ok, false);
  assert.strictEqual(sci.validate(claim, { now: NOW }).ok, false);
  assert.strictEqual(econ.validate(Object.assign({}, base,
    { domain: "science-measurement" }), { now: NOW }).ok, false);
  const storage = mockStorage();
  const platform = pf.createPlatform({ storage, now: NOW });
  assert.throws(() => platform.intakeClaim("economics-official-statistics",
    Object.assign({}, base, { domain: "science-measurement" }),
    AGENT, { now: NOW }), /does not match adapter domain/);
  /* Extra fields: input, claim record, domainFields, resolution. */
  assert.strictEqual(econ.validate(Object.assign({}, base,
    { published: true }), { now: NOW }).ok, false);
  assert.strictEqual(econ.validate(Object.assign({}, base,
    { score: 99 }), { now: NOW }).ok, false);
  assert.throws(() => platform.intakeClaim("economics-official-statistics",
    Object.assign({}, base, { rating: "4.5/5" }), AGENT, { now: NOW }),
    /extra claim fields|unknown input field/);
  const extraClaim = Object.assign({}, claim, { score: 99 });
  assert.strictEqual(econ.validate(extraClaim, { now: NOW }).ok, false);
  assert.strictEqual(core.validateRecord(extraClaim, { now: NOW }).ok, false);
  const extraFields = JSON.parse(JSON.stringify(claim));
  extraFields.domainFields.boost = 10;
  assert.strictEqual(econ.validate(extraFields, { now: NOW }).ok, false);
  const extraResolution = JSON.parse(JSON.stringify(claim));
  extraResolution.resolution.fudge = "yes";
  assert.strictEqual(econ.validate(extraResolution, { now: NOW }).ok, false);
  /* Text-field types are not silently dropped/coerced. */
  assert.strictEqual(econ.validate(Object.assign({}, base,
    { period: 202612 }), { now: NOW }).ok, false);
  assert.strictEqual(econ.validate(Object.assign({}, base,
    { threshold: "2.4" }), { now: NOW }).ok, false);
  assert.strictEqual(econ.validate(Object.assign({}, base,
    { jurisdiction: { name: "Canada" } }), { now: NOW }).ok, false);
});

test("auditor: id collision refusal (intake, lock spec, supplied id binding)", () => {
  const storage = mockStorage();
  const platform = pf.createPlatform({ storage, now: NOW });
  const input = { indicator: "cpi-inflation", comparator: "at-or-below",
    threshold: 2.4, period: "December 2026", jurisdiction: "Canada",
    deadline: "2027-01-20T13:30:00.000Z" };
  const first = platform.intakeClaim("economics-official-statistics",
    input, AGENT, { now: NOW });
  const again = platform.intakeClaim("economics-official-statistics",
    input, AGENT, { now: NOW });
  assert.strictEqual(again.claim.id, first.claim.id, "identical re-intake idempotent");
  assert.strictEqual(platform.state().claims.length, 1);
  assert.throws(() => platform.intakeClaim("economics-official-statistics",
    Object.assign({}, input, { jurisdiction: "United States" }),
    AGENT, { now: NOW }), /id collision/,
    "same claim id, different settler jurisdiction refused");
  assert.strictEqual(platform.state().claims[0].domainFields.jurisdiction,
    "Canada", "original claim not overwritten");
  assert.throws(() => platform.intakeClaim("economics-official-statistics",
    Object.assign({}, input, { id: "claim-custom-id" }), AGENT, { now: NOW }),
    /id does not bind/, "supplied id must bind to claim text");
  const { platform: p2, intake } = realEconPlatform();
  p2.assessClaim(intake.claim.id, AGENT, { now: NOW });
  const locked = p2.lockPredictionForClaim(intake.claim.id, {
    id: "pred-fixed-1", probability: 0.6, comparatorProbability: 0.5,
    counterSearch: "Searched for contrary official guidance and revisions",
    notAlreadyResolved: true }, AGENT, { now: NOW });
  assert.strictEqual(locked.ledgerRecord.id, "pred-fixed-1");
  /* Lock a second distinct claim in the same ledger with the same spec id. */
  const intake2 = p2.intakeClaim("science-measurement", {
    measure: "co2-concentration", comparator: "at-or-above", threshold: 425,
    period: "January 2027", dataset: "Mauna Loa Observatory",
    baseline: "monthly mean", deadline: "2027-03-31T00:00:00.000Z" },
    AGENT, { now: NOW });
  const passage = "The observatory reported monthly mean CO2 concentration rising through the prior month.";
  p2.addEvidence(intake2.claim.id, core.makeRecord("evidence", {
    id: "ev-co2-1", claimId: intake2.claim.id, passage, stance: "supporting",
    quality: "institutional",
    provenance: { origin: "agent", actorId: "agent-1", actorKind: "agent",
      source: "Mauna Loa Observatory release",
      url: "https://gml.noaa.gov/ccgg/trends/", retrievedAt: NOW,
      locator: "table 1", exactPassage: true,
      passageSha256: ce.passageHash(passage), rootId: "root-co2" },
    unknowns: [] }, { now: NOW }), AGENT, { now: NOW });
  assert.throws(() => p2.lockPredictionForClaim(intake2.claim.id, {
    id: "pred-fixed-1", probability: 0.6, comparatorProbability: 0.5,
    counterSearch: "Searched for contrary dataset revisions and methods",
    notAlreadyResolved: true }, AGENT, { now: NOW }), /id collision/);
  assert.strictEqual(p2.ledgerRecords().length, 1);
});

test("auditor: settler required before locking (both adapters)", () => {
  const storage = mockStorage();
  const platform = pf.createPlatform({ storage, now: NOW });
  const noJurisdiction = platform.intakeClaim("economics-official-statistics", {
    indicator: "policy-rate", comparator: "at-or-below", threshold: 2.75,
    period: "January 2027", deadline: "2027-01-27T15:00:00.000Z" },
    AGENT, { now: NOW });
  assert.throws(() => platform.lockPredictionForClaim(noJurisdiction.claim.id, {
    probability: 0.6, comparatorProbability: 0.5,
    counterSearch: "Searched for contrary central bank guidance",
    notAlreadyResolved: true }, AGENT, { now: NOW }),
    /jurisdiction is required before locking/);
  const noDataset = platform.intakeClaim("science-measurement", {
    measure: "temperature-anomaly", comparator: "at-or-above", threshold: 1.5,
    period: "January 2027", deadline: "2027-03-31T00:00:00.000Z" },
    AGENT, { now: NOW });
  assert.throws(() => platform.lockPredictionForClaim(noDataset.claim.id, {
    probability: 0.6, comparatorProbability: 0.5,
    counterSearch: "Searched for contrary analyses and revisions",
    notAlreadyResolved: true }, AGENT, { now: NOW }),
    /dataset is required before locking/);
  const noPeriod = platform.intakeClaim("science-measurement", {
    measure: "seismic-magnitude", comparator: "at-or-above", threshold: 7,
    dataset: "USGS catalogue", baseline: "final reviewed magnitude",
    deadline: "2027-03-31T00:00:00.000Z" }, AGENT, { now: NOW });
  assert.throws(() => platform.lockPredictionForClaim(noPeriod.claim.id, {
    probability: 0.6, comparatorProbability: 0.5,
    counterSearch: "Searched for contrary catalogue entries",
    notAlreadyResolved: true }, AGENT, { now: NOW }),
    /period is required before locking/);
  assert.strictEqual(platform.ledgerRecords().length, 0,
    "no prediction locked without a named settler");
});

test("auditor: future retrievedAt refused with and without explicit now", () => {
  const fixture = adapters.getAdapter("economics-official-statistics")
    .fixtures({ now: NOW });
  const future = JSON.parse(JSON.stringify(fixture.evidence[0]));
  future.provenance.retrievedAt = "2999-01-01T00:00:00.000Z";
  assert.strictEqual(core.validateRecord(future, { now: NOW }).ok, false);
  assert.strictEqual(core.validateRecord(future).ok, false,
    "default now applies: future retrievedAt never validates");
  const storage = mockStorage();
  const platform = pf.createPlatform({ storage, now: NOW });
  const intake = platform.intakeClaim("economics-official-statistics",
    ECON_INPUT, AGENT, { now: NOW, origin: "synthetic-fixture" });
  assert.throws(() => platform.addEvidence(intake.claim.id, future,
    AGENT, { now: NOW }), /retrievedAt is in the future/);
  assert.strictEqual(platform.state().evidence.length, 0);
});

test("auditor UI: synthetic/invalid-ledger/small-N labels render in panel", () => {
  const html = fs.readFileSync(path.join(__dirname, "..",
    "site/assets/platform-ui.js"), "utf8");
  assert.match(html, /INVALID LEDGER/);
  assert.match(html, /small N caveat/);
  assert.match(html, /synthetic fixture/);
  assert.match(html, /excluded from Brier/);
});

test("auditor UI render: small-N Brier caveat and INVALID LEDGER flag", () => {
  const root = path.join(__dirname, "..");
  const passage = "Statistics Canada reported CPI inflation easing to 2.3 percent in the prior release.";
  const record = ledger.lockPrediction({
    id: "pred-ui-1",
    proposition: "CPI inflation (year over year) will be at or below 2.4% for November 2020.",
    resolutionTest: "First published CPI value is at or below 2.4%",
    sourceOfTruth: "Canada — the national statistics agency CPI release",
    deadline: "2020-12-26T13:30:00.000Z", timezone: "America/Toronto",
    tieRule: "A value exactly at the threshold counts as true (at-or-below).",
    voidRule: "Void only if the official release is discontinued (pre-registered).",
    subject: "economics-official-statistics", probability: 0.6,
    comparatorProbability: 0.5,
    counterSearch: "Searched for contrary official guidance and revisions",
    independenceRoots: ["root-ui"], notAlreadyResolved: true,
    duplicateCheck: "passed",
    evidence: [{ passage, source: "Statistics Canada CPI release",
      url: "https://www150.statcan.gc.ca/cpi-release",
      retrievedAt: "2020-12-20T12:00:00.000Z", locator: "paragraph 1",
      passageSha256: ce.passageHash(passage) }] },
    "GENESIS", { now: "2020-12-20T12:00:00.000Z" });
  function renderPanel(records) {
    const storage = mockStorage({
      [pf.LEDGER_KEY]: JSON.stringify(records),
      [pf.RESOLUTIONS_KEY]: JSON.stringify({ [record.id]: {
        outcome: 1, executedCheck: true, recordHash: record.hash,
        checkSource: record.sourceOfTruth,
        resolvedAt: "2020-12-26T14:00:00.000Z" } }) });
    const elements = {};
    function makeEl(id) {
      return { id, value: "", textContent: "", className: "", type: "",
        children: [], listeners: {}, firstChild: null,
        addEventListener(t, fn) { this.listeners[t] = fn; },
        appendChild(c) { this.children.push(c); this.firstChild = this.children[0]; },
        removeChild(c) { this.children = this.children.filter((x) => x !== c);
          this.firstChild = this.children[0] || null; },
        click() { if (this.listeners.click) this.listeners.click(); },
        remove() {} };
    }
    for (const id of ["platform-panel", "platform-note", "platform-review-queue",
                      "platform-export", "platform-refresh", "platform-reviewer",
                      "platform-rationale"])
      elements[id] = makeEl(id);
    const sandbox = { console, URL, TextEncoder, Blob,
      document: { getElementById: (id) => elements[id] || null,
        createElement: () => makeEl(""), body: { appendChild() {} } },
      localStorage: storage, setTimeout };
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    for (const name of ["claim-id.js", "atomic-store.js", "competitive-engine.js",
                        "ce-assessment-store.js", "prediction-ledger.js",
                        "core-schema.js", "domain-adapters.js",
                        "platform-flow.js", "platform-ui.js"]) {
      vm.runInContext(fs.readFileSync(path.join(root, "site/assets", name), "utf8"),
        sandbox, { filename: name });
    }
    return elements["platform-panel"].textContent;
  }
  const panel = renderPanel([record]);
  assert.match(panel, /Brier: 0\.16 vs comparator 0\.25 \(resolved N=1\)/);
  assert.match(panel, /small N caveat: N<20, descriptive only, not proof of accuracy/);
  const tampered = JSON.parse(JSON.stringify(record));
  tampered.probability = 0.99;
  const badPanel = renderPanel([tampered]);
  assert.match(badPanel, /Ledger validity: INVALID LEDGER/);
  assert.match(badPanel, /Brier: null \(INVALID LEDGER — no accuracy claim\)/);
});
