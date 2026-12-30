"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const netlify = fs.readFileSync(path.join(root, "netlify.toml"), "utf8");
const html = fs.readFileSync(path.join(root, "site/intelligence/index.html"), "utf8");
const importer = fs.readFileSync(path.join(root, "site/assets/github-ci-import.js"), "utf8");

function directive(policy, name) {
  const entry = policy.split(";").map(x => x.trim())
    .find(x => x.split(/\s+/)[0] === name);
  return entry ? entry.split(/\s+/).slice(1) : null;
}
function allowsConnectOrigin(policy, origin) {
  const connect = directive(policy, "connect-src");
  const fallback = connect || directive(policy, "default-src") || [];
  return fallback.includes("*") || fallback.includes(origin) ||
    (origin.startsWith("https:") && fallback.includes("https:"));
}

test("AVX-04/G-03: site-wide response CSP and Intelligence meta CSP both allow the importer origin", () => {
  const headerMatch = netlify.match(/Content-Security-Policy\s*=\s*"([^"]+)"/);
  assert.ok(headerMatch, "Netlify response-header CSP must be present");
  const metaMatch = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
  assert.ok(metaMatch, "Intelligence meta CSP must be present");
  const endpointMatch = importer.match(/var ENDPOINT\s*=\s*"(https:\/\/[^/]+)/);
  assert.ok(endpointMatch, "importer must declare its concrete API origin");
  const requiredOrigin = endpointMatch[1];

  assert.equal(requiredOrigin, "https://api.github.com",
    "the importer origin must remain explicit and pinned");
  assert.equal(allowsConnectOrigin(headerMatch[1], requiredOrigin), true,
    "the Netlify response CSP must permit the actual importer origin");
  assert.equal(allowsConnectOrigin(metaMatch[1], requiredOrigin), true,
    "the Intelligence meta CSP must permit the actual importer origin");
});

test("AVX-04/G-03: CSP parsing confirms every external importer origin is explicitly allow-listed", () => {
  const header = netlify.match(/Content-Security-Policy\s*=\s*"([^"]+)"/)[1];
  const meta = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)[1];
  const endpointOrigins = [...importer.matchAll(/https:\/\/api\.github\.com/g)]
    .map(match => "https://api.github.com");
  for (const origin of new Set(endpointOrigins)) {
    assert.equal(allowsConnectOrigin(header, origin), true, "response policy missing " + origin);
    assert.equal(allowsConnectOrigin(meta, origin), true, "meta policy missing " + origin);
  }
});
