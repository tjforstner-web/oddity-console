"use strict";
/* A57: B24 resolution due-queue wired into the Intelligence page.
   Fake DOM + real browser scripts. Read-only panel: no storage
   writes on load/refresh/storage-event, no resolution performed,
   honest empty/N=0, self-attested/unanchored caveat. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const root = path.join(__dirname, "..");
const LEDGER_KEY = "apexvoidx-prediction-ledger-v1";
const RES_KEY = "apexvoidx-prediction-resolutions-v1";
const FIXED_NOW = "2027-02-01T12:00:00.000Z";

function draft(over) {
  const passage = "Primary source states the measured value and reporting date";
  return Object.assign({
    id: "a57-1",
    proposition: "Measured value exceeds 10 by the deadline date",
    resolutionTest: "Official dataset value exceeds 10; tie at exactly 10 counts false",
    sourceOfTruth: "Official dataset first release",
    deadline: "2027-03-01T00:00:00Z", timezone: "UTC",
    tieRule: "a tie is void and unscored",
    voidRule: "void only if dataset discontinued before deadline",
    subject: "science", probability: 0.7, comparatorProbability: 0.5,
    counterSearch: "Searched for contradicting primary measurements; none found",
    independenceRoots: ["official-dataset"], notAlreadyResolved: true,
    duplicateCheck: "passed",
    evidence: [{ passage, source: "Official dataset",
      url: "https://example.test/data", retrievedAt: "2026-12-26T12:00:00Z",
      locator: "table 1", passageSha256: ce.passageHash(passage) }],
  }, over || {});
}
function lockAll(drafts) {
  const recs = []; let prev = "GENESIS";
  for (const d of drafts) {
    const r = pl.lockPrediction(d, prev, { now: "2026-12-26T22:30:00Z" });
    recs.push(r); prev = r.hash;
  }
  return recs;
}

function loadUi(store, opts) {
  opts = opts || {};
  const elements = {};
  for (const id of ["resolution-due-queue-output",
      "resolution-due-queue-refresh"]) {
    elements[id] = { id, textContent: "", handlers: {},
      addEventListener(ev, fn) { this.handlers[ev] = fn; },
      click() { this.handlers.click(); } };
  }
  let writes = 0;
  const windowHandlers = {};
  const RealDate = Date;
  function FakeDate(...args) {
    return args.length ? new RealDate(...args) : new RealDate(FIXED_NOW);
  }
  FakeDate.parse = RealDate.parse;
  FakeDate.UTC = RealDate.UTC;
  FakeDate.now = () => RealDate.parse(FIXED_NOW);
  FakeDate.prototype = RealDate.prototype;
  const sandbox = { console, URL, TextEncoder, Date: FakeDate,
    document: { readyState: "complete",
      getElementById: (id) => elements[id] || null, addEventListener() {} },
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem() { writes++; }, removeItem() { writes++; },
      clear() { writes++; } },
    addEventListener(ev, fn) { windowHandlers[ev] = fn; } };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  const scripts = ["claim-id.js", "competitive-engine.js",
    "prediction-ledger.js"];
  if (!opts.omitQueueModule) scripts.push("resolution-due-queue.js");
  scripts.push("resolution-due-queue-ui.js");
  for (const name of scripts) {
    vm.runInContext(fs.readFileSync(
      path.join(root, "site/assets", name), "utf8"), sandbox,
      { filename: name });
  }
  return { elements, store, writes: () => writes,
    output: () => elements["resolution-due-queue-output"].textContent,
    refresh: () => elements["resolution-due-queue-refresh"].click(),
    storageEvent: (key) => windowHandlers.storage({ key }) };
}

test("A57 static wiring: script once after B24 module, panel honest, UI read-only textContent-only", () => {
  const html = fs.readFileSync(path.join(root,
    "site/intelligence/index.html"), "utf8");
  const srcs = [...html.matchAll(/src="\.\.\/assets\/([^"]+)"/g)].map(m => m[1]);
  for (const n of ["resolution-due-queue.js", "resolution-due-queue-ui.js"]) {
    assert.strictEqual(srcs.filter(s => s === n).length, 1, n);
  }
  assert.ok(srcs.indexOf("prediction-ledger.js") <
    srcs.indexOf("resolution-due-queue.js"));
  assert.ok(srcs.indexOf("resolution-due-queue.js") <
    srcs.indexOf("resolution-due-queue-ui.js"));
  assert.strictEqual(
    (html.match(/id="resolution-due-queue-output"/g) || []).length, 1);
  assert.strictEqual(
    (html.match(/id="resolution-due-queue-refresh"/g) || []).length, 1);
  const panel = html.slice(html.indexOf("Resolution due queue"),
    html.indexOf('id="platform"'));
  assert.match(panel, /performs no resolution and writes nothing/);
  assert.match(panel, /locked is not resolved/);
  assert.match(panel, /resolved N=0 stays disclosed/);
  assert.match(panel, /self-attested and unanchored/);
  assert.match(panel, /Rating remains 3\.8\/5/);
  const ui = fs.readFileSync(path.join(root,
    "site/assets/resolution-due-queue-ui.js"), "utf8");
  assert.doesNotMatch(ui,
    /innerHTML|outerHTML|document\.write|insertAdjacentHTML/);
  assert.doesNotMatch(ui,
    /localStorage\.(setItem|removeItem|clear)|\bfetch\s*\(/);
  assert.match(ui, /textContent/);
  const sw = fs.readFileSync(path.join(root, "site/sw.js"), "utf8");
  assert.match(sw, /"assets\/resolution-due-queue-ui\.js",/,
    "new shell asset precached for offline");
});

test("A57 empty local store: honest empty/N=0, caveat, zero storage writes on load", () => {
  const ui = loadUi({});
  assert.match(ui.output(), /No locked predictions in this browser/);
  assert.match(ui.output(),
    /Locked: 0 · Due: 0 · Overdue: 0 · Due today: 0 · Upcoming: 0 · Resolved N=0/);
  assert.match(ui.output(), /N=0 here only/);
  assert.match(ui.output(), /no resolution is performed/);
  assert.match(ui.output(), /self-attested and unanchored/);
  assert.match(ui.output(), /Rating remains 3\.8\/5/);
  assert.strictEqual(ui.writes(), 0);
  ui.refresh();
  assert.strictEqual(ui.writes(), 0, "refresh writes nothing");
});

test("A57 counts due/overdue/due-today/upcoming/resolved from local store; resolves nothing", () => {
  const recs = lockAll([
    draft({ id: "a57-overdue", proposition: "Alpha value exceeds 10 by deadline",
      deadline: "2027-01-10T00:00:00Z" }),
    draft({ id: "a57-duetoday", proposition: "Beta value exceeds 10 by deadline",
      deadline: "2027-02-01T06:00:00Z" }),
    draft({ id: "a57-upcoming", proposition: "Gamma value exceeds 10 by deadline",
      deadline: "2027-04-01T00:00:00Z" }),
    draft({ id: "a57-resolved", proposition: "Delta value exceeds 10 by deadline",
      deadline: "2027-01-15T00:00:00Z" }),
  ]);
  const resolutions = { "a57-resolved": { outcome: 1, executedCheck: true,
    recordHash: recs[3].hash, resolvedAt: "2027-01-16T00:00:00Z",
    checkSource: "Official dataset first release" } };
  const store = { [LEDGER_KEY]: JSON.stringify(recs),
    [RES_KEY]: JSON.stringify(resolutions) };
  const before = JSON.stringify(store);
  const ui = loadUi(store);
  assert.match(ui.output(), /As of 2027-02-01T12:00:00\.000Z/);
  assert.match(ui.output(),
    /Locked: 4 · Due: 2 · Overdue: 1 · Due today: 1 · Upcoming: 1 · Unresolved: 3 · Resolved N=1/);
  assert.match(ui.output(), /a57-overdue — deadline 2027-01-10/);
  assert.match(ui.output(), /a57-duetoday — deadline 2027-02-01/);
  assert.match(ui.output(),
    /Next upcoming deadline: a57-upcoming — 2027-04-01/);
  assert.match(ui.output(), /Ledger verification: PASS/);
  assert.strictEqual(ui.writes(), 0, "load writes nothing");
  assert.strictEqual(JSON.stringify(store), before,
    "store byte-identical: panel resolved/recorded nothing");
  /* Cross-tab change + storage event re-reads, still read-only. */
  store[LEDGER_KEY] = JSON.stringify(recs.slice(0, 3));
  store[RES_KEY] = JSON.stringify({});
  ui.storageEvent(LEDGER_KEY);
  assert.match(ui.output(), /Locked: 3 · Due: 2/);
  assert.match(ui.output(), /Resolved N=0/);
  assert.strictEqual(ui.writes(), 0);
});

test("A57 corrupt local stores fail closed, changed nothing; missing module shows no guessed counts", () => {
  const corrupt = loadUi({ [LEDGER_KEY]: "{not json" });
  assert.match(corrupt.output(), /ledger is corrupt/);
  assert.match(corrupt.output(), /due counts unavailable/);
  assert.doesNotMatch(corrupt.output(), /Locked: \d/);
  assert.strictEqual(corrupt.writes(), 0,
    "no quarantine/write from this panel");
  const corruptRes = loadUi({ [LEDGER_KEY]: "[]",
    [RES_KEY]: "[1,2]" });
  assert.match(corruptRes.output(), /resolutions store is corrupt/);
  assert.strictEqual(corruptRes.writes(), 0);
  const missing = loadUi({}, { omitQueueModule: true });
  assert.match(missing.output(), /due-queue module did not load/);
  assert.doesNotMatch(missing.output(), /Due: 0/);
  assert.strictEqual(missing.writes(), 0);
});
