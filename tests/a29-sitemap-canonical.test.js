/* A29 sitemap / robots / canonical audit — static assertions (node --test).
   Safe metadata only: no route is deleted, moved, or redirected here.
   Duplicate routes (faq/ vs faq.html etc.) stay an OWNER decision; this
   file pins the current inventory so a future resolution is deliberate,
   and pins the signals that are already unambiguous:
   - homepage + intelligence: self-canonical, in sitemap
   - scanner: noindex moved stub, canonical to homepage, NOT in sitemap
   - domains: does not exist in this tree, must not be in sitemap
   - research: noindex private workspace, NOT in sitemap */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const site = path.join(root, "site");
const BASE = "https://tjforstner-web.github.io/oddity-console";
const read = (rel) => fs.readFileSync(path.join(site, rel), "utf8");
const sitemap = read("sitemap.xml");
const robots = read("robots.txt");
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

function canonicals(html) {
  return [...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map((m) => m[1]);
}

test("A29 sitemap: unique absolute locs, every target exists, no .html forms", () => {
  assert.ok(locs.length > 0, "sitemap has locs");
  assert.strictEqual(new Set(locs).size, locs.length, "no duplicate locs");
  for (const loc of locs) {
    assert.ok(loc.startsWith(BASE + "/"), `loc under base: ${loc}`);
    assert.ok(!loc.endsWith(".html"), `sitemap uses directory form, not .html: ${loc}`);
    const rel = loc.slice(BASE.length + 1); // "" for homepage, "faq/" etc.
    const target = rel ? path.join(site, rel, "index.html") : path.join(site, "index.html");
    assert.ok(fs.existsSync(target), `sitemap target exists: ${loc}`);
  }
});

test("A29 sitemap: homepage and intelligence included", () => {
  assert.ok(locs.includes(BASE + "/"), "homepage in sitemap");
  assert.ok(locs.includes(BASE + "/intelligence/"), "intelligence in sitemap");
});

test("A29 sitemap: noindex / nonexistent routes excluded (no broken URLs)", () => {
  // Scanner exists but is a noindex moved stub; listing it would
  // contradict its robots meta. Research is a noindex private workspace.
  assert.ok(fs.existsSync(path.join(site, "scanner/index.html")));
  assert.ok(!locs.includes(BASE + "/scanner/"), "scanner stub not in sitemap");
  assert.ok(!locs.includes(BASE + "/research/"), "research not in sitemap");
  // A28 added real domains shells; both must be sitemap-listed and exist.
  assert.ok(fs.existsSync(path.join(site, "domains/index.html")), "domains route exists (A28)");
  assert.ok(fs.existsSync(path.join(site, "domains/crypto/index.html")), "domains/crypto exists (A28)");
  assert.ok(locs.includes(BASE + "/domains/"), "domains in sitemap");
  assert.ok(locs.includes(BASE + "/domains/crypto/"), "domains/crypto in sitemap");
});

test("A29 robots: allows crawling and points at the sitemap", () => {
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.ok(!/^Disallow:/m.test(robots), "no Disallow lines");
  assert.ok(robots.includes(`Sitemap: ${BASE}/sitemap.xml`), "sitemap directive");
});

test("A29 canonical: exactly one each on homepage, intelligence, scanner", () => {
  assert.deepStrictEqual(canonicals(read("index.html")), [BASE + "/"]);
  assert.deepStrictEqual(canonicals(read("intelligence/index.html")), [BASE + "/intelligence/"]);
  // Scanner content moved into the homepage drawer, so its canonical
  // consolidates there rather than claiming scanner/ as canonical.
  assert.deepStrictEqual(canonicals(read("scanner/index.html")), [BASE + "/"]);
});

test("A29 scanner stub: noindex and moved link retained", () => {
  const scanner = read("scanner/index.html");
  assert.match(scanner, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(scanner, /href="\.\.\/#oddity-scanner-drawer"/);
  assert.match(read("research/index.html"), /<meta name="robots" content="noindex, nofollow">/);
});

test("A29 duplicate routes: both forms preserved pending owner decision", () => {
  // faq/ vs faq.html (etc.) carry different content/titles and the .html
  // forms' og:url points at the .html form while the sitemap lists the
  // directory form. Resolving that is an owner decision: nothing here
  // deletes, moves, or canonicalizes either form. Pin the inventory so
  // any change to it is explicit.
  for (const name of ["faq", "disclosure", "gallery", "log", "projects", "story"]) {
    assert.ok(fs.existsSync(path.join(site, name + ".html")), `${name}.html preserved`);
    assert.ok(fs.existsSync(path.join(site, name, "index.html")), `${name}/ preserved`);
    assert.ok(locs.includes(`${BASE}/${name}/`), `sitemap lists ${name}/`);
    assert.ok(!locs.includes(`${BASE}/${name}.html`), `sitemap omits ${name}.html`);
  }
  // updates.html has no directory twin and is not in the sitemap;
  // adding it (or a twin) is likewise an owner decision.
  assert.ok(fs.existsSync(path.join(site, "updates.html")));
  assert.ok(!fs.existsSync(path.join(site, "updates/index.html")));
  assert.ok(!locs.some((l) => l.includes("updates")), "updates not in sitemap yet");
});
