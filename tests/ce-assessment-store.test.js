"use strict";
const test = require("node:test"), assert = require("node:assert");
const store = require("../site/assets/ce-assessment-store.js");
const ce = require("../site/assets/competitive-engine.js");
const claimId = require("../site/assets/claim-id.js");

function mockStorage(seed) {
  const map = new Map(Object.entries(seed || {}));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}
const CLAIM = "Revenue rose 5% in 2026";
const T1 = "2026-12-27T01:00:00Z", T2 = "2026-12-27T02:00:00Z",
      T3 = "2026-12-27T03:00:00Z";
function evidence(id, passage, stance, source, url) {
  return { id, passage, exactPassage: true, stance, quality: "primary",
    source, url, retrievedAt: "2026-12-26T12:00:00Z",
    locator: "paragraph 1", passageSha256: ce.passageHash(passage) };
}
const EV1 = [evidence("ev1",
  "Company revenue rose 5% in 2026 according to the audited filing",
  "supporting", "Example Filing Service", "https://example.com/filing")];
const EV2 = EV1.concat([evidence("ev2",
  "Auditors reported revenue rose 5% in fiscal 2026 in the annual report",
  "supporting", "Other Filing Service", "https://other.example.net/report")]);
function assess(ev, now) { return ce.assess({ claim: CLAIM, evidence: ev }, { now }); }

test("UMD export is also exposed as a global like sibling assets", () => {
  assert.strictEqual(globalThis.ApexCeAssessmentStore, store);
  assert.match(store.VERSION, /^ce-assessment-store-v1-/);
  assert.strictEqual(store.CORRUPT_KEY, store.KEY + ".corrupt");
});

test("empty store loads, lists and exports deterministically without writing", () => {
  const s = mockStorage();
  assert.deepStrictEqual(store.loadStore(s), store.emptyStore());
  assert.deepStrictEqual(store.listClaims(s), []);
  assert.deepStrictEqual(store.historyFor(s, CLAIM), []);
  assert.strictEqual(store.latestFor(s, CLAIM), null);
  assert.strictEqual(store.exportStore(s), store.exportStore(s));
  assert.strictEqual(s.map.size, 0);
});

test("save keys the assessment by the recomputed claimId and persists it", () => {
  const s = mockStorage();
  const entry = store.saveAssessment(s, assess(EV1, T1), { now: T1 });
  const id = claimId.claimIdFor(CLAIM);
  assert.strictEqual(entry.claimId, id);
  assert.strictEqual(entry.seq, 1);
  assert.strictEqual(entry.prevHash, "GENESIS");
  assert.match(entry.hash, /^[0-9a-f]{64}$/);
  const raw = JSON.parse(s.getItem(store.KEY));
  assert.deepStrictEqual(Object.keys(raw.claims), [id]);
  assert.strictEqual(raw.claims[id].claim, CLAIM);
  assert.strictEqual(store.latestFor(s, id).hash, entry.hash);
  assert.strictEqual(store.latestFor(s, CLAIM).hash, entry.hash);
  assert.deepStrictEqual(store.listClaims(s).map((c) => c.claimId), [id]);
  assert.strictEqual(store.listClaims(s)[0].assessments, 1);
});

test("claim + evidence input is recomputed by the Competitive Engine", () => {
  const s = mockStorage();
  const entry = store.saveAssessment(s, { claim: CLAIM, evidence: EV2 }, { now: T1 });
  const expected = assess(EV2, T1);
  assert.strictEqual(entry.assessment.state, expected.state);
  assert.strictEqual(entry.assessment.probability, expected.probability);
  assert.strictEqual(entry.assessment.independentRoots, expected.independentRoots);
  /* A supplied assessment that agrees with recomputation is accepted. */
  const ok = store.saveAssessment(s,
    { claim: CLAIM, evidence: EV2, assessment: expected }, { now: T2 });
  assert.strictEqual(ok.seq, 2);
});

test("supplied assessment disagreeing with recomputation is refused, nothing written", () => {
  const s = mockStorage();
  const inflated = assess(EV1, T1);
  inflated.probability = 0.99; inflated.state = "supported";
  assert.throws(
    () => store.saveAssessment(s,
      { claim: CLAIM, evidence: EV1, assessment: inflated }, { now: T1 }),
    /does not match recomputation/);
  assert.strictEqual(s.getItem(store.KEY), null);
});

test("claimId mismatch is refused wherever the claimId is supplied", () => {
  const wrong = claimId.claimIdFor("Unemployment fell to 4% in 2026");
  for (const attempt of [
    (s) => store.saveAssessment(s, assess(EV1, T1), { now: T1, claimId: wrong }),
    (s) => store.saveAssessment(s,
      { claimId: wrong, assessment: assess(EV1, T1) }, { now: T1 }),
    (s) => store.saveAssessment(s,
      Object.assign(assess(EV1, T1), { claimId: wrong }), { now: T1 }),
    (s) => store.saveAssessment(s,
      { claim: "Unemployment fell to 4% in 2026", assessment: assess(EV1, T1) },
      { now: T1 })
  ]) {
    const s = mockStorage();
    assert.throws(() => attempt(s), /claimId|claim does not recompute/);
    assert.strictEqual(s.getItem(store.KEY), null);
  }
  /* A correct supplied claimId is accepted. */
  const s = mockStorage();
  const entry = store.saveAssessment(s, assess(EV1, T1),
    { now: T1, claimId: claimId.claimIdFor(CLAIM) });
  assert.strictEqual(entry.seq, 1);
});

test("history is append-only: prior entries never change, chain links, backdating refused", () => {
  const s = mockStorage();
  const first = store.saveAssessment(s, assess(EV1, T1), { now: T1 });
  const firstExport = store.exportStore(s);
  const second = store.saveAssessment(s, assess(EV2, T2), { now: T2 });
  assert.strictEqual(second.seq, 2);
  assert.strictEqual(second.prevHash, first.hash);
  const history = store.historyFor(s, CLAIM);
  assert.strictEqual(history.length, 2);
  assert.deepStrictEqual(history[0], first);
  assert.ok(store.exportStore(s).includes(first.hash));
  assert.notStrictEqual(store.exportStore(s), firstExport);
  /* Mutating returned copies cannot rewrite stored history. */
  history[0].assessment.probability = 0.01;
  first.assessment.state = "contradicted";
  assert.strictEqual(store.historyFor(s, CLAIM)[0].assessment.probability,
    assess(EV1, T1).probability);
  /* Backdated append is refused and writes nothing. */
  const before = s.getItem(store.KEY);
  assert.throws(() => store.saveAssessment(s, assess(EV2, T1), { now: T1 }),
    /backdating refused/);
  assert.strictEqual(s.getItem(store.KEY), before);
  /* Same-instant append is allowed and still appends. */
  assert.strictEqual(store.saveAssessment(s, assess(EV2, T2), { now: T2 }).seq, 3);
});

test("same normalized claim text appends to the same history", () => {
  const s = mockStorage();
  store.saveAssessment(s, assess(EV1, T1), { now: T1 });
  const variant = ce.assess({ claim: "  revenue   ROSE 5% in 2026. ", evidence: EV1 },
    { now: T2 });
  const entry = store.saveAssessment(s, variant, { now: T2 });
  assert.strictEqual(entry.claimId, claimId.claimIdFor(CLAIM));
  assert.strictEqual(entry.seq, 2);
  assert.strictEqual(store.listClaims(s).length, 1);
  assert.strictEqual(store.historyFor(s, CLAIM)[1].assessment.claim,
    "revenue   ROSE 5% in 2026.");
});

test("corrupt stored JSON is quarantined byte-for-byte and never overwritten", () => {
  const s = mockStorage({ [store.KEY]: "{not json" });
  assert.throws(() => store.loadStore(s),
    (e) => e.code === "CE_STORE_CORRUPT" && e.quarantineKey === store.CORRUPT_KEY);
  assert.strictEqual(s.getItem(store.KEY), "{not json");
  assert.strictEqual(s.getItem(store.CORRUPT_KEY), "{not json");
  /* Saving over corrupt data is refused too; main key still untouched. */
  assert.throws(() => store.saveAssessment(s, assess(EV1, T1), { now: T1 }),
    /quarantined/);
  assert.strictEqual(s.getItem(store.KEY), "{not json");
  /* A second, different corruption does not overwrite the first quarantine. */
  s.setItem(store.KEY, "[1,2");
  assert.throws(() => store.loadStore(s),
    (e) => e.quarantineKey === store.CORRUPT_KEY + ".2");
  assert.strictEqual(s.getItem(store.CORRUPT_KEY), "{not json");
  assert.strictEqual(s.getItem(store.CORRUPT_KEY + ".2"), "[1,2");
  assert.strictEqual(s.getItem(store.KEY), "[1,2");
});

test("tampered stored entries (hash, claimId key, sequence) are quarantined and refused", () => {
  const good = mockStorage();
  store.saveAssessment(good, assess(EV1, T1), { now: T1 });
  const exported = JSON.parse(store.exportStore(good));
  const id = claimId.claimIdFor(CLAIM);

  const tampered = JSON.parse(JSON.stringify(exported));
  tampered.claims[id].history[0].assessment.probability = 0.99;
  const s1 = mockStorage({ [store.KEY]: JSON.stringify(tampered) });
  assert.throws(() => store.loadStore(s1), /hash mismatch/);
  assert.strictEqual(s1.getItem(store.CORRUPT_KEY), JSON.stringify(tampered));

  const rekeyed = JSON.parse(JSON.stringify(exported));
  rekeyed.claims[claimId.claimIdFor("Unemployment fell to 4% in 2026")] =
    rekeyed.claims[id];
  delete rekeyed.claims[id];
  const s2 = mockStorage({ [store.KEY]: JSON.stringify(rekeyed) });
  assert.throws(() => store.loadStore(s2), /claimId|recompute/);

  const resequenced = JSON.parse(JSON.stringify(exported));
  resequenced.claims[id].history[0].seq = 7;
  const s3 = mockStorage({ [store.KEY]: JSON.stringify(resequenced) });
  assert.throws(() => store.loadStore(s3), /seq must be 1/);

  const wrongVersion = JSON.parse(JSON.stringify(exported));
  wrongVersion.version = "ce-assessment-store-v0";
  const s4 = mockStorage({ [store.KEY]: JSON.stringify(wrongVersion) });
  assert.throws(() => store.loadStore(s4), /version mismatch/);
  assert.strictEqual(s4.getItem(store.KEY), JSON.stringify(wrongVersion));
});

test("export/import round-trips byte-identically and deterministically", () => {
  const a = mockStorage(), b = mockStorage(), c = mockStorage();
  for (const s of [a, c]) {
    store.saveAssessment(s, assess(EV1, T1), { now: T1 });
    store.saveAssessment(s, { claim: "Unemployment fell to 4% in 2026",
      evidence: [] }, { now: T2 });
    store.saveAssessment(s, assess(EV2, T3), { now: T3 });
  }
  /* Same operations + timestamps => identical bytes on independent stores. */
  assert.strictEqual(a.getItem(store.KEY), c.getItem(store.KEY));
  const exported = store.exportStore(a);
  assert.strictEqual(exported, store.exportStore(a));
  const summary = store.importStore(b, exported);
  assert.deepStrictEqual(
    [summary.newClaims, summary.appendedEntries, summary.skippedEntries,
     summary.totalClaims, summary.totalEntries], [2, 3, 0, 2, 3]);
  assert.strictEqual(store.exportStore(b), exported);
  /* Re-import is an idempotent no-op, not a duplicate append. */
  const again = store.importStore(b, exported);
  assert.deepStrictEqual([again.appendedEntries, again.skippedEntries], [0, 3]);
  assert.strictEqual(store.exportStore(b), exported);
});

test("import merges an extending history append-only and refuses divergence atomically", () => {
  const full = mockStorage(), partial = mockStorage();
  store.saveAssessment(full, assess(EV1, T1), { now: T1 });
  const prefix = store.exportStore(full);
  store.saveAssessment(full, assess(EV2, T2), { now: T2 });
  store.importStore(partial, prefix);
  const merged = store.importStore(partial, store.exportStore(full));
  assert.deepStrictEqual([merged.appendedEntries, merged.skippedEntries], [1, 1]);
  assert.strictEqual(store.exportStore(partial), store.exportStore(full));

  /* A store that appended a different second entry has diverged. */
  const diverged = mockStorage();
  store.importStore(diverged, prefix);
  store.saveAssessment(diverged, assess(EV1, T3), { now: T3 });
  const before = diverged.getItem(store.KEY);
  assert.throws(() => store.importStore(diverged, store.exportStore(full)),
    /diverges at seq 2/);
  assert.strictEqual(diverged.getItem(store.KEY), before);
});

test("import validates before writing: bad JSON, tampering and claimId poisoning refused", () => {
  const source = mockStorage();
  store.saveAssessment(source, assess(EV1, T1), { now: T1 });
  const exported = JSON.parse(store.exportStore(source));
  const id = claimId.claimIdFor(CLAIM);
  const tampered = JSON.parse(JSON.stringify(exported));
  tampered.claims[id].history[0].assessment.state = "contradicted";
  const poisoned = JSON.parse(JSON.stringify(exported));
  poisoned.claims[id].history[0].assessment.claimId =
    claimId.claimIdFor("Unemployment fell to 4% in 2026");

  for (const bad of ["{nope", JSON.stringify(tampered),
                     JSON.stringify(poisoned), JSON.stringify({ hello: 1 }),
                     '{"version":"' + store.VERSION + '","schema":"' +
                       store.SCHEMA +
                       '","claims":{"__proto__":{"claimId":"__proto__"}}}']) {
    const target = mockStorage();
    assert.throws(() => store.importStore(target, bad), /import refused/);
    assert.strictEqual(target.getItem(store.KEY), null);
    assert.strictEqual(target.map.size, 0);
  }
  /* Importing into a corrupt store quarantines and refuses, no overwrite. */
  const corrupt = mockStorage({ [store.KEY]: "garbage" });
  assert.throws(() => store.importStore(corrupt, store.exportStore(source)),
    /quarantined/);
  assert.strictEqual(corrupt.getItem(store.KEY), "garbage");
  assert.strictEqual(corrupt.getItem(store.CORRUPT_KEY), "garbage");
});

test("invalid assessments and storage are refused without writing", () => {
  const s = mockStorage();
  for (const bad of [null, {}, { claim: CLAIM },
                     { claim: CLAIM, state: "supported", probability: 1.5 },
                     { claim: CLAIM, state: "maybe", probability: 0.5 },
                     { claim: "short", state: "supported", probability: 0.5 },
                     { claim: CLAIM, state: "supported", probability: NaN }]) {
    assert.throws(() => store.saveAssessment(s, bad, { now: T1 }));
  }
  assert.strictEqual(s.getItem(store.KEY), null);
  assert.throws(() => store.saveAssessment(null, assess(EV1, T1), { now: T1 }),
    /storage with getItem\/setItem/);
  assert.throws(() => store.saveAssessment(s, assess(EV1, T1), { now: "whenever" }),
    /savedAt must be a parseable timestamp/);
  const v = store.validateAssessment(
    { claim: CLAIM, state: "supported", probability: 0.8 });
  assert.strictEqual(v.ok, true);
  assert.strictEqual(v.claimId, claimId.claimIdFor(CLAIM));
});

test("createStore binds a storage adapter with the same guarantees", () => {
  const s = mockStorage();
  const bound = store.createStore(s);
  bound.save({ claim: CLAIM, evidence: EV1 }, { now: T1 });
  bound.append(assess(EV2, T2), { now: T2 });
  assert.strictEqual(bound.history(CLAIM).length, 2);
  assert.strictEqual(bound.latest(CLAIM).seq, 2);
  assert.strictEqual(bound.list().length, 1);
  const other = store.createStore(mockStorage());
  other.importJson(bound.exportJson());
  assert.strictEqual(other.exportJson(), bound.exportJson());
  assert.strictEqual(other.load().claims[claimId.claimIdFor(CLAIM)].history.length, 2);
});
