"use strict";
/* RSI Step 1 (storage hardening) fault-injection tests.
   Council report §6A items 1,4,5,6,7,9 + Agent E F1-F6, scoped
   to learning.js / native-store.js / console.js /
   intelligence.js / atomic-store.js / index.html.
   Mechanism only: these prove corrupt!=empty, byte-exact
   quarantine, CAS two-writer no-silent-loss, version refusal,
   backup round-trip of quarantine keys, and persist-failure
   surfacing. They do not prove learning improved; rating 3.8/5
   and the frozen grader are untouched. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const backing = new Map();
let getHook = null;   /* (key) => void, runs before a getItem returns */
let setHook = null;   /* (key, value) => void/throw, runs before setItem */
global.localStorage = {
  getItem: (k) => {
    if (getHook) getHook(k);
    return backing.has(k) ? backing.get(k) : null;
  },
  setItem: (k, v) => {
    if (setHook) setHook(k, String(v));
    backing.set(k, String(v));
  },
  removeItem: (k) => backing.delete(k),
  key: (i) => [...backing.keys()][i] ?? null,
  get length() { return backing.size; },
};
function reset() {
  backing.clear();
  getHook = null;
  setHook = null;
  delete global.ApexACI;
}
const atomic = require("../site/assets/atomic-store.js");
global.ApexAtomicStore = atomic;
const grader = require("../site/assets/grader.js");
global.OddityGrader = grader;
global.ApexEvidenceFoundation =
  require("../site/assets/evidence-foundation.js");
const learning = require("../site/assets/learning.js");
const nativeStore = require("../site/assets/native-store.js");
const stewardship = require("../site/assets/stewardship.js");

const VAULT_KEY = "oddity-intelligence-vault-v1";
const LEARN_KEY = "oddity-learning-v1";
const NATIVE_KEY = "apexvoidx.native-store.v1";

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
function seedVault(entries) {
  backing.set(VAULT_KEY, JSON.stringify(entries));
}
function quarantineKeys(prefix) {
  return [...backing.keys()].filter((k) => k.startsWith(prefix));
}
function nativeRecord(title, claim, now) {
  return nativeStore.createRecord({ title, claim, source: "test",
    locator: "test" }, { now: now || "2026-12-28T00:00:00Z" });
}
function mapStorage(map) {
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    key: (i) => [...map.keys()][i] ?? null,
    get length() { return map.size; },
  };
}

/* ---------- §6A1 wording ---------- */

test("learning header qualifies the gets-smarter overclaim", () => {
  const src = fs.readFileSync(
    path.join(__dirname, "../site/assets/learning.js"), "utf8");
  assert.ok(!src.includes("the part that gets smarter with use"));
  assert.match(src, /does NOT demonstrably get/);
  assert.match(src, /scoring is frozen/);
});

/* ---------- native-store: corrupt != empty, quarantine ---------- */

test("native: corrupt bytes quarantined byte-exactly in numbered slots, never overwritten", () => {
  const map = new Map();
  const storage = mapStorage(map);
  map.set(NATIVE_KEY, "{corrupt one");
  map.set(NATIVE_KEY + ".corrupt", "earlier different bytes");
  const adapter = nativeStore.storageAdapter(storage);
  assert.throws(() => adapter.load(),
    (e) => e.code === "native-store-corrupt" &&
           e.quarantineKey === NATIVE_KEY + ".corrupt.2");
  assert.strictEqual(map.get(NATIVE_KEY + ".corrupt.2"), "{corrupt one");
  assert.strictEqual(map.get(NATIVE_KEY + ".corrupt"),
    "earlier different bytes", "first slot not overwritten");
  assert.strictEqual(map.get(NATIVE_KEY), "{corrupt one",
    "main key untouched");
  /* Same corrupt bytes again: reuse the slot, no new copy. */
  assert.throws(() => adapter.load(),
    (e) => e.quarantineKey === NATIVE_KEY + ".corrupt.2");
  assert.strictEqual(map.has(NATIVE_KEY + ".corrupt.3"), false);
  /* Absent is empty, distinctly. */
  map.delete(NATIVE_KEY);
  assert.deepStrictEqual(adapter.loadState(),
    { status: "empty", records: [] });
});

test("native: tampered record is corrupt, not empty; export refuses over it", () => {
  const map = new Map();
  const storage = mapStorage(map);
  const adapter = nativeStore.storageAdapter(storage);
  const rec = nativeRecord("Gauge check title",
    "Reservoir level rose 12 percent in March 2026");
  adapter.save([rec]);
  const tampered = JSON.parse(map.get(NATIVE_KEY));
  tampered[0].claim = "Changed claim text here entirely";
  map.set(NATIVE_KEY, JSON.stringify(tampered));
  assert.throws(() => adapter.exportStoredJson(),
    (e) => e.code === "native-store-corrupt");
  assert.strictEqual(map.get(NATIVE_KEY + ".corrupt"),
    JSON.stringify(tampered), "byte-exact quarantine on export refusal");
  assert.throws(() => adapter.exportJson(tampered),
    (e) => e.code === "native-store-corrupt");
});

test("native: unknown/newer schema refused whole and quarantined (stored + import)", () => {
  const map = new Map();
  const storage = mapStorage(map);
  const future = JSON.stringify({ version: "native-store-v99",
    records: [] });
  map.set(NATIVE_KEY, future);
  const adapter = nativeStore.storageAdapter(storage);
  assert.throws(() => adapter.load(),
    (e) => e.code === "native-store-unsupported-version" &&
           e.status === "unsupported-version");
  assert.strictEqual(map.get(NATIVE_KEY + ".corrupt"), future);
  assert.strictEqual(map.get(NATIVE_KEY), future, "not overwritten");
  assert.throws(
    () => adapter.importJson(JSON.stringify(
      { version: "native-store-v99", records: [] })),
    (e) => e.code === "native-store-unsupported-version");
  assert.throws(
    () => adapter.importJson(JSON.stringify(
      { schemaVersion: 7, records: [] })),
    (e) => e.code === "native-store-unsupported-version");
});

/* ---------- native-store: CAS two-writer ---------- */

test("native: two writers appending concurrently lose nothing (CAS merge)", () => {
  const map = new Map();
  const storage = mapStorage(map);
  const a = nativeStore.storageAdapter(storage);
  const b = nativeStore.storageAdapter(storage);
  const r0 = nativeRecord("Baseline record title",
    "Baseline claim with enough substance here");
  a.save([r0]);
  const aView = a.load();
  const bView = b.load();
  const rA = nativeRecord("Writer A record title",
    "Writer A claim with enough substance here",
    "2026-12-28T01:00:00Z");
  const rB = nativeRecord("Writer B record title",
    "Writer B claim with enough substance here",
    "2026-12-28T02:00:00Z");
  a.save(aView.concat([rA]));
  /* B saves from a stale view: CAS conflict -> merge -> both kept. */
  const stored = b.save(bView.concat([rB]));
  assert.strictEqual(stored.length, 3);
  const ids = nativeStore.storageAdapter(storage).load()
    .map((r) => r.id).sort();
  assert.deepStrictEqual(ids, [r0.id, rA.id, rB.id].sort());
});

test("native: outcome update vs concurrent append merges; same-record divergence refused", () => {
  const map = new Map();
  const storage = mapStorage(map);
  const a = nativeStore.storageAdapter(storage);
  const b = nativeStore.storageAdapter(storage);
  const r0 = nativeRecord("Shared record title",
    "Shared claim with enough substance here");
  a.save([r0]);
  const aView = a.load();
  const bView = b.load();
  const rB = nativeRecord("Concurrent append title",
    "Concurrent claim with enough substance here",
    "2026-12-28T03:00:00Z");
  b.save(bView.concat([rB]));
  const updated = nativeStore.recordOutcome(aView[0],
    { result: "supported",
      evidence: "Calibration certificate and gauge table agree",
      executedCheck: true }, { now: "2026-12-28T04:00:00Z" });
  const stored = a.save([updated]);
  assert.strictEqual(stored.length, 2, "append preserved through update");
  assert.strictEqual(stored.find((r) => r.id === r0.id).outcome.result,
    "supported");

  /* Both writers change the same record differently: refused,
     rival version preserved, nothing silently picked. */
  const c = nativeStore.storageAdapter(storage);
  const d = nativeStore.storageAdapter(storage);
  const cView = c.load();
  const dView = d.load();
  const cNext = nativeStore.addInvestigationStep(
    cView.find((r) => r.id === rB.id),
    "Counter-search for calibration record",
    { now: "2026-12-28T05:00:00Z" });
  c.save(cView.map((r) => (r.id === rB.id ? cNext : r)));
  const dNext = nativeStore.addInvestigationStep(
    dView.find((r) => r.id === rB.id),
    "Interviewed the gauge operator directly",
    { now: "2026-12-28T06:00:00Z" });
  assert.throws(
    () => d.save(dView.map((r) => (r.id === rB.id ? dNext : r))),
    (e) => e.code === "native-store-conflict" &&
           e.divergedIds.includes(rB.id));
  const final = nativeStore.storageAdapter(storage).load()
    .find((r) => r.id === rB.id);
  assert.strictEqual(final.investigation.steps.length, 1);
  assert.match(final.investigation.steps[0].step, /Counter-search/);
});

test("native: blind save over unseen state merges instead of replacing", () => {
  const map = new Map();
  const storage = mapStorage(map);
  const a = nativeStore.storageAdapter(storage);
  const r0 = nativeRecord("Existing record title",
    "Existing claim with enough substance here");
  a.save([r0]);
  const blind = nativeStore.storageAdapter(storage);
  const r1 = nativeRecord("Blind writer title",
    "Blind writer claim with enough substance",
    "2026-12-28T07:00:00Z");
  const stored = blind.save([r1]);
  assert.strictEqual(stored.length, 2);
});

test("native: persist failure is thrown, never reported as stored", () => {
  const map = new Map();
  const storage = mapStorage(map);
  const adapter = nativeStore.storageAdapter(storage);
  const rec = nativeRecord("Quota record title",
    "Quota claim with enough substance here");
  const failing = Object.assign({}, storage, {
    setItem: () => { throw new Error("quota exceeded"); },
  });
  const failingAdapter = nativeStore.storageAdapter(failing);
  assert.throws(() => failingAdapter.save([rec]),
    (e) => e.code === "native-store-persist-failed" &&
           /NOT stored|save failed/.test(e.message));
  assert.strictEqual(map.has(NATIVE_KEY), false);
  assert.ok(adapter); /* silence unused */
});

/* ---------- learning: corrupt != empty ---------- */

test("learning: corrupt vault throws distinctly; export refuses; capture refused + quarantined byte-exact", () => {
  reset();
  backing.set(VAULT_KEY, "{not json at all");
  assert.throws(() => learning.vault(),
    (e) => e.code === "vault-corrupt");
  assert.strictEqual(learning.storageStatus().vault.status, "corrupt");
  assert.throws(() => learning.exportVerified(),
    (e) => e.code === "vault-corrupt");
  assert.strictEqual(learning.recordOutcome("e1", true), null);
  assert.match(learning.lastStorageEvent().message, /NOT recorded/);
  const q = quarantineKeys(VAULT_KEY + ".quarantine.");
  assert.strictEqual(q.length, 1);
  assert.strictEqual(backing.get(q[0]), "{not json at all");
  assert.strictEqual(backing.get(VAULT_KEY), "{not json at all",
    "main key untouched");
  assert.throws(() => learning.fileEntry(validEntry()),
    (e) => e.code === "vault-corrupt" && /NOT filed/.test(e.message));
  assert.strictEqual(backing.get(VAULT_KEY), "{not json at all");
  /* Absent is empty, distinctly. */
  backing.delete(VAULT_KEY);
  assert.deepStrictEqual(learning.vault(), []);
  assert.strictEqual(learning.storageStatus().vault.status, "empty");
});

test("learning: non-array vault is corrupt, never overwritten with a fresh list", () => {
  reset();
  backing.set(VAULT_KEY, JSON.stringify({ records: [] }));
  assert.throws(() => learning.fileEntry(validEntry()),
    (e) => e.code === "vault-corrupt");
  assert.strictEqual(backing.get(VAULT_KEY),
    JSON.stringify({ records: [] }));
  const q = quarantineKeys(VAULT_KEY + ".quarantine.");
  assert.strictEqual(backing.get(q[0]), JSON.stringify({ records: [] }));
});

test("learning: unknown/newer vault and learning schemas refused whole, quarantined", () => {
  reset();
  const futureVault = JSON.stringify({ schemaVersion: 99, vault: [] });
  backing.set(VAULT_KEY, futureVault);
  assert.throws(() => learning.vault(),
    (e) => e.code === "vault-unsupported-version");
  assert.throws(
    () => learning.importState({ schemaVersion: 1, learning: null,
      vault: [validEntry()] }),
    (e) => e.code === "vault-unsupported-version");
  assert.strictEqual(backing.get(VAULT_KEY), futureVault);
  assert.ok(quarantineKeys(VAULT_KEY + ".quarantine.")
    .some((k) => backing.get(k) === futureVault));

  reset();
  seedVault([validEntry()]);
  const futureLearn = JSON.stringify({ schemaVersion: 99,
    weights: {}, resolved: 0, brierSum: 0, events: 0 });
  backing.set(LEARN_KEY, futureLearn);
  assert.strictEqual(learning.storageStatus().learning.status,
    "unsupported-version");
  assert.throws(() => learning.exportState(),
    (e) => e.code === "learning-unsupported-version");
  assert.strictEqual(learning.recordOutcome("e1", true), null);
  assert.match(learning.lastStorageEvent().message, /NOT recorded/);
  assert.strictEqual(backing.get(LEARN_KEY), futureLearn,
    "newer learning state not overwritten by older build");
  assert.strictEqual(learning.vault()[0].outcome, null);
});

test("learning: corrupt learning state quarantined and recomputed, recovery surfaced", () => {
  reset();
  seedVault([validEntry()]);
  backing.set(LEARN_KEY, "garbage{");
  const entry = learning.recordOutcome("e1", true);
  assert.ok(entry, "derived state recovery allows marking");
  assert.strictEqual(learning.lastStorageEvent().type, "recovered");
  const q = quarantineKeys(LEARN_KEY + ".quarantine.");
  assert.strictEqual(backing.get(q[0]), "garbage{");
  assert.strictEqual(learning.calibration().resolved, 1);
});

/* ---------- learning: CAS two-writer + persist failure ---------- */

test("learning: rival filing during outcome marking is merged, not lost", () => {
  reset();
  seedVault([validEntry()]);
  let injected = false;
  getHook = (k) => {
    /* Rival tab files e2 after our vault read, before our CAS:
       hook the learning-state read that follows the vault read. */
    if (!injected && k === LEARN_KEY) {
      injected = true;
      const rival = JSON.parse(backing.get(VAULT_KEY));
      rival.unshift(validEntry({ id: "e2",
        claim: "Ice melts at 0C at sea level pressure" }));
      backing.set(VAULT_KEY, JSON.stringify(rival));
    }
  };
  const entry = learning.recordOutcome("e1", true);
  getHook = null;
  assert.ok(entry, "marking succeeds after reload-and-reapply");
  const ids = learning.vault().map((e) => e.id).sort();
  assert.deepStrictEqual(ids, ["e1", "e2"], "rival filing preserved");
  assert.strictEqual(
    learning.vault().find((e) => e.id === "e1").outcome, true);
  assert.strictEqual(learning.calibration().resolved, 1);
});

test("learning: rival filing during fileEntry is merged, not lost", () => {
  reset();
  seedVault([validEntry()]);
  let injected = false;
  setHook = (k) => {
    if (!injected && k === VAULT_KEY) {
      injected = true;
      const rival = JSON.parse(backing.get(VAULT_KEY));
      rival.unshift(validEntry({ id: "e2",
        claim: "Ice melts at 0C at sea level pressure" }));
      backing.set(VAULT_KEY, JSON.stringify(rival));
      throw new Error("simulated CAS race window");
    }
  };
  /* The rival write lands inside the CAS window: atomic-store
     reports a concurrent-change conflict (rival preserved by
     rollback), fileEntry reloads and re-applies, so all three
     entries survive and success is only claimed after the
     merged write persists. */
  const res = learning.fileEntry(validEntry({ id: "e3",
    claim: "Steam rises from a boiling kettle spout" }));
  setHook = null;
  assert.strictEqual(res.count, 3);
  assert.deepStrictEqual(learning.vault().map((e) => e.id).sort(),
    ["e1", "e2", "e3"], "rival filing and ours both preserved");
});

test("learning: persist failure returns null, surfaces event, vault unchanged", () => {
  reset();
  seedVault([validEntry()]);
  setHook = (k) => {
    if (k === LEARN_KEY) throw new Error("quota exceeded");
  };
  assert.strictEqual(learning.recordOutcome("e1", true), null);
  setHook = null;
  assert.strictEqual(learning.lastStorageEvent().type, "persist-failed");
  assert.match(learning.lastStorageEvent().message, /NOT recorded/);
  assert.strictEqual(learning.vault()[0].outcome, null,
    "vault rolled back, no divergence");
  assert.strictEqual(learning.calibration().resolved, 0);
});

test("learning: import CAS conflict refuses whole, rival preserved", () => {
  reset();
  seedVault([validEntry()]);
  let injected = false;
  getHook = (k) => {
    if (!injected && k === LEARN_KEY) {
      injected = true;
      const rival = JSON.parse(backing.get(VAULT_KEY));
      rival.unshift(validEntry({ id: "e2",
        claim: "Ice melts at 0C at sea level pressure" }));
      backing.set(VAULT_KEY, JSON.stringify(rival));
    }
  };
  assert.throws(
    () => learning.importState({ schemaVersion: 1, learning: null,
      vault: [validEntry({ id: "e3",
        claim: "Steam rises from a boiling kettle spout" })] }),
    (e) => e.code === "storage-conflict");
  getHook = null;
  assert.deepStrictEqual(learning.vault().map((e) => e.id).sort(),
    ["e1", "e2"], "rival preserved, import not applied");
  /* Owner retry merges against fresh state. */
  const res = learning.importState({ schemaVersion: 1, learning: null,
    vault: [validEntry({ id: "e3",
      claim: "Steam rises from a boiling kettle spout" })] });
  assert.strictEqual(res.added, 1);
  assert.strictEqual(res.total, 3);
});

test("fallback without atomic-store: checked read-back writers still lose nothing", () => {
  delete global.ApexAtomicStore;
  try {
    /* Native fallback CAS + merge. */
    const map = new Map();
    const storage = mapStorage(map);
    const a = nativeStore.storageAdapter(storage);
    const b = nativeStore.storageAdapter(storage);
    const r0 = nativeRecord("Fallback baseline title",
      "Fallback baseline claim with substance");
    a.save([r0]);
    const aView = a.load();
    const bView = b.load();
    a.save(aView.concat([nativeRecord("Fallback A title",
      "Fallback A claim with enough substance",
      "2026-12-28T08:00:00Z")]));
    const stored = b.save(bView.concat([nativeRecord("Fallback B title",
      "Fallback B claim with enough substance",
      "2026-12-28T09:00:00Z")]));
    assert.strictEqual(stored.length, 3);
    /* Native fallback quarantine still numbered + byte-exact. */
    map.set(NATIVE_KEY, "{fallback corrupt");
    assert.throws(() => nativeStore.storageAdapter(storage).load(),
      (e) => e.quarantineKey === NATIVE_KEY + ".corrupt");
    assert.strictEqual(map.get(NATIVE_KEY + ".corrupt"),
      "{fallback corrupt");

    /* Learning fallback: rival filing during marking merges. */
    reset();
    seedVault([validEntry()]);
    let injected = false;
    getHook = (k) => {
      if (!injected && k === LEARN_KEY) {
        injected = true;
        const rival = JSON.parse(backing.get(VAULT_KEY));
        rival.unshift(validEntry({ id: "e2",
          claim: "Ice melts at 0C at sea level pressure" }));
        backing.set(VAULT_KEY, JSON.stringify(rival));
      }
    };
    assert.ok(learning.recordOutcome("e1", true));
    getHook = null;
    assert.deepStrictEqual(learning.vault().map((e) => e.id).sort(),
      ["e1", "e2"]);
  } finally {
    global.ApexAtomicStore = atomic;
  }
});

/* ---------- §6A9 import conflicts ---------- */

test("learning: import conflict count surfaced; owner resolution history-appended both ways", () => {
  reset();
  seedVault([validEntry({ outcome: null })]);
  const divergent = validEntry({ outcome: true,
    resolvedAt: "2026-12-21T00:00:00.000Z" });
  const res = learning.importState({ schemaVersion: 1, learning: null,
    vault: [divergent] });
  assert.strictEqual(res.conflictCount, 1);
  assert.strictEqual(res.conflicts.length, 1);
  const listed = learning.importConflicts();
  assert.strictEqual(listed.length, 1);
  assert.strictEqual(listed[0].resolved, null);
  assert.strictEqual(listed[0].incomingPreserved, true);
  const fp = listed[0].fingerprint;

  const kept = learning.resolveImportConflict("e1", fp, "keep-existing");
  assert.strictEqual(kept.ok, true);
  let entry = learning.vault()[0];
  assert.strictEqual(entry.outcome, null, "existing kept");
  assert.ok(entry.history.some(
    (h) => h.type === "import-conflict-resolution" &&
           h.decision === "keep-existing"));
  assert.strictEqual(learning.importConflicts()[0].resolved,
    "keep-existing");
  assert.throws(
    () => learning.resolveImportConflict("e1", fp, "adopt-incoming"),
    /already resolved/);

  /* Fresh conflict, adopt incoming: record replaced, full prior
     history + resolution retained, calibration recomputed. */
  reset();
  seedVault([validEntry({ outcome: null })]);
  learning.importState({ schemaVersion: 1, learning: null,
    vault: [divergent] });
  const fp2 = learning.importConflicts()[0].fingerprint;
  learning.resolveImportConflict("e1", fp2, "adopt-incoming");
  entry = learning.vault()[0];
  assert.strictEqual(entry.outcome, true, "incoming adopted");
  assert.ok(entry.history.some((h) => h.type === "import-conflict"));
  assert.ok(entry.history.some(
    (h) => h.type === "import-conflict-resolution" &&
           h.decision === "adopt-incoming"));
  assert.strictEqual(learning.calibration().resolved, 1);
});

/* ---------- §6A6 backup inventory closure ---------- */

test("atomic: native .corrupt + learning .quarantine.* discovered, allowlisted, backup round-trip byte-exact", () => {
  const map = new Map();
  const storage = mapStorage(map);
  const learnQ = VAULT_KEY + ".quarantine.20261228120000";
  const learnQ2 = LEARN_KEY + ".quarantine.20261228120100.2";
  map.set(VAULT_KEY, JSON.stringify([validEntry()]));
  map.set(learnQ, "{corrupt vault bytes");
  map.set(learnQ2, "garbage{");
  map.set(NATIVE_KEY, "[]");
  map.set(NATIVE_KEY + ".corrupt", "{native corrupt");
  map.set(NATIVE_KEY + ".corrupt.2", "{native corrupt two");

  assert.strictEqual(atomic.isQuarantineKey(learnQ), true);
  assert.strictEqual(atomic.isLearningQuarantineKey(learnQ2), true);
  assert.strictEqual(atomic.isNativeStoreQuarantineKey(
    NATIVE_KEY + ".corrupt.2"), true);
  assert.strictEqual(atomic.isKnownStoreName(learnQ), true);
  assert.strictEqual(atomic.isKnownStoreName(NATIVE_KEY + ".corrupt.3"),
    true);
  assert.strictEqual(atomic.isKnownStoreName(NATIVE_KEY + ".corrupt.101"),
    false);
  assert.ok(atomic.KNOWN_STORES.includes(NATIVE_KEY + ".corrupt"));

  const collected = atomic.collectStores(storage);
  for (const k of [learnQ, learnQ2, NATIVE_KEY + ".corrupt",
                   NATIVE_KEY + ".corrupt.2"]) {
    assert.ok(collected.present.includes(k), k + " collected");
    assert.strictEqual(collected.stores[k].__corruptRaw, map.get(k),
      k + " byte-exact");
    assert.strictEqual(collected.raw[k], map.get(k));
  }
  assert.ok(collected.discoveredQuarantineKeys.includes(learnQ));
  assert.ok(collected.discoveredQuarantineKeys.includes(
    NATIVE_KEY + ".corrupt.2"));

  const allow = atomic.backupAllowlist(storage);
  for (const k of [learnQ, learnQ2, NATIVE_KEY + ".corrupt",
                   NATIVE_KEY + ".corrupt.2", NATIVE_KEY + ".corrupt.100"])
    assert.ok(allow.includes(k), k + " allowlisted");

  /* Full stewardship backup -> restore into fresh storage. */
  const file = stewardship.exportBackupFile(collected.stores,
    { now: "2026-12-28T12:00:00Z" });
  const fresh = new Map();
  const freshStorage = mapStorage(fresh);
  const restored = stewardship.restoreBackupToStorage(
    freshStorage, file.content,
    { ownerApproved: true, allowedStoreNames: allow,
      now: "2026-12-28T12:05:00Z" });
  assert.ok(restored);
  for (const k of [learnQ, learnQ2, NATIVE_KEY + ".corrupt",
                   NATIVE_KEY + ".corrupt.2"])
    assert.strictEqual(fresh.get(k), map.get(k),
      k + " restored byte-exactly");
});

/* ---------- wiring: console / intelligence / index ---------- */

test("wiring: atomic-store loads before learning/console on home page; CSP unchanged shape", () => {
  const html = fs.readFileSync(
    path.join(__dirname, "../site/index.html"), "utf8");
  const atomicAt = html.indexOf("assets/atomic-store.js");
  const learningAt = html.indexOf("assets/learning.js");
  const consoleAt = html.indexOf("assets/console.js");
  assert.ok(atomicAt > 0 && atomicAt < learningAt &&
            learningAt < consoleAt, "script order");
  assert.match(html, /script-src 'self'/);
});

test("wiring: console non-array overwrite gone; persist returns checked in console + intelligence", () => {
  const consoleSrc = fs.readFileSync(
    path.join(__dirname, "../site/assets/console.js"), "utf8");
  assert.ok(!consoleSrc.includes("if (!Array.isArray(vault)) vault = [];"));
  assert.match(consoleSrc, /fileEntry/);
  assert.match(consoleSrc, /NOT filed/);
  assert.match(consoleSrc, /aciPersisted/);
  const intelSrc = fs.readFileSync(
    path.join(__dirname, "../site/assets/intelligence.js"), "utf8");
  assert.match(intelSrc, /var recorded = window\.OddityLearning\.recordOutcome/);
  assert.match(intelSrc, /captured\.persisted === false/);
  assert.match(intelSrc, /Export refused/);
  assert.match(intelSrc, /resolveImportConflict/);
});
