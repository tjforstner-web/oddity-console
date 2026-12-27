/* A37 CSP consistency audit — site/**\/*.html meta Content-Security-Policy.
   Inventory at 2bc8c1b: all 21 pages already carried one CSP meta before
   any resource, inline scripts hash-pinned, no unsafe-inline/eval. The
   divergences were over-broad allowances, not missing policy:
   - connect-src 'self' on 17 pages whose scripts make no network calls
     (legacy .html + research + SSR directory pages) -> 'none', matching
     the domains pages' existing precedent.
   - img-src data: on all 21; no data:image / url(data:) / toDataURL /
     img-src assignment anywhere in site JS/CSS/HTML -> dropped.
   - font-src 'self' on homepage/intelligence/domains, whose stylesheets
     contain no @font-face -> 'none'; SSR pages kept only the Google
     Fonts origin they actually load (dropped unused 'self').
   - scanner moved-stub loaded no script/style/font/connect at all but
     carried the generic policy -> script/style/font/connect 'none'
     (img-src 'self' kept for the default favicon).
   - frame/media/worker/manifest fell back to default-src 'self' on
     every page although no page frames, plays media, or links a
     manifest -> explicit 'none' (worker exception below).
   Every change is a tightening; nothing was loosened.
   Deliberate non-additions: frame-ancestors is ignored in a meta CSP
   (header-only; GitHub Pages cannot set it), and
   upgrade-insecure-requests was not added — all subresources are
   already relative/https and it can break plain-http local preview.
   Out of scope, recorded as a limit: netlify.toml's header CSP is a
   separate single policy; if Netlify ever serves the site it intersects
   with these metas and would block the SSR inline hydration scripts
   and Google Fonts (no hashes/fonts origins in the header). */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const site = path.join(__dirname, "..", "site");
const pages = [];
(function walk(dir, rel) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) walk(path.join(dir, e.name), rel + e.name + "/");
    else if (e.name.endsWith(".html")) pages.push(rel + e.name);
  }
})(site, "");
pages.sort();
const htmlOf = (rel) => fs.readFileSync(path.join(site, rel), "utf8");

/* Allowlist: every page belongs to exactly one group; a group's policy
   may diverge from the baseline only for the stated reason. */
const GROUPS = [
  { name: "ssr", pages: ["annexation/index.html", "disclosure/index.html",
      "faq/index.html", "gallery/index.html", "log/index.html",
      "projects/index.html", "story/index.html"],
    reason: "generated SSR pages: inline hydration scripts hash-pinned; " +
      "Google Fonts stylesheet/font origins they already load",
    script: (h) => "'self' " + h, style: () => "'self' https://fonts.googleapis.com",
    font: "https://fonts.gstatic.com", connect: "'none'", worker: "'none'" },
  { name: "legacy+research", pages: ["404.html", "disclosure.html",
      "faq.html", "gallery.html", "log.html", "projects.html", "story.html",
      "updates.html", "research/index.html"],
    reason: "self-hosted fonts (css/fonts.css @font-face); scripts make " +
      "no network calls, so connect-src 'none'",
    script: () => "'self'", style: () => "'self'", font: "'self'",
    connect: "'none'", worker: "'none'" },
  { name: "homepage", pages: ["index.html"],
    reason: "console.js fetches data/status-log.json (connect 'self'); " +
      "JSON-LD inline block hash-pinned like every inline script; " +
      "worker 'self' so the root-scoped service worker this page " +
      "registers itself (sw.js via assets/sw-register.js, A52; the " +
      "same worker intelligence registers as ../sw.js) is allowed",
    script: (h) => "'self' " + h, style: () => "'self'", font: "'none'",
    connect: "'self'", worker: "'self'" },
  { name: "intelligence", pages: ["intelligence/index.html"],
    reason: "native browsing fetches exactly the six allowlisted API " +
      "origins in native-browsing.js POLICY.allowedOrigins (asserted " +
      "equal below) plus same-origin signals JSON; registers ../sw.js, " +
      "so worker-src 'self'",
    script: () => "'self'", style: () => "'self'", font: "'none'",
    connect: "'self' https://hn.algolia.com https://api.openalex.org " +
      "https://api.crossref.org https://earthquake.usgs.gov " +
      "https://en.wikipedia.org https://api.dexscreener.com",
    worker: "'self'" },
  { name: "domains", pages: ["domains/index.html", "domains/crypto/index.html"],
    reason: "static shells with stylesheets but no scripts at all",
    script: () => "'none'", style: () => "'self'", font: "'none'",
    connect: "'none'", worker: "'none'" },
  { name: "scanner-stub", pages: ["scanner/index.html"],
    reason: "noindex moved stub: no script, stylesheet, font or network " +
      "use; img-src 'self' retained only for the default favicon",
    script: () => "'none'", style: () => "'none'", font: "'none'",
    connect: "'none'", worker: "'none'" },
];
const groupOf = new Map();
for (const g of GROUPS) {
  assert.ok(g.reason.length > 20, g.name + " divergence reason documented");
  for (const p of g.pages) {
    assert.ok(!groupOf.has(p), p + " in exactly one group");
    groupOf.set(p, g);
  }
}

function cspOf(rel) {
  const html = htmlOf(rel);
  const metas = [...html.matchAll(/<meta http-equiv="Content-Security-Policy" content="([^"]*)"/g)];
  assert.strictEqual(metas.length, 1, rel + " exactly one CSP meta");
  return { html, csp: metas[0][1], at: metas[0].index };
}
function directives(csp) {
  const out = new Map();
  for (const part of csp.split(";")) {
    const [name, ...vals] = part.trim().split(/\s+/);
    assert.ok(!out.has(name), "duplicate directive " + name);
    out.set(name, vals.join(" "));
  }
  return out;
}
function inlineHashes(html) {
  return [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => "'sha256-" +
      crypto.createHash("sha256").update(m[1], "utf8").digest("base64") + "'");
}
function expected(rel, html) {
  const g = groupOf.get(rel);
  const hashes = inlineHashes(html).join(" ");
  return "default-src 'self'; script-src " + g.script(hashes) +
    "; style-src " + g.style() + "; img-src 'self'; font-src " + g.font +
    "; connect-src " + g.connect +
    "; frame-src 'none'; media-src 'none'; worker-src " + g.worker +
    "; manifest-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'";
}
/* Local resources a page loads: script srcs, modulepreloads, stylesheets.
   "/oddity-console/..." is the deployed prefix of site/ itself. */
function localResources(rel, html) {
  const refs = [
    ...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g),
    ...html.matchAll(/<link rel="modulepreload" href="([^"]+)"/g),
    ...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g),
  ].map((m) => m[1]).filter((u) => !/^(https?:)?\/\//.test(u));
  return refs.map((u) => u.startsWith("/oddity-console/")
    ? path.join(site, u.slice("/oddity-console/".length))
    : path.join(site, path.dirname(rel), u));
}

test("A37 inventory: 21 pages, each classified in exactly one allowlist group", () => {
  assert.strictEqual(pages.length, 21, pages.join(","));
  assert.deepStrictEqual([...groupOf.keys()].sort(), pages);
  assert.deepStrictEqual(GROUPS.map((g) => g.pages.length), [7, 9, 1, 1, 2, 1]);
});

test("A37 every page carries exactly its group's pinned policy", () => {
  for (const rel of pages) {
    const { html, csp, at } = cspOf(rel);
    assert.strictEqual(csp, expected(rel, html), rel);
    const firstResource = html.search(/<(script|link|img|style)[\s>]/);
    assert.ok(firstResource === -1 || at < firstResource,
      rel + " CSP meta precedes first resource");
    assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval|\*|data:|blob:/, rel);
    assert.doesNotMatch(csp, /frame-ancestors|report-uri|report-to|sandbox/,
      rel + " no meta-ignored/reporting directives");
    const d = directives(csp);
    assert.deepStrictEqual([...d.keys()],
      ["default-src", "script-src", "style-src", "img-src", "font-src",
       "connect-src", "frame-src", "media-src", "worker-src",
       "manifest-src", "object-src", "base-uri", "form-action"], rel);
    assert.strictEqual(d.get("frame-src"), "'none'", rel);
    assert.strictEqual(d.get("media-src"), "'none'", rel);
    assert.strictEqual(d.get("manifest-src"), "'none'", rel);
    assert.strictEqual(d.get("object-src"), "'none'", rel);
    assert.strictEqual(d.get("form-action"), "'none'", rel);
    // No inline style attributes or event handlers for style/script-src
    // to have to allow.
    assert.doesNotMatch(html, /\sstyle="|\son\w+="/, rel);
    assert.doesNotMatch(html, /<(iframe|video|audio|embed|object)[\s>]/, rel);
    assert.doesNotMatch(html, /rel="manifest"/, rel);
  }
});

test("A37 allowances match actual need (scripts, styles, fonts, network)", () => {
  for (const rel of pages) {
    const { html, csp } = cspOf(rel);
    const d = directives(csp);
    const resources = localResources(rel, html);
    const js = resources.filter((f) => f.endsWith(".js"))
      .map((f) => fs.readFileSync(f, "utf8")).join("\n");
    const css = resources.filter((f) => f.endsWith(".css"))
      .map((f) => fs.readFileSync(f, "utf8")).join("\n");
    if (d.get("script-src") === "'none'")
      assert.doesNotMatch(html, /<script[\s>]/, rel + " script-src none, no scripts");
    if (d.get("style-src") === "'none'") {
      assert.doesNotMatch(html, /rel="stylesheet"|<style[\s>]/, rel);
      assert.strictEqual(css, "", rel);
    }
    if (d.get("connect-src") === "'none'")
      assert.doesNotMatch(js,
        /\bfetch\(|XMLHttpRequest|new WebSocket|new EventSource|sendBeacon\(/,
        rel + " connect-src none but a loaded script uses the network");
    if (d.get("worker-src") === "'none'")
      assert.doesNotMatch(js, /new\s+(Shared)?Worker\s*\(|serviceWorker\s*\.\s*register/,
        rel + " worker-src none but a loaded script creates a worker");
    if (d.get("font-src") === "'none'")
      assert.doesNotMatch(css, /@font-face/, rel + " font-src none but CSS loads fonts");
    if (d.get("font-src") === "'self'")
      assert.match(css, /@font-face/, rel + " font-src self is actually needed");
    const googleFonts = html.includes("https://fonts.googleapis.com/css");
    assert.strictEqual(d.get("style-src").includes("https://fonts.googleapis.com"),
      googleFonts, rel + " Google Fonts style origin iff loaded");
    assert.strictEqual(d.get("font-src").includes("https://fonts.gstatic.com"),
      googleFonts, rel + " Google Fonts font origin iff loaded");
  }
});

test("A37 intelligence connect-src equals native-browsing allowlist in code", () => {
  const src = fs.readFileSync(path.join(site, "assets/native-browsing.js"), "utf8");
  const m = src.match(/allowedOrigins: \[([^\]]+)\]/);
  assert.ok(m, "allowedOrigins found");
  const origins = [...m[1].matchAll(/"(https:\/\/[^"]+)"/g)].map((x) => x[1]);
  const d = directives(cspOf("intelligence/index.html").csp);
  assert.deepStrictEqual(d.get("connect-src").split(" "),
    ["'self'", ...origins]);
  assert.match(src, /serviceWorker\.register\("\.\.\/sw\.js"\)/,
    "worker-src 'self' justified by the actual registration");
  assert.ok(fs.existsSync(path.join(site, "sw.js")), "sw.js exists");
});

test("A37 form-action 'none' only where forms are JS-handled", () => {
  const withForms = pages.filter((rel) => /<form[\s>]/.test(htmlOf(rel)));
  assert.deepStrictEqual(withForms, ["index.html", "intelligence/index.html"]);
  for (const rel of withForms) {
    const js = localResources(rel, htmlOf(rel)).filter((f) => f.endsWith(".js"))
      .map((f) => fs.readFileSync(f, "utf8")).join("\n");
    assert.match(js, /preventDefault\(\)/, rel + " form submit is JS-handled");
  }
});
