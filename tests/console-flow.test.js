"use strict";
/* Real homepage scanner interaction test.
   Runs the shipped console.js in a minimal DOM VM, drives the
   actual form submit handler, and verifies Vault/history persistence.
   Fetch is local and stubbed to the repository's own status-log JSON;
   no external source verification is simulated or claimed. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ROOT = path.join(__dirname, "..");
const grader = require("../site/assets/grader.js");
const { TextEncoder } = require("node:util");
const BOOT_FILES = [
  "evidence-foundation.js", "atomic-store.js", "learning.js"
];
const BOOT_SOURCES = BOOT_FILES.map(name => ({
  name, source: fs.readFileSync(
    path.join(ROOT, "site/assets", name), "utf8")
}));
const statusLog = require("../site/data/status-log.json");

const CONSOLE_SOURCE = fs.readFileSync(
  path.join(ROOT, "site/assets/console.js"), "utf8");
const HISTORY_KEY = "oddity-console-scanner-history-v1";
const VAULT_KEY = "oddity-intelligence-vault-v1";

class FakeElement {
  constructor(tagName, id, doc) {
    this.tagName = String(tagName || "div").toUpperCase();
    this.id = id || "";
    this.doc = doc;
    this.children = [];
    this.attributes = Object.create(null);
    this.listeners = Object.create(null);
    this.className = "";
    this.hidden = false;
    this.value = "";
    this.checked = false;
    this.files = [];
    this.parentNode = null;
    this._text = "";
    this.classList = {
      values: new Set(),
      add: (...names) => names.forEach(name => this.classList.values.add(name)),
      remove: (...names) => names.forEach(name => this.classList.values.delete(name)),
      contains: name => this.classList.values.has(name),
      toggle: (name, force) => {
        const next = force === undefined
          ? !this.classList.values.has(name) : !!force;
        if (next) this.classList.values.add(name);
        else this.classList.values.delete(name);
        return next;
      }
    };
  }
  get textContent() { return this._text; }
  set textContent(value) {
    this._text = String(value == null ? "" : value);
    this.children = [];
  }
  addEventListener(type, fn) { this.listeners[type] = fn; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] || null; }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  append(...children) { children.forEach(child => this.appendChild(child)); }
  querySelectorAll(selector) {
    if (selector === "input:checked")
      return this.checkedInputs || [];
    return [];
  }
  contains(node) {
    if (node === this) return true;
    return this.children.some(child =>
      child === node || (typeof child.contains === "function" && child.contains(node)));
  }
  focus() { this.doc.activeElement = this; }
  click() {
    const handler = this.listeners.click;
    if (handler) handler({ target: this, preventDefault() {} });
  }
  scrollIntoView() {}
}

function createConsole(seed, options) {
  const opts = options || {};
  const storage = seed || new Map();
  const elements = new Map();
  const listeners = Object.create(null);
  let doc;
  function add(id, tagName, value) {
    const el = new FakeElement(tagName || "div", id, doc);
    if (value !== undefined) el.value = value;
    elements.set(id, el);
    return el;
  }
  doc = {
    readyState: "complete",
    baseURI: "https://apexvoidx.test/",
    activeElement: null,
    documentElement: new FakeElement("html", "documentElement", null),
    getElementById(id) { return elements.get(id) || null; },
    createElement(tag) { return new FakeElement(tag, "", doc); },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    querySelector() { return null; }
  };

  const required = [
    "oddity-scanner-drawer", "scanner-nav-button", "search-nav-button",
    "hero-scanner-button", "scanner-close-button", "scanner-form",
    "scanner-mode", "scanner-query", "scanner-query-label",
    "scanner-query-error", "scanner-profile-error", "scanner-profile",
    "claim-fields", "claim-subject", "claim-source",
    "claim-corroboration", "claim-extraordinary", "claim-flags",
    "claim-evidence-name", "claim-evidence-url", "claim-evidence-role",
    "claim-evidence-stance", "claim-evidence-origin", "claim-evidence-passage",
    "claim-evidence-name-2", "claim-evidence-url-2", "claim-evidence-role-2",
    "claim-evidence-stance-2", "claim-evidence-origin-2", "claim-evidence-passage-2",
    "claim-evidence-error",
    "scanner-profile-label", "scanner-mode-help", "scanner-terminal",
    "scanner-results", "telemetry-scans", "telemetry-log-count",
    "telemetry-last-scan", "telemetry-source", "history-list",
    "history-export-button", "history-import-button", "history-import-file",
    "history-clear-button", "mobile-menu-toggle", "primary-nav"
  ];
  required.forEach(id => add(id, id === "scanner-form" ? "form" : "div"));
  add("scanner-mode", "select", "claim_check");
  add("scanner-query", "input", "");
  add("scanner-profile", "input", "");
  add("claim-subject", "select", "technology");
  add("claim-source", "select", "anonymous");
  add("claim-corroboration", "select", "0");
  add("claim-extraordinary", "select", "ordinary");
  add("claim-evidence-name", "input", "Battery Research Lab");
  add("claim-evidence-url", "input", "https://research.example.org/battery-report");
  add("claim-evidence-role", "select", "primary");
  add("claim-evidence-stance", "select", "supporting");
  add("claim-evidence-origin", "input", "battery-lab-root");
  add("claim-evidence-passage", "textarea",
    "The laboratory report records the measured cycle-life result under controlled conditions.");
  add("claim-evidence-name-2", "input", "");
  add("claim-evidence-url-2", "input", "");
  add("claim-evidence-role-2", "select", "reporting");
  add("claim-evidence-stance-2", "select", "contradicting");
  add("claim-evidence-origin-2", "input", "");
  add("claim-evidence-passage-2", "textarea", "");
  add("claim-evidence-error", "p");
  elements.get("oddity-scanner-drawer").hidden = true;

  const map = {
    getItem(key) {
      if (opts.failRead) throw new Error("storage access denied");
      return storage.has(key) ? storage.get(key) : null;
    },
    setItem(key, value) {
      if (opts.failWrite) throw new Error("storage is full or blocked");
      storage.set(key, String(value));
    },
    removeItem(key) {
      if (opts.failWrite) throw new Error("storage is full or blocked");
      storage.delete(key);
    }
  };
  const window = {
    OddityGrader: grader,
    localStorage: map,
    location: { hash: "" },
    confirm: () => true,
    matchMedia: () => ({ matches: true }),
    setTimeout: fn => { fn(); return 1; }
  };
  const sandbox = {
    window, document: doc, localStorage: map,
    fetch: async () => {
      if (opts.fetchError) throw new Error(opts.fetchError);
      return {
        ok: true, status: 200,
        json: async () => JSON.parse(JSON.stringify(statusLog))
      };
    },
    URL, console: { log() {}, warn() {}, error() {} },
    Date, Math, JSON, Promise, Number, String, Array, Object, Set, Map,
    Intl, TextEncoder
  };
  for (const file of BOOT_SOURCES) {
    vm.runInNewContext(file.source, sandbox, {
      filename: "site/assets/" + file.name
    });
  }
  vm.runInNewContext(CONSOLE_SOURCE, sandbox, {
    filename: "site/assets/console.js"
  });
  return { elements, storage, window, document: doc, listeners };
}

function submit(app) {
  let prevented = false;
  const handler = app.elements.get("scanner-form").listeners.submit;
  assert.equal(typeof handler, "function", "scanner form submit handler bound");
  handler({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true, "form submission stays in-page");
}

test("homepage claim flow grades, renders, and persists Vault + scan history", async () => {
  const app = createConsole();
  await new Promise(resolve => setTimeout(resolve, 0));

  const query = app.elements.get("scanner-query");
  query.value = "A new battery chemistry doubles verified cycle life in independent testing.";
  assert.equal(app.elements.get("claim-fields").hidden, false);

  submit(app);

  const results = app.elements.get("scanner-results");
  const article = results.children.find(node => node.tagName === "ARTICLE");
  assert.ok(article, "graded result article rendered");
  assert.match(article.children[0].textContent,
    /^Heuristic assessment: (?:[2-9]|[1-9][0-9])\/100 · /);
  assert.match(article.children[1].textContent, /Filed to (?:the )?local vault/);

  const vault = JSON.parse(app.storage.get(VAULT_KEY));
  assert.equal(vault.length, 1);
  assert.equal(vault[0].claim, query.value);
  assert.ok(vault[0].score >= 2 && vault[0].score <= 98);
  assert.equal(vault[0].subject, "technology");
  assert.equal(vault[0].outcome, null);
  assert.ok(vault[0].claimRecord, "structured evidence record stored");
  assert.equal(vault[0].claimRecord.investigation.searched, false);
  assert.equal(vault[0].claimRecord.investigation.counterSearched, false);
  assert.equal(vault[0].claimRecord.sources.length, 1);
  assert.equal(vault[0].claimRecord.sources[0].url,
    "https://research.example.org/battery-report");
  assert.equal(vault[0].claimRecord.evidence.length, 1);
  assert.equal(vault[0].claimRecord.evidence[0].stance, "supporting");
  assert.equal(vault[0].claimRecord.evidenceState, "insufficient-evidence",
    "supporting source alone is not called supported without a recorded counter-search");
  assert.equal(vault[0].evidenceCapture.provenance,
    "operator-supplied; not fetched or independently verified");
  assert.equal(vault[0].decision, undefined,
    "HODE is intentionally not loaded on the homepage critical path");
  assert.equal(vault[0].aciAction, undefined,
    "ACI is intentionally not loaded on the homepage critical path");

  const history = JSON.parse(app.storage.get(HISTORY_KEY));
  assert.equal(history.length, 1);
  assert.equal(history[0].mode, "claim_check");
  assert.equal(history[0].query, query.value);
  assert.equal(app.elements.get("telemetry-scans").textContent, "1");
  assert.match(app.elements.get("scanner-terminal").textContent,
    /claim_check: Heuristic assessment .* filed to local vault/);

  const restarted = createConsole(app.storage);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(restarted.elements.get("telemetry-scans").textContent, "1");
  assert.equal(restarted.elements.get("history-list").children.length, 1);
  assert.equal(JSON.parse(restarted.storage.get(VAULT_KEY)).length, 1);
});

test("scanner rejects an invalid X profile without filing a scan", () => {
  const app = createConsole();
  const mode = app.elements.get("scanner-mode");
  mode.value = "x_high_profile";
  mode.listeners.change();
  app.elements.get("scanner-query").value = "ApexVoidX";
  app.elements.get("scanner-profile").value = "@bad name";

  submit(app);

  assert.equal(app.elements.get("scanner-profile-error").hidden, false);
  assert.match(app.elements.get("scanner-profile-error").textContent,
    /1–15 letters, numbers, or underscores/);
  assert.equal(app.elements.get("scanner-profile").attributes["aria-invalid"], "true");
  assert.equal(app.storage.has(HISTORY_KEY), false);
  assert.equal(app.elements.get("telemetry-scans").textContent, "0");
  assert.match(app.elements.get("scanner-terminal").textContent, /ERROR.*username/i);
});

test("status-log lookup loads local data and records a restart-safe result", async () => {
  const app = createConsole();
  await new Promise(resolve => setTimeout(resolve, 0));
  const mode = app.elements.get("scanner-mode");
  mode.value = "log_lookup";
  mode.listeners.change();
  app.elements.get("scanner-query").value = "SYSTEM STATUS";

  submit(app);

  const results = app.elements.get("scanner-results");
  assert.ok(results.children.length > 0);
  assert.equal(results.children[0].tagName, "ARTICLE");
  assert.match(results.children[0].children[0].textContent, /SYSTEM STATUS/i);
  assert.match(app.elements.get("telemetry-source").textContent, /Loaded/);
  const history = JSON.parse(app.storage.get(HISTORY_KEY));
  assert.equal(history[0].mode, "log_lookup");
  assert.match(history[0].summary, /status-log match/i);
});

test("corrupt Vault bytes are quarantined and never overwritten by a claim scan", async () => {
  const corrupt = "{this is not valid vault JSON";
  const seeded = new Map([[VAULT_KEY, corrupt]]);
  const app = createConsole(seeded);
  await new Promise(resolve => setTimeout(resolve, 0));
  app.elements.get("scanner-query").value = "A test claim with a deliberately corrupted local vault.";
  submit(app);

  const article = app.elements.get("scanner-results").children[0];
  assert.ok(article);
  assert.match(article.children[1].textContent, /NOT filed to (?:the )?local vault/);
  assert.equal(app.storage.get(VAULT_KEY), corrupt,
    "original corrupt bytes remain unchanged");
  const quarantineKey = Array.from(app.storage.keys()).find(key =>
    key.startsWith(VAULT_KEY + ".quarantine."));
  assert.ok(quarantineKey, "corrupt bytes have a quarantine copy");
  assert.equal(app.storage.get(quarantineKey), corrupt,
    "quarantine copy is byte-exact");
});

test("storage denial degrades visibly without claiming persistence", async () => {
  const app = createConsole(undefined, { failRead: true, failWrite: true });
  await new Promise(resolve => setTimeout(resolve, 0));
  app.elements.get("scanner-query").value = "A test claim while browser storage is denied.";
  submit(app);

  const article = app.elements.get("scanner-results").children[0];
  assert.ok(article, "grading still renders");
  assert.match(article.children[0].textContent, /^Heuristic assessment:/);
  assert.match(article.children[1].textContent, /NOT filed to (?:the )?local vault/);
  assert.match(app.elements.get("scanner-terminal").textContent,
    /NOT filed to the vault|NOT filed to the local vault/i);
  assert.equal(app.storage.has(VAULT_KEY), false);
  assert.equal(app.storage.has(HISTORY_KEY), false);
});

test("empty claim is rejected before grading, Vault filing, or history write", () => {
  const app = createConsole();
  app.elements.get("scanner-query").value = "   ";
  submit(app);

  assert.equal(app.elements.get("scanner-query-error").hidden, false);
  assert.match(app.elements.get("scanner-query-error").textContent,
    /Enter a phrase/);
  assert.equal(app.storage.has(VAULT_KEY), false);
  assert.equal(app.storage.has(HISTORY_KEY), false);
  assert.equal(app.elements.get("telemetry-scans").textContent, "0");
});


function validHistoryRecord(id) {
  return {
    id, scannedAt: "2026-12-29T12:00:00.000Z",
    mode: "claim_check", query: "recovered claim",
    summary: "Imported from a verified local backup", resultCount: 1
  };
}

test("corrupt scan history is quarantined byte-exactly and never auto-overwritten", async () => {
  const corrupt = "{history bytes must not be discarded";
  const seeded = new Map([[HISTORY_KEY, corrupt]]);
  const app = createConsole(seeded);
  await new Promise(resolve => setTimeout(resolve, 0));

  const quarantineKey = Array.from(app.storage.keys()).find(key =>
    key.startsWith(HISTORY_KEY + ".quarantine."));
  assert.ok(quarantineKey, "exact original bytes are quarantined");
  assert.equal(app.storage.get(quarantineKey), corrupt);
  assert.equal(app.storage.get(HISTORY_KEY), corrupt);

  app.elements.get("scanner-query").value = "A valid claim while history is corrupt.";
  submit(app);

  assert.equal(app.storage.get(HISTORY_KEY), corrupt,
    "automatic scan must not overwrite corrupt bytes");
  assert.equal(app.storage.get(quarantineKey), corrupt);
  assert.match(app.elements.get("scanner-terminal").textContent,
    /history NOT saved|corrupt original data is preserved/i);
});

test("malformed history records quarantine the entire payload instead of silently filtering", async () => {
  const malformed = JSON.stringify([
    validHistoryRecord("valid-prefix-record"),
    { id: "broken", mode: "unsupported-mode" }
  ]);
  const seeded = new Map([[HISTORY_KEY, malformed]]);
  const app = createConsole(seeded);
  await new Promise(resolve => setTimeout(resolve, 0));

  const quarantineKey = Array.from(app.storage.keys()).find(key =>
    key.startsWith(HISTORY_KEY + ".quarantine."));
  assert.ok(quarantineKey);
  assert.equal(app.storage.get(quarantineKey), malformed);
  assert.equal(app.storage.get(HISTORY_KEY), malformed);
  assert.equal(app.elements.get("history-list").children[0].textContent,
    "No scans saved yet.");
});

test("explicit history import restores from backup but keeps corrupt original quarantined", async () => {
  const corrupt = "{bad history preserved for explicit restore";
  const seeded = new Map([[HISTORY_KEY, corrupt]]);
  const app = createConsole(seeded);
  await new Promise(resolve => setTimeout(resolve, 0));

  const payload = {
    schemaVersion: 1,
    history: [validHistoryRecord("restored-record-1")]
  };
  const file = {
    size: JSON.stringify(payload).length,
    text: async () => JSON.stringify(payload)
  };
  const input = app.elements.get("history-import-file");
  input.files = [file];
  await input.listeners.change();

  const restored = JSON.parse(app.storage.get(HISTORY_KEY));
  assert.equal(restored.length, 1);
  assert.equal(restored[0].id, "restored-record-1");
  const quarantineKey = Array.from(app.storage.keys()).find(key =>
    key.startsWith(HISTORY_KEY + ".quarantine."));
  assert.ok(quarantineKey);
  assert.equal(app.storage.get(quarantineKey), corrupt);
  assert.match(app.elements.get("scanner-terminal").textContent,
    /Imported 1 valid history record.*quarantine/i);
});

test("explicit confirmed clear removes corrupt history only after exact quarantine", async () => {
  const corrupt = "{corrupt history before explicit clear";
  const seeded = new Map([[HISTORY_KEY, corrupt]]);
  const app = createConsole(seeded);
  await new Promise(resolve => setTimeout(resolve, 0));

  app.elements.get("history-clear-button").click();

  assert.equal(app.storage.get(HISTORY_KEY), undefined);
  const quarantineKey = Array.from(app.storage.keys()).find(key =>
    key.startsWith(HISTORY_KEY + ".quarantine."));
  assert.ok(quarantineKey);
  assert.equal(app.storage.get(quarantineKey), corrupt);
  assert.equal(app.elements.get("telemetry-scans").textContent, "0");
});

test("history recovery is blocked when exact quarantine cannot be written", async () => {
  const corrupt = "{do not overwrite when quarantine write fails";
  const seeded = new Map([[HISTORY_KEY, corrupt]]);
  const app = createConsole(seeded, { failWrite: true });
  await new Promise(resolve => setTimeout(resolve, 0));

  const q = Array.from(app.storage.keys()).filter(key =>
    key.startsWith(HISTORY_KEY + ".quarantine."));
  assert.equal(q.length, 0);
  app.elements.get("scanner-query").value = "Claim when history quarantine storage is denied.";
  submit(app);
  assert.equal(app.storage.get(HISTORY_KEY), corrupt);
  assert.match(app.elements.get("scanner-terminal").textContent,
    /NOT saved|could not be quarantined/i);
});


test("scanner records supporting and contradictory passages as contested without claiming verification", async () => {
  const app = createConsole();
  await new Promise(resolve => setTimeout(resolve, 0));
  app.elements.get("scanner-query").value =
    "The battery chemistry retains 90 percent capacity after 1000 cycles.";
  app.elements.get("claim-evidence-name-2").value = "Independent Test Institute";
  app.elements.get("claim-evidence-url-2").value =
    "https://independent.example.net/battery-replication";
  app.elements.get("claim-evidence-role-2").value = "expert";
  app.elements.get("claim-evidence-stance-2").value = "contradicting";
  app.elements.get("claim-evidence-origin-2").value = "independent-test-institute";
  app.elements.get("claim-evidence-passage-2").value =
    "The independent replication found only 71 percent retained capacity after the same cycle count.";
  submit(app);

  const vault = JSON.parse(app.storage.get(VAULT_KEY));
  const record = vault[0];
  assert.equal(record.claimRecord.sources.length, 2);
  assert.equal(record.claimRecord.evidence.length, 2);
  assert.equal(record.claimRecord.evidenceState, "contested");
  assert.equal(record.evidenceCapture.supportingRoots, 1);
  assert.equal(record.evidenceCapture.contradictingRoots, 1);
  const article = app.elements.get("scanner-results").children.find(
    node => node.tagName === "ARTICLE"
  );
  assert.match(article.children[1].textContent, /Evidence state: contested/);
  assert.match(article.children[1].textContent,
    /operator-supplied, not fetched or independently verified/);
  assert.equal(record.claimRecord.investigation.counterSearched, false);
});

test("scanner rejects malformed HTTPS evidence URLs and short passages before grading or filing", () => {
  const badUrl = createConsole();
  badUrl.elements.get("claim-evidence-url").value =
    "https://trusted.example@evil.example/report";
  submit(badUrl);
  assert.equal(badUrl.elements.get("claim-evidence-error").hidden, false);
  assert.match(badUrl.elements.get("claim-evidence-error").textContent,
    /public HTTPS URL/);
  assert.equal(badUrl.storage.has(VAULT_KEY), false);
  assert.equal(badUrl.storage.has(HISTORY_KEY), false);

  const shortPassage = createConsole();
  shortPassage.elements.get("claim-evidence-passage").value = "Too short.";
  submit(shortPassage);
  assert.match(shortPassage.elements.get("claim-evidence-error").textContent,
    /20–2,000 characters/);
  assert.equal(shortPassage.storage.has(VAULT_KEY), false);
});

test("scanner rejects partial second-source entries instead of silently dropping them", () => {
  const app = createConsole();
  app.elements.get("claim-evidence-name-2").value = "Second source";
  app.elements.get("claim-evidence-url-2").value = "";
  app.elements.get("claim-evidence-passage-2").value =
    "A second source was started but has no citation URL, so it must not be silently ignored.";
  submit(app);
  assert.match(app.elements.get("claim-evidence-error").textContent,
    /Evidence source 2: enter its HTTPS URL/);
  assert.equal(app.storage.has(VAULT_KEY), false);
});
