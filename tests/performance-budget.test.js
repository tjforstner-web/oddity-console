"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const SITE = path.join(__dirname, "..", "site");
const HOME = path.join(SITE, "index.html");

/*
 * Homepage critical-path budgets (uncompressed source bytes).
 * Deliberately conservative: the initial homepage path stays small and local.
 * Larger advisory Scanner engines hydrate only after the Scanner is opened;
 * they remain same-origin and pre-cached for offline use. Raises require an
 * explicit review of the added capability and measured cost.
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
  "assets/scanner-history-transfer.js",
  "assets/console.js",
  "assets/merged-preview.js",
  "assets/offline-shell.js"
]);

const LAZY_SCANNER_SCRIPTS = Object.freeze([
  "assets/learning.js",
  "assets/aci.js",
  "assets/resilience.js",
  "assets/learning-kernel.js",
  "assets/learning-governance.js",
  "assets/experience-bridge.js"
]);

const CORE_STYLESHEETS = Object.freeze([
  "assets/console.css",
  "assets/merged-preview.css"
]);

const EXPERIMENTAL_OR_ADVANCED_ASSETS = Object.freeze([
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

test("large Scanner intelligence engines stay off first load and cache on route use", () => {
  const html = fs.readFileSync(HOME, "utf8");
  const initialScripts = references(html, /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi);
  const consoleSource = fs.readFileSync(path.join(SITE, "assets/console.js"), "utf8");
  const intelligenceHtml = fs.readFileSync(path.join(SITE, "intelligence/index.html"), "utf8");
  const offlineShell = fs.readFileSync(path.join(SITE, "assets/offline-shell.js"), "utf8");
  const loader = consoleSource.match(/var SCANNER_RUNTIME_SCRIPTS = Object\.freeze\(\[([\s\S]*?)\]\);/);
  assert.ok(loader, "console exposes an explicit on-demand Scanner module list");
  const lazyScripts = Array.from(loader[1].matchAll(/["']([^"']+\.js)["']/g), match => match[1]);
  assert.deepStrictEqual(lazyScripts, LAZY_SCANNER_SCRIPTS,
    "on-demand modules load in their dependency order");
  const worker = fs.readFileSync(path.join(SITE, "sw.js"), "utf8");
  const shell = worker.match(/var SHELL_PATHS = \[([\s\S]*?)\];/);
  assert.ok(shell, "service worker exposes a small navigation precache");
  LAZY_SCANNER_SCRIPTS.forEach(ref => {
    assert.ok(!initialScripts.includes(ref), ref + " must stay off the initial homepage path");
    assert.ok(fs.existsSync(path.resolve(SITE, ref)), "lazy asset exists: " + ref);
    assert.ok(intelligenceHtml.includes('src="../' + ref + '"'),
      ref + " is loaded by the Intelligence route when visited");
    assert.ok(!shell[1].includes('"' + ref + '"'),
      ref + " must not be downloaded during first homepage service-worker installation");
  });
  assert.ok(offlineShell.includes('"script[src]"'),
    "the current route resource collector includes script elements");
  assert.match(offlineShell, /urls: staticResources\(\)/,
    "the active page asks the service worker to cache its own local scripts and styles");
  assert.match(worker, /APEXVOIDX_CACHE_STATIC_RESOURCES/);
  assert.match(consoleSource, /await ensureScannerRuntime\(\)/,
    "the scan waits for optional modules before taking the writer lock");
  assert.match(consoleSource, /ensureScannerRuntime\(\);/,
    "opening the Scanner begins on-demand loading");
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
