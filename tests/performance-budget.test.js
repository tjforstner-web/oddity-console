"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const SITE = path.join(__dirname, "..", "site");
const HOME = path.join(SITE, "index.html");

/*
 * Homepage critical-path budgets (uncompressed source bytes).
 * Deliberately conservative: this is a static site, locally served, and the
 * Core page should not pull the Experimental agent catalogue into first load.
 * Raises require an explicit review of the added capability and measured cost.
 */
const BUDGET = Object.freeze({
  html: 35_000,
  javascript: 565_000,
  css: 28_000,
  combined: 628_000
});

const CORE_SCRIPTS = Object.freeze([
  "assets/single-writer-election.js",
  "assets/grader.js",
  "assets/evidence-foundation.js",
  "assets/hode.js",
  "assets/vault-event-store.js",
  "assets/evidence-graph.js",
  "assets/scanner-evidence-capture.js",
  "assets/bayesian-evidence.js",
  "assets/learning.js",
  "assets/aci.js",
  "assets/resilience.js",
  "assets/learning-kernel.js",
  "assets/learning-governance.js",
  "assets/experience-bridge.js",
  "assets/console.js",
  "assets/merged-preview.js",
  "assets/offline-shell.js"
]);

const CORE_STYLESHEETS = Object.freeze([
  "assets/console.css",
  "assets/merged-preview.css"
]);

const EXPERIMENTAL_OR_ADVANCED_ASSETS = Object.freeze([
  "scanner-history-transfer.js",
  "intelligence-module-loader.js",
  "beyond-frontier.js",
  "superstructure.js",
  "multiplication.js",
  "possibility.js",
  "runtime.js",
  "native-browsing.js",
  "github-ci-import.js",
  "competitive-engine.js",
  "unknowns-register.js",
  "prediction-ledger.js",
  "native-intelligence.js",
  "native-store.js",
  "stewardship.js",
  "recovery-package.js"
]);

function sourceBytes(relativePath) {
  const fullPath = path.resolve(SITE, relativePath);
  assert.ok(fullPath.startsWith(SITE + path.sep),
    "asset path must remain under the published site: " + relativePath);
  assert.ok(fs.existsSync(fullPath), "referenced asset exists: " + relativePath);
  return fs.statSync(fullPath).size;
}

function references(html, expression) {
  return Array.from(html.matchAll(expression), match => match[1]);
}

test("homepage loads only the explicit Core / Scanner JavaScript allowlist", () => {
  const html = fs.readFileSync(HOME, "utf8");
  const scripts = references(html, /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi);
  assert.deepStrictEqual(scripts, CORE_SCRIPTS,
    "homepage script list/order is an explicit Core-only allowlist");
  assert.doesNotMatch(html, /<script\b(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/i,
    "no inline executable JavaScript on the homepage");
  scripts.forEach(ref => {
    assert.match(ref, /^assets\/[a-z0-9-]+\.js$/i,
      "all critical scripts are same-origin, local assets");
  });
  EXPERIMENTAL_OR_ADVANCED_ASSETS.forEach(name => {
    assert.ok(!scripts.some(ref => ref.endsWith("/" + name)),
      name + " must not enter the homepage critical path");
  });
});

test("homepage stylesheet list is explicit and local", () => {
  const html = fs.readFileSync(HOME, "utf8");
  const styles = references(html, /<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["'][^>]*>/gi);
  assert.deepStrictEqual(styles, CORE_STYLESHEETS,
    "homepage CSS remains limited to the Core shell");
  styles.forEach(ref => assert.match(ref, /^assets\/[a-z0-9-]+\.css$/i));
});

test("homepage static critical-path byte budgets remain within limits", () => {
  const html = fs.readFileSync(HOME);
  const htmlText = html.toString("utf8");
  const scripts = references(htmlText, /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi);
  const styles = references(htmlText, /<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["'][^>]*>/gi);
  const javascriptBytes = scripts.reduce((sum, ref) => sum + sourceBytes(ref), 0);
  const cssBytes = styles.reduce((sum, ref) => sum + sourceBytes(ref), 0);
  const combinedBytes = html.length + javascriptBytes + cssBytes;

  assert.ok(html.length <= BUDGET.html,
    "homepage HTML " + html.length + " B exceeds " + BUDGET.html + " B");
  assert.ok(javascriptBytes <= BUDGET.javascript,
    "Core JavaScript " + javascriptBytes + " B exceeds " + BUDGET.javascript + " B");
  assert.ok(cssBytes <= BUDGET.css,
    "Core CSS " + cssBytes + " B exceeds " + BUDGET.css + " B");
  assert.ok(combinedBytes <= BUDGET.combined,
    "combined critical path " + combinedBytes + " B exceeds " + BUDGET.combined + " B");
});

test("homepage remains useful and honest without JavaScript", () => {
  const html = fs.readFileSync(HOME, "utf8");
  assert.match(html, /<noscript\b[\s\S]*?Published content and navigation links remain available[\s\S]*?<\/noscript>/i);
  assert.match(html, /aria-label="Primary"/);
  assert.match(html, /id="oddity-scanner-drawer"/);
});
