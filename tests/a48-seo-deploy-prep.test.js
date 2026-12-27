/* A48 SEO final audit pins + morning deploy-prep currency (node --test).
   Scope: root / intelligence / domains / domains-crypto source pages only.
   Domain-independent identity, no crypto-first framing outside the crypto
   shell itself; no deploy, no publish, rating 3.8/5, grader untouched. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const BASE = "https://tjforstner-web.github.io/oddity-console";
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const PAGES = [
  ["root", "site/index.html", BASE + "/"],
  ["intelligence", "site/intelligence/index.html", BASE + "/intelligence/"],
  ["domains", "site/domains/index.html", BASE + "/domains/"],
  ["crypto", "site/domains/crypto/index.html", BASE + "/domains/crypto/"],
];
const meta = (html, attr, name) => {
  const m = html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]+)"`));
  return m && m[1];
};

test("A48 SEO: unique titles/descriptions, length-bounded, domain-independent", () => {
  const titles = new Set(), descs = new Set();
  for (const [name, file] of PAGES) {
    const html = read(file);
    const title = html.match(/<title>([^<]+)<\/title>/)[1];
    const desc = meta(html, "name", "description");
    assert.ok(title.length >= 20 && title.length <= 60, `${name} title length ${title.length}`);
    // Root is 168: its pinned opening/closing identity sentences set the floor.
    assert.ok(desc.length >= 100 && desc.length <= 170, `${name} desc length ${desc.length}`);
    assert.match(desc, /domain-independent/i, name);
    assert.match(desc, /not a crypto project/i, name);
    titles.add(title); descs.add(desc);
    if (name !== "crypto") assert.doesNotMatch(title, /crypto/i, `${name} title not crypto-first`);
  }
  assert.strictEqual(titles.size, 4, "titles unique");
  assert.strictEqual(descs.size, 4, "descriptions unique");
  assert.match(read("site/intelligence/index.html"),
    /<title>Oddity Intelligence Engine \(Beta\) — ApexVoidX<\/title>/);
});

test("A48 SEO: canonical/robots/OG/Twitter complete and self-consistent", () => {
  for (const [name, file, url] of PAGES) {
    const html = read(file);
    assert.deepStrictEqual(
      [...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map((m) => m[1]),
      [url], `${name} single self-canonical`);
    assert.strictEqual(meta(html, "name", "robots"), "index,follow", name);
    assert.strictEqual(meta(html, "property", "og:url"), url, `${name} og:url = canonical`);
    assert.strictEqual(meta(html, "property", "og:type"), "website", name);
    assert.strictEqual(meta(html, "property", "og:site_name"), "ApexVoidX", name);
    assert.strictEqual(meta(html, "property", "og:locale"), "en_CA", name);
    assert.ok(meta(html, "property", "og:title"), name);
    assert.match(meta(html, "property", "og:description"), /[Dd]omain-independent/, name);
    // cover-gem.jpg verified 1808x946 JPEG in-tree (A48 `file` check).
    assert.strictEqual(meta(html, "property", "og:image"), BASE + "/cover-gem.jpg", name);
    assert.strictEqual(meta(html, "property", "og:image:type"), "image/jpeg", name);
    assert.strictEqual(meta(html, "property", "og:image:width"), "1808", name);
    assert.strictEqual(meta(html, "property", "og:image:height"), "946", name);
    assert.ok(meta(html, "property", "og:image:alt"), name);
    assert.strictEqual(meta(html, "name", "twitter:card"), "summary_large_image", name);
    assert.strictEqual(meta(html, "name", "twitter:site"), "@ApexVoidX", name);
    assert.strictEqual(meta(html, "name", "twitter:creator"), "@ApexVoidX", name);
    assert.ok(meta(html, "name", "twitter:title"), name);
    assert.ok(meta(html, "name", "twitter:description"), name);
    assert.strictEqual(meta(html, "name", "twitter:image"), BASE + "/cover-gem.jpg", name);
    assert.ok(meta(html, "name", "twitter:image:alt"), name);
    assert.doesNotMatch(html, /4\.5\/5 (achieved|reached|earned)/i, name);
  }
});

test("A48 SEO: valid WebSite JSON-LD on root; shells stay script-free", () => {
  // Domains shells are deliberately script-src 'none' / no-<script>
  // (A28/A37) and every inline block site-wide is CSP hash-pinned
  // (A37/A40/DS-11). A48 does not widen that envelope for marginal
  // WebPage schema: JSON-LD lives on the root only, hash-pinned there.
  const blocks = [...read("site/index.html")
    .matchAll(/application\/ld\+json">([^<]+)<\/script>/g)];
  assert.strictEqual(blocks.length, 1, "root one JSON-LD block");
  const ld = JSON.parse(blocks[0][1]); // throws if invalid
  assert.strictEqual(ld["@context"], "https://schema.org");
  assert.strictEqual(ld["@type"], "WebSite");
  assert.strictEqual(ld.name, "ApexVoidX");
  assert.strictEqual(ld.url, BASE + "/");
  assert.match(ld.description, /domain-independent/i);
  assert.strictEqual(ld.inLanguage, "en-CA");
  for (const file of ["site/domains/index.html", "site/domains/crypto/index.html"])
    assert.doesNotMatch(read(file), /<script[\s>]/, file + " no scripts (A28/A37)");
});

test("A48 SEO: sitemap/robots cover the four routes, nothing noindex listed", () => {
  const sitemap = read("site/sitemap.xml");
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  for (const [, , url] of PAGES) assert.ok(locs.includes(url), `sitemap ${url}`);
  assert.ok(!locs.some((l) => /scanner|research|updates/.test(l)), "noindex routes unlisted");
  const robots = read("site/robots.txt");
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.ok(robots.includes(`Sitemap: ${BASE}/sitemap.xml`));
});

test("A48 deploy prep: current to 0fd65fa, exact steps, rollback, remote gate", () => {
  const doc = read("docs/architecture/MORNING-DEPLOY-PREP-2026-12-27.md");
  assert.match(doc, /0fd65fa/);
  assert.match(doc, /735\/735/);
  assert.match(doc, /NOT deployed/);
  assert.match(doc, /strict SSH host-key/);
  assert.match(doc, /never.*bypass host-key|never bypass/i);
  assert.match(doc, /git push origin improve\/competitive-engine-2026-12-26/);
  assert.match(doc, /git merge --no-ff/);
  assert.match(doc, /mirror `site\/` to gh-pages/i);
  assert.match(doc, /c72a207/);
  assert.match(doc, /531dd56/);
  assert.match(doc, /git revert -m 1/);
  assert.match(doc, /sig-001–003 only|sig-001-003 only/);
  assert.match(doc, /[Rr]emote.*UNVERIFIED|remote-confirm/);
  assert.match(doc, /Tyson's screen/);
  assert.match(doc, /3\.8\/5/);
  assert.doesNotMatch(doc, /c121028.*current|700\/700.*current/);
});
