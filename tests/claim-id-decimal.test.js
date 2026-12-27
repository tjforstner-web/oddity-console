"use strict";
/* Milestone A13: claim-ID decimal preservation (5.5% != 55%),
   other normalization collisions, and migration honesty for
   existing stored IDs (legacy v1 accepted-and-disclosed in stored
   records, refused for new writes, never silently rewritten). */
const test = require("node:test"), assert = require("node:assert");
const claimId = require("../site/assets/claim-id.js");
const store = require("../site/assets/ce-assessment-store.js");
const ce = require("../site/assets/competitive-engine.js");
const pl = require("../site/assets/prediction-ledger.js");

function mockStorage(seed) {
  const map = new Map(Object.entries(seed || {}));
  return { map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k) };
}

test("A13: decimal claims are distinct (5.5% != 55%)", () => {
  assert.notStrictEqual(
    claimId.claimIdFor("CPI rises 5.5% this year"),
    claimId.claimIdFor("CPI rises 55% this year"));
  assert.strictEqual(claimId.normalizeClaimText("CPI rises 5.5% this year"),
    "cpi rises 5.5% this year");
  assert.notStrictEqual(
    claimId.claimIdFor("Canada CPI will be at most 2.4 percent"),
    claimId.claimIdFor("Canada CPI will be at most 24 percent"));
  assert.notStrictEqual(
    claimId.claimIdFor("rate is .5 percent now"),
    claimId.claimIdFor("rate is 5 percent now"));
  assert.notStrictEqual(
    claimId.claimIdFor("version 1.2.3 released now"),
    claimId.claimIdFor("version 123 released now"));
});

test("A13: other v1 normalization collisions are distinct in v2", () => {
  const pairs = [
    ["value a != b today ok", "value a = b today ok"],
    ["value a ≠ b today ok", "value a = b today ok"],
    ["value a ≠ b today ok", "value a b today ok"],
    ["price is $5 today ok", "price is €5 today ok"],
    ["price is $5 today ok", "price is 5 today ok"],
    ["growth 2×3 units here", "growth 2÷3 units here"],
    ["ratio 1:2 reported here", "ratio 1/2 reported here"],
    ["total 1,000 units sold", "total 1 000 units sold"],
    ["temp -5 degrees today", "temp —5 degrees today"],
    ["x² exceeds y today ok", "x2 exceeds y today ok"],
    ["share is ½ of total", "share is 1 2 of total"],
    ["a_b rises today ok", "a b rises today ok"],
    ["gain ~5 percent today", "gain 5 percent today"],
    ["gain ≈5 percent today", "gain 5 percent today"],
    ["gain 5,5 percent today", "gain 55 percent today"],
    ["range 5–10 units here", "range 5 10 units here"],
    ["CPI will be ≤2.4 percent in December",
     "CPI will be ≥2.4 percent in December"],
    ["growth −5 percent this year", "growth +5 percent this year"]
  ];
  for (const [a, b] of pairs)
    assert.notStrictEqual(claimId.claimIdFor(a), claimId.claimIdFor(b),
      a + "  vs  " + b);
});

test("A13: equivalent spellings still share an ID; v2 era disjoint from v1", () => {
  const equal = [
    ["Canada CPI will be at most 2.4 percent!",
     "  CANADA CPI will be at most 2.4 percent. "],
    ["CPI will be ≤2.4 percent in December",
     "CPI will be <= 2.4 percent in December"],
    ["total 1,000 units sold here", "total 1000 units sold here"],
    ["rate is .5 percent now ok", "rate is 0.5 percent now ok"],
    ["gain 5.5 % this year ok", "gain 5.5% this year ok"],
    ["price is $ 5 today ok", "price is 5$ today ok"],
    ["growth 2×3 units here ok", "growth 2 * 3 units here ok"],
    ["range 5–10 units here ok", "range 5-10 units here ok"]
  ];
  for (const [a, b] of equal)
    assert.strictEqual(claimId.claimIdFor(a), claimId.claimIdFor(b),
      a + "  vs  " + b);
  /* Version-tagged hash: no v2 ID equals any v1 ID, so a new
     history can never append into a legacy container. In
     particular v2("55%") != v1("5.5%"), the cross-era collision
     an untagged hash would have kept. Every pre-A13 ID, plain
     claims included, therefore classifies as legacy-v1. */
  assert.notStrictEqual(claimId.claimIdFor("CPI rises 55% this year"),
    claimId.legacyClaimIdFor("CPI rises 5.5% this year"));
  assert.notStrictEqual(claimId.claimIdFor("plain claim text here ok"),
    claimId.legacyClaimIdFor("plain claim text here ok"));
  assert.strictEqual(claimId.classifyClaimId("plain claim text here ok",
    claimId.legacyClaimIdFor("plain claim text here ok")), "legacy-v1");
  assert.strictEqual(claimId.classifyClaimId("plain claim text here ok",
    claimId.claimIdFor("plain claim text here ok")), "current");
});

test("A13: legacy v1 IDs are reproducible and classified, not hidden", () => {
  const claim = "CPI rises 5.5% this year";
  const legacy = claimId.legacyClaimIdFor(claim);
  /* The v1 defect, pinned: 5.5% and 55% really did share an ID. */
  assert.strictEqual(legacy,
    claimId.legacyClaimIdFor("CPI rises 55% this year"));
  assert.notStrictEqual(legacy, claimId.claimIdFor(claim));
  assert.strictEqual(claimId.classifyClaimId(claim, legacy), "legacy-v1");
  assert.strictEqual(claimId.classifyClaimId(claim,
    claimId.claimIdFor(claim)), "current");
  assert.strictEqual(claimId.classifyClaimId(claim,
    "claim-0000000000000000"), "mismatch");
  assert.match(claimId.VERSION, /^claim-id-v2-/);
});

/* Build a CE store exactly as v1-era code would have written it:
   legacy key, hash-chained entry binding the legacy ID. */
function legacyCeStoreRaw(claim, savedAt) {
  const legacyId = claimId.legacyClaimIdFor(claim);
  const assessment = { claim, claimId: legacyId, state: "contested",
    probability: 0.5, version: "ce-test" };
  const entry = { seq: 1, claimId: legacyId, savedAt,
    prevHash: "GENESIS", assessment };
  entry.hash = ce.sha256Hex(store.canonical(entry));
  const data = { version: store.VERSION, schema: store.SCHEMA,
    claims: { [legacyId]: { claimId: legacyId, claim, history: [entry] } } };
  return { legacyId, entry, raw: JSON.stringify(data) };
}

test("A13: stored legacy CE history loads, is disclosed, never rewritten or quarantined", () => {
  const claim = "CPI rises 5.5% this year";
  const { legacyId, entry, raw } = legacyCeStoreRaw(claim,
    "2026-12-26T01:00:00.000Z");
  const s = mockStorage({ [store.KEY]: raw });
  const v = store.validateStoreData(JSON.parse(raw));
  assert.strictEqual(v.ok, true, v.errors.join("; "));
  assert.deepStrictEqual(v.legacyClaimIds, [legacyId]);
  assert.match(v.warnings.join(" "), /legacy claim-id v1/);
  /* Loads without quarantine and without touching the stored bytes. */
  assert.strictEqual(store.loadStore(s).claims[legacyId].history[0].hash,
    entry.hash);
  assert.strictEqual(s.getItem(store.KEY), raw);
  assert.strictEqual(s.getItem(store.CORRUPT_KEY), null);
  /* Disclosed in the listing; reachable by ID and by claim text. */
  const listed = store.listClaims(s);
  assert.strictEqual(listed.length, 1);
  assert.strictEqual(listed[0].claimIdVersion, "legacy-v1");
  assert.strictEqual(listed[0].legacyClaimId, true);
  assert.match(listed[0].migrationNote, /never rewritten/);
  assert.strictEqual(store.historyFor(s, legacyId).length, 1);
  assert.strictEqual(store.historyFor(s, claim).length, 1);
  /* Export/import round-trips the legacy container byte-stable. */
  const s2 = mockStorage();
  store.importStore(s2, store.exportStore(s));
  assert.deepStrictEqual(store.listClaims(s2).map((c) => c.claimId),
    [legacyId]);
});

test("A13: new CE save after legacy history splits to v2 ID; legacy preserved", () => {
  const claim = "CPI rises 5.5% this year";
  const { legacyId, raw } = legacyCeStoreRaw(claim,
    "2026-12-26T01:00:00.000Z");
  const s = mockStorage({ [store.KEY]: raw });
  const assessment = { claim, state: "contested", probability: 0.6,
    version: "ce-test" };
  const entry = store.saveAssessment(s, assessment,
    { now: "2026-12-27T02:00:00.000Z" });
  assert.strictEqual(entry.claimId, claimId.claimIdFor(claim));
  assert.notStrictEqual(entry.claimId, legacyId);
  const listed = store.listClaims(s);
  assert.strictEqual(listed.length, 2);
  const legacy = listed.find((c) => c.claimId === legacyId);
  assert.strictEqual(legacy.assessments, 1, "legacy history untouched");
  assert.strictEqual(legacy.claimIdVersion, "legacy-v1");
  const current = listed.find((c) => c.claimId === entry.claimId);
  assert.strictEqual(current.claimIdVersion, "current");
  assert.strictEqual(current.migrationNote, null);
  /* The distinct 55% claim gets its own v2 history, not the legacy one. */
  const other = store.saveAssessment(s,
    { claim: "CPI rises 55% this year", state: "contested",
      probability: 0.4, version: "ce-test" },
    { now: "2026-12-27T03:00:00.000Z" });
  assert.notStrictEqual(other.claimId, entry.claimId);
  assert.notStrictEqual(other.claimId, legacyId);
  assert.strictEqual(store.listClaims(s).length, 3);
});

test("A13: supplied legacy ID on a new CE save is refused with the reason", () => {
  const claim = "CPI rises 5.5% this year";
  const s = mockStorage();
  assert.throws(() => store.saveAssessment(s,
    { claim, claimId: claimId.legacyClaimIdFor(claim),
      state: "contested", probability: 0.5, version: "ce-test" },
    { now: "2026-12-27T01:00:00.000Z" }), /legacy claim-id v1/);
  assert.strictEqual(s.map.size, 0, "nothing written");
});

test("A13: CE ID matching neither v2 nor v1 is still corruption (quarantine)", () => {
  const claim = "CPI rises 5.5% this year";
  const { raw } = legacyCeStoreRaw(claim, "2026-12-26T01:00:00.000Z");
  const data = JSON.parse(raw);
  const key = Object.keys(data.claims)[0];
  const bogus = "claim-0000000000000000";
  data.claims[bogus] = data.claims[key];
  delete data.claims[key];
  data.claims[bogus].claimId = bogus;
  data.claims[bogus].history[0].claimId = bogus;
  data.claims[bogus].history[0].assessment.claimId = bogus;
  const entry = data.claims[bogus].history[0];
  const copy = Object.assign({}, entry); delete copy.hash;
  entry.hash = ce.sha256Hex(store.canonical(copy));
  const tampered = JSON.stringify(data);
  const s = mockStorage({ [store.KEY]: tampered });
  assert.throws(() => store.loadStore(s), /corrupt/);
  assert.strictEqual(s.getItem(store.CORRUPT_KEY), tampered,
    "quarantined byte-for-byte");
  assert.strictEqual(s.getItem(store.KEY), tampered, "main key untouched");
});

const NOW = "2026-12-26T22:30:00Z";
function draft(over) {
  const passage = "Primary source states the measured value and reporting date";
  return Object.assign({ id: "pred-a13-1",
    proposition: "CPI rises 5.5% by 2027-03-01",
    resolutionTest: "Official dataset value for 2027-02; tie at exactly 5.5 counts false",
    sourceOfTruth: "Official dataset first release",
    deadline: "2027-03-01T00:00:00Z", timezone: "UTC",
    tieRule: "tie=false",
    voidRule: "void only if dataset discontinued before deadline (pre-registered)",
    subject: "economics", probability: 0.7, comparatorProbability: 0.5,
    counterSearch: "Searched for contradicting primary measurements and corrections; none found",
    independenceRoots: ["official-dataset"], notAlreadyResolved: true,
    duplicateCheck: "passed",
    evidence: [{ passage, source: "Official dataset",
      url: "https://example.test/data",
      retrievedAt: "2026-12-26T12:00:00Z", locator: "table 1",
      passageSha256: ce.passageHash(passage) }] }, over || {});
}

test("A13: locked legacy prediction verifies and is disclosed; new legacy lock refused", () => {
  const d = draft({ claimId: claimId.legacyClaimIdFor(draft().proposition) });
  /* New lock with a legacy claimId: refused, reason named. */
  const v = pl.validateDraft(d, { now: NOW });
  assert.strictEqual(v.ok, false);
  assert.match(v.errors.join(" "), /legacy claim-id v1/);
  assert.throws(() => pl.lockPrediction(d, "GENESIS", { now: NOW }),
    /legacy claim-id v1/);
  /* The same record as already locked under v1 (hash binds the
     legacy ID): verifies, disclosed, not tampered, not rewritten. */
  const record = Object.assign({}, d,
    { lockedAt: NOW, prevHash: "GENESIS", status: "locked" });
  record.hash = ce.sha256Hex(pl.canonical(record));
  const verification = pl.verifyLedger([record]);
  assert.strictEqual(verification.ok, true, verification.errors.join("; "));
  assert.deepStrictEqual(verification.legacyClaimIds,
    [{ id: "pred-a13-1", claimId: d.claimId }]);
  assert.match(verification.warnings.join(" "), /legacy claim-id v1/);
  assert.strictEqual(record.claimId, d.claimId, "never rewritten");
  /* A claimId matching neither version still fails verification. */
  const bogus = Object.assign({}, record,
    { claimId: "claim-0000000000000000" });
  delete bogus.hash;
  bogus.hash = ce.sha256Hex(pl.canonical(bogus));
  assert.strictEqual(pl.verifyLedger([bogus]).ok, false);
});

test("A13: 5.5% and 55% predictions are not duplicates; true duplicates still refused", () => {
  const a = pl.lockPrediction(draft({ claimId:
    claimId.claimIdFor(draft().proposition) }), "GENESIS", { now: NOW });
  const bProp = "CPI rises 55% by 2027-03-01";
  const b = pl.lockPrediction(draft({ id: "pred-a13-2", proposition: bProp,
    claimId: claimId.claimIdFor(bProp) }), a.hash,
    { now: NOW, existingIds: [a.id],
      existingPropositions: [pl.normalizeProposition(a.proposition)] });
  assert.notStrictEqual(a.claimId, b.claimId);
  assert.strictEqual(pl.verifyLedger([a, b]).ok, true);
  /* Punctuation/case variant of the same proposition: duplicate. */
  const dup = pl.validateDraft(
    draft({ id: "pred-a13-3", proposition: "cpi rises 5.5% by 2027-03-01!" }),
    { now: NOW, existingPropositions:
      [pl.normalizeProposition(a.proposition)] });
  assert.strictEqual(dup.ok, false);
  assert.match(dup.errors.join(" "), /duplicate proposition/);
  /* Thousands-comma variant is the same proposition for new locks. */
  const comma = pl.validateDraft(
    draft({ id: "pred-a13-4", proposition: "Units sold exceed 1000 by 2027-03-01" }),
    { now: NOW, existingPropositions:
      [pl.normalizeProposition("Units sold exceed 1,000 by 2027-03-01")] });
  assert.strictEqual(comma.ok, false);
});

test("A13: grandfathered pair distinct when locked is not retroactively invalidated", () => {
  /* "1,000" vs "1000" were distinct under v1-era duplicate rules;
     a chain containing both (locked then) still verifies. */
  const a = pl.lockPrediction(draft({ id: "pred-a13-5",
    proposition: "Units sold exceed 1,000 by 2027-03-01" }),
    "GENESIS", { now: NOW });
  const b = pl.lockPrediction(draft({ id: "pred-a13-6",
    proposition: "Units sold exceed 1000 by 2027-03-01" }),
    a.hash, { now: NOW });
  assert.strictEqual(pl.verifyLedger([a, b]).ok, true);
  /* But an exact duplicate in the chain still fails. */
  const dup = pl.lockPrediction(draft({ id: "pred-a13-7",
    proposition: "Units sold exceed 1,000 by 2027-03-01" }),
    b.hash, { now: NOW });
  assert.strictEqual(pl.verifyLedger([a, b, dup]).ok, false);
});

/* ---- A13 auditor REJECT regressions ------------------------------ */

test("A13 fix: legacy historyFor fallback only when container claim v2-equals query", () => {
  const claim = "CPI rises 5.5% this year";
  const { legacyId, raw } = legacyCeStoreRaw(claim,
    "2026-12-26T01:00:00.000Z");
  const s = mockStorage({ [store.KEY]: raw });
  /* The 55% claim shares the legacy ID but must not inherit the
     5.5% history; neither must a v2-distinct 5.50% spelling. */
  assert.deepStrictEqual(store.historyFor(s, "CPI rises 55% this year"), []);
  assert.strictEqual(store.latestFor(s, "CPI rises 55% this year"), null);
  assert.deepStrictEqual(store.historyFor(s, "CPI rises 5.50% this year"), []);
  /* The container's own claim, and v2-equivalent spellings of it,
     still resolve to the legacy history. */
  assert.strictEqual(store.historyFor(s, claim).length, 1);
  assert.strictEqual(store.historyFor(s, "cpi rises 5.5% this year!").length, 1);
  assert.strictEqual(store.historyFor(s, legacyId).length, 1);
  /* Thousands-comma variant: v2-normalizes equal, so it resolves. */
  const units = legacyCeStoreRaw("Units sold exceed 1,000 this year",
    "2026-12-26T01:00:00.000Z");
  const s2 = mockStorage({ [store.KEY]: units.raw });
  assert.strictEqual(
    store.historyFor(s2, "Units sold exceed 1000 this year").length, 1);
  assert.deepStrictEqual(
    store.historyFor(s2, "Units sold exceed 100 this year"), []);
});

test("A13 fix: verifyLedger era cutoff governs legacy claimId and duplicates", () => {
  assert.strictEqual(claimId.A13_CUTOFF_AT, "2026-12-27T00:00:00.000Z");
  assert.strictEqual(pl.A13_CUTOFF_AT, claimId.A13_CUTOFF_AT);
  assert.strictEqual(store.A13_CUTOFF_AT, claimId.A13_CUTOFF_AT);
  const legacyDraft = draft({
    claimId: claimId.legacyClaimIdFor(draft().proposition) });
  function lockedRecord(d, lockedAt, prevHash) {
    const record = Object.assign({}, d,
      { lockedAt, prevHash: prevHash || "GENESIS", status: "locked" });
    record.hash = ce.sha256Hex(pl.canonical(record));
    return record;
  }
  /* Just before the cutoff: grandfathered. At/after it: refused. */
  const pre = lockedRecord(legacyDraft, "2026-12-26T23:59:59.000Z");
  assert.strictEqual(pl.verifyLedger([pre]).ok, true,
    pl.verifyLedger([pre]).errors.join("; "));
  for (const at of [claimId.A13_CUTOFF_AT, "2026-12-28T00:00:00.000Z"]) {
    const post = lockedRecord(legacyDraft, at);
    const v = pl.verifyLedger([post]);
    assert.strictEqual(v.ok, false, at);
    assert.match(v.errors.join(" "), /A13 cutoff/);
    assert.match(v.errors.join(" "), /legacy claim-id v1/);
  }
  /* Duplicate rule: a post-cutoff record that v2-duplicates a
     pre-cutoff proposition ("1,000" vs "1000", distinct pre-v2)
     is a duplicate; the same pair both pre-cutoff verifies
     (covered above), and 5.5% vs 55% post-cutoff stays distinct. */
  const a = pl.lockPrediction(draft({ id: "pred-a13-era-1",
    proposition: "Units sold exceed 1,000 by 2027-03-01" }),
    "GENESIS", { now: NOW });
  const bPost = pl.lockPrediction(draft({ id: "pred-a13-era-2",
    proposition: "Units sold exceed 1000 by 2027-03-01" }),
    a.hash, { now: "2026-12-27T01:00:00Z" });
  const dupV = pl.verifyLedger([a, bPost]);
  assert.strictEqual(dupV.ok, false);
  assert.match(dupV.errors.join(" "), /duplicate proposition/);
  const c = pl.lockPrediction(draft({ id: "pred-a13-era-3",
    proposition: "CPI rises 5.5% by 2027-03-01" }),
    "GENESIS", { now: "2026-12-27T01:00:00Z" });
  const d = pl.lockPrediction(draft({ id: "pred-a13-era-4",
    proposition: "CPI rises 55% by 2027-03-01" }),
    c.hash, { now: "2026-12-27T02:00:00Z" });
  assert.strictEqual(pl.verifyLedger([c, d]).ok, true,
    pl.verifyLedger([c, d]).errors.join("; "));
});

/* Legacy CE container with a hash-chained history at given times. */
function legacyCeData(claim, savedAts) {
  const legacyId = claimId.legacyClaimIdFor(claim);
  let prevHash = "GENESIS";
  const history = savedAts.map((savedAt, i) => {
    const entry = { seq: i + 1, claimId: legacyId, savedAt, prevHash,
      assessment: { claim, claimId: legacyId, state: "contested",
        probability: 0.5, version: "ce-test" } };
    entry.hash = ce.sha256Hex(store.canonical(entry));
    prevHash = entry.hash;
    return entry;
  });
  return { legacyId, data: { version: store.VERSION, schema: store.SCHEMA,
    claims: { [legacyId]: { claimId: legacyId, claim, history } } } };
}

test("A13 fix: CE import legacy entries must predate the A13 cutoff", () => {
  const claim = "CPI rises 5.5% this year";
  /* New legacy container dated at/after the cutoff: refused whole,
     nothing written. */
  for (const at of [claimId.A13_CUTOFF_AT, "2026-12-28T01:00:00.000Z"]) {
    const s = mockStorage();
    assert.throws(
      () => store.importStore(s, JSON.stringify(legacyCeData(claim, [at]).data)),
      /legacy claim-id v1 container.*A13 cutoff/);
    assert.strictEqual(s.map.size, 0, "nothing written");
  }
  /* Mixed history (pre then post) into an empty store: refused. */
  const mixed = mockStorage();
  assert.throws(() => store.importStore(mixed, JSON.stringify(
    legacyCeData(claim,
      ["2026-12-26T01:00:00.000Z", "2026-12-27T01:00:00.000Z"]).data)),
    /A13 cutoff/);
  assert.strictEqual(mixed.map.size, 0);
  /* Pre-cutoff legacy container imports; a pre-cutoff append to it
     merges; a post-cutoff append is refused with no partial write. */
  const s = mockStorage();
  store.importStore(s, JSON.stringify(
    legacyCeData(claim, ["2026-12-26T01:00:00.000Z"]).data));
  const appended = store.importStore(s, JSON.stringify(legacyCeData(claim,
    ["2026-12-26T01:00:00.000Z", "2026-12-26T02:00:00.000Z"]).data));
  assert.strictEqual(appended.appendedEntries, 1);
  const before = s.getItem(store.KEY);
  assert.throws(() => store.importStore(s, JSON.stringify(legacyCeData(claim,
    ["2026-12-26T01:00:00.000Z", "2026-12-26T02:00:00.000Z",
     "2026-12-27T01:00:00.000Z"]).data)),
    /legacy claim-id v1 append.*A13 cutoff/);
  assert.strictEqual(s.getItem(store.KEY), before, "no partial write");
  /* Re-importing an already-present history writes nothing new and
     stays an idempotent no-op, even for a legacy container that
     was already stored with post-cutoff entries. */
  const post = legacyCeData(claim, ["2026-12-28T01:00:00.000Z"]);
  const seeded = mockStorage({ [store.KEY]: JSON.stringify(post.data) });
  const noop = store.importStore(seeded, JSON.stringify(post.data));
  assert.strictEqual(noop.appendedEntries, 0);
  assert.strictEqual(noop.skippedEntries, 1);
});

test("A13 fix: ± ∼ ¢ brackets en-dash-minus # degree astral Arabic-decimal collisions", () => {
  const distinct = [
    ["temp ±5 degrees today", "temp 5 degrees today"],
    ["temp ±5 degrees today", "temp +5 degrees today"],
    ["temp ∓5 degrees today", "temp ±5 degrees today"],
    ["gain ∼5 percent today", "gain 5 percent today"],
    ["price is 5¢ today ok", "price is 5 today ok"],
    ["price is 5¢ today ok", "price is 5c today ok"],
    ["price is 5¢ today ok", "price is $5 today ok"],
    ["value [5] units here", "value 5 units here"],
    ["value [5] units here", "value (5) units here"],
    ["value {5} units here", "value (5) units here"],
    ["interval [5,10) reported", "interval (5,10] reported"],
    ["temp –5 degrees today", "temp 5 degrees today"],
    ["issue #5 reported today", "issue 5 reported today"],
    ["issue # reported today", "issue reported today"],
    ["temp 5°C reported today", "temp 5 C reported today"],
    ["temp °C reported today", "temp C reported today"],
    ["angle 90° reported today", "angle 90 reported today"],
    ["claim 𠀀𠀁 rises today", "claim 𠀂𠀃 rises today"],
    ["claim 𠀀 rises today ok", "claim rises today ok"],
    ["rate ٥٫٥ percent today", "rate ٥٥ percent today"],
    ["rate ٥٫٥ percent today", "rate ٥ ٥ percent today"],
    ["claim 😀 rises today ok", "claim rises today ok"],
    ["claim ★ rises today ok", "claim rises today ok"],
    ["value 【5】 units here", "value 5 units here"],
    ["value 【5】 units here", "value [5] units here"]
  ];
  for (const [a, b] of distinct)
    assert.notStrictEqual(claimId.claimIdFor(a), claimId.claimIdFor(b),
      a + "  vs  " + b);
});

test("A13 fix: false-distinct spellings share an ID (-.5, slash/colon spacing, a-b/-)", () => {
  const equal = [
    ["rate -.5 percent today", "rate -0.5 percent today"],
    ["rate - .5 percent today", "rate -0.5 percent today"],
    ["rate +.5 percent today", "rate +0.5 percent today"],
    ["ratio 1 /2 reported here", "ratio 1/2 reported here"],
    ["ratio 1/ 2 reported here", "ratio 1/2 reported here"],
    ["ratio 1 / 2 reported here", "ratio 1/2 reported here"],
    ["ratio 1 :2 reported here", "ratio 1:2 reported here"],
    ["ratio 1: 2 reported here", "ratio 1:2 reported here"],
    ["a-b rises today ok", "a - b rises today ok"],
    ["a-b rises today ok", "a- b rises today ok"],
    ["a-b rises today ok", "a -b rises today ok"],
    ["temp -5 degrees today", "temp - 5 degrees today"],
    ["range 5-10 units here", "range 5 - 10 units here"],
    ["temp –5 degrees today", "temp -5 degrees today"],
    ["temp – 5 degrees today", "temp -5 degrees today"],
    ["well–known claim here ok", "well-known claim here ok"],
    ["gain ∼5 percent today", "gain ~5 percent today"],
    ["gain ∼ 5 percent today", "gain ≈5 percent today"],
    ["temp ± 5 degrees today", "temp ±5 degrees today"],
    ["price is 5 ¢ today ok", "price is 5¢ today ok"],
    ["value [ 5 ] units here", "value [5] units here"],
    ["issue # 5 reported today", "issue #5 reported today"],
    ["temp 5 °C reported today", "temp 5°C reported today"],
    ["temp 5° C reported today", "temp 5°C reported today"],
    ["angle 90 ° reported today", "angle 90° reported today"],
    ["rate ٥٫٥ percent today", "rate 5.5 percent today"],
    ["rate ٥٫٥٪ reported today", "rate 5.5% reported today"],
    ["total ١٬٠٠٠ units sold", "total 1000 units sold"],
    ["rate ٪٥٫٥ reported today", "rate 5.5% reported today"],
    ["value 【 5 】 units here", "value 【5】 units here"],
    ["temp 5℃ reported today", "temp 5°C reported today"]
  ];
  for (const [a, b] of equal)
    assert.strictEqual(claimId.claimIdFor(a), claimId.claimIdFor(b),
      a + "  vs  " + b);
});
