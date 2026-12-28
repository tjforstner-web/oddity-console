/* Step 1 reconciled (integrator follow-ups): intelligence.js checks
   runCycle ok/warning instead of masking with a re-persist,
   revertStrategy surfaces its persist return, and atomic-store
   collectStores discovers ACI .corrupt slots so backup creation
   covers them. No claim of verified learning improvement. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const aci = require("../site/assets/aci.js");
const atomic = require("../site/assets/atomic-store.js");
const stewardship = require("../site/assets/stewardship.js");
const INTEL_SRC = fs.readFileSync(
  path.join(__dirname, "../site/assets/intelligence.js"), "utf8");
const ACI_KEY = "apexvoidx.aci.v1";

function memStorage(seed) {
  const m = new Map(seed || []);
  return { getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; }, _map: m };
}
function aciStoreWithStrategy(storage) {
  const s = aci.createStore(storage || memStorage());
  s.load();
  s.state.strategies.push({ id: "strat-1", status: "applied" });
  return s;
}

/* ---- intelligence.js cycle verdict (source-level: page wiring) ---- */

test("reconciled intelligence: checks cycle.ok/warning, no masking re-persist", () => {
  assert.match(INTEL_SRC, /cycle\.ok !== true/);
  assert.match(INTEL_SRC, /cycle\.warning/);
  assert.doesNotMatch(INTEL_SRC, /aciStore\.persist\(\)/);
  assert.doesNotMatch(INTEL_SRC,
    /runCycle does not expose its persist result/);
});

/* ---- revertStrategy persist surfacing ---- */

test("reconciled aci: revertStrategy success reports ok/persisted, stored reverted", () => {
  const storage = memStorage();
  const store = aciStoreWithStrategy(storage);
  const out = aci.revertStrategy(store, "strat-1", "owner");
  assert.strictEqual(out.status, "reverted");
  assert.strictEqual(out.ok, true);
  assert.strictEqual(out.persisted, true);
  assert.strictEqual(out.persistError, null);
  assert.strictEqual(out.warning, null);
  const stored = JSON.parse(storage.getItem(ACI_KEY));
  const strat = stored.strategies.find((x) => x.id === "strat-1");
  assert.strictEqual(strat.status, "reverted");
  /* Surfacing fields never serialize into stored state. */
  assert.ok(!("persisted" in strat) && !("warning" in strat) &&
    !("persistError" in strat) && !("ok" in strat));
});

test("reconciled aci: revertStrategy write-failure surfaced, never silent success", () => {
  const storage = memStorage();
  const store = aciStoreWithStrategy(storage);
  storage.setItem = () => { throw new Error("QuotaExceededError"); };
  const out = aci.revertStrategy(store, "strat-1");
  assert.strictEqual(out.status, "reverted"); /* in memory */
  assert.strictEqual(out.ok, false);
  assert.strictEqual(out.persisted, false);
  assert.ok(out.persistError && out.persistError.ok === false);
  assert.match(out.warning, /did NOT persist/);
  assert.match(out.warning, /will not survive reload/);
});

test("reconciled aci: revertStrategy throwing persist() surfaced; unknown id still throws", () => {
  const store = aciStoreWithStrategy();
  store.persist = () => { throw new Error("boom"); };
  const out = aci.revertStrategy(store, "strat-1");
  assert.strictEqual(out.ok, false);
  assert.strictEqual(out.persistError.reason, "persist-threw");
  assert.match(out.warning, /boom/);
  assert.throws(() => aci.revertStrategy(store, "nope"),
    /unknown strategy/);
});

/* ---- atomic-store ACI .corrupt discovery / backup creation ---- */

test("reconciled atomic: ACI quarantine predicate exact range, lookalikes refused", () => {
  for (const k of [ACI_KEY + ".corrupt", ACI_KEY + ".corrupt.2",
      ACI_KEY + ".corrupt.100"])
    assert.strictEqual(atomic.isAciQuarantineKey(k), true, k);
  for (const k of [ACI_KEY + ".corrupt.1", ACI_KEY + ".corrupt.101",
      ACI_KEY + ".corrupt.0", ACI_KEY + ".corrupt.01",
      ACI_KEY + ".corrupt-backup", ACI_KEY + ".corrupt-backup.2",
      "apexvoidxXaciYv1.corrupt", ACI_KEY + ".corrupt/evil",
      ACI_KEY + ".corrupt.2.extra", null, 42])
    assert.strictEqual(atomic.isAciQuarantineKey(k), false, String(k));
  assert.ok(atomic.KNOWN_STORES.includes(ACI_KEY + ".corrupt"));
  assert.strictEqual(atomic.aciQuarantineKeys().length, 100);
  const allowed = atomic.backupAllowlist();
  assert.ok(allowed.includes(ACI_KEY + ".corrupt.100"));
  assert.ok(!allowed.includes(ACI_KEY + ".corrupt.101"));
});

test("reconciled atomic: collectStores discovers ACI .corrupt slots byte-exact", () => {
  const raw1 = "{broken aci bytes";
  const raw7 = JSON.stringify({ tampered: true }); /* parses, still evidence */
  const storage = memStorage([
    [ACI_KEY + ".corrupt", raw1],
    [ACI_KEY + ".corrupt.7", raw7] /* gap .2-.6 absent */]);
  const c = atomic.collectStores(storage);
  assert.deepStrictEqual(c.stores[ACI_KEY + ".corrupt"],
    { __corruptRaw: raw1 });
  assert.deepStrictEqual(c.stores[ACI_KEY + ".corrupt.7"],
    { __corruptRaw: raw7 });
  assert.ok(c.discoveredQuarantineKeys.includes(ACI_KEY + ".corrupt.7"));
  assert.ok(c.corrupt.includes(ACI_KEY + ".corrupt.7"));
  assert.strictEqual(c.raw[ACI_KEY + ".corrupt.7"], raw7);
});

test("reconciled backup: ACI .corrupt slots collected into a created backup file", () => {
  const raw = "{preserved aci evidence";
  const storage = memStorage([[ACI_KEY + ".corrupt.3", raw]]);
  const collected = atomic.collectStores(storage);
  const file = stewardship.exportBackupFile(collected.stores,
    { now: "2026-12-28T00:00:00.000Z" });
  const parsed = JSON.parse(file.content);
  const names = JSON.stringify(parsed);
  assert.ok(names.includes(ACI_KEY + ".corrupt.3"),
    "backup file names the ACI quarantine slot");
  assert.ok(names.includes("preserved aci evidence"),
    "backup file carries the preserved bytes");
});
