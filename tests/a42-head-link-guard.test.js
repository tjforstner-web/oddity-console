/* A42 browser retest of A41 compiled head-link literals — regression
   tests for the defect found. Browser evidence (headless Chromium,
   desktop 1440x900 + phone 390x844, site/ served under
   /oddity-console/): first run 50/102 — React hydration (#418 client
   re-render) re-injected all three A41 known-broken literals
   (/favicon.svg, /__grok/manifest.webmanifest, /__grok/icon-180.png)
   into the head of every legacy SSR route, replacing the served
   /oddity-console/favicon.svg, and they persisted across client-side
   navigation. No fetch of the bad literals was observed in headless
   Chromium (probe injection also fetched nothing; manifest-src
   'none' blocks the manifest) — the DOM defect is proven, real-browser
   fetch impact is not. Fix (source only, compiled bundle untouched):
   assets/head-link-guard.js loaded in head on all seven SSR pages
   rewrites the bad icon to the base favicon, removes the __grok
   links, keeps exactly one good icon, MutationObserver re-repairs on
   re-injection. Retest 102/102. Evidence:
   workspace oddity-intelligence/browser-a41-c121028. Rating 3.8/5. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const site = path.join(root, "site");
const guard = require(path.join(site, "assets/head-link-guard.js"));
const ROUTES = ["annexation", "disclosure", "faq", "gallery", "log",
  "projects", "story"];

function fakeDoc(initial) {
  const make = (tag) => ({
    tagName: tag.toUpperCase(), children: [], attrs: {}, parent: null,
    setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    appendChild(c) { c.parent = this; this.children.push(c); return c; },
    remove() {
      const i = this.parent.children.indexOf(this);
      if (i >= 0) this.parent.children.splice(i, 1);
    },
  });
  const head = make("head");
  head.querySelectorAll = (sel) => sel === "link[href]"
    ? head.children.filter((c) => c.tagName === "LINK" && c.attrs.href)
    : [];
  const doc = {
    head, documentElement: make("html"), readyState: "complete",
    createElement: make, addEventListener() {},
  };
  for (const [rel, href] of initial) {
    const l = make("link");
    l.setAttribute("rel", rel);
    l.setAttribute("href", href);
    head.appendChild(l);
  }
  return doc;
}
const links = (doc) => doc.head.children
  .map((c) => [c.attrs.rel, c.attrs.href]);

test("A42 ensure repairs hydration-re-injected bad head links", () => {
  const doc = fakeDoc([
    ["stylesheet", "/oddity-console/assets/styles-Cj09lGWE.css"],
    ["icon", "/favicon.svg"],
    ["manifest", "/__grok/manifest.webmanifest"],
    ["apple-touch-icon", "/__grok/icon-180.png"],
  ]);
  assert.strictEqual(guard.ensure(doc), true);
  assert.deepStrictEqual(links(doc), [
    ["stylesheet", "/oddity-console/assets/styles-Cj09lGWE.css"],
    ["icon", "/oddity-console/favicon.svg"],
  ]);
  // Idempotent: second run is a no-op (observer cannot loop).
  assert.strictEqual(guard.ensure(doc), false);
});

test("A42 ensure creates the good icon when hydration dropped it", () => {
  const doc = fakeDoc([["manifest", "/__grok/manifest.webmanifest"]]);
  assert.strictEqual(guard.ensure(doc), true);
  assert.deepStrictEqual(links(doc),
    [["icon", "/oddity-console/favicon.svg"]]);
});

test("A42 ensure dedupes icons and leaves a correct head untouched", () => {
  const good = fakeDoc([["icon", "/oddity-console/favicon.svg"]]);
  assert.strictEqual(guard.ensure(good), false);
  const dup = fakeDoc([
    ["icon", "/favicon.svg"],
    ["icon", "/oddity-console/favicon.svg"],
  ]);
  assert.strictEqual(guard.ensure(dup), true);
  assert.deepStrictEqual(links(dup),
    [["icon", "/oddity-console/favicon.svg"]]);
});

test("A42 all seven legacy SSR pages load the guard early in head", () => {
  const tag = '<script src="../assets/head-link-guard.js"></script>';
  assert.ok(fs.existsSync(path.join(site, "assets/head-link-guard.js")));
  for (const name of ROUTES) {
    const rel = name + "/index.html";
    const html = fs.readFileSync(path.join(site, rel), "utf8");
    assert.strictEqual(html.split(tag).length - 1, 1, rel + " guard once");
    // After the CSP meta (script-src 'self' permits it), before the
    // async module bundle that hydrates, inside <head>.
    const cspAt = html.indexOf('http-equiv="Content-Security-Policy"');
    const guardAt = html.indexOf(tag);
    const bundleAt = html.indexOf("index-sRGY22oi.js");
    assert.ok(cspAt !== -1 && cspAt < guardAt, rel + " guard after CSP meta");
    assert.ok(guardAt < bundleAt, rel + " guard before bundle");
    assert.ok(guardAt < html.indexOf("</head>"), rel + " guard in head");
    assert.match(html, /script-src 'self'/, rel + " script-src self");
    // Served premise unchanged: no bad literal in SSR HTML.
    for (const bad of [guard.BAD_ICON, ...guard.BAD_LINKS]) {
      assert.ok(!html.includes('href="' + bad + '"'), rel + " served " + bad);
    }
    assert.ok(html.includes('href="/oddity-console/favicon.svg"'),
      rel + " served base favicon");
  }
});
