"use strict";
/* A50 offline/service-worker + recovery verification.
   sw.js is executed in a vm harness with fake Cache Storage/fetch:
   this proves the worker logic (precache list, offline fallback,
   stale-cache purge on version bump, pass-through rules), not a
   real-browser install — no browser claim is made. Backup/restore
   round-trip re-verified end to end through the real stewardship +
   atomic-store modules. No deploy, grader untouched. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const site = path.join(root, "site");
const swSource = fs.readFileSync(path.join(site, "sw.js"), "utf8");
const SCOPE = "https://example.test/oddity-console/";

/* ---- fake Cache Storage / fetch harness ---- */
function makeWorker(fetchImpl) {
  const stores = new Map(); // cache name -> Map(url -> {body,status})
  const listeners = {};
  const state = { skipWaiting: false, claimed: false, messages: [] };
  const keyOf = (u, ignoreSearch) => {
    const url = new URL(typeof u === "string" ? u : u.url);
    if (ignoreSearch) url.search = "";
    return url.href;
  };
  function cacheFor(name) {
    if (!stores.has(name)) stores.set(name, new Map());
    const map = stores.get(name);
    return {
      add: async (url) => {
        const res = await fetchImpl(url);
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
  }
  const caches = {
    open: async (name) => cacheFor(name),
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
  };
  const self = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    skipWaiting: async () => { state.skipWaiting = true; },
    clients: {
      claim: async () => { state.claimed = true; },
      matchAll: async () => [{ postMessage: (m) => state.messages.push(m) }],
    },
    registration: { scope: SCOPE },
    location: { href: SCOPE + "sw.js" },
  };
  const sandbox = { self, caches, fetch: fetchImpl, URL, Response, Promise, console };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(swSource, sandbox);
  const config = self.__APEXVOIDX_SW__;
  async function dispatch(type, event) {
    const waits = [];
    event.waitUntil = (p) => waits.push(Promise.resolve(p));
    listeners[type](event);
    await Promise.all(waits);
    return event;
  }
  async function dispatchFetch(request) {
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
  return { listeners, state, stores, config, dispatch, dispatchFetch };
}
const req = (url, extra) => Object.assign(
  { url, method: "GET", mode: "cors", headers: { get: () => null } }, extra || {});
/* Online server: serves every precache URL with a marker body. */
function onlineFetch(overrides) {
  return async (input) => {
    const url = typeof input === "string" ? input : input.url;
    if (overrides && url in overrides) {
      const v = overrides[url];
      if (v instanceof Error) throw v;
      return new Response(v.body, { status: v.status || 200 });
    }
    return new Response("body:" + url, { status: 200 });
  };
}
const offlineFetch = async () => { throw new TypeError("offline"); };
async function installedWorker() {
  let impl = onlineFetch();
  const w = makeWorker((input) => impl(input));
  await w.dispatch("install", {});
  await w.dispatch("activate", {});
  return { w, goOffline: () => { impl = offlineFetch; },
           setFetch: (f) => { impl = f; } };
}

/* ---- precache list matches actual site assets ---- */
test("A50 precache list exactly matches root+intelligence referenced assets + on-load data", () => {
  const w = makeWorker(onlineFetch());
  const referenced = new Set();
  for (const [page, base] of [["index.html", ""], ["intelligence/index.html", "intelligence"]]) {
    const html = fs.readFileSync(path.join(site, page), "utf8");
    for (const tag of html.match(/<(?:script|link|img)\b[^>]*>/g) || []) {
      const m = tag.match(/(?:src|href)="([^"]+)"/);
      if (!m) continue;
      const ref = m[1].split("#")[0].split("?")[0];
      if (!ref || /^(https?:)?\/\//.test(ref) || ref.startsWith("data:")) continue;
      referenced.add(path.posix.normalize(path.posix.join(base, ref)));
    }
  }
  assert.ok(referenced.size >= 40, "anti-vacuity: referenced assets found");
  // A54: the shell pages also fetch same-origin data on load; those
  // fetch targets are part of the offline shell or a first-visit
  // visitor gets a 503 for them on offline reload (browser-verified).
  // Each entry must still be a real fetch literal in its page script,
  // so this list cannot silently stale either.
  const dataFiles = [
    ["data/status-log.json", "assets/console.js",
     /fetch\(new URL\("data\/status-log\.json", document\.baseURI\)/],
    ["data/intelligence-signals.json", "assets/intelligence.js",
     /fetch\("\.\.\/data\/intelligence-signals\.json"/],
  ];
  for (const [rel, script, fetchLiteral] of dataFiles) {
    assert.match(fs.readFileSync(path.join(site, script), "utf8"), fetchLiteral,
      script + " still fetches " + rel + " on load");
    referenced.add(rel);
  }
  const expected = [...w.config.corePages, ...[...referenced].sort()];
  assert.deepEqual([...w.config.precache].sort(), [...expected].sort(),
    "precache drift: update sw.js PRECACHE (and bump CACHE_VERSION) with the pages");
  assert.equal(new Set(w.config.precache).size, w.config.precache.length, "no duplicates");
  let bytes = 0;
  for (const rel of w.config.precache) {
    const file = rel === "./" ? "index.html"
      : rel.endsWith("/") ? rel + "index.html" : rel;
    const full = path.join(site, file);
    assert.ok(fs.existsSync(full), "precached file exists: " + rel);
    bytes += fs.statSync(full).size;
  }
  assert.ok(bytes <= 2_120_000, "shell precache budget <=2.12MB (Step 2 final-fix measured 2,093,478), actual " + bytes);
  assert.equal(w.config.version, "step2-v7"); // F1 historical-import trust-boundary source refresh (A90 bump)
  assert.equal(w.config.shellCache, "apexvoidx-shell-" + w.config.version);
  assert.equal(w.config.runtimeCache, "apexvoidx-runtime-" + w.config.version);
});

test("A50 install precaches the whole shell and skips waiting", async () => {
  const w = makeWorker(onlineFetch());
  await w.dispatch("install", {});
  const shell = w.stores.get(w.config.shellCache);
  assert.equal(shell.size, w.config.precache.length);
  for (const rel of w.config.precache)
    assert.ok(shell.has(new URL(rel, SCOPE).href), "cached " + rel);
  assert.equal(w.state.skipWaiting, true);
});

test("A50 install fails closed if a core page cannot be precached", async () => {
  const w = makeWorker(onlineFetch({
    [SCOPE + "intelligence/"]: { body: "nope", status: 404 },
  }));
  await assert.rejects(() => w.dispatch("install", {}), /core precache failed/);
  assert.equal(w.state.skipWaiting, false);
});

test("A50 install tolerates one missing non-core asset", async () => {
  const w = makeWorker(onlineFetch({
    [SCOPE + "favicon.svg"]: { body: "nope", status: 404 },
  }));
  await w.dispatch("install", {});
  assert.equal(w.stores.get(w.config.shellCache).size, w.config.precache.length - 1);
  assert.equal(w.state.skipWaiting, true);
});

/* ---- stale-cache / version-bump behaviour ---- */
test("A50 activate purges older apexvoidx caches, keeps current + unrelated", async () => {
  const w = makeWorker(onlineFetch());
  for (const name of ["apexvoidx-shell-a49-v9", "apexvoidx-runtime-a49-v9",
                      "apexvoidx-shell-a50-v0", "some-other-app-cache"])
    w.stores.set(name, new Map([[SCOPE, { body: "old", status: 200 }]]));
  await w.dispatch("install", {});
  await w.dispatch("activate", {});
  assert.deepEqual([...w.stores.keys()].sort(),
    [w.config.shellCache, "some-other-app-cache"].sort());
  assert.equal(w.state.claimed, true);
});

/* ---- offline fallback ---- */
test("A50 offline navigations serve cached root/intelligence, unknown gets cached 404", async () => {
  const { w, goOffline } = await installedWorker();
  goOffline();
  for (const url of [SCOPE, SCOPE + "index.html",
                     SCOPE + "intelligence/", SCOPE + "intelligence/index.html"]) {
    const res = await w.dispatchFetch(req(url, { mode: "navigate" }));
    assert.equal(res.status, 200, url);
    assert.match(await res.text(), /^body:/, url);
  }
  const missing = await w.dispatchFetch(req(SCOPE + "no-such-page/", { mode: "navigate" }));
  assert.equal(missing.status, 404);
  assert.equal(await missing.text(), "body:" + SCOPE + "404.html");
});

test("A50 offline with empty cache returns honest 503, not a fake page", async () => {
  const w = makeWorker(offlineFetch);
  const res = await w.dispatchFetch(req(SCOPE, { mode: "navigate" }));
  assert.equal(res.status, 503);
  assert.match(await res.text(), /offline/);
  const asset = await w.dispatchFetch(req(SCOPE + "assets/console.js"));
  assert.equal(asset.status, 503);
});

test("A50 online is network-first (no stale code/data), offline serves last-seen", async () => {
  const { w, goOffline, setFetch } = await installedWorker();
  const asset = SCOPE + "assets/console.js";
  const data = SCOPE + "data/intelligence-signals.json";
  setFetch(onlineFetch({
    [asset]: { body: "fresh-code" },
    [data]: { body: "fresh-data" },
  }));
  assert.equal(await (await w.dispatchFetch(req(asset))).text(), "fresh-code");
  assert.equal(await (await w.dispatchFetch(req(data))).text(), "fresh-data");
  goOffline();
  assert.equal(await (await w.dispatchFetch(req(asset))).text(), "fresh-code",
    "offline asset is the last-seen fresh copy");
  assert.equal(await (await w.dispatchFetch(req(data))).text(), "fresh-data",
    "offline data is the last-seen copy");
});

test("A50 error responses are returned online but never cached", async () => {
  const { w, goOffline, setFetch } = await installedWorker();
  const url = SCOPE + "assets/does-not-exist.js";
  setFetch(onlineFetch({ [url]: { body: "server 404", status: 404 } }));
  const res = await w.dispatchFetch(req(url));
  assert.equal(res.status, 404);
  goOffline();
  assert.equal((await w.dispatchFetch(req(url))).status, 503,
    "the 404 was not cached as if it were the asset");
});

test("A50 pass-through: non-GET, cross-origin, sw.js and range are never intercepted", async () => {
  const { w } = await installedWorker();
  assert.equal(await w.dispatchFetch(req(SCOPE, { method: "POST" })), null);
  assert.equal(await w.dispatchFetch(req("https://hn.algolia.com/api/v1/search")), null,
    "native-browsing API traffic is never cached/intercepted");
  assert.equal(await w.dispatchFetch(req(SCOPE + "sw.js")), null,
    "worker script itself is never served from cache");
  assert.equal(await w.dispatchFetch(req(SCOPE + "media/mark.svg",
    { headers: { get: (h) => (h === "range" ? "bytes=0-9" : null) } })), null);
});

test("A50 periodicsync tick preserved; other tags ignored", async () => {
  const w = makeWorker(onlineFetch());
  await w.dispatch("periodicsync", { tag: "apexvoidx-native-browsing" });
  assert.deepEqual(w.state.messages.map((m) => m.type),
    ["apexvoidx-native-browsing-tick"]);
  await w.dispatch("periodicsync", { tag: "something-else" });
  assert.equal(w.state.messages.length, 1);
});

test("A50 shell registers on intelligence load; periodic sync stays owner-enabled", () => {
  const src = fs.readFileSync(path.join(site, "assets/native-browsing.js"), "utf8");
  const domReady = src.indexOf('document.addEventListener("DOMContentLoaded"');
  const register = src.indexOf('navigator.serviceWorker.register("../sw.js")', domReady);
  assert.ok(domReady >= 0 && register > domReady,
    "offline shell registers on page load, not only after browsing starts");
  const periodic = [...src.matchAll(/periodicSync\.register/g)];
  assert.equal(periodic.length, 1, "exactly one periodic-sync registration site");
  assert.ok(periodic[0].index < domReady,
    "periodic sync registration stays in the owner-enabled start() path");
});

/* ---- backup/restore recovery round-trip (already-present mechanism) ---- */
const Stewardship = require("../site/assets/stewardship.js");
const Atomic = require("../site/assets/atomic-store.js");
const NOW = "2026-12-27T04:29:05.000Z";
function fakeStorage(seed) {
  const m = new Map(Object.entries(seed || {}));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}
test("A50 recovery: export, total wipe, owner-confirmed restore reproduces stores", () => {
  const storage = fakeStorage({
    "apexvoidx.native-store.v1": JSON.stringify([{ id: "n1", claim: "x" }]),
    "apexvoidx-unknowns-register-v1": JSON.stringify([{ id: "u1" }]),
  });
  const before = Atomic.collectStores(storage).stores;
  const file = Stewardship.exportBackupFile(before, { now: NOW });
  assert.equal(file.persisted, false, "honestly not persisted until downloaded");
  // Disaster: local storage wiped (e.g. browser data cleared).
  const wiped = fakeStorage();
  assert.throws(
    () => Stewardship.restoreBackupFile(file.content,
      Atomic.collectStores(wiped).stores,
      { allowedStoreNames: Atomic.KNOWN_STORES, now: NOW }),
    /owner confirmation/, "restore still refuses without owner confirmation");
  const restored = Stewardship.restoreBackupFile(file.content,
    Atomic.collectStores(wiped).stores,
    { ownerApproved: true, allowedStoreNames: Atomic.KNOWN_STORES, now: NOW });
  Atomic.atomicWrite(wiped, restored.writes);
  const after = Atomic.collectStores(wiped).stores;
  for (const name of Object.keys(before))
    assert.deepEqual(after[name], before[name], "recovered " + name);
});

test("A50 recovery: corrupt/tampered backup refused, live storage untouched", () => {
  const storage = fakeStorage({
    "apexvoidx.native-store.v1": JSON.stringify([{ id: "live" }]),
  });
  const file = Stewardship.exportBackupFile(
    Atomic.collectStores(storage).stores, { now: NOW });
  const tampered = JSON.parse(file.content);
  tampered.stores["apexvoidx.native-store.v1"] = [{ id: "evil" }];
  for (const bad of [file.content.slice(0, 40), JSON.stringify(tampered)]) {
    assert.throws(() => Stewardship.restoreBackupFile(bad,
      Atomic.collectStores(storage).stores,
      { ownerApproved: true, allowedStoreNames: Atomic.KNOWN_STORES, now: NOW }),
      /refused|corrupt/);
  }
  assert.match(storage.getItem("apexvoidx.native-store.v1"), /live/);
});
