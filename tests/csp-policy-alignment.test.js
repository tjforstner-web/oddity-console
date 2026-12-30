"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const netlify = fs.readFileSync(path.join(root, "netlify.toml"), "utf8");
const html = fs.readFileSync(path.join(root, "site/intelligence/index.html"), "utf8");
const importer = fs.readFileSync(path.join(root, "site/assets/github-ci-import.js"), "utf8");

function parsePolicy(policy) {
  const directives = new Map();
  for (const raw of policy.split(";")) {
    const parts = raw.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) continue;
    const name = parts.shift().toLowerCase();
    if (!directives.has(name)) directives.set(name, parts);
  }
  return directives;
}
function effectiveSources(policy, name) {
  return policy.get(name) || policy.get("default-src") || [];
}
function sourceAllows(sources, origin) {
  if (sources.includes("'none'")) return false;
  if (sources.includes("*") || sources.includes(origin)) return true;
  const url = new URL(origin);
  return sources.some(source => source === url.protocol ||
    source === url.protocol + "//" + url.host ||
    source === url.protocol + "//" + url.hostname);
}
function intersectAllows(policies, directiveName, origin) {
  return policies.every(policy => sourceAllows(effectiveSources(policy, directiveName), origin));
}
function extractHeaderPolicy(source) {
  const match = source.match(/Content-Security-Policy\s*=\s*"([^"]+)"/);
  assert.ok(match, "Netlify site-wide response-header CSP must be present");
  return match[1];
}
function extractMetaPolicy(source) {
  const match = source.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
  assert.ok(match, "Intelligence page meta CSP must be present");
  return match[1];
}

test("AVX-04/G-03: W3C CSP3 enforced-policy intersection permits the GitHub importer", () => {
  // W3C CSP Level 3, §8.1 “Enforcing multiple policies”: each policy is
  // enforced; adding policies can only further restrict capabilities.
  // https://www.w3.org/TR/CSP3/#multiple-policies
  // Netlify applies one site-wide header to every path (it cannot exclude
  // paths here); the Intelligence meta policy adds the page-specific layer.
  // The effective permission is therefore the intersection, not a union.
  const header = parsePolicy(extractHeaderPolicy(netlify));
  const meta = parsePolicy(extractMetaPolicy(html));
  const endpointMatch = importer.match(/var ENDPOINT\s*=\s*"(https:\/\/[^/]+)/);
  assert.ok(endpointMatch, "importer must declare its concrete API origin");
  const requiredOrigin = endpointMatch[1];

  assert.equal(requiredOrigin, "https://api.github.com",
    "the importer origin must remain explicit and pinned");
  assert.equal(intersectAllows([header, meta], "connect-src", requiredOrigin), true,
    "every enforced policy must permit api.github.com; one restrictive policy blocks it");
});

test("AVX-04/G-03: each parsed CSP layer explicitly includes the importer origin", () => {
  const policies = [
    parsePolicy(extractHeaderPolicy(netlify)),
    parsePolicy(extractMetaPolicy(html))
  ];
  const endpointOrigins = [...importer.matchAll(/https:\/\/api\.github\.com/g)]
    .map(() => "https://api.github.com");
  assert.ok(endpointOrigins.length > 0, "importer must reference the GitHub API");
  for (const origin of new Set(endpointOrigins)) {
    for (const policy of policies) {
      assert.equal(effectiveSources(policy, "connect-src").includes(origin), true,
        "connect-src must explicitly allow " + origin);
    }
  }
});
