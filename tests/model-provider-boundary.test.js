"use strict";
/* Model provider boundary acceptance tests.
   Demonstrated invariants pin the current zero-provider architecture so a
   future integration cannot silently create dependence. Proposed adapter
   behaviours are todo: NullAdapter (v1 item 3), failure-as-data guard
   (item 4) and Null/Mock substitution via the production caller
   (item 5) exist; real-provider behaviours would be fabrication.
   See docs/architecture/model-provider-boundary-audit.md */
const test = require("node:test"), assert = require("node:assert");
const fs = require("node:fs"), path = require("node:path");
const root = path.join(__dirname, "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");
function walk(dir, ext, out = []) {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) walk(rel, ext, out);
    else if (ext.some(x => e.name.endsWith(x))) out.push(rel);
  }
  return out;
}
const shippedJs = walk("site", [".js"]);
const shippedHtml = walk("site", [".html"]);

test("no AI provider endpoint, SDK, or model name in shipped code", () => {
  const provider = /\b(openai|anthropic|claude|gemini|ollama|huggingface|mistral|cohere)\b|gpt-[0-9]|api\.openai|generativelanguage/i;
  for (const f of [...shippedJs, ...shippedHtml]) {
    assert.ok(!provider.test(read(f)), f + " references an AI provider");
  }
});

test("network egress is exactly three application fetches plus two service-worker fetches; no sockets/beacons", () => {
  const fetchSites = [];
  for (const f of shippedJs) {
    const src = read(f);
    assert.ok(!/WebSocket|EventSource|sendBeacon|XMLHttpRequest/.test(src), f);
    for (const m of src.matchAll(/fetch\(/g)) fetchSites.push(f);
  }
  assert.deepStrictEqual(fetchSites.sort(), [
    "site/assets/console.js",
    "site/assets/intelligence.js",
    "site/assets/native-browsing.js",
    "site/sw.js",
    "site/sw.js"
  ]);
});

test("same-origin fetches stay same-origin; external fetch is allowlist-gated", () => {
  assert.match(read("site/assets/console.js"), /fetch\(new URL\("data\/status-log\.json"/);
  assert.match(read("site/assets/intelligence.js"), /fetch\("\.\.\/data\/intelligence-signals\.json"/);
  const nb = read("site/assets/native-browsing.js");
  for (const origin of ["https://hn.algolia.com", "https://api.openalex.org",
    "https://api.crossref.org", "https://earthquake.usgs.gov",
    "https://en.wikipedia.org", "https://api.dexscreener.com"]) {
    assert.ok(nb.includes(origin), "allowlist missing " + origin);
  }
});

test("CSP connect-src matches the allowlist; other pages are self-only", () => {
  const intel = read("site/intelligence/index.html");
  const csp = intel.match(/connect-src ([^;]+);/)[1].trim().split(/\s+/).sort();
  assert.deepStrictEqual(csp, ["'self'", "https://api.crossref.org",
    "https://api.dexscreener.com", "https://api.github.com",
    "https://api.openalex.org", "https://earthquake.usgs.gov",
    "https://en.wikipedia.org", "https://hn.algolia.com"]);
  for (const page of ["site/index.html", "site/scanner/index.html"]) {
    assert.match(read(page), /connect-src 'self';/, page);
  }
});

test("grader runs deterministically with zero provider/network", () => {
  const grader = require("../site/assets/grader.js");
  const input = { claim: "Reservoir level rose 12 percent in March 2026",
    subject: "science", source: "primary", flags: ["dated"] };
  const a = grader.grade(input), b = grader.grade(input);
  assert.deepStrictEqual(a, b);
  assert.ok(a.score >= 2 && a.score <= 98);
});

test("stewardship blocks credential-like field names but is not an arbitrary secret-value scanner", () => {
  const stewardship = read("site/assets/stewardship.js");
  // New base: secret refusal is name-based (api key/token/etc.), no sk- shape scan.
  assert.match(stewardship, /api\[\\s_-\]\?key/);
  assert.match(stewardship, /Secret-field refusal is name-based/);
});

test("offline operation: native grading unchanged with NullAdapter present", async () => {
  const runtime = require("../site/assets/runtime.js");
  const adapter = runtime.createNullAdapter();
  assert.strictEqual(runtime.isModelAdapter(adapter), true);
  assert.strictEqual(adapter.capabilities().offline, true);
  const realFetch = globalThis.fetch; let egress = 0;
  globalThis.fetch = () => { egress++; throw new Error("offline"); };
  try {
    const grader = require("../site/assets/grader.js");
    const input = { claim: "Reservoir level rose 12 percent in March 2026",
      subject: "science", source: "primary", flags: ["dated"] };
    assert.deepStrictEqual(grader.grade(input), grader.grade(input));
    const r = await adapter.complete({ task: "summarize", input: "x" });
    assert.deepStrictEqual([r.ok, r.reason, r.providerId],
      [false, "unavailable", "null"]);
    assert.strictEqual(egress, 0);
  } finally { globalThis.fetch = realFetch; }
});

test("provider substitution: Null/Mock swap at one production call site, untrusted+attributable", async () => {
  const runtime = require("../site/assets/runtime.js");
  /* Production wiring is present in shipped code: intelligence.js
     holds the caller (Null default); runtime.js is the call site. */
  const intel = read("site/assets/intelligence.js");
  assert.match(intel, /createModelAssist\(\)/);
  assert.match(read("site/assets/runtime.js"), /invokeAdapter\(current/);
  const realFetch = globalThis.fetch; let egress = 0;
  globalThis.fetch = () => { egress++; throw new Error("offline"); };
  try {
    const assist = runtime.createModelAssist();
    const callSite = a => a.assist(
      { task: "summarize", input: "claim text" }, { timeoutMs: 1000 });
    const rNull = await callSite(assist);
    assert.deepStrictEqual(
      [rNull.ok, rNull.reason, rNull.providerId, rNull.untrusted],
      [false, "unavailable", "null", true]);
    assert.strictEqual(assist.setAdapter(runtime.createMockAdapter()).ok, true);
    const rMock = await callSite(assist);
    assert.strictEqual(rMock.ok, true);
    assert.deepStrictEqual(
      [rMock.providerId, rMock.untrusted, rMock.reasoningClass],
      ["mock", true, "mock"]);
    assert.strictEqual(assist.setAdapter(runtime.createNullAdapter()).ok, true);
    assert.strictEqual((await callSite(assist)).providerId, "null");
    assert.strictEqual(egress, 0, "substitution needs no network");
  } finally { globalThis.fetch = realFetch; }
});

test("item 3 default: shipped wiring selects NullAdapter with no provider configured", async () => {
  /* Actual default selection, not manual construction: load the
     shipped runtime + intelligence modules in a VM with no
     provider configured anywhere, let intelligence init run its
     real bindRuntimeControls/renderRuntime path, and read the
     adapter the shipped summary reports. Fetch is poisoned and
     counted; any hidden remote fallback would record egress. */
  const vm = require("node:vm");
  const appended = [];
  const el = () => ({ addEventListener() {}, textContent: "",
    className: "", dataset: {}, value: "", checked: false,
    classList: { toggle() {} }, setAttribute() {},
    appendChild(c) { appended.push(c.textContent || ""); },
    append() {}, querySelectorAll: () => [] });
  let egress = 0; const fetched = [];
  const sandbox = { console, URL, Date, JSON, Map, Set, Array, Object,
    Promise, setTimeout, clearTimeout,
    document: { getElementById: () => el(), querySelectorAll: () => [],
      createElement: () => el(), body: el() },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: async url => { egress++; fetched.push(String(url));
      throw new Error("offline in test"); } };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  /* Shipped order: intelligence loads first, runtime is
     lazy-loaded (Experimental group), then the loader calls
     initializeRuntimeControls(). Mirror that exactly. */
  vm.runInContext(read("site/assets/intelligence.js"), sandbox);
  vm.runInContext(read("site/assets/runtime.js"), sandbox);
  assert.strictEqual(typeof sandbox.window.ApexRuntime.createModelAssist,
    "function");
  sandbox.window.ApexVoidXIntelligenceUI.initializeRuntimeControls();
  const summary = appended.join("\n");
  assert.match(summary, /Model assist adapter: null/,
    "shipped default is NullAdapter, summary was: " + summary);
  assert.doesNotMatch(summary, /Model assist adapter: (mock|unavailable)/);
  /* No provider was configured or swapped in shipped code: the
     only construction is the no-argument default, and shipped
     intelligence code never calls setAdapter. */
  const intel = read("site/assets/intelligence.js");
  assert.match(intel, /createModelAssist\(\)/);
  for (const f of shippedJs) {
    if (f === "site/assets/runtime.js") continue;
    assert.doesNotMatch(read(f), /\.setAdapter\(|createMockAdapter\(/,
      f + " must not swap/configure a provider");
  }
  /* Native/offline: default assist resolves unavailable with
     zero egress, and native grading still works. */
  const assist = sandbox.window.ApexRuntime.createModelAssist();
  assert.strictEqual(assist.adapterId(), "null");
  const before = egress;
  const r = await assist.assist({ task: "summarize", input: "x" });
  assert.deepStrictEqual([r.ok, r.reason, r.providerId],
    [false, "unavailable", "null"]);
  assert.strictEqual(egress, before, "no hidden remote fallback");
  assert.ok(fetched.every(u => !/openai|anthropic|ollama|api\./i.test(u)),
    "no provider fetch during shipped init: " + fetched.join(","));
  const grader = require("../site/assets/grader.js");
  const g = grader.grade({ claim: "Reservoir level rose 12 percent",
    subject: "science", source: "primary", flags: ["dated"] });
  assert.ok(g.score >= 2 && g.score <= 98, "native grading offline");
});

test("item 4 shipped caller: modelAssistAndAdmit default Null admits nothing", async () => {
  const vm = require("node:vm");
  const backing = {};
  const el = () => ({ addEventListener() {}, textContent: "",
    className: "", dataset: {}, value: "", checked: false,
    classList: { toggle() {} }, setAttribute() {},
    appendChild() {}, append() {}, querySelectorAll: () => [] });
  const sandbox = { console, URL, Date, JSON, Map, Set, Array, Object,
    Promise, setTimeout, clearTimeout,
    document: { getElementById: () => el(), querySelectorAll: () => [],
      createElement: () => el(), body: el() },
    localStorage: { getItem: k => backing[k] ?? null,
      setItem: (k, v) => { backing[k] = String(v); },
      removeItem: k => { delete backing[k]; } },
    fetch: async () => { throw new Error("offline in test"); } };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  /* Intelligence page core scripts (admission-relevant subset,
     in page order) + lazy runtime, as shipped. */
  for (const f of ["grader.js", "evidence-foundation.js", "hode.js",
      "learning-kernel.js", "intelligence.js", "runtime.js"])
    vm.runInContext(read("site/assets/" + f), sandbox);
  sandbox.window.ApexVoidXIntelligenceUI.initializeRuntimeControls();
  const ef = sandbox.window.ApexEvidenceFoundation;
  const claim = "Reservoir level rose 12 percent in March 2026";
  const evidenceRecord = ef.createClaimRecord({ claim,
    primarySource: { id: "primary", name: "Primary" },
    evidence: [{ sourceId: "primary", stance: "supporting",
      passage: "Reservoir level rose 12 percent", quality: "primary" }] });
  const before = JSON.stringify(backing);
  const r = await sandbox.window.ApexVoidXIntelligenceUI
    .modelAssistAndAdmit({ task: "summarize", input: "claim text" },
      { claim, evidenceRecord,
        gradeInput: { claim, subject: "science", source: "primary",
          flags: ["dated"], corroboration: 0 } });
  assert.deepStrictEqual([r.ok, r.reason, r.providerId, r.admitted],
    [false, "unavailable", "null", false]);
  assert.strictEqual(JSON.stringify(backing), before,
    "default failure writes no canonical store");
  /* Grader is on the intelligence page script list. */
  assert.match(read("site/intelligence/index.html"),
    /assets\/grader\.js/);
});

/* Proposed adapter contract — Null/Mock built; remaining (real
   external provider, CSP change, AbortSignal timeout) must not fake-pass.
   They become real tests only if the owner approves building the contract
   in docs/architecture/model-provider-boundary-audit.md section 4. */
for (const name of [
  "adapter unavailable degrades to deterministic path with visible label",
  "malformed model output is rejected as data, never enters evidence",
  "provider timeout is enforced by caller AbortSignal, no retry loop",
  "provider switching changes only adapter module + CSP, zero core diff",
  "external output labelled external-model, never native reasoning"
]) {
  test(name, { todo: "adapter behaviour not built yet" }, () => {});
}
