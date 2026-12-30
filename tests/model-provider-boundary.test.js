"use strict";
/* Model provider boundary acceptance tests.
   Pin the shipped no-provider/default adapter boundary. No concrete provider
   is connected; real-provider substitution remains an explicit TODO and is
   not simulated or counted as demonstrated. See provider boundary audit. */
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
/* Match Intelligence page script order: adapter registers before lazy Runtime. */
const adapters = require("../site/assets/model-adapter.js");
const runtime = require("../site/assets/runtime.js");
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

function preparedAdapter(driver, timeoutMs) {
  let permissions = runtime.setMode(runtime.defaultPermissions(), "assisted").state;
  permissions = runtime.grant(permissions, {
    kind: "provider", provider: "boundary-test-provider"
  }).state;
  permissions = runtime.grant(permissions, { kind: "dataEgress" }).state;
  const registry = runtime.createRegistry();
  registry.register({
    id: "boundary-test-provider", kind: "ai",
    capabilities: ["reasoning"]
  });
  const adapter = adapters.createModelAdapter({
    providerId: "boundary-test-provider",
    runtime: runtime,
    registry: registry,
    getPermissions: () => permissions,
    approveRequest: () => true,
    driver: driver,
    timeoutMs: timeoutMs
  });
  return adapter;
}

test("Universal Runtime exposes NullAdapter as its exact offline default", async () => {
  assert.strictEqual(runtime.modelAdapter, adapters.defaultAdapter);
  assert.equal(runtime.modelAdapter.id, "null");
  assert.equal(runtime.modelAdapter.capabilities.network, false);
  assert.equal(runtime.modelAdapter.capabilities.memoryAccess, false);
  const result = await runtime.modelAdapter.complete({
    task: "summarize", input: "A bounded public excerpt", scope: "public"
  });
  assert.equal(result.code, "unavailable");
  assert.equal(result.reasoningClass, "none");
  assert.equal(result.trustedEvidence, false);
  assert.equal(result.scoreEffect, "none");
  assert.equal(result.publicationEffect, "none");
});

test("malformed provider output is rejected as data and never becomes evidence", async () => {
  const adapter = preparedAdapter({
    complete: () => ({ ok: true, output: "x".repeat(12001) })
  });
  const result = await adapter.complete({
    task: "summarize", input: "A bounded public excerpt", scope: "public"
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, "malformed");
  assert.equal(result.trustedEvidence, false);
  assert.equal(result.scoreEffect, "none");
  assert.equal(result.publicationEffect, "none");
});

test("provider timeout aborts once, returns data and never retries", async () => {
  let calls = 0, signal = null;
  const adapter = preparedAdapter({
    complete: request => {
      calls += 1;
      signal = request.signal;
      return new Promise(() => {});
    }
  }, 10);
  const result = await adapter.complete({
    task: "challenge", input: "A bounded public excerpt",
    scope: "public", timeoutMs: 10
  });
  assert.equal(result.code, "timeout");
  assert.equal(calls, 1);
  assert.ok(signal && signal.aborted,
    "caller timeout must abort the provider operation");
});

test("offline operation is exactly the Runtime NullAdapter contract", async () => {
  const request = {
    task: "explain", input: "A bounded public excerpt", scope: "public"
  };
  const runtimeResult = await runtime.modelAdapter.complete(request);
  const nullResult = await adapters.createNullAdapter().complete(request);
  assert.deepEqual(runtimeResult, nullResult);
  assert.equal(runtimeResult.reasoningClass, "none");
  assert.equal(runtime.modelAdapter.capabilities.network, false);
});

test("external output is labelled untrusted and has no score or publication effect", async () => {
  const adapter = preparedAdapter({
    complete: () => ({ ok: true, output: "Candidate explanation" })
  });
  const result = await adapter.complete({
    task: "explain", input: "A bounded public excerpt",
    scope: "owner-approved"
  });
  assert.equal(result.ok, true);
  assert.equal(result.reasoningClass, "external-model");
  assert.equal(result.trustedEvidence, false);
  assert.equal(result.scoreEffect, "none");
  assert.equal(result.publicationEffect, "none");
  assert.equal(result.output, "Candidate explanation");
});

test("real-provider substitution across external/local adapters remains unverified", {
  todo: "no concrete provider has been approved or connected; do not synthesize a substitution pass"
}, () => {});
