"use strict";
/* Milestone A10: CAS (atomic-store compareAndSwap) wired into the
   governed stores — CE assessment save/import and prediction
   ledger/resolutions persistence. Two-writer tests on the real
   stores: a rival tab's write is injected between one writer's load
   and its write; the rival's data must survive (retry-merge) or the
   conflict must surface explicitly (exhaustion / same-target /
   would-erase) — never a silent clobber. */
const test = require("node:test"), assert = require("node:assert");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const store = require("../site/assets/ce-assessment-store.js");
const ce = require("../site/assets/competitive-engine.js");
const pl = require("../site/assets/prediction-ledger.js");
const atomic = require("../site/assets/atomic-store.js");
const root = path.join(__dirname, "..");
const PL_UI = fs.readFileSync(
  path.join(root, "site/assets/prediction-ledger-ui.js"), "utf8");
const CE_UI = fs.readFileSync(
  path.join(root, "site/assets/competitive-engine-ui.js"), "utf8");
const LEDGER_KEY = "apexvoidx-prediction-ledger-v1";
const RES_KEY = "apexvoidx-prediction-resolutions-v1";

/* Shared-map storage with an after-read hook: the hook runs after a
   getItem value is read but before it is returned, so a rival write
   injected there lands exactly between the victim's load and write. */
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
/* Arm a one-shot rival write after the next read of `key`. */
function rivalAfterNextRead(st, key, rivalWrite) {
  st.afterGet = (k) => {
    if (k !== key) return;
    st.afterGet = null;
    rivalWrite();
  };
}
/* Arm a one-shot rival write after the next setItem of `key` — i.e.
   after our write has landed but before the CAS read-back, so the
   CAS reports a conflict although our write is in the store (under
   the rival's merge). The retry loop must recognise its own landed
   write instead of duplicating it or falsely reporting failure.
   Rival writes go through the raw map / plainStorage so they do
   not re-trigger the hook. */
function rivalAfterNextSet(st, key, rivalWrite) {
  st.afterSet = (k, v) => {
    if (k !== key) return;
    st.afterSet = null;
    rivalWrite(v);
  };
}

/* ---- CE assessment store ---------------------------------------- */
const CLAIM = "Revenue rose 5% in 2026";
const T1 = "2026-12-27T01:00:00Z", T2 = "2026-12-27T02:00:00Z",
      T3 = "2026-12-27T03:00:00Z";
function evidence(id, passage, source, url) {
  return { id, passage, exactPassage: true, stance: "supporting",
    quality: "primary", source, url,
    retrievedAt: "2026-12-26T12:00:00Z", locator: "paragraph 1",
    passageSha256: ce.passageHash(passage) };
}
const EV1 = [evidence("ev1",
  "Company revenue rose 5% in 2026 according to the audited filing",
  "Example Filing Service", "https://example.com/filing")];
const EV2 = EV1.concat([evidence("ev2",
  "Auditors reported revenue rose 5% in fiscal 2026 in the annual report",
  "Other Filing Service", "https://other.example.net/report")]);
const assess = (ev, now) => ce.assess({ claim: CLAIM, evidence: ev }, { now });

test("CE save uses compareAndSwap (wiring, not unconditional atomicWrite)", () => {
  const map = new Map();
  let casCalls = 0;
  const orig = atomic.compareAndSwap;
  atomic.compareAndSwap = function (...args) { casCalls++; return orig(...args); };
  try {
    store.saveAssessment(plainStorage(map), assess(EV1, T1), { now: T1 });
  } finally { atomic.compareAndSwap = orig; }
  assert.strictEqual(casCalls, 1);
  assert.strictEqual(store.historyFor(plainStorage(map), CLAIM).length, 1);
});

test("CE two writers, same claim: rival entry preserved, ours re-based after it", () => {
  const map = new Map();
  const seed = store.saveAssessment(plainStorage(map), assess(EV1, T1), { now: T1 });
  const tabA = sharedStorage(map);
  let rivalEntry = null;
  rivalAfterNextRead(tabA, store.KEY, () => {
    rivalEntry = store.saveAssessment(plainStorage(map), assess(EV2, T2), { now: T2 });
  });
  const conflicts = [];
  const mine = store.saveAssessment(tabA, assess(EV1, T3),
    { now: T3, onConflict: (i) => conflicts.push(i) });
  assert.strictEqual(conflicts.length, 1, "conflict surfaced via onConflict");
  assert.strictEqual(conflicts[0].willRetry, true);
  const history = store.historyFor(plainStorage(map), CLAIM);
  assert.strictEqual(history.length, 3, "no entry clobbered");
  assert.deepStrictEqual(history.map((h) => h.hash),
    [seed.hash, rivalEntry.hash, mine.hash]);
  assert.deepStrictEqual(history.map((h) => h.seq), [1, 2, 3]);
  assert.strictEqual(mine.prevHash, rivalEntry.hash,
    "re-based onto the rival tab's chain head");
  assert.strictEqual(store.validateStoreData(store.loadStore(plainStorage(map))).ok, true);
});

test("CE two writers, different claims: both claims survive the merge", () => {
  const map = new Map();
  const tabA = sharedStorage(map);
  rivalAfterNextRead(tabA, store.KEY, () => {
    store.saveAssessment(plainStorage(map),
      { claim: "Unemployment fell to 4% in 2026", evidence: [] }, { now: T1 });
  });
  store.saveAssessment(tabA, assess(EV1, T2), { now: T2 });
  const claims = store.listClaims(plainStorage(map));
  assert.strictEqual(claims.length, 2);
  assert.deepStrictEqual(claims.map((c) => c.assessments), [1, 1]);
});

test("CE conflict with retries disabled: explicit CE_STORE_CONFLICT, rival intact, ours absent", () => {
  const map = new Map();
  store.saveAssessment(plainStorage(map), assess(EV1, T1), { now: T1 });
  const tabA = sharedStorage(map);
  let rivalEntry = null;
  rivalAfterNextRead(tabA, store.KEY, () => {
    rivalEntry = store.saveAssessment(plainStorage(map), assess(EV2, T2), { now: T2 });
  });
  assert.throws(
    () => store.saveAssessment(tabA, assess(EV1, T3),
      { now: T3, maxConflictRetries: 0 }),
    (e) => e.code === "CE_STORE_CONFLICT" && e.conflict === true &&
      /another tab saved first/.test(e.message) &&
      /not overwritten/.test(e.message) && !!e.actualHash);
  const history = store.historyFor(plainStorage(map), CLAIM);
  assert.strictEqual(history.length, 2);
  assert.strictEqual(history[1].hash, rivalEntry.hash);
});

test("CE retry that would backdate past the rival entry is refused, rival intact", () => {
  const map = new Map();
  store.saveAssessment(plainStorage(map), assess(EV1, T1), { now: T1 });
  const tabA = sharedStorage(map);
  rivalAfterNextRead(tabA, store.KEY, () => {
    store.saveAssessment(plainStorage(map), assess(EV2, T3), { now: T3 });
  });
  assert.throws(
    () => store.saveAssessment(tabA, assess(EV1, T2), { now: T2 }),
    (e) => e.code === "CE_STORE_BACKDATE" &&
      /another tab saved a later entry/.test(e.message));
  assert.strictEqual(store.historyFor(plainStorage(map), CLAIM).length, 2);
});

test("CE import two writers: rival claim merged, import not clobbered or clobbering", () => {
  const source = plainStorage(new Map());
  store.saveAssessment(source, assess(EV1, T1), { now: T1 });
  const exported = store.exportStore(source);
  const map = new Map();
  const tabA = sharedStorage(map);
  rivalAfterNextRead(tabA, store.KEY, () => {
    store.saveAssessment(plainStorage(map),
      { claim: "Unemployment fell to 4% in 2026", evidence: [] }, { now: T2 });
  });
  const summary = store.importStore(tabA, exported);
  assert.strictEqual(summary.conflictRetries, 1);
  assert.strictEqual(summary.totalClaims, 2);
  assert.strictEqual(store.listClaims(plainStorage(map)).length, 2);
  assert.strictEqual(store.historyFor(plainStorage(map), CLAIM).length, 1);
});

test("CE save without atomic-store CAS still refuses a rival write (fallback check)", () => {
  const map = new Map();
  store.saveAssessment(plainStorage(map), assess(EV1, T1), { now: T1 });
  const tabA = sharedStorage(map);
  rivalAfterNextRead(tabA, store.KEY, () => {
    store.saveAssessment(plainStorage(map), assess(EV2, T2), { now: T2 });
  });
  const orig = atomic.compareAndSwap;
  atomic.compareAndSwap = undefined;
  try {
    const mine = store.saveAssessment(tabA, assess(EV1, T3), { now: T3 });
    assert.strictEqual(mine.seq, 3);
  } finally { atomic.compareAndSwap = orig; }
  assert.strictEqual(store.historyFor(plainStorage(map), CLAIM).length, 3);
});

test("CE quarantine slot claim is CAS: rival quarantine bytes not overwritten", () => {
  const map = new Map([[store.KEY, "{corrupt-mine"]]);
  const tabA = sharedStorage(map);
  rivalAfterNextRead(tabA, store.CORRUPT_KEY, () => {
    map.set(store.CORRUPT_KEY, "{corrupt-rival");
  });
  assert.throws(() => store.loadStore(tabA),
    (e) => e.code === "CE_STORE_CORRUPT" &&
      e.quarantineKey === store.CORRUPT_KEY + ".2");
  assert.strictEqual(map.get(store.CORRUPT_KEY), "{corrupt-rival");
  assert.strictEqual(map.get(store.CORRUPT_KEY + ".2"), "{corrupt-mine");
  assert.strictEqual(map.get(store.KEY), "{corrupt-mine");
});

test("CE UI surfaces conflict retry and exhaustion honestly", () => {
  assert.match(CE_UI, /onConflict/);
  assert.match(CE_UI, /Another tab saved first; this entry was reloaded and appended/);
  assert.match(CE_UI, /CE_STORE_CONFLICT/);
  assert.match(CE_UI, /was NOT saved and the other tab's/);
});

/* ---- Prediction ledger / resolutions (real UI in a vm) ---------- */
const VOID_RULE = "void only if dataset discontinued before deadline (pre-registered)";
const TIE_RULE = "a tie is void and unscored (pre-registered)";
function draftFor(id, proposition, deadlineMs, retrievedMs) {
  const passage = "Primary source states the measured value and reporting date";
  return {
    id, proposition,
    resolutionTest: "Official dataset value exceeds 10",
    sourceOfTruth: "Official dataset first release",
    deadline: new Date(deadlineMs).toISOString(), timezone: "UTC",
    tieRule: TIE_RULE, voidRule: VOID_RULE, subject: "science",
    probability: 0.7, comparatorProbability: 0.5,
    counterSearch: "Searched for contradicting primary measurements and corrections; none found",
    independenceRoots: ["official-dataset"], notAlreadyResolved: true,
    duplicateCheck: "passed",
    evidence: [{ passage, source: "Official dataset",
      url: "https://example.test/data",
      retrievedAt: new Date(retrievedMs || (Date.now() - 3600e3)).toISOString(),
      locator: "table 1", passageSha256: ce.passageHash(passage) }] };
}

function setupUi(records, resolutions, opts) {
  opts = opts || {};
  const map = new Map();
  if (records) map.set(LEDGER_KEY, JSON.stringify(records));
  if (resolutions) map.set(RES_KEY, JSON.stringify(resolutions));
  const els = {};
  function el(id) {
    if (!els[id]) els[id] = { id, value: "", checked: false, textContent: "",
      listeners: {},
      addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
      dispatch(type) { (this.listeners[type] || []).forEach((fn) => fn()); } };
    return els[id];
  }
  ["pl-lock", "pl-output", "pl-export", "pl-import", "pl-id", "pl-proposition",
   "pl-resolution", "pl-source", "pl-deadline", "pl-timezone", "pl-tie",
   "pl-void", "pl-subject", "pl-probability", "pl-comparator", "pl-counter",
   "pl-roots", "pl-not-resolved", "pl-evidence", "pl-resolve-id",
   "pl-resolve-outcome", "pl-resolve-rule-citation", "pl-resolve-condition",
   "pl-resolve-source", "pl-resolve-early", "pl-resolve-executed",
   "pl-resolve"].forEach(el);
  let casCalls = 0;
  const atomicSpy = Object.assign({}, atomic, {
    compareAndSwap(storage, spec) { casCalls++; return atomic.compareAndSwap(storage, spec); }
  });
  const storage = sharedStorage(map);
  const sandbox = {
    console,
    document: { getElementById: (id) => els[id] || null,
      createElement: () => ({ click() {}, remove() {} }),
      body: { appendChild() {} } },
    localStorage: storage,
    window: { ApexPredictionLedger: pl, ApexCompetitiveEngine: ce,
      ApexAtomicStore: opts.withoutAtomic ? undefined : atomicSpy } };
  vm.runInNewContext(PL_UI, sandbox);
  return { els, map, storage,
    casCalls: () => casCalls,
    records() { const r = map.get(LEDGER_KEY); return r ? JSON.parse(r) : []; },
    resolutions() { const r = map.get(RES_KEY); return r ? JSON.parse(r) : {}; },
    output() { return els["pl-output"].textContent; },
    fillLock(id, proposition, deadlineMs) {
      els["pl-id"].value = id;
      els["pl-proposition"].value = proposition;
      els["pl-resolution"].value = "Official dataset value exceeds 10";
      els["pl-source"].value = "Official dataset first release";
      els["pl-deadline"].value = new Date(deadlineMs).toISOString();
      els["pl-timezone"].value = "UTC";
      els["pl-tie"].value = TIE_RULE;
      els["pl-void"].value = VOID_RULE;
      els["pl-subject"].value = "science";
      els["pl-probability"].value = "70";
      els["pl-comparator"].value = "50";
      els["pl-counter"].value =
        "Searched for contradicting primary measurements and corrections; none found";
      els["pl-roots"].value = "official-dataset";
      els["pl-not-resolved"].checked = true;
      els["pl-evidence"].value =
        "Primary source states the measured value and reporting date" +
        " || source=Official dataset || url=https://example.test/data" +
        " || retrievedAt=" + new Date(Date.now() - 3600e3).toISOString() +
        " || locator=table 1";
    },
    fillResolve(id, outcome) {
      els["pl-resolve-id"].value = id;
      els["pl-resolve-outcome"].value = outcome;
      els["pl-resolve-source"].value = "Official dataset first release";
      els["pl-resolve-executed"].checked = true;
    } };
}

test("prediction lock two writers: rival lock preserved, ours appended after it via CAS", () => {
  const deadline = Date.now() + 30 * 86400e3;
  const seed = pl.lockPrediction(
    draftFor("pred-seed", "Measured value exceeds 10 by the deadline", deadline),
    "GENESIS", { now: new Date(Date.now() - 3600e3).toISOString() });
  const ui = setupUi([seed], null);
  ui.fillLock("pred-mine", "Measured value exceeds 20 by the deadline", deadline);
  let rival = null;
  rivalAfterNextRead(ui.storage, LEDGER_KEY, () => {
    rival = pl.lockPrediction(
      draftFor("pred-rival", "Measured value exceeds 30 by the deadline", deadline),
      seed.hash, { now: new Date().toISOString() });
    ui.map.set(LEDGER_KEY, JSON.stringify([seed, rival]));
  });
  ui.els["pl-lock"].dispatch("click");
  const records = ui.records();
  assert.deepStrictEqual(records.map((r) => r.id),
    ["pred-seed", "pred-rival", "pred-mine"], "no lock clobbered");
  assert.strictEqual(records[2].prevHash, rival.hash,
    "re-locked onto the rival tab's chain head");
  assert.strictEqual(pl.verifyLedger(records).ok, true);
  assert.ok(ui.casCalls() >= 2, "compareAndSwap actually used (conflict + retry)");
  assert.match(ui.output(), /Locked prediction pred-mine/);
  assert.match(ui.output(), /another tab wrote first; reloaded and merged/);
});

test("prediction lock conflict exhaustion: explicit NOT locked, rival chain intact", () => {
  const deadline = Date.now() + 30 * 86400e3;
  const seed = pl.lockPrediction(
    draftFor("pred-seed", "Measured value exceeds 10 by the deadline", deadline),
    "GENESIS", { now: new Date(Date.now() - 3600e3).toISOString() });
  /* Pre-build a rival chain; each attempt, a rival record lands
     between our load and our CAS write (reads per attempt: load,
     CAS initial read — rival injected after it — CAS snapshot read
     sees the rival and refuses). */
  const rivalChain = [seed];
  for (let i = 1; i <= 4; i++) {
    rivalChain.push(pl.lockPrediction(
      draftFor("pred-rival-" + i,
        "Measured value exceeds " + (30 + i) + " by the deadline", deadline),
      rivalChain[i - 1].hash,
      { now: new Date(Date.now() - 1800e3 + i * 1000).toISOString() }));
  }
  const ui = setupUi([seed], null);
  ui.fillLock("pred-mine", "Measured value exceeds 20 by the deadline", deadline);
  let reads = 0, injected = 0;
  ui.storage.afterGet = (k) => {
    if (k !== LEDGER_KEY) return;
    reads++;
    if (reads % 3 === 2 && injected < 4) {
      injected++;
      ui.map.set(LEDGER_KEY, JSON.stringify(rivalChain.slice(0, injected + 1)));
    }
  };
  ui.els["pl-lock"].dispatch("click");
  ui.storage.afterGet = null;
  assert.match(ui.output(), /Not locked: another tab kept writing/);
  assert.match(ui.output(), /NOT locked/);
  assert.match(ui.output(), /no existing record or resolution was overwritten/);
  assert.deepStrictEqual(ui.records().map((r) => r.id),
    rivalChain.map((r) => r.id), "rival chain intact, ours absent");
  assert.strictEqual(pl.verifyLedger(ui.records()).ok, true);
});

test("resolutions two writers, different predictions: merged, neither clobbered", () => {
  const deadline = Date.now() - 3600e3;
  const lockMs = deadline - 48 * 3600e3;
  const a = pl.lockPrediction(
    draftFor("pred-a", "Measured value exceeds 10 by the deadline", deadline, lockMs - 3600e3),
    "GENESIS", { now: new Date(lockMs).toISOString() });
  const b = pl.lockPrediction(
    draftFor("pred-b", "Measured value exceeds 20 by the deadline", deadline, lockMs - 3600e3),
    a.hash, { now: new Date(lockMs + 1000).toISOString() });
  const ui = setupUi([a, b], null);
  ui.fillResolve("pred-a", "1");
  rivalAfterNextRead(ui.storage, RES_KEY, () => {
    ui.map.set(RES_KEY, JSON.stringify({ "pred-b": {
      outcome: 0, executedCheck: true, recordHash: b.hash,
      resolvedAt: new Date().toISOString(),
      checkSource: "Official dataset first release" } }));
  });
  ui.els["pl-resolve"].dispatch("click");
  const res = ui.resolutions();
  assert.strictEqual(res["pred-a"].outcome, 1, "our resolution saved");
  assert.strictEqual(res["pred-b"].outcome, 0, "rival resolution preserved");
  assert.match(ui.output(), /Resolution recorded for pred-a/);
  assert.match(ui.output(), /another tab wrote first; reloaded and merged/);
  assert.strictEqual(pl.scoreResolved([a, b], res).n, 2);
});

test("resolutions two writers, same prediction: explicit refusal, rival outcome stands", () => {
  const deadline = Date.now() - 3600e3;
  const lockMs = deadline - 48 * 3600e3;
  const a = pl.lockPrediction(
    draftFor("pred-a", "Measured value exceeds 10 by the deadline", deadline, lockMs - 3600e3),
    "GENESIS", { now: new Date(lockMs).toISOString() });
  const ui = setupUi([a], null);
  ui.fillResolve("pred-a", "1");
  rivalAfterNextRead(ui.storage, RES_KEY, () => {
    ui.map.set(RES_KEY, JSON.stringify({ "pred-a": {
      outcome: 0, executedCheck: true, recordHash: a.hash,
      resolvedAt: new Date().toISOString(),
      checkSource: "Official dataset first release" } }));
  });
  ui.els["pl-resolve"].dispatch("click");
  assert.strictEqual(ui.resolutions()["pred-a"].outcome, 0,
    "rival resolution never overwritten");
  assert.match(ui.output(), /Not resolved: another tab recorded a resolution for pred-a first/);
  assert.match(ui.output(), /yours was NOT saved and theirs was not overwritten/);
});

test("resolutions merge also holds without atomic-store (fallback CAS check)", () => {
  const deadline = Date.now() - 3600e3;
  const lockMs = deadline - 48 * 3600e3;
  const a = pl.lockPrediction(
    draftFor("pred-a", "Measured value exceeds 10 by the deadline", deadline, lockMs - 3600e3),
    "GENESIS", { now: new Date(lockMs).toISOString() });
  const b = pl.lockPrediction(
    draftFor("pred-b", "Measured value exceeds 20 by the deadline", deadline, lockMs - 3600e3),
    a.hash, { now: new Date(lockMs + 1000).toISOString() });
  const ui = setupUi([a, b], null, { withoutAtomic: true });
  ui.fillResolve("pred-a", "1");
  rivalAfterNextRead(ui.storage, RES_KEY, () => {
    ui.map.set(RES_KEY, JSON.stringify({ "pred-b": {
      outcome: 0, executedCheck: true, recordHash: b.hash,
      resolvedAt: new Date().toISOString(),
      checkSource: "Official dataset first release" } }));
  });
  ui.els["pl-resolve"].dispatch("click");
  assert.strictEqual(ui.resolutions()["pred-a"].outcome, 1);
  assert.strictEqual(ui.resolutions()["pred-b"].outcome, 0);
});

test("prediction import vs rival lock: import refuses rather than erase the rival record", async () => {
  const deadline = Date.now() + 30 * 86400e3;
  const seed = pl.lockPrediction(
    draftFor("pred-seed", "Measured value exceeds 10 by the deadline", deadline),
    "GENESIS", { now: new Date(Date.now() - 3600e3).toISOString() });
  const imported = pl.lockPrediction(
    draftFor("pred-imported", "Measured value exceeds 20 by the deadline", deadline),
    seed.hash, { now: new Date(Date.now() - 1800e3).toISOString() });
  const rival = pl.lockPrediction(
    draftFor("pred-rival", "Measured value exceeds 30 by the deadline", deadline),
    seed.hash, { now: new Date(Date.now() - 900e3).toISOString() });
  const ui = setupUi([seed], null);
  ui.els["pl-import"].files = [{
    text: async () => JSON.stringify({ records: [seed, imported] }) }];
  rivalAfterNextRead(ui.storage, LEDGER_KEY, () => {
    ui.map.set(LEDGER_KEY, JSON.stringify([seed, rival]));
  });
  ui.els["pl-import"].dispatch("change");
  await new Promise((r) => setImmediate(r));
  assert.match(ui.output(), /Import refused: it would erase 1 existing locked record/);
  assert.match(ui.output(), /another tab locked during the import/);
  assert.deepStrictEqual(ui.records().map((r) => r.id),
    ["pred-seed", "pred-rival"], "rival record preserved, import not applied");
});

/* ---- Auditor REJECT regressions: rival after setItem -------------
   The rival merges after our write lands but before the CAS
   read-back, so CAS reports a conflict although our write is in
   the store. Retry loops must detect their own landed write: no
   duplicate entry, no false NOT locked/resolved/imported. */

test("CE save rival merges after setItem: own entry recognised, not duplicated", () => {
  const map = new Map();
  const seed = store.saveAssessment(plainStorage(map), assess(EV1, T1), { now: T1 });
  const tabA = sharedStorage(map);
  rivalAfterNextSet(tabA, store.KEY, () => {
    /* Rival loads our landed entry and appends a different claim. */
    store.saveAssessment(plainStorage(map),
      { claim: "Unemployment fell to 4% in 2026", evidence: [] }, { now: T3 });
  });
  const mine = store.saveAssessment(tabA, assess(EV2, T2), { now: T2 });
  const history = store.historyFor(plainStorage(map), CLAIM);
  assert.strictEqual(history.length, 2, "our entry exactly once, no duplicate");
  assert.deepStrictEqual(history.map((h) => h.hash), [seed.hash, mine.hash]);
  assert.strictEqual(store.listClaims(plainStorage(map)).length, 2,
    "rival claim preserved");
  assert.strictEqual(store.validateStoreData(store.loadStore(plainStorage(map))).ok, true);
});

test("CE save rival after setItem with retries disabled: landed entry reported, not false conflict", () => {
  const map = new Map();
  store.saveAssessment(plainStorage(map), assess(EV1, T1), { now: T1 });
  const tabA = sharedStorage(map);
  rivalAfterNextSet(tabA, store.KEY, () => {
    store.saveAssessment(plainStorage(map),
      { claim: "Unemployment fell to 4% in 2026", evidence: [] }, { now: T3 });
  });
  const mine = store.saveAssessment(tabA, assess(EV2, T2),
    { now: T2, maxConflictRetries: 0 });
  const history = store.historyFor(plainStorage(map), CLAIM);
  assert.strictEqual(history.length, 2);
  assert.strictEqual(history[1].hash, mine.hash);
  assert.strictEqual(store.listClaims(plainStorage(map)).length, 2);
});

test("CE save rival after setItem without atomic-store: fallback conflict, own entry recognised", () => {
  const map = new Map();
  store.saveAssessment(plainStorage(map), assess(EV1, T1), { now: T1 });
  const tabA = sharedStorage(map);
  rivalAfterNextSet(tabA, store.KEY, () => {
    store.saveAssessment(plainStorage(map),
      { claim: "Unemployment fell to 4% in 2026", evidence: [] }, { now: T3 });
  });
  const orig = atomic.compareAndSwap;
  atomic.compareAndSwap = undefined;
  try {
    const mine = store.saveAssessment(tabA, assess(EV2, T2), { now: T2 });
    assert.strictEqual(mine.seq, 2);
  } finally { atomic.compareAndSwap = orig; }
  assert.strictEqual(store.historyFor(plainStorage(map), CLAIM).length, 2,
    "no duplicate on the fallback path");
  assert.strictEqual(store.listClaims(plainStorage(map)).length, 2);
});

test("CE import rival merges after setItem: own import recognised with original counts", () => {
  const source = plainStorage(new Map());
  store.saveAssessment(source, assess(EV1, T1), { now: T1 });
  const exported = store.exportStore(source);
  const map = new Map();
  const tabA = sharedStorage(map);
  rivalAfterNextSet(tabA, store.KEY, () => {
    store.saveAssessment(plainStorage(map),
      { claim: "Unemployment fell to 4% in 2026", evidence: [] }, { now: T2 });
  });
  const summary = store.importStore(tabA, exported);
  assert.strictEqual(summary.appendedEntries, 1,
    "landed import reported as appended, not re-planned to 0");
  assert.strictEqual(summary.newClaims, 1);
  assert.strictEqual(summary.conflictRetries, 1);
  assert.strictEqual(summary.totalClaims, 2, "rival claim preserved");
  assert.strictEqual(summary.totalEntries, 2);
  assert.strictEqual(store.historyFor(plainStorage(map), CLAIM).length, 1,
    "imported entry exactly once");
});

test("CE import rival after setItem with retries disabled: landed import reported, not false conflict", () => {
  const source = plainStorage(new Map());
  store.saveAssessment(source, assess(EV1, T1), { now: T1 });
  const exported = store.exportStore(source);
  const map = new Map();
  const tabA = sharedStorage(map);
  rivalAfterNextSet(tabA, store.KEY, () => {
    store.saveAssessment(plainStorage(map),
      { claim: "Unemployment fell to 4% in 2026", evidence: [] }, { now: T2 });
  });
  const summary = store.importStore(tabA, exported, { maxConflictRetries: 0 });
  assert.strictEqual(summary.appendedEntries, 1);
  assert.strictEqual(summary.totalClaims, 2);
  assert.strictEqual(store.historyFor(plainStorage(map), CLAIM).length, 1);
});

test("CE quarantine fallback (no atomic-store): rival slot claim after read or setItem never overwritten", () => {
  const orig = atomic.compareAndSwap;
  atomic.compareAndSwap = undefined;
  try {
    /* Rival claims the slot between our first read and our write. */
    const map1 = new Map([[store.KEY, "{corrupt-mine"]]);
    const tab1 = sharedStorage(map1);
    rivalAfterNextRead(tab1, store.CORRUPT_KEY, () => {
      map1.set(store.CORRUPT_KEY, "{corrupt-rival");
    });
    assert.throws(() => store.loadStore(tab1),
      (e) => e.code === "CE_STORE_CORRUPT" &&
        e.quarantineKey === store.CORRUPT_KEY + ".2");
    assert.strictEqual(map1.get(store.CORRUPT_KEY), "{corrupt-rival");
    assert.strictEqual(map1.get(store.CORRUPT_KEY + ".2"), "{corrupt-mine");
    /* Rival overwrites the slot after our setItem, before read-back. */
    const map2 = new Map([[store.KEY, "{corrupt-mine"]]);
    const tab2 = sharedStorage(map2);
    rivalAfterNextSet(tab2, store.CORRUPT_KEY, () => {
      map2.set(store.CORRUPT_KEY, "{corrupt-rival");
    });
    assert.throws(() => store.loadStore(tab2),
      (e) => e.code === "CE_STORE_CORRUPT" &&
        e.quarantineKey === store.CORRUPT_KEY + ".2");
    assert.strictEqual(map2.get(store.CORRUPT_KEY), "{corrupt-rival",
      "rival quarantine bytes preserved");
    assert.strictEqual(map2.get(store.CORRUPT_KEY + ".2"), "{corrupt-mine");
    assert.strictEqual(map2.get(store.KEY), "{corrupt-mine");
  } finally { atomic.compareAndSwap = orig; }
});

test("prediction lock rival merges after setItem: own lock recognised, no false NOT locked", () => {
  const deadline = Date.now() + 30 * 86400e3;
  const seed = pl.lockPrediction(
    draftFor("pred-seed", "Measured value exceeds 10 by the deadline", deadline),
    "GENESIS", { now: new Date(Date.now() - 3600e3).toISOString() });
  const ui = setupUi([seed], null);
  ui.fillLock("pred-mine", "Measured value exceeds 20 by the deadline", deadline);
  rivalAfterNextSet(ui.storage, LEDGER_KEY, (landedRaw) => {
    const landed = JSON.parse(landedRaw);
    const rival = pl.lockPrediction(
      draftFor("pred-rival", "Measured value exceeds 30 by the deadline", deadline),
      landed[landed.length - 1].hash, { now: new Date().toISOString() });
    ui.map.set(LEDGER_KEY, JSON.stringify(landed.concat([rival])));
  });
  ui.els["pl-lock"].dispatch("click");
  assert.deepStrictEqual(ui.records().map((r) => r.id),
    ["pred-seed", "pred-mine", "pred-rival"],
    "our lock exactly once, rival preserved");
  assert.strictEqual(pl.verifyLedger(ui.records()).ok, true);
  assert.match(ui.output(), /Locked prediction pred-mine/);
  assert.doesNotMatch(ui.output(), /Not locked/);
});

test("prediction lock own-landed on final attempt: verified before NOT locked exhaustion", () => {
  const deadline = Date.now() + 30 * 86400e3;
  const seed = pl.lockPrediction(
    draftFor("pred-seed", "Measured value exceeds 10 by the deadline", deadline),
    "GENESIS", { now: new Date(Date.now() - 3600e3).toISOString() });
  const rivalChain = [seed];
  for (let i = 1; i <= 3; i++) {
    rivalChain.push(pl.lockPrediction(
      draftFor("pred-rival-" + i,
        "Measured value exceeds " + (30 + i) + " by the deadline", deadline),
      rivalChain[i - 1].hash,
      { now: new Date(Date.now() - 1800e3 + i * 1000).toISOString() }));
  }
  const ui = setupUi([seed], null);
  ui.fillLock("pred-mine", "Measured value exceeds 20 by the deadline", deadline);
  /* First three attempts: rival lands between load and CAS write
     (same read pattern as the exhaustion test), so nothing of ours
     lands. Fourth attempt reaches setItem; a rival then merges
     after it, conflicting the final attempt although ours landed. */
  let reads = 0, injected = 0;
  ui.storage.afterGet = (k) => {
    if (k !== LEDGER_KEY) return;
    reads++;
    if (reads % 3 === 2 && injected < 3) {
      injected++;
      ui.map.set(LEDGER_KEY, JSON.stringify(rivalChain.slice(0, injected + 1)));
    }
  };
  rivalAfterNextSet(ui.storage, LEDGER_KEY, (landedRaw) => {
    const landed = JSON.parse(landedRaw);
    const rival = pl.lockPrediction(
      draftFor("pred-rival-4", "Measured value exceeds 40 by the deadline", deadline),
      landed[landed.length - 1].hash, { now: new Date().toISOString() });
    ui.map.set(LEDGER_KEY, JSON.stringify(landed.concat([rival])));
  });
  ui.els["pl-lock"].dispatch("click");
  ui.storage.afterGet = null;
  assert.deepStrictEqual(ui.records().map((r) => r.id),
    ["pred-seed", "pred-rival-1", "pred-rival-2", "pred-rival-3",
     "pred-mine", "pred-rival-4"]);
  assert.strictEqual(pl.verifyLedger(ui.records()).ok, true);
  assert.match(ui.output(), /Locked prediction pred-mine/);
  assert.doesNotMatch(ui.output(), /NOT locked/);
});

test("resolutions rival merges after setItem: own resolution recognised, no false NOT saved", () => {
  const deadline = Date.now() - 3600e3;
  const lockMs = deadline - 48 * 3600e3;
  const a = pl.lockPrediction(
    draftFor("pred-a", "Measured value exceeds 10 by the deadline", deadline, lockMs - 3600e3),
    "GENESIS", { now: new Date(lockMs).toISOString() });
  const b = pl.lockPrediction(
    draftFor("pred-b", "Measured value exceeds 20 by the deadline", deadline, lockMs - 3600e3),
    a.hash, { now: new Date(lockMs + 1000).toISOString() });
  const ui = setupUi([a, b], null);
  ui.fillResolve("pred-a", "1");
  rivalAfterNextSet(ui.storage, RES_KEY, (landedRaw) => {
    const landed = JSON.parse(landedRaw);
    landed["pred-b"] = { outcome: 0, executedCheck: true, recordHash: b.hash,
      resolvedAt: new Date().toISOString(),
      checkSource: "Official dataset first release" };
    ui.map.set(RES_KEY, JSON.stringify(landed));
  });
  ui.els["pl-resolve"].dispatch("click");
  const res = ui.resolutions();
  assert.strictEqual(res["pred-a"].outcome, 1, "our resolution stands exactly once");
  assert.strictEqual(res["pred-b"].outcome, 0, "rival resolution preserved");
  assert.match(ui.output(), /Resolution recorded for pred-a/);
  assert.doesNotMatch(ui.output(), /Not resolved/);
  assert.strictEqual(pl.scoreResolved([a, b], res).n, 2);
});

test("prediction quarantine slots never overwrite: ledger and resolutions suffix on occupied slot", () => {
  const deadline = Date.now() + 30 * 86400e3;
  const seed = pl.lockPrediction(
    draftFor("pred-seed", "Measured value exceeds 10 by the deadline", deadline),
    "GENESIS", { now: new Date(Date.now() - 3600e3).toISOString() });
  const ui = setupUi([seed], null);
  ui.fillLock("pred-mine", "Measured value exceeds 20 by the deadline", deadline);
  ui.map.set(LEDGER_KEY, "{corrupt-mine");
  ui.map.set(LEDGER_KEY + ".corrupt", "{corrupt-old");
  ui.els["pl-lock"].dispatch("click");
  assert.strictEqual(ui.map.get(LEDGER_KEY + ".corrupt"), "{corrupt-old",
    "previous ledger quarantine never overwritten");
  assert.strictEqual(ui.map.get(LEDGER_KEY + ".corrupt.2"), "{corrupt-mine");
  assert.strictEqual(ui.map.get(LEDGER_KEY), "{corrupt-mine",
    "main ledger key untouched");
  assert.match(ui.output(), /Not locked: prediction ledger corrupt/);
  assert.match(ui.output(), /quarantined at apexvoidx-prediction-ledger-v1\.corrupt\.2/);

  const ui2 = setupUi([seed], null);
  ui2.fillResolve("pred-seed", "1");
  ui2.map.set(RES_KEY, "{res-corrupt-mine");
  ui2.map.set(RES_KEY + ".corrupt", "{res-corrupt-old");
  ui2.els["pl-resolve"].dispatch("click");
  assert.strictEqual(ui2.map.get(RES_KEY + ".corrupt"), "{res-corrupt-old",
    "previous resolutions quarantine never overwritten");
  assert.strictEqual(ui2.map.get(RES_KEY + ".corrupt.2"), "{res-corrupt-mine");
  assert.strictEqual(ui2.map.get(RES_KEY), "{res-corrupt-mine");
  assert.match(ui2.output(), /Not resolved: resolutions corrupt/);
  assert.match(ui2.output(),
    /quarantined at apexvoidx-prediction-resolutions-v1\.corrupt\.2/);
});

test("prediction quarantine rival overwrites slot after setItem: rival preserved, ours suffixed", () => {
  const deadline = Date.now() + 30 * 86400e3;
  const seed = pl.lockPrediction(
    draftFor("pred-seed", "Measured value exceeds 10 by the deadline", deadline),
    "GENESIS", { now: new Date(Date.now() - 3600e3).toISOString() });
  const ui = setupUi([seed], null);
  ui.fillLock("pred-mine", "Measured value exceeds 20 by the deadline", deadline);
  ui.map.set(LEDGER_KEY, "{corrupt-mine");
  rivalAfterNextSet(ui.storage, LEDGER_KEY + ".corrupt", () => {
    ui.map.set(LEDGER_KEY + ".corrupt", "{corrupt-rival");
  });
  ui.els["pl-lock"].dispatch("click");
  assert.strictEqual(ui.map.get(LEDGER_KEY + ".corrupt"), "{corrupt-rival");
  assert.strictEqual(ui.map.get(LEDGER_KEY + ".corrupt.2"), "{corrupt-mine");
  assert.match(ui.output(), /quarantined at apexvoidx-prediction-ledger-v1\.corrupt\.2/);
});

test("prediction import verifies existing chain: forged __proto__ hash record never erased", async () => {
  const deadline = Date.now() + 30 * 86400e3;
  const seed = pl.lockPrediction(
    draftFor("pred-seed", "Measured value exceeds 10 by the deadline", deadline),
    "GENESIS", { now: new Date(Date.now() - 3600e3).toISOString() });
  const forged = Object.assign({}, seed, { id: "pred-forged", hash: "__proto__" });
  const ui = setupUi([forged], null);
  ui.els["pl-import"].files = [{
    text: async () => JSON.stringify({ records: [seed] }) }];
  ui.els["pl-import"].dispatch("change");
  await new Promise((r) => setImmediate(r));
  assert.match(ui.output(), /Import refused: existing ledger fails verification/);
  assert.match(ui.output(), /nothing was overwritten/);
  assert.deepStrictEqual(ui.records().map((r) => r.id), ["pred-forged"],
    "existing record not erased by the import");
  assert.strictEqual(ui.records()[0].hash, "__proto__");
  assert.match(PL_UI, /importedHashes = Object\.create\(null\)/,
    "erase-check hash set is null-prototype");
});

test("prediction import rival merges after setItem: own import recognised, rival record stands", async () => {
  const deadline = Date.now() + 30 * 86400e3;
  const seed = pl.lockPrediction(
    draftFor("pred-seed", "Measured value exceeds 10 by the deadline", deadline),
    "GENESIS", { now: new Date(Date.now() - 3600e3).toISOString() });
  const imported = pl.lockPrediction(
    draftFor("pred-imported", "Measured value exceeds 20 by the deadline", deadline),
    seed.hash, { now: new Date(Date.now() - 1800e3).toISOString() });
  const ui = setupUi([seed], null);
  ui.els["pl-import"].files = [{
    text: async () => JSON.stringify({ records: [seed, imported] }) }];
  rivalAfterNextSet(ui.storage, LEDGER_KEY, (landedRaw) => {
    const landed = JSON.parse(landedRaw);
    const rival = pl.lockPrediction(
      draftFor("pred-rival", "Measured value exceeds 30 by the deadline", deadline),
      landed[landed.length - 1].hash, { now: new Date().toISOString() });
    ui.map.set(LEDGER_KEY, JSON.stringify(landed.concat([rival])));
  });
  ui.els["pl-import"].dispatch("change");
  await new Promise((r) => setImmediate(r));
  assert.deepStrictEqual(ui.records().map((r) => r.id),
    ["pred-seed", "pred-imported", "pred-rival"],
    "import landed exactly once, rival preserved");
  assert.strictEqual(pl.verifyLedger(ui.records()).ok, true);
  assert.match(ui.output(), /Imported and verified 2 locked record/);
  assert.doesNotMatch(ui.output(), /Import refused/);
});
