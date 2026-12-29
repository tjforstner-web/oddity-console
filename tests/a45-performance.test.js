/* A45 performance / page-weight audit — static assertions (node --test).
   Method (docs/performance-audit-a45.md): for each hand-authored page,
   HTML bytes + unique local assets referenced from HTML markup
   (script/link/img), uncompressed, as on disk. CSS url() targets are
   not counted: the only one on these pages (merged-preview.css mask
   word-only.png) is the same file the home <img> already loads, and
   no element on domains/crypto matches that selector, so it is not
   fetched there. Budgets carry ~5-15% headroom over the A45 measured
   totals so routine edits pass but a new heavy asset trips the test;
   raising a budget is a deliberate, reviewed edit.
   A45 safe fix pinned here: the brand mark was media/mark.svg, a
   760x760 JPEG base64-wrapped in SVG (129,666 B) displayed at
   44-48 CSS px on intelligence/domains/crypto. Those three
   hand-authored pages now load media/mark-144.jpg (144x144, 3x the
   display size, derived from the same embedded JPEG, 4,742 B).
   mark.svg itself is untouched: the SSR directory pages and their
   hydration bundle still reference it (hand-editing those is the
   A42 re-injection risk, out of scope). */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const site = path.join(__dirname, "..", "site");

function page(rel) {
  const file = path.join(site, rel);
  const html = fs.readFileSync(file, "utf8");
  const refs = [];
  for (const m of html.matchAll(/<(script|link|img)\b[^>]*>/gi)) {
    const attr = m[0].match(/\b(?:src|href)="([^"]+)"/i);
    if (attr) refs.push({ kind: m[1].toLowerCase(), ref: attr[1], tag: m[0] });
  }
  const assets = new Map(); // resolved file -> bytes
  for (const r of refs) {
    if (/^(https?:|data:|#|mailto:)/.test(r.ref)) continue;
    const clean = r.ref.split(/[?#]/)[0];
    const resolved = path.normalize(path.join(path.dirname(file), clean));
    assert.ok(resolved.startsWith(site), `${rel}: ref escapes site/: ${r.ref}`);
    assert.ok(fs.existsSync(resolved), `${rel}: missing asset ${r.ref}`);
    assets.set(resolved, fs.statSync(resolved).size);
  }
  const byExt = (ext) => [...assets.entries()]
    .filter(([f]) => f.endsWith(ext)).reduce((s, [, n]) => s + n, 0);
  return {
    rel, html, refs,
    htmlBytes: Buffer.byteLength(html),
    total: Buffer.byteLength(html) + [...assets.values()].reduce((a, b) => a + b, 0),
    js: byExt(".js"), css: byExt(".css"),
    scripts: refs.filter((r) => r.kind === "script"),
    imgs: refs.filter((r) => r.kind === "img"),
    largest: Math.max(...assets.values()),
  };
}

const home = page("index.html");
const intelligence = page("intelligence/index.html");
const domains = page("domains/index.html");
const crypto = page("domains/crypto/index.html");

test("A45 budgets: page totals (HTML + unique local assets, uncompressed)", () => {
  // Measured A45: home 577,082; intelligence 1,521,061;
  // domains 45,457; crypto ~44,384 (was 170,360 / 1,645,964 /
  // ~169k before the mark derivative on domains/intelligence/crypto).
  // Re-measured 2026-12-28 after RSI Step 1: home
  // 682,838; intelligence 1,627,062; domains 45,653; crypto
  // 44,561. Re-measured 2026-12-28 after Step 2 Lesson
  // Loop v1 (CLR loop + hardened writer): home 694,425;
  // intelligence 1,714,270; domains/crypto unchanged.
  // Re-measured after Step 2 P1/P2/P3 fixes: intelligence
  // 1,733,218 (resilience.js + intelligence.js growth).
  // Budgets below = measured + ~2-3% headroom only.
  assert.ok(home.total <= 715_000, `home ${home.total}`);
  assert.ok(intelligence.total <= 1_770_000, `intelligence ${intelligence.total}`);
  assert.ok(domains.total <= 52_000, `domains ${domains.total}`);
  assert.ok(crypto.total <= 52_000, `crypto ${crypto.total}`);
});

test("A45 budgets: JS/CSS subtotals and largest single asset per page", () => {
  assert.ok(home.js <= 400_000, `home js ${home.js}`); // measured 388,062 (Step 2; 376,475 RSI Step 1)
  assert.ok(home.css <= 34_000, `home css ${home.css}`); // measured 30,495
  assert.ok(intelligence.js <= 1_680_000, `intelligence js ${intelligence.js}`); // 1,646,211 (Step 2 P1/P2/P3; 1,627,263 Step 2)
  assert.ok(intelligence.css <= 34_000, `intelligence css ${intelligence.css}`); // 30,503
  assert.ok(domains.css <= 36_000, `domains css ${domains.css}`); // 32,868
  // Largest asset: home aci.js 128,937; intelligence
  // resilience.js 189,134 after Step 2 P1/P2/P3 fixes
  // (174,226 after final-verification fixes; aci.js
  // 124,348 after RSI Step 1); domains merged-preview.css.
  assert.ok(home.largest <= 135_000, `home largest ${home.largest}`);
  assert.ok(intelligence.largest <= 193_000, `intelligence largest ${intelligence.largest}`);
  assert.ok(domains.largest <= 16_000, `domains largest ${domains.largest}`);
});

test("A45 inventory: script counts pinned, zero eager scripts on audited pages", () => {
  assert.strictEqual(home.scripts.length, 9); // + sw-register.js (A52), + atomic-store.js (RSI Step 1, governed storage on home)
  assert.strictEqual(intelligence.scripts.length, 38); // + resolution-due-queue.js (B24), + its UI (A57)
  assert.strictEqual(domains.scripts.length, 0);
  assert.strictEqual(crypto.scripts.length, 0);
  for (const p of [home, intelligence, domains, crypto]) {
    for (const s of p.scripts) {
      assert.match(s.tag, /\bdefer\b/, `${p.rel} eager script ${s.tag}`);
      assert.doesNotMatch(s.ref, /^https?:/, `${p.rel} external script ${s.ref}`);
    }
  }
});

test("A45 brand mark: 144px derivative on hand-authored pages, original kept for SSR", () => {
  const derivative = path.join(site, "media", "mark-144.jpg");
  const buf = fs.readFileSync(derivative);
  assert.ok(buf.length <= 8_192, `mark-144.jpg ${buf.length} B`); // measured 4,742
  assert.strictEqual(buf[0], 0xff); assert.strictEqual(buf[1], 0xd8); // JPEG SOI
  // Walk JPEG segments to the start-of-frame for pixel dimensions.
  let dims = null;
  for (let i = 2; i + 9 < buf.length;) {
    if (buf[i] !== 0xff) break;
    const marker = buf[i + 1], len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      dims = [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)]; break;
    }
    i += 2 + len;
  }
  assert.deepStrictEqual(dims, [144, 144]);
  for (const [p, prefix] of [[intelligence, "../"], [domains, "../"], [crypto, "../../"]]) {
    assert.ok(p.html.includes(
      `<img src="${prefix}media/mark-144.jpg" alt="" aria-hidden="true" width="48" height="48" decoding="async">`),
      `${p.rel} brand img`);
    assert.ok(!p.html.includes("media/mark.svg"), `${p.rel} still loads 760px mark`);
  }
  // Original untouched for SSR pages / hydration bundle.
  assert.ok(fs.statSync(path.join(site, "media", "mark.svg")).size > 100_000);
});

test("A45 home hero: preload inventory pinned, dimensions + priority kept", () => {
  const preloads = home.refs
    .filter((r) => /rel="preload"/.test(r.tag)).map((r) => r.ref).sort();
  assert.deepStrictEqual(preloads, ["cover-gem.jpg", "word-only.png"]);
  assert.match(home.html, /<link rel="preload" as="image" href="cover-gem\.jpg" fetchpriority="high">/);
  for (const p of [home, intelligence, domains, crypto]) {
    for (const img of p.imgs) {
      assert.match(img.tag, /\bwidth="\d+"/, `${p.rel} img width ${img.tag}`);
      assert.match(img.tag, /\bheight="\d+"/, `${p.rel} img height ${img.tag}`);
      assert.match(img.tag, /\balt="/, `${p.rel} img alt ${img.tag}`);
    }
  }
});
