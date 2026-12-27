"use strict";
/* A61: alternative verification of the A57 resolution due-queue panel
   WITHOUT any browser (explicit: no browser download; the A59 live
   browser run remains BLOCKED and no browser pass is claimed here).
   Strongest no-browser evidence available:
   - the panel elements are instantiated by parsing the real
     site/intelligence/index.html (tag + attributes), not hand-invented;
   - the scripts executed are taken from that page's own <script src>
     list, in page order (the due-queue dependency chain subset), and
     run in a Node vm;
   - the DOM shim implements textContent replace-children semantics and
     TRAPS innerHTML/outerHTML/insertAdjacentHTML/document.write: any
     HTML sink use throws and is recorded, so "textContent-only" is
     proven at runtime, not just by source grep;
   - localStorage is a spec-shaped shim with a write counter and byte
     snapshots, proving zero writes / byte-untouched corrupt stores.
   Limits (explicit): this is NOT a browser. It proves nothing about
   layout/overflow, real CSP enforcement, real localStorage behaviour,
   service-worker runtime behaviour, or rendering on any device.
   Same-model authored tests are not independent verification. */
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
const html = fs.readFileSync(
  path.join(root, "site/intelligence/index.html"), "utf8");

/* ---- parse the real page: script srcs in order, panel elements ---- */
function pageScripts() {
  return [...html.matchAll(/<script\b([^>]*)>/g)].map((m) => {
    const src = m[1].match(/\bsrc="([^"]+)"/);
    return { attrs: m[1], src: src ? src[1] : null };
  });
}
function parseElement(id) {
  const re = new RegExp(
    "<([a-zA-Z][a-zA-Z0-9]*)\\b([^>]*\\bid=\"" + id + "\"[^>]*)>");
  const m = html.match(re);
  assert.ok(m, "element #" + id + " present in intelligence page");
  const attrs = {};
  for (const a of m[2].matchAll(/([a-zA-Z-]+)="([^"]*)"/g)) {
    attrs[a[1]] = a[2];
  }
  return { tag: m[1].toLowerCase(), attrs };
}

/* ---- faithful minimal DOM shim ---- */
class ShimElement {
  constructor(tag, attrs, sinks) {
    this.tagName = tag.toUpperCase();
    this.attributes = Object.assign({}, attrs || {});
    this.id = this.attributes.id || "";
    this.children = []; // element children only
    this._text = "";
    this._handlers = {};
    this._sinks = sinks;
  }
  get textContent() { return this._text; }
  set textContent(v) {
    /* Spec: setting textContent replaces all children with one text
       node (or none for empty). No HTML parsing ever occurs. */
    this.children = [];
    this._text = v === null || v === undefined ? "" : String(v);
  }
  get innerHTML() { this._sinks.push("innerHTML get"); return ""; }
  set innerHTML(v) {
    this._sinks.push("innerHTML set: " + String(v).slice(0, 60));
    throw new Error("innerHTML sink used");
  }
  get outerHTML() { this._sinks.push("outerHTML get"); return ""; }
  set outerHTML(v) {
    this._sinks.push("outerHTML set");
    throw new Error("outerHTML sink used");
  }
  insertAdjacentHTML() {
    this._sinks.push("insertAdjacentHTML");
    throw new Error("insertAdjacentHTML sink used");
  }
  appendChild(child) { this.children.push(child); return child; }
  addEventListener(ev, fn) {
    (this._handlers[ev] = this._handlers[ev] || []).push(fn);
  }
  dispatch(ev, event) {
    for (const fn of this._handlers[ev] || []) fn(event || {});
  }
  click() { this.dispatch("click", { type: "click" }); }
  getAttribute(name) {
    return name in this.attributes ? this.attributes[name] : null;
  }
}

function makeStorage(store, opts) {
  opts = opts || {};
  let writes = 0;
  const api = {
    get length() { return Object.keys(store).length; },
    key(i) { return Object.keys(store)[i] ?? null; },
    getItem(k) {
      if (opts.throwOnGet) throw new Error("storage unavailable (shim)");
      k = String(k);
      return k in store ? store[k] : null;
    },
    setItem(k, v) { writes++; store[String(k)] = String(v); },
    removeItem(k) { writes++; delete store[String(k)]; },
    clear() { writes++; for (const k of Object.keys(store)) delete store[k]; },
  };
  return { api, writes: () => writes,
    snapshot: () => JSON.stringify(store) };
}

/* Execute the due-queue chain exactly as the page orders it. */
const CHAIN = ["claim-id.js", "competitive-engine.js",
  "prediction-ledger.js", "resolution-due-queue.js",
  "resolution-due-queue-ui.js"];
function loadPanel(store, opts) {
  opts = opts || {};
  const sinks = [];
  const created = [];
  const outSpec = parseElement("resolution-due-queue-output");
  const btnSpec = parseElement("resolution-due-queue-refresh");
  const elements = {};
  elements["resolution-due-queue-output"] =
    new ShimElement(outSpec.tag, outSpec.attrs, sinks);
  elements["resolution-due-queue-refresh"] =
    new ShimElement(btnSpec.tag, btnSpec.attrs, sinks);
  const storage = makeStorage(store, opts);
  const windowHandlers = {};
  const RealDate = Date;
  function FakeDate(...args) {
    return args.length ? new RealDate(...args) : new RealDate(FIXED_NOW);
  }
  FakeDate.parse = RealDate.parse;
  FakeDate.UTC = RealDate.UTC;
  FakeDate.now = () => RealDate.parse(FIXED_NOW);
  FakeDate.prototype = RealDate.prototype;
  const document = {
    readyState: "complete",
    getElementById: (id) => elements[id] || null,
    createElement(tag) {
      const el = new ShimElement(tag, {}, sinks);
      created.push(el);
      return el;
    },
    addEventListener() {},
    write() { sinks.push("document.write"); throw new Error("doc write"); },
  };
  const sandbox = { console, URL, TextEncoder, Date: FakeDate, document,
    localStorage: storage.api,
    addEventListener(ev, fn) {
      (windowHandlers[ev] = windowHandlers[ev] || []).push(fn);
    } };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  /* Page order, filtered to the chain the panel depends on. */
  const pageOrder = pageScripts().map((s) => s.src)
    .filter((s) => s && s.startsWith("../assets/"))
    .map((s) => s.slice("../assets/".length))
    .filter((n) => CHAIN.includes(n));
  assert.deepStrictEqual(pageOrder, CHAIN,
    "page orders the due-queue chain claim-id < competitive-engine < " +
    "prediction-ledger < resolution-due-queue < ui");
  const toRun = opts.omitQueueModule
    ? pageOrder.filter((n) => n !== "resolution-due-queue.js")
    : pageOrder;
  for (const name of toRun) {
    vm.runInContext(fs.readFileSync(
      path.join(root, "site/assets", name), "utf8"), sandbox,
      { filename: name });
  }
  return { elements, sinks, created, storage,
    outSpec, btnSpec,
    output: () => elements["resolution-due-queue-output"].textContent,
    outputEl: elements["resolution-due-queue-output"],
    refresh: () => elements["resolution-due-queue-refresh"].click(),
    storageEvent: (key) => {
      for (const fn of windowHandlers.storage || []) fn({ key });
    } };
}

function draft(over) {
  const passage = "Primary source states the measured value and reporting date";
  return Object.assign({
    id: "a61-1",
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
function assertClean(panel, before, label) {
  assert.strictEqual(panel.storage.writes(), 0,
    label + ": zero storage writes by panel");
  if (before !== undefined) {
    assert.strictEqual(panel.storage.snapshot(), before,
      label + ": store byte-identical");
  }
  assert.deepStrictEqual(panel.sinks, [],
    label + ": no HTML sink touched at runtime");
  assert.strictEqual(panel.outputEl.children.length, 0,
    label + ": output has no element children (pure text)");
}

test("A61 page wiring: panel parsed from real HTML, CSP script-src 'self', no inline scripts, SW precache", () => {
  const out = parseElement("resolution-due-queue-output");
  const btn = parseElement("resolution-due-queue-refresh");
  assert.strictEqual(out.tag, "pre");
  assert.strictEqual(out.attrs.role, "status");
  assert.strictEqual(out.attrs["aria-live"], "polite");
  assert.strictEqual(btn.tag, "button");
  assert.strictEqual(btn.attrs.type, "button",
    "refresh cannot submit/reload");
  assert.strictEqual(
    (html.match(/id="resolution-due-queue-output"/g) || []).length, 1);
  assert.strictEqual(
    (html.match(/id="resolution-due-queue-refresh"/g) || []).length, 1);
  const heading = html.indexOf("Resolution due queue");
  assert.ok(heading >= 0 &&
    heading < html.indexOf('id="resolution-due-queue-output"') &&
    html.indexOf('id="resolution-due-queue-output"') <
      html.indexOf('id="resolution-due-queue-refresh"'),
    "heading, output, refresh in document order");
  /* CSP: script-src exactly 'self' — the panel scripts must be
     same-origin files, and there must be no inline script to block. */
  const csp = html.match(
    /http-equiv="Content-Security-Policy" content="([^"]+)"/);
  assert.ok(csp, "CSP meta present");
  const scriptSrc = csp[1].split(";").map((s) => s.trim())
    .find((s) => s.startsWith("script-src"));
  assert.strictEqual(scriptSrc, "script-src 'self'");
  const scripts = pageScripts();
  assert.ok(scripts.length > 0);
  for (const s of scripts) {
    assert.ok(s.src, "no inline <script> blocks: " + s.attrs);
    assert.match(s.src, /^\.\.\/assets\/[a-z0-9-]+\.js$/,
      "every page script same-origin relative (CSP 'self'): " + s.src);
    assert.ok(fs.existsSync(path.join(root, "site/intelligence", s.src)),
      "script file exists on disk: " + s.src);
  }
  for (const n of ["resolution-due-queue.js",
      "resolution-due-queue-ui.js"]) {
    assert.strictEqual(
      scripts.filter((s) => s.src === "../assets/" + n).length, 1, n);
  }
  /* SW precache includes both modules, and precached paths exist. */
  const sw = fs.readFileSync(path.join(root, "site/sw.js"), "utf8");
  for (const n of ["resolution-due-queue.js",
      "resolution-due-queue-ui.js"]) {
    assert.match(sw, new RegExp('"assets/' + n.replace(".", "\\.") + '",'),
      n + " precached");
    assert.ok(fs.existsSync(path.join(root, "site/assets", n)));
  }
  assert.doesNotMatch(
    fs.readFileSync(path.join(root,
      "site/assets/resolution-due-queue-ui.js"), "utf8") +
    fs.readFileSync(path.join(root,
      "site/assets/resolution-due-queue.js"), "utf8"),
    /barrow/i, "no $BARROW attachment in due-queue modules");
});

test("A61 honest empty state: N=0 disclosed, caveat, deterministic, zero writes/sinks", () => {
  const store = {};
  const panel = loadPanel(store);
  const first = panel.output();
  assert.match(first, /No locked predictions in this browser/);
  assert.match(first,
    /Locked: 0 · Due: 0 · Overdue: 0 · Due today: 0 · Upcoming: 0 · Resolved N=0/);
  assert.match(first, /N=0 here only/);
  assert.match(first, /no resolution is performed/);
  assert.match(first, /self-attested and unanchored/);
  assert.match(first, /Rating remains 3\.8\/5/);
  assertClean(panel, "{}", "empty load");
  panel.refresh();
  assert.strictEqual(panel.output(), first, "refresh render deterministic");
  assertClean(panel, "{}", "empty refresh");
  panel.storageEvent(LEDGER_KEY);
  assert.strictEqual(panel.output(), first);
  assertClean(panel, "{}", "empty storage event");
});

test("A61 seeded counts: locked/due/overdue/due-today/upcoming/resolved/void exact, resolves nothing", () => {
  const recs = lockAll([
    draft({ id: "a61-overdue", proposition: "Alpha value exceeds 10 by deadline",
      deadline: "2027-01-10T00:00:00Z" }),
    draft({ id: "a61-duetoday", proposition: "Beta value exceeds 10 by deadline",
      deadline: "2027-02-01T06:00:00Z" }),
    draft({ id: "a61-upcoming", proposition: "Gamma value exceeds 10 by deadline",
      deadline: "2027-04-01T00:00:00Z" }),
    draft({ id: "a61-resolved", proposition: "Delta value exceeds 10 by deadline",
      deadline: "2027-01-15T00:00:00Z" }),
    draft({ id: "a61-voided", proposition: "Epsilon value exceeds 10 by deadline",
      deadline: "2027-01-20T00:00:00Z" }),
  ]);
  const resolutions = {
    "a61-resolved": { outcome: 1, executedCheck: true,
      recordHash: recs[3].hash, resolvedAt: "2027-01-16T00:00:00Z",
      checkSource: "Official dataset first release" },
    "a61-voided": { outcome: "void", executedCheck: true,
      recordHash: recs[4].hash, resolvedAt: "2027-01-21T00:00:00Z",
      checkSource: "Official dataset discontinuation notice",
      ruleCitation: recs[4].voidRule,
      ruleConditionEvidence:
        "Dataset discontinued on 2027-01-19 per official notice" },
  };
  const store = { [LEDGER_KEY]: JSON.stringify(recs),
    [RES_KEY]: JSON.stringify(resolutions) };
  const panel = loadPanel(store);
  const before = panel.storage.snapshot();
  assert.match(panel.output(), /As of 2027-02-01T12:00:00\.000Z/);
  assert.match(panel.output(),
    /Locked: 5 · Due: 2 · Overdue: 1 · Due today: 1 · Upcoming: 1 · Unresolved: 3 · Resolved N=1 · Void\/tie \(unscored\): 1 · Excluded: 0\./);
  assert.match(panel.output(), /Ledger verification: PASS/);
  assert.match(panel.output(), /a61-overdue — deadline 2027-01-10/);
  assert.match(panel.output(), /a61-duetoday — deadline 2027-02-01/);
  assert.doesNotMatch(panel.output(), /a61-resolved — deadline/);
  assert.doesNotMatch(panel.output(), /a61-voided — deadline/);
  assert.match(panel.output(),
    /Next upcoming deadline: a61-upcoming — 2027-04-01/);
  assertClean(panel, before, "seeded load");
  /* Unrelated storage key must NOT re-render (stale output kept);
     null key (clear) and ledger key must. */
  const rendered = panel.output();
  store[LEDGER_KEY] = JSON.stringify(recs.slice(0, 3));
  store[RES_KEY] = JSON.stringify({});
  panel.storageEvent("some-unrelated-key");
  assert.strictEqual(panel.output(), rendered,
    "unrelated storage event does not re-render");
  panel.storageEvent(null);
  assert.match(panel.output(), /Locked: 3 · Due: 2/);
  assert.match(panel.output(), /Resolved N=0/);
  assert.strictEqual(panel.storage.writes(), 0);
  assert.deepStrictEqual(panel.sinks, []);
});

test("A61 due list truncates at 20 with honest remainder line", () => {
  const drafts = [];
  for (let i = 0; i < 23; i++) {
    drafts.push(draft({ id: "a61-due-" + String(i).padStart(2, "0"),
      proposition: "Value " + i + " exceeds 10 by deadline",
      deadline: "2027-01-10T00:00:00Z" }));
  }
  const store = { [LEDGER_KEY]: JSON.stringify(lockAll(drafts)) };
  const panel = loadPanel(store);
  assert.match(panel.output(), /Locked: 23 · Due: 23 · Overdue: 23/);
  assert.match(panel.output(), /…and 3 more due\./);
  assert.strictEqual(
    (panel.output().match(/— deadline 2027-01-10/g) || []).length, 20);
  assertClean(panel, panel.storage.snapshot(), "truncation");
});

test("A61 corrupt/malformed stores fail closed, byte-untouched, no guessed counts, no crash", () => {
  const cases = [
    [{ [LEDGER_KEY]: "{not json" }, /ledger is corrupt/, true],
    [{ [LEDGER_KEY]: "{\"a\":1}" }, /ledger is corrupt \(not an array/, true],
    [{ [LEDGER_KEY]: "[]", [RES_KEY]: "[1,2]" },
      /resolutions store is corrupt/, true],
    [{ [LEDGER_KEY]: "[]", [RES_KEY]: "{bad" },
      /resolutions store is corrupt/, true],
    /* Valid JSON, malformed records: ledger verification must FAIL
       with warnings surfaced, panel must not crash or claim PASS. */
    [{ [LEDGER_KEY]: "[null]" }, /Ledger verification: FAIL/, false],
    [{ [LEDGER_KEY]: "[{}]" }, /Ledger verification: FAIL/, false],
    [{ [LEDGER_KEY]: "[42,\"x\"]" }, /Ledger verification: FAIL/, false],
  ];
  for (const [store, pattern, noCounts] of cases) {
    const panel = loadPanel(store);
    const before = panel.storage.snapshot();
    assert.match(panel.output(), pattern, JSON.stringify(store));
    assert.match(panel.output(), /self-attested and unanchored/);
    if (noCounts) {
      assert.doesNotMatch(panel.output(), /Locked: \d/,
        "no guessed counts: " + JSON.stringify(store));
    } else {
      assert.match(panel.output(), /Accounting warnings \(fail-closed/);
      assert.doesNotMatch(panel.output(), /Resolved N=[1-9]/,
        "nothing scored from unverified ledger");
    }
    panel.refresh();
    assertClean(panel, before, "corrupt " + JSON.stringify(store));
  }
  /* Storage read itself throwing: disclosed, nothing changed. */
  const throwing = loadPanel({}, { throwOnGet: true });
  assert.match(throwing.output(), /local storage could not be read/);
  assert.match(throwing.output(), /due counts unavailable/);
  assertClean(throwing, "{}", "throwing storage");
  /* Missing B24 module: no guessed counts. */
  const missing = loadPanel({}, { omitQueueModule: true });
  assert.match(missing.output(), /due-queue module did not load/);
  assert.doesNotMatch(missing.output(), /Due: 0/);
  assertClean(missing, "{}", "missing module");
});

test("A61 XSS-shaped strings render as inert text (runtime sink trap)", () => {
  /* Hand-crafted store: a locked record whose id is replaced with an
     XSS payload (hash chain breaks, as any tampering would). Whatever
     the panel renders, the payload may only appear as literal text:
     the shim throws on any HTML sink and records element creation. */
  const recs = lockAll([draft({ id: "a61-xss",
    proposition: "Zeta value exceeds 10 by deadline",
    deadline: "2027-01-10T00:00:00Z" })]);
  const payload = "<img src=x onerror=alert(1)><script>alert(2)</" + "script>";
  recs[0] = Object.assign({}, recs[0], { id: payload });
  const store = { [LEDGER_KEY]: JSON.stringify(recs),
    [RES_KEY]: JSON.stringify({ [payload]: { outcome: 1 } }) };
  const panel = loadPanel(store);
  const before = panel.storage.snapshot();
  assertClean(panel, before, "xss load");
  assert.strictEqual(panel.created.length, 0,
    "panel created no elements at all");
  if (panel.output().includes(payload)) {
    /* Present only as textContent characters; children stay empty
       (asserted in assertClean) and no sink fired. */
    assert.ok(panel.outputEl.textContent.includes(payload));
  }
  panel.refresh();
  assertClean(panel, before, "xss refresh");
  /* Source-level belt: no HTML sink identifiers in either module. */
  for (const n of ["resolution-due-queue.js",
      "resolution-due-queue-ui.js"]) {
    const src = fs.readFileSync(path.join(root, "site/assets", n), "utf8");
    assert.doesNotMatch(src,
      /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\s*\(|new Function/,
      n + " has no HTML/code sink");
  }
  const ui = fs.readFileSync(path.join(root,
    "site/assets/resolution-due-queue-ui.js"), "utf8");
  assert.doesNotMatch(ui,
    /localStorage\.(setItem|removeItem|clear)|\bfetch\s*\(|XMLHttpRequest|sendBeacon/,
    "UI module has no write/network call sites");
  assert.match(ui, /textContent/);
});
