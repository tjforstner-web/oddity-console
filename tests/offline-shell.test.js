"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
function read(relative) {
  return fs.readFileSync(path.join(root, relative), "utf8");
}

test("offline shell is versioned, bounded, same-origin and static-only", () => {
  const worker = read("site/sw.js");
  assert.match(worker, /CACHE_PREFIX = "apexvoidx-static-shell-"/);
  assert.match(worker, /CACHE_NAME = CACHE_PREFIX \+ "v1"/);
  assert.match(worker, /MAX_CACHE_ENTRIES = 150/);
  assert.match(worker, /request\.method !== "GET"/);
  assert.match(worker, /request\.mode === "navigate"/);
  assert.ok(worker.includes('url.pathname === scope.pathname + "intelligence/"'));
  assert.ok(worker.includes('url.pathname === scope.pathname + "scanner/"'));
  assert.match(worker, /url\.origin !== self\.location\.origin/);
  assert.match(worker, /url\.pathname\.indexOf\(scope\.pathname\) === 0/);
  assert.match(worker, /STATIC_EXTENSION/);
  assert.ok(worker.includes('url.pathname === scope.pathname'));
  assert.ok(worker.includes('url.pathname === scope.pathname + "intelligence/"'));
  assert.doesNotMatch(worker, /localStorage|indexedDB|api\.github\.com/);
  assert.doesNotMatch(worker, /\.json/);
  assert.match(worker, /Cache-Control/);
  assert.match(worker, /no-store/);
  assert.match(worker, /private/);
  assert.match(worker, /MAX_CACHE_ENTRIES/);
});

test("offline resource messages accept only bounded same-origin static references", () => {
  const worker = read("site/sw.js");
  assert.match(worker, /APEXVOIDX_CACHE_STATIC_RESOURCES/);
  assert.match(worker, /Array\.isArray\(values\) \? values\.slice\(0, 100\) : \[\]/);
  assert.match(worker, /function isAllowedUrl\(value\)/);
  assert.match(worker, /url\.origin === self\.location\.origin/);
  assert.match(worker, /STATIC_EXTENSION\.test\(url\.pathname\)/);
  assert.match(worker, /!url\.pathname\.endsWith\("\/sw\.js"\)/);
});

test("root and Intelligence pages register the scoped offline shell", () => {
  const rootHtml = read("site/index.html");
  const intelligenceHtml = read("site/intelligence/index.html");
  const scannerHtml = read("site/scanner/index.html");
  const registrar = read("site/assets/offline-shell.js");
  assert.match(rootHtml, /assets\/offline-shell\.js/);
  assert.match(intelligenceHtml, /\.\.\/assets\/offline-shell\.js/);
  assert.match(scannerHtml, /\.\.\/assets\/offline-shell\.js/);
  assert.match(registrar, /navigator\.serviceWorker\.register/);
  assert.ok(registrar.includes('"script[src]"'),
    "the route-resource collector includes local script elements");
  assert.match(registrar, /APEXVOIDX_CACHE_STATIC_RESOURCES/);
  assert.match(registrar, /20000/);
  assert.match(registrar, /did not activate within 20 seconds/);
  assert.match(registrar, /url\.origin !== scopeUrl\.origin/);
  assert.match(registrar, /slice\(0, 100\)/);
});

test("install precaches only navigation documents and small identity assets", () => {
  const worker = read("site/sw.js");
  const shell = worker.match(/var SHELL_PATHS = \[([\s\S]*?)\];/);
  assert.ok(shell, "service worker declares a bounded installation shell");
  for (const path of [
    '"./"', '"intelligence/"', '"scanner/"', '"favicon.svg"',
    '"media/mark.svg"', '"cover-gem.jpg"', '"word-only.png"'
  ]) assert.ok(shell[1].includes(path), "missing navigation shell entry " + path);
  assert.doesNotMatch(shell[1], /assets\//,
    "scripts and styles are cached by the route that actually requests them");
  const registrar = read("site/assets/offline-shell.js");
  assert.match(registrar, /["']script\[src\]["']/);
  assert.match(registrar, /urls: staticResources\(\)/,
    "the current page explicitly caches its own DOM resources after activation");
  assert.match(worker, /APEXVOIDX_CACHE_STATIC_RESOURCES/);
});
