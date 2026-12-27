"use strict";
/* Milestone A3: CE UI wiring for the A1 assessment store.
   Static wiring checks plus behavioural checks that run the real
   browser scripts (claim-id, atomic-store, competitive-engine,
   ce-assessment-store, unknowns-register, competitive-engine-ui)
   in a vm with a fake DOM and fake localStorage, mirroring the
   script order in site/intelligence/index.html. This is not a
   browser test and not independent verification. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const STORE_KEY = "apexvoidx-ce-assessments-v1";
const CLAIM = "Revenue rose 5% in 2026";
const SUPPORT =
  "Company revenue rose 5% in 2026 according to the audited filing" +
  " || source=Example Filing Service || url=https://example.com/filing" +
  " || retrievedAt=2024-01-01T12:00:00Z || locator=paragraph 1" +
  " || quality=primary || exact=true";
const CONTRA =
  "Auditors restated revenue and reported no rise in 2026" +
  " || source=Other Filing Service || url=https://other.example.net/report" +
  " || retrievedAt=2024-01-01T12:00:00Z || locator=paragraph 2" +
  " || quality=primary || exact=true";

function mockStorage(seed) {
  const map = new Map(Object.entries(seed || {}));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

function loadUi(storage, options) {
  const opts = options || {};
  const elements = {};
  for (const id of ["ce-run", "ce-benchmark", "ce-claim", "ce-support",
                    "ce-contra", "ce-output", "ce-history", "unknowns-output"]) {
    elements[id] = {
      id, value: "", textContent: "", listeners: {},
      addEventListener(type, fn) { this.listeners[type] = fn; },
      click() { if (this.listeners.click) this.listeners.click(); }
    };
  }
  const sandbox = {
    console, URL, TextEncoder,
    document: { getElementById: (id) => elements[id] || null },
    localStorage: storage
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  const scripts = ["claim-id.js", "atomic-store.js", "competitive-engine.js"];
  if (!opts.omitStore) scripts.push("ce-assessment-store.js");
  scripts.push("unknowns-register.js", "competitive-engine-ui.js");
  for (const name of scripts) {
    vm.runInContext(
      fs.readFileSync(path.join(root, "site/assets", name), "utf8"),
      sandbox, { filename: name });
  }
  return { elements, sandbox };
}

function analyse(elements, contra) {
  elements["ce-claim"].value = CLAIM;
  elements["ce-support"].value = SUPPORT;
  elements["ce-contra"].value = contra || "";
  elements["ce-run"].click();
}

test("static wiring: store script loaded after its dependencies, before CE UI; one history element", () => {
  const html = fs.readFileSync(
    path.join(root, "site/intelligence/index.html"), "utf8");
  const srcs = [...html.matchAll(/src="\.\.\/assets\/([^"]+)"/g)].map((m) => m[1]);
  const at = (name) => srcs.indexOf(name);
  assert.ok(at("ce-assessment-store.js") >= 0, "ce-assessment-store.js included");
  assert.strictEqual(
    srcs.filter((s) => s === "ce-assessment-store.js").length, 1,
    "store included exactly once");
  for (const dep of ["claim-id.js", "atomic-store.js", "competitive-engine.js"]) {
    assert.ok(at(dep) >= 0 && at(dep) < at("ce-assessment-store.js"),
      dep + " loads before ce-assessment-store.js");
  }
  assert.ok(at("ce-assessment-store.js") < at("competitive-engine-ui.js"),
    "store loads before competitive-engine-ui.js");
  assert.strictEqual((html.match(/id="ce-history"/g) || []).length, 1,
    "exactly one ce-history element");
  assert.match(html, /<pre id="ce-history" role="status" aria-live="polite">/);

  const ui = fs.readFileSync(
    path.join(root, "site/assets/competitive-engine-ui.js"), "utf8");
  assert.match(ui, /ApexCeAssessmentStore\.saveAssessment\(localStorage/);
  assert.match(ui, /ApexCeAssessmentStore\.listClaims\(localStorage\)/);
  assert.match(ui, /ApexCeAssessmentStore\.historyFor\(localStorage/);
  assert.match(ui, /getElementById\("ce-history"\)/);
  assert.match(ui, /NOT SAVED/);
  assert.match(ui, /CE_STORE_CORRUPT/);
});

test("empty history is shown honestly on load and loading writes nothing", () => {
  const storage = mockStorage();
  const { elements } = loadUi(storage);
  assert.match(elements["ce-history"].textContent,
    /No saved CE assessments in this browser yet/);
  assert.strictEqual(storage.map.size, 0);
});

test("analyse saves an append-only entry and history is shown; re-analyse appends, never overwrites", () => {
  const storage = mockStorage();
  const { elements, sandbox } = loadUi(storage);
  analyse(elements);

  assert.match(elements["ce-output"].textContent, /^State: /m);
  assert.match(elements["ce-output"].textContent,
    /Assessment store: saved append-only entry #1 for claim-[0-9a-f]{16}/);
  const claimId = sandbox.ApexClaimId.claimIdFor(CLAIM);
  const stored = JSON.parse(storage.getItem(STORE_KEY));
  assert.deepStrictEqual(Object.keys(stored.claims), [claimId]);
  assert.strictEqual(stored.claims[claimId].history.length, 1);
  const first = stored.claims[claimId].history[0];
  assert.strictEqual(first.seq, 1);
  assert.strictEqual(first.prevHash, "GENESIS");
  assert.strictEqual(first.assessment.claim, CLAIM);
  assert.match(elements["ce-history"].textContent, /1 entry across 1 claim/);
  assert.ok(elements["ce-history"].textContent.includes(claimId));
  assert.match(elements["ce-history"].textContent, /History for this claim/);
  assert.match(elements["ce-history"].textContent, /- #1 .*hash [0-9a-f]{12}/);

  analyse(elements, CONTRA);
  assert.match(elements["ce-output"].textContent,
    /Assessment store: saved append-only entry #2/);
  const after = JSON.parse(storage.getItem(STORE_KEY));
  assert.strictEqual(after.claims[claimId].history.length, 2);
  assert.deepStrictEqual(after.claims[claimId].history[0], first,
    "first entry unchanged by the second save");
  assert.strictEqual(after.claims[claimId].history[1].seq, 2);
  assert.strictEqual(after.claims[claimId].history[1].prevHash, first.hash);
  assert.match(elements["ce-history"].textContent, /2 entries across 1 claim/);
  assert.match(elements["ce-history"].textContent, /- #1 /);
  assert.match(elements["ce-history"].textContent, /- #2 /);
});

test("history stored by a previous session is shown on load, before any analysis", () => {
  const storage = mockStorage();
  analyse(loadUi(storage).elements);
  const reloaded = loadUi(storage);
  assert.match(reloaded.elements["ce-history"].textContent,
    /1 entry across 1 claim/);
  assert.ok(reloaded.elements["ce-history"].textContent.includes(CLAIM));
  assert.strictEqual(reloaded.elements["ce-output"].textContent, "",
    "history shown without running an analysis");
});

test("corrupt stored JSON: history says CORRUPT on load, analyse reports NOT SAVED and overwrites nothing", () => {
  const storage = mockStorage({ [STORE_KEY]: "{not json" });
  const { elements } = loadUi(storage);
  assert.match(elements["ce-history"].textContent, /CORRUPT/);
  assert.match(elements["ce-history"].textContent, /quarantined/);
  assert.doesNotMatch(elements["ce-history"].textContent,
    /No saved CE assessments/);
  assert.strictEqual(storage.getItem(STORE_KEY), "{not json");
  assert.strictEqual(storage.getItem(STORE_KEY + ".corrupt"), "{not json");

  analyse(elements);
  assert.match(elements["ce-output"].textContent, /^State: /m,
    "analysis itself is still shown");
  assert.match(elements["ce-output"].textContent,
    /Assessment store: NOT SAVED — stored assessment history is CORRUPT/);
  assert.match(elements["ce-history"].textContent, /CORRUPT/);
  assert.strictEqual(storage.getItem(STORE_KEY), "{not json",
    "corrupt bytes left untouched, never silently overwritten");
  assert.strictEqual(storage.getItem(STORE_KEY + ".corrupt"), "{not json");
});

test("tampered stored entry (hash mismatch) is reported corrupt, not as history", () => {
  const storage = mockStorage();
  analyse(loadUi(storage).elements);
  const tampered = JSON.parse(storage.getItem(STORE_KEY));
  const claimId = Object.keys(tampered.claims)[0];
  tampered.claims[claimId].history[0].assessment.probability = 0.99;
  const tamperedRaw = JSON.stringify(tampered);
  storage.setItem(STORE_KEY, tamperedRaw);

  const { elements } = loadUi(storage);
  assert.match(elements["ce-history"].textContent, /CORRUPT/);
  assert.match(elements["ce-history"].textContent, /hash mismatch/);
  analyse(elements);
  assert.match(elements["ce-output"].textContent,
    /Assessment store: NOT SAVED — stored assessment history is CORRUPT/);
  assert.strictEqual(storage.getItem(STORE_KEY), tamperedRaw);
  assert.strictEqual(storage.getItem(STORE_KEY + ".corrupt"), tamperedRaw);
});

test("store script missing: history and save both say NOT saved, analysis still runs", () => {
  const storage = mockStorage();
  const { elements } = loadUi(storage, { omitStore: true });
  assert.match(elements["ce-history"].textContent,
    /Assessment history unavailable: ce-assessment-store\.js is not loaded/);
  assert.match(elements["ce-history"].textContent, /NOT being saved/);
  analyse(elements);
  assert.match(elements["ce-output"].textContent, /^State: /m);
  assert.match(elements["ce-output"].textContent,
    /Assessment store: NOT SAVED — ce-assessment-store\.js is not loaded/);
  assert.strictEqual(storage.getItem(STORE_KEY), null);
});

test("synthetic benchmark and empty claim save nothing to assessment history", () => {
  const storage = mockStorage();
  const { elements } = loadUi(storage);
  elements["ce-benchmark"].click();
  assert.match(elements["ce-output"].textContent, /Synthetic mechanism benchmark/);
  assert.match(elements["ce-output"].textContent,
    /not saved to assessment history/);
  assert.strictEqual(storage.getItem(STORE_KEY), null);

  elements["ce-claim"].value = "   ";
  elements["ce-run"].click();
  assert.strictEqual(elements["ce-output"].textContent, "Enter a claim first.");
  assert.strictEqual(storage.getItem(STORE_KEY), null);
});

test("quarantine write failure: wording says could NOT be quarantined, never was quarantined", () => {
  /* Success branch first: a working quarantine is named with its key. */
  const okStorage = mockStorage({ [STORE_KEY]: "{not json" });
  const ok = loadUi(okStorage);
  assert.match(ok.elements["ce-history"].textContent,
    new RegExp("CORRUPT and was quarantined at " +
      STORE_KEY.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\.corrupt"));
  assert.doesNotMatch(ok.elements["ce-history"].textContent,
    /could NOT be quarantined/);

  /* Failure branch: every quarantine write throws (e.g. quota), so
     e.quarantineKey is null and the UI must not claim quarantine. */
  const storage = mockStorage({ [STORE_KEY]: "{not json" });
  const realSet = storage.setItem;
  storage.setItem = (k, v) => {
    if (String(k).includes(".corrupt")) throw new Error("QuotaExceededError");
    realSet(k, v);
  };
  const { elements } = loadUi(storage);
  assert.match(elements["ce-history"].textContent, /CORRUPT/);
  assert.match(elements["ce-history"].textContent,
    /could NOT be quarantined \(the quarantine write failed\)/);
  assert.doesNotMatch(elements["ce-history"].textContent, /was quarantined/);
  assert.strictEqual(storage.getItem(STORE_KEY), "{not json",
    "corrupt bytes left untouched even when quarantine fails");
  assert.strictEqual(storage.getItem(STORE_KEY + ".corrupt"), null);

  analyse(elements);
  assert.match(elements["ce-output"].textContent, /^State: /m,
    "analysis itself is still shown");
  assert.match(elements["ce-output"].textContent,
    /Assessment store: NOT SAVED — stored assessment history is CORRUPT and could NOT be quarantined/);
  assert.doesNotMatch(elements["ce-output"].textContent, /was quarantined/);
  assert.match(elements["ce-history"].textContent,
    /could NOT be quarantined/);
  assert.doesNotMatch(elements["ce-history"].textContent, /was quarantined/);
  assert.strictEqual(storage.getItem(STORE_KEY), "{not json");
});

test("claim text with newlines/control chars cannot spoof extra history lines", () => {
  const storage = mockStorage();
  const { elements } = loadUi(storage);
  elements["ce-claim"].value =
    "Real claim\n- claim-0000000000000000 · 99 assessments · latest supported" +
    "\r\nHistory for this claim (claim-fake):\u0007\u001b[31m";
  elements["ce-support"].value = SUPPORT;
  elements["ce-contra"].value = "";
  elements["ce-run"].click();

  assert.match(elements["ce-output"].textContent,
    /Assessment store: saved append-only entry #1/);
  const history = elements["ce-history"].textContent;
  /* Header, one claim line, history heading, one entry line: the
     embedded newlines must not add lines of their own. */
  assert.strictEqual(history.split("\n").length, 4, history);
  assert.doesNotMatch(history, /^- claim-0000000000000000/m);
  assert.doesNotMatch(history, /^History for this claim \(claim-fake\)/m);
  assert.doesNotMatch(history, /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/,
    "no control characters survive into the history display");
  assert.ok(history.includes("Real claim - claim-0000000000000000"),
    "spoof text is collapsed inline on the real claim line");
  assert.match(history, /1 entry across 1 claim/);
});

test("error text with newlines/control chars cannot spoof extra history lines", () => {
  const storage = mockStorage();
  analyse(loadUi(storage).elements);
  const tampered = JSON.parse(storage.getItem(STORE_KEY));
  const claimId = Object.keys(tampered.claims)[0];
  /* The store's corruption error embeds this supplied claimId, so a
     crafted value would otherwise inject lines into the history. */
  tampered.claims[claimId].history[0].assessment.claimId =
    "x\n- claim-0000000000000000 · 99 assessments\u0007\r\nSaved CE assessments: fake";
  storage.setItem(STORE_KEY, JSON.stringify(tampered));

  const { elements } = loadUi(storage);
  const history = elements["ce-history"].textContent;
  assert.match(history, /CORRUPT/);
  assert.strictEqual(history.split("\n").length, 1, history);
  assert.doesNotMatch(history, /^- claim-0000000000000000/m);
  assert.doesNotMatch(history, /^Saved CE assessments: fake/m);
  assert.doesNotMatch(history, /[\u0000-\u001f\u007f-\u009f]/,
    "no control characters survive into the error display");
  assert.ok(history.includes("x - claim-0000000000000000"),
    "error text is collapsed inline");

  analyse(elements);
  assert.doesNotMatch(elements["ce-output"].textContent,
    /^- claim-0000000000000000/m);
  assert.doesNotMatch(elements["ce-output"].textContent,
    /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/);
});
