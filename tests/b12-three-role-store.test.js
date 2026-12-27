"use strict";
const test = require("node:test");
const assert = require("node:assert");
const tr = require("../site/assets/three-role.js");
const ce = require("../site/assets/competitive-engine.js");
const store = require("../site/assets/three-role-store.js");

/* B12: three-role persistence writer. Mechanism only — these tests
   prove save/load through localStorage, CAS conflict refusal,
   corrupt/tampered refusal with the main key untouched and honest
   quarantine slots, explicit-owner-only clear, and that the
   same-model conditional cap survives storage (recomputed on
   restore, never lifted). They do not prove role independence:
   identity is caller-asserted and same-model agreement is one
   correlated opinion. The unkeyed-hash rollback limit is tested as
   a limit, not hidden. */

const KEY = "apexvoidx-three-role-pipeline-v1";

function fakeStorage(seed) {
  const map = new Map(Object.entries(seed || {}));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); }
  };
}
function ev(passage, stance, root) {
  return { passage, source: root, url: "https://" + root + "/a",
    retrievedAt: "2026-12-27T00:00:00Z", locator: "p1", stance, root,
    passageHash: ce.sha256Hex(passage) };
}
function artifact() {
  return { claim: "The reservoir level rose in December 2026",
    counterSearch: "searched for falling-level reports",
    evidence: [ev("Gauge records show the reservoir level rose in December.", "supporting", "gauge.example"),
               ev("A regional report says levels fell at one inlet.", "contradicting", "news.example")] };
}
const actors = (fam) => ({
  discoverer: { id: "d1", modelFamily: fam || "fam-a" },
  investigator: { id: "i1", modelFamily: fam || "fam-b" },
  verifier: { id: "v1", modelFamily: fam || "fam-c" } });
const out = (v) => ({ verdict: v || "supported", confidence: 0.7, rationale: "r" });
function midPipeline(fam) { // discoverer + investigator sealed
  const p = tr.createPipeline(actors(fam));
  p.discover(artifact(), out());
  p.investigate(out());
  return p;
}
function fullPipeline(fam) {
  const p = midPipeline(fam);
  p.verify(out());
  return p;
}
/* Attacker who recomputes the outer integrity hash after editing:
   refusal must come from B11 cross-checks, not hash secrecy. */
function resign(env) {
  delete env.integrityHash;
  env.integrityHash = ce.sha256Hex(
    tr.VERSION + ":pipeline:" + tr.canonical(env));
  return tr.canonical(env);
}
function throwsCode(fn, code) {
  try { fn(); } catch (e) {
    assert.strictEqual(e.code, code, e.message);
    return e;
  }
  assert.fail("expected throw with code " + code);
}

test("key is the specified pipeline key", () => {
  assert.strictEqual(store.KEY, KEY);
  assert.strictEqual(store.CORRUPT_KEY, KEY + ".corrupt");
});

test("save/load round-trip: mid-pipeline survives storage and finishes", () => {
  const s = fakeStorage();
  const saved = store.savePipeline(s, midPipeline());
  assert.strictEqual(saved.ok, true);
  assert.strictEqual(saved.sealedStages, 2);
  assert.strictEqual(s.map.get(KEY), saved.serialized);
  assert.deepStrictEqual([...s.map.keys()], [KEY]); // touches no other key

  const loaded = store.loadPipeline(s);
  assert.strictEqual(loaded.status, "loaded");
  assert.strictEqual(loaded.sealedStages, 2);
  assert.throws(() => loaded.pipeline.investigate(out()), /already sealed/);
  loaded.pipeline.verify(out());
  const reveal = loaded.pipeline.reveal();
  assert.strictEqual(reveal.verdict, "supported");
  assert.strictEqual(reveal.independent, true);
  assert.match(reveal.disclosure, /caller-asserted, not proven/);
  assert.match(loaded.disclosure, /not independent corroboration/);
});

test("save accepts a serialized string; non-canonical input is normalized and disclosed", () => {
  const s = fakeStorage();
  const canonical = fullPipeline().serialize();
  const pretty = JSON.stringify(JSON.parse(canonical), null, 2);
  const saved = store.savePipeline(s, pretty);
  assert.strictEqual(saved.normalized, true);
  assert.strictEqual(saved.serialized, canonical);
  assert.strictEqual(s.map.get(KEY), canonical);
  assert.strictEqual(store.loadSerialized(s), canonical);
});

test("same-model cap survives storage: conditional, never independent", () => {
  const s = fakeStorage();
  store.savePipeline(s, fullPipeline("one-family"));
  const loaded = store.loadPipeline(s);
  const reveal = loaded.pipeline.reveal();
  assert.strictEqual(reveal.conditional, true);
  assert.strictEqual(reveal.independent, false);
  assert.ok(reveal.reasons.includes("same-model-roles-not-independent"));
});

test("absent and present-empty load as honest empty, writing nothing", () => {
  const s = fakeStorage();
  const absent = store.loadPipeline(s);
  assert.strictEqual(absent.status, "empty");
  assert.strictEqual(absent.pipeline, null);
  assert.strictEqual(absent.presentEmpty, false);
  assert.strictEqual(s.map.size, 0);

  const s2 = fakeStorage({ [KEY]: "" });
  const empty = store.loadPipeline(s2);
  assert.strictEqual(empty.status, "empty");
  assert.strictEqual(empty.presentEmpty, true);
  assert.strictEqual(store.inspectPipeline(s2).presentEmpty, true);
});

test("corrupt JSON: refused, main key untouched, exact bytes quarantined and named", () => {
  const corrupt = "{not json at all";
  const s = fakeStorage({ [KEY]: corrupt });
  const err = throwsCode(() => store.loadPipeline(s), "THREE_ROLE_STORE_CORRUPT");
  assert.strictEqual(err.quarantineKey, KEY + ".corrupt");
  assert.strictEqual(s.map.get(KEY), corrupt); // untouched
  assert.strictEqual(s.map.get(KEY + ".corrupt"), corrupt); // byte-for-byte
});

test("tampered verdict refused untouched, with and without re-signing outer hash", () => {
  const original = fullPipeline().serialize();
  for (const resignIt of [false, true]) {
    const env = JSON.parse(original);
    env.stages.verifier.verdict = "contradicted";
    const tampered = resignIt ? resign(env) : JSON.stringify(env);
    const s = fakeStorage({ [KEY]: tampered });
    const err = throwsCode(() => store.loadPipeline(s), "THREE_ROLE_STORE_CORRUPT");
    assert.strictEqual(s.map.get(KEY), tampered);
    assert.strictEqual(s.map.get(err.quarantineKey), tampered);
  }
});

test("quarantine slots: different bytes take next slot, identical bytes reuse theirs", () => {
  const s = fakeStorage({ [KEY]: "corrupt-one", [KEY + ".corrupt"]: "older-corrupt" });
  const e1 = throwsCode(() => store.loadPipeline(s), "THREE_ROLE_STORE_CORRUPT");
  assert.strictEqual(e1.quarantineKey, KEY + ".corrupt.2");
  assert.strictEqual(s.map.get(KEY + ".corrupt"), "older-corrupt"); // preserved
  assert.strictEqual(s.map.get(KEY + ".corrupt.2"), "corrupt-one");
  const e2 = throwsCode(() => store.loadPipeline(s), "THREE_ROLE_STORE_CORRUPT");
  assert.strictEqual(e2.quarantineKey, KEY + ".corrupt.2"); // reused, no .3
  assert.strictEqual(s.map.has(KEY + ".corrupt.3"), false);
});

test("quarantine full: failure is stated plainly, never claimed, main untouched", () => {
  const seed = { [KEY]: "corrupt-now", [KEY + ".corrupt"]: "x" };
  for (let n = 2; n <= 100; n++) seed[KEY + ".corrupt." + n] = "x" + n;
  const s = fakeStorage(seed);
  const err = throwsCode(() => store.loadPipeline(s), "THREE_ROLE_STORE_CORRUPT");
  assert.strictEqual(err.quarantineKey, null);
  assert.match(err.message, /quarantine FAILED/);
  assert.strictEqual(s.map.get(KEY), "corrupt-now");
});

test("save over corrupt bytes is refused; corrupt evidence is not overwritten", () => {
  const s = fakeStorage({ [KEY]: "tampered-bytes" });
  const err = throwsCode(() => store.savePipeline(s, fullPipeline()),
    "THREE_ROLE_STORE_CORRUPT");
  assert.strictEqual(s.map.get(KEY), "tampered-bytes");
  assert.strictEqual(s.map.get(err.quarantineKey), "tampered-bytes");
});

test("invalid save input writes nothing and disturbs nothing stored", () => {
  const good = fullPipeline().serialize();
  const s = fakeStorage({ [KEY]: good });
  throwsCode(() => store.savePipeline(s, "not a pipeline"),
    "THREE_ROLE_STORE_INVALID");
  throwsCode(() => store.savePipeline(s, JSON.stringify({ kind: "other" })),
    "THREE_ROLE_STORE_INVALID");
  throwsCode(() => store.savePipeline(s, null), "THREE_ROLE_STORE_INVALID");
  throwsCode(() => store.savePipeline(s, { serialize: () => { throw new Error("boom"); } }),
    "THREE_ROLE_STORE_INVALID");
  assert.strictEqual(s.map.get(KEY), good);
  assert.deepStrictEqual([...s.map.keys()], [KEY]);
});

test("oversized stored bytes refused untouched and quarantined", () => {
  const huge = "x".repeat(tr.MAX_SERIALIZED_CHARS + 1);
  const s = fakeStorage({ [KEY]: huge });
  const err = throwsCode(() => store.loadPipeline(s), "THREE_ROLE_STORE_CORRUPT");
  assert.strictEqual(s.map.get(KEY), huge);
  assert.strictEqual(s.map.get(err.quarantineKey), huge);
});

test("CAS: stale expectedRaw conflicts and the rival write is preserved", () => {
  const s = fakeStorage();
  const first = store.savePipeline(s, midPipeline());
  // Rival tab advances the pipeline.
  const rival = tr.restorePipeline(first.serialized);
  rival.verify(out());
  store.savePipeline(s, rival, { expectedRaw: first.serialized });
  const rivalBytes = s.map.get(KEY);
  // Caller still holding the stale expectation must not clobber it.
  const err = throwsCode(
    () => store.savePipeline(s, midPipeline(), { expectedRaw: first.serialized }),
    "THREE_ROLE_STORE_CONFLICT");
  assert.strictEqual(err.conflict, true);
  assert.strictEqual(s.map.get(KEY), rivalBytes);
});

test("CAS without atomic-store: fallback re-read refuses a rival write", () => {
  const s = fakeStorage();
  const first = store.savePipeline(s, midPipeline(), { atomicStore: null });
  const rivalBytes = fullPipeline().serialize();
  s.map.set(KEY, rivalBytes); // rival tab wrote since caller's load
  throwsCode(
    () => store.savePipeline(s, midPipeline(),
      { atomicStore: null, expectedRaw: first.serialized }),
    "THREE_ROLE_STORE_CONFLICT");
  assert.strictEqual(s.map.get(KEY), rivalBytes);
  // Fallback happy path still saves and loads.
  const s2 = fakeStorage();
  store.savePipeline(s2, fullPipeline(), { atomicStore: null });
  assert.strictEqual(store.loadPipeline(s2, { atomicStore: null }).status, "loaded");
});

test("re-saving identical pipeline is an honest noop", () => {
  const s = fakeStorage();
  const p = fullPipeline();
  store.savePipeline(s, p);
  const again = store.savePipeline(s, p.serialize());
  assert.strictEqual(again.noop, true);
  assert.strictEqual(again.replaced, false);
});

test("clear requires explicit owner confirmation; refusal removes nothing", () => {
  const s = fakeStorage();
  store.savePipeline(s, fullPipeline());
  throwsCode(() => store.clearPipeline(s), "THREE_ROLE_STORE_OWNER_CONFIRMATION");
  throwsCode(() => store.clearPipeline(s, { ownerConfirmed: "yes" }),
    "THREE_ROLE_STORE_OWNER_CONFIRMATION");
  assert.strictEqual(store.loadPipeline(s).status, "loaded");
});

test("owner-confirmed clear removes main key only; quarantine preserved", () => {
  const s = fakeStorage({ [KEY + ".corrupt"]: "old-evidence" });
  store.savePipeline(s, fullPipeline());
  const cleared = store.clearPipeline(s, { ownerConfirmed: true });
  assert.strictEqual(cleared.cleared, true);
  assert.strictEqual(s.map.has(KEY), false);
  assert.strictEqual(s.map.get(KEY + ".corrupt"), "old-evidence");
  const again = store.clearPipeline(s, { ownerConfirmed: true });
  assert.strictEqual(again.status, "already-absent");
  assert.strictEqual(again.cleared, false);
});

test("owner-confirmed clear of corrupt bytes quarantines first and reports slot", () => {
  const s = fakeStorage({ [KEY]: "corrupt-evidence" });
  const cleared = store.clearPipeline(s, { ownerConfirmed: true });
  assert.strictEqual(cleared.cleared, true);
  assert.strictEqual(cleared.quarantineKey, KEY + ".corrupt");
  assert.strictEqual(s.map.has(KEY), false);
  assert.strictEqual(s.map.get(KEY + ".corrupt"), "corrupt-evidence");
  // After the explicit clear, a fresh save works again.
  store.savePipeline(s, fullPipeline());
  assert.strictEqual(store.loadPipeline(s).status, "loaded");
});

test("read failure is read-failed, never empty; nothing written or quarantined", () => {
  const s = fakeStorage();
  s.getItem = () => { throw new Error("storage unavailable"); };
  const err = throwsCode(() => store.loadPipeline(s), "THREE_ROLE_STORE_READ");
  assert.strictEqual(err.readFailed, true);
  throwsCode(() => store.savePipeline(s, fullPipeline()), "THREE_ROLE_STORE_READ");
  const inspected = store.inspectPipeline(s);
  assert.strictEqual(inspected.status, "read-failed");
  assert.strictEqual(s.map.size, 0);
});

test("write failure surfaces and the previous stored pipeline stays intact", () => {
  const s = fakeStorage();
  const first = store.savePipeline(s, midPipeline());
  const realSet = s.setItem;
  s.setItem = () => { throw new Error("QuotaExceededError"); };
  throwsCode(() => store.savePipeline(s, fullPipeline()), "THREE_ROLE_STORE_WRITE");
  s.setItem = realSet;
  assert.strictEqual(s.map.get(KEY), first.serialized);
});

test("inspect reports valid/corrupt without mutating or quarantining", () => {
  const s = fakeStorage();
  assert.strictEqual(store.inspectPipeline(s).status, "empty");
  store.savePipeline(s, midPipeline());
  const valid = store.inspectPipeline(s);
  assert.strictEqual(valid.status, "valid");
  assert.strictEqual(valid.sealedStages, 2);

  const s2 = fakeStorage({ [KEY]: "corrupt" });
  const corrupt = store.inspectPipeline(s2);
  assert.strictEqual(corrupt.status, "corrupt");
  assert.strictEqual(corrupt.ok, false);
  assert.deepStrictEqual([...s2.map.keys()], [KEY]); // no quarantine created
});

test("createStore wrapper binds storage; disclosure stays honest", () => {
  const s = fakeStorage();
  const bound = store.createStore(s);
  const saved = bound.save(fullPipeline("one-family"));
  assert.match(saved.disclosure, /not independent corroboration/);
  assert.match(saved.disclosure, /caller-asserted/);
  assert.strictEqual(bound.inspect().status, "valid");
  assert.strictEqual(bound.load().pipeline.reveal().independent, false);
  throwsCode(() => bound.clear(), "THREE_ROLE_STORE_OWNER_CONFIRMATION");
  assert.strictEqual(bound.clear({ ownerConfirmed: true }).cleared, true);
  assert.strictEqual(bound.loadSerialized(), null);
});

test("documented limit: rollback to an earlier snapshot loads (unkeyed hash, no anchor)", () => {
  // B11/B12 cannot detect this without an external auditable anchor;
  // the test pins the limit so it is never claimed away.
  const s = fakeStorage();
  const mid = store.savePipeline(s, midPipeline());
  const p = tr.restorePipeline(mid.serialized);
  p.verify(out("supported"));
  store.savePipeline(s, p);
  s.map.set(KEY, mid.serialized); // rollback to pre-verifier bytes
  const loaded = store.loadPipeline(s);
  assert.strictEqual(loaded.sealedStages, 2);
  loaded.pipeline.verify(out("contradicted")); // different verdict now seals
  assert.strictEqual(loaded.pipeline.reveal().verdict, "abstain");
});
