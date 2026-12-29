"use strict";
/* Real Intelligence page signal-capture interaction.
   Runs the shipped atomic-store.js + intelligence.js in a minimal DOM VM.
   Network returns an empty local published-data fixture; all draft writes
   are made through the real browser storage module and never published. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const ATOMIC_SOURCE = fs.readFileSync(
  path.join(ROOT, "site/assets/atomic-store.js"), "utf8");
const INTELLIGENCE_SOURCE = fs.readFileSync(
  path.join(ROOT, "site/assets/intelligence.js"), "utf8");
const STORE_KEY = "oddity-intelligence-signals-v1";

class FakeElement {
  constructor(tag, id, document) {
    this.tagName = String(tag || "div").toUpperCase();
    this.id = id || "";
    this.ownerDocument = document;
    this.children = [];
    this.listeners = Object.create(null);
    this.attributes = Object.create(null);
    this.dataset = {};
    this.className = "";
    this.value = "";
    this.defaultValue = "";
    this.text = "";
    this.files = [];
    this.parentNode = null;
    this.classList = {
      names: new Set(),
      add: (...names) => names.forEach(x => this.classList.names.add(x)),
      remove: (...names) => names.forEach(x => this.classList.names.delete(x)),
      contains: name => this.classList.names.has(name),
      toggle: (name, force) => {
        const next = force === undefined
          ? !this.classList.names.has(name) : !!force;
        if (next) this.classList.names.add(name);
        else this.classList.names.delete(name);
        return next;
      }
    };
  }
  get textContent() { return this.text; }
  get lastElementChild() { return this.children.length ? this.children[this.children.length - 1] : null; }
  set textContent(value) {
    this.text = String(value == null ? "" : value);
    this.children = [];
  }
  addEventListener(type, callback) { this.listeners[type] = callback; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] || null; }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  append(...children) { children.forEach(child => this.appendChild(child)); }
  remove() {
    if (!this.parentNode) return;
    const at = this.parentNode.children.indexOf(this);
    if (at >= 0) this.parentNode.children.splice(at, 1);
    this.parentNode = null;
  }
  click() {
    if (this.listeners.click)
      this.listeners.click({ target: this, preventDefault() {} });
  }
  focus() { this.ownerDocument.activeElement = this; }
  querySelectorAll() { return []; }
  reset() {
    if (!this.fields) return;
    for (const field of Object.values(this.fields))
      field.value = field.defaultValue;
  }
}

function makePage(options) {
  const opts = options || {};
  const elements = new Map();
  const tabs = [];
  let document;
  function add(id, tag, value) {
    const el = new FakeElement(tag, id, document);
    if (value !== undefined) el.value = value;
    elements.set(id, el);
    return el;
  }
  document = {
    baseURI: "https://apexvoidx.test/intelligence/",
    activeElement: null,
    body: new FakeElement("body", "body", null),
    getElementById(id) { return elements.get(id) || null; },
    createElement(tag) { return new FakeElement(tag, "", document); },
    querySelectorAll(selector) {
      return selector === "[data-category]" ? tabs : [];
    },
    contains(node) {
      function visit(parent) {
        if (parent === node) return true;
        return (parent.children || []).some(visit);
      }
      return visit(this.body) || [...elements.values()].some(visit);
    }
  };

  [
    ["published-results", "div"], ["draft-results", "div"],
    ["intelligence-status", "p"], ["signal-count", "p"],
    ["published-count", "span"], ["draft-count", "span"],
    ["category-title", "h2"], ["signal-storage-note", "p"],
    ["signal-form", "form"], ["signals-export-button", "button"],
    ["signals-import-button", "button"], ["signals-import-file", "input"],
    ["signal-topic", "input", ""], ["signal-observation", "textarea", ""],
    ["signal-source-url", "input", ""], ["signal-strength", "input", "50"],
    ["signal-evidence-grade", "input", ""], ["signal-category", "select", "signals"],
    ["signal-tags", "input", ""], ["published-title", "h3"]
  ].forEach(([id, tag, value]) => add(id, tag, value));

  const form = elements.get("signal-form");
  form.fields = {
    topic: elements.get("signal-topic"),
    observation: elements.get("signal-observation"),
    sourceUrl: elements.get("signal-source-url"),
    signalStrength: elements.get("signal-strength"),
    evidenceGrade: elements.get("signal-evidence-grade"),
    category: elements.get("signal-category"),
    tags: elements.get("signal-tags")
  };
  form.reset = function () {
    this.fields.topic.value = "";
    this.fields.observation.value = "";
    this.fields.sourceUrl.value = "";
    this.fields.signalStrength.value = "50";
    this.fields.evidenceGrade.value = "";
    this.fields.category.value = "signals";
    this.fields.tags.value = "";
  };

  for (const category of ["signals", "narratives", "watchlist"]) {
    const tab = new FakeElement("button", "tab-" + category, document);
    tab.dataset.category = category;
    tabs.push(tab);
  }

  const values = new Map();
  if (opts.seed) for (const [key, value] of opts.seed) values.set(key, value);
  const storage = {
    get length() { return values.size; },
    key(index) { return Array.from(values.keys())[index] || null; },
    getItem(key) {
      if (opts.failRead) throw new Error("storage read denied");
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      if (opts.failWrite) throw new Error("storage write denied");
      values.set(key, String(value));
    },
    removeItem(key) {
      if (opts.failWrite) throw new Error("storage remove denied");
      values.delete(key);
    }
  };
  const window = {
    localStorage: storage,
    confirm: () => opts.confirm === undefined ? true : opts.confirm,
    setTimeout: fn => { fn(); return 1; }
  };
  const sandbox = {
    window, document, localStorage: storage, URL, Date, JSON, Math, Map, Set,
    Array, Object, Number, String, Promise, Intl,
    console: { log() {}, warn() {}, error() {} },
    fetch: async () => ({
      ok: opts.fetchFailure ? false : true,
      status: opts.fetchFailure ? 503 : 200,
      json: async () => ({ schemaVersion: 2, signals: [] })
    }),
    FormData: class {
      constructor(target) { this.target = target; }
      get(name) {
        const field = this.target.fields[name];
        return field ? field.value : null;
      }
    }
  };
  vm.runInNewContext(ATOMIC_SOURCE, sandbox, { filename: "atomic-store.js" });
  vm.runInNewContext(INTELLIGENCE_SOURCE, sandbox, { filename: "intelligence.js" });
  return { elements, values, storage, window, document, tabs };
}

async function settle() {
  await new Promise(resolve => setTimeout(resolve, 0));
}

function fillDraft(app, values) {
  app.elements.get("signal-topic").value = values.topic;
  app.elements.get("signal-observation").value = values.observation;
  app.elements.get("signal-source-url").value = values.sourceUrl;
  app.elements.get("signal-strength").value =
    values.signalStrength === undefined ? "74" : String(values.signalStrength);
  app.elements.get("signal-evidence-grade").value =
    values.evidenceGrade === undefined ? "" : String(values.evidenceGrade);
  app.elements.get("signal-category").value = values.category || "signals";
  app.elements.get("signal-tags").value = values.tags || "";
}
function submitDraft(app) {
  let prevented = false;
  const handler = app.elements.get("signal-form").listeners.submit;
  assert.equal(typeof handler, "function", "real signal submit handler was bound");
  handler({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true, "form stays in this page");
}
function findButtons(root, predicate, out) {
  out = out || [];
  if (root.tagName === "BUTTON" && predicate(root)) out.push(root);
  (root.children || []).forEach(child => findButtons(child, predicate, out));
  return out;
}

test("Intelligence Add Signal saves a validated local Draft and restores it after reload", async () => {
  const app = makePage();
  await settle();
  fillDraft(app, {
    topic: "Battery cycle-life announcement",
    observation: "The company reports improved cycle life; independent testing is not yet attached.",
    sourceUrl: "https://research.example.org/battery-report",
    signalStrength: 74,
    evidenceGrade: 61,
    tags: "battery, research, battery"
  });
  submitDraft(app);

  const saved = JSON.parse(app.values.get(STORE_KEY));
  assert.equal(saved.length, 1);
  assert.equal(saved[0].topic, "Battery cycle-life announcement");
  assert.equal(saved[0].signalStrength, 74);
  assert.equal(saved[0].evidenceGrade, 61);
  assert.equal(saved[0].status, "Draft");
  assert.equal(saved[0].published, false);
  assert.deepEqual(saved[0].tags, ["battery", "research"]);
  assert.equal(app.elements.get("draft-count").textContent, "1");
  assert.equal(app.elements.get("published-count").textContent, "0");
  assert.match(app.elements.get("signal-storage-note").textContent,
    /Draft saved in this browser/);

  const restarted = makePage({ seed: app.values });
  await settle();
  assert.equal(restarted.elements.get("draft-count").textContent, "1");
  assert.equal(restarted.elements.get("published-count").textContent, "0");
  assert.equal(JSON.parse(restarted.values.get(STORE_KEY))[0].published, false);
});

test("Intelligence rejects credentialed URLs and invalid grades without writing", async () => {
  const app = makePage();
  await settle();
  fillDraft(app, {
    topic: "Unsafe source URL",
    observation: "A deliberately invalid source URL must be rejected.",
    sourceUrl: "https://trusted.example@evil.example/report",
    signalStrength: 50
  });
  submitDraft(app);
  assert.equal(app.values.has(STORE_KEY), false);
  assert.match(app.elements.get("signal-storage-note").textContent,
    /valid https source URL/);

  fillDraft(app, {
    topic: "Invalid evidence grade",
    observation: "Out-of-range grades cannot be stored.",
    sourceUrl: "https://research.example.org/report",
    signalStrength: 50,
    evidenceGrade: 99
  });
  submitDraft(app);
  assert.equal(app.values.has(STORE_KEY), false);
  assert.match(app.elements.get("signal-storage-note").textContent,
    /Evidence grade must be a whole number from 2 to 98/);
});

test("Intelligence publication requires explicit owner approval and remains local-only", async () => {
  const cancelled = makePage({ confirm: false });
  await settle();
  fillDraft(cancelled, {
    topic: "Owner-gated signal",
    observation: "Draft must remain a Draft when approval is cancelled.",
    sourceUrl: "https://research.example.org/owner-gate",
    signalStrength: 55
  });
  submitDraft(cancelled);
  const cancelButton = findButtons(cancelled.elements.get("draft-results"),
    b => /Promote to Published/.test(b.textContent))[0];
  assert.ok(cancelButton);
  cancelButton.click();
  assert.equal(JSON.parse(cancelled.values.get(STORE_KEY))[0].published, false);
  assert.match(cancelled.elements.get("signal-storage-note").textContent,
    /Promotion cancelled/);

  const approved = makePage({ confirm: true });
  await settle();
  fillDraft(approved, {
    topic: "Explicit owner approval",
    observation: "Local promotion is not public publication.",
    sourceUrl: "https://research.example.org/owner-approved",
    signalStrength: 88
  });
  submitDraft(approved);
  const approveButton = findButtons(approved.elements.get("draft-results"),
    b => /Promote to Published/.test(b.textContent))[0];
  assert.ok(approveButton);
  approveButton.click();

  const local = JSON.parse(approved.values.get(STORE_KEY));
  assert.equal(local[0].published, true);
  assert.equal(local[0].status, "Published");
  assert.equal(local[0].approval.actor, "owner-local");
  assert.equal(local[0].approval.scope,
    "local-browser-only; public requires owner data-file update");
  assert.equal(approved.elements.get("published-count").textContent, "1");
  assert.match(approved.elements.get("signal-storage-note").textContent,
    /Export JSON and update the published data file to make it public/);
});

test("Intelligence storage failure is visible and never claims a saved draft", async () => {
  const app = makePage({ failWrite: true });
  await settle();
  fillDraft(app, {
    topic: "Storage-denied signal",
    observation: "Persistence failure must not be called a successful draft.",
    sourceUrl: "https://research.example.org/storage",
    signalStrength: 51
  });
  submitDraft(app);
  assert.equal(app.values.has(STORE_KEY), false);
  assert.match(app.elements.get("signal-storage-note").textContent,
    /Could not save signals in this browser/);
});
