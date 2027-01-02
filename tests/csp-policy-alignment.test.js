"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const netlify = fs.readFileSync(path.join(root, "netlify.toml"), "utf8");
const intelligenceHtml = fs.readFileSync(path.join(root, "site/intelligence/index.html"), "utf8");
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

function extractMetaPolicy(source) {
  const match = source.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
  assert.ok(match, "Intelligence page meta CSP must be present");
  return match[1];
}

function extractHeaderRules(source) {
  const starts = [...source.matchAll(/^\[\[headers\]\]\s*$/gm)].map(match => match.index);
  const rules = [];
  for (let i = 0; i < starts.length; i++) {
    const block = source.slice(starts[i], starts[i + 1] ?? source.length);
    const pathMatch = block.match(/^\s*for\s*=\s*"([^"]+)"/m);
    const cspMatch = block.match(/Content-Security-Policy\s*=\s*"([^"]+)"/);
    if (!pathMatch) continue;
    rules.push({
      path: pathMatch[1],
      policy: cspMatch ? parsePolicy(cspMatch[1]) : null,
      block,
      index: starts[i]
    });
  }
  return rules;
}

function matchesHeaderPath(pattern, pathname) {
  if (pattern === "/intelligence/*") {
    return pathname.startsWith("/intelligence/") &&
      !pathname.slice("/intelligence/".length).includes("/");
  }
  if (pattern === "/*") return pathname.startsWith("/");
  return pattern === pathname;
}

const rules = extractHeaderRules(netlify);
const cspRules = rules.filter(rule => rule.policy);
const intelligenceRule = cspRules.find(rule => rule.path === "/intelligence/*");
const fallbackRule = cspRules.find(rule => rule.path === "/*");
const endpointMatch = importer.match(/var ENDPOINT\s*=\s*"(https:\/\/[^/]+)/);
assert.ok(endpointMatch, "importer must declare its concrete API origin");
const requiredOrigin = endpointMatch[1];
assert.equal(requiredOrigin, "https://api.github.com",
  "the importer origin must remain explicit and pinned");

function selectedCspRule(pathname) {
  const matching = cspRules.filter(rule => matchesHeaderPath(rule.path, pathname));
  assert.ok(matching.length, "a CSP response-header rule must match " + pathname);
  // Keep the Intelligence-specific rule before the wildcard fallback.
  // Netlify support guidance describes overlapping paths as choosing the
  // specific rule or the fallback, rather than combining CSP values.
  return matching[0];
}

test("AVX-04/G-03: Intelligence selects the narrow GitHub-enabled response CSP", () => {
  assert.equal(cspRules.length, 2, "exactly two response-header CSP policies should exist");
  assert.ok(intelligenceRule && fallbackRule, "specific and fallback CSP rules must exist");
  assert.ok(intelligenceRule.index < fallbackRule.index,
    "the Intelligence-specific CSP must precede the wildcard fallback");

  for (const pathname of ["/intelligence/", "/intelligence/index.html"]) {
    const chosen = selectedCspRule(pathname);
    assert.equal(chosen.path, "/intelligence/*",
      pathname + " must select the Intelligence-specific response header");
    assert.equal(effectiveSources(chosen.policy, "connect-src").includes(requiredOrigin), true,
      "the Intelligence response CSP must explicitly permit the importer origin");
  }

  const meta = parsePolicy(extractMetaPolicy(intelligenceHtml));
  assert.equal(intersectAllows([
    selectedCspRule("/intelligence/").policy, meta
  ], "connect-src", requiredOrigin), true,
  "the response CSP and Intelligence meta CSP must both permit the importer");

  const routeSources = effectiveSources(intelligenceRule.policy, "connect-src");
  const fallbackSources = effectiveSources(fallbackRule.policy, "connect-src");
  assert.deepEqual(routeSources.filter(source => source !== requiredOrigin), fallbackSources,
    "the route policy should add only the one required origin to the fallback list");
});

test("AVX-11: GitHub API origin is denied by the fallback CSP on non-Intelligence routes", () => {
  assert.equal(effectiveSources(fallbackRule.policy, "connect-src").includes(requiredOrigin), false,
    "the wildcard fallback must not include api.github.com");

  for (const pathname of ["/", "/research/", "/log/", "/disclosure/", "/scanner/"]) {
    const chosen = selectedCspRule(pathname);
    assert.equal(chosen.path, "/*", pathname + " must resolve to the restrictive fallback");
    assert.equal(sourceAllows(effectiveSources(chosen.policy, "connect-src"), requiredOrigin), false,
      pathname + " must not permit the GitHub API origin");
  }
});

test("AVX-11: the Intelligence-only exception preserves all other security headers", () => {
  for (const name of [
    "X-Frame-Options",
    "X-Content-Type-Options",
    "Referrer-Policy",
    "Permissions-Policy"
  ]) {
    const extractValue = block => {
      const match = block.match(new RegExp("^\\s*" + name + "\\s*=\\s*\"([^\"]+)\"", "m"));
      assert.ok(match, "security header " + name + " must be present");
      return match[1];
    };
    assert.equal(extractValue(intelligenceRule.block), extractValue(fallbackRule.block),
      name + " must retain the same value on Intelligence and fallback paths");
  }
  const routeCache = intelligenceRule.block.match(/Cache-Control\s*=\s*"([^"]+)"/);
  assert.ok(routeCache, "the route-specific CSP rule must retain Intelligence revalidation");
  assert.equal(routeCache[1], "public, max-age=0, must-revalidate");
});
