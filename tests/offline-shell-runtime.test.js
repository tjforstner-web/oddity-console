"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SOURCE = fs.readFileSync(
  path.join(__dirname, "../site/sw.js"), "utf8");
const ORIGIN = "https://example.test";
const SCOPE = ORIGIN + "/oddity-console/";

function keyOf(value) {
  return typeof value === "string" ? value :
    value && (value.url || value.href) || String(value);
}

class MockResponse {
  constructor(body, init) {
    init = init || {};
    this.body = body;
    this.url = init.url || "";
    this.status = init.status === undefined ? 200 : init.status;
    this.ok = this.status >= 200 && this.status < 300;
    this.type = init.type || "basic";
    const headers = init.headers || {};
    this._headers = Object.assign({}, headers);
    this.headers = {
      get(name) {
        const found = Object.keys(headers).find(
          key => key.toLowerCase() === String(name).toLowerCase());
        return found ? headers[found] : null;
      }
    };
  }
  clone() { return new MockResponse(this.body, {
    status: this.status, type: this.type,
    headers: this._headers || {}
  }); }
}

function harness(networkFetch, timers) {
  timers = timers || {setTimeout, clearTimeout};
  const handlers = Object.create(null);
  const data = new Map();
  const requests = [];
  let cacheOpenCalls = 0;
  let selfFetchCalls = 0;
  const cache = {
    async put(request, response) {
      data.set(keyOf(request), response);
    },
    async match(request, options) {
      const key = keyOf(request);
      if (data.has(key)) return data.get(key);
      if (options && options.ignoreSearch) {
        const withoutSearch = key.split("?")[0];
        for (const [saved, value] of data.entries())
          if (saved.split("?")[0] === withoutSearch) return value;
      }
      return undefined;
    },
    async keys() {
      return Array.from(data.keys()).map(url => ({url}));
    },
    async delete(request) { return data.delete(keyOf(request)); }
  };
  const caches = {
    async open(name) { cacheOpenCalls++; return cache; },
    async keys() { return ["apexvoidx-static-shell-v1"]; },
    async delete() { return true; }
  };
  let clientClaims = 0;
  const self = {
    location: {origin: ORIGIN},
    registration: {scope: SCOPE},
    caches,
    addEventListener(type, listener) {
      (handlers[type] || (handlers[type] = [])).push(listener);
    },
    async skipWaiting() {},
    clients: {
      async claim() { clientClaims++; },
      async matchAll() { return []; }
    }
  };
  async function fetchFn(url, options) {
    selfFetchCalls++;
    requests.push({url, options});
    const response = await networkFetch(url, options);
    const requestUrl = typeof url === "string" ? url :
      url && typeof url.url === "string" ? url.url : "";
    if (response && !response.url) response.url = requestUrl;
    return response;
  }
  self.fetch = fetchFn;
  vm.runInNewContext(SOURCE, {
    self, caches, URL, Promise, Response: MockResponse, console,
    setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout
  }, {filename:"site/sw.js"});
  return {handlers, cache, data, requests, caches, self,
    clientClaims: () => clientClaims,
    metrics: () => ({cacheOpenCalls, selfFetchCalls})};
}

function request(url, method, mode) {
  return {
    url: new URL(url, SCOPE).href,
    method: method || "GET",
    mode: mode || "cors"
  };
}

async function runFetch(h, req) {
  const handler = h.handlers.fetch[h.handlers.fetch.length - 1];
  let responsePromise = null;
  handler({
    request: req,
    respondWith(promise) { responsePromise = promise; }
  });
  return responsePromise ? await responsePromise : null;
}

test("service-worker fetch interception is same-origin, GET-only and static-route-only", async () => {
  const h = harness(async () => new MockResponse("ok"));
  assert.strictEqual(await runFetch(h, request("https://api.github.com/repos/x", "GET")), null);
  assert.strictEqual(await runFetch(h, request(SCOPE + "memory.json", "GET")), null);
  assert.strictEqual(await runFetch(h, request(SCOPE + "assets/console.css?token=secret", "GET")), null);
  assert.strictEqual(await runFetch(h, request(SCOPE + "?token=secret", "GET", "navigate")), null);
  assert.strictEqual(await runFetch(h, request(SCOPE + "assets/console.css", "POST")), null);
  assert.strictEqual(await runFetch(h, request(SCOPE + "research/", "GET", "navigate")), null);
  const scannerResponse = await runFetch(h, request(SCOPE + "scanner/", "GET", "navigate"));
  assert.ok(scannerResponse && scannerResponse.status === 200,
    "Scanner route response: " + JSON.stringify({
      status: scannerResponse && scannerResponse.status,
      body: scannerResponse && scannerResponse.body,
      metrics: h.metrics()
    }));
  assert.strictEqual(h.requests.length, 1,
    "only the explicitly allowed Scanner route may reach the network among these requests");

  assert.ok(await runFetch(h, request(SCOPE, "GET", "navigate")));
  assert.ok(await runFetch(h, request(SCOPE + "intelligence/", "GET", "navigate")));
  assert.ok(await runFetch(h, request(SCOPE + "assets/console.css", "GET")));
  assert.strictEqual(h.requests.length, 4);
  assert.strictEqual(h.data.size, 4);
});

test("service-worker never stores private or no-store static responses", async () => {
  let policy = "no-store";
  const h = harness(async () => new MockResponse("sensitive", {
    headers: {"Cache-Control": policy}
  }));
  await runFetch(h, request(SCOPE + "assets/private.js", "GET"));
  assert.strictEqual(h.data.size, 0);
  policy = "private, max-age=60";
  await runFetch(h, request(SCOPE + "assets/private.css", "GET"));
  assert.strictEqual(h.data.size, 0);
  policy = "public, max-age=60";
  await runFetch(h, request(SCOPE + "assets/public.js", "GET"));
  assert.strictEqual(h.data.size, 1);
});

test("offline service-worker returns cached static content and a no-store 503 otherwise", async () => {
  const h = harness(async () => { throw new Error("offline"); });
  h.data.set(SCOPE + "assets/console.js", new MockResponse("cached"));
  const cached = await runFetch(h, request(SCOPE + "assets/console.js", "GET"));
  assert.strictEqual(cached.body, "cached");
  const missing = await runFetch(h, request(SCOPE + "assets/missing.js", "GET"));
  assert.strictEqual(missing.status, 503);
  assert.match(missing.headers.get("Cache-Control"), /no-store/);
});

test("resource messages reject external and dynamic URLs and cap the cache at 150 entries", async () => {
  const h = harness(async () => new MockResponse("cached"));
  for (let i = 0; i < 151; i++)
    h.data.set(SCOPE + "assets/old-" + i + ".js", new MockResponse("old"));
  const handler = h.handlers.message[0];
  let completion;
  handler({
    data: {
      type:"APEXVOIDX_CACHE_STATIC_RESOURCES",
      urls:[
        SCOPE + "assets/console.css",
        SCOPE + "assets/console.css?token=secret",
        SCOPE + "memory.json",
        SCOPE + "sw.js",
        "https://api.github.com/repos/x",
        SCOPE + "research/"
      ]
    },
    waitUntil(promise) { completion = promise; },
    ports:[{postMessage() {}}]
  });
  await completion;
  assert.deepStrictEqual(h.requests.map(x => x.url), [
    SCOPE + "assets/console.css"
  ]);
  assert.ok(h.data.size <= 150);
});

test("service-worker install precaches only navigation documents and identity assets", async () => {
  const h = harness(async url => new MockResponse(url));
  const installHandlers = h.handlers.install;
  assert.strictEqual(installHandlers.length, 2,
    "preserve the existing lifecycle listener and add the cache listener");
  let waits = [];
  installHandlers[1]({waitUntil(promise) { waits.push(promise); }});
  await Promise.all(waits);
  assert.ok(h.data.has(SCOPE));
  assert.ok(h.data.has(SCOPE + "intelligence/"));
  assert.ok(h.data.has(SCOPE + "scanner/"));
  assert.ok(h.data.has(SCOPE + "favicon.svg"));
  assert.ok(h.data.has(SCOPE + "media/mark.svg"));
  assert.ok(!h.data.has(SCOPE + "assets/learning-kernel.js"));
  assert.ok(!h.data.has(SCOPE + "assets/console.js"));
  assert.ok(h.data.size <= 10,
    "first activation does not download the full specialist module catalogue");
});

test("page resource messages cache route-owned engines after that route requests them", async () => {
  const h = harness(async url => new MockResponse("cached:" + String(url)));
  const install = h.handlers.install[h.handlers.install.length - 1];
  let installed;
  install({waitUntil(promise) { installed = promise; }});
  await installed;

  const routeAssets = [
    SCOPE + "assets/learning.js",
    SCOPE + "assets/aci.js",
    SCOPE + "assets/resilience.js",
    SCOPE + "assets/learning-kernel.js",
    SCOPE + "assets/learning-governance.js",
    SCOPE + "assets/experience-bridge.js",
    SCOPE + "assets/intelligence.js"
  ];
  assert.ok(routeAssets.every(url => !h.data.has(url)),
    "route-specific modules are not part of the first-activation download");

  let completion;
  h.handlers.message[0]({
    data:{type:"APEXVOIDX_CACHE_STATIC_RESOURCES",urls:routeAssets},
    waitUntil(promise) { completion = promise; },
    ports:[{postMessage() {}}]
  });
  await completion;
  assert.ok(routeAssets.every(url => h.data.has(url)),
    "opening a route makes its own static engines available offline");
  assert.ok(h.requests.every(item => item.options.cache === "default"),
    "cache hydration respects the browser HTTP cache instead of forcing duplicate reloads");
});


test("service-worker install completes when one static asset fetch stalls", async () => {
  const h = harness(async url => {
    const value = typeof url === "string" ? url : url.url;
    if (value.endsWith("/intelligence/"))
      return new Promise(() => {});
    return new MockResponse("ok");
  }, {
    setTimeout: callback => setTimeout(callback, 0),
    clearTimeout
  });
  const install = h.handlers.install[h.handlers.install.length - 1];
  let completion;
  install({waitUntil(promise) { completion = promise; }});
  await completion;
  assert.ok(h.data.has(SCOPE));
  assert.strictEqual(h.data.has(SCOPE + "intelligence/"), false,
    "a stalled route document is skipped rather than blocking activation");
  assert.ok(h.data.has(SCOPE + "scanner/"));
  assert.ok(h.data.size > 3,
    "the remaining navigation and identity resources are still cached");
});

test("service-worker refuses to cache responses redirected outside its app scope", async () => {
  const h = harness(async url => new MockResponse("redirected", {
    url: ORIGIN + "/outside/private.js"
  }));
  const response = await runFetch(h, request(SCOPE + "assets/redirect.js", "GET"));
  assert.strictEqual(response.body, "redirected",
    "the normal fetch response is still delivered to the page");
  assert.strictEqual(h.data.size, 0,
    "a response whose final URL leaves the app scope is not cached");
});


test("service-worker activation still claims clients when cache cleanup fails", async () => {
  const h = harness(async () => new MockResponse("ok"));
  h.caches.keys = async () => { throw new Error("Cache API unavailable"); };
  const activate = h.handlers.activate[h.handlers.activate.length - 1];
  const event = {waitUntil(promise) { this.promise = promise; }};
  activate(event);
  await event.promise;
  assert.strictEqual(h.clientClaims(), 1);
});
