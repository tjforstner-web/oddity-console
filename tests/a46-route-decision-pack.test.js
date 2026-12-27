/* A46 duplicate-route + React #418 owner decision pack — static pins
   (node --test). Non-destructive: no route is deleted, moved,
   redirected, or canonicalized here, and no compiled bundle is edited.
   These tests pin the CURRENT state inventoried in
   docs/architecture/ROUTE-DECISION-PACK.md so that whichever option the
   owner picks (static replacement / redirect / documented acceptance)
   is a deliberate change that updates pack + pins together, per the
   A29 convention. Rating 3.8/5 frozen; nothing deployed/published. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const site = path.join(root, "site");
const BASE = "https://tjforstner-web.github.io/oddity-console";
const PAIRS = ["faq", "disclosure", "gallery", "log", "projects", "story"];
const SSR = ["annexation", ...PAIRS]; // the seven legacy React #418 routes
const read = (rel) => fs.readFileSync(path.join(site, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(site, rel));
const title = (html) => (html.match(/<title>([^<]*)<\/title>/) || [])[1];
const locs = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map((m) => m[1]);

test("A46 inventory: six duplicate pairs, both forms present and divergent", () => {
  for (const name of PAIRS) {
    assert.ok(exists(`${name}.html`), `${name}.html present`);
    assert.ok(exists(`${name}/index.html`), `${name}/ present`);
    assert.notStrictEqual(read(`${name}.html`), read(`${name}/index.html`),
      `${name}: forms are not copies (content diverged)`);
    // Static form carries its own title; SSR form the generic one.
    assert.notStrictEqual(title(read(`${name}.html`)),
      "ApexVoidX — Oddity Console", `${name}.html has a real title`);
    assert.strictEqual(title(read(`${name}/index.html`)),
      "ApexVoidX — Oddity Console", `${name}/ generic SSR title`);
  }
});

test("A46 inventory: annexation and updates are singletons", () => {
  assert.ok(exists("annexation/index.html"), "annexation/ present");
  assert.ok(!exists("annexation.html"), "no annexation.html twin");
  assert.ok(exists("updates.html"), "updates.html present");
  assert.ok(!exists("updates/index.html"), "no updates/ twin");
});

test("A46 signals: no canonical on either form; og:url only on .html", () => {
  for (const name of PAIRS) {
    for (const rel of [`${name}.html`, `${name}/index.html`]) {
      assert.ok(!read(rel).includes('rel="canonical"'),
        `${rel}: no canonical yet (owner decision)`);
    }
    assert.ok(read(`${name}.html`).includes(
      `property="og:url" content="${BASE}/${name}.html"`),
      `${name}.html og:url points at .html form`);
    assert.ok(!read(`${name}/index.html`).includes("og:url"),
      `${name}/ has no og:url`);
  }
});

test("A46 sitemap: lists / forms + annexation, omits .html and updates", () => {
  assert.strictEqual(locs.length, 11, "11 sitemap locs pinned");
  for (const name of SSR) {
    assert.ok(locs.includes(`${BASE}/${name}/`), `sitemap lists ${name}/`);
    assert.ok(!locs.includes(`${BASE}/${name}.html`),
      `sitemap omits ${name}.html`);
  }
  assert.ok(!locs.some((l) => l.includes("updates")),
    "updates.html not in sitemap (owner decision)");
});

test("A46 #418 routes: seven SSR pages load compiled bundle + guard", () => {
  for (const name of SSR) {
    const html = read(`${name}/index.html`);
    assert.ok(html.includes("/oddity-console/assets/index-sRGY22oi.js"),
      `${name}/ loads compiled SSR bundle (untouched, not hand-edited)`);
    assert.ok(html.includes("$_TSR"), `${name}/ inline hydration markers`);
    assert.strictEqual(html.split("head-link-guard.js").length - 1, 1,
      `${name}/ loads head-link-guard exactly once (A42)`);
  }
  // Platform pointer re-insertion only where A39 proved discard.
  for (const name of ["disclosure", "faq"]) {
    assert.ok(read(`${name}/index.html`).includes("platform-pointer.js"),
      `${name}/ loads platform-pointer (A39)`);
  }
});

test("A46 link graph: homepage dual-links, SSR nav extensionless", () => {
  const home = read("index.html");
  for (const name of ["faq", "disclosure", "story"]) {
    assert.ok(home.includes(`href="${name}.html"`),
      `homepage links ${name}.html`);
    assert.ok(home.includes(`href="${name}/"`), `homepage links ${name}/`);
  }
  for (const name of SSR) {
    const html = read(`${name}/index.html`);
    for (const target of ["disclosure", "faq", "log", "story"]) {
      assert.ok(html.includes(`href="/oddity-console/${target}"`),
        `${name}/ SSR nav extensionless -> ${target}`);
    }
  }
  // 404 page sends people to the .html forms.
  const nf = read("404.html");
  for (const name of PAIRS) {
    assert.ok(nf.includes(`href="/oddity-console/${name}.html"`),
      `404 links ${name}.html`);
  }
});

test("A46 anchor risk: #transparency exists only in disclosure.html", () => {
  assert.ok(read("disclosure.html").includes('id="transparency"'));
  assert.ok(!read("disclosure/index.html").includes('id="transparency"'),
    "redirecting disclosure.html -> disclosure/ would strand the anchor");
});

test("A46 no redirect machinery applied yet (decision pending)", () => {
  const toml = fs.readFileSync(path.join(root, "netlify.toml"), "utf8");
  const redirects = [...toml.matchAll(/from = "([^"]+)"/g)].map((m) => m[1]);
  assert.deepStrictEqual(redirects, ["/*"],
    "only the 404 catch-all redirect exists; no pair redirects");
  for (const name of PAIRS) {
    for (const rel of [`${name}.html`, `${name}/index.html`]) {
      assert.ok(!/http-equiv="refresh"/i.test(read(rel)),
        `${rel}: no meta-refresh stub yet`);
    }
  }
});

test("A46 decision pack present with exact options and pending status", () => {
  const pack = fs.readFileSync(
    path.join(root, "docs/architecture/ROUTE-DECISION-PACK.md"), "utf8");
  assert.match(pack, /OWNER DECISION PENDING/);
  for (const name of [...SSR, "updates"]) {
    assert.ok(pack.includes(name), `pack inventories ${name}`);
  }
  for (const opt of ["Option 1", "Option 2", "Option 3",
    "Static replacement", "Redirect", "acceptance",
    "Rollback", "sitemap", "canonical", "#418", "3.8/5"]) {
    assert.ok(pack.includes(opt), `pack covers: ${opt}`);
  }
});
