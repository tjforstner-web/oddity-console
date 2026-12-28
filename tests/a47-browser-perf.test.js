/* A47 browser retest of A45 brand-mark derivative pages — regression
   pins for invariants verified in headless Chromium (desktop
   1440x900 + phone 390x844, site/ under /oddity-console/; evidence
   workspace oddity-intelligence/a47-browser-perf-2026-12-27).
   Browser result: 8/8 loads zero console/exception/log/network/HTTP
   errors, no page horizontal overflow, brand mark-144.jpg renders
   (natural 144x144 at 44x44 CSS px, not broken), transferred encoded
   bytes (gzip server, cache enabled, cold context) home 338,162 /
   intelligence 433,683 / domains 18,110 / crypto 18,013 — all inside
   the A45 raw budgets and reconciling with A45 gzip-ish estimates
   once response headers + JS-fetched JSON are counted.
   No defect found; these tests pin what the browser run depended on
   so a silent change (diverged wordmark URLs = double 117,761 B
   transfer, missing JS-fetched JSON, lost overflow containment)
   trips the suite instead of only showing up in a browser. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const site = path.join(__dirname, "..", "site");
const read = (rel) => fs.readFileSync(path.join(site, rel), "utf8");

test("A47 brand mark: derivative pages use mark-144.jpg, never mark.svg", () => {
  const pages = {
    "intelligence/index.html": "../media/mark-144.jpg",
    "domains/index.html": "../media/mark-144.jpg",
    "domains/crypto/index.html": "../../media/mark-144.jpg",
  };
  for (const [rel, src] of Object.entries(pages)) {
    const html = read(rel);
    assert.ok(html.includes(
      `<img src="${src}" alt="" aria-hidden="true" width="48" height="48" decoding="async">`), rel);
    assert.doesNotMatch(html, /mark\.svg/, `${rel} must not load the 129,666 B original`);
  }
  // Home has no brand-mark <img> (text brand + wordmark); browser
  // confirmed brand=null there and the wordmark renders instead.
  assert.doesNotMatch(read("index.html"), /media\/mark/);
});

test("A47 home wordmark: <img> and CSS mask share one URL (single transfer)", () => {
  // Browser run: word-only.png (117,761 B) requested twice (img +
  // merged-preview.css mask) but transferred once — the second request
  // was served from memory cache because both resolve to the same URL.
  // If the paths diverge, home pays the PNG twice.
  const html = read("index.html");
  assert.match(html, /<img class="design-wordmark" src="word-only\.png"/);
  const css = read("assets/merged-preview.css");
  assert.match(css, /mask-image:url\(\.\.\/word-only\.png\)/);
  assert.ok(fs.existsSync(path.join(site, "word-only.png")));
});

test("A47 JS-fetched JSON the browser loads exists and parses", () => {
  // Not in the A45 static inventory (not script/link/img refs), but
  // fetched on load: home data/status-log.json (5,452 B),
  // intelligence data/intelligence-signals.json (1,501 B). A rename
  // would be a silent network 404 the static audit cannot see.
  for (const rel of ["data/status-log.json", "data/intelligence-signals.json"]) {
    const parsed = JSON.parse(read(rel));
    assert.ok(parsed && typeof parsed === "object", rel);
  }
});

test("A47 overflow containment: hero clips bleed, domains table scrolls in wrap", () => {
  // Phone 390px: home decorative cover/orbs extend past the viewport
  // and the domains table is min-width 560px, yet document scrollWidth
  // stayed 390 on both — containment comes from these two rules.
  assert.match(read("assets/merged-preview.css"),
    /\.design-hero\{[^}]*overflow:hidden/);
  const domainsCss = read("assets/domains.css");
  assert.match(domainsCss, /\.domains-table-wrap\{overflow-x:auto/);
  assert.match(read("domains/index.html"), /class="domains-table-wrap"/);
});
