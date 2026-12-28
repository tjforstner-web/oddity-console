"use strict";
/* Step 1 recon-C: writer-lease wiring for learning / ACI /
   native-store on atomic-store.withWriteLease (remote
   storage-lease property, local lease semantics).
   Mechanism only: stale tab cannot silently overwrite, corrupt
   lease fails closed, failure injection surfaces and releases.
   Rating 3.8/5, grader frozen; no learning improvement claimed. */
const test = require("node:test");
const assert = require("node:assert");

const backing = new Map();
let setHook = null;
global.localStorage = {
  getItem: (k) => (backing.has(k) ? backing.get(k) : null),
  setItem: (k, v) => {
    if (setHook) setHook(k, String(v));
    backing.set(k, String(v));
  },
  removeItem: (k) => backing.delete(k),
  key: (i) => [...backing.keys()][i] ?? null,
  get length() { return backing.size; },
};
function reset() { backing.clear(); setHook = null; }
const atomic = require("../site/assets/atomic-store.js");
global.ApexAtomicStore = atomic;
const grader = require("../site/assets/grader.js");
global.OddityGrader = grader;
global.ApexEvidenceFoundation =
  require("../site/assets/evidence-foundation.js");
const learning = require("../site/assets/learning.js");
const aci = require("../site/assets/aci.js");
const nativeStore = require("../site/assets/native-store.js");

const VAULT_KEY = "oddity-intelligence-vault-v1";
const ACI_KEY = "apexvoidx.aci.v1";
const NATIVE_KEY = "apexvoidx.native-store.v1";

function mapStorage(map) {
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    key: (i) => [...map.keys()][i] ?? null,
    get length() { return map.size; },
  };
}
function validEntry(id) {
  const claim = "Water boils at 100C at sea level " + id;
  const graded = grader.grade({ claim, subject: "news",
    source: "reporting", corroboration: 1,
    extraordinary: "ordinary", flags: [] }, null);
  return { id, claim, subject: "news", score: graded.score,
    band: graded.band, checks: graded.checks,
    filedAt: "2026-12-20T00:00:00.000Z", outcome: null,
    originalScore: graded.score,
    history: [{ type: "filed", at: "2026-12-20T00:00:00.000Z",
      score: graded.score, system: "claim" }] };
}
const prod = (i) => ({ id: "inv-" + i,
  claim: "Outlet repeats homogeneous claim number " + i + " today",
  subject: "news", sourceTier: "reporting", corroboration: 0,
  extraordinary: "ordinary", flags: [], rawSources: 1,
  independentSources: 1, counterSourceStatus: "absent-unrecorded",
  evidenceStances: ["unknown"] });
function nativeRecord(title) {
  return nativeStore.createRecord({ title,
    claim: "A substantive claim about " + title,
    source: "test", locator: "test" },
    { now: "2026-12-28T00:00:00Z" });
}

/* ---------- withWriteLease primitive ---------- */

test("withWriteLease: runs work, releases, lease key gone", () => {
  reset();
  const r = atomic.withWriteLease(global.localStorage,
    { key: VAULT_KEY, owner: "t", ttlMs: 5000 },
    () => { assert.ok(backing.has(VAULT_KEY + ".lease")); return 7; });
  assert.equal(r.ok, true);
  assert.equal(r.value, 7);
  assert.equal(r.leaseReleased, true);
  assert.equal(backing.has(VAULT_KEY + ".lease"), false);
});

test("withWriteLease: rival-held lease refuses, work never runs", () => {
  reset();
  const held = atomic.acquireLease(global.localStorage,
    { key: VAULT_KEY, owner: "rival", ttlMs: 60000 });
  assert.equal(held.ok, true);
  let ran = false;
  const r = atomic.withWriteLease(global.localStorage,
    { key: VAULT_KEY, owner: "t", ttlMs: 5000 },
    () => { ran = true; });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "lease-held");
  assert.equal(ran, false);
});

test("withWriteLease: corrupt lease fails closed, bytes preserved", () => {
  reset();
  backing.set(VAULT_KEY + ".lease", "{broken");
  let ran = false;
  const r = atomic.withWriteLease(global.localStorage,
    { key: VAULT_KEY, owner: "t", ttlMs: 5000 },
    () => { ran = true; });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "lease-corrupt");
  assert.equal(ran, false);
  assert.equal(backing.get(VAULT_KEY + ".lease"), "{broken");
});

test("withWriteLease: expired lease is taken over", () => {
  reset();
  const t0 = Date.now();
  atomic.acquireLease(global.localStorage,
    { key: VAULT_KEY, owner: "dead", ttlMs: 1000, now: t0 });
  const r = atomic.withWriteLease(global.localStorage,
    { key: VAULT_KEY, owner: "t", ttlMs: 5000, now: t0 + 1001 },
    () => "ran");
  assert.equal(r.ok, true);
  assert.equal(r.value, "ran");
});

test("withWriteLease: work throw propagates and lease is released", () => {
  reset();
  assert.throws(() => atomic.withWriteLease(global.localStorage,
    { key: VAULT_KEY, owner: "t", ttlMs: 5000 },
    () => { throw new Error("boom"); }), /boom/);
  assert.equal(backing.has(VAULT_KEY + ".lease"), false);
});

test("withWriteLease: release failure is reported, lease remains until expiry", () => {
  reset();
  const map = new Map();
  const storage = mapStorage(map);
  storage.removeItem = () => { throw new Error("remove denied"); };
  const r = atomic.withWriteLease(storage,
    { key: VAULT_KEY, owner: "t", ttlMs: 1000 }, () => "done");
  assert.equal(r.ok, true);
  assert.equal(r.leaseReleased, false);
  assert.ok(map.has(VAULT_KEY + ".lease"));
  const later = atomic.acquireLease(mapStorage(map),
    { key: VAULT_KEY, owner: "next", ttlMs: 1000,
      now: Date.now() + 2000 });
  assert.equal(later.ok, true);
  assert.equal(later.tookOverExpired, true);
});

test("lease keys are not backup inventory", () => {
  for (const k of [VAULT_KEY, ACI_KEY, NATIVE_KEY]) {
    assert.equal(atomic.KNOWN_STORES.includes(k + ".lease"), false);
    assert.equal(atomic.backupAllowlist().includes(k + ".lease"), false);
    assert.equal(atomic.isKnownStoreName(k + ".lease"), false);
  }
});

/* ---------- learning writer ---------- */

test("learning: stale tab under rival lease cannot overwrite vault", () => {
  reset();
  learning.fileEntry(validEntry("e1"));
  const before = backing.get(VAULT_KEY);
  assert.equal(backing.has(VAULT_KEY + ".lease"), false);
  const held = atomic.acquireLease(global.localStorage,
    { key: VAULT_KEY, owner: "rival-tab", ttlMs: 60000 });
  assert.equal(held.ok, true);
  assert.throws(() => learning.fileEntry(validEntry("e2")),
    /kept changing in another tab/);
  assert.equal(backing.get(VAULT_KEY), before);
  atomic.releaseLease(global.localStorage,
    { key: VAULT_KEY, owner: "rival-tab", token: held.lease.token });
  learning.fileEntry(validEntry("e2"));
  const ids = JSON.parse(backing.get(VAULT_KEY)).map((e) => e.id);
  assert.deepEqual(ids.sort(), ["e1", "e2"]);
});

test("learning: corrupt lease fails closed, vault and lease untouched", () => {
  reset();
  learning.fileEntry(validEntry("e1"));
  const before = backing.get(VAULT_KEY);
  backing.set(VAULT_KEY + ".lease", "{broken");
  assert.throws(() => learning.fileEntry(validEntry("e2")),
    /writer lease refused.*lease-corrupt/);
  assert.equal(backing.get(VAULT_KEY), before);
  assert.equal(backing.get(VAULT_KEY + ".lease"), "{broken");
});

test("learning: write failure injection surfaces, lease released", () => {
  reset();
  learning.fileEntry(validEntry("e1"));
  const before = backing.get(VAULT_KEY);
  setHook = (k) => {
    if (k === VAULT_KEY) throw new Error("quota exceeded");
  };
  assert.throws(() => learning.fileEntry(validEntry("e2")), /quota/);
  setHook = null;
  assert.equal(backing.get(VAULT_KEY), before);
  assert.equal(backing.has(VAULT_KEY + ".lease"), false);
});

/* ---------- ACI writer ---------- */

function aciStore(storage) {
  const s = aci.createStore(storage, null,
    { atomicStore: atomic });
  s.load();
  return s;
}

test("aci: persist under lease; rival lease refuses, bytes preserved", () => {
  const map = new Map();
  const storage = mapStorage(map);
  const store = aciStore(storage);
  const ev = store.captureInvestigation(prod(1));
  assert.equal(ev.persisted, true);
  assert.equal(map.has(ACI_KEY + ".lease"), false);
  const before = map.get(ACI_KEY);
  const held = atomic.acquireLease(storage,
    { key: ACI_KEY, owner: "rival-tab", ttlMs: 60000 });
  assert.equal(held.ok, true);
  const ev2 = store.captureInvestigation(prod(2));
  assert.equal(ev2.persisted, false);
  assert.equal(map.get(ACI_KEY), before);
  atomic.releaseLease(storage,
    { key: ACI_KEY, owner: "rival-tab", token: held.lease.token });
  assert.equal(store.persist(), true);
  const ids = JSON.parse(map.get(ACI_KEY)).events.map((e) => e.id);
  assert.ok(ids.includes("inv-1") && ids.includes("inv-2"));
});

test("aci: corrupt lease fails closed with lease flag", () => {
  const map = new Map();
  const storage = mapStorage(map);
  const store = aciStore(storage);
  store.captureInvestigation(prod(1));
  const before = map.get(ACI_KEY);
  map.set(ACI_KEY + ".lease", "not-json");
  const ev = store.captureInvestigation(prod(2));
  assert.equal(ev.persisted, false);
  assert.equal(store.lastPersist.lease, true);
  assert.equal(store.lastPersist.reason, "lease-corrupt");
  assert.equal(map.get(ACI_KEY), before);
  assert.equal(map.get(ACI_KEY + ".lease"), "not-json");
});

test("aci: stale tab merges rival events instead of overwriting", () => {
  const map = new Map();
  const storage = mapStorage(map);
  const a = aciStore(storage);
  const b = aciStore(storage); /* loaded before A writes */
  a.captureInvestigation(prod(1));
  const ev = b.captureInvestigation(prod(2));
  assert.equal(ev.persisted, true);
  const ids = JSON.parse(map.get(ACI_KEY)).events.map((e) => e.id);
  assert.ok(ids.includes("inv-1") && ids.includes("inv-2"));
});

/* ---------- native-store writer ---------- */

test("native: save under lease; rival lease refuses, bytes preserved", () => {
  const map = new Map();
  const storage = mapStorage(map);
  const adapter = nativeStore.storageAdapter(storage);
  adapter.load();
  adapter.save([nativeRecord("Alpha record")]);
  assert.equal(map.has(NATIVE_KEY + ".lease"), false);
  const before = map.get(NATIVE_KEY);
  const held = atomic.acquireLease(storage,
    { key: NATIVE_KEY, owner: "rival-tab", ttlMs: 60000 });
  assert.equal(held.ok, true);
  assert.throws(
    () => adapter.save([nativeRecord("Beta record")]),
    /conflict/);
  assert.equal(map.get(NATIVE_KEY), before);
  atomic.releaseLease(storage,
    { key: NATIVE_KEY, owner: "rival-tab", token: held.lease.token });
});

test("native: corrupt lease fails closed, bytes preserved", () => {
  const map = new Map();
  const storage = mapStorage(map);
  const adapter = nativeStore.storageAdapter(storage);
  adapter.load();
  adapter.save([nativeRecord("Alpha record")]);
  const before = map.get(NATIVE_KEY);
  map.set(NATIVE_KEY + ".lease", "{broken");
  assert.throws(() => adapter.save([nativeRecord("Beta record")]),
    /writer lease.*lease-corrupt/);
  assert.equal(map.get(NATIVE_KEY), before);
  assert.equal(map.get(NATIVE_KEY + ".lease"), "{broken");
});

test("native: stale adapters merge by id; write failure releases lease", () => {
  const map = new Map();
  const storage = mapStorage(map);
  const a = nativeStore.storageAdapter(storage);
  const b = nativeStore.storageAdapter(storage);
  a.load(); b.load();
  a.save([nativeRecord("Alpha record")]);
  b.save([nativeRecord("Beta record")]);
  const titles = nativeStore.storageAdapter(storage).load()
    .map((r) => r.title).sort();
  assert.deepEqual(titles, ["Alpha record", "Beta record"]);

  const failing = mapStorage(map);
  const origSet = failing.setItem;
  failing.setItem = (k, v) => {
    if (k === NATIVE_KEY) throw new Error("quota exceeded");
    origSet(k, v);
  };
  const c = nativeStore.storageAdapter(failing);
  c.load();
  assert.throws(() => c.save([nativeRecord("Gamma record")]),
    /persist|quota/);
  assert.equal(map.has(NATIVE_KEY + ".lease"), false);
});

/* ---------- literal JSON null is corrupt, never empty ---------- */

test("literal null stored bytes are corrupt in all three stores", () => {
  reset();
  backing.set(VAULT_KEY, "null");
  assert.throws(() => learning.vault(), /corrupt/);
  assert.equal(backing.get(VAULT_KEY), "null");

  const map = new Map([[NATIVE_KEY, "null"]]);
  assert.throws(
    () => nativeStore.storageAdapter(mapStorage(map)).load(),
    /corrupt/);
  assert.equal(map.get(NATIVE_KEY), "null");

  const aciMap = new Map([[ACI_KEY, "null"]]);
  const store = aciStore(mapStorage(aciMap));
  assert.ok(store.corrupt);
  assert.equal(aciMap.get(ACI_KEY), "null");
});
