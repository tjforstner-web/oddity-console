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
  const claim = econ.normalizeClaim(ECON_INPUT, { now: NOW });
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
  const sClaim = sci.normalizeClaim(SCI_INPUT, { now: NOW });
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
    AGENT, { now: NOW }), /no resolution deadline|evidence/);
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
  assert.strictEqual(m.coverage, 0);
  assert.strictEqual(m.abstentionRate, 1);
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
  assert.match(doc, /115 lines|~115/);
  assert.match(doc, /Brier.*null|N=0/);
  assert.match(doc, /same-model|UNVERIFIED/i);
});
