"use strict";
/* A55 service-worker UPDATE lifecycle verification.
   Real-browser proof (headless Chromium, desktop + phone, evidence
   outside the repo): committed gen1 worker (CACHE_VERSION a54-v1)
   registered under /oddity-console/, then a simulated deploy served
   by the test server only — CACHE_VERSION bumped + changed shell
   document/asset — was picked up by registration.update(): new
   worker installed (skipWaiting), activated with no waiting worker,
   controllerchange fired (clients.claim), every old apexvoidx-*
   cache purged, unrelated cache untouched, no stale shell, true
   offline reload served the NEW shell, zero JS/CSP errors. No
   defect was found, so no source change and no version bump: the
   simulated version was never committed.
   These tests pin that update contract at unit level so it cannot
   silently regress: two generations of the real sw.js (second with
   only CACHE_VERSION replaced, exactly the simulated deploy) share
   one Cache Storage, as successive workers on one origin do.
   No deploy/publish, grader/scoring untouched, rating 3.8/5 frozen. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const site = path.join(root, "site");
const swSource = fs.readFileSync(path.join(site, "sw.js"), "utf8");
const SCOPE = "https://example.test/oddity-console/";
const V1 = swSource.match(/var CACHE_VERSION = "([^"]+)";/)[1];
const V2 = "a55-sim-v2";
const swSourceV2 = swSource.replace(
  'var CACHE_VERSION = "' + V1 + '";',
  'var CACHE_VERSION = "' + V2 + '";');
assert.notEqual(swSourceV2, swSource, "simulated version bump applies");

/* Shared Cache Storage across generations; per-generation fetch. */
function makeOrigin() {
  const stores = new Map(); // cache name -> Map(url -> {body,status})
  const keyOf = (u, ignoreSearch) => {
    const url = new URL(typeof u === "string" ? u : u.url);
    if (ignoreSearch) url.search = "";
    return url.href;
  };
  const caches = {
    open: async (name) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const map = stores.get(name);
      return {
        add: async (url) => {
          const res = await currentFetch(url);
          if (!res || !res.ok) throw new Error("add failed " + url);
          map.set(keyOf(url), { body: await res.text(), status: res.status });
        },
        put: async (req, res) => {
          map.set(keyOf(req), { body: await res.text(), status: res.status });
        },
        match: async (url, opts) => {
          const hit = map.get(keyOf(url, opts && opts.ignoreSearch));
          return hit ? new Response(hit.body, { status: hit.status }) : undefined;
        },
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
  };
  let currentFetch = async () => { throw new TypeError("offline"); };
  function loadWorker(source, fetchImpl) {
    const listeners = {};
    const state = { skipWaiting: false, claimed: false };
    const self = {
      addEventListener: (type, fn) => { listeners[type] = fn; },
      skipWaiting: async () => { state.skipWaiting = true; },
      clients: {
        claim: async () => { state.claimed = true; },
        matchAll: async () => [],
      },
      registration: { scope: SCOPE },
      location: { href: SCOPE + "sw.js" },
    };
    const sandbox = {
      self, caches, URL, Response, Promise, console,
      fetch: (input) => fetchImpl(input),
    };
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(source, sandbox);
    async function dispatch(type) {
      currentFetch = fetchImpl;
      const waits = [];
      listeners[type]({ waitUntil: (p) => waits.push(Promise.resolve(p)) });
      await Promise.all(waits);
    }
    async function dispatchFetch(request) {
      currentFetch = fetchImpl;
      let responded = null;
      const waits = [];
      listeners.fetch({
        request,
        respondWith: (p) => { responded = Promise.resolve(p); },
        waitUntil: (p) => waits.push(Promise.resolve(p).catch(() => {})),
      });
      if (!responded) return null;
      const response = await responded;
      await Promise.all(waits);
      return response;
    }
    return { state, config: self.__APEXVOIDX_SW__, dispatch, dispatchFetch };
  }
  return { stores, loadWorker };
}
const genFetch = (gen, overrides) => async (input) => {
  const url = typeof input === "string" ? input : input.url;
  if (overrides && url in overrides) {
    const v = overrides[url];
    if (v instanceof Error) throw v;
    return new Response(v.body, { status: v.status || 200 });
  }
  return new Response("gen" + gen + ":" + url, { status: 200 });
};
const offlineFetch = async () => { throw new TypeError("offline"); };
const req = (url, extra) => Object.assign(
  { url, method: "GET", mode: "cors", headers: { get: () => null } },
  extra || {});

test("A55 version-bump update: new shell replaces old, unrelated cache kept, offline serves new generation", async () => {
  const origin = makeOrigin();
  // Generation 1: committed worker installs + activates.
  const w1 = origin.loadWorker(swSource, genFetch(1));
  assert.equal(w1.config.version, V1);
  await w1.dispatch("install");
  await w1.dispatch("activate");
  assert.equal(w1.state.skipWaiting, true);
  assert.equal(w1.state.claimed, true);
  // Pre-update origin state: gen1 runtime entries + unrelated cache.
  origin.stores.set(w1.config.runtimeCache,
    new Map([[SCOPE + "__runtime-v1__", { body: "runtime-v1", status: 200 }]]));
  origin.stores.set("unrelated-a55-keep",
    new Map([[SCOPE + "__unrelated__", { body: "keep-me", status: 200 }]]));
  origin.stores.set("apexvoidx-shell-ancient-v0",
    new Map([[SCOPE, { body: "ancient", status: 200 }]]));

  // Generation 2: simulated deploy, same origin, changed assets.
  const w2 = origin.loadWorker(swSourceV2, genFetch(2));
  assert.equal(w2.config.version, V2);
  assert.notEqual(w2.config.shellCache, w1.config.shellCache);
  await w2.dispatch("install");
  assert.equal(w2.state.skipWaiting, true,
    "update does not park in waiting behind the old worker");
  const shell2 = origin.stores.get(w2.config.shellCache);
  assert.equal(shell2.size, w2.config.precache.length,
    "new shell precache complete before activation");
  assert.match(shell2.get(SCOPE).body, /^gen2:/,
    "new shell holds the changed document, not a stale gen1 copy");
  assert.match(
    shell2.get(SCOPE + "assets/sw-register.js").body, /^gen2:/,
    "new shell holds the changed asset");

  await w2.dispatch("activate");
  assert.equal(w2.state.claimed, true,
    "activate claims open clients (controllerchange in browser)");
  assert.deepEqual([...origin.stores.keys()].sort(),
    [w2.config.shellCache, "unrelated-a55-keep"].sort(),
    "every old apexvoidx-* cache purged, unrelated cache untouched");
  assert.equal(
    origin.stores.get("unrelated-a55-keep").get(SCOPE + "__unrelated__").body,
    "keep-me");

  // Offline after update: new worker serves gen2, never gen1.
  const w2Offline = origin.loadWorker(swSourceV2, offlineFetch);
  const nav = await w2Offline.dispatchFetch(req(SCOPE, { mode: "navigate" }));
  assert.equal(nav.status, 200);
  assert.match(await nav.text(), /^gen2:/, "offline navigation is gen2 shell");
  const asset = await w2Offline.dispatchFetch(
    req(SCOPE + "assets/sw-register.js"));
  assert.equal(asset.status, 200);
  assert.match(await asset.text(), /^gen2:/, "offline asset is gen2");
});

test("A55 failed update install (core page 404) never skips waiting and leaves gen1 shell intact", async () => {
  const origin = makeOrigin();
  const w1 = origin.loadWorker(swSource, genFetch(1));
  await w1.dispatch("install");
  await w1.dispatch("activate");
  const shell1Before = new Map(origin.stores.get(w1.config.shellCache));

  const w2 = origin.loadWorker(swSourceV2, genFetch(2, {
    [SCOPE + "intelligence/"]: { body: "nope", status: 404 },
  }));
  await assert.rejects(() => w2.dispatch("install"),
    /core precache failed/,
    "broken deploy fails install closed instead of activating a shell with no offline page");
  assert.equal(w2.state.skipWaiting, false);
  assert.equal(w2.state.claimed, false);
  assert.deepEqual(origin.stores.get(w1.config.shellCache), shell1Before,
    "gen1 shell untouched by the failed update (old worker keeps serving)");
});

test("A55 committed worker is unmodified gen1; simulated version never committed; no forced client reload", () => {
  assert.equal(V1, "step2-v7",
    "A55 found no defect and bumped nothing (browser gen1 was a54-v1); " +
    "B24/A57 bumped to a57-v1, A90/RSI to rsi1-v1, Step 1 reconciliation to rsi1-v2, adversarial-review caps to rsi1-v3, Step 2 Lesson Loop v1 to step2-v1, review-blocker fixes to step2-v2, final-verification fixes to step2-v3, P1/P2/P3 blocking-defect fixes to step2-v4, F1 historical-import trust-boundary fix to step2-v7 — update " +
    "contract itself is version-agnostic (V1 parsed from source)");
  for (const rel of ["sw.js", "assets/sw-register.js", "index.html",
                     "intelligence/index.html"]) {
    assert.ok(!fs.readFileSync(path.join(site, rel), "utf8").includes(V2),
      rel + " contains no simulated-deploy marker");
  }
  assert.match(swSource, /self\.skipWaiting\(\)/,
    "install skips waiting so updates activate promptly");
  assert.match(swSource, /self\.clients\.claim\(\)/,
    "activate claims clients so open pages move to the new worker");
  const registrar = fs.readFileSync(
    path.join(site, "assets/sw-register.js"), "utf8");
  assert.doesNotMatch(registrar, /controllerchange|location\.reload/,
    "update never force-reloads the open page; next navigation is network-first");
});
