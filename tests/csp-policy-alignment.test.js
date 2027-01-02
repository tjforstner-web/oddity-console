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
    const parts = raw.trim().split(/\\s+/).filter(Boolean);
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
  const match = source.match(/http-equiv="Content-Security-Policy"\\s+content="([^"]+)"/);
  assert.ok(match, "Intelligence page meta CSP must be present");
  return match[1];
}

function extractCspHeaderRules(source) {
  const starts = [...source.matchAll(/^\\[\\[headers\\]\\]\\s*$/gm)].map(match => match.index);
  const rules = [];
  for (let i = 0; i < starts.length; i++) {
    const block = source.slice(starts[i], starts[i + 1] ?? source.length);
    const pathMatch = block.match(/^\\s*for\\s*=\\s*"([^"]+)"/m);
    const cspMatch = block.match(/Content-Security-Policy\\s*=\\s*"([^"]+)"/);
    if (pathMatch && cspMatch) {
      rules.push({
        path: pathMatch[1],
        policy: parsePolicy(cspMatch[1]),
        rawPolicy: cspMatch[1],
        index: starts[i]
      });
    }
  }
  return rules;
}

// Netlify header path wildcards match characters within a path segment.
// This intentionally does not let '*' span a slash.
function matchesHeaderPath(pattern, pathname) {
  const escaped = pattern.split("*")
    .map(part => part.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\  const escaped = pattern.replace(/[.+?^${}()|[\\]\\\\]/g, "\\$&").replace(/\\*/g, "[^/]*");
  return new RegExp("^" + escaped + "$").test(pathname);"))
    .join("[^/]*");
  return new RegExp("^" + escaped + "$").test(pathname);
}

function selectedCspRule(rules, pathname) {
  const matching = rules.filter(rule => matchesHeaderPath(rule.path, pathname));
  assert.ok(matching.length, "a CSP response-header rule must match " + pathname);
  // Netlify support guidance describes overlapping paths as choosing the
  // most-specific rule or the fallback, not combining both header values.
  // Keep the more-specific Intelligence rule first as an additional guard.
  return matching[0];
}

const rules = extractCspHeaderRules(netlify);
const endpointMatch = importer.match(/var ENDPOINT\\s*=\\s*"(https:\\/\\/[^/]+)/);
assert.ok(endpointMatch, "importer must declare its concrete API origin");
const requiredOrigin = endpointMatch[1];
assert.equal(requiredOrigin, "https://api.github.com",
  "the importer origin must remain explicit and pinned");

test("AVX-04/G-03: the intelligence route selects the narrow GitHub-enabled response CSP", () => {
  assert.equal(rules.length, 2, "exactly two response-header CSP policies should exist");
  assert.deepEqual(rules.map(rule => rule.path), ["/intelligence/*", "/*"],
    "the Intelligence-specific CSP must precede the wildcard fallback");

  for (const pathname of ["/intelligence/", "/intelligence/index.html"]) {
    const chosen = selectedCspRule(rules, pathname);
    assert.equal(chosen.path, "/intelligence/*",
      pathname + " must select the Intelligence-specific header rule");
    assert.equal(effectiveSources(chosen.policy, "connect-src").includes(requiredOrigin), true,
      "the selected Intelligence response CSP must explicitly permit the importer origin");
  }

  const meta = parsePolicy(extractMetaPolicy(intelligenceHtml));
  assert.equal(intersectAllows([
    selectedCspRule(rules, "/intelligence/").policy, meta
  ], "connect-src", requiredOrigin), true,
  "the selected response CSP and Intelligence meta CSP must both permit the importer");
});

test("AVX-11: GitHub API origin is denied by the wildcard response CSP on non-Intelligence routes", () => {
  const fallback = rules.find(rule => rule.path === "/*");
  assert.ok(fallback, "a site-wide fallback CSP must remain present");
  assert.equal(effectiveSources(fallback.policy, "connect-src").includes(requiredOrigin), false,
    "the fallback must not include api.github.com");

  for (const pathname of ["/", "/research/", "/log/", "/disclosure/", "/scanner/"]) {
    const chosen = selectedCspRule(rules, pathname);
    assert.equal(chosen.path, "/*", pathname + " must resolve to the restrictive fallback");
    assert.equal(sourceAllows(effectiveSources(chosen.policy, "connect-src"), requiredOrigin), false,
      pathname + " must not permit the GitHub API origin");
  }
});

test("AVX-11: the Intelligence-only exception does not weaken other security headers", () => {
  const intelligenceRule = rules.find(rule => rule.path === "/intelligence/*");
  const fallback = rules.find(rule => rule.path === "/*");
  for (const name of [
    "X-Frame-Options",
    "X-Content-Type-Options",
    "Referrer-Policy",
    "Permissions-Policy"
  ]) {
    const extractValue = block => {
      const re = new RegExp("^\\s*" + name.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&") + "\\s*=\\s*\"([^\"]+)\"", "m");
      const m = block.match(re);
      assert.ok(m, "security header " + name + " must be present in both matching paths");
      return m[1];
    };
    const block = rule => {
      const start = rule.index;
      const next = rules.find(other => other.index > start);
      const end = next ? next.index : netlify.length;
      return netlify.slice(start, end);
    };
    assert.equal(extractValue(block(intelligenceRule)), extractValue(block(fallback)),
      name + " must retain the same value on Intelligence and fallback paths");
  }
});
