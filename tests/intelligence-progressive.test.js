"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const HTML = fs.readFileSync(
  path.join(ROOT, "site/intelligence/index.html"), "utf8");
const LOADER = fs.readFileSync(
  path.join(ROOT, "site/assets/intelligence-progressive.js"), "utf8");

const CORE_SCRIPTS = [
  "../assets/claim-id.js",
  "../assets/atomic-store.js",
  "../assets/evidence-foundation.js",
  "../assets/learning.js",
  "../assets/intelligence.js",
  "../assets/intelligence-progressive.js"
];
const ADVANCED_SCRIPTS = [
  "aci.js", "hode.js", "competitive-engine.js", "ce-assessment-store.js",
  "unknowns-register.js", "competitive-engine-ui.js", "prediction-ledger.js",
  "resolution-due-queue.js", "resolution-due-queue-ui.js",
  "prediction-ledger-ui.js", "core-schema.js", "domain-adapters.js",
  "platform-flow.js", "platform-ui.js"
];
const EXPERIMENTAL_SCRIPTS = [
  "beyond-frontier.js", "superstructure.js", "multiplication.js",
  "possibility.js", "runtime.js", "resilience.js", "native-browsing.js",
  "native-intelligence.js", "native-intelligence-ui.js", "native-store.js",
  "native-store-ui.js", "stewardship.js", "stewardship-ui.js",
  "learning-experiment.js", "three-role.js", "three-role-store.js",
  "human-audit-labelling.js", "evaluation-ui.js", "human-audit-ui.js"
];

class FakeDetails {
  constructor(group, statusId, status) {
    this.open = false;
    this.dataset = {};
    this.attributes = {
      "data-load-group": group,
      "data-status-id": statusId
    };
    this.status = status;
    this.listeners = Object.create(null);
  }
  getAttribute(name) { return this.attributes[name] || null; }
  addEventListener(name, fn) { this.listeners[name] = fn; }
}

function makeLoader(options) {
  const opts = options || {};
  const loaded = [];
  const failed = new Set(opts.fail || []);
  const advancedStatus = { textContent: "" };
  const experimentalStatus = { textContent: "" };
  const details = [
    new FakeDetails("advanced", "advanced-status", advancedStatus),
    new FakeDetails("experimental", "experimental-status", experimentalStatus)
  ];
  const document = {
    querySelectorAll(selector) {
      assert.equal(selector, "details[data-load-group]");
      return details;
    },
    getElementById(id) {
      return id === "advanced-status" ? advancedStatus
        : id === "experimental-status" ? experimentalStatus : null;
    },
    createElement(tag) {
      assert.equal(tag, "script");
      return {
        src: "",
        async: true,
        listeners: Object.create(null),
        addEventListener(name, fn) { this.listeners[name] = fn; },
        remove() {}
      };
    },
    head: {
      appendChild(script) {
        loaded.push(script.src);
        const name = script.src.split("/").pop();
        if (failed.has(name)) script.listeners.error();
        else script.listeners.load();
      }
    }
  };
  const sandbox = { document, window: {}, Array, Object, Promise };
  sandbox.window = sandbox;
  vm.runInNewContext(LOADER, sandbox, {
    filename: "site/assets/intelligence-progressive.js"
  });
  return { api: sandbox.ApexIntelligenceProgressive, loaded, details,
    advancedStatus, experimentalStatus };
}

test("Intelligence page presents truthful maturity before Advanced and Experimental surfaces", () => {
  assert.match(HTML, /System maturity — what is ready, and what is not/);
  assert.match(HTML, /No subsystem is independently validated as Production-ready/);
  assert.match(HTML, /Scanner + heuristic grader/);
  assert.match(HTML, /Evidence record/);
  assert.match(HTML, /Verdict Vault + scan history/);
  assert.match(HTML, /Lesson \/ retrospective loop: Mechanism-only/);
  assert.match(HTML, /Prediction Ledger/);
  assert.match(HTML, /Experimental \/ Mechanism-only/);
  assert.match(HTML, /id="advanced-workspace"[^>]*data-load-group="advanced"/);
  assert.match(HTML, /id="experimental-discovery"[^>]*data-load-group="experimental"/);
  assert.match(HTML, /id="experimental-native"[^>]*data-load-group="experimental"/);
});

test("Intelligence initial script list contains Core only", () => {
  const refs = [...HTML.matchAll(/<script[^>]+src="([^"]+)"[^>]*><\/script>/g)]
    .map(match => match[1]);
  assert.deepEqual(refs, CORE_SCRIPTS);
  for (const name of ADVANCED_SCRIPTS.concat(EXPERIMENTAL_SCRIPTS))
    assert.ok(!refs.some(ref => ref.endsWith("/" + name)),
      name + " must not be eager-loaded");
});

test("Advanced scripts load only on opening; Experimental loads Advanced prerequisites first", async () => {
  const page = makeLoader();
  assert.deepEqual(page.loaded, [], "no optional module loads during Core boot");
  assert.equal(typeof page.api.loadAdvanced, "function");
  await page.details[0].listeners.toggle.call(page.details[0]);
  assert.deepEqual(page.loaded.map(x => x.split("/").pop()), ADVANCED_SCRIPTS);
  assert.match(page.advancedStatus.textContent, /Advanced tools loaded/);
  const afterAdvanced = page.loaded.length;

  await page.details[1].listeners.toggle.call(page.details[1]);
  assert.equal(page.loaded.length, afterAdvanced + EXPERIMENTAL_SCRIPTS.length);
  assert.deepEqual(
    page.loaded.slice(afterAdvanced).map(x => x.split("/").pop()),
    EXPERIMENTAL_SCRIPTS
  );
  assert.match(page.experimentalStatus.textContent, /Experimental tools loaded/);
});

test("an optional Advanced script failure is isolated and reported without blocking other modules", async () => {
  const page = makeLoader({ fail: ["aci.js"] });
  await page.details[0].listeners.toggle.call(page.details[0]);
  assert.equal(page.loaded.length, ADVANCED_SCRIPTS.length);
  assert.ok(page.loaded.some(x => x.endsWith("/aci.js")));
  assert.ok(page.loaded.some(x => x.endsWith("/competitive-engine.js")));
  assert.match(page.advancedStatus.textContent, /aci\.js/);
  assert.match(page.advancedStatus.textContent, /Core Signals, Evidence and Vault remain available/);
});
