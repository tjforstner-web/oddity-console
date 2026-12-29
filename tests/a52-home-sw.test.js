"use strict";
/* A52 home service-worker registration.
   A50's limit: the offline shell registered from the intelligence
   page only, so a home-only visitor never got it. A52 adds a tiny
   registration-only script to the home page. These tests execute
   the real registrar in a vm harness with a fake navigator (proving
   what it calls, and what it never calls) and pin the boundaries:
   registration is not browsing, periodic sync stays owner-enabled
   on the intelligence page, and the home CSP needs no loosening.
   No real-browser claim is made here; same-model, not independent
   verification. No deploy/publish/scoring/rating change (3.8/5). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const site = path.join(root, "site");
const registrar = fs.readFileSync(
  path.join(site, "assets/sw-register.js"), "utf8");
const home = fs.readFileSync(path.join(site, "index.html"), "utf8");

function runRegistrar(navigator) {
  const sandbox = { navigator, console };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(registrar, sandbox);
}

test("A52 registrar registers sw.js exactly once, nothing else", async () => {
  const calls = [];
  let periodicSyncCalls = 0;
  runRegistrar({
    serviceWorker: {
      register: (url) => {
        calls.push(url);
        return Promise.resolve({
          periodicSync: {
            register: () => { periodicSyncCalls++; },
          },
        });
      },
      addEventListener: () => {
        throw new Error("registrar must not listen for SW messages");
      },
    },
  });
  await Promise.resolve();
  assert.deepEqual(calls, ["sw.js"],
    "home document-relative worker URL, registered once");
  assert.equal(periodicSyncCalls, 0,
    "registration must not register periodic sync");
  // The resolved worker/scope match the intelligence registration:
  // same script, scope = the directory the home page is served from.
  for (const doc of ["https://example.test/oddity-console/",
                     "https://example.test/oddity-console/index.html"]) {
    assert.equal(new URL(calls[0], doc).href,
      "https://example.test/oddity-console/sw.js");
  }
  assert.equal(new URL("../sw.js",
    "https://example.test/oddity-console/intelligence/").href,
    "https://example.test/oddity-console/sw.js",
    "home and intelligence register the identical worker/scope");
  assert.ok(fs.existsSync(path.join(site, "sw.js")), "sw.js exists");
});

test("A52 registrar is a no-op without service-worker support", () => {
  assert.doesNotThrow(() => runRegistrar({}));
  assert.doesNotThrow(() => runRegistrar({ serviceWorker: undefined }));
});

test("A52 registration failure never breaks the home page", async () => {
  // Rejected registration promise: swallowed, no unhandled rejection.
  assert.doesNotThrow(() => runRegistrar({
    serviceWorker: {
      register: () => Promise.reject(new Error("blocked")),
    },
  }));
  await new Promise((resolve) => setImmediate(resolve));
  // Synchronous throw from register(): likewise swallowed.
  assert.doesNotThrow(() => runRegistrar({
    serviceWorker: {
      register: () => { throw new Error("insecure context"); },
    },
  }));
});

test("A52 registrar touches no browsing state, network or messaging", () => {
  // Strip comments so the boundary prose cannot false-positive; what
  // remains is executable code and must stay registration-only.
  const code = registrar.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(code, /periodicSync/,
    "periodic sync stays owner-enabled elsewhere");
  assert.doesNotMatch(code, /localStorage|sessionStorage/,
    "registrar reads/writes no browsing or vault state");
  assert.doesNotMatch(code, /\bfetch\(|XMLHttpRequest|sendBeacon/,
    "registrar makes no network call of its own");
  assert.doesNotMatch(code, /addEventListener|postMessage|BroadcastChannel/,
    "registrar installs no message channel");
  assert.doesNotMatch(code, /apexvoidx-native-browsing|autoInitiate|enabled/,
    "registrar cannot start or enable browsing");
  assert.equal((code.match(/serviceWorker\.register/g) || []).length, 1,
    "exactly one registration call site in the registrar");
});

test("A52 home page loads the registrar defer; CSP already allows it", () => {
  const tags = [...home.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)];
  const registrarTags = tags.filter(
    (m) => m[1] === "assets/sw-register.js");
  assert.equal(registrarTags.length, 1, "registrar loaded exactly once");
  assert.match(registrarTags[0][0], /\bdefer\b/, "registrar is deferred");
  assert.ok(!tags.some((m) => m[1].includes("native-browsing")),
    "home still does not load native browsing (no browsing surface)");
  assert.doesNotMatch(home, /serviceWorker/,
    "no inline registration script on the home page");
  const csp = home.match(
    /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/)[1];
  assert.match(csp, /(?:^|; )script-src 'self'(?: |;)/,
    "external registrar allowed by script-src 'self', no loosening");
  assert.match(csp, /(?:^|; )worker-src 'self'(?:;|$)/,
    "worker allowed by the pre-existing worker-src 'self'");
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/,
    "CSP was not weakened for A52");
});

test("A52 periodic sync stays single-site, owner-enabled, intelligence-only", () => {
  const assets = fs.readdirSync(path.join(site, "assets"))
    .filter((f) => f.endsWith(".js"));
  const sites = [];
  for (const f of assets) {
    const text = fs.readFileSync(path.join(site, "assets", f), "utf8");
    for (const m of text.matchAll(/periodicSync\.register/g))
      sites.push({ file: f, index: m.index, text });
  }
  assert.equal(sites.length, 1,
    "exactly one periodic-sync registration site site-wide");
  assert.equal(sites[0].file, "native-browsing.js");
  const domReady = sites[0].text.indexOf(
    'document.addEventListener("DOMContentLoaded"');
  assert.ok(domReady >= 0 && sites[0].index < domReady,
    "periodic sync stays in the owner-enabled start() path, " +
    "not in any on-load registration");
  // Intelligence on-load shell registration (A50) is preserved, and
  // its SW tick listener stays gated on owner-enabled running state.
  assert.match(sites[0].text,
    /serviceWorker\.addEventListener\("message"[\s\S]{0,160}state\.enabled && state\.running/,
    "SW tick remains gated on owner-enabled browsing");
});

test("A52 shell precaches the registrar under the bumped cache version", () => {
  const sw = fs.readFileSync(path.join(site, "sw.js"), "utf8");
  assert.match(sw, /var CACHE_VERSION = "step2-v5";/,
    "shell changed (A52 registrar, A54 data files, A87 bytes), version bumped, old caches purge");
  assert.match(sw, /"assets\/sw-register\.js",/,
    "registrar is part of the precached shell");
});
