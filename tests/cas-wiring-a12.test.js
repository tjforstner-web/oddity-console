"use strict";
/* Milestone A12: CAS wiring for the unknowns register and stewardship
   restore writes, with A10 own-landed/quarantine discipline.
   Two-writer tests on the real stores: a rival tab's write is
   injected between one writer's snapshot/load and its write (or
   after its setItem, before the CAS read-back); the rival's data
   must survive (merge / explicit refusal / partial report) — never
   a silent clobber, never a false NOT saved / NOT restored. */
const test = require("node:test"), assert = require("node:assert");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ur = require("../site/assets/unknowns-register.js");
const atomic = require("../site/assets/atomic-store.js");
const stewardship = require("../site/assets/stewardship.js");
const root = path.join(__dirname, "..");
const KEY = ur.KEY;
const NATIVE_KEY = "apexvoidx.native-store.v1";
const NOW = "2026-12-27T04:00:00Z", LATER = "2026-12-27T05:00:00Z";

function sharedStorage(map) {
  const st = {
    map, afterGet: null, afterSet: null,
    getItem(k) {
      const v = map.has(k) ? map.get(k) : null;
      if (st.afterGet) st.afterGet(k, v);
      return v;
    },
    setItem(k, v) {
      map.set(k, String(v));
      if (st.afterSet) st.afterSet(k, String(v));
    },
    removeItem(k) { map.delete(k); }
  };
  return st;
}
function plainStorage(map) {
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}
function rivalAfterNextRead(st, key, rivalWrite) {
  st.afterGet = (k) => {
    if (k !== key) return;
    st.afterGet = null;
    rivalWrite();
  };
}
function rivalAfterNextSet(st, key, rivalWrite) {
  st.afterSet = (k, v) => {
    if (k !== key) return;
    st.afterSet = null;
    rivalWrite(v);
  };
}
function entry(unknown, existing, now) {
  return ur.openUnknown({ unknown, claimId: "claim-1", claim: "Value rose",
    resolutionTest: "Supply the missing evidence with provenance",
    owner: "Tyson" }, existing || [], { now: now || NOW });
}
function storedRegister(map) {
  const raw = map.get(KEY);
  return raw ? JSON.parse(raw) : [];
}
function seedRegister(map, entries) {
  map.set(KEY, JSON.stringify(entries));
  return entries;
}

/* ---- Unknowns register ------------------------------------------ */

test("unknowns save uses compareAndSwap (wiring, not unconditional setItem)", () => {
  const map = new Map();
  let casCalls = 0;
  const orig = atomic.compareAndSwap;
  atomic.compareAndSwap = function (...args) { casCalls++; return orig(...args); };
  try {
    const adapter = ur.storageAdapter(plainStorage(map));
    adapter.load();
    adapter.save([entry("No counter-evidence search recorded")]);
  } finally { atomic.compareAndSwap = orig; }
  assert.strictEqual(casCalls, 1);
  assert.strictEqual(storedRegister(map).length, 1);
});

test("unknowns two writers add different unknowns: rival preserved, merged", () => {
  const seed = seedRegister(new Map(), [entry("Seed unknown about provenance")]);
  const map = new Map([[KEY, JSON.stringify(seed)]]);
  const tabA = sharedStorage(map);
  const adapter = ur.storageAdapter(tabA);
  const baseline = adapter.load();
  const ours = baseline.concat([entry("Our unknown about independence", baseline, LATER)]);
  rivalAfterNextRead(tabA, KEY, () => {
    const rival = ur.storageAdapter(plainStorage(map));
    const rivalBase = rival.load();
    rival.save(rivalBase.concat(
      [entry("Rival unknown about staleness", rivalBase, LATER)]));
  });
  const conflicts = [];
  const saved = adapter.save(ours, { onConflict: (i) => conflicts.push(i) });
  assert.strictEqual(conflicts.length, 1, "CAS conflict surfaced");
  assert.strictEqual(conflicts[0].willRetry, true);
  const stored = storedRegister(map);
  assert.strictEqual(stored.length, 3, "no unknown clobbered");
  assert.deepStrictEqual(saved.map((e) => e.id), stored.map((e) => e.id),
    "save returns the register actually stored");
  assert.ok(stored.some((e) => /Rival unknown/.test(e.unknown)));
  assert.ok(stored.some((e) => /Our unknown/.test(e.unknown)));
});

test("unknowns rival resolves one, we add another: both survive", () => {
  const e1 = entry("First unknown about provenance");
  const map = new Map([[KEY, JSON.stringify([e1])]]);
  const adapter = ur.storageAdapter(plainStorage(map));
  const baseline = adapter.load();
  const rival = ur.storageAdapter(plainStorage(map));
  rival.save(ur.transition(rival.load(), e1.id, "resolved",
    { now: LATER, evidence: "Rival captured the provenance passages" }));
  const saved = adapter.save(
    baseline.concat([entry("Our unknown about independence", baseline, LATER)]));
  assert.strictEqual(saved.length, 2);
  assert.strictEqual(saved.find((e) => e.id === e1.id).status, "resolved",
    "rival resolution preserved, not resurrected to open");
  assert.strictEqual(storedRegister(map).length, 2);
});

test("unknowns same unknown resolved by both tabs: explicit refusal, rival stands", () => {
  const e1 = entry("Contested unknown about provenance");
  const map = new Map([[KEY, JSON.stringify([e1])]]);
  const adapter = ur.storageAdapter(plainStorage(map));
  const baseline = adapter.load();
  const rival = ur.storageAdapter(plainStorage(map));
  rival.save(ur.transition(rival.load(), e1.id, "resolved",
    { now: LATER, evidence: "Rival evidence with exact passages" }));
  assert.throws(
    () => adapter.save(ur.transition(baseline, e1.id, "resolved",
      { now: LATER, evidence: "Our different evidence passages" })),
    (e) => e.code === "UNKNOWNS_CONFLICT" && e.conflict === true &&
      /another tab changed the same unknown/.test(e.message) &&
      /NOT saved/.test(e.message) && /not overwritten/.test(e.message));
  const stored = storedRegister(map);
  assert.strictEqual(stored.length, 1);
  assert.strictEqual(stored[0].resolutionEvidence,
    "Rival evidence with exact passages", "rival resolution never overwritten");
});

test("unknowns rival merges after setItem: own entry recognised, not duplicated", () => {
  const e1 = entry("Seed unknown about provenance");
  const map = new Map([[KEY, JSON.stringify([e1])]]);
  const tabA = sharedStorage(map);
  const adapter = ur.storageAdapter(tabA);
  const baseline = adapter.load();
  const ours = baseline.concat([entry("Our unknown about independence", baseline, LATER)]);
  rivalAfterNextSet(tabA, KEY, () => {
    const rival = ur.storageAdapter(plainStorage(map));
    const rivalBase = rival.load(); // includes our landed entry
    rival.save(rivalBase.concat(
      [entry("Rival unknown about staleness", rivalBase, LATER)]));
  });
  const saved = adapter.save(ours);
  const stored = storedRegister(map);
  assert.strictEqual(stored.length, 3, "our entry exactly once, rival preserved");
  assert.strictEqual(new Set(stored.map((e) => e.id)).size, 3);
  assert.strictEqual(saved.length, 3);
});

test("unknowns own-landed on final attempt: verified, not false NOT saved", () => {
  const e1 = entry("Seed unknown about provenance");
  const map = new Map([[KEY, JSON.stringify([e1])]]);
  const tabA = sharedStorage(map);
  const adapter = ur.storageAdapter(tabA);
  const baseline = adapter.load();
  const ours = baseline.concat([entry("Our unknown about independence", baseline, LATER)]);
  rivalAfterNextSet(tabA, KEY, () => {
    const rival = ur.storageAdapter(plainStorage(map));
    const rivalBase = rival.load();
    rival.save(rivalBase.concat(
      [entry("Rival unknown about staleness", rivalBase, LATER)]));
  });
  const saved = adapter.save(ours, { maxConflictRetries: 0 });
  assert.strictEqual(saved.length, 3);
  assert.strictEqual(storedRegister(map).length, 3);
});

test("unknowns conflict exhaustion: explicit NOT saved, rival entries intact", () => {
  const e1 = entry("Seed unknown about provenance");
  const map = new Map([[KEY, JSON.stringify([e1])]]);
  const tabA = sharedStorage(map);
  const adapter = ur.storageAdapter(tabA);
  const baseline = adapter.load();
  const ours = baseline.concat([entry("Our unknown about independence", baseline, LATER)]);
  const rivalEntries = [1, 2, 3, 4].map((i) =>
    entry("Rival unknown number " + i + " about staleness", [e1], LATER));
  let reads = 0, injected = 0;
  tabA.afterGet = (k) => {
    if (k !== KEY) return;
    reads++;
    if (reads % 3 === 2 && injected < 4) {
      const current = storedRegister(map);
      current.push(rivalEntries[injected++]);
      map.set(KEY, JSON.stringify(current));
    }
  };
  assert.throws(() => adapter.save(ours),
    (e) => e.code === "UNKNOWNS_CONFLICT" && e.attempts === 4 &&
      /kept writing first/.test(e.message) && /NOT saved/.test(e.message));
  tabA.afterGet = null;
  const stored = storedRegister(map);
  assert.strictEqual(stored.length, 5, "seed + 4 rival, ours absent");
  assert.ok(!stored.some((e) => /Our unknown/.test(e.unknown)));
});

test("unknowns quarantine slots never overwrite: occupied, rival claim, rival after setItem", () => {
  // Occupied first slot: suffix, prior quarantine preserved.
  const map1 = new Map([[KEY, "{corrupt-mine"], [KEY + ".corrupt", "{corrupt-old"]]);
  assert.throws(() => ur.storageAdapter(plainStorage(map1)).load(),
    (e) => e.code === "UNKNOWNS_CORRUPT" &&
      e.quarantineKey === KEY + ".corrupt.2");
  assert.strictEqual(map1.get(KEY + ".corrupt"), "{corrupt-old");
  assert.strictEqual(map1.get(KEY + ".corrupt.2"), "{corrupt-mine");
  assert.strictEqual(map1.get(KEY), "{corrupt-mine", "main key untouched");

  // Rival claims the slot between our read and our CAS claim.
  const map2 = new Map([[KEY, "{corrupt-mine"]]);
  const tab2 = sharedStorage(map2);
  rivalAfterNextRead(tab2, KEY + ".corrupt", () => {
    map2.set(KEY + ".corrupt", "{corrupt-rival");
  });
  assert.throws(() => ur.storageAdapter(tab2).load(),
    (e) => e.code === "UNKNOWNS_CORRUPT" &&
      e.quarantineKey === KEY + ".corrupt.2");
  assert.strictEqual(map2.get(KEY + ".corrupt"), "{corrupt-rival");
  assert.strictEqual(map2.get(KEY + ".corrupt.2"), "{corrupt-mine");

  // Rival overwrites the slot after our setItem, before CAS read-back.
  const map3 = new Map([[KEY, "{corrupt-mine"]]);
  const tab3 = sharedStorage(map3);
  rivalAfterNextSet(tab3, KEY + ".corrupt", () => {
    map3.set(KEY + ".corrupt", "{corrupt-rival");
  });
  assert.throws(() => ur.storageAdapter(tab3).load(),
    (e) => e.code === "UNKNOWNS_CORRUPT" &&
      e.quarantineKey === KEY + ".corrupt.2");
  assert.strictEqual(map3.get(KEY + ".corrupt"), "{corrupt-rival",
    "rival quarantine bytes preserved");
  assert.strictEqual(map3.get(KEY + ".corrupt.2"), "{corrupt-mine");
});

test("unknowns invalid/duplicate stored entries quarantined and refused, main untouched", () => {
  const invalid = JSON.stringify([{ id: "x" }]);
  const map = new Map([[KEY, invalid]]);
  assert.throws(() => ur.storageAdapter(plainStorage(map)).load(),
    (e) => e.code === "UNKNOWNS_CORRUPT" && e.quarantineKey === KEY + ".corrupt" &&
      /refusing silent overwrite/.test(e.message));
  assert.strictEqual(map.get(KEY), invalid);
  assert.strictEqual(map.get(KEY + ".corrupt"), invalid);

  const e1 = entry("Duplicated unknown about provenance");
  const dup = JSON.stringify([e1, e1]);
  const map2 = new Map([[KEY, dup]]);
  assert.throws(() => ur.storageAdapter(plainStorage(map2)).load(),
    (e) => e.code === "UNKNOWNS_CORRUPT" && /duplicate id/.test(e.message));
  assert.strictEqual(map2.get(KEY), dup);
});

test("unknowns merge holds without atomic-store (fallback CAS check + own-landed)", () => {
  const orig = atomic.compareAndSwap;
  atomic.compareAndSwap = undefined;
  try {
    const e1 = entry("Seed unknown about provenance");
    const map = new Map([[KEY, JSON.stringify([e1])]]);
    const tabA = sharedStorage(map);
    const adapter = ur.storageAdapter(tabA);
    const baseline = adapter.load();
    const ours = baseline.concat(
      [entry("Our unknown about independence", baseline, LATER)]);
    rivalAfterNextRead(tabA, KEY, () => {
      const rival = ur.storageAdapter(plainStorage(map));
      const rivalBase = rival.load();
      rival.save(rivalBase.concat(
        [entry("Rival unknown about staleness", rivalBase, LATER)]));
    });
    assert.strictEqual(adapter.save(ours).length, 3);
    assert.strictEqual(storedRegister(map).length, 3);

    const map2 = new Map([[KEY, JSON.stringify([e1])]]);
    const tabB = sharedStorage(map2);
    const adapterB = ur.storageAdapter(tabB);
    const baseB = adapterB.load();
    const oursB = baseB.concat(
      [entry("Our unknown about independence", baseB, LATER)]);
    rivalAfterNextSet(tabB, KEY, () => {
      const rival = ur.storageAdapter(plainStorage(map2));
      const rivalBase = rival.load();
      rival.save(rivalBase.concat(
        [entry("Rival unknown about staleness", rivalBase, LATER)]));
    });
    assert.strictEqual(adapterB.save(oursB).length, 3,
      "own landed entry recognised on the fallback path, no duplicate");
    assert.strictEqual(storedRegister(map2).length, 3);
  } finally { atomic.compareAndSwap = orig; }
});

test("unknowns deletion refused; save without load append-merges, never deletes", () => {
  const e1 = entry("Seed unknown about provenance");
  const map = new Map([[KEY, JSON.stringify([e1])]]);
  const blind = ur.storageAdapter(plainStorage(map));
  const saved = blind.save([entry("Blind unknown about independence", [e1], LATER)]);
  assert.strictEqual(saved.length, 2, "stored entry preserved under blind save");
  const adapter = ur.storageAdapter(plainStorage(map));
  adapter.load();
  assert.throws(() => adapter.save([]),
    (e) => e.code === "UNKNOWNS_DELETE_REFUSED" &&
      /deleting an unknown is not supported/.test(e.message));
  assert.strictEqual(storedRegister(map).length, 2, "nothing deleted");
});

test("unknowns same assessment opened by both tabs deduplicates, not doubles/conflicts", () => {
  const assessment = { claim: "Revenue rose 5% in 2026",
    missingEvidence: ["counter-evidence search", "second independent root"],
    abstainReasons: [] };
  const map = new Map();
  const adapter = ur.storageAdapter(plainStorage(map));
  const ours = ur.fromAssessment(assessment, adapter.load(),
    { now: NOW, owner: "Tyson" });
  const rival = ur.storageAdapter(plainStorage(map));
  rival.save(ur.fromAssessment(assessment, rival.load(),
    { now: LATER, owner: "Tyson" }).register);
  const saved = adapter.save(ours.register);
  assert.strictEqual(saved.length, 2, "one copy of each unknown");
  assert.strictEqual(storedRegister(map).length, 2);

  // Same claim+unknown under a different id also deduplicates.
  const map2 = new Map();
  const adapter2 = ur.storageAdapter(plainStorage(map2));
  const ours2 = ur.fromAssessment(assessment, adapter2.load(),
    { now: NOW, owner: "Tyson" });
  const rivalEntry = Object.assign({}, ours2.added[0],
    { id: "rival-custom-id", openedAt: LATER });
  map2.set(KEY, JSON.stringify([rivalEntry]));
  const saved2 = adapter2.save([ours2.added[0]]);
  assert.strictEqual(saved2.length, 1);
  assert.strictEqual(saved2[0].id, "rival-custom-id");
});

test("A12 inventory: unknowns quarantine in KNOWN/allowlist/collect, raw preserved", () => {
  assert.ok(atomic.KNOWN_STORES.includes(KEY));
  assert.ok(atomic.KNOWN_STORES.includes(KEY + ".corrupt"));
  assert.strictEqual(atomic.UNKNOWNS_KEY, KEY);
  assert.strictEqual(ur.CORRUPT_KEY, KEY + ".corrupt");
  const allowed = atomic.backupAllowlist();
  for (const k of [KEY + ".corrupt", KEY + ".corrupt.2", KEY + ".corrupt.100"])
    assert.ok(allowed.includes(k), k);
  for (const k of [KEY + ".corrupt.1", KEY + ".corrupt.101"])
    assert.ok(!allowed.includes(k), k + " never created, stays refused");
  assert.strictEqual(atomic.isUnknownsQuarantineKey(KEY + ".corrupt.2"), true);
  assert.strictEqual(stewardship.isUnknownsQuarantineKey(KEY + ".corrupt.2"), true);
  assert.strictEqual(atomic.isKnownStoreName(KEY + ".corrupt.3"), true);

  const parseable = '{  "tampered" : true }';
  const map = new Map([[KEY + ".corrupt.3", parseable]]);
  const collected = atomic.collectStores(plainStorage(map));
  assert.deepStrictEqual(collected.discoveredQuarantineKeys, [KEY + ".corrupt.3"]);
  assert.deepStrictEqual(collected.stores[KEY + ".corrupt.3"],
    { __corruptRaw: parseable }, "quarantine bytes preserved byte-for-byte");
  assert.strictEqual(collected.raw[KEY + ".corrupt.3"], parseable);
  assert.strictEqual(collected.raw[KEY], null, "absent raw is null, not unknown");
  assert.strictEqual(collected.coverage,
    "1/" + (atomic.KNOWN_STORES.length + 1));

  const file = stewardship.exportBackupFile(
    { [KEY + ".corrupt.3"]: { __corruptRaw: parseable } }, { now: NOW });
  const preview = stewardship.inspectBackupFile(file.content,
    { allowedStoreNames: allowed, now: NOW });
  assert.ok(preview.warnings.some((w) =>
    w.includes(KEY + ".corrupt.3") && /unknowns register quarantine/.test(w)),
    JSON.stringify(preview.warnings));
});

/* ---- Stewardship restore CAS ------------------------------------ */

function backupFile(stores) {
  return stewardship.exportBackupFile(stores, { now: NOW });
}
function restoreOpts() {
  return { ownerApproved: true, allowedStoreNames: atomic.backupAllowlist(),
    now: LATER };
}
const BACKUP_STORES = () => ({
  [KEY]: [entry("Backup unknown about provenance")],
  [NATIVE_KEY]: [{ note: "backup native record" }]
});
const LIVE_STORES = () => ({
  [KEY]: [entry("Live unknown about staleness")],
  [NATIVE_KEY]: [{ note: "live native record" }]
});
function liveMap() {
  const live = LIVE_STORES();
  return new Map(Object.entries(live).map(([k, v]) => [k, JSON.stringify(v)]));
}

test("stewardship restore executes via compareAndSwapAll; rollback round-trips", () => {
  const map = liveMap();
  const file = backupFile(BACKUP_STORES());
  let casAllCalls = 0;
  const orig = atomic.compareAndSwapAll;
  atomic.compareAndSwapAll = function (...args) {
    casAllCalls++; return orig(...args);
  };
  let result;
  try {
    result = stewardship.restoreBackupToStorage(
      plainStorage(map), file.content, restoreOpts());
  } finally { atomic.compareAndSwapAll = orig; }
  assert.strictEqual(casAllCalls, 1);
  assert.strictEqual(result.status, "restored");
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual(JSON.parse(map.get(NATIVE_KEY)),
    [{ note: "backup native record" }]);
  assert.ok(result.rollbackFile, "rollback captured");
  const back = stewardship.restoreBackupToStorage(
    plainStorage(map), result.rollbackFile.content, restoreOpts());
  assert.strictEqual(back.status, "restored");
  assert.deepStrictEqual(JSON.parse(map.get(NATIVE_KEY)),
    [{ note: "live native record" }], "rollback restores pre-restore state");
});

test("stewardship restore rival write after snapshot: conflict-refused, nothing overwritten", () => {
  const map = liveMap();
  const liveNative = map.get(NATIVE_KEY);
  const file = backupFile(BACKUP_STORES());
  const tabA = sharedStorage(map);
  const rivalUnknowns = JSON.stringify(
    [entry("Rival unknown written mid-restore", [], LATER)]);
  rivalAfterNextRead(tabA, KEY, () => { map.set(KEY, rivalUnknowns); });
  const result = stewardship.restoreBackupToStorage(
    tabA, file.content, restoreOpts());
  assert.strictEqual(result.status, "conflict-refused");
  assert.strictEqual(result.ok, false);
  assert.ok(result.conflictKeys.includes(KEY));
  assert.deepStrictEqual(result.landedKeys, []);
  assert.strictEqual(map.get(KEY), rivalUnknowns, "rival data preserved");
  assert.strictEqual(map.get(NATIVE_KEY), liveNative,
    "no other store overwritten either (whole restore refused)");
  assert.ok(result.rollbackFile, "rollback still captured");
  assert.match(result.note, /NOT applied/);
});

test("stewardship restore rival creates absent store: conflict-refused, rival preserved", () => {
  const map = new Map([[NATIVE_KEY, JSON.stringify([{ note: "live" }])]]);
  const file = backupFile(BACKUP_STORES());
  const tabA = sharedStorage(map);
  const rivalUnknowns = JSON.stringify(
    [entry("Rival unknown created mid-restore", [], LATER)]);
  rivalAfterNextRead(tabA, KEY, () => { map.set(KEY, rivalUnknowns); });
  const result = stewardship.restoreBackupToStorage(
    tabA, file.content, restoreOpts());
  assert.strictEqual(result.status, "conflict-refused");
  assert.strictEqual(map.get(KEY), rivalUnknowns);
  assert.strictEqual(map.get(NATIVE_KEY), JSON.stringify([{ note: "live" }]));
});

test("stewardship restore own-landed: backup bytes already in place, not false refusal", () => {
  const map = liveMap();
  const backup = BACKUP_STORES();
  const file = backupFile(backup);
  const tabA = sharedStorage(map);
  rivalAfterNextRead(tabA, KEY, () => {
    // Another tab restored the same backup first.
    map.set(KEY, JSON.stringify(backup[KEY]));
    map.set(NATIVE_KEY, JSON.stringify(backup[NATIVE_KEY]));
  });
  const result = stewardship.restoreBackupToStorage(
    tabA, file.content, restoreOpts());
  assert.strictEqual(result.status, "own-landed");
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual(JSON.parse(map.get(NATIVE_KEY)),
    [{ note: "backup native record" }]);
});

test("stewardship restore rival overwrites early key mid-batch: partial, rival preserved", () => {
  const map = liveMap();
  const file = backupFile(BACKUP_STORES());
  const tabA = sharedStorage(map);
  const rivalUnknowns = JSON.stringify(
    [entry("Rival unknown landing mid-batch", [], LATER)]);
  // Writes are sorted: unknowns first, native last. Rival lands on
  // the already-verified unknowns key while native is written.
  rivalAfterNextSet(tabA, NATIVE_KEY, () => { map.set(KEY, rivalUnknowns); });
  const result = stewardship.restoreBackupToStorage(
    tabA, file.content, restoreOpts());
  assert.strictEqual(result.status, "partial");
  assert.strictEqual(result.ok, false);
  assert.deepStrictEqual(result.landedKeys, [NATIVE_KEY]);
  assert.deepStrictEqual(result.rivalKeys, [KEY]);
  assert.strictEqual(map.get(KEY), rivalUnknowns, "rival bytes preserved");
  assert.deepStrictEqual(JSON.parse(map.get(NATIVE_KEY)),
    [{ note: "backup native record" }], "landed store holds backup data");
  assert.ok(result.rollbackFile);
});

test("stewardship restore rival after first setItem: batch rolls back, conflict-refused", () => {
  const map = liveMap();
  const liveNative = map.get(NATIVE_KEY);
  const file = backupFile(BACKUP_STORES());
  const tabA = sharedStorage(map);
  const rivalUnknowns = JSON.stringify(
    [entry("Rival unknown landing after setItem", [], LATER)]);
  rivalAfterNextSet(tabA, KEY, () => { map.set(KEY, rivalUnknowns); });
  const result = stewardship.restoreBackupToStorage(
    tabA, file.content, restoreOpts());
  assert.strictEqual(result.status, "conflict-refused");
  assert.deepStrictEqual(result.landedKeys, []);
  assert.strictEqual(map.get(KEY), rivalUnknowns, "rival preserved");
  assert.strictEqual(map.get(NATIVE_KEY), liveNative,
    "unwritten/rolled-back store unchanged");
});

test("stewardship restore refuses pre-write: unreadable live store, CAS unavailable, unapproved", () => {
  const map = liveMap();
  const file = backupFile(BACKUP_STORES());
  const unreadable = {
    getItem(k) {
      if (k === KEY) throw new Error("storage read exploded");
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); }
  };
  assert.throws(
    () => stewardship.restoreBackupToStorage(unreadable, file.content, restoreOpts()),
    /refused before overwrite: live store\(s\).*could not be read/);
  assert.deepStrictEqual(JSON.parse(map.get(NATIVE_KEY)),
    [{ note: "live native record" }], "nothing overwritten");

  const orig = atomic.compareAndSwapAll;
  atomic.compareAndSwapAll = undefined;
  try {
    assert.throws(
      () => stewardship.restoreBackupToStorage(
        plainStorage(map), file.content, restoreOpts()),
      /compareAndSwapAll unavailable.*refusing an unconditional overwrite/);
  } finally { atomic.compareAndSwapAll = orig; }

  assert.throws(
    () => stewardship.restoreBackupToStorage(plainStorage(map), file.content,
      { allowedStoreNames: atomic.backupAllowlist() }),
    /explicit owner confirmation/);
  assert.deepStrictEqual(JSON.parse(map.get(NATIVE_KEY)),
    [{ note: "live native record" }]);
});

/* ---- UI wiring (real scripts in a vm) ---------------------------- */

test("stewardship UI two writers: conflict refused, preview kept, re-confirm restores", async () => {
  const map = liveMap();
  const storage = sharedStorage(map);
  const els = {};
  for (const id of ["stewardship-output", "stewardship-check",
      "stewardship-download", "stewardship-import-file",
      "stewardship-restore-confirm", "stewardship-rollback-download"]) {
    els[id] = { id, value: "", textContent: "", disabled: id.endsWith("confirm") ||
        id.endsWith("rollback-download"), files: [], listeners: {},
      addEventListener(type, fn) { this.listeners[type] = fn; },
      dispatch(type) { if (this.listeners[type]) this.listeners[type](); } };
  }
  const sandbox = { console, localStorage: storage,
    document: { readyState: "complete",
      getElementById: (id) => els[id] || null,
      createElement: () => ({ click() {}, remove() {} }),
      body: { appendChild() {} } },
    confirm: () => true };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const name of ["atomic-store.js", "stewardship.js", "stewardship-ui.js"]) {
    vm.runInContext(fs.readFileSync(
      path.join(root, "site/assets", name), "utf8"), sandbox, { filename: name });
  }
  const file = backupFile(BACKUP_STORES());
  els["stewardship-import-file"].files = [{
    size: file.content.length, text: async () => file.content }];
  els["stewardship-import-file"].dispatch("change");
  await new Promise((r) => setImmediate(r));
  assert.match(els["stewardship-output"].textContent, /preview only/);
  assert.strictEqual(els["stewardship-restore-confirm"].disabled, false);

  const rivalUnknowns = JSON.stringify(
    [entry("Rival unknown written mid-restore", [], LATER)]);
  rivalAfterNextRead(storage, KEY, () => { map.set(KEY, rivalUnknowns); });
  els["stewardship-restore-confirm"].dispatch("click");
  assert.match(els["stewardship-output"].textContent,
    /Restore NOT applied: another tab changed/);
  assert.match(els["stewardship-output"].textContent,
    /nothing was overwritten and the other tab's data was preserved/);
  assert.strictEqual(map.get(KEY), rivalUnknowns);
  assert.deepStrictEqual(JSON.parse(map.get(NATIVE_KEY)),
    [{ note: "live native record" }]);
  assert.strictEqual(els["stewardship-restore-confirm"].disabled, false,
    "preview kept for re-confirm against fresh state");
  assert.strictEqual(els["stewardship-rollback-download"].disabled, false,
    "rollback downloadable after refusal");

  els["stewardship-restore-confirm"].dispatch("click");
  assert.match(els["stewardship-output"].textContent, /Restore complete/);
  assert.deepStrictEqual(JSON.parse(map.get(NATIVE_KEY)),
    [{ note: "backup native record" }]);
  assert.strictEqual(storedRegister(map)[0].unknown,
    "Backup unknown about provenance");
});

test("unknowns resolve UI two writers: rival resolution merged, conflict noted", () => {
  const e1 = entry("First unknown about provenance");
  const e2 = entry("Second unknown about independence", [e1]);
  const map = new Map([[KEY, JSON.stringify([e1, e2])]]);
  const storage = sharedStorage(map);
  const els = {};
  for (const id of ["unknowns-resolve", "unknowns-export",
      "unknowns-output", "unknowns-evidence"]) {
    els[id] = { id, value: "", textContent: "", listeners: {},
      addEventListener(type, fn) { this.listeners[type] = fn; },
      dispatch(type) { if (this.listeners[type]) this.listeners[type](); } };
  }
  els["unknowns-evidence"].value = "Provenance passages captured exactly";
  const sandbox = { console, localStorage: storage,
    document: { getElementById: (id) => els[id] || null,
      createElement: () => ({ click() {}, remove() {} }),
      body: { appendChild() {} } } };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const name of ["atomic-store.js", "unknowns-register.js",
      "competitive-engine-ui.js"]) {
    vm.runInContext(fs.readFileSync(
      path.join(root, "site/assets", name), "utf8"), sandbox, { filename: name });
  }
  // Reads of KEY: handler load (1), save fresh load (2), CAS check
  // read (3) — rival resolves e2 after it, CAS snapshot refuses,
  // retry merges.
  let reads = 0;
  storage.afterGet = (k) => {
    if (k !== KEY) return;
    reads++;
    if (reads === 3) {
      storage.afterGet = null;
      map.set(KEY, JSON.stringify(ur.transition([e1, e2], e2.id, "resolved",
        { now: LATER, evidence: "Rival independence evidence captured" })));
    }
  };
  els["unknowns-resolve"].dispatch("click");
  const stored = storedRegister(map);
  assert.strictEqual(stored.length, 2);
  assert.ok(stored.every((e) => e.status === "resolved"),
    "both resolutions survive");
  assert.match(els["unknowns-output"].textContent, /Resolved:/);
  assert.match(els["unknowns-output"].textContent,
    /another tab wrote first; merged after it/);
});

test("A12 static wiring: CAS restore + unknowns conflict notes, no unconditional writes", () => {
  const stewardshipUi = fs.readFileSync(
    path.join(root, "site/assets/stewardship-ui.js"), "utf8");
  assert.match(stewardshipUi, /restoreBackupToStorage/);
  assert.match(stewardshipUi, /Restore NOT applied/);
  assert.match(stewardshipUi, /PARTIALLY applied/);
  assert.ok(!/atomicWrite\(window\.localStorage, result\.writes\)/
    .test(stewardshipUi));
  const ceUi = fs.readFileSync(
    path.join(root, "site/assets/competitive-engine-ui.js"), "utf8");
  assert.match(ceUi, /unknownsConflicts/);
  assert.match(ceUi, /another tab wrote first; merged after it/);
  const unknowns = fs.readFileSync(
    path.join(root, "site/assets/unknowns-register.js"), "utf8");
  assert.match(unknowns, /compareAndSwap/);
  assert.ok(!/storage\.setItem\(key, JSON\.stringify\(register/.test(unknowns),
    "no unconditional register overwrite remains");
});

test("A12 audit: __proto__ unknown id is a real entry; blind save onto corrupt refused", () => {
  const proto = Object.assign(entry("Proto unknown about provenance"),
    { id: "__proto__" });
  const map = new Map();
  const adapter = ur.storageAdapter(plainStorage(map));
  adapter.load();
  assert.strictEqual(adapter.save([proto]).length, 1);
  assert.strictEqual(storedRegister(map)[0].id, "__proto__");
  assert.throws(() => adapter.importJson(JSON.stringify(
    { register: [proto, proto] })), /duplicate id/);

  const corruptMap = new Map([[KEY, "{corrupt-live"]]);
  const blind = ur.storageAdapter(plainStorage(corruptMap));
  assert.throws(
    () => blind.save([entry("Blind unknown about independence")]),
    (e) => e.code === "UNKNOWNS_CORRUPT" &&
      e.quarantineKey === KEY + ".corrupt");
  assert.strictEqual(corruptMap.get(KEY), "{corrupt-live",
    "corrupt live bytes never overwritten by a blind save");
});

test("A12 audit: restore rival deletes a store / noop restore", () => {
  const map = liveMap();
  const file = backupFile(BACKUP_STORES());
  const tabA = sharedStorage(map);
  rivalAfterNextRead(tabA, KEY, () => { map.delete(KEY); });
  const refused = stewardship.restoreBackupToStorage(
    tabA, file.content, restoreOpts());
  assert.strictEqual(refused.status, "conflict-refused");
  assert.ok(refused.rivalKeys.includes(KEY));
  assert.ok(!map.has(KEY), "rival deletion preserved, not overwritten");
  assert.deepStrictEqual(JSON.parse(map.get(NATIVE_KEY)),
    [{ note: "live native record" }]);

  const noopMap = liveMap();
  const noopFile = backupFile(LIVE_STORES());
  const noop = stewardship.restoreBackupToStorage(
    plainStorage(noopMap), noopFile.content, restoreOpts());
  assert.strictEqual(noop.status, "restored");
  assert.strictEqual(noop.ok, true);
});
